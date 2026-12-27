import { z } from "zod";

export interface CircleSettings {
  // Quests & Cadence
  autoScheduleQuests: boolean;
  mainQuestDurationDays: number;
  bountyDurationDays: number;
  sideQuestDurationDays: number;
  sideQuestCadenceDays: number;
  maxActiveSideQuests: number;
  allowLateQuestSubmissions: boolean;
  showCompletedQuestsByDefault: boolean;
  completedQuestRetentionDays: number; // 0 = keep forever
  allowMembersToCreateQuests: boolean;

  // Gamification & Goals
  weeklyCoopGoalXp: number;
  monthlyStreakShields: number;
  dailySparkBonusXp: number;
  dailyStreakGraceDays: number;
  seniorVipXpMultiplier: number;

  // Privacy & Safety
  allowExactHomePins: boolean;
  defaultCareSpotDays: number;

  // Map & Feature Toggles
  defaultMapView: "3d" | "2d";
  enableDrone3dView: boolean;
  enableMapMissions: boolean;
  enableRealPlaceDrops: boolean;
  enableGeoRadar: boolean;
  enableCareSpots: boolean;
  enableMemorials: boolean;
  enablePorchMusic: boolean;
}

export const DEFAULT_CIRCLE_SETTINGS: CircleSettings = {
  autoScheduleQuests: true,
  mainQuestDurationDays: 7,
  bountyDurationDays: 7,
  sideQuestDurationDays: 7,
  sideQuestCadenceDays: 2,
  maxActiveSideQuests: 2,
  allowLateQuestSubmissions: true,
  showCompletedQuestsByDefault: false,
  completedQuestRetentionDays: 0,
  allowMembersToCreateQuests: true,

  weeklyCoopGoalXp: 500,
  monthlyStreakShields: 2,
  dailySparkBonusXp: 25,
  dailyStreakGraceDays: 2,
  seniorVipXpMultiplier: 1.5,

  allowExactHomePins: true,
  defaultCareSpotDays: 7,

  defaultMapView: "3d",
  enableDrone3dView: true,
  enableMapMissions: true,
  enableRealPlaceDrops: true,
  enableGeoRadar: true,
  enableCareSpots: true,
  enableMemorials: true,
  enablePorchMusic: true,
};

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampFloat(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
}

function toBool(val: unknown, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

export function normalizeCircleSettings(raw: unknown): CircleSettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_CIRCLE_SETTINGS;
  return {
    autoScheduleQuests: toBool(s.autoScheduleQuests, d.autoScheduleQuests),
    mainQuestDurationDays: clampInt(s.mainQuestDurationDays, d.mainQuestDurationDays, 1, 60),
    bountyDurationDays: clampInt(s.bountyDurationDays, d.bountyDurationDays, 1, 60),
    sideQuestDurationDays: clampInt(s.sideQuestDurationDays, d.sideQuestDurationDays, 1, 60),
    sideQuestCadenceDays: clampInt(s.sideQuestCadenceDays, d.sideQuestCadenceDays, 1, 30),
    maxActiveSideQuests: clampInt(s.maxActiveSideQuests, d.maxActiveSideQuests, 1, 5),
    allowLateQuestSubmissions: toBool(s.allowLateQuestSubmissions, d.allowLateQuestSubmissions),
    showCompletedQuestsByDefault: toBool(
      s.showCompletedQuestsByDefault,
      d.showCompletedQuestsByDefault
    ),
    completedQuestRetentionDays: clampInt(
      s.completedQuestRetentionDays,
      d.completedQuestRetentionDays,
      0,
      365
    ),
    allowMembersToCreateQuests: toBool(
      s.allowMembersToCreateQuests,
      d.allowMembersToCreateQuests
    ),

    weeklyCoopGoalXp: clampInt(s.weeklyCoopGoalXp, d.weeklyCoopGoalXp, 50, 10000),
    monthlyStreakShields: clampInt(s.monthlyStreakShields, d.monthlyStreakShields, 0, 10),
    dailySparkBonusXp: clampInt(s.dailySparkBonusXp, d.dailySparkBonusXp, 0, 200),
    dailyStreakGraceDays: clampInt(s.dailyStreakGraceDays, d.dailyStreakGraceDays, 1, 7),
    seniorVipXpMultiplier: clampFloat(s.seniorVipXpMultiplier, d.seniorVipXpMultiplier, 1, 3),

    allowExactHomePins: toBool(s.allowExactHomePins, d.allowExactHomePins),
    defaultCareSpotDays: clampInt(s.defaultCareSpotDays, d.defaultCareSpotDays, 1, 60),

    defaultMapView: s.defaultMapView === "2d" ? "2d" : s.defaultMapView === "3d" ? "3d" : d.defaultMapView,
    enableDrone3dView: toBool(s.enableDrone3dView, d.enableDrone3dView),
    enableMapMissions: toBool(s.enableMapMissions, d.enableMapMissions),
    enableRealPlaceDrops: toBool(s.enableRealPlaceDrops, d.enableRealPlaceDrops),
    enableGeoRadar: toBool(s.enableGeoRadar, d.enableGeoRadar),
    enableCareSpots: toBool(s.enableCareSpots, d.enableCareSpots),
    enableMemorials: toBool(s.enableMemorials, d.enableMemorials),
    enablePorchMusic: toBool(s.enablePorchMusic, d.enablePorchMusic),
  };
}

export const circleSettingsPatchSchema = z
  .object({
    autoScheduleQuests: z.boolean().optional(),
    mainQuestDurationDays: z.number().int().min(1).max(60).optional(),
    bountyDurationDays: z.number().int().min(1).max(60).optional(),
    sideQuestDurationDays: z.number().int().min(1).max(60).optional(),
    sideQuestCadenceDays: z.number().int().min(1).max(30).optional(),
    maxActiveSideQuests: z.number().int().min(1).max(5).optional(),
    allowLateQuestSubmissions: z.boolean().optional(),
    showCompletedQuestsByDefault: z.boolean().optional(),
    completedQuestRetentionDays: z.number().int().min(0).max(365).optional(),
    allowMembersToCreateQuests: z.boolean().optional(),

    weeklyCoopGoalXp: z.number().int().min(50).max(10000).optional(),
    monthlyStreakShields: z.number().int().min(0).max(10).optional(),
    dailySparkBonusXp: z.number().int().min(0).max(200).optional(),
    dailyStreakGraceDays: z.number().int().min(1).max(7).optional(),
    seniorVipXpMultiplier: z.number().min(1).max(3).optional(),

    allowExactHomePins: z.boolean().optional(),
    defaultCareSpotDays: z.number().int().min(1).max(60).optional(),

    defaultMapView: z.enum(["3d", "2d"]).optional(),
    enableDrone3dView: z.boolean().optional(),
    enableMapMissions: z.boolean().optional(),
    enableRealPlaceDrops: z.boolean().optional(),
    enableGeoRadar: z.boolean().optional(),
    enableCareSpots: z.boolean().optional(),
    enableMemorials: z.boolean().optional(),
    enablePorchMusic: z.boolean().optional(),
  })
  .strict();

export const CIRCLE_TYPE_OPTIONS = [
  { value: "primary_household", label: "Primary Household" },
  { value: "siblings_and_dad", label: "Siblings & Parents" },
  { value: "extended_cousins", label: "Extended Family & Cousins" },
  { value: "close_friends", label: "Close Friends" },
  { value: "all_hands_milestone", label: "All-Hands Milestone Events" },
] as const;
