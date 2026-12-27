import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { geocodeCity } from "@/lib/geocode";
import { fuzzCoordinates } from "@/lib/gamification";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const res = await query(
    `SELECT c.id, c.name, c.circle_type, c.invite_token, c.streak_weeks, c.streak_shields,
            c.created_at, cm.role, cm.relationship_label,
            (SELECT count(*)::int FROM circle_memberships cm2 WHERE cm2.circle_id = c.id) AS member_count
       FROM circles c
       JOIN circle_memberships cm ON cm.circle_id = c.id
      WHERE cm.user_id = $1
      ORDER BY c.created_at ASC`,
    [user.id]
  );

  return NextResponse.json({
    circles: res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      circleType: String(r.circle_type),
      inviteToken: String(r.invite_token),
      streakWeeks: Number(r.streak_weeks || 0),
      streakShields: Number(r.streak_shields || 0),
      role: String(r.role),
      relationshipLabel: String(r.relationship_label),
      memberCount: Number(r.member_count || 1),
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
  });
}

const createSchema = z.object({
  name: z.string().min(2).max(80),
  circleType: z
    .enum([
      "primary_household",
      "siblings_and_dad",
      "extended_cousins",
      "close_friends",
      "all_hands_milestone",
    ])
    .default("primary_household"),
  relationshipLabel: z.string().min(1).max(60).default("Circle Host"),
  displayName: z.string().min(1).max(80).optional(),
  cityLabel: z.string().max(120).optional(),
});

const STARTER_TEMPLATE_IDS = ["MQ-01", "BQ-01", "SQ-08"];

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid circle name." }, { status: 400 });
    }

    if (parsed.data.displayName?.trim() || parsed.data.cityLabel?.trim()) {
      const cityTrim = parsed.data.cityLabel?.trim() || null;
      let fuzzed: { lat: number; lng: number } | null = null;
      if (cityTrim) {
        const coords = await geocodeCity(cityTrim);
        if (coords) {
          fuzzed = fuzzCoordinates(coords.lat, coords.lng, user.email);
        }
      }
      if (fuzzed) {
        await query(
          `UPDATE users
              SET display_name = COALESCE($2, display_name),
                  city_label = COALESCE($3, city_label),
                  home_point = ST_SetSRID(ST_MakePoint($4, $5), 4326),
                  last_active_at = now()
            WHERE id = $1`,
          [user.id, parsed.data.displayName?.trim() || null, cityTrim, fuzzed.lng, fuzzed.lat]
        );
      } else {
        await query(
          `UPDATE users
              SET display_name = COALESCE($2, display_name),
                  city_label = COALESCE($3, city_label),
                  last_active_at = now()
            WHERE id = $1`,
          [user.id, parsed.data.displayName?.trim() || null, cityTrim]
        );
      }
    }

    const inviteToken = `${parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 24)}-${crypto.randomBytes(4).toString("hex")}`;

    const cRes = await query<{ id: string }>(
      `INSERT INTO circles (name, circle_type, invite_token, streak_weeks, streak_shields, created_by)
       VALUES ($1, $2, $3, 1, 2, $4)
       RETURNING id`,
      [parsed.data.name.trim(), parsed.data.circleType, inviteToken, user.id]
    );
    const circleId = cRes.rows[0].id;

    await query(
      `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role)
       VALUES ($1, $2, $3, 'owner')`,
      [circleId, user.id, parsed.data.relationshipLabel]
    );

    // Automatically seed 3 welcoming starter quests from quest_templates
    const tplRes = await query(
      `SELECT id, quest_type, game_type, title, prompt_text, xp_reward, duration_hours
         FROM quest_templates
        WHERE id = ANY($1::text[])`,
      [STARTER_TEMPLATE_IDS]
    );
    for (const t of tplRes.rows) {
      const expiresAt = new Date(Date.now() + Number(t.duration_hours || 168) * 3600 * 1000);
      await query(
        `INSERT INTO quests (
           circle_id, template_id, quest_type, game_type, title, prompt_text,
           xp_reward, created_by, metadata, expires_at, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::jsonb, $9, 'active')`,
        [
          circleId,
          String(t.id),
          String(t.quest_type),
          String(t.game_type),
          String(t.title),
          String(t.prompt_text),
          Number(t.xp_reward || 50),
          user.id,
          expiresAt,
        ]
      );
    }

    return NextResponse.json({
      ok: true,
      circle: {
        id: circleId,
        name: parsed.data.name.trim(),
        circleType: parsed.data.circleType,
        inviteToken,
        streakWeeks: 1,
        streakShields: 2,
        role: "owner",
        relationshipLabel: parsed.data.relationshipLabel,
        memberCount: 1,
      },
    });
  } catch (err) {
    console.error("create circle error:", err);
    return NextResponse.json({ error: "Could not create Circle." }, { status: 500 });
  }
}
