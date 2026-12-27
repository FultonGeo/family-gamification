import type { StyleSpecification } from "maplibre-gl";

export type MapTheme = "vice";

export const MAP_THEMES: ReadonlyArray<{ id: "vice"; label: string }> = [
  { id: "vice", label: "Vice" },
];

export function normalizeMapTheme(_t?: string | null): "vice" {
  void _t;
  return "vice";
}

interface ThemePalette {
  ocean: string;
  land: string;
  parks: string;
  residential: string;
  building: string;
  building3d: string;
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

const VICE_PALETTE: ThemePalette = {
  ocean: "#0C1B33",
  land: "#1A1430",
  parks: "#0F5132",
  residential: "#241B40",
  building: "#312456",
  building3d: "#F472B6",
  waterway: "#0F3D5E",
  countryBorder: "#F59E0B",
  stateBorder: "#F472B6",
  motorway: "#FBBF24",
  majorRoad: "#EC4899",
  minorRoad: "#3B2D63",
  railway: "#64748B",
  labelText: "#FEF3C7",
  labelHalo: "#1A1430",
  waterLabel: "#67E8F9",
};

let cachedBaseStyle: StyleSpecification | null = null;

function getRasterFallbackStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      "carto-raster": {
        type: "raster",
        tiles: [
          "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
          "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        ],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "carto-raster-layer",
        type: "raster",
        source: "carto-raster",
        paint: {},
      },
    ],
  } as StyleSpecification;
}

function applyPalette(
  base: StyleSpecification,
  enable3DBuildings: boolean
): StyleSpecification {
  const p = VICE_PALETTE;
  const cloned = JSON.parse(JSON.stringify(base)) as StyleSpecification;

  const layers = (cloned.layers || []).map((layer) => {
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
      else if (id.includes("ice") || id.includes("glacier")) paint["fill-color"] = "#1E293B";
      else if (id.includes("aeroway")) paint["fill-color"] = p.building;
    } else if (layer.type === "line") {
      if (id === "waterway") paint["line-color"] = p.waterway;
      else if (id.startsWith("boundary_country")) {
        paint["line-color"] = p.countryBorder;
        paint["line-opacity"] = 0.85;
      } else if (id.startsWith("boundary_state")) {
        paint["line-color"] = p.stateBorder;
        paint["line-opacity"] = 0.55;
      } else if (id.includes("motorway")) {
        paint["line-color"] = id.includes("casing") ? p.ocean : p.motorway;
      } else if (id.includes("highway_major")) {
        paint["line-color"] = id.includes("casing") ? p.land : p.majorRoad;
      } else if (
        id.includes("highway_minor") ||
        id.includes("highway_path") ||
        id.includes("road_pier")
      ) {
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
      paint["raster-opacity"] = 0.08;
    }

    return { ...layer, paint } as typeof layer;
  });

  // Add Vice 3D building extrusions — keep low residential boxes subtle so personal 3D houses stand out!
  if (enable3DBuildings && cloned.sources?.openmaptiles) {
    const buildIdx = layers.findIndex((l) => l.id === "building");
    const extrusionLayer = {
      id: "building-3d",
      type: "fill-extrusion" as const,
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-extrusion-color": [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], 10],
          0,
          "#3B2D63",
          12,
          "#7E22CE",
          40,
          "#EC4899",
          100,
          "#F59E0B",
        ],
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13,
          0,
          13.6,
          ["coalesce", ["get", "render_height"], 10],
        ],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], 10],
          0,
          0.34,
          14,
          0.38,
          35,
          0.78,
        ],
      },
    };
    if (buildIdx !== -1) {
      layers.splice(buildIdx + 1, 0, extrusionLayer as (typeof layers)[number]);
    } else {
      layers.push(extrusionLayer as (typeof layers)[number]);
    }
  }

  cloned.layers = layers;
  return cloned;
}

export async function getStylizedMapStyle(
  _theme?: MapTheme,
  enable3DBuildings = true
): Promise<StyleSpecification> {
  void _theme;
  try {
    if (!cachedBaseStyle) {
      const res = await fetch("https://tiles.openfreemap.org/styles/dark", {
        cache: "force-cache",
      });
      if (!res.ok) throw new Error(`Style HTTP ${res.status}`);
      cachedBaseStyle = (await res.json()) as StyleSpecification;
    }
    return applyPalette(cachedBaseStyle, enable3DBuildings);
  } catch (err) {
    console.warn("OpenFreeMap style fetch failed, using raster fallback:", err);
    return getRasterFallbackStyle();
  }
}
