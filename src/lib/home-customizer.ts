export type HouseStyle =
  | "craftsman"
  | "cottage"
  | "villa"
  | "cabin"
  | "townhouse"
  | "bungalow"
  | "treehouse";

export type SkyMood = "sunset" | "daylight" | "midnight" | "snow";
export type VehicleType = "pickup" | "sports" | "suv" | "van" | "convertible" | "none";
export type CardTheme = "hearth" | "vice" | "arcade" | "forest" | "midnight";

export type RoofStyle = "gable" | "hip" | "flat" | "gambrel" | "aframe";
export type WallMaterial = "siding" | "brick" | "stone" | "stucco" | "wood";
export type GarageSide = "none" | "left" | "right";
export type DoorPosition = "left" | "center" | "right";

export interface HouseBlueprint {
  stories: 1 | 2 | 3;
  roofStyle: RoofStyle;
  wallMaterial: WallMaterial;
  trimColor: string;
  doorPosition: DoorPosition;
  hasGarage: boolean;
  garageSide: GarageSide;
  garageDoors: 1 | 2;
  hasPorch: boolean;
  hasChimney: boolean;
  hasShutters: boolean;
  shutterColor: string;
  windowCount: number;
  rotationDeg: number;
  aiSummary: string;
}

export interface AnthemTrack {
  trackId?: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  previewUrl: string;
  trackUrl?: string | null;
}

export interface HomeCustomization {
  houseStyle: HouseStyle;
  wallColor: string;
  roofColor: string;
  doorColor: string;
  skyMood: SkyMood;
  vehicle: VehicleType;
  yardItems: string[];
  nickname: string;
  statusBanner: string;
  anthem: string;
  anthemTrack?: AnthemTrack | null;
  bio: string;
  cardTheme: CardTheme;
  housePhotoUrl: string | null;
  blueprint?: HouseBlueprint;
}

export function isTrustedAppleHost(url: unknown, allowMediaPrefix = false): url is string {
  if (typeof url !== "string" || !url.trim()) return false;
  if (allowMediaPrefix && url.startsWith("/api/media/")) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "apple.com" ||
      host.endsWith(".apple.com") ||
      host === "mzstatic.com" ||
      host.endsWith(".mzstatic.com")
    );
  } catch {
    return false;
  }
}

export const ROOF_STYLES: Array<{ id: RoofStyle; label: string }> = [
  { id: "gable", label: "Gable" },
  { id: "hip", label: "Hip" },
  { id: "flat", label: "Flat" },
  { id: "gambrel", label: "Gambrel" },
  { id: "aframe", label: "A-Frame" },
];

export const WALL_MATERIALS: Array<{ id: WallMaterial; label: string }> = [
  { id: "siding", label: "Siding" },
  { id: "brick", label: "Brick" },
  { id: "stone", label: "Stone" },
  { id: "stucco", label: "Stucco" },
  { id: "wood", label: "Wood" },
];

export const DEFAULT_HOUSE_BLUEPRINT: HouseBlueprint = {
  stories: 2,
  roofStyle: "gable",
  wallMaterial: "siding",
  trimColor: "#F8FAFC",
  doorPosition: "center",
  hasGarage: false,
  garageSide: "none",
  garageDoors: 2,
  hasPorch: true,
  hasChimney: true,
  hasShutters: false,
  shutterColor: "#1F2937",
  windowCount: 4,
  rotationDeg: 180,
  aiSummary: "",
};

export function defaultBlueprintForStyle(style: HouseStyle): HouseBlueprint {
  switch (style) {
    case "townhouse":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 3, roofStyle: "flat", wallMaterial: "brick", hasPorch: false, windowCount: 6 };
    case "villa":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 2, roofStyle: "flat", wallMaterial: "stucco", hasChimney: false, hasPorch: true, windowCount: 4 };
    case "cabin":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 1, roofStyle: "gable", wallMaterial: "wood", hasChimney: true, hasPorch: true, windowCount: 2 };
    case "bungalow":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 1, roofStyle: "hip", wallMaterial: "siding", hasPorch: true, windowCount: 2 };
    case "cottage":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 1, roofStyle: "gable", wallMaterial: "stone", hasShutters: true, shutterColor: "#1E3A2F", windowCount: 2 };
    case "treehouse":
      return { ...DEFAULT_HOUSE_BLUEPRINT, stories: 1, roofStyle: "gable", wallMaterial: "wood", hasChimney: false, hasPorch: false, windowCount: 2 };
    default:
      return { ...DEFAULT_HOUSE_BLUEPRINT };
  }
}

