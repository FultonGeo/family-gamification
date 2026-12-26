"use client";

import React, { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { CircleMember, LandmarkPin } from "@/lib/types";
import { getStylizedMapStyle, type MapTheme } from "@/lib/map-styles";

// Ensure MapLibre v6 Web Worker resolves cleanly under Next.js Turbopack
if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
}

export interface WorldMapCanvasProps {
  members: CircleMember[];
  landmarks: LandmarkPin[];
  theme?: MapTheme;
  onSelectLandmark?: (pin: LandmarkPin) => void;
  onSelectMember?: (member: CircleMember) => void;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  revealCoords?: { lat: number; lng: number; label?: string } | null;
  compact?: boolean;
}

function ensureLitCitiesOverlay(
  map: maplibregl.Map,
  features: GeoJSON.Feature[],
  theme: MapTheme
) {
  const ringColor = theme === "night" ? "#38BDF8" : theme === "heirloom" ? "#C2410C" : "#FBBF24";
  const glowColor = theme === "night" ? "#38BDF8" : theme === "heirloom" ? "#D97706" : "#F59E0B";
  const existing = map.getSource("lit-cities") as maplibregl.GeoJSONSource | undefined;
  if (existing) {
    existing.setData({ type: "FeatureCollection", features });
    if (map.getLayer("lit-cities-glow")) {
      map.setPaintProperty("lit-cities-glow", "circle-color", glowColor);
    }
    if (map.getLayer("lit-cities-ring")) {
      map.setPaintProperty("lit-cities-ring", "circle-stroke-color", ringColor);
    }
    return;
  }

  try {
    map.addSource("lit-cities", {
      type: "geojson",
      data: { type: "FeatureCollection", features },
    });
    map.addLayer({
      id: "lit-cities-glow",
      type: "circle",
      source: "lit-cities",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 24, 6, 52, 10, 96],
        "circle-color": glowColor,
        "circle-opacity": theme === "heirloom" ? 0.22 : 0.18,
        "circle-blur": 0.85,
      },
    });
    map.addLayer({
      id: "lit-cities-ring",
      type: "circle",
      source: "lit-cities",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 11, 6, 22, 10, 40],
        "circle-color": "transparent",
        "circle-stroke-color": ringColor,
        "circle-stroke-width": 1.6,
        "circle-stroke-opacity": 0.5,
      },
    });
  } catch {
    // Style may still be transitioning
  }
}

