import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { pickThrowbackPost, rankVaultPosts } from "@/lib/feed-ranking";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToCircle } from "@/lib/push";
import type { PostKind, VaultPost } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const filter = req.nextUrl.searchParams.get("filter") || "all";
  const sort = req.nextUrl.searchParams.get("sort") || "pulse";
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  let extraFilter = "";
  if (filter === "audio") extraFilter = "AND p.audio_url IS NOT NULL";
  else if (filter === "photos") extraFilter = "AND cardinality(p.media_urls) > 0";
  else if (filter === "landmarks") extraFilter = "AND p.is_pinned_landmark = true";
  else if (filter === "quests") extraFilter = "AND p.quest_id IS NOT NULL";
  else if (filter === "recipes") extraFilter = "AND p.post_kind = 'recipe'";
  else if (filter === "quotes") extraFilter = "AND p.post_kind = 'quote'";
  else if (filter === "capsules") extraFilter = "AND p.post_kind = 'capsule'";

  const postsRes = await query(
    `SELECT p.id, p.circle_id, p.author_id, p.quest_id, p.post_kind, p.unlock_at, p.extra_data,
            p.visibility_scope, p.target_group_id, p.target_user_ids, cg.name AS target_group_name,
            p.title, p.content_text, p.media_urls, p.audio_url,
            ST_Y(p.location_point) AS lat, ST_X(p.location_point) AS lng,
            p.location_label, p.is_pinned_landmark, p.landmark_year, p.created_at,
            u.display_name AS author_name, u.avatar_url AS author_avatar_url,
            u.avatar_config AS author_avatar_config,
            u.active_title AS author_title, u.is_senior_vip,
            COALESCE(cm.relationship_label, 'Family') AS author_relationship
       FROM posts_and_stories p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN circle_memberships cm
         ON cm.circle_id = p.circle_id AND cm.user_id = p.author_id
       LEFT JOIN circle_groups cg ON cg.id = p.target_group_id
      WHERE p.circle_id = $1 ${extraFilter}
        AND (
          p.author_id = $2
          OR COALESCE(p.visibility_scope, 'circle') = 'circle'
          OR (p.visibility_scope = 'people' AND $2 = ANY(p.target_user_ids))
          OR (p.visibility_scope = 'group' AND EXISTS (
                SELECT 1 FROM circle_group_members gm
                 WHERE gm.group_id = p.target_group_id AND gm.user_id = $2
             ))
        )
      ORDER BY p.created_at DESC
      LIMIT 80`,
    [circleId, user.id]
  );

  const postIds = postsRes.rows.map((r) => String(r.id));
  const reactionsByPost = new Map<string, VaultPost["reactions"]>();

  if (postIds.length > 0) {
    const reactRes = await query(
      `SELECT r.id, r.post_id, r.user_id, r.reaction_type, r.comment_text,
              r.audio_reply_url, r.created_at, u.display_name,
              u.avatar_url, u.avatar_config,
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
      const resolvedReactor = applyViewerName(
        relMap,
        String(r.user_id),
        String(r.display_name),
        String(r.relationship_label)
      );
      reactionsByPost.get(pid)!.push({
        id: String(r.id),
        userId: String(r.user_id),
        displayName: resolvedReactor.displayName,
        avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
        avatarConfig: (r.avatar_config as unknown as VaultPost["authorAvatarConfig"]) || null,
        relationshipLabel: resolvedReactor.relationshipLabel,
        reactionType: String(r.reaction_type) as "heart" | "laugh" | "hug" | "comment",
        commentText: r.comment_text ? String(r.comment_text) : null,
        audioReplyUrl: r.audio_reply_url ? String(r.audio_reply_url) : null,
        createdAt: new Date(String(r.created_at)).toISOString(),
      });
    }
  }

  const now = Date.now();
  const mapped: VaultPost[] = postsRes.rows.map((p) => {
    const postKind = (String(p.post_kind || "memory") as PostKind) || "memory";
    const unlockAt = p.unlock_at ? new Date(String(p.unlock_at)).toISOString() : null;
    // Server-side Time Capsule seal: NEVER expose content before unlock_at!
    const isSealed =
      postKind === "capsule" && unlockAt !== null && new Date(unlockAt).getTime() > now;

    const resolvedAuthor = applyViewerName(
      relMap,
      String(p.author_id),
      String(p.author_name),
      String(p.author_relationship)
    );
    return {
      id: String(p.id),
      circleId: String(p.circle_id),
      authorId: String(p.author_id),
      authorName: resolvedAuthor.displayName,
      authorAvatarUrl: p.author_avatar_url ? String(p.author_avatar_url) : null,
      authorAvatarConfig: (p.author_avatar_config as unknown as VaultPost["authorAvatarConfig"]) || null,
      authorTitle: String(p.author_title || "Family Explorer"),
      authorRelationship: resolvedAuthor.relationshipLabel,
      isSeniorVip: Boolean(p.is_senior_vip),
      questId: p.quest_id ? String(p.quest_id) : null,
      postKind,
      unlockAt,
      isSealed,
      extraData: (p.extra_data as Record<string, unknown>) || {},
      visibilityScope: String(p.visibility_scope || "circle"),
      visibilityLabel:
        String(p.visibility_scope || "circle") === "group"
          ? String(p.target_group_name || "Private Group")
          : String(p.visibility_scope || "circle") === "people"
          ? `${Array.isArray(p.target_user_ids) ? p.target_user_ids.length : 1} Selected Family`
          : null,
      pulseReason: null,
      title: p.title ? String(p.title) : null,
      contentText: isSealed ? null : p.content_text ? String(p.content_text) : null,
      mediaUrls: isSealed ? [] : Array.isArray(p.media_urls) ? p.media_urls.map(String) : [],
      audioUrl: isSealed ? null : p.audio_url ? String(p.audio_url) : null,
      lat: p.lat !== null && p.lat !== undefined ? Number(p.lat) : null,
      lng: p.lng !== null && p.lng !== undefined ? Number(p.lng) : null,
      locationLabel: p.location_label ? String(p.location_label) : null,
      isPinnedLandmark: Boolean(p.is_pinned_landmark),
      landmarkYear: p.landmark_year ? String(p.landmark_year) : null,
      createdAt: new Date(String(p.created_at)).toISOString(),
      reactions: isSealed ? [] : reactionsByPost.get(String(p.id)) || [],
    };
  });

  // Load viewed post IDs for Smart "Family Pulse" scoring
  const viewedSet = new Set<string>();
  if (sort === "pulse" && postIds.length > 0) {
    try {
      const viewsRes = await query<{ post_id: string }>(
        "SELECT post_id FROM post_views WHERE user_id = $1 AND post_id = ANY($2::uuid[])",
        [user.id, postIds]
      );
      for (const v of viewsRes.rows) viewedSet.add(String(v.post_id));

      // Mark returned posts as seen asynchronously for future visits
      const unseenIds = postIds.filter((id) => !viewedSet.has(id)).slice(0, 40);
      if (unseenIds.length > 0) {
        query(
          `INSERT INTO post_views (post_id, user_id)
           SELECT unnest($1::uuid[]), $2
           ON CONFLICT DO NOTHING`,
          [unseenIds, user.id]
        ).catch(() => {});
      }
    } catch {
      // Ignore if post_views isn't ready yet
    }
  }

  const finalPosts =
    sort === "pulse" ? rankVaultPosts(mapped, user.id, viewedSet, now) : mapped;
  const throwback =
    filter === "all" ? pickThrowbackPost(mapped, now) : null;

  return NextResponse.json({
    sort,
    posts: finalPosts,
    throwback,
  });
}

const createPostSchema = z.object({
  circleId: z.string().uuid(),
  postKind: z.enum(["memory", "quote", "recipe", "capsule"]).optional(),
  unlockAt: z.string().max(40).optional().nullable(),
  extraData: z.record(z.string(), z.unknown()).optional(),
  title: z.string().max(120).optional(),
  contentText: z.string().max(3000).optional(),
  mediaUrls: z.array(z.string().max(400)).max(6).optional(),
  audioUrl: z.string().max(400).optional(),
  locationLabel: z.string().max(120).optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isPinnedLandmark: z.boolean().optional(),
  landmarkYear: z.string().max(16).optional(),
  visibilityScope: z.enum(["circle", "group", "people"]).optional(),
  targetGroupId: z.string().uuid().nullable().optional(),
  targetUserIds: z.array(z.string().uuid()).max(40).optional(),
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

    const postKind = d.postKind || "memory";
    if (!d.contentText?.trim() && !d.audioUrl && (!d.mediaUrls || d.mediaUrls.length === 0) && postKind !== "recipe") {
      return NextResponse.json(
        { error: "Add a story note, voice recording, or photo." },
        { status: 400 }
      );
    }

    let unlockAtDate: Date | null = null;
    if (postKind === "capsule" && d.unlockAt) {
      const parsedDate = new Date(d.unlockAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Please pick a valid unlock date." }, { status: 400 });
      }
      unlockAtDate = parsedDate;
    }

    const visScope = d.visibilityScope || "circle";
    const tGroup = visScope === "group" ? d.targetGroupId || null : null;
    const tUsers = visScope === "people" ? Array.from(new Set(d.targetUserIds || [])) : [];

    const hasPoint = d.lat !== undefined && d.lng !== undefined;
    const res = await query<{ id: string }>(
      hasPoint
        ? `INSERT INTO posts_and_stories (
             circle_id, author_id, post_kind, unlock_at, extra_data,
             visibility_scope, target_group_id, target_user_ids,
             title, content_text, media_urls, audio_url,
             location_point, location_label, is_pinned_landmark, landmark_year
           ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8::uuid[],$9,$10,$11,$12,ST_SetSRID(ST_MakePoint($13,$14),4326),$15,$16,$17)
           RETURNING id`
        : `INSERT INTO posts_and_stories (
             circle_id, author_id, post_kind, unlock_at, extra_data,
             visibility_scope, target_group_id, target_user_ids,
             title, content_text, media_urls, audio_url,
             location_label, is_pinned_landmark, landmark_year
           ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8::uuid[],$9,$10,$11,$12,$13,$14,$15)
           RETURNING id`,
      hasPoint
        ? [
            d.circleId,
            user.id,
            postKind,
            unlockAtDate,
            JSON.stringify(d.extraData || {}),
            visScope,
            tGroup,
            tUsers,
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
            postKind,
            unlockAtDate,
            JSON.stringify(d.extraData || {}),
            visScope,
            tGroup,
            tUsers,
            d.title?.trim() || null,
            d.contentText?.trim() || null,
            d.mediaUrls || [],
            d.audioUrl || null,
            d.locationLabel?.trim() || null,
            Boolean(d.isPinnedLandmark),
            d.landmarkYear?.trim() || null,
          ]
    );

    const baseXp =
      postKind === "capsule"
        ? 95
        : postKind === "recipe"
        ? 85
        : postKind === "quote"
        ? 55
        : d.audioUrl
        ? 90
        : d.isPinnedLandmark
        ? 80
        : 50;

    const reasonLabel =
      postKind === "capsule"
        ? "Sealed a Time Capsule letter"
        : postKind === "recipe"
        ? "Shared a family recipe"
        : postKind === "quote"
        ? "Added to the Quote Wall"
        : d.audioUrl
        ? "Recorded a voice memory"
        : "Shared a Vault memory";

    const xp = await awardXp(user.id, d.circleId, baseXp, reasonLabel);
    const streak = await touchCircleStreak(d.circleId);

    await sendPushToCircle({
      circleId: d.circleId,
      excludeUserId: user.id,
      actorUserId: user.id,
      actorBaseName: user.displayName,
      visibilityScope: visScope,
      targetGroupId: tGroup,
      targetUserIds: tUsers,
      buildPayload: (name) => ({
        title:
          postKind === "capsule"
            ? `⏳ ${name} sealed a Time Capsule`
            : postKind === "recipe"
            ? `🍲 ${name} shared a family recipe`
            : postKind === "quote"
            ? `💬 ${name} added a family quote`
            : d.audioUrl
            ? `🎙️ ${name} shared a voice memory`
            : `📸 ${name} shared a new memory`,
        body:
          d.title?.trim() ||
          d.contentText?.trim().slice(0, 110) ||
          "Tap to open the Family Vault.",
        url: "/vault",
        tag: "fqh-vault",
      }),
    });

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
