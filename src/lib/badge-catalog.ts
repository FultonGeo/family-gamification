export interface BadgeDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  category: "stories" | "warmth" | "games" | "ritual";
}

export const BADGE_CATALOG: BadgeDef[] = [
  {
    id: "first_memory",
    name: "First Spark",
    emoji: "📸",
    description: "Shared your very first family memory in The Vault.",
    category: "stories",
  },
  {
    id: "voice_keeper",
    name: "Voice Keeper",
    emoji: "🎙️",
    description: "Recorded a voice story or voice reply for the family.",
    category: "stories",
  },
  {
    id: "time_traveler",
    name: "Time Traveler",
    emoji: "⏳",
    description: "Sealed a Time Capsule letter for a future day.",
    category: "stories",
  },
  {
    id: "family_chef",
    name: "Heirloom Chef",
    emoji: "🍲",
    description: "Saved a family recipe card in The Vault.",
    category: "stories",
  },
  {
    id: "quote_collector",
    name: "Quote Collector",
    emoji: "💬",
    description: "Captured a hilarious or sweet line on the Quote Wall.",
    category: "stories",
  },
  {
    id: "warmth_giver",
    name: "Heart Giver",
    emoji: "💛",
    description: "Left 5 or more Hearts, Laughs, Hugs, or replies.",
    category: "warmth",
  },
  {
    id: "wave_maker",
    name: "Wave Maker",
    emoji: "👋",
    description: "Sent a Thinking of You wave to brighten someone's day.",
    category: "warmth",
  },
  {
    id: "cross_gen_hero",
    name: "Cross-Gen Hero",
    emoji: "🌟",
    description: "Replied to or celebrated a Senior VIP family member.",
    category: "warmth",
  },
  {
    id: "baby_cheerleader",
    name: "Memory Cheerleader",
    emoji: "👶",
    description: "Left warmth on a baby-safe protected photo memory.",
    category: "warmth",
  },
  {
    id: "wordle_wiz",
    name: "Wordle Wiz",
    emoji: "🟩",
    description: "Solved a Daily Family Wordle.",
    category: "games",
  },
  {
    id: "connections_pro",
    name: "Connections Pro",
    emoji: "🧩",
    description: "Solved a Daily 4×4 Family Connections puzzle.",
    category: "games",
  },
  {
    id: "trivia_ace",
    name: "Trivia Ace",
    emoji: "🧠",
    description: "Scored 80% or higher on a Trivia Arcade round.",
    category: "games",
  },
  {
    id: "game_winner",
    name: "Arcade Champ",
    emoji: "🏆",
    description: "Won a turn-based game match in your Circle.",
    category: "games",
  },
  {
    id: "streak_spark",
    name: "3-Day Spark",
    emoji: "🔥",
    description: "Kept your personal Daily Spark going 3 days in a row.",
    category: "ritual",
  },
];

export const BADGE_MAP: Record<string, BadgeDef> = Object.fromEntries(
  BADGE_CATALOG.map((b) => [b.id, b])
);
