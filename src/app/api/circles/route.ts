import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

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
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid circle name." }, { status: 400 });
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
