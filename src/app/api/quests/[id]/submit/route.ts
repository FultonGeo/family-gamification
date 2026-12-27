import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { loadCircleSettings } from "@/lib/circle-settings-server";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { sendPushToCircle } from "@/lib/push";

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

  if (String(q.status) !== "active") {
    const circleSettings = await loadCircleSettings(circleId);
    if (!circleSettings.allowLateQuestSubmissions) {
      return NextResponse.json(
        { error: "This quest has ended and is now view-only." },
        { status: 400 }
      );
    }
  }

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

  // Geo-Guess creator entry (allows auto-launched GG-* seeds to be set up by any member)
  if (gameType === "geo_guess" && submissionKind === "entry") {
    const secretLat = Number(payload.lat);
    const secretLng = Number(payload.lng);
    if (Number.isFinite(secretLat) && Number.isFinite(secretLng)) {
      const updatedMeta = {
        ...meta,
        secretLat,
        secretLng,
        secretLabel: String(payload.secretLabel || payload.locationLabel || "Mystery Spot").trim(),
        clueText: String(payload.clueText || payload.text || "").trim(),
        revealStory: String(payload.revealStory || payload.text || "").trim(),
        authorName: user.displayName,
      };
      await query(
        "UPDATE quests SET metadata = $2::jsonb, target_user_id = $3 WHERE id = $1",
        [questId, JSON.stringify(updatedMeta), user.id]
      );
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

  // Check whether this user already submitted this kind so re-edits don't duplicate XP or Vault posts
  const existingSubRes = await query<{ id: string }>(
    `SELECT id FROM quest_submissions
      WHERE quest_id = $1 AND user_id = $2 AND submission_kind = $3
      LIMIT 1`,
    [questId, user.id, submissionKind]
  );
  const isUpdate = Boolean(existingSubRes.rows[0]);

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
      const existingPostRes = await query<{ id: string }>(
        `SELECT id FROM posts_and_stories
          WHERE quest_id = $1 AND author_id = $2
          LIMIT 1`,
        [questId, user.id]
      );
      const existingPostId = existingPostRes.rows[0]?.id;

      if (existingPostId) {
        if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
          await query(
            `UPDATE posts_and_stories
                SET content_text = $2,
                    media_urls = $3,
                    audio_url = $4,
                    location_point = ST_SetSRID(ST_MakePoint($5,$6),4326),
                    location_label = $7,
                    is_pinned_landmark = true
              WHERE id = $1`,
            [existingPostId, text || null, mediaUrls, audioUrl, lng, lat, locLabel]
          );
        } else {
          await query(
            `UPDATE posts_and_stories
                SET content_text = $2,
                    media_urls = $3,
                    audio_url = $4
              WHERE id = $1`,
            [existingPostId, text || null, mediaUrls, audioUrl]
          );
        }
      } else if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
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

  const xp = isUpdate
    ? { awarded: 0, multiplierApplied: false, totalXp: user.xp, newlyUnlockedTitles: [] }
    : await awardXp(
        user.id,
        circleId,
        baseXp,
        `Completed quest turn: ${String(q.title)}`,
        targetAuthor
      );
  const streak = await touchCircleStreak(circleId);

  if (!isUpdate) {
    await sendPushToCircle({
      circleId,
      excludeUserId: user.id,
      actorUserId: user.id,
      actorBaseName: user.displayName,
      buildPayload: (name) => ({
        title: `✨ ${name} completed a family quest!`,
        body: String(q.title),
        url: "/quests",
        tag: `fqh-quest-${questId}`,
      }),
    });
  }

  return NextResponse.json({
    ok: true,
    updated: isUpdate,
    payload,
    xp,
    streak,
  });
}
