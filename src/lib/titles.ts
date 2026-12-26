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