export function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export function normalizeHouseBlueprint(
  raw: unknown,
  styleFallback: HouseStyle = "craftsman"
): HouseBlueprint {
  const base = defaultBlueprintForStyle(styleFallback);
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<HouseBlueprint>;
  const storiesRaw = Number(obj.stories);
  const stories: 1 | 2 | 3 =
    storiesRaw === 1 ? 1 : storiesRaw === 3 ? 3 : storiesRaw === 2 ? 2 : base.stories;
  const roofStyle: RoofStyle = ROOF_STYLES.some((r) => r.id === obj.roofStyle)
    ? (obj.roofStyle as RoofStyle)
    : base.roofStyle;
  const wallMaterial: WallMaterial = WALL_MATERIALS.some((m) => m.id === obj.wallMaterial)
    ? (obj.wallMaterial as WallMaterial)
    : base.wallMaterial;
  const doorPosition: DoorPosition =
    obj.doorPosition === "left" || obj.doorPosition === "right" || obj.doorPosition === "center"
      ? obj.doorPosition
      : base.doorPosition;
  const garageSide: GarageSide =
    obj.garageSide === "left" || obj.garageSide === "right" || obj.garageSide === "none"
      ? obj.garageSide
      : base.garageSide;
  const hasGarage =
    typeof obj.hasGarage === "boolean" ? obj.hasGarage : garageSide !== "none";
  const resolvedGarageSide: GarageSide = hasGarage
    ? garageSide === "none"
      ? "right"
      : garageSide
    : "none";
  const garageDoors: 1 | 2 = Number(obj.garageDoors) === 1 ? 1 : 2;
  const winCount = Number(obj.windowCount);
  const rawRot = Number(obj.rotationDeg);
  const rotationDeg = Number.isFinite(rawRot)
    ? ((Math.round(rawRot) % 360) + 360) % 360
    : base.rotationDeg;

  return {
    stories,
    roofStyle,
    wallMaterial,
    trimColor: isValidHexColor(obj.trimColor) ? obj.trimColor.trim() : base.trimColor,
    doorPosition,
    hasGarage,
    garageSide: resolvedGarageSide,
    garageDoors,
    hasPorch: typeof obj.hasPorch === "boolean" ? obj.hasPorch : base.hasPorch,
    hasChimney: typeof obj.hasChimney === "boolean" ? obj.hasChimney : base.hasChimney,
    hasShutters: typeof obj.hasShutters === "boolean" ? obj.hasShutters : base.hasShutters,
    shutterColor: isValidHexColor(obj.shutterColor) ? obj.shutterColor.trim() : base.shutterColor,
    windowCount: Number.isFinite(winCount) ? Math.min(6, Math.max(2, Math.round(winCount))) : base.windowCount,
    rotationDeg,
    aiSummary: typeof obj.aiSummary === "string" ? obj.aiSummary.slice(0, 180) : "",
  };
}

export const DEFAULT_HOME_CUSTOMIZATION: HomeCustomization = {
  houseStyle: "craftsman",
  wallColor: "#F5EFE6",
  roofColor: "#4A3B32",
  doorColor: "#C2410C",
  skyMood: "sunset",
  vehicle: "suv",
  yardItems: ["pine", "lights"],
  nickname: "",
  statusBanner: "Welcome to our crib!",
  anthem: "",
  anthemTrack: null,
  bio: "",
  cardTheme: "hearth",
  housePhotoUrl: null,
  blueprint: { ...DEFAULT_HOUSE_BLUEPRINT },
};

export const HOUSE_STYLES: Array<{ id: HouseStyle; label: string; emoji: string }> = [
  { id: "craftsman", label: "Craftsman", emoji: "🏡" },
  { id: "cottage", label: "Cottage", emoji: "🏠" },
  { id: "villa", label: "Villa", emoji: "🏛️" },
  { id: "cabin", label: "Cabin", emoji: "🪵" },
  { id: "townhouse", label: "Townhouse", emoji: "🏘️" },
  { id: "bungalow", label: "Bungalow", emoji: "🌴" },
  { id: "treehouse", label: "Treehouse", emoji: "🌳" },
];

