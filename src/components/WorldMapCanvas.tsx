"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { CircleMember, LandmarkPin } from "@/lib/types";
import { getStylizedMapStyle, type MapTheme } from "@/lib/map-styles";
import { renderAvatarSvgString } from "@/lib/avatar";
import { normalizeHomeCustomization } from "@/lib/home-customizer";
import {
  createHouses3DLayer,
  type HousePlacementOverride,
} from "@/lib/maplibre-3d-houses";
import { groupMembersIntoHouseholds } from "@/lib/households";
import {
  getGtaQuestBlipStyle,
  type MapQuestMarker,
} from "@/lib/map-quests";

if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
}

export interface WorldDropMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  placeName?: string;
  relicEmoji: string;
  claimedByMe: boolean;
}

export interface RadarPingMarker {
  lat: number;
  lng: number;
  emoji: string;
  label: string;
  color: string;
}

export interface CareSpotMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  spotKind: string;
}

export interface MemorialMarker {
  id: string;
  lat: number;
  lng: number;
  fullName: string;
  isGlowing: boolean;
}

export interface WorldMapCanvasProps {
  members: CircleMember[];
  landmarks: LandmarkPin[];
  theme?: MapTheme;
  viewMode?: "3d" | "2d";
  flyTarget?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  worldDrops?: WorldDropMarker[];
  onSelectDrop?: (dropId: string) => void;
  careSpots?: CareSpotMarker[];
  onSelectCareSpot?: (spotId: string) => void;
  memorialPins?: MemorialMarker[];
  onSelectMemorial?: (memorialId: string) => void;
  mapQuests?: MapQuestMarker[];
  onSelectQuest?: (questId: string) => void;
  laserLine?: { from: [number, number]; to: [number, number] } | null;
  radarPings?: RadarPingMarker[];
  onSelectLandmark?: (pin: LandmarkPin) => void;
  onSelectMember?: (member: CircleMember) => void;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  revealCoords?: { lat: number; lng: number; label?: string } | null;
  housePlacementPreview?: HousePlacementOverride | null;
  compact?: boolean;
}

function buildLotPolygon(lat: number, lng: number): GeoJSON.Feature {
  const halfLat = 0.00012; // ~13m
  const halfLng = 0.00018; // ~15m at mid-US latitudes
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lng - halfLng, lat - halfLat],
          [lng + halfLng, lat - halfLat],
          [lng + halfLng, lat + halfLat],
          [lng - halfLng, lat + halfLat],
          [lng - halfLng, lat - halfLat],
        ],
      ],
    },
    properties: {},
  };
}

function ensureOverlaySources(
  map: maplibregl.Map,
  features: GeoJSON.Feature[],
  theme: MapTheme,
  laserLine: { from: [number, number]; to: [number, number] } | null,
  lotFeatures: GeoJSON.Feature[] = []
) {
  const ringColor = "#F472B6";
  const glowColor = "#F472B6";
  void theme;

  // 1. Lit city halos
  const existing = map.getSource("lit-cities") as maplibregl.GeoJSONSource | undefined;
  if (existing) {
    existing.setData({ type: "FeatureCollection", features });
    if (map.getLayer("lit-cities-glow")) map.setPaintProperty("lit-cities-glow", "circle-color", glowColor);
    if (map.getLayer("lit-cities-ring")) map.setPaintProperty("lit-cities-ring", "circle-stroke-color", ringColor);
  } else {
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
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 26, 8, 52, 16, 72],
          "circle-color": glowColor,
          "circle-opacity": 0.28,
          "circle-blur": 0.78,
        },
      });
      map.addLayer({
        id: "lit-cities-ring",
        type: "circle",
        source: "lit-cities",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 12, 8, 22, 16, 36],
          "circle-color": "transparent",
          "circle-stroke-color": ringColor,
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.85,
        },
      });
    } catch {
      // style transitioning
    }
  }

  // 2. 3D Geo-Radar Laser Beam
  const laserData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: laserLine
      ? [{ type: "Feature", geometry: { type: "LineString", coordinates: [laserLine.from, laserLine.to] }, properties: {} }]
      : [],
  };
  const laserSrc = map.getSource("geo-laser") as maplibregl.GeoJSONSource | undefined;
  if (laserSrc) {
    laserSrc.setData(laserData);
  } else {
    try {
      map.addSource("geo-laser", { type: "geojson", data: laserData });
      map.addLayer({
        id: "geo-laser-line",
        type: "line",
        source: "geo-laser",
        paint: { "line-color": "#10B981", "line-width": 4, "line-dasharray": [1.5, 1.5] },
      });
    } catch {
      // ignore
    }
  }

  // 3. Custom Home Lot Pads (glowing emerald/gold parcels beneath personal 3D houses when zoomed in)
  const lotData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: lotFeatures,
  };
  const lotSrc = map.getSource("custom-home-lots") as maplibregl.GeoJSONSource | undefined;
  if (lotSrc) {
    lotSrc.setData(lotData);
  } else {
    try {
      map.addSource("custom-home-lots", { type: "geojson", data: lotData });
      map.addLayer({
        id: "custom-home-lots-fill",
        type: "fill",
        source: "custom-home-lots",
        minzoom: 13.8,
        paint: {
          "fill-color": "#166534",
          "fill-opacity": 0.45,
        },
      });
      map.addLayer({
        id: "custom-home-lots-line",
        type: "line",
        source: "custom-home-lots",
        minzoom: 13.8,
        paint: {
          "line-color": "#FCD34D",
          "line-width": 2.4,
          "line-opacity": 0.85,
        },
      });
    } catch {
      // style transitioning
    }
  }
}

