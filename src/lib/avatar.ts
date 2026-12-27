import type { AvatarConfig } from "./types";

export const AVATAR_OPTIONS = {
  bg: [
    "#0F172A",
    "#1E3A5F",
    "#065F46",
    "#78350F",
    "#7C2D12",
    "#4C1D95",
    "#831843",
    "#B45309",
  ],
  skin: [
    "#FDDEC8",
    "#F3C6A5",
    "#E0A97E",
    "#C68658",
    "#965A38",
    "#5E3722",
  ],
  hairStyle: [
    { id: "short", label: "Short" },
    { id: "parted", label: "Parted" },
    { id: "spiky", label: "Spiky" },
    { id: "curly", label: "Curly" },
    { id: "wavy", label: "Wavy" },
    { id: "bob", label: "Bob" },
    { id: "long", label: "Long" },
    { id: "ponytail", label: "Ponytail" },
    { id: "bun", label: "Bun" },
    { id: "bald", label: "Clean" },
  ],
  hairColor: [
    "#1C1917",
    "#442C1E",
    "#7C4A2D",
    "#B45309",
    "#EAB308",
    "#991B1B",
    "#9CA3AF",
    "#F3F4F6",
  ],
  eyes: [
    { id: "classic", label: "Classic" },
    { id: "happy", label: "Happy" },
    { id: "wink", label: "Wink" },
    { id: "sparkle", label: "Sparkle" },
    { id: "relaxed", label: "Chill" },
    { id: "wide", label: "Bright" },
  ],
  mouth: [
    { id: "smile", label: "Smile" },
    { id: "grin", label: "Big Grin" },
    { id: "open", label: "Laugh" },
    { id: "smirk", label: "Smirk" },
    { id: "neutral", label: "Calm" },
  ],
  accessory: [
    { id: "none", label: "None" },
    { id: "round_glasses", label: "Round Glasses" },
    { id: "square_glasses", label: "Square Glasses" },
    { id: "sunglasses", label: "Shades" },
    { id: "cap", label: "Ball Cap" },
    { id: "beanie", label: "Beanie" },
    { id: "crown", label: "Crown" },
  ],
  facialHair: [
    { id: "none", label: "None" },
    { id: "mustache", label: "Mustache" },
    { id: "goatee", label: "Goatee" },
    { id: "beard", label: "Full Beard" },
  ],
  shirtColor: [
    "#D97706",
    "#047857",
    "#0284C7",
    "#DC2626",
    "#7C3AED",
    "#DB2777",
    "#1E293B",
    "#FDFBF7",
  ],
};

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function defaultAvatarConfig(seed = "Family"): AvatarConfig {
  const h = hashSeed(seed);
  return {
    bg: AVATAR_OPTIONS.bg[h % AVATAR_OPTIONS.bg.length],
    skin: AVATAR_OPTIONS.skin[(h >> 3) % AVATAR_OPTIONS.skin.length],
    hairStyle: AVATAR_OPTIONS.hairStyle[(h >> 6) % AVATAR_OPTIONS.hairStyle.length].id,
    hairColor: AVATAR_OPTIONS.hairColor[(h >> 9) % AVATAR_OPTIONS.hairColor.length],
    eyes: AVATAR_OPTIONS.eyes[(h >> 12) % AVATAR_OPTIONS.eyes.length].id,
    mouth: "smile",
    accessory: "none",
    facialHair: "none",
    shirtColor: AVATAR_OPTIONS.shirtColor[(h >> 15) % AVATAR_OPTIONS.shirtColor.length],
  };
}

export function randomAvatarConfig(): AvatarConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    bg: pick(AVATAR_OPTIONS.bg),
    skin: pick(AVATAR_OPTIONS.skin),
    hairStyle: pick(AVATAR_OPTIONS.hairStyle).id,
    hairColor: pick(AVATAR_OPTIONS.hairColor),
    eyes: pick(AVATAR_OPTIONS.eyes).id,
    mouth: pick(AVATAR_OPTIONS.mouth).id,
    accessory: pick(AVATAR_OPTIONS.accessory).id,
    facialHair: Math.random() < 0.7 ? "none" : pick(AVATAR_OPTIONS.facialHair).id,
    shirtColor: pick(AVATAR_OPTIONS.shirtColor),
  };
}

