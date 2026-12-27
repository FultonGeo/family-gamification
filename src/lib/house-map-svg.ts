import {
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
  VEHICLES,
  YARD_ITEMS,
  type HomeCustomization,
  type RoofStyle,
  type WallMaterial,
} from "./home-customizer";

function escAttr(v: string): string {
  return v.replace(/[^#a-zA-Z0-9(),.% -]/g, "");
}

function buildWallTextureSvg(
  material: WallMaterial,
  x: number,
  y: number,
  w: number,
  h: number
): string {
  if (material === "stucco") return "";
  const lines: string[] = [];
  if (material === "siding") {
    for (let dy = 6; dy < h - 2; dy += 6) {
      lines.push(
        `<line x1="${x}" y1="${y + dy}" x2="${x + w}" y2="${y + dy}" stroke="rgba(0,0,0,0.14)" stroke-width="0.9"/>`
      );
    }
  } else if (material === "wood") {
    for (let dy = 8; dy < h - 2; dy += 8) {
      lines.push(
        `<line x1="${x}" y1="${y + dy}" x2="${x + w}" y2="${y + dy}" stroke="rgba(0,0,0,0.24)" stroke-width="1.3"/>`
      );
    }
  } else if (material === "brick") {
    for (let dy = 7; dy < h - 2; dy += 7) {
      lines.push(
        `<line x1="${x}" y1="${y + dy}" x2="${x + w}" y2="${y + dy}" stroke="rgba(0,0,0,0.2)" stroke-width="0.8"/>`
      );
      const offset = (dy / 7) % 2 === 0 ? 0 : 7;
      for (let dx = offset; dx < w - 4; dx += 14) {
        lines.push(
          `<line x1="${x + dx}" y1="${y + dy - 7}" x2="${x + dx}" y2="${y + dy}" stroke="rgba(0,0,0,0.16)" stroke-width="0.7"/>`
        );
      }
    }
  } else if (material === "stone") {
    for (let dy = 9; dy < h - 2; dy += 9) {
      lines.push(
        `<line x1="${x}" y1="${y + dy}" x2="${x + w}" y2="${y + dy}" stroke="rgba(0,0,0,0.18)" stroke-width="0.9"/>`
      );
      const offset = (dy / 9) % 2 === 0 ? 4 : 11;
      for (let dx = offset; dx < w - 6; dx += 16) {
        lines.push(
          `<line x1="${x + dx}" y1="${y + dy - 9}" x2="${x + dx}" y2="${y + dy}" stroke="rgba(0,0,0,0.16)" stroke-width="0.9"/>`
        );
      }
    }
  }
  return lines.join("");
}

function buildRoofSvg(
  roofStyle: RoofStyle,
  roof: string,
  trim: string,
  wallX: number,
  wallY: number,
  wallW: number,
  sideW: number,
  cx: number
): string {
  const peakH = roofStyle === "aframe" ? 56 : roofStyle === "gambrel" ? 36 : roofStyle === "hip" ? 26 : 30;
  const peakY = wallY - peakH;

  if (roofStyle === "flat") {
    return `
      <polygon points="${wallX - 5},${wallY + 2} ${wallX + wallW + 4},${wallY + 2} ${wallX + wallW + sideW + 4},${wallY - 10} ${wallX + sideW - 7},${wallY - 10}" fill="${roof}" stroke="${trim}" stroke-opacity="0.65" stroke-width="1.3"/>
      <rect x="${wallX - 4}" y="${wallY - 3}" width="${wallW + 8}" height="5" rx="1" fill="${trim}" fill-opacity="0.85"/>
    `;
  }

  if (roofStyle === "hip") {
    const ridgeLeft = wallX + 18;
    const ridgeRight = wallX + wallW - 18;
    return `
      <polygon points="${wallX - 8},${wallY + 3} ${ridgeLeft},${peakY} ${ridgeRight},${peakY} ${wallX + wallW + 8},${wallY + 3}" fill="${roof}" stroke="#1F1230" stroke-width="1.2"/>
      <polygon points="${ridgeRight},${peakY} ${wallX + wallW + 8},${wallY + 3} ${wallX + wallW + sideW + 5},${wallY - 8} ${ridgeRight + sideW - 5},${peakY - 8}" fill="${roof}" stroke="#1F1230" stroke-width="1.1"/>
      <polygon points="${ridgeRight},${peakY} ${wallX + wallW + 8},${wallY + 3} ${wallX + wallW + sideW + 5},${wallY - 8} ${ridgeRight + sideW - 5},${peakY - 8}" fill="rgba(0,0,0,0.22)"/>
      <line x1="${ridgeLeft}" y1="${peakY}" x2="${ridgeRight}" y2="${peakY}" stroke="${trim}" stroke-opacity="0.6" stroke-width="1.5"/>
    `;
  }

  if (roofStyle === "gambrel") {
    const kLeftX = wallX + 10;
    const kRightX = wallX + wallW - 10;
    const kY = wallY - 19;
    return `
      <polygon points="${wallX - 6},${wallY + 3} ${kLeftX},${kY} ${cx},${peakY} ${kRightX},${kY} ${wallX + wallW + 6},${wallY + 3}" fill="${roof}" stroke="#1F1230" stroke-width="1.2"/>
      <polygon points="${cx},${peakY} ${kRightX},${kY} ${wallX + wallW + 6},${wallY + 3} ${wallX + wallW + sideW + 4},${wallY - 8} ${kRightX + sideW - 2},${kY - 9} ${cx + sideW - 2},${peakY - 9}" fill="${roof}" stroke="#1F1230" stroke-width="1.1"/>
      <polygon points="${cx},${peakY} ${kRightX},${kY} ${wallX + wallW + 6},${wallY + 3} ${wallX + wallW + sideW + 4},${wallY - 8} ${kRightX + sideW - 2},${kY - 9} ${cx + sideW - 2},${peakY - 9}" fill="rgba(0,0,0,0.22)"/>
      <line x1="${kLeftX}" y1="${kY}" x2="${kRightX}" y2="${kY}" stroke="${trim}" stroke-opacity="0.45" stroke-width="1"/>
    `;
  }

  // Gable & A-Frame
  return `
    <polygon points="${wallX - 9},${wallY + 3} ${cx},${peakY} ${wallX + wallW + 9},${wallY + 3}" fill="${roof}" stroke="#1F1230" stroke-width="1.3"/>
    <polygon points="${cx},${peakY} ${wallX + wallW + 9},${wallY + 3} ${wallX + wallW + sideW + 5},${wallY - 8} ${cx + sideW - 2},${peakY - 9}" fill="${roof}" stroke="#1F1230" stroke-width="1.1"/>
    <polygon points="${cx},${peakY} ${wallX + wallW + 9},${wallY + 3} ${wallX + wallW + sideW + 5},${wallY - 8} ${cx + sideW - 2},${peakY - 9}" fill="rgba(0,0,0,0.22)"/>
    <line x1="${wallX - 9}" y1="${wallY + 3}" x2="${cx}" y2="${peakY}" stroke="${trim}" stroke-opacity="0.5" stroke-width="1.5"/>
  `;
}

/**
 * Pure client-safe SVG string generator for rendering a member's personalized
 * architectural 3D isometric house directly on top of the Vice 3D map when zoomed in!
 */
export function renderMapHouseSvgString(raw: Partial<HomeCustomization> | null | undefined): string {
  const c = normalizeHomeCustomization(raw);
  const bp = normalizeHouseBlueprint(c.blueprint, c.houseStyle);

  const wall = escAttr(c.wallColor);
  const roof = escAttr(c.roofColor);
  const door = escAttr(c.doorColor);
  const trim = escAttr(bp.trimColor || "#F8FAFC");
  const shutter = escAttr(bp.shutterColor || "#1F2937");

  const isTreehouse = c.houseStyle === "treehouse";
  const hasGarage = bp.hasGarage && bp.garageSide !== "none";
  const garageOnLeft = hasGarage && bp.garageSide === "left";
  const garageOnRight = hasGarage && bp.garageSide === "right";

  // Main house geometry scales with stories & garage wing
  const stories = bp.stories;
  const wallW = c.houseStyle === "villa" ? 102 : c.houseStyle === "townhouse" ? 72 : 92;
  const wallH = isTreehouse ? 42 : stories === 3 ? 76 : stories === 2 ? 60 : 42;
  const sideW = 26;
  const cx = garageOnLeft ? 142 : garageOnRight ? 106 : 124;
  const wallX = cx - wallW / 2;
  const groundY = 148;
  const wallY = isTreehouse ? groundY - wallH - 28 : groundY - wallH;

  // Garage wing geometry
  const garW = bp.garageDoors === 2 ? 52 : 34;
  const garH = 34;
  const garX = garageOnLeft ? wallX - garW + 2 : wallX + wallW - 2;
  const garY = groundY - garH;

  const vehicleEmoji = VEHICLES.find((v) => v.id === c.vehicle)?.emoji || "";
  const showVehicle = c.vehicle !== "none" && Boolean(vehicleEmoji);

  const yardEmojis = c.yardItems
    .map((id) => YARD_ITEMS.find((y) => y.id === id)?.emoji)
    .filter((x): x is string => Boolean(x))
    .slice(0, 4);

  const yardSpots = [
    { x: garageOnLeft ? 216 : 36, y: 138 },
    { x: garageOnLeft ? 204 : 212, y: 158 },
    { x: 46, y: 164 },
    { x: 194, y: 120 },
  ];

  // Door X position
  const doorW = 17;
  const doorH = 24;
  const doorX =
    bp.doorPosition === "left"
      ? wallX + 14
      : bp.doorPosition === "right"
      ? wallX + wallW - 14 - doorW
      : cx - doorW / 2;

  // Windows arranged by stories
  const windowSvgParts: string[] = [];
  const winW = 14;
  const winH = 12;
  const makeWin = (wx: number, wy: number) => {
    const sh = bp.hasShutters
      ? `<rect x="${wx - 3.5}" y="${wy}" width="3.2" height="${winH}" rx="0.6" fill="${shutter}"/>
         <rect x="${wx + winW + 0.3}" y="${wy}" width="3.2" height="${winH}" rx="0.6" fill="${shutter}"/>`
      : "";
    return `${sh}<rect x="${wx}" y="${wy}" width="${winW}" height="${winH}" rx="1.5" fill="#FEF08A" stroke="${trim}" stroke-width="1.6"/>
      <line x1="${wx + winW / 2}" y1="${wy}" x2="${wx + winW / 2}" y2="${wy + winH}" stroke="rgba(35,31,29,0.45)" stroke-width="0.9"/>
      <line x1="${wx}" y1="${wy + winH / 2}" x2="${wx + winW}" y2="${wy + winH / 2}" stroke="rgba(35,31,29,0.45)" stroke-width="0.9"/>`;
  };

  // Ground floor windows (avoid overlapping door)
  const gfCandidates = [wallX + 10, cx - winW / 2, wallX + wallW - 10 - winW];
  for (const wx of gfCandidates) {
    if (Math.abs(wx - doorX) < doorW + 5) continue;
    windowSvgParts.push(makeWin(wx, groundY - 26));
  }
  if (stories >= 2) {
    const y2 = wallY + (stories === 3 ? 28 : 14);
    windowSvgParts.push(makeWin(wallX + 12, y2));
    if (wallW >= 86) windowSvgParts.push(makeWin(cx - winW / 2, y2));
    windowSvgParts.push(makeWin(wallX + wallW - 12 - winW, y2));
  }
  if (stories >= 3) {
    const y3 = wallY + 8;
    windowSvgParts.push(makeWin(wallX + 12, y3));
    windowSvgParts.push(makeWin(wallX + wallW - 12 - winW, y3));
  }

  // Front porch
  const porchSvg = bp.hasPorch
    ? `
      <polygon points="${wallX + 4},${groundY - 29} ${wallX + wallW - 4},${groundY - 29} ${wallX + wallW + 4},${groundY - 24} ${wallX - 2},${groundY - 24}" fill="${roof}" stroke="#1F1230" stroke-width="0.9"/>
      <rect x="${wallX + 6}" y="${groundY - 24}" width="3.5" height="24" fill="${trim}"/>
      <rect x="${wallX + wallW - 9.5}" y="${groundY - 24}" width="3.5" height="24" fill="${trim}"/>
      <rect x="${doorX - 4}" y="${groundY - 2}" width="${doorW + 8}" height="4" rx="1" fill="#CBD5E1"/>
    `
    : "";

  // Garage wing SVG
  const garageDoorCount = bp.garageDoors;
  const gDoorW = garageDoorCount === 2 ? 20 : 22;
  const gDoors =
    garageDoorCount === 2
      ? [garX + 4, garX + 28]
      : [garX + (garW - gDoorW) / 2];

  const garageSvg = hasGarage
    ? `
      <rect x="${garX}" y="${garY}" width="${garW}" height="${garH}" rx="1.5" fill="${wall}" stroke="#1E1B4B" stroke-width="1.2"/>
      ${buildWallTextureSvg(bp.wallMaterial, garX, garY, garW, garH)}
      ${
        garageOnRight
          ? `<polygon points="${garX + garW},${garY} ${garX + garW + 18},${garY - 8} ${garX + garW + 18},${garY + garH - 8} ${garX + garW},${garY + garH}" fill="${wall}"/>
             <polygon points="${garX + garW},${garY} ${garX + garW + 18},${garY - 8} ${garX + garW + 18},${garY + garH - 8} ${garX + garW},${garY + garH}" fill="rgba(0,0,0,0.24)"/>`
          : ""
      }
      <polygon points="${garX - 3},${garY + 1} ${garX + garW + 3},${garY + 1} ${garX + garW + 15},${garY - 12} ${garX + 10},${garY - 12}" fill="${roof}" stroke="#1F1230" stroke-width="1.1"/>
      ${gDoors
        .map(
          (gx) => `
        <rect x="${gx}" y="${garY + 10}" width="${gDoorW}" height="${garH - 10}" rx="1" fill="${trim}" stroke="#475569" stroke-width="1"/>
        <line x1="${gx}" y1="${garY + 16}" x2="${gx + gDoorW}" y2="${garY + 16}" stroke="#94A3B8" stroke-width="0.8"/>
        <line x1="${gx}" y1="${garY + 22}" x2="${gx + gDoorW}" y2="${garY + 22}" stroke="#94A3B8" stroke-width="0.8"/>
        <rect x="${gx + 2}" y="${garY + 12}" width="${gDoorW - 4}" height="3" fill="#FEF08A" opacity="0.85"/>
      `
        )
        .join("")}
    `
    : "";

  const treehouseSupport = isTreehouse
    ? `
      <rect x="${cx - 12}" y="${wallY + wallH - 2}" width="24" height="34" rx="4" fill="#6B3E26" stroke="#3F2214" stroke-width="1.2"/>
      <ellipse cx="${cx}" cy="${wallY + wallH + 6}" rx="46" ry="12" fill="#15803D" opacity="0.9"/>
    `
    : "";

  const chimneySvg =
    bp.hasChimney && !isTreehouse
      ? `<rect x="${wallX + wallW - 18}" y="${wallY - 40}" width="11" height="26" fill="#7C2D12" stroke="#231F1D" stroke-width="1"/>`
      : "";

  const drivewayPoints = garageOnLeft
    ? `${garX + 2},${groundY} ${garX + garW},${groundY} ${garX + garW - 12},${groundY + 30} ${garX - 18},${groundY + 30}`
    : `${hasGarage ? garX : wallX + wallW - 6},${groundY} ${hasGarage ? garX + garW : wallX + wallW + 26},${groundY} ${hasGarage ? garX + garW + 18 : wallX + wallW + 42},${groundY + 30} ${hasGarage ? garX + 6 : wallX + wallW + 2},${groundY + 30}`;

  const vehX = garageOnLeft ? garX + 16 : hasGarage ? garX + garW / 2 + 8 : wallX + wallW + 18;

  const yardMarkup = yardEmojis
    .map(
      (em, idx) =>
        `<text x="${yardSpots[idx].x}" y="${yardSpots[idx].y}" font-size="22" text-anchor="middle">${em}</text>`
    )
    .join("");

  const vehicleMarkup = showVehicle
    ? `<text x="${vehX}" y="${groundY + 14}" font-size="24" text-anchor="middle">${vehicleEmoji}</text>`
    : "";

  const glowFilterId = `hq_${wall.replace(/[^a-zA-Z0-9]/g, "")}_${roof.replace(/[^a-zA-Z0-9]/g, "")}_${stories}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 195" width="100%" height="100%" style="overflow:visible;display:block">
    <defs>
      <filter id="${glowFilterId}" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#F472B6" flood-opacity="0.58"/>
        <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000000" flood-opacity="0.72"/>
      </filter>
    </defs>
    <!-- Isometric Emerald Parcel Lot -->
    <polygon points="128,112 250,146 128,186 10,146" fill="#14532D" stroke="#FCD34D" stroke-width="2.4" filter="url(#${glowFilterId})"/>
    <polygon points="128,116 242,146 128,180 18,146" fill="#166534"/>
    <!-- Driveway & Sidewalk -->
    <polygon points="${drivewayPoints}" fill="#475569" opacity="0.94"/>
    <polygon points="${doorX},${groundY} ${doorX + doorW},${groundY} ${doorX + doorW - 2},${groundY + 26} ${doorX - 4},${groundY + 26}" fill="#CBD5E1" opacity="0.92"/>
    <!-- Contact Shadow -->
    <ellipse cx="${cx + 8}" cy="${groundY + 2}" rx="${wallW * 0.62}" ry="11" fill="rgba(0,0,0,0.34)"/>
    ${treehouseSupport}
    ${chimneySvg}
    ${garageOnLeft ? garageSvg : ""}
    <!-- Main House 3D Front Wall -->
    <rect x="${wallX}" y="${wallY}" width="${wallW}" height="${wallH}" rx="1.5" fill="${wall}" stroke="#1E1B4B" stroke-width="1.3"/>
    ${buildWallTextureSvg(bp.wallMaterial, wallX, wallY, wallW, wallH)}
    <!-- Main House 3D Right Perspective Wall -->
    <polygon points="${wallX + wallW},${wallY} ${wallX + wallW + sideW},${wallY - 10} ${wallX + wallW + sideW},${wallY + wallH - 9} ${wallX + wallW},${wallY + wallH}" fill="${wall}" stroke="#1E1B4B" stroke-width="1.1"/>
    <polygon points="${wallX + wallW},${wallY} ${wallX + wallW + sideW},${wallY - 10} ${wallX + wallW + sideW},${wallY + wallH - 9} ${wallX + wallW},${wallY + wallH}" fill="rgba(0,0,0,0.24)"/>
    <!-- Side Glowing Window -->
    <polygon points="${wallX + wallW + 7},${groundY - 27} ${wallX + wallW + 19},${groundY - 31} ${wallX + wallW + 19},${groundY - 17} ${wallX + wallW + 7},${groundY - 13}" fill="#FDE047" stroke="${trim}" stroke-width="1.1"/>
    ${buildRoofSvg(bp.roofStyle, roof, trim, wallX, wallY, wallW, sideW, cx)}
    ${windowSvgParts.join("")}
    ${porchSvg}
    <!-- Front Door -->
    <rect x="${doorX}" y="${groundY - doorH}" width="${doorW}" height="${doorH}" rx="2" fill="${door}" stroke="${trim}" stroke-width="1.4"/>
    <circle cx="${doorX + doorW - 4.5}" cy="${groundY - 11}" r="1.8" fill="#FDE047"/>
    ${garageOnRight ? garageSvg : ""}
    ${yardMarkup}
    ${vehicleMarkup}
  </svg>`;
}
