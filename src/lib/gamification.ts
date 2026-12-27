import { query } from "./db";
import { evaluateAndGrantBadges } from "./badges";
import { DEFAULT_CIRCLE_SETTINGS } from "./circle-settings";
import { loadCircleSettings } from "./circle-settings-server";
import { computeTitlesForXp, nextTitleInfo, TITLE_THRESHOLDS, type TitleThreshold } from "./titles";

export { computeTitlesForXp, nextTitleInfo, TITLE_THRESHOLDS };
export type { TitleThreshold };

export interface AwardXpResult {
  awarded: number;
  multiplierApplied: boolean;
  totalXp: number;
  newlyUnlockedTitles: string[];
  dailyBonusAwarded: number;
  dailyStreak: number;
  newlyUnlockedBadges: string[];
}

function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBetweenUtc(prevDate: string | null, currDate: string): number {
  if (!prevDate) return 999;
  const p = new Date(`${prevDate}T00:00:00Z`).getTime();
  const c = new Date(`${currDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(p) || !Number.isFinite(c)) return 999;
  return Math.round((c - p) / 86400000);
}

/**
 * Awards XP to a user:
 * - Applies a 1.5x Cross-Generational Bonus when encouraging/replying to a Senior VIP.
 * - Awards a gentle +25 Daily Spark Bonus on a user's first action each UTC day,
 *   with a forgiving 2-day grace window so busy days don't crush streaks!
 * - Evaluates collectible trophy badges idempotently.
 */
export async function awardXp(
  userId: string,
  circleId: string | null,
  baseXp: number,
  reason: string,
  targetAuthorId?: string | null
): Promise<AwardXpResult> {
  const circleSettings = circleId
    ? await loadCircleSettings(circleId).catch(() => DEFAULT_CIRCLE_SETTINGS)
    : DEFAULT_CIRCLE_SETTINGS;

  let multiplierApplied = false;
  if (targetAuthorId && targetAuthorId !== userId && circleSettings.seniorVipXpMultiplier > 1) {
    const targetRes = await query<{ is_senior_vip: boolean }>(
      "SELECT is_senior_vip FROM users WHERE id = $1",
      [targetAuthorId]
    );
    if (targetRes.rows[0]?.is_senior_vip) {
      multiplierApplied = true;
    }
  }

  // Check forgiving Daily Spark bonus (first XP event of the UTC day)
  const today = utcDateKey(new Date());
  const streakCheck = await query<{ daily_streak: number; last_daily_date: string | null }>(
    "SELECT daily_streak, last_daily_date FROM users WHERE id = $1",
    [userId]
  );
  const currentStreak = Number(streakCheck.rows[0]?.daily_streak || 0);
  const lastDaily = streakCheck.rows[0]?.last_daily_date || null;

  let dailyBonusAwarded = 0;
  let nextStreak = currentStreak;
  if (lastDaily !== today) {
    const gap = daysBetweenUtc(lastDaily, today);
    nextStreak = gap <= circleSettings.dailyStreakGraceDays ? Math.max(1, currentStreak + 1) : 1;
    dailyBonusAwarded = circleSettings.dailySparkBonusXp;
  }

  const actionXp = multiplierApplied
    ? Math.round(baseXp * circleSettings.seniorVipXpMultiplier)
    : baseXp;
  const awarded = actionXp + dailyBonusAwarded;

  const userRes = await query<{ xp: number; unlocked_titles: string[] }>(
    `UPDATE users
       SET xp = xp + $2,
           daily_streak = $3,
           last_daily_date = $4,
           last_active_at = now()
     WHERE id = $1
     RETURNING xp, unlocked_titles`,
    [userId, awarded, nextStreak, today]
  );

  const row = userRes.rows[0];
  const totalXp = row?.xp ?? awarded;
  const existingTitles = new Set(row?.unlocked_titles ?? ["Family Explorer"]);
  const earned = computeTitlesForXp(totalXp);
  const newlyUnlockedTitles = earned.filter((t) => !existingTitles.has(t));

  if (newlyUnlockedTitles.length > 0) {
    const merged = Array.from(new Set([...existingTitles, ...earned]));
    await query(
      "UPDATE users SET unlocked_titles = $2, active_title = $3 WHERE id = $1",
      [userId, merged, newlyUnlockedTitles[newlyUnlockedTitles.length - 1]]
    );
  }

  await query(
    "INSERT INTO xp_events (user_id, circle_id, amount, reason) VALUES ($1, $2, $3, $4)",
    [
      userId,
      circleId,
      awarded,
      [
        reason,
        multiplierApplied ? `(${circleSettings.seniorVipXpMultiplier}x Senior Spotlight bonus)` : "",
        dailyBonusAwarded ? `(+${dailyBonusAwarded} Daily Spark)` : "",
      ]
        .filter(Boolean)
        .join(" "),
    ]
  );

  const newlyUnlockedBadges = await evaluateAndGrantBadges(userId);

  return {
    awarded,
    multiplierApplied,
    totalXp,
    newlyUnlockedTitles,
    dailyBonusAwarded,
    dailyStreak: nextStreak,
    newlyUnlockedBadges,
  };
}

function getIsoWeekKey(date: Date): string {
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function weekDifference(prevWeekKey: string | null, currWeekKey: string): number {
  if (!prevWeekKey) return 0;
  if (prevWeekKey === currWeekKey) return 0;
  const [py, pw] = prevWeekKey.split("-W").map(Number);
  const [cy, cw] = currWeekKey.split("-W").map(Number);
  if (!py || !pw || !cy || !cw) return 2;
  return (cy - py) * 52 + (cw - pw);
}

/**
 * Updates a Circle's weekly streak and automatically replenishes or spends
 * Streak Shields so vacations, illnesses, or quiet weeks never punish families.
 */
export async function touchCircleStreak(circleId: string): Promise<{
  streakWeeks: number;
  streakShields: number;
  shieldUsed: boolean;
}> {
  const now = new Date();
  const currWeek = getIsoWeekKey(now);
  const currMonth = getMonthKey(now);

  const circleSettings = await loadCircleSettings(circleId).catch(() => DEFAULT_CIRCLE_SETTINGS);
  const monthlyShieldCap = circleSettings.monthlyStreakShields;

  const res = await query<{
    streak_weeks: number;
    streak_shields: number;
    last_shield_grant_month: string | null;
    last_active_week: string | null;
  }>(
    "SELECT streak_weeks, streak_shields, last_shield_grant_month, last_active_week FROM circles WHERE id = $1",
    [circleId]
  );
  const circle = res.rows[0];
  if (!circle) return { streakWeeks: 1, streakShields: monthlyShieldCap, shieldUsed: false };

  let shields = circle.streak_shields;
  let grantMonth = circle.last_shield_grant_month;
  if (grantMonth !== currMonth) {
    shields = monthlyShieldCap === 0 ? 0 : Math.max(shields, monthlyShieldCap);
    grantMonth = currMonth;
  }

  let weeks = circle.streak_weeks;
  let shieldUsed = false;

  if (circle.last_active_week !== currWeek) {
    const diff = weekDifference(circle.last_active_week, currWeek);
    if (!circle.last_active_week) {
      weeks = Math.max(1, weeks);
    } else if (diff === 1) {
      weeks += 1;
    } else if (diff === 2 && shields > 0) {
      shields -= 1;
      weeks += 1;
      shieldUsed = true;
    } else if (diff > 1) {
      weeks = 1;
    }
  }

  await query(
    `UPDATE circles
       SET streak_weeks = $2,
           streak_shields = $3,
           last_shield_grant_month = $4,
           last_active_week = $5
     WHERE id = $1`,
    [circleId, weeks, shields, grantMonth, currWeek]
  );

  return { streakWeeks: weeks, streakShields: shields, shieldUsed };
}

/**
 * Deterministically obscures exact coordinates to approximate city/neighborhood level
 * (~2-4 km jitter) so private home addresses are never exposed on the family map.
 */
export function fuzzCoordinates(lat: number, lng: number, seedStr = ""): { lat: number; lng: number } {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const angle = ((hash >>> 0) % 360) * (Math.PI / 180);
  const offsetDeg = 0.018 + (((hash >>> 8) % 100) / 100) * 0.015; // ~2.0 to 3.7 km
  return {
    lat: Number((lat + Math.sin(angle) * offsetDeg).toFixed(4)),
    lng: Number((lng + Math.cos(angle) * offsetDeg).toFixed(4)),
  };
}
