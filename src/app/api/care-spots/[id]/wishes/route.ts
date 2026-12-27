import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToCircle } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: spotId } = await context.params;
  const spotRes = await query<{ circle_id: string }>(
    "SELECT circle_id FROM care_spots WHERE id = $1 LIMIT 1",
    [spotId]
  );
  if (!spotRes.rows[0]) return NextResponse.json({ error: "Spot not found." }, { status: 404 });

  const membership = await assertCircleMember(user.id, spotRes.rows[0].circle_id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(spotRes.rows[0].circle_id, user.id);

  const res = await query(
    `SELECT cw.*, u.display_name AS author_name, u.avatar_url AS author_avatar_url, u.avatar_config AS author_avatar_config
       FROM care_wishes cw
       JOIN users u ON u.id = cw.author_id
      WHERE cw.spot_id = $1
      ORDER BY cw.created_at ASC`,
    [spotId]
  );

  return NextResponse.json({
    wishes: res.rows.map((r) => ({
      id: String(r.id),
      tokenEmoji: String(r.token_emoji || "💐"),
      message: r.message ? String(r.message) : null,
      audioUrl: r.audio_url ? String(r.audio_url) : null,
      authorId: String(r.author_id),
      authorName: applyViewerName(relMap, String(r.author_id), String(r.author_name)).displayName,
      authorAvatarUrl: r.author_avatar_url ? String(r.author_avatar_url) : null,
      authorAvatarConfig: (r.author_avatar_config as Record<string, string> | null) || null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
  });
}

const wishSchema = z.object({
  tokenEmoji: z.string().min(1).max(8).default("💐"),
  message: z.string().max(400).optional(),
  audioUrl: z.string().max(400).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: spotId } = await context.params;
  const spotRes = await query<{ circle_id: string }>(
    "SELECT circle_id FROM care_spots WHERE id = $1 LIMIT 1",
    [spotId]
  );
  const spot = spotRes.rows[0];
  if (!spot) return NextResponse.json({ error: "Spot not found." }, { status: 404 });

  const membership = await assertCircleMember(user.id, spot.circle_id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = wishSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid wish." }, { status: 400 });

  await query(
    "INSERT INTO care_wishes (spot_id, author_id, token_emoji, message, audio_url) VALUES ($1,$2,$3,$4,$5)",
    [
      spotId,
      user.id,
      parsed.data.tokenEmoji,
      parsed.data.message?.trim() || null,
      parsed.data.audioUrl || null,
    ]
  );

  const xp = await awardXp(user.id, spot.circle_id, parsed.data.audioUrl ? 35 : 25, "Sent get-well wish");
  await touchCircleStreak(spot.circle_id);

  await sendPushToCircle({
    circleId: spot.circle_id,
    excludeUserId: user.id,
    actorUserId: user.id,
    actorBaseName: user.displayName,
    buildPayload: (name) => ({
      title: `${parsed.data.tokenEmoji} ${name} left a get-well wish`,
      body: parsed.data.message?.trim().slice(0, 110) || "Tap the map to send a wish too.",
      url: "/",
      tag: `fqh-care-${spotId}`,
    }),
  });

  return NextResponse.json({ ok: true, xp });
}
