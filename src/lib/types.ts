export interface AccessibilityPrefs {
  largeText: boolean;
  audioHints: boolean;
  highContrast: boolean;
}

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  cityLabel: string | null;
  lat: number | null;
  lng: number | null;
  xp: number;
  activeTitle: string;
  unlockedTitles: string[];
  isSeniorVip: boolean;
  accessibilityPrefs: AccessibilityPrefs;
  lastActiveAt: string;
}

export interface CircleSummary {
  id: string;
  name: string;
  circleType: string;
  inviteToken: string;
  streakWeeks: number;
  streakShields: number;
  role: string;
  relationshipLabel: string;
  memberCount: number;
  createdAt: string;
}

export interface CircleMember {
  userId: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  cityLabel: string | null;
  lat: number | null;
  lng: number | null;
  xp: number;
  activeTitle: string;
  isSeniorVip: boolean;
  relationshipLabel: string;
  role: string;
  lastActiveAt: string;
  isRecentlyActive: boolean;
}

export interface LandmarkPin {
  id: string;
  title: string;
  contentText: string | null;
  audioUrl: string | null;
  mediaUrls: string[];
  lat: number;
  lng: number;
  locationLabel: string | null;
  landmarkYear: string | null;
  authorId: string;
  authorName: string;
  authorRelationship: string;
  isSeniorVip: boolean;
  createdAt: string;
}

export interface ReactionItem {
  id: string;
  userId: string;
  displayName: string;
  relationshipLabel: string;
  reactionType: "heart" | "laugh" | "hug" | "comment";
  commentText: string | null;
  audioReplyUrl: string | null;
  createdAt: string;
}

export interface VaultPost {
  id: string;
  circleId: string;
  authorId: string;
  authorName: string;
  authorTitle: string;
  authorRelationship: string;
  isSeniorVip: boolean;
  questId: string | null;
  title: string | null;
  contentText: string | null;
  mediaUrls: string[];
  audioUrl: string | null;
  lat: number | null;
  lng: number | null;
  locationLabel: string | null;
  isPinnedLandmark: boolean;
  landmarkYear: string | null;
  createdAt: string;
  reactions: ReactionItem[];
}

export type QuestType = "main" | "side" | "bounty";
export type GameType =
  | "pass_the_story"
  | "then_vs_now"
  | "who_said_it"
  | "light_up_map"
  | "two_truths"
  | "geo_guess"
  | "mystery_sound"
  | "family_trivia";

export interface QuestListItem {
  id: string;
  circleId: string;
  templateId: string | null;
  questType: QuestType;
  gameType: GameType;
  title: string;
  promptText: string;
  xpReward: number;
  targetUserId: string | null;
  targetUserName: string | null;
  metadata: Record<string, unknown>;
  expiresAt: string | null;
  status: string;
  createdAt: string;
  submissionCount: number;
  hasSubmitted: boolean;
}