export const WALL_COLORS = [
  { id: "cream", hex: "#F5EFE6", label: "Cream" },
  { id: "sage", hex: "#D1E2D5", label: "Sage" },
  { id: "sky", hex: "#D6E6F2", label: "Coastal" },
  { id: "coral", hex: "#F6D5C9", label: "Vice Coral" },
  { id: "butter", hex: "#FCEFC7", label: "Honey" },
  { id: "brick", hex: "#C87A62", label: "Brick" },
  { id: "slate", hex: "#475569", label: "Slate" },
  { id: "cedar", hex: "#A47551", label: "Cedar" },
];

export const ROOF_COLORS = [
  { id: "espresso", hex: "#4A3B32", label: "Espresso" },
  { id: "terracotta", hex: "#B45309", label: "Terracotta" },
  { id: "charcoal", hex: "#1F2937", label: "Charcoal" },
  { id: "teal", hex: "#0F766E", label: "Miami Teal" },
  { id: "crimson", hex: "#991B1B", label: "Barn Red" },
  { id: "navy", hex: "#1E3A8A", label: "Navy" },
  { id: "forest", hex: "#14532D", label: "Forest" },
  { id: "plum", hex: "#6B21A8", label: "Neon Plum" },
];

export const DOOR_COLORS = [
  { id: "terracotta", hex: "#C2410C", label: "Terracotta" },
  { id: "gold", hex: "#D97706", label: "Gold" },
  { id: "emerald", hex: "#1E6B52", label: "Emerald" },
  { id: "cobalt", hex: "#2563EB", label: "Cobalt" },
  { id: "rose", hex: "#E11D48", label: "Vice Pink" },
  { id: "espresso", hex: "#231F1D", label: "Espresso" },
  { id: "teal", hex: "#0D9488", label: "Teal" },
  { id: "cream", hex: "#FDFBF7", label: "White" },
];

export const SKY_MOODS: Array<{ id: SkyMood; label: string; emoji: string }> = [
  { id: "sunset", label: "Vice Sunset", emoji: "🌅" },
  { id: "daylight", label: "Daylight", emoji: "☀️" },
  { id: "midnight", label: "Neon Night", emoji: "🌃" },
  { id: "snow", label: "Snow Dusk", emoji: "❄️" },
];

export const VEHICLES: Array<{ id: VehicleType; label: string; emoji: string }> = [
  { id: "suv", label: "SUV", emoji: "🚙" },
  { id: "sports", label: "Sports Car", emoji: "🏎️" },
  { id: "pickup", label: "Pickup", emoji: "🛻" },
  { id: "convertible", label: "Classic", emoji: "🚗" },
  { id: "van", label: "Road Van", emoji: "🚐" },
  { id: "none", label: "No Car", emoji: "🚫" },
];

export const YARD_ITEMS: Array<{ id: string; label: string; emoji: string }> = [
  { id: "palm", label: "Palm Tree", emoji: "🌴" },
  { id: "pine", label: "Pine Tree", emoji: "🌲" },
  { id: "firepit", label: "Fire Pit", emoji: "🔥" },
  { id: "hoop", label: "B-Ball Hoop", emoji: "🏀" },
  { id: "doghouse", label: "Pup", emoji: "🐶" },
  { id: "swing", label: "Flowers", emoji: "🌻" },
  { id: "lights", label: "String Lights", emoji: "✨" },
  { id: "stroller", label: "Baby Stroller", emoji: "🍼" },
  { id: "flag", label: "Pennant", emoji: "🚩" },
  { id: "gnome", label: "Flamingo", emoji: "🦩" },
];

