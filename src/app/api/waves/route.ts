import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToCircle, sendPushToUsers } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const [wavesRes, membersRes] = await Promise.all([
    query(
      `SELECT w.id, w.from_user_id, w.to_user_id, w.emoji, w.message, w.created_at,
              fu.display_name AS from_name, fu.avatar_url AS from_avatar_url, fu.avatar_config AS from_avatar_config,
              tu.display_name AS to_name
         FROM family_waves w
         JOIN users fu ON fu.id = w.from_user_id
         LEFT JOIN users tu ON tu.id = w.to_user_id
        WHERE w.circle_id = $1
        ORDER BY w.created_at DESC
        LIMIT 20`,
      [circleId]
    ),
    query(
      `SELECT u.id, u.display_name, u.avatar_url, u.avatar_config, u.is_senior_vip,
              cm.relationship_label
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1
        ORDER BY u.display_name ASC`,
      [circleId]
    ),
  ]);

  return NextResponse.json({
    waves: wavesRes.rows.map((r) => ({
      id: String(r.id),
      fromUserId: String(r.from_user_id),
      fromName: applyViewerName(relMap, String(r.from_user_id), String(r.from_name)).displayName,
      fromAvatarUrl: r.from_avatar_url ? String(r.from_avatar_url) : null,
      fromAvatarConfig: (r.from_avatar_config as Record<string, string> | null) || null,
      toUserId: r.to_user_id ? String(r.to_user_id) : null,
      toName: r.to_user_id && r.to_name
        ? applyViewerName(relMap, String(r.to_user_id), String(r.to_name)).displayName
        : null,
      emoji: String(r.emoji || "👋"),
      message: r.message ? String(r.message) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
    members: membersRes.rows.map((m) => {
      const resolved = applyViewerName(
        relMap,
        String(m.id),
        String(m.display_name),
        String(m.relationship_label || "Family")
      );
      return {
        userId: String(m.id),
        displayName: resolved.displayName,
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        avatarConfig: (m.avatar_config as Record<string, string> | null) || null,
        isSeniorVip: Boolean(m.is_senior_vip),
        relationshipLabel: resolved.relationshipLabel,
      };
    }),
  });
}

const createWaveSchema = z.object({
  circleId: z.string().uuid(),
  toUserId: z.string().uuid().nullable().optional(),
  emoji: z.string().min(1).max(8).optional(),
  message: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createWaveSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid wave." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (d.toUserId) {
    const toMember = await assertCircleMember(d.toUserId, d.circleId);
    if (!toMember) {
      return NextResponse.json({ error: "Member not in this Circle." }, { status: 400 });
    }
  }

  const emoji = d.emoji || "👋";
  const ins = await query<{ id: string }>(
    `INSERT INTO family_waves (circle_id, from_user_id, to_user_id, emoji, message)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [d.circleId, user.id, d.toUserId || null, emoji, d.message?.trim() || null]
  );

  const xp = await awardXp(user.id, d.circleId, 10, "Sent a Thinking of You wave", d.toUserId);
  await touchCircleStreak(d.circleId);

  const waveBody = d.message?.trim() || (d.toUserId ? "Thinking of you — tap to wave back!" : "Tap to wave back!");
  if (d.toUserId) {
    await sendPushToUsers({
      userIds: [d.toUserId],
      excludeUserId: user.id,
      circleId: d.circleId,
      actorUserId: user.id,
      actorBaseName: user.displayName,
      buildPayload: (name) => ({
        title: `${emoji} ${name} waved at you!`,
        body: waveBody,
        url: "/vault",
        tag: "fqh-wave",
      }),
    });
  } else {
    await sendPushToCircle({
      circleId: d.circleId,
      excludeUserId: user.id,
      actorUserId: user.id,
      actorBaseName: user.displayName,
      buildPayload: (name) => ({
        title: `${emoji} ${name} waved to the family!`,
        body: waveBody,
        url: "/vault",
        tag: "fqh-wave",
      }),
    });
  }

  return NextResponse.json({ ok: true, id: ins.rows[0].id, xp });
}
