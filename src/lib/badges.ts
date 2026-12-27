import { query } from "./db";
import { BADGE_CATALOG, BADGE_MAP, type BadgeDef } from "./badge-catalog";

export { BADGE_CATALOG, BADGE_MAP };
export type { BadgeDef };

export async function getUserBadgeIds(userId: string): Promise<string[]> {
  try {
    const res = await query<{ badge_id: string }>(
      "SELECT badge_id FROM user_badges WHERE user_id = $1 ORDER BY unlocked_at ASC",
      [userId]
    );
    return res.rows.map((r) => String(r.badge_id));
  } catch {
    return [];
  }
}

/**
 * Evaluates all badge milestones for a user and grants any newly earned ones.
 * Idempotent via UNIQUE (user_id, badge_id).
 */
export async function evaluateAndGrantBadges(userId: string): Promise<string[]> {
  try {
    const existingRes = await query<{ badge_id: string }>(
      "SELECT badge_id FROM user_badges WHERE user_id = $1",
      [userId]
    );
    const existing = new Set(existingRes.rows.map((r) => String(r.badge_id)));

    const statsRes = await query<{
      total_posts: number;
      voice_posts: number;
      capsule_posts: number;
      recipe_posts: number;
      quote_posts: number;
      total_reactions: number;
      voice_replies: number;
      vip_reactions: number;
      baby_reactions: number;
      total_waves: number;
      wordle_wins: number;
      conn_wins: number;
      trivia_high: number;
      game_wins: number;
      daily_streak: number;
    }>(
      `SELECT
        (SELECT count(*)::int FROM posts_and_stories WHERE author_id = $1) AS total_posts,
        (SELECT count(*)::int FROM posts_and_stories WHERE author_id = $1 AND audio_url IS NOT NULL) AS voice_posts,
        (SELECT count(*)::int FROM posts_and_stories WHERE author_id = $1 AND post_kind = 'capsule') AS capsule_posts,
        (SELECT count(*)::int FROM posts_and_stories WHERE author_id = $1 AND post_kind = 'recipe') AS recipe_posts,
        (SELECT count(*)::int FROM posts_and_stories WHERE author_id = $1 AND post_kind = 'quote') AS quote_posts,
        (SELECT count(*)::int FROM reactions WHERE user_id = $1) AS total_reactions,
        (SELECT count(*)::int FROM reactions WHERE user_id = $1 AND audio_reply_url IS NOT NULL) AS voice_replies,
        (SELECT count(*)::int FROM reactions r
           JOIN posts_and_stories p ON p.id = r.post_id
           JOIN users u ON u.id = p.author_id
          WHERE r.user_id = $1 AND u.is_senior_vip = true AND p.author_id <> $1) AS vip_reactions,
        (SELECT count(*)::int FROM reactions r
           JOIN posts_and_stories p ON p.id = r.post_id
          WHERE r.user_id = $1 AND COALESCE((p.extra_data->>'babySafeWatermark')::boolean, false) = true) AS baby_reactions,
        (SELECT count(*)::int FROM family_waves WHERE from_user_id = $1) AS total_waves,
        (SELECT count(*)::int FROM daily_puzzle_plays WHERE user_id = $1 AND puzzle_type = 'wordle' AND solved = true) AS wordle_wins,
        (SELECT count(*)::int FROM daily_puzzle_plays WHERE user_id = $1 AND puzzle_type = 'connections' AND solved = true) AS conn_wins,
        (SELECT count(*)::int FROM trivia_scores WHERE user_id = $1 AND total > 0 AND (score::float / total::float) >= 0.8) AS trivia_high,
        (SELECT count(*)::int FROM async_games WHERE winner_user_id = $1) AS game_wins,
        COALESCE((SELECT daily_streak FROM users WHERE id = $1), 0) AS daily_streak`,
      [userId]
    );

    const s = statsRes.rows[0];
    if (!s) return [];

    const candidates: string[] = [];
    if (s.total_posts >= 1) candidates.push("first_memory");
    if (s.voice_posts >= 1 || s.voice_replies >= 1) candidates.push("voice_keeper");
    if (s.capsule_posts >= 1) candidates.push("time_traveler");
    if (s.recipe_posts >= 1) candidates.push("family_chef");
    if (s.quote_posts >= 1) candidates.push("quote_collector");
    if (s.total_reactions >= 5) candidates.push("warmth_giver");
    if (s.total_waves >= 1) candidates.push("wave_maker");
    if (s.vip_reactions >= 1) candidates.push("cross_gen_hero");
    if (s.baby_reactions >= 1) candidates.push("baby_cheerleader");
    if (s.wordle_wins >= 1) candidates.push("wordle_wiz");
    if (s.conn_wins >= 1) candidates.push("connections_pro");
    if (s.trivia_high >= 1) candidates.push("trivia_ace");
    if (s.game_wins >= 1) candidates.push("game_winner");
    if (s.daily_streak >= 3) candidates.push("streak_spark");

    const newlyUnlocked: string[] = [];
    for (const bid of candidates) {
      if (existing.has(bid)) continue;
      const ins = await query(
        "INSERT INTO user_badges (user_id, badge_id) VALUES ($1, $2) ON CONFLICT (user_id, badge_id) DO NOTHING RETURNING badge_id",
        [userId, bid]
      );
      if (ins.rows[0]) newlyUnlocked.push(bid);
    }

    return newlyUnlocked;
  } catch (err) {
    console.warn("evaluateAndGrantBadges skipped:", err);
    return [];
  }
}
