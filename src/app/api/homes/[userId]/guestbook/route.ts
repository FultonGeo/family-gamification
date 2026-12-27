import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToHousehold } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId: hostUserId } = await context.params;
  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  const hostMembership = await assertCircleMember(hostUserId, circleId);
  if (!membership || !hostMembership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const res = await query(
    `SELECT g.id, g.entry_kind, g.emoji, g.message, g.created_at,
            u.id AS visitor_id, u.display_name AS visitor_name,
            u.avatar_url AS visitor_avatar_url, u.avatar_config AS visitor_avatar_config
       FROM house_guestbook g
       JOIN users u ON u.id = g.visitor_user_id
      WHERE g.circle_id = $1 AND g.host_user_id = $2
      ORDER BY g.created_at DESC
      LIMIT 25`,
    [circleId, hostUserId]
  );

  return NextResponse.json({
    visitCount: res.rows.length,
    entries: res.rows.map((r) => ({
      id: String(r.id),
      entryKind: String(r.entry_kind),
      emoji: String(r.emoji || "🔔"),
      message: r.message ? String(r.message) : null,
      visitorId: String(r.visitor_id),
      visitorName: applyViewerName(relMap, String(r.visitor_id), String(r.visitor_name)).displayName,
      visitorAvatarUrl: r.visitor_avatar_url ? String(r.visitor_avatar_url) : null,
      visitorAvatarConfig: (r.visitor_avatar_config as Record<string, string> | null) || null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
  });
}

const postSchema = z.object({
  circleId: z.string().uuid(),
  entryKind: z.enum(["doorbell", "note"]),
  emoji: z.string().max(8).optional(),
  message: z.string().max(200).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId: hostUserId } = await context.params;
  const parsed = postSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid guestbook entry." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  const hostMembership = await assertCircleMember(hostUserId, d.circleId);
  if (!membership || !hostMembership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const emoji = d.emoji || (d.entryKind === "doorbell" ? "🔔" : "💛");
  const msg =
    d.entryKind === "doorbell"
      ? d.message?.trim() || "Ding-dong! Dropped by your porch!"
      : d.message?.trim() || null;

  if (d.entryKind === "note" && !msg) {
    return NextResponse.json({ error: "Write a short porch note first!" }, { status: 400 });
  }

  await query(
    `INSERT INTO house_guestbook (circle_id, host_user_id, visitor_user_id, entry_kind, emoji, message)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [d.circleId, hostUserId, user.id, d.entryKind, emoji, msg]
  );

  const xp = await awardXp(
    user.id,
    d.circleId,
    d.entryKind === "doorbell" ? 10 : 15,
    d.entryKind === "doorbell" ? "Rang a family doorbell" : "Signed a porch guestbook",
    hostUserId
  );
  await touchCircleStreak(d.circleId);

  await sendPushToHousehold({
    circleId: d.circleId,
    hostUserId,
    excludeUserId: user.id,
    actorUserId: user.id,
    actorBaseName: user.displayName,
    buildPayload: (name) => ({
      title:
        d.entryKind === "doorbell"
          ? `🔔 ${name} rang your doorbell!`
          : `${emoji} ${name} signed your porch guestbook`,
      body: msg || "Dropped by your house on the 3D map!",
      url: "/",
      tag: `fqh-home-${hostUserId}`,
    }),
  });

  return NextResponse.json({ ok: true, xp });
}
