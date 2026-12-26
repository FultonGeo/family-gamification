"use client";

import React, { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { CircleMember, LandmarkPin } from "@/lib/types";

// Free, no-API-key dark vector style ideal for the retro-arcade Family World Map
const DARK_ARCADE_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export interface WorldMapCanvasProps {
  members: CircleMember[];
  landmarks: LandmarkPin[];
  onSelectLandmark?: (pin: LandmarkPin) => void;
  onSelectMember?: (member: CircleMember) => void;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  revealCoords?: { lat: number; lng: number; label?: string } | null;
  compact?: boolean;
}

export default function WorldMapCanvas({
  members,
  landmarks,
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

  useEffect(() => {
    onPickRef.current = onPickCoords;
    pickModeRef.current = pickMode;
  }, [onPickCoords, pickMode]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_ARCADE_STYLE,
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

    map.on("load", () => {
      // Cooperative "Light Up the Map" Fog-of-War glow halos around visited/home cities
      map.addSource("lit-cities", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "lit-cities-glow",
        type: "circle",
        source: "lit-cities",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 22, 6, 48, 10, 90],
          "circle-color": "#F59E0B",
          "circle-opacity": 0.16,
          "circle-blur": 0.85,
        },
      });
      map.addLayer({
        id: "lit-cities-ring",
        type: "circle",
        source: "lit-cities",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 10, 6, 20, 10, 38],
          "circle-color": "transparent",
          "circle-stroke-color": "#FBBF24",
          "circle-stroke-width": 1.5,
          "circle-stroke-opacity": 0.4,
        },
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [compact]);

  // Sync Fog-of-War lit city halos, member avatar pins, and Gold Star landmark markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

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
      el.style.position = "relative";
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

    const updateSource = () => {
      const src = map.getSource("lit-cities") as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData({ type: "FeatureCollection", features });
      }
    };
    if (map.isStyleLoaded()) {
      updateSource();
    } else {
      map.once("load", updateSource);
    }

    if (!compact && hasBounds && !pickMode) {
      map.fitBounds(bounds, { padding: 70, maxZoom: 6.5, duration: 700 });
    }
  }, [members, landmarks, onSelectLandmark, onSelectMember, compact, pickMode]);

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
    <div
      ref={containerRef}
      className={`w-full h-full ${pickMode ? "cursor-crosshair" : ""}`}
      style={{ minHeight: compact ? 250 : 420 }}
    />
  );
}
