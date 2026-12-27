export interface MapQuestMarker {
  id: string;
  questType: string;
  gameType: string;
  title: string;
  promptText: string;
  xpReward: number;
  targetUserName: string | null;
  submissionCount: number;
  hasSubmitted: boolean;
  lat: number;
  lng: number;
  locationLabel: string | null;
}

export interface GtaBlipStyle {
  symbol: string;
  badgeLabel: string;
  bg: string;
  border: string;
  text: string;
  glow: string;
  shape: "circle" | "diamond" | "hex";
}

export function getGtaQuestBlipStyle(
  questType: string,
  gameType: string
): GtaBlipStyle {
  if (questType === "bounty") {
    return {
      symbol: "★",
      badgeLabel: "VIP BOUNTY",
      bg: "#3B0764",
      border: "#F472B6",
      text: "#FDE047",
      glow: "rgba(244,114,182,0.85)",
      shape: "diamond",
    };
  }
  if (questType === "main") {
    return {
      symbol: "M",
      badgeLabel: "MAIN MISSION",
      bg: "#1A1430",
      border: "#F59E0B",
      text: "#FCD34D",
      glow: "rgba(245,158,11,0.9)",
      shape: "circle",
    };
  }
  if (
    gameType === "two_truths" ||
    gameType === "who_said_it" ||
    gameType === "mystery_sound" ||
    gameType === "family_trivia"
  ) {
    return {
      symbol: "?",
      badgeLabel: "MYSTERY ?",
      bg: "#052E16",
      border: "#34D399",
      text: "#6EE7B7",
      glow: "rgba(52,211,153,0.85)",
      shape: "circle",
    };
  }
  if (gameType === "then_vs_now") {
    return {
      symbol: "📷",
      badgeLabel: "PHOTO OP",
      bg: "#4C0519",
      border: "#FB7185",
      text: "#FFE4E6",
      glow: "rgba(251,113,133,0.85)",
      shape: "circle",
    };
  }
  if (gameType === "light_up_map" || gameType === "geo_guess") {
    return {
      symbol: "🧭",
      badgeLabel: "EXPLORE",
      bg: "#083344",
      border: "#22D3EE",
      text: "#A5F3FC",
      glow: "rgba(34,211,238,0.85)",
      shape: "circle",
    };
  }
  return {
    symbol: "S",
    badgeLabel: "SIDE QUEST",
    bg: "#1E1B4B",
    border: "#A78BFA",
    text: "#FFFFFF",
    glow: "rgba(167,139,250,0.85)",
    shape: "circle",
  };
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Places quests without explicit map coordinates neatly on a golden-angle ring
 * around pinned family homes (~0.35–0.85 mi away) so mission blips never
 * overlap each other or cover a family's 3D house.
 */
export function computeDeterministicQuestCoords(
  questId: string,
  index: number,
  anchors: Array<{ userId: string; lat: number; lng: number }>,
  targetUserId?: string | null
): { lat: number; lng: number } {
  const h = hashId(questId);
  const targetAnchor = targetUserId
    ? anchors.find((a) => a.userId === targetUserId)
    : undefined;
  const anchor =
    targetAnchor ||
    (anchors.length > 0
      ? anchors[index % anchors.length]
      : { lat: 39.8, lng: -83.0 });

  const radius = 0.005 + (h % 6) * 0.0014;
  const angleDeg = (index * 137.508 + (h % 60)) % 360;
  const angleRad = (angleDeg * Math.PI) / 180;

  return {
    lat: Number((anchor.lat + Math.sin(angleRad) * radius).toFixed(5)),
    lng: Number((anchor.lng + Math.cos(angleRad) * radius * 1.25).toFixed(5)),
  };
}