function safeHex(val: string | undefined, fallback: string): string {
  if (!val || !/^#[0-9a-fA-F]{3,8}$/.test(val)) return fallback;
  return val;
}

export function renderAvatarSvgString(config: AvatarConfig): string {
  const bg = safeHex(config.bg, "#1E3A5F");
  const skin = safeHex(config.skin, "#F3C6A5");
  const hair = safeHex(config.hairColor, "#442C1E");
  const shirt = safeHex(config.shirtColor, "#D97706");

  // Back hair layer
  let hairBack = "";
  if (config.hairStyle === "long") {
    hairBack = `<path d="M26 52 Q26 22 60 22 Q94 22 94 52 L96 98 L24 98 Z" fill="${hair}" />`;
  } else if (config.hairStyle === "bob") {
    hairBack = `<path d="M27 50 Q27 22 60 22 Q93 22 93 50 L92 78 Q84 82 78 76 L42 76 Q36 82 28 78 Z" fill="${hair}" />`;
  } else if (config.hairStyle === "ponytail") {
    hairBack = `<ellipse cx="90" cy="60" rx="11" ry="20" transform="rotate(-18 90 60)" fill="${hair}" /><circle cx="85" cy="44" r="5" fill="${shirt}" />`;
  } else if (config.hairStyle === "bun") {
    hairBack = `<circle cx="60" cy="21" r="14" fill="${hair}" />`;
  }

  // Top/front hair layer (skip under cap/beanie)
  const hideTopHair = config.accessory === "cap" || config.accessory === "beanie";
  let hairFront = "";
  if (!hideTopHair) {
    switch (config.hairStyle) {
      case "short":
        hairFront = `<path d="M30 52 C30 27 44 21 60 21 C76 21 90 27 90 52 C85 39 76 34 60 34 C44 34 35 39 30 52 Z" fill="${hair}" />`;
        break;
      case "parted":
        hairFront = `<path d="M29 53 C29 25 45 20 60 20 C76 20 91 27 91 53 C84 36 66 32 50 40 C41 44 33 44 29 53 Z" fill="${hair}" />`;
        break;
      case "spiky":
        hairFront = `<path d="M30 50 L32 32 L42 36 L47 18 L57 30 L64 15 L72 30 L83 22 L87 37 L92 50 C84 37 74 33 60 33 C46 33 36 37 30 50 Z" fill="${hair}" />`;
        break;
      case "curly":
        hairFront = `<g fill="${hair}"><circle cx="37" cy="36" r="11"/><circle cx="50" cy="27" r="12"/><circle cx="65" cy="26" r="12"/><circle cx="80" cy="33" r="11"/><circle cx="33" cy="49" r="9"/><circle cx="87" cy="47" r="9"/></g>`;
        break;
      case "wavy":
        hairFront = `<path d="M27 56 C24 30 42 19 60 20 C80 20 96 32 93 56 C86 41 73 36 60 38 C47 36 34 41 27 56 Z" fill="${hair}" />`;
        break;
      case "bob":
      case "long":
        hairFront = `<path d="M28 53 C28 24 44 21 60 21 C76 21 92 24 92 53 C85 37 72 33 60 34 C48 33 35 37 28 53 Z" fill="${hair}" />`;
        break;
      case "ponytail":
      case "bun":
        hairFront = `<path d="M30 53 C30 27 44 23 60 23 C76 23 90 27 90 53 C83 38 72 35 60 35 C48 35 37 38 30 53 Z" fill="${hair}" />`;
        break;
      case "bald":
      default:
        hairFront = "";
        break;
    }
  }

  // Facial hair
  let facialHairSvg = "";
  if (config.facialHair === "mustache") {
    facialHairSvg = `<path d="M46 72 Q53 66 60 70 Q67 66 74 72 Q68 75 60 73 Q52 75 46 72 Z" fill="${hair}" />`;
  } else if (config.facialHair === "goatee") {
    facialHairSvg = `<path d="M47 72 Q54 67 60 70 Q66 67 73 72 Q67 74 60 73 Q53 74 47 72 Z" fill="${hair}" /><path d="M51 80 Q60 92 69 80 Q60 84 51 80 Z" fill="${hair}" />`;
  } else if (config.facialHair === "beard") {
    facialHairSvg = `<path d="M33 60 Q32 89 60 92 Q88 89 87 60 Q82 72 72 72 Q66 70 60 71 Q54 70 48 72 Q38 72 33 60 Z" fill="${hair}" />`;
  }

  // Eyes
  let eyesSvg = "";
  switch (config.eyes) {
    case "happy":
      eyesSvg = `<path d="M44 57 Q49 51 54 57" stroke="#1C1917" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M66 57 Q71 51 76 57" stroke="#1C1917" stroke-width="3" stroke-linecap="round" fill="none"/>`;
      break;
    case "wink":
      eyesSvg = `<circle cx="49" cy="56" r="3.4" fill="#1C1917"/><path d="M66 57 Q71 52 76 57" stroke="#1C1917" stroke-width="3" stroke-linecap="round" fill="none"/>`;
      break;
    case "sparkle":
      eyesSvg = `<circle cx="49" cy="56" r="4" fill="#1C1917"/><circle cx="50.5" cy="54.5" r="1.4" fill="#FFF"/><circle cx="71" cy="56" r="4" fill="#1C1917"/><circle cx="72.5" cy="54.5" r="1.4" fill="#FFF"/>`;
      break;
    case "relaxed":
      eyesSvg = `<line x1="44" y1="56" x2="54" y2="56" stroke="#1C1917" stroke-width="3" stroke-linecap="round"/><line x1="66" y1="56" x2="76" y2="56" stroke="#1C1917" stroke-width="3" stroke-linecap="round"/>`;
      break;
    case "wide":
      eyesSvg = `<circle cx="49" cy="56" r="5" fill="#FFF"/><circle cx="49" cy="56" r="2.8" fill="#1C1917"/><circle cx="71" cy="56" r="5" fill="#FFF"/><circle cx="71" cy="56" r="2.8" fill="#1C1917"/>`;
      break;
    case "classic":
    default:
      eyesSvg = `<circle cx="49" cy="56" r="3.3" fill="#1C1917"/><circle cx="71" cy="56" r="3.3" fill="#1C1917"/>`;
      break;
  }

  // Mouth
  let mouthSvg = "";
  switch (config.mouth) {
    case "grin":
      mouthSvg = `<path d="M48 71 Q60 83 72 71 Z" fill="#FFFFFF" stroke="#1C1917" stroke-width="2" stroke-linejoin="round"/>`;
      break;
    case "open":
      mouthSvg = `<path d="M49 71 Q60 84 71 71 Z" fill="#7F1D1D" stroke="#1C1917" stroke-width="2" stroke-linejoin="round"/>`;
      break;
    case "smirk":
      mouthSvg = `<path d="M51 74 Q62 76 70 70" stroke="#1C1917" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
      break;
    case "neutral":
      mouthSvg = `<line x1="52" y1="73" x2="68" y2="73" stroke="#1C1917" stroke-width="2.6" stroke-linecap="round"/>`;
      break;
    case "smile":
    default:
      mouthSvg = `<path d="M49 71 Q60 81 71 71" stroke="#1C1917" stroke-width="2.8" stroke-linecap="round" fill="none"/>`;
      break;
  }

  // Accessory
  let accessorySvg = "";
  switch (config.accessory) {
    case "round_glasses":
      accessorySvg = `<g fill="none" stroke="#1C1917" stroke-width="2.4"><circle cx="48" cy="56" r="9"/><circle cx="72" cy="56" r="9"/><line x1="57" y1="56" x2="63" y2="56"/><line x1="39" y1="55" x2="32" y2="53"/><line x1="81" y1="55" x2="88" y2="53"/></g>`;
      break;
    case "square_glasses":
      accessorySvg = `<g fill="none" stroke="#1C1917" stroke-width="2.4"><rect x="39" y="49" width="18" height="14" rx="3"/><rect x="63" y="49" width="18" height="14" rx="3"/><line x1="57" y1="55" x2="63" y2="55"/></g>`;
      break;
    case "sunglasses":
      accessorySvg = `<g><rect x="38" y="49" width="20" height="14" rx="4" fill="#0F172A" stroke="#F59E0B" stroke-width="1.6"/><rect x="62" y="49" width="20" height="14" rx="4" fill="#0F172A" stroke="#F59E0B" stroke-width="1.6"/><line x1="58" y1="55" x2="62" y2="55" stroke="#F59E0B" stroke-width="2"/></g>`;
      break;
    case "cap":
      accessorySvg = `<path d="M29 44 C29 24 44 18 60 18 C76 18 91 24 91 44 Z" fill="${shirt}"/><path d="M27 42 Q60 36 96 42 Q90 48 60 46 Q34 48 27 42 Z" fill="#0F172A" opacity="0.88"/>`;
      break;
    case "beanie":
      accessorySvg = `<path d="M28 45 C28 21 44 16 60 16 C76 16 92 21 92 45 Z" fill="${shirt}"/><rect x="27" y="38" width="66" height="10" rx="5" fill="#0F172A" opacity="0.28"/><circle cx="60" cy="14" r="7" fill="${shirt}"/>`;
      break;
    case "crown":
      accessorySvg = `<path d="M36 30 L40 12 L52 22 L60 8 L68 22 L80 12 L84 30 Z" fill="#FBBF24" stroke="#B45309" stroke-width="2" stroke-linejoin="round"/>`;
      break;
    default:
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <rect width="120" height="120" rx="60" fill="${bg}"/>
    ${hairBack}
    <path d="M20 120 C24 96 42 90 60 90 C78 90 96 96 100 120 Z" fill="${shirt}"/>
    <rect x="52" y="79" width="16" height="16" rx="6" fill="${skin}"/>
    <circle cx="31" cy="59" r="7" fill="${skin}"/>
    <circle cx="89" cy="59" r="7" fill="${skin}"/>
    <ellipse cx="60" cy="56" rx="28" ry="30" fill="${skin}"/>
    <ellipse cx="41" cy="65" rx="4.5" ry="2.5" fill="#EF4444" opacity="0.22"/>
    <ellipse cx="79" cy="65" rx="4.5" ry="2.5" fill="#EF4444" opacity="0.22"/>
    ${hairFront}
    ${facialHairSvg}
    ${eyesSvg}
    ${mouthSvg}
    ${accessorySvg}
  </svg>`;
}
