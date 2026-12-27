"use client";

import React from "react";
import {
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
  VEHICLES,
  YARD_ITEMS,
  type HomeCustomization,
} from "@/lib/home-customizer";

const SKY_GRADIENTS: Record<string, { bg: string; sun: string; ground: string }> = {
  sunset: {
    bg: "linear-gradient(180deg, #2B1055 0%, #831843 45%, #F97316 82%, #FCD34D 100%)",
    sun: "#FEF08A",
    ground: "#1E3A2F",
  },
  daylight: {
    bg: "linear-gradient(180deg, #38BDF8 0%, #7DD3FC 55%, #E0F2FE 100%)",
    sun: "#FDE047",
    ground: "#3F7D4C",
  },
  midnight: {
    bg: "linear-gradient(180deg, #020617 0%, #0F172A 60%, #1E1B4B 100%)",
    sun: "#E2E8F0",
    ground: "#0B241B",
  },
  snow: {
    bg: "linear-gradient(180deg, #334155 0%, #64748B 55%, #CBD5E1 100%)",
    sun: "#F8FAFC",
    ground: "#E2E8F0",
  },
};

/**
 * Stylized 3D Isometric Family Home Diorama — synced 1:1 with the HouseBlueprint
 * rendered directly on the Vice 3D Map!
 */
