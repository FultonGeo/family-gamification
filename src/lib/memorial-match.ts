export interface OfrendaObjectDef {
  id: string;
  label: string;
  emoji: string;
  meaning: string;
  defaultTier: 1 | 2 | 3;
}

export const OFRENDA_OBJECTS: OfrendaObjectDef[] = [
  { id: "candle", label: "Candle", emoji: "🕯️", meaning: "Lighting the path home", defaultTier: 2 },
  { id: "marigold", label: "Marigolds", emoji: "🌼", meaning: "Guiding flower (cempasúchil)", defaultTier: 3 },
  { id: "coffee", label: "Coffee / Tea", emoji: "☕", meaning: "A favorite warm cup", defaultTier: 2 },
  { id: "dish", label: "Favorite Dish", emoji: "🍲", meaning: "Meals we still remember", defaultTier: 3 },
  { id: "song", label: "Favorite Song", emoji: "🎵", meaning: "Music that brings them near", defaultTier: 2 },
  { id: "photo", label: "Framed Photo", emoji: "📷", meaning: "Cherished snapshot", defaultTier: 1 },
  { id: "letter", label: "Letter", emoji: "💌", meaning: "Words from the heart", defaultTier: 3 },
  { id: "butterfly", label: "Monarch", emoji: "🦋", meaning: "Visiting spirit", defaultTier: 1 },
  { id: "rose", label: "Rose", emoji: "🌹", meaning: "Everlasting love", defaultTier: 2 },
  { id: "keepsake", label: "Keepsake", emoji: "🎣", meaning: "Hobby or treasured item", defaultTier: 3 },
];

export const OFRENDA_OBJECT_MAP: Record<string, OfrendaObjectDef> = Object.fromEntries(
  OFRENDA_OBJECTS.map((o) => [o.id, o])
);

const REL_SYNONYMS: Record<string, string> = {
  mom: "mother",
  mama: "mother",
  momma: "mother",
  madre: "mother",
  mother: "mother",
  dad: "father",
  papa: "father",
  daddy: "father",
  padre: "father",
  father: "father",
  grandma: "grandmother",
  nana: "grandmother",
  granny: "grandmother",
  abuela: "grandmother",
  abuelita: "grandmother",
  grammy: "grandmother",
  grandmother: "grandmother",
  grandpa: "grandfather",
  gramps: "grandfather",
  abuelo: "grandfather",
  abuelito: "grandfather",
  poppop: "grandfather",
  grandfather: "grandfather",
  aunt: "aunt",
  auntie: "aunt",
  tia: "aunt",
  uncle: "uncle",
  tio: "uncle",
};

function norm(s: string | null | undefined): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function nameSimilarity(a: string, b: string): number {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  return 1 - levenshtein(na, nb) / maxLen;
}

function extractRelToken(raw: string | null | undefined): string | null {
  const tokens = norm(raw).split(" ");
  for (const t of tokens) {
    if (REL_SYNONYMS[t]) return REL_SYNONYMS[t];
  }
  return null;
}

export interface MemorialCandidate {
  fullName: string;
  maidenName?: string | null;
  nicknames?: string[];
  relationshipSummary?: string | null;
  birthYear?: number | null;
  passingYear?: number | null;
}

export interface ExistingMemorialForMatch {
  id: string;
  fullName: string;
  maidenName?: string | null;
  nicknames?: string[];
  relationshipSummary?: string | null;
  birthYear?: number | null;
  passingYear?: number | null;
  createdByName?: string;
}

export interface DuplicateMatchResult {
  memorial: ExistingMemorialForMatch;
  score: number;
  reasons: string[];
}

/**
 * Smart Anti-Duplicate Matcher
 * Detects matching memorials even when siblings use different labels
 * (e.g., "Mary Parker" vs "Mom" vs maiden name "Mary Miller" with same birth year).
 */