export const CARD_THEMES: Array<{
  id: CardTheme;
  label: string;
  shellClass: string;
  accentClass: string;
  textMutedClass: string;
}> = [
  {
    id: "hearth",
    label: "Warm Hearth",
    shellClass: "bg-[#FBF9F5] text-[#231F1D] border-[#E6DDD0]",
    accentClass: "bg-[#C2410C] text-white",
    textMutedClass: "text-[#5C5550]",
  },
  {
    id: "vice",
    label: "Vice Sunset",
    shellClass: "bg-gradient-to-br from-[#2B1055] via-[#4C1D5F] to-[#831843] text-white border-[#F472B6]/60",
    accentClass: "bg-[#EC4899] text-white",
    textMutedClass: "text-[#FBCFE8]",
  },
  {
    id: "arcade",
    label: "Los Santos",
    shellClass: "bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white border-[#F59E0B]/60",
    accentClass: "bg-[#F59E0B] text-[#0F172A]",
    textMutedClass: "text-[#CBD5E1]",
  },
  {
    id: "forest",
    label: "Woodland",
    shellClass: "bg-gradient-to-br from-[#064E3B] to-[#14532D] text-white border-[#6EE7B7]/50",
    accentClass: "bg-[#F59E0B] text-[#0F172A]",
    textMutedClass: "text-[#A7F3D0]",
  },
  {
    id: "midnight",
    label: "Midnight Neon",
    shellClass: "bg-[#090D16] text-white border-[#38BDF8]/60",
    accentClass: "bg-[#0EA5E9] text-[#090D16]",
    textMutedClass: "text-[#93C5FD]",
  },
];

export function normalizeHomeCustomization(raw: unknown): HomeCustomization {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<HomeCustomization>;
  const houseStyle: HouseStyle = HOUSE_STYLES.some((s) => s.id === obj.houseStyle)
    ? (obj.houseStyle as HouseStyle)
    : DEFAULT_HOME_CUSTOMIZATION.houseStyle;

  return {
    houseStyle,
    wallColor: typeof obj.wallColor === "string" ? obj.wallColor : DEFAULT_HOME_CUSTOMIZATION.wallColor,
    roofColor: typeof obj.roofColor === "string" ? obj.roofColor : DEFAULT_HOME_CUSTOMIZATION.roofColor,
    doorColor: typeof obj.doorColor === "string" ? obj.doorColor : DEFAULT_HOME_CUSTOMIZATION.doorColor,
    skyMood: SKY_MOODS.some((s) => s.id === obj.skyMood)
      ? (obj.skyMood as SkyMood)
      : DEFAULT_HOME_CUSTOMIZATION.skyMood,
    vehicle: VEHICLES.some((v) => v.id === obj.vehicle)
      ? (obj.vehicle as VehicleType)
      : DEFAULT_HOME_CUSTOMIZATION.vehicle,
    yardItems: Array.isArray(obj.yardItems)
      ? obj.yardItems.map(String).slice(0, 4)
      : [...DEFAULT_HOME_CUSTOMIZATION.yardItems],
    nickname: typeof obj.nickname === "string" ? obj.nickname.slice(0, 50) : "",
    statusBanner:
      typeof obj.statusBanner === "string"
        ? obj.statusBanner.slice(0, 100)
        : DEFAULT_HOME_CUSTOMIZATION.statusBanner,
    anthem: typeof obj.anthem === "string" ? obj.anthem.slice(0, 90) : "",
    anthemTrack: (() => {
      const t = obj.anthemTrack;
      if (!t || typeof t !== "object") return null;
      const trackObj = t as Partial<AnthemTrack>;
      if (
        typeof trackObj.title !== "string" ||
        !trackObj.title.trim() ||
        !isTrustedAppleHost(trackObj.previewUrl, true)
      ) {
        return null;
      }
      return {
        trackId:
          typeof trackObj.trackId === "number" && Number.isFinite(trackObj.trackId)
            ? trackObj.trackId
            : undefined,
        title: trackObj.title.trim().slice(0, 90),
        artist:
          typeof trackObj.artist === "string"
            ? trackObj.artist.trim().slice(0, 80)
            : "",
        artworkUrl: isTrustedAppleHost(trackObj.artworkUrl) ? trackObj.artworkUrl : null,
        previewUrl: trackObj.previewUrl,
        trackUrl: isTrustedAppleHost(trackObj.trackUrl) ? trackObj.trackUrl : null,
      };
    })(),
    bio: typeof obj.bio === "string" ? obj.bio.slice(0, 260) : "",
    cardTheme: CARD_THEMES.some((t) => t.id === obj.cardTheme)
      ? (obj.cardTheme as CardTheme)
      : DEFAULT_HOME_CUSTOMIZATION.cardTheme,
    housePhotoUrl: typeof obj.housePhotoUrl === "string" ? obj.housePhotoUrl : null,
    blueprint: normalizeHouseBlueprint(obj.blueprint, houseStyle),
  };
}
