import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

const submitSchema = z.object({
  submissionKind: z.enum(["entry", "vote", "guess"]).default("entry"),
  payload: z.record(z.string(), z.unknown()),
  shareToVault: z.boolean().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: questId } = await context.params;
  const parsed = submitSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid submission payload." }, { status: 400 });
  }

  const qRes = await query("SELECT * FROM quests WHERE id = $1 LIMIT 1", [questId]);
  const q = qRes.rows[0];
  if (!q) return NextResponse.json({ error: "Quest not found" }, { status: 404 });

  const circleId = String(q.circle_id);
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const gameType = String(q.game_type);
  const meta = (q.metadata || {}) as Record<string, unknown>;
  let payload = { ...parsed.data.payload };
  const submissionKind = parsed.data.submissionKind;

  // Special server-side handling for Geo-Guess distance via PostGIS!
  if (gameType === "geo_guess" && submissionKind === "guess") {
    const guessLat = Number(payload.lat);
    const guessLng = Number(payload.lng);
    const secretLat = Number(meta.secretLat);
    const secretLng = Number(meta.secretLng);

    if (
      Number.isFinite(guessLat) &&
      Number.isFinite(guessLng) &&
      Number.isFinite(secretLat) &&
      Number.isFinite(secretLng)
    ) {
      const distRes = await query<{ miles: number }>(
        `SELECT (ST_Distance(
           ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
           ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
         ) / 1609.344)::numeric(10, 1)::float AS miles`,
        [secretLng, secretLat, guessLng, guessLat]
      );
      payload = {
        ...payload,
        distanceMiles: distRes.rows[0]?.miles ?? 0,
      };
    }
  }

  // Two Truths author drafting updates quest metadata cleanly
  if (gameType === "two_truths" && submissionKind === "entry") {
    const statements = payload.statements;
    const lieIndex = Number(payload.lieIndex);
    if (Array.isArray(statements) && statements.length === 3 && [0, 1, 2].includes(lieIndex)) {
      const updatedMeta = {
        ...meta,
        statements,
        lieIndex,
        authorName: user.displayName,
      };
      await query(
        "UPDATE quests SET metadata = $2::jsonb, target_user_id = $3 WHERE id = $1",
        [questId, JSON.stringify(updatedMeta), user.id]
      );
    }
  }

  // Two Truths voter scoring
  if (gameType === "two_truths" && submissionKind === "vote") {
    const guessIndex = Number(payload.guessIndex);
    const lieIndex = Number(meta.lieIndex);
    payload = { ...payload, isCorrect: guessIndex === lieIndex };
  }

  await query(
    `INSERT INTO quest_submissions (quest_id, user_id, submission_kind, payload, is_revealed)
     VALUES ($1, $2, $3, $4::jsonb, true)
     ON CONFLICT (quest_id, user_id, submission_kind)
     DO UPDATE SET payload = EXCLUDED.payload, is_revealed = true, created_at = now()`,
    [questId, user.id, submissionKind, JSON.stringify(payload)]
  );

  // Also publish to the Vault if requested or for Light Up the Map / Then vs Now / Bounty answers
  if (
    parsed.data.shareToVault ||
    gameType === "light_up_map" ||
    gameType === "then_vs_now" ||
    (q.quest_type === "bounty" && gameType === "pass_the_story")
  ) {
    const text = String(payload.text || payload.answer || "");
    const audioUrl = payload.audioUrl ? String(payload.audioUrl) : null;
    const mediaUrls = Array.isArray(payload.mediaUrls)
      ? payload.mediaUrls.map(String)
      : payload.photoUrl
      ? [String(payload.photoUrl)]
      : [];
    const lat = payload.lat !== undefined ? Number(payload.lat) : null;
    const lng = payload.lng !== undefined ? Number(payload.lng) : null;
    const locLabel = payload.locationLabel ? String(payload.locationLabel) : null;

    if (text || audioUrl || mediaUrls.length > 0) {
      if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
        await query(
          `INSERT INTO posts_and_stories (
             circle_id, author_id, quest_id, title, content_text, media_urls, audio_url,
             location_point, location_label, is_pinned_landmark, landmark_year
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,ST_SetSRID(ST_MakePoint($8,$9),4326),$10,true,$11)`,
          [
            circleId,
            user.id,
            questId,
            String(q.title),
            text || null,
            mediaUrls,
            audioUrl,
            lng,
            lat,
            locLabel,
            payload.landmarkYear ? String(payload.landmarkYear) : new Date().getFullYear().toString(),
          ]
        );
      } else {
        await query(
          `INSERT INTO posts_and_stories (
             circle_id, author_id, quest_id, title, content_text, media_urls, audio_url
           ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [circleId, user.id, questId, String(q.title), text || null, mediaUrls, audioUrl]
        );
      }
    }
  }

  const targetAuthor = q.target_user_id ? String(q.target_user_id) : null;
  const baseXp =
    submissionKind === "vote" || submissionKind === "guess"
      ? 40
      : Number(q.xp_reward || 50);

  const xp = await awardXp(
    user.id,
    circleId,
    baseXp,
    `Completed quest turn: ${String(q.title)}`,
    targetAuthor
  );
  const streak = await touchCircleStreak(circleId);

  return NextResponse.json({
    ok: true,
    payload,
    xp,
    streak,
  });
}