export function findPotentialDuplicateMemorials(
  candidate: MemorialCandidate,
  existing: ExistingMemorialForMatch[]
): DuplicateMatchResult[] {
  const candNames = [
    candidate.fullName,
    candidate.maidenName || "",
    ...(candidate.nicknames || []),
  ].map(norm).filter(Boolean);

  const candRel =
    extractRelToken(candidate.relationshipSummary) || extractRelToken(candidate.fullName);

  const results: DuplicateMatchResult[] = [];

  for (const m of existing) {
    let score = 0;
    const reasons: string[] = [];

    const existingNames = [
      m.fullName,
      m.maidenName || "",
      ...(m.nicknames || []),
    ].map(norm).filter(Boolean);

    // 1. Direct or fuzzy name / maiden / nickname match
    let bestSim = 0;
    for (const cn of candNames) {
      for (const en of existingNames) {
        const sim = nameSimilarity(cn, en);
        if (sim > bestSim) bestSim = sim;
        // Also check first+last overlap
        if (cn.length >= 3 && en.length >= 3 && (cn.includes(en) || en.includes(cn))) {
          bestSim = Math.max(bestSim, 0.85);
        }
      }
    }

    if (bestSim >= 0.92) {
      score += 65;
      reasons.push("Matching name");
    } else if (bestSim >= 0.72) {
      score += 45;
      reasons.push("Similar name or maiden name");
    }

    // 2. Relationship synonym match (e.g. "Mom" === "Mother" === "Mama")
    const exRel = extractRelToken(m.relationshipSummary) || extractRelToken(m.fullName);
    if (candRel && exRel && candRel === exRel) {
      score += 40;
      reasons.push(`Same relationship (${candRel})`);
    }

    // 3. Birth year match (±2 years)
    if (candidate.birthYear && m.birthYear) {
      const diff = Math.abs(candidate.birthYear - m.birthYear);
      if (diff === 0) {
        score += 35;
        reasons.push(`Same birth year (${m.birthYear})`);
      } else if (diff <= 2) {
        score += 20;
        reasons.push("Similar birth year");
      }
    }

    // 4. Passing year match (±1 year)
    if (candidate.passingYear && m.passingYear) {
      const diff = Math.abs(candidate.passingYear - m.passingYear);
      if (diff === 0) {
        score += 35;
        reasons.push(`Same passing year (${m.passingYear})`);
      } else if (diff === 1) {
        score += 20;
        reasons.push("Similar passing year");
      }
    }

    if (score >= 40) {
      results.push({ memorial: m, score: Math.min(100, score), reasons });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Remembrance Day Golden Glow
 * Lights up a loved one's 3D Ofrenda & map pin around their birthday,
 * passing anniversary, or Día de los Muertos (Nov 1–2).
 */
export function getRemembranceGlow(
  birthDate: string | null | undefined,
  passingDate: string | null | undefined,
  now: Date = new Date()
): { isGlowing: boolean; reason: string | null } {
  const m = now.getMonth() + 1;
  const d = now.getDate();

  if (m === 11 && (d === 1 || d === 2)) {
    return { isGlowing: true, reason: "Día de los Muertos Remembrance" };
  }

  const checkMonthDay = (raw: string | null | undefined, label: string) => {
    if (!raw) return null;
    const match = /(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (!match) return null;
    const targetMonth = Number(match[2]);
    const targetDay = Number(match[3]);
    const thisYear = new Date(Date.UTC(now.getFullYear(), targetMonth - 1, targetDay));
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const diffDays = Math.abs(Math.round((thisYear.getTime() - today.getTime()) / 86400000));
    if (diffDays <= 2) return label;
    return null;
  };

  const bdayHit = checkMonthDay(birthDate, "Birthday Remembrance");
  if (bdayHit) return { isGlowing: true, reason: bdayHit };

  const annivHit = checkMonthDay(passingDate, "Anniversary Remembrance");
  if (annivHit) return { isGlowing: true, reason: annivHit };

  return { isGlowing: false, reason: null };
}
