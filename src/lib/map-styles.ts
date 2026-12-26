import type { StyleSpecification } from "maplibre-gl";

export type MapTheme = "arcade" | "heirloom" | "night";

export const MAP_THEMES: Array<{ id: MapTheme; label: string }> = [
  { id: "arcade", label: "Arcade" },
  { id: "heirloom", label: "Heirloom" },
  { id: "night", label: "Night" },
];

interface ThemePalette {
  ocean: string;
  land: string;
  parks: string;
  residential: string;
  building: string;
  waterway: string;
  countryBorder: string;
  stateBorder: string;
  motorway: string;
  majorRoad: string;
  minorRoad: string;
  railway: string;
  labelText: string;
  labelHalo: string;
  waterLabel: string;
}

const PALETTES: Record<MapTheme, ThemePalette> = {
  arcade: {
    ocean: "#060E1F",
    land: "#122038",
    parks: "#0B3B2E",
    residential: "#162742",
    building: "#1C3152",
    waterway: "#0A1D3D",
    countryBorder: "#F59E0B",
    stateBorder: "#D97706",
    motorway: "#F59E0B",
    majorRoad: "#B45309",
    minorRoad: "#334155",
    railway: "#475569",
    labelText: "#FEF3C7",
    labelHalo: "#060E1F",
    waterLabel: "#7DD3FC",
  },
  heirloom: {
    ocean: "#8FB4C9",
    land: "#EFE5D1",
    parks: "#C7D8B6",
    residential: "#E8DBC2",
    building: "#DFCDAE",
    waterway: "#7BA3BC",
    countryBorder: "#9A3412",
    stateBorder: "#B45309",
    motorway: "#C2410C",
    majorRoad: "#D97706",
    minorRoad: "#C6B69C",
    railway: "#8C7A63",
    labelText: "#1C1917",
    labelHalo: "#F5EFE6",
    waterLabel: "#1E3A5F",
  },
  night: {
    ocean: "#020617",
    land: "#0F172A",
    parks: "#0C2D27",
    residential: "#131D33",
    building: "#1E293B",
    waterway: "#0B1E38",
    countryBorder: "#38BDF8",
    stateBorder: "#0EA5E9",
    motorway: "#38BDF8",
    majorRoad: "#334155",
    minorRoad: "#1E293B",
    railway: "#334155",
    labelText: "#E2E8F0",
    labelHalo: "#020617",
    waterLabel: "#7DD3FC",
  },
};

let cachedBaseStyle: StyleSpecification | null = null;

function getRasterFallbackStyle(theme: MapTheme): StyleSpecification {
  const isLight = theme === "heirloom";
  const tiles = isLight
    ? [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
      ]
    : [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
      ];

  return {
    version: 8,
    sources: {
      "carto-raster": {
        type: "raster",
        tiles,
        tileSize: 256,
        attribution: "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "carto-raster-layer",
        type: "raster",
        source: "carto-raster",
        paint: isLight ? { "raster-sepia": 0.25 } as Record<string, unknown> : {},
      },
    ],
  } as StyleSpecification;
}

function applyPalette(base: StyleSpecification, theme: MapTheme): StyleSpecification {
  const p = PALETTES[theme];
  const cloned = JSON.parse(JSON.stringify(base)) as StyleSpecification;

  cloned.layers = (cloned.layers || []).map((layer) => {
    const id = layer.id || "";
    const paint: Record<string, unknown> = {
      ...((layer as { paint?: Record<string, unknown> }).paint || {}),
    };

    if (layer.type === "background") {
      paint["background-color"] = p.land;
    } else if (layer.type === "fill") {
      if (id === "water") paint["fill-color"] = p.ocean;
      else if (id.includes("park") || id.includes("wood")) paint["fill-color"] = p.parks;
      else if (id.includes("residential")) paint["fill-color"] = p.residential;
      else if (id.includes("building")) paint["fill-color"] = p.building;
      else if (id.includes("ice") || id.includes("glacier"))
        paint["fill-color"] = theme === "heirloom" ? "#F8F3E6" : "#1E293B";
      else if (id.includes("aeroway")) paint["fill-color"] = p.building;
    } else if (layer.type === "line") {
      if (id === "waterway") paint["line-color"] = p.waterway;
      else if (id.startsWith("boundary_country")) {
        paint["line-color"] = p.countryBorder;
        paint["line-opacity"] = theme === "arcade" ? 0.85 : 0.75;
      } else if (id.startsWith("boundary_state")) {
        paint["line-color"] = p.stateBorder;
        paint["line-opacity"] = theme === "arcade" ? 0.55 : 0.5;
      } else if (id.includes("motorway")) {
        paint["line-color"] = id.includes("casing") ? p.ocean : p.motorway;
        if (id.includes("subtle")) paint["line-opacity"] = 0.55;
      } else if (id.includes("highway_major")) {
        paint["line-color"] = id.includes("casing") ? p.land : p.majorRoad;
      } else if (id.includes("highway_minor") || id.includes("highway_path") || id.includes("road_pier")) {
        paint["line-color"] = p.minorRoad;
      } else if (id.includes("railway")) {
        paint["line-color"] = p.railway;
      } else if (id.includes("aeroway")) {
        paint["line-color"] = p.minorRoad;
      }
    } else if (layer.type === "symbol") {
      if (id === "water_name") {
        paint["text-color"] = p.waterLabel;
        paint["text-halo-color"] = p.ocean;
        paint["text-halo-width"] = 1.2;
      } else if (id.startsWith("place_") || id.startsWith("highway_name")) {
        paint["text-color"] = p.labelText;
        paint["text-halo-color"] = p.labelHalo;
        paint["text-halo-width"] = 1.4;
      }
    } else if (layer.type === "raster" && id === "ne2_shaded") {
      paint["raster-opacity"] = theme === "heirloom" ? 0.14 : 0.08;
    }

    return { ...layer, paint } as typeof layer;
  });

  return cloned;
}

export async function getStylizedMapStyle(theme: MapTheme): Promise<StyleSpecification> {
  try {
    if (!cachedBaseStyle) {
      const res = await fetch("https://tiles.openfreemap.org/styles/dark", {
        cache: "force-cache",
      });
      if (!res.ok) throw new Error(`Style HTTP ${res.status}`);
      cachedBaseStyle = (await res.json()) as StyleSpecification;
    }
    return applyPalette(cachedBaseStyle, theme);
  } catch (err) {
    console.warn("OpenFreeMap style fetch failed, using raster fallback:", err);
    return getRasterFallbackStyle(theme);
  }
}