export default function WorldMapCanvas({
  members,
  landmarks,
  theme = "vice",
  viewMode = "3d",
  flyTarget = null,
  worldDrops = [],
  onSelectDrop,
  careSpots = [],
  onSelectCareSpot,
  memorialPins = [],
  onSelectMemorial,
  mapQuests = [],
  onSelectQuest,
  laserLine = null,
  radarPings = [],
  onSelectLandmark,
  onSelectMember,
  pickMode = false,
  pickedCoords = null,
  onPickCoords,
  revealCoords = null,
  housePlacementPreview = null,
  compact = false,
}: WorldMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const houseNodesRef = useRef<Array<{ compactEl: HTMLSpanElement; houseEl: HTMLSpanElement }>>([]);
  const dropMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pingMarkersRef = useRef<maplibregl.Marker[]>([]);
  const careMarkersRef = useRef<maplibregl.Marker[]>([]);
  const memorialMarkersRef = useRef<maplibregl.Marker[]>([]);
  const questMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const revealMarkerRef = useRef<maplibregl.Marker | null>(null);

  const onPickRef = useRef(onPickCoords);
  const pickModeRef = useRef(pickMode);
  const onSelectLandmarkRef = useRef(onSelectLandmark);
  const onSelectMemberRef = useRef(onSelectMember);
  const onSelectDropRef = useRef(onSelectDrop);
  const onSelectCareRef = useRef(onSelectCareSpot);
  const onSelectMemorialRef = useRef(onSelectMemorial);
  const onSelectQuestRef = useRef(onSelectQuest);
  const membersRef = useRef<CircleMember[]>(members);
  const placementRef = useRef<HousePlacementOverride | null>(housePlacementPreview);
  const featuresRef = useRef<GeoJSON.Feature[]>([]);
  const lotFeaturesRef = useRef<GeoJSON.Feature[]>([]);
  const themeRef = useRef<MapTheme>(theme);
  const laserRef = useRef(laserLine);
  const lastBoundsKeyRef = useRef<string>("");
  const lastFlySeqRef = useRef<number>(-1);
  const mountedKeyRef = useRef<string>(`${theme}-${viewMode}`);
  const [mapReady, setMapReady] = useState(false);

  const sync3DHousesLayer = useCallback(
    (
      map: maplibregl.Map,
      list: CircleMember[],
      override: HousePlacementOverride | null = null
    ) => {
      try {
        if (map.getLayer("custom-3d-houses")) {
          map.removeLayer("custom-3d-houses");
        }
        const hasAny =
          list.some((m) => m.lat !== null && m.lng !== null) || Boolean(override);
        if (!compact && hasAny) {
          map.addLayer(createHouses3DLayer(list, override));
          map.triggerRepaint();
        }
      } catch {
        // style transitioning
      }
    },
    [compact]
  );

  useEffect(() => {
    membersRef.current = members;
    placementRef.current = housePlacementPreview;
  }, [members, housePlacementPreview]);

  useEffect(() => {
    onPickRef.current = onPickCoords;
    pickModeRef.current = pickMode;
  }, [onPickCoords, pickMode]);

  useEffect(() => {
    onSelectLandmarkRef.current = onSelectLandmark;
    onSelectMemberRef.current = onSelectMember;
    onSelectDropRef.current = onSelectDrop;
    onSelectCareRef.current = onSelectCareSpot;
    onSelectMemorialRef.current = onSelectMemorial;
    onSelectQuestRef.current = onSelectQuest;
  }, [onSelectLandmark, onSelectMember, onSelectDrop, onSelectCareSpot, onSelectMemorial, onSelectQuest]);

  useEffect(() => {
    themeRef.current = theme;
    laserRef.current = laserLine;
  }, [theme, laserLine]);

  // Initialize MapLibre v6 in 3D or 2D
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
      const style = await getStylizedMapStyle(themeRef.current, viewMode === "3d");
      if (cancelled || !containerRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [-88, 39.5],
        zoom: compact ? 3.1 : 3.9,
        pitch: viewMode === "3d" && !compact ? 52 : 0,
        bearing: viewMode === "3d" && !compact ? -14 : 0,
        attributionControl: { compact: true },
      });

      map.on("click", (ev) => {
        if (pickModeRef.current && onPickRef.current) {
          onPickRef.current({
            lat: Number(ev.lngLat.lat.toFixed(5)),
            lng: Number(ev.lngLat.lng.toFixed(5)),
          });
        }
      });

      const applyHouseZoomMode = () => {
        const z = map.getZoom();
        const show3DHouse = !compact && z >= 13.8;
        for (const node of houseNodesRef.current) {
          if (show3DHouse) {
            node.compactEl.style.display = "none";
            node.houseEl.style.display = "flex";
          } else {
            node.compactEl.style.display = "flex";
            node.houseEl.style.display = "none";
          }
        }
      };

      const markReady = () => {
        ensureOverlaySources(
          map,
          featuresRef.current,
          themeRef.current,
          laserRef.current,
          lotFeaturesRef.current
        );
        sync3DHousesLayer(map, membersRef.current, placementRef.current);
        applyHouseZoomMode();
        setMapReady(true);
      };

      map.on("zoom", applyHouseZoomMode);
      map.on("style.load", markReady);
      map.on("load", markReady);
      if (map.isStyleLoaded()) markReady();

      resizeObserver = new ResizeObserver(() => map.resize());
      resizeObserver.observe(containerRef.current);

      mapRef.current = map;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  // Swap theme or 3D building extrusions seamlessly
  useEffect(() => {
    const map = mapRef.current;
    const nextKey = `${theme}-${viewMode}`;
    if (!map || !mapReady || nextKey === mountedKeyRef.current) return;
    mountedKeyRef.current = nextKey;

    let cancelled = false;
    getStylizedMapStyle(theme, viewMode === "3d").then((style) => {
      if (cancelled || !mapRef.current) return;
      map.setStyle(style);
      map.easeTo({
        pitch: viewMode === "3d" && !compact ? 58 : 0,
        bearing: viewMode === "3d" && !compact ? -16 : 0,
        duration: 750,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [theme, viewMode, mapReady, compact]);

  // GTA-V Character-Switch Sky-Dive flyTo camera transition
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !flyTarget || flyTarget.seq === lastFlySeqRef.current) return;
    lastFlySeqRef.current = flyTarget.seq;
    map.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: flyTarget.zoom ?? (viewMode === "3d" ? 17.2 : 15.5),
      pitch: viewMode === "3d" ? 64 : 0,
      bearing: viewMode === "3d" ? -20 : 0,
      speed: 1.4,
      curve: 1.65,
      essential: true,
    });
  }, [flyTarget, mapReady, viewMode]);

  // Sync dynamic overlay lines (laser + lots)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    ensureOverlaySources(
      map,
      featuresRef.current,
      themeRef.current,
      laserLine,
      lotFeaturesRef.current
    );
  }, [laserLine, mapReady]);

  // Sync customized House markers & Gold Star Landmarks
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    houseNodesRef.current = [];

    const features: GeoJSON.Feature[] = [];
    const lotFeatures: GeoJSON.Feature[] = [];
    const bounds = new maplibregl.LngLatBounds();
    let hasBounds = false;

    const currentZoom = map.getZoom();
    const show3DHouseNow = !compact && currentZoom >= 13.8;

    const buildAvatarNode = (member: CircleMember, sizePx: number) => {
      const wrap = document.createElement("span");
      wrap.style.position = "relative";
      wrap.style.width = `${sizePx}px`;
      wrap.style.height = `${sizePx}px`;
      wrap.style.borderRadius = "9999px";
      wrap.style.overflow = "hidden";
      wrap.style.display = "flex";
      wrap.style.alignItems = "center";
      wrap.style.justifyContent = "center";
      wrap.style.background = "#231F1D";
      wrap.style.color = "#FEF3C7";
      wrap.style.fontWeight = "800";
      wrap.style.fontSize = sizePx <= 32 ? "11px" : "13px";
      if (member.avatarUrl) {
        const img = document.createElement("img");
        img.src = member.avatarUrl;
        img.alt = member.displayName;
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        wrap.appendChild(img);
      } else if (member.avatarConfig) {
        wrap.innerHTML = renderAvatarSvgString(member.avatarConfig);
        const svgEl = wrap.querySelector("svg");
        if (svgEl) {
          svgEl.setAttribute("width", "100%");
          svgEl.setAttribute("height", "100%");
        }
      } else {
        wrap.textContent = member.displayName.slice(0, 2).toUpperCase();
      }
      return wrap;
    };

    const households = groupMembersIntoHouseholds(members, housePlacementPreview);

    const buildAvatarStack = (residents: CircleMember[], sizePx: number) => {
      const stack = document.createElement("span");
      stack.style.display = "inline-flex";
      stack.style.alignItems = "center";
      residents.slice(0, 3).forEach((res, idx) => {
        const av = buildAvatarNode(res, sizePx);
        if (idx > 0) {
          av.style.marginLeft = `-${Math.round(sizePx * 0.34)}px`;
          av.style.border = "2px solid #1A1430";
        }
        av.style.zIndex = String(10 - idx);
        stack.appendChild(av);
      });
      return stack;
    };

    for (const group of households) {
      const member = group.host;
      const mLat = group.lat;
      const mLng = group.lng;
      hasBounds = true;
      bounds.extend([mLng, mLat]);
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [mLng, mLat] },
        properties: { kind: "member" },
      });
      lotFeatures.push(buildLotPolygon(mLat, mLng));

      const hc = normalizeHomeCustomization(member.homeCustomization);
      const displayShort = group.label;
      const subNick = hc.nickname.trim();
      const anyRecent = group.residents.some((r) => r.isRecentlyActive);

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `${displayShort}'s 3D home`);
      el.style.padding = "0";
      el.style.border = "0";
      el.style.background = "transparent";
      el.style.cursor = "pointer";
      el.style.display = "flex";
      el.style.alignItems = "flex-end";
      el.style.justifyContent = "center";
      el.style.overflow = "visible";

      // 1. COMPACT PIN (shown when zoomed out < 13.8)
      const compactEl = document.createElement("span");
      compactEl.className = "fqh-pin-compact";
      compactEl.style.position = "relative";
      compactEl.style.minWidth = group.residents.length > 1 ? "64px" : "52px";
      compactEl.style.height = "52px";
      compactEl.style.padding = group.residents.length > 1 ? "0 6px" : "0";
      compactEl.style.borderRadius = "16px";
      compactEl.style.border = `3px solid ${hc.roofColor}`;
      compactEl.style.background = hc.wallColor;
      compactEl.style.display = show3DHouseNow ? "none" : "flex";
      compactEl.style.alignItems = "center";
      compactEl.style.justifyContent = "center";
      compactEl.style.boxShadow = "0 6px 20px rgba(0,0,0,0.45)";
      compactEl.style.overflow = "visible";

      if (anyRecent) {
        const pulse = document.createElement("span");
        pulse.className = "fqh-pulse-ring";
        compactEl.appendChild(pulse);
      }

      const roof = document.createElement("span");
      roof.style.position = "absolute";
      roof.style.top = "-14px";
      roof.style.left = "50%";
      roof.style.transform = "translateX(-50%)";
      roof.style.width = "0";
      roof.style.height = "0";
      roof.style.borderLeft = `${group.residents.length > 1 ? 30 : 24}px solid transparent`;
      roof.style.borderRight = `${group.residents.length > 1 ? 30 : 24}px solid transparent`;
      roof.style.borderBottom = `14px solid ${hc.roofColor}`;
      roof.style.pointerEvents = "none";
      roof.style.zIndex = "3";
      compactEl.appendChild(roof);

      const compactAvatar = buildAvatarStack(
        group.residents,
        group.residents.length > 1 ? 34 : 40
      );
      compactAvatar.style.zIndex = "2";
      compactEl.appendChild(compactAvatar);

      const nameTag = document.createElement("span");
      nameTag.textContent = displayShort;
      nameTag.style.position = "absolute";
      nameTag.style.top = "54px";
      nameTag.style.left = "50%";
      nameTag.style.transform = "translateX(-50%)";
      nameTag.style.whiteSpace = "nowrap";
      nameTag.style.fontSize = "11px";
      nameTag.style.fontWeight = "800";
      nameTag.style.color = "#FFFFFF";
      nameTag.style.background = "rgba(26, 20, 48, 0.94)";
      nameTag.style.border = `1.5px solid #F472B6`;
      nameTag.style.padding = "1px 8px";
      nameTag.style.borderRadius = "9999px";
      nameTag.style.pointerEvents = "none";
      nameTag.style.zIndex = "4";
      compactEl.appendChild(nameTag);

      // 2. FLOATING VICE NAMEPLATE (sits cleanly above the real rotatable Three.js 3D house!)
      const houseEl = document.createElement("span");
      houseEl.className = "fqh-pin-label3d";
      houseEl.style.position = "relative";
      houseEl.style.display = show3DHouseNow ? "flex" : "none";
      houseEl.style.flexDirection = "column";
      houseEl.style.alignItems = "center";
      houseEl.style.paddingBottom = "14px";
      houseEl.style.pointerEvents = "auto";
      houseEl.style.overflow = "visible";

      const pill = document.createElement("span");
      pill.style.display = "flex";
      pill.style.alignItems = "center";
      pill.style.gap = "6px";
      pill.style.padding = "3px 10px 3px 4px";
      pill.style.borderRadius = "9999px";
      pill.style.background = "rgba(26, 20, 48, 0.94)";
      pill.style.border = "2px solid #FCD34D";
      pill.style.boxShadow = "0 6px 18px rgba(0,0,0,0.6), 0 0 14px rgba(244,114,182,0.45)";
      pill.style.whiteSpace = "nowrap";

      pill.appendChild(buildAvatarStack(group.residents, 26));

      const textCol = document.createElement("span");
      textCol.style.display = "flex";
      textCol.style.flexDirection = "column";
      textCol.style.alignItems = "flex-start";

      const primaryLine = document.createElement("span");
      primaryLine.textContent = displayShort;
      primaryLine.style.fontSize = "11px";
      primaryLine.style.fontWeight = "900";
      primaryLine.style.color = "#FEF3C7";
      primaryLine.style.lineHeight = "1.15";
      textCol.appendChild(primaryLine);

      if (subNick) {
        const subLine = document.createElement("span");
        subLine.textContent = subNick;
        subLine.style.fontSize = "9px";
        subLine.style.fontWeight = "700";
        subLine.style.color = "#F472B6";
        subLine.style.lineHeight = "1.05";
        textCol.appendChild(subLine);
      }
      pill.appendChild(textCol);
      houseEl.appendChild(pill);

      el.appendChild(compactEl);
      el.appendChild(houseEl);
      houseNodesRef.current.push({ compactEl, houseEl });

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectMemberRef.current) onSelectMemberRef.current(member);
      });

      markersRef.current.push(
        new maplibregl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([mLng, mLat])
          .addTo(map)
      );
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
      el.style.color = "#231F1D";
      el.style.fontSize = "19px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.boxShadow = "0 0 18px rgba(245, 158, 11, 0.7)";
      el.textContent = "★";

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectLandmarkRef.current) onSelectLandmarkRef.current(pin);
      });

      markersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([pin.lng, pin.lat]).addTo(map)
      );
    }

    featuresRef.current = features;
    lotFeaturesRef.current = lotFeatures;
    ensureOverlaySources(
      map,
      features,
      themeRef.current,
      laserRef.current,
      lotFeatures
    );
    sync3DHousesLayer(map, members, housePlacementPreview);

    const boundsKey = features
      .map((f) => {
        const pt = f.geometry as GeoJSON.Point;
        return `${pt.coordinates[0].toFixed(3)},${pt.coordinates[1].toFixed(3)}`;
      })
      .sort()
      .join("|");

    if (!compact && hasBounds && !pickMode && !flyTarget && !housePlacementPreview && boundsKey !== lastBoundsKeyRef.current) {
      lastBoundsKeyRef.current = boundsKey;
      if (features.length === 1) {
        const pt = features[0].geometry as GeoJSON.Point;
        map.flyTo({
          center: [pt.coordinates[0], pt.coordinates[1]],
          zoom: viewMode === "3d" ? 15.8 : 11,
          pitch: viewMode === "3d" ? 60 : 0,
          duration: 850,
        });
      } else {
        map.fitBounds(bounds, { padding: 80, maxZoom: 12, duration: 850 });
      }
    }
  }, [members, landmarks, compact, pickMode, mapReady, viewMode, flyTarget, housePlacementPreview, sync3DHousesLayer]);

  // Real-Place & Community Map Drops
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    dropMarkersRef.current.forEach((m) => m.remove());
    dropMarkersRef.current = [];

    for (const drop of worldDrops) {
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Real Place Drop: ${drop.placeName || drop.title}`);
      el.style.width = "44px";
      el.style.height = "44px";
      el.style.borderRadius = "14px";
      el.style.border = drop.claimedByMe ? "2.5px solid #10B981" : "2.5px solid #FCD34D";
      el.style.background = drop.claimedByMe ? "#064E3B" : "#1A1430";
      el.style.fontSize = "22px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.overflow = "visible";
      el.style.boxShadow = drop.claimedByMe
        ? "0 4px 12px rgba(16,185,129,0.55)"
        : "0 0 22px rgba(251,191,36,0.85)";
      el.textContent = drop.relicEmoji || "📍";

      const shortPlace = (drop.placeName || drop.title || "").slice(0, 22);
      if (shortPlace) {
        const tag = document.createElement("span");
        tag.textContent = drop.claimedByMe ? `✓ ${shortPlace}` : shortPlace;
        tag.style.position = "absolute";
        tag.style.top = "46px";
        tag.style.left = "50%";
        tag.style.transform = "translateX(-50%)";
        tag.style.whiteSpace = "nowrap";
        tag.style.fontSize = "10px";
        tag.style.fontWeight = "800";
        tag.style.color = drop.claimedByMe ? "#A7F3D0" : "#FEF3C7";
        tag.style.background = "rgba(26, 20, 48, 0.92)";
        tag.style.border = `1px solid ${drop.claimedByMe ? "#10B981" : "#F59E0B"}`;
        tag.style.padding = "1px 7px";
        tag.style.borderRadius = "9999px";
        tag.style.pointerEvents = "none";
        el.appendChild(tag);
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectDropRef.current) onSelectDropRef.current(drop.id);
      });
      dropMarkersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([drop.lng, drop.lat]).addTo(map)
      );
    }
  }, [worldDrops, mapReady]);

  // Geo-Radar Scavenger Hunt Ping Markers (hot/cold rings)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    pingMarkersRef.current.forEach((m) => m.remove());
    pingMarkersRef.current = [];

    for (const ping of radarPings) {
      const el = document.createElement("div");
      el.style.width = "36px";
      el.style.height = "36px";
      el.style.borderRadius = "9999px";
      el.style.border = `3px solid ${ping.color}`;
      el.style.background = "rgba(26,20,48,0.88)";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.fontSize = "18px";
      el.style.boxShadow = `0 0 18px ${ping.color}`;
      el.textContent = ping.emoji;

      const label = document.createElement("span");
      label.textContent = ping.label;
      label.style.position = "absolute";
      label.style.top = "38px";
      label.style.left = "50%";
      label.style.transform = "translateX(-50%)";
      label.style.whiteSpace = "nowrap";
      label.style.fontSize = "10px";
      label.style.fontWeight = "800";
      label.style.color = "#FFFFFF";
      label.style.background = "rgba(26,20,48,0.92)";
      label.style.border = `1px solid ${ping.color}`;
      label.style.padding = "1px 7px";
      label.style.borderRadius = "9999px";
      el.appendChild(label);

      pingMarkersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([ping.lng, ping.lat]).addTo(map)
      );
    }
  }, [radarPings, mapReady]);

  // Temporary Care & Gathering Spots (Hospitals, Recovery, Vacations)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    careMarkersRef.current.forEach((m) => m.remove());
    careMarkersRef.current = [];
    const kindEmoji: Record<string, string> = {
      hospital: "🏥",
      recovery: "💐",
      vacation: "🏖️",
      milestone: "🎓",
      reunion: "🎉",
    };

    for (const cs of careSpots) {
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Care Spot: ${cs.title}`);
      el.style.width = "44px";
      el.style.height = "44px";
      el.style.borderRadius = "9999px";
      el.style.border = "3px solid #A7F3D0";
      el.style.background = "#1E6B52";
      el.style.fontSize = "21px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.boxShadow = "0 0 22px rgba(16,185,129,0.75)";
      el.textContent = kindEmoji[cs.spotKind] || "💐";
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectCareRef.current) onSelectCareRef.current(cs.id);
      });
      careMarkersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([cs.lng, cs.lat]).addTo(map)
      );
    }
  }, [careSpots, mapReady]);

  // Memorial & Ofrenda Candlelight Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    memorialMarkersRef.current.forEach((m) => m.remove());
    memorialMarkersRef.current = [];

    for (const mp of memorialPins) {
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Ofrenda for ${mp.fullName}`);
      el.style.width = "42px";
      el.style.height = "42px";
      el.style.borderRadius = "9999px";
      el.style.border = mp.isGlowing ? "3px solid #FEF08A" : "2.5px solid #F59E0B";
      el.style.background = "#451A2B";
      el.style.fontSize = "20px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.boxShadow = mp.isGlowing
        ? "0 0 28px rgba(252,211,77,0.95)"
        : "0 0 18px rgba(245,158,11,0.65)";
      el.textContent = "🕯️";
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectMemorialRef.current) onSelectMemorialRef.current(mp.id);
      });
      memorialMarkersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([mp.lng, mp.lat]).addTo(map)
      );
    }
  }, [memorialPins, mapReady]);

  // GTA-Style Clickable Mission Blips (Active Family Quests on the Map)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    questMarkersRef.current.forEach((m) => m.remove());
    questMarkersRef.current = [];

    for (const q of mapQuests) {
      const blip = getGtaQuestBlipStyle(q.questType, q.gameType);
      const wrap = document.createElement("button");
      wrap.type = "button";
      wrap.setAttribute("aria-label", `${blip.badgeLabel}: ${q.title}`);
      wrap.title = `${blip.badgeLabel}: ${q.title} (+${q.xpReward} XP)`;
      wrap.style.width = "46px";
      wrap.style.height = "46px";
      wrap.style.display = "flex";
      wrap.style.alignItems = "center";
      wrap.style.justifyContent = "center";
      wrap.style.background = "transparent";
      wrap.style.border = "none";
      wrap.style.padding = "0";
      wrap.style.cursor = "pointer";
      if (q.hasSubmitted) {
        wrap.style.opacity = "0.82";
      }

      if (!q.hasSubmitted) {
        const pulse = document.createElement("span");
        pulse.className = "fqh-pulse-ring";
        pulse.style.borderColor = blip.border;
        pulse.style.background = blip.glow.replace(/0\.[0-9]+\)/, "0.22)");
        wrap.appendChild(pulse);
      }

      const disc = document.createElement("span");
      disc.style.position = "relative";
      disc.style.zIndex = "2";
      disc.style.width = blip.shape === "diamond" ? "36px" : "42px";
      disc.style.height = blip.shape === "diamond" ? "36px" : "42px";
      disc.style.borderRadius = blip.shape === "diamond" ? "9px" : "9999px";
      disc.style.background = blip.bg;
      disc.style.border = `3px solid ${blip.border}`;
      disc.style.boxShadow = `0 0 22px ${blip.glow}, 0 4px 12px rgba(0,0,0,0.6)`;
      disc.style.display = "flex";
      disc.style.alignItems = "center";
      disc.style.justifyContent = "center";
      if (blip.shape === "diamond") {
        disc.style.transform = "rotate(45deg)";
      }

      const sym = document.createElement("span");
      sym.textContent = blip.symbol;
      sym.style.color = blip.text;
      sym.style.fontSize = blip.symbol.length > 1 ? "18px" : "19px";
      sym.style.fontWeight = "900";
      sym.style.lineHeight = "1";
      sym.style.fontFamily =
        "system-ui, -apple-system, 'Segoe UI', Impact, sans-serif";
      if (blip.shape === "diamond") {
        sym.style.transform = "rotate(-45deg)";
      }
      disc.appendChild(sym);
      wrap.appendChild(disc);

      if (q.hasSubmitted) {
        const check = document.createElement("span");
        check.textContent = "✓";
        check.style.position = "absolute";
        check.style.top = "-3px";
        check.style.right = "-3px";
        check.style.zIndex = "4";
        check.style.width = "18px";
        check.style.height = "18px";
        check.style.borderRadius = "9999px";
        check.style.background = "#10B981";
        check.style.color = "#FFFFFF";
        check.style.border = "2px solid #FFFFFF";
        check.style.fontSize = "11px";
        check.style.fontWeight = "900";
        check.style.display = "flex";
        check.style.alignItems = "center";
        check.style.justifyContent = "center";
        wrap.appendChild(check);
      }

      const tag = document.createElement("span");
      tag.textContent = q.hasSubmitted ? "✓ Done" : `+${q.xpReward} XP`;
      tag.style.position = "absolute";
      tag.style.top = "47px";
      tag.style.left = "50%";
      tag.style.transform = "translateX(-50%)";
      tag.style.whiteSpace = "nowrap";
      tag.style.fontSize = "10px";
      tag.style.fontWeight = "900";
      tag.style.letterSpacing = "0.02em";
      tag.style.color = q.hasSubmitted ? "#6EE7B7" : blip.text;
      tag.style.background = "rgba(26,20,48,0.94)";
      tag.style.border = `1.5px solid ${q.hasSubmitted ? "#10B981" : blip.border}`;
      tag.style.padding = "1px 6px";
      tag.style.borderRadius = "9999px";
      tag.style.boxShadow = "0 2px 8px rgba(0,0,0,0.45)";
      tag.style.zIndex = "3";
      wrap.appendChild(tag);

      wrap.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (onSelectQuestRef.current) onSelectQuestRef.current(q.id);
      });

      questMarkersRef.current.push(
        new maplibregl.Marker({ element: wrap })
          .setLngLat([q.lng, q.lat])
          .addTo(map)
      );
    }
  }, [mapQuests, mapReady]);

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

  // Revealed Geo-Radar / Geo-Guess marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (revealMarkerRef.current) {
      revealMarkerRef.current.remove();
      revealMarkerRef.current = null;
    }
    if (revealCoords) {
      const el = document.createElement("div");
      el.style.width = "38px";
      el.style.height = "38px";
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
      map.flyTo({
        center: [revealCoords.lng, revealCoords.lat],
        zoom: viewMode === "3d" ? 13.5 : 8,
        pitch: viewMode === "3d" ? 55 : 0,
        duration: 900,
      });
    }
  }, [revealCoords, viewMode]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className={`absolute inset-0 w-full h-full ${pickMode ? "cursor-crosshair" : ""}`}
      />
    </div>
  );
}
