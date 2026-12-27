export interface TitleThreshold {
  minXp: number;
  title: string;
}

export const TITLE_THRESHOLDS: TitleThreshold[] = [
  { minXp: 0, title: "Family Explorer" },
  { minXp: 200, title: "Story Spark" },
  { minXp: 500, title: "Memory Keeper" },
  { minXp: 1000, title: "Master Storyteller" },
  { minXp: 2000, title: "Family Historian" },
  { minXp: 3500, title: "Vault Legend" },
  { minXp: 5500, title: "Heritage Guardian" },
  { minXp: 7500, title: "Circle Legend" },
  { minXp: 10000, title: "Family Luminary" },
];

export function computeTitlesForXp(xp: number): string[] {
  return TITLE_THRESHOLDS.filter((t) => xp >= t.minXp).map((t) => t.title);
}

export function nextTitleInfo(xp: number): {
  current: string;
  next: string | null;
  remaining: number;
} {
  let current = TITLE_THRESHOLDS[0].title;
  let next: TitleThreshold | null = null;
  for (const t of TITLE_THRESHOLDS) {
    if (xp >= t.minXp) current = t.title;
    else if (!next) next = t;
  }
  return {
    current,
    next: next ? next.title : null,
    remaining: next ? next.minXp - xp : 0,
  };
}

export interface LevelInfo {
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  progressPct: number;
  rankName: string;
}

/**
 * Smooth progression curve across Levels 1–50.
 * Level L -> L+1 requires L * 120 incremental XP so early levels feel joyful
 * and higher levels stay exciting for long-term family engagement.
 */
export function computeLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  let remaining = safeXp;

  while (level < 50) {
    const needed = level * 120;
    if (remaining < needed) {
      return {
        level,
        currentXpInLevel: remaining,
        xpForNextLevel: needed,
        progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
        rankName: nextTitleInfo(safeXp).current,
      };
    }
    remaining -= needed;
    level += 1;
  }

  return {
    level: 50,
    currentXpInLevel: remaining,
    xpForNextLevel: 50 * 120,
    progressPct: 100,
    rankName: nextTitleInfo(safeXp).current,
  };
}
