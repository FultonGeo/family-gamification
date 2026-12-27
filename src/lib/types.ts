import type { HomeCustomization } from "./home-customizer";
import type { CircleSettings } from "./circle-settings";

export interface AvatarConfig {
  bg: string;
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyes: string;
  mouth: string;
  accessory: string;
  facialHair: string;
  shirtColor: string;
}

export interface AccessibilityPrefs {
  largeText: boolean;
  audioHints: boolean;
  highContrast: boolean;
  pushMuted?: boolean;
  pushSnoozedUntil?: string | null;
}

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  avatarConfig: AvatarConfig | null;
  cityLabel: string | null;
  homeAddress?: string | null;
  useExactPin?: boolean;
  sharedHomeHostId?: string | null;
  homeCustomization?: HomeCustomization | null;
  lat: number | null;
  lng: number | null;
  xp: number;
  dailyStreak?: number;
  unlockedBadges?: string[];
  activeTitle: string;
  unlockedTitles: string[];
  isSeniorVip: boolean;
  isAiOwner?: boolean;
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
  settings?: CircleSettings;
  createdAt: string;
}

export interface CircleMember {
  userId: string;
  displayName: string;
  realDisplayName?: string;
  myRelationship?: string | null;
  myCustomName?: string | null;
  email: string;
  avatarUrl: string | null;
  avatarConfig: AvatarConfig | null;
  cityLabel: string | null;
  homeAddress?: string | null;
  useExactPin?: boolean;
  sharedHomeHostId?: string | null;
  homeCustomization?: HomeCustomization | null;
  lat: number | null;
  lng: number | null;
  xp: number;
  dailyStreak?: number;
  unlockedBadges?: string[];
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
  authorAvatarUrl?: string | null;
  authorAvatarConfig?: AvatarConfig | null;
  authorRelationship: string;
  isSeniorVip: boolean;
  createdAt: string;
}

export interface ReactionItem {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarConfig?: AvatarConfig | null;
  relationshipLabel: string;
  reactionType: "heart" | "laugh" | "hug" | "comment";
  commentText: string | null;
  audioReplyUrl: string | null;
  createdAt: string;
}

export type PostKind = "memory" | "quote" | "recipe" | "capsule";

export interface VaultPost {
  id: string;
  circleId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorAvatarConfig?: AvatarConfig | null;
  authorTitle: string;
  authorRelationship: string;
  isSeniorVip: boolean;
  questId: string | null;
  postKind?: PostKind;
  unlockAt?: string | null;
  isSealed?: boolean;
  extraData?: Record<string, unknown>;
  visibilityScope?: string;
  visibilityLabel?: string | null;
  pulseReason?: string | null;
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

export interface FamilyWaveItem {
  id: string;
  fromUserId: string;
  fromName: string;
  fromAvatarUrl: string | null;
  fromAvatarConfig: AvatarConfig | null;
  toUserId: string | null;
  toName: string | null;
  emoji: string;
  message: string | null;
  createdAt: string;
}

export interface PendingCircleSummary {
  id: string;
  name: string;
  relationshipLabel: string;
  joinedAt: string;
}

export interface CircleGroupItem {
  id: string;
  name: string;
  emoji: string;
  memberIds: string[];
}

export interface CareSpotItem {
  id: string;
  honoreeName: string;
  spotKind: "hospital" | "recovery" | "vacation" | "milestone" | "reunion";
  title: string;
  placeLabel: string | null;
  privateNote: string | null;
  lat: number;
  lng: number;
  visibilityScope: "circle" | "group" | "people";
  targetGroupId: string | null;
  targetUserIds: string[];
  expiresAt: string;
  isClosed: boolean;
  createdBy: string;
  creatorName: string;
  wishCount: number;
  voiceWishCount: number;
}

export interface CareWishItem {
  id: string;
  tokenEmoji: string;
  message: string | null;
  audioUrl: string | null;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorAvatarConfig: AvatarConfig | null;
  createdAt: string;
}

export interface OfrendaItem {
  id: string;
  tier: 1 | 2 | 3;
  slotIndex: number;
  objectType: string;
  label: string | null;
  note: string | null;
  audioUrl: string | null;
  placedById: string;
  placedByName: string;
  createdAt: string;
}

export interface MemorialItem {
  id: string;
  fullName: string;
  maidenName: string | null;
  nicknames: string[];
  relationshipSummary: string | null;
  birthDate: string | null;
  passingDate: string | null;
  birthYear: number | null;
  passingYear: number | null;
  bio: string | null;
  favoriteSaying: string | null;
  favoriteSong: string | null;
  favoriteDish: string | null;
  portraitUrl: string | null;
  homeAddress: string | null;
  lat: number | null;
  lng: number | null;
  homeCustomization: HomeCustomization | null;
  createdBy: string;
  createdByName: string;
  coKeeperIds: string[];
  remembranceGlow: { isGlowing: boolean; reason: string | null };
  items: OfrendaItem[];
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
