import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const filter = req.nextUrl.searchParams.get("filter") || "all";
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let extraFilter = "";
  if (filter === "audio") extraFilter = "AND p.audio_url IS NOT NULL";
  else if (filter === "landmarks") extraFilter = "AND p.is_pinned_landmark = true";
  else if (filter === "quests") extraFilter = "AND p.quest_id IS NOT NULL";

  const postsRes = await query(
    `SELECT p.id, p.circle_id, p.author_id, p.quest_id, p.title, p.content_text,
            p.media_urls, p.audio_url, ST_Y(p.location_point) AS lat, ST_X(p.location_point) AS lng,
            p.location_label, p.is_pinned_landmark, p.landmark_year, p.created_at,
            u.display_name AS author_name, u.active_title AS author_title, u.is_senior_vip,
            COALESCE(cm.relationship_label, 'Family') AS author_relationship
       FROM posts_and_stories p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN circle_memberships cm
         ON cm.circle_id = p.circle_id AND cm.user_id = p.author_id
      WHERE p.circle_id = $1 ${extraFilter}
      ORDER BY p.created_at DESC
      LIMIT 60`,
    [circleId]
  );

  const postIds = postsRes.rows.map((r) => String(r.id));
  const reactionsByPost = new Map<string, unknown[]>();

  if (postIds.length > 0) {
    const reactRes = await query(
      `SELECT r.id, r.post_id, r.user_id, r.reaction_type, r.comment_text,
              r.audio_reply_url, r.created_at, u.display_name,
              COALESCE(cm.relationship_label, 'Family') AS relationship_label
         FROM reactions r
         JOIN users u ON u.id = r.user_id
         JOIN posts_and_stories p ON p.id = r.post_id
         LEFT JOIN circle_memberships cm
           ON cm.circle_id = p.circle_id AND cm.user_id = r.user_id
        WHERE r.post_id = ANY($1::uuid[])
        ORDER BY r.created_at ASC`,
      [postIds]
    );
    for (const r of reactRes.rows) {
      const pid = String(r.post_id);
      if (!reactionsByPost.has(pid)) reactionsByPost.set(pid, []);
      reactionsByPost.get(pid)!.push({
        id: String(r.id),
        userId: String(r.user_id),
        displayName: String(r.display_name),
        relationshipLabel: String(r.relationship_label),
        reactionType: String(r.reaction_type),
        commentText: r.comment_text ? String(r.comment_text) : null,
        audioReplyUrl: r.audio_reply_url ? String(r.audio_reply_url) : null,
        createdAt: new Date(String(r.created_at)).toISOString(),
      });
    }
  }

  return NextResponse.json({
    posts: postsRes.rows.map((p) => ({
      id: String(p.id),
      circleId: String(p.circle_id),
      authorId: String(p.author_id),
      authorName: String(p.author_name),
      authorTitle: String(p.author_title || "Family Explorer"),
      authorRelationship: String(p.author_relationship),
      isSeniorVip: Boolean(p.is_senior_vip),
      questId: p.quest_id ? String(p.quest_id) : null,
      title: p.title ? String(p.title) : null,
      contentText: p.content_text ? String(p.content_text) : null,
      mediaUrls: Array.isArray(p.media_urls) ? p.media_urls.map(String) : [],
      audioUrl: p.audio_url ? String(p.audio_url) : null,
      lat: p.lat !== null && p.lat !== undefined ? Number(p.lat) : null,
      lng: p.lng !== null && p.lng !== undefined ? Number(p.lng) : null,
      locationLabel: p.location_label ? String(p.location_label) : null,
      isPinnedLandmark: Boolean(p.is_pinned_landmark),
      landmarkYear: p.landmark_year ? String(p.landmark_year) : null,
      createdAt: new Date(String(p.created_at)).toISOString(),
      reactions: reactionsByPost.get(String(p.id)) || [],
    })),
  });
}

const createPostSchema = z.object({
  circleId: z.string().uuid(),
  title: z.string().max(120).optional(),
  contentText: z.string().max(2000).optional(),
  mediaUrls: z.array(z.string().max(400)).max(6).optional(),
  audioUrl: z.string().max(400).optional(),
  locationLabel: z.string().max(120).optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isPinnedLandmark: z.boolean().optional(),
  landmarkYear: z.string().max(16).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = createPostSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid story data." }, { status: 400 });
    }
    const d = parsed.data;
    const membership = await assertCircleMember(user.id, d.circleId);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    if (!d.contentText?.trim() && !d.audioUrl && (!d.mediaUrls || d.mediaUrls.length === 0)) {
      return NextResponse.json(
        { error: "Add a story note, voice recording, or photo." },
        { status: 400 }
      );
    }

    const hasPoint = d.lat !== undefined && d.lng !== undefined;
    const res = await query<{ id: string }>(
      hasPoint
        ? `INSERT INTO posts_and_stories (
             circle_id, author_id, title, content_text, media_urls, audio_url,
             location_point, location_label, is_pinned_landmark, landmark_year
           ) VALUES ($1,$2,$3,$4,$5,$6,ST_SetSRID(ST_MakePoint($7,$8),4326),$9,$10,$11)
           RETURNING id`
        : `INSERT INTO posts_and_stories (
             circle_id, author_id, title, content_text, media_urls, audio_url,
             location_label, is_pinned_landmark, landmark_year
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           RETURNING id`,
      hasPoint
        ? [
            d.circleId,
            user.id,
            d.title?.trim() || null,
            d.contentText?.trim() || null,
            d.mediaUrls || [],
            d.audioUrl || null,
            d.lng,
            d.lat,
            d.locationLabel?.trim() || null,
            Boolean(d.isPinnedLandmark),
            d.landmarkYear?.trim() || null,
          ]
        : [
            d.circleId,
            user.id,
            d.title?.trim() || null,
            d.contentText?.trim() || null,
            d.mediaUrls || [],
            d.audioUrl || null,
            d.locationLabel?.trim() || null,
            Boolean(d.isPinnedLandmark),
            d.landmarkYear?.trim() || null,
          ]
    );

    // Reward voice memories and landmark pins warmly
    const baseXp = d.audioUrl ? 90 : d.isPinnedLandmark ? 80 : 50;
    const xp = await awardXp(
      user.id,
      d.circleId,
      baseXp,
      d.audioUrl ? "Recorded a voice memory" : "Shared a Vault memory"
    );
    const streak = await touchCircleStreak(d.circleId);

    return NextResponse.json({
      ok: true,
      postId: res.rows[0].id,
      xp,
      streak,
    });
  } catch (err) {
    console.error("create post error:", err);
    return NextResponse.json({ error: "Could not save memory." }, { status: 500 });
  }
}