export function House3DScene({
  customization,
  displayName,
  compact = false,
}: {
  customization?: Partial<HomeCustomization> | null;
  displayName: string;
  compact?: boolean;
}) {
  const c = normalizeHomeCustomization(customization);
  const bp = normalizeHouseBlueprint(c.blueprint, c.houseStyle);
  const sky = SKY_GRADIENTS[c.skyMood] || SKY_GRADIENTS.sunset;
  const vehicleEmoji = VEHICLES.find((v) => v.id === c.vehicle)?.emoji || "";
  const showVehicle = c.vehicle !== "none" && Boolean(vehicleEmoji);
  const yardEmojis = c.yardItems
    .map((id) => YARD_ITEMS.find((y) => y.id === id)?.emoji)
    .filter((x): x is string => Boolean(x))
    .slice(0, 4);

  const label = c.nickname.trim() || `${displayName.split(" ")[0]}'s Place`;
  const isTreehouse = c.houseStyle === "treehouse";
  const hasGarage = bp.hasGarage && bp.garageSide !== "none";
  const garageOnLeft = hasGarage && bp.garageSide === "left";
  const garageOnRight = hasGarage && bp.garageSide === "right";

  const wallW = c.houseStyle === "villa" ? 124 : c.houseStyle === "townhouse" ? 90 : 112;
  const wallH = isTreehouse ? 50 : bp.stories === 3 ? 92 : bp.stories === 2 ? 74 : 54;
  const cx = garageOnLeft ? 182 : garageOnRight ? 136 : 158;
  const wallX = cx - wallW / 2;
  const groundY = 172;
  const wallY = isTreehouse ? groundY - wallH - 34 : groundY - wallH;
  const sideW = 30;

  const garW = bp.garageDoors === 2 ? 62 : 42;
  const garH = 44;
  const garX = garageOnLeft ? wallX - garW + 2 : wallX + wallW - 2;
  const garY = groundY - garH;

  const isNight = c.skyMood === "midnight" || c.skyMood === "sunset";
  const windowGlow = isNight ? "#FDE047" : "#BAE6FD";
  const trim = bp.trimColor || "#F8FAFC";
  const shutter = bp.shutterColor || "#1F2937";

  const doorW = 22;
  const doorH = 30;
  const doorX =
    bp.doorPosition === "left"
      ? wallX + 14
      : bp.doorPosition === "right"
      ? wallX + wallW - 14 - doorW
      : cx - doorW / 2;

  const winW = 18;
  const winH = 15;

  const renderWindow = (wx: number, wy: number, key: string) => (
    <g key={key}>
      {bp.hasShutters && (
        <>
          <rect x={wx - 4.5} y={wy} width="4" height={winH} rx="0.8" fill={shutter} />
          <rect x={wx + winW + 0.5} y={wy} width="4" height={winH} rx="0.8" fill={shutter} />
        </>
      )}
      <rect x={wx} y={wy} width={winW} height={winH} rx="2" fill={windowGlow} stroke={trim} strokeWidth="2" />
      <line x1={wx + winW / 2} y1={wy} x2={wx + winW / 2} y2={wy + winH} stroke="#231F1D" strokeOpacity="0.4" strokeWidth="1" />
      <line x1={wx} y1={wy + winH / 2} x2={wx + winW} y2={wy + winH / 2} stroke="#231F1D" strokeOpacity="0.4" strokeWidth="1" />
    </g>
  );

  const windows: React.ReactNode[] = [];
  for (const wx of [wallX + 12, cx - winW / 2, wallX + wallW - 12 - winW]) {
    if (Math.abs(wx - doorX) < doorW + 6) continue;
    windows.push(renderWindow(wx, groundY - 32, `gf-${wx}`));
  }
  if (bp.stories >= 2) {
    const y2 = wallY + (bp.stories === 3 ? 34 : 16);
    windows.push(renderWindow(wallX + 14, y2, "s2-l"));
    if (wallW >= 108) windows.push(renderWindow(cx - winW / 2, y2, "s2-c"));
    windows.push(renderWindow(wallX + wallW - 14 - winW, y2, "s2-r"));
  }
  if (bp.stories >= 3) {
    const y3 = wallY + 10;
    windows.push(renderWindow(wallX + 14, y3, "s3-l"));
    windows.push(renderWindow(wallX + wallW - 14 - winW, y3, "s3-r"));
  }

  const peakH = bp.roofStyle === "aframe" ? 54 : bp.roofStyle === "gambrel" ? 40 : bp.roofStyle === "hip" ? 30 : 34;
  const peakY = wallY - peakH;

  const renderRoof = () => {
    if (bp.roofStyle === "flat") {
      return (
        <g>
          <polygon
            points={`${wallX - 6},${wallY + 2} ${wallX + wallW + 4},${wallY + 2} ${wallX + wallW + sideW + 4},${wallY - 10} ${wallX + sideW - 8},${wallY - 10}`}
            fill={c.roofColor}
          />
          <rect x={wallX - 4} y={wallY - 3} width={wallW + 8} height="6" rx="1" fill={trim} fillOpacity="0.88" />
        </g>
      );
    }
    if (bp.roofStyle === "hip") {
      const rL = wallX + 20;
      const rR = wallX + wallW - 20;
      return (
        <g>
          <polygon
            points={`${wallX - 10},${wallY + 4} ${rL},${peakY} ${rR},${peakY} ${wallX + wallW + 10},${wallY + 4}`}
            fill={c.roofColor}
            stroke="rgba(0,0,0,0.2)"
            strokeWidth="1.4"
          />
          <polygon
            points={`${rR},${peakY} ${wallX + wallW + 10},${wallY + 4} ${wallX + wallW + sideW + 6},${wallY - 8} ${rR + sideW - 4},${peakY - 10}`}
            fill={c.roofColor}
          />
          <polygon
            points={`${rR},${peakY} ${wallX + wallW + 10},${wallY + 4} ${wallX + wallW + sideW + 6},${wallY - 8} ${rR + sideW - 4},${peakY - 10}`}
            fill="rgba(0,0,0,0.22)"
          />
        </g>
      );
    }
    if (bp.roofStyle === "gambrel") {
      const kL = wallX + 12;
      const kR = wallX + wallW - 12;
      const kY = wallY - 22;
      return (
        <g>
          <polygon
            points={`${wallX - 8},${wallY + 4} ${kL},${kY} ${cx},${peakY} ${kR},${kY} ${wallX + wallW + 8},${wallY + 4}`}
            fill={c.roofColor}
            stroke="rgba(0,0,0,0.2)"
            strokeWidth="1.4"
          />
          <polygon
            points={`${cx},${peakY} ${kR},${kY} ${wallX + wallW + 8},${wallY + 4} ${wallX + wallW + sideW + 5},${wallY - 8} ${kR + sideW - 2},${kY - 10} ${cx + sideW - 2},${peakY - 10}`}
            fill={c.roofColor}
          />
          <polygon
            points={`${cx},${peakY} ${kR},${kY} ${wallX + wallW + 8},${wallY + 4} ${wallX + wallW + sideW + 5},${wallY - 8} ${kR + sideW - 2},${kY - 10} ${cx + sideW - 2},${peakY - 10}`}
            fill="rgba(0,0,0,0.2)"
          />
        </g>
      );
    }
    return (
      <g>
        <polygon
          points={`${wallX - 10},${wallY + 4} ${cx},${peakY} ${wallX + wallW + 10},${wallY + 4}`}
          fill={c.roofColor}
          stroke="rgba(0,0,0,0.18)"
          strokeWidth="1.5"
        />
        <polygon
          points={`${cx},${peakY} ${wallX + wallW + 10},${wallY + 4} ${wallX + wallW + sideW + 6},${wallY - 8} ${cx + sideW - 2},${peakY - 10}`}
          fill={c.roofColor}
        />
        <polygon
          points={`${cx},${peakY} ${wallX + wallW + 10},${wallY + 4} ${wallX + wallW + sideW + 6},${wallY - 8} ${cx + sideW - 2},${peakY - 10}`}
          fill="rgba(0,0,0,0.2)"
        />
      </g>
    );
  };

  const renderMaterialLines = (x: number, y: number, w: number, h: number) => {
    if (bp.wallMaterial === "stucco") return null;
    const step = bp.wallMaterial === "wood" ? 10 : bp.wallMaterial === "stone" ? 11 : 8;
    const rows = [];
    for (let dy = step; dy < h - 3; dy += step) {
      rows.push(
        <line
          key={`l-${x}-${dy}`}
          x1={x}
          y1={y + dy}
          x2={x + w}
          y2={y + dy}
          stroke="rgba(0,0,0,0.16)"
          strokeWidth={bp.wallMaterial === "wood" ? 1.5 : 0.9}
        />
      );
    }
    return <g>{rows}</g>;
  };

  const renderGarage = () => {
    if (!hasGarage) return null;
    const gDoorW = bp.garageDoors === 2 ? 24 : 26;
    const gXs = bp.garageDoors === 2 ? [garX + 5, garX + 33] : [garX + (garW - gDoorW) / 2];
    return (
      <g>
        <rect x={garX} y={garY} width={garW} height={garH} rx="1.5" fill={c.wallColor} stroke="rgba(0,0,0,0.18)" strokeWidth="1.2" />
        {renderMaterialLines(garX, garY, garW, garH)}
        <polygon
          points={`${garX - 3},${garY + 2} ${garX + garW + 3},${garY + 2} ${garX + garW + 16},${garY - 14} ${garX + 10},${garY - 14}`}
          fill={c.roofColor}
        />
        {gXs.map((gx) => (
          <g key={gx}>
            <rect x={gx} y={garY + 12} width={gDoorW} height={garH - 12} rx="1.5" fill={trim} stroke="#64748B" strokeWidth="1" />
            <line x1={gx} y1={garY + 20} x2={gx + gDoorW} y2={garY + 20} stroke="#94A3B8" strokeWidth="0.9" />
            <line x1={gx} y1={garY + 28} x2={gx + gDoorW} y2={garY + 28} stroke="#94A3B8" strokeWidth="0.9" />
            <rect x={gx + 2} y={garY + 14} width={gDoorW - 4} height="4" fill={windowGlow} opacity="0.85" />
          </g>
        ))}
      </g>
    );
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border-2 border-white/25 shadow-lg select-none ${
        compact ? "h-40" : "h-52"
      }`}
      style={{ background: sky.bg }}
    >
      <svg
        viewBox="0 0 320 210"
        className="w-full h-full block"
        role="img"
        aria-label={`Stylized 3D home for ${label}`}
      >
        {c.skyMood === "midnight" && (
          <g fill="#FFFFFF" opacity="0.85">
            <circle cx="38" cy="28" r="1.4" />
            <circle cx="82" cy="48" r="1.1" />
            <circle cx="122" cy="22" r="1.5" />
            <circle cx="210" cy="30" r="1.2" />
            <circle cx="272" cy="42" r="1.6" />
          </g>
        )}

        <circle
          cx={c.skyMood === "sunset" ? "160" : "258"}
          cy={c.skyMood === "sunset" ? "118" : "46"}
          r={c.skyMood === "sunset" ? "38" : "22"}
          fill={sky.sun}
          opacity={c.skyMood === "sunset" ? "0.7" : "0.95"}
        />

        <g fill={c.skyMood === "daylight" ? "#93C5FD" : "#1E1B4B"} opacity="0.32">
          <rect x="8" y="112" width="24" height="58" />
          <rect x="34" y="96" width="18" height="74" />
          <rect x="250" y="102" width="20" height="68" />
          <rect x="274" y="88" width="28" height="82" />
        </g>

        <polygon points="0,162 320,162 320,210 0,210" fill={sky.ground} />
        <ellipse cx="160" cy="178" rx="124" ry="18" fill="rgba(0,0,0,0.18)" />

        {/* Driveway & Sidewalk */}
        <polygon
          points={
            garageOnLeft
              ? `${garX},${groundY} ${garX + garW},${groundY} ${garX + garW - 14},210 ${garX - 24},210`
              : `${hasGarage ? garX : 204},${groundY} ${hasGarage ? garX + garW : 258},${groundY} ${hasGarage ? garX + garW + 24 : 284},210 ${hasGarage ? garX + 6 : 216},210`
          }
          fill="#64748B"
        />
        <polygon
          points={`${doorX},${groundY} ${doorX + doorW},${groundY} ${doorX + doorW + 4},210 ${doorX - 4},210`}
          fill="#CBD5E1"
        />

        {isTreehouse && (
          <rect x={cx - 12} y={wallY + wallH - 2} width="24" height="40" rx="4" fill="#6B3E26" />
        )}

        {bp.hasChimney && !isTreehouse && (
          <rect x={wallX + wallW - 22} y={wallY - 40} width="14" height="32" fill="#7C2D12" />
        )}

        {garageOnLeft && renderGarage()}

        {/* Front Wall */}
        <rect
          x={wallX}
          y={wallY}
          width={wallW}
          height={wallH}
          rx="2"
          fill={c.wallColor}
          stroke="rgba(0,0,0,0.15)"
          strokeWidth="1.5"
        />
        {renderMaterialLines(wallX, wallY, wallW, wallH)}

        {/* Right Side Wall */}
        <polygon
          points={`${wallX + wallW},${wallY} ${wallX + wallW + sideW},${wallY - 12} ${wallX + wallW + sideW},${wallY + wallH - 10} ${wallX + wallW},${wallY + wallH}`}
          fill={c.wallColor}
        />
        <polygon
          points={`${wallX + wallW},${wallY} ${wallX + wallW + sideW},${wallY - 12} ${wallX + wallW + sideW},${wallY + wallH - 10} ${wallX + wallW},${wallY + wallH}`}
          fill="rgba(0,0,0,0.22)"
        />

        {renderRoof()}
        {windows}

        {bp.hasPorch && (
          <g>
            <polygon
              points={`${wallX + 6},${groundY - 36} ${wallX + wallW - 6},${groundY - 36} ${wallX + wallW + 4},${groundY - 30} ${wallX - 2},${groundY - 30}`}
              fill={c.roofColor}
            />
            <rect x={wallX + 8} y={groundY - 30} width="4" height="30" fill={trim} />
            <rect x={wallX + wallW - 12} y={groundY - 30} width="4" height="30" fill={trim} />
          </g>
        )}

        {/* Front Door */}
        <rect
          x={doorX}
          y={groundY - doorH}
          width={doorW}
          height={doorH}
          rx="3"
          fill={c.doorColor}
          stroke={trim}
          strokeWidth="1.5"
        />
        <circle cx={doorX + doorW - 5} cy={groundY - 14} r="2.2" fill="#FDE047" />

        {garageOnRight && renderGarage()}

        {c.skyMood === "snow" && (
          <g fill="#FFFFFF" opacity="0.9">
            <circle cx="48" cy="64" r="2.2" />
            <circle cx="96" cy="40" r="1.8" />
            <circle cx="204" cy="56" r="2.4" />
            <circle cx="242" cy="88" r="2" />
          </g>
        )}

        {yardEmojis.map((em, idx) => {
          const spots = [
            { x: garageOnLeft ? 286 : 44, y: 170 },
            { x: 24, y: 192 },
            { x: 292, y: 192 },
            { x: 78, y: 184 },
          ];
          const s = spots[idx];
          return (
            <text key={idx} x={s.x} y={s.y} fontSize="24" textAnchor="middle">
              {em}
            </text>
          );
        })}

        {showVehicle && (
          <text x={garageOnLeft ? garX + 20 : hasGarage ? garX + garW / 2 + 6 : 238} y="196" fontSize="28" textAnchor="middle">
            {vehicleEmoji}
          </text>
        )}
      </svg>

      <div className="absolute top-2.5 left-2.5 px-3 py-1 rounded-full bg-[#231F1D]/80 backdrop-blur-sm border border-[#FCD34D]/60 text-white text-xs font-extrabold shadow">
        🏠 {label}
      </div>
      {bp.stories >= 1 && (
        <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#231F1D]/70 text-[#FCD34D] text-[10px] font-bold">
          {bp.stories}-Story • {bp.wallMaterial}
        </div>
      )}
    </div>
  );
}