export default function WorldMapCanvas({
  members,
  landmarks,
  theme = "arcade",
  onSelectLandmark,
  onSelectMember,
  pickMode = false,
  pickedCoords = null,
  onPickCoords,
  revealCoords = null,
  compact = false,
}: WorldMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const revealMarkerRef = useRef<maplibregl.Marker | null>(null);
  const onPickRef = useRef(onPickCoords);
  const pickModeRef = useRef(pickMode);
  const featuresRef = useRef<GeoJSON.Feature[]>([]);
  const themeRef = useRef<MapTheme>(theme);
  const [mapReady, setMapReady] = useState(false);
  const mountedThemeRef = useRef<MapTheme>(theme);

  useEffect(() => {
    onPickRef.current = onPickCoords;
    pickModeRef.current = pickMode;
  }, [onPickCoords, pickMode]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  // Initialize MapLibre map once with stylized OpenFreeMap vector theme
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
      const style = await getStylizedMapStyle(mountedThemeRef.current);
      if (cancelled || !containerRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [-88, 39.5],
        zoom: compact ? 3.1 : 3.7,
        attributionControl: { compact: true },
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      map.on("click", (ev) => {
        if (pickModeRef.current && onPickRef.current) {
          onPickRef.current({
            lat: Number(ev.lngLat.lat.toFixed(4)),
            lng: Number(ev.lngLat.lng.toFixed(4)),
          });
        }
      });

      map.on("style.load", () => {
        ensureLitCitiesOverlay(map, featuresRef.current, themeRef.current);
        setMapReady(true);
      });

      resizeObserver = new ResizeObserver(() => {
        map.resize();
      });
      resizeObserver.observe(containerRef.current);

      mapRef.current = map;
      // Kick initial resize after layout settles on iOS Safari
      window.setTimeout(() => map.resize(), 150);
    }

    initMap();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapReady(false);
    };
  }, [compact]);

  // Swap theme seamlessly without destroying the map instance
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || theme === mountedThemeRef.current) return;
    mountedThemeRef.current = theme;
    let cancelled = false;
    getStylizedMapStyle(theme).then((style) => {
      if (cancelled || !mapRef.current) return;
      map.setStyle(style);
    });
    return () => {
      cancelled = true;
    };
  }, [theme, mapReady]);

  // Sync Fog-of-War lit city halos, member avatar pins, and Gold Star landmark markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const features: GeoJSON.Feature[] = [];
    const bounds = new maplibregl.LngLatBounds();
    let hasBounds = false;

    for (const member of members) {
      if (member.lat === null || member.lng === null) continue;
      hasBounds = true;
      bounds.extend([member.lng, member.lat]);
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [member.lng, member.lat] },
        properties: { kind: "member" },
      });

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `${member.displayName} in ${member.cityLabel || "family circle"}`);
      // Do NOT override position: relative here — MapLibre GL uses position: absolute to anchor markers!
      el.style.width = "44px";
      el.style.height = "44px";
      el.style.borderRadius = "9999px";
      el.style.border = member.isSeniorVip ? "3px solid #FBBF24" : "2.5px solid #38BDF8";
      el.style.background = member.isSeniorVip ? "#78350F" : "#0F172A";
      el.style.color = "#FEF3C7";
      el.style.fontWeight = "800";
      el.style.fontSize = "15px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.boxShadow = "0 4px 14px rgba(0,0,0,0.5)";

      if (member.isRecentlyActive) {
        const pulse = document.createElement("span");
        pulse.className = "fqh-pulse-ring";
        el.appendChild(pulse);
      }

      const initials = member.displayName
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
      const labelSpan = document.createElement("span");
      labelSpan.style.position = "relative";
      labelSpan.style.zIndex = "2";
      labelSpan.textContent = member.isSeniorVip ? `★${initials[0]}` : initials;
      el.appendChild(labelSpan);

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectMember) onSelectMember(member);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([member.lng, member.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    for (const pin of landmarks) {
      hasBounds = true;
      bounds.extend([pin.lng, pin.lat]);
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [pin.lng, pin.lat] },
        properties: { kind: "landmark" },
      });

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Gold Star Landmark: ${pin.title}`);
      el.style.width = "38px";
      el.style.height = "38px";
      el.style.borderRadius = "9999px";
      el.style.background = "linear-gradient(135deg, #F59E0B, #B45309)";
      el.style.border = "2.5px solid #FEF3C7";
      el.style.color = "#0B1221";
      el.style.fontSize = "19px";
      el.style.lineHeight = "1";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.boxShadow = "0 0 18px rgba(245, 158, 11, 0.7)";
      el.textContent = "★";

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectLandmark) onSelectLandmark(pin);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    featuresRef.current = features;
    ensureLitCitiesOverlay(map, features, theme);

    if (!compact && hasBounds && !pickMode) {
      map.fitBounds(bounds, { padding: 70, maxZoom: 6.5, duration: 700 });
    }
  }, [members, landmarks, theme, onSelectLandmark, onSelectMember, compact, pickMode, mapReady]);

  // Interactive pin-drop marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }
    if (pickedCoords) {
      const el = document.createElement("div");
      el.style.width = "30px";
      el.style.height = "30px";
      el.style.borderRadius = "9999px";
      el.style.background = "#EF4444";
      el.style.border = "3px solid #FFFFFF";
      el.style.boxShadow = "0 4px 12px rgba(239,68,68,0.6)";
      pickMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([pickedCoords.lng, pickedCoords.lat])
        .addTo(map);
    }
  }, [pickedCoords]);

  // Revealed Geo-Guess target marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (revealMarkerRef.current) {
      revealMarkerRef.current.remove();
      revealMarkerRef.current = null;
    }
    if (revealCoords) {
      const el = document.createElement("div");
      el.style.width = "36px";
      el.style.height = "36px";
      el.style.borderRadius = "9999px";
      el.style.background = "#10B981";
      el.style.border = "3px solid #FEF3C7";
      el.style.color = "#0B1221";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.fontWeight = "900";
      el.textContent = "★";
      revealMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([revealCoords.lng, revealCoords.lat])
        .addTo(map);
      map.flyTo({ center: [revealCoords.lng, revealCoords.lat], zoom: 6, duration: 800 });
    }
  }, [revealCoords]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className={`absolute inset-0 w-full h-full ${pickMode ? "cursor-crosshair" : ""}`}
      />
    </div>
  );
}
