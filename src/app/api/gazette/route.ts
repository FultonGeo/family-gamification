import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { loadCircleSettings } from "@/lib/circle-settings-server";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [relMap, circleSettings] = await Promise.all([
    loadViewerRelationshipMap(circleId, user.id),
    loadCircleSettings(circleId),
  ]);
  const weeklyCoopGoalXp = circleSettings.weeklyCoopGoalXp;

  const now = new Date();
  const monthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const weekStart = new Date(now.getTime() - 7 * 86400000);

  const [statsRes, topStoryRes, topGamerRes, topQuoteRes, weeklyBoardRes, circleXpRes, editorialRes] = await Promise.all([
    query(
      `SELECT
        (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2) AS memories,
        (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND cardinality(media_urls) > 0) AS photos,
        (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND audio_url IS NOT NULL) AS voice_notes,
        (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND post_kind = 'recipe') AS recipes,
        (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND post_kind = 'capsule') AS capsules,
        (SELECT count(*)::int FROM reactions r JOIN posts_and_stories p ON p.id = r.post_id WHERE p.circle_id = $1 AND r.created_at >= $2) AS reactions_count,
        (SELECT count(*)::int FROM family_waves WHERE circle_id = $1 AND created_at >= $2) AS waves_count,
        COALESCE((SELECT sum(amount)::int FROM xp_events WHERE circle_id = $1 AND created_at >= $2), 0) AS month_xp`,
      [circleId, monthStart]
    ),
    query(
      `SELECT u.id, u.display_name, count(*)::int AS cnt
         FROM posts_and_stories p JOIN users u ON u.id = p.author_id
        WHERE p.circle_id = $1 AND p.created_at >= $2
        GROUP BY u.id, u.display_name
        ORDER BY cnt DESC LIMIT 1`,
      [circleId, monthStart]
    ),
    query(
      `SELECT u.id, u.display_name, count(*)::int AS wins
         FROM async_games g JOIN users u ON u.id = g.winner_user_id
        WHERE g.circle_id = $1 AND g.last_move_at >= $2
        GROUP BY u.id, u.display_name
        ORDER BY wins DESC LIMIT 1`,
      [circleId, monthStart]
    ),
    query(
      `SELECT p.content_text, p.extra_data, u.id AS author_id, u.display_name AS author_name
         FROM posts_and_stories p JOIN users u ON u.id = p.author_id
        WHERE p.circle_id = $1 AND p.post_kind = 'quote'
        ORDER BY p.created_at DESC LIMIT 1`,
      [circleId]
    ),
    query(
      `SELECT u.id, u.display_name, u.avatar_url, u.avatar_config, u.active_title,
              COALESCE(sum(xe.amount), 0)::int AS week_xp
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
         LEFT JOIN xp_events xe ON xe.user_id = u.id AND xe.circle_id = $1 AND xe.created_at >= $2
        WHERE cm.circle_id = $1
        GROUP BY u.id, u.display_name, u.avatar_url, u.avatar_config, u.active_title
        ORDER BY week_xp DESC, u.xp DESC
        LIMIT 10`,
      [circleId, weekStart]
    ),
    query<{ week_total: number }>(
      `SELECT COALESCE(sum(amount), 0)::int AS week_total
         FROM xp_events
        WHERE circle_id = $1 AND created_at >= $2`,
      [circleId, weekStart]
    ),
    query(
      `SELECT title, payload, created_at
         FROM ai_artifacts
        WHERE circle_id = $1 AND artifact_type = 'gazette_editorial' AND is_published = true
        ORDER BY created_at DESC LIMIT 1`,
      [circleId]
    ),
  ]);

  const s = statsRes.rows[0] || {};
  const weeklyCircleXp = Number(circleXpRes.rows[0]?.week_total || 0);

  return NextResponse.json({
    monthLabel,
    stats: {
      memories: Number(s.memories || 0),
      photos: Number(s.photos || 0),
      voiceNotes: Number(s.voice_notes || 0),
      recipes: Number(s.recipes || 0),
      capsules: Number(s.capsules || 0),
      reactions: Number(s.reactions_count || 0),
      waves: Number(s.waves_count || 0),
      monthXp: Number(s.month_xp || 0),
    },
    highlights: {
      topStoryteller: topStoryRes.rows[0]
        ? {
            name: applyViewerName(
              relMap,
              String(topStoryRes.rows[0].id),
              String(topStoryRes.rows[0].display_name)
            ).displayName,
            count: Number(topStoryRes.rows[0].cnt),
          }
        : null,
      topGamer: topGamerRes.rows[0]
        ? {
            name: applyViewerName(
              relMap,
              String(topGamerRes.rows[0].id),
              String(topGamerRes.rows[0].display_name)
            ).displayName,
            wins: Number(topGamerRes.rows[0].wins),
          }
        : null,
      featuredQuote: topQuoteRes.rows[0]
        ? {
            text: String(topQuoteRes.rows[0].content_text || ""),
            speaker: String(
              (topQuoteRes.rows[0].extra_data as { speaker?: string } | null)?.speaker ||
                applyViewerName(
                  relMap,
                  String(topQuoteRes.rows[0].author_id),
                  String(topQuoteRes.rows[0].author_name)
                ).displayName
            ),
          }
        : null,
    },
    coopGoal: {
      currentXp: weeklyCircleXp,
      targetXp: weeklyCoopGoalXp,
      progressPct: Math.min(100, Math.round((weeklyCircleXp / weeklyCoopGoalXp) * 100)),
      reached: weeklyCircleXp >= weeklyCoopGoalXp,
    },
    weeklyLeaderboard: weeklyBoardRes.rows.map((r) => ({
      userId: String(r.id),
      displayName: applyViewerName(relMap, String(r.id), String(r.display_name)).displayName,
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      avatarConfig: (r.avatar_config as Record<string, string> | null) || null,
      activeTitle: String(r.active_title || "Family Explorer"),
      weekXp: Number(r.week_xp || 0),
    })),
    editorial: editorialRes.rows[0]
      ? {
          title: String(editorialRes.rows[0].title),
          ...(editorialRes.rows[0].payload as Record<string, unknown>),
          createdAt: new Date(String(editorialRes.rows[0].created_at)).toISOString(),
        }
      : null,
  });
}
