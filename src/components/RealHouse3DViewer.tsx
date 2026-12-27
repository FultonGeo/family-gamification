"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, ExternalLink, Layers, Pause, Play, Palette } from "lucide-react";
import type { CircleMember } from "@/lib/types";
import { UserAvatar } from "./UserAvatar";

interface GoogleCameraOptions {
  center: { lat: number; lng: number; altitude: number };
  range: number;
  tilt: number;
  heading: number;
}

interface GoogleMap3DInstance extends HTMLElement {
  mode: string;
  center: { lat: number; lng: number; altitude: number };
  range: number;
  tilt: number;
  heading: number;
  flyCameraAround: (opts: {
    camera: GoogleCameraOptions;
    durationMillis: number;
    repeatCount: number;
  }) => void;
  flyCameraTo: (opts: { endCamera: GoogleCameraOptions; durationMillis: number }) => void;
  stopCameraAnimation: () => void;
}

interface GoogleMapsApi {
  importLibrary: (lib: string) => Promise<Record<string, unknown>>;
}

declare global {
  interface Window {
    google?: { maps?: GoogleMapsApi };
    __fqhGmapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let loaderPromise: Promise<GoogleMapsApi> | null = null;
let authFailedError: string | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(msg)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function loadGoogleMaps3D(apiKey: string): Promise<GoogleMapsApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser only"));
  }
  if (authFailedError) {
    return Promise.reject(new Error(authFailedError));
  }
  if (window.google?.maps?.importLibrary) {
    return Promise.resolve(window.google.maps);
  }
  if (loaderPromise) return loaderPromise;

  loaderPromise = withTimeout(
    new Promise<GoogleMapsApi>((resolve, reject) => {
      window.gm_authFailure = () => {
        authFailedError =
          "Google Maps rejected this domain or API key. Please check referrer restrictions or billing in Google Cloud Console.";
        loaderPromise = null;
        reject(new Error(authFailedError));
      };
      window.__fqhGmapsReady = () => {
        if (window.google?.maps?.importLibrary) {
          resolve(window.google.maps);
        } else {
          loaderPromise = null;
          reject(new Error("Google Maps 3D library did not initialize."));
        }
      };

      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        apiKey
      )}&v=beta&libraries=maps3d,elevation&loading=async&callback=__fqhGmapsReady`;
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        loaderPromise = null;
        reject(new Error("Could not load Google Maps 3D script."));
      };
      document.head.appendChild(script);
    }),
    12000,
    "Timed out loading Google Maps 3D API. Check connection or browser WebGL support."
  );

  return loaderPromise;
}

export function RealHouse3DViewer({
  open,
  member,
  allPinnedMembers,
  onSelectMember,
  onClose,
  onRingDoorbell,
  onCustomize,
  isOwnHome,
}: {
  open: boolean;
  member: CircleMember | null;
  allPinnedMembers: CircleMember[];
  onSelectMember: (m: CircleMember) => void;
  onClose: () => void;
  onRingDoorbell: (m: CircleMember) => void;
  onCustomize: () => void;
  isOwnHome: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const map3dRef = useRef<GoogleMap3DInstance | null>(null);
  const markerRef = useRef<HTMLElement | null>(null);
  const elevMetersRef = useRef<number>(0);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orbiting, setOrbiting] = useState(true);
  const [mapMode, setMapMode] = useState<"HYBRID" | "SATELLITE">("HYBRID");

  const startOrbit = useCallback((m: CircleMember, altitude: number) => {
    const map3d = map3dRef.current;
    if (!map3d || m.lat === null || m.lng === null) return;
    try {
      map3d.flyCameraAround({
        camera: {
          center: { lat: m.lat, lng: m.lng, altitude: altitude + 8 },
          range: 135,
          tilt: 64,
          heading: 25,
        },
        durationMillis: 28000,
        repeatCount: 2,
      });
      setOrbiting(true);
    } catch {
      // ignore if user interrupted animation
    }
  }, []);

  const toggleOrbit = () => {
    const map3d = map3dRef.current;
    if (!map3d || !member) return;
    if (orbiting) {
      try {
        map3d.stopCameraAnimation();
      } catch {
        // ignore
      }
      setOrbiting(false);
    } else {
      startOrbit(member, elevMetersRef.current);
    }
  };

  const toggleMode = () => {
    const next = mapMode === "HYBRID" ? "SATELLITE" : "HYBRID";
    setMapMode(next);
    if (map3dRef.current) {
      map3dRef.current.mode = next;
    }
  };

  useEffect(() => {
    if (!open || !member || member.lat === null || member.lng === null) return;

    let cancelled = false;
    const targetLat = member.lat;
    const targetLng = member.lng;
    const targetMember = member;

    async function boot() {
      setStatus("loading");
      setErrorMsg(null);
      try {
        const cfgRes = await fetch("/api/map/3d-config", { cache: "no-store" });
        const cfg = (await cfgRes.json()) as { enabled?: boolean; apiKey?: string | null };
        if (!cfg.enabled || !cfg.apiKey) {
          throw new Error("Google Maps 3D API key is not configured yet.");
        }
        const maps = await loadGoogleMaps3D(cfg.apiKey);
        if (cancelled || !containerRef.current) return;

        const [maps3dLib, elevLib] = await Promise.all([
          withTimeout(
            maps.importLibrary("maps3d"),
            12000,
            "Timed out initializing Google Photorealistic 3D library."
          ),
          withTimeout(maps.importLibrary("elevation"), 3500, "Elevation timeout").catch(
            () => null
          ),
        ]);
        if (cancelled || !containerRef.current) return;

        let groundElev = 0;
        if (elevLib && typeof elevLib.ElevationService === "function") {
          try {
            const ElevationService = elevLib.ElevationService as new () => {
              getElevationForLocations: (req: {
                locations: Array<{ lat: number; lng: number }>;
              }) => Promise<{ results?: Array<{ elevation?: number }> }>;
            };
            const svc = new ElevationService();
            const elevRes = await withTimeout(
              svc.getElevationForLocations({
                locations: [{ lat: targetLat, lng: targetLng }],
              }),
              3000,
              "Elevation request timeout"
            );
            const raw = elevRes.results?.[0]?.elevation;
            if (typeof raw === "number" && Number.isFinite(raw)) {
              groundElev = raw;
            }
          } catch {
            groundElev = 0;
          }
        }
        elevMetersRef.current = groundElev;
        if (cancelled || !containerRef.current) return;

        const Map3DElement = maps3dLib.Map3DElement as new (opts: Record<string, unknown>) => GoogleMap3DInstance;
        const Marker3DElement = maps3dLib.Marker3DElement as new (opts: Record<string, unknown>) => HTMLElement;

        // Reuse existing Map3DElement if already mounted for silky fly-to transitions!
        if (map3dRef.current && containerRef.current.contains(map3dRef.current)) {
          const map3d = map3dRef.current;
          try {
            map3d.stopCameraAnimation();
          } catch {
            // ignore
          }
          if (markerRef.current) {
            markerRef.current.remove();
            markerRef.current = null;
          }
          const marker = new Marker3DElement({
            position: { lat: targetLat, lng: targetLng, altitude: 18 },
            altitudeMode: "RELATIVE_TO_GROUND",
            extruded: true,
            label: targetMember.displayName,
          });
          map3d.append(marker);
          markerRef.current = marker;

          setStatus("ready");
          map3d.flyCameraTo({
            endCamera: {
              center: { lat: targetLat, lng: targetLng, altitude: groundElev + 8 },
              range: 135,
              tilt: 64,
              heading: 25,
            },
            durationMillis: 2600,
          });
          window.setTimeout(() => {
            if (!cancelled) startOrbit(targetMember, groundElev);
          }, 2750);
          return;
        }

        containerRef.current.innerHTML = "";
        const map3d = new Map3DElement({
          mode: mapMode,
          center: { lat: targetLat, lng: targetLng, altitude: groundElev + 8 },
          range: 145,
          tilt: 62,
          heading: 20,
        });
        map3d.style.width = "100%";
        map3d.style.height = "100%";
        map3d.style.display = "block";
        map3d.addEventListener("gmp-error", () => {
          if (!cancelled) {
            setStatus("error");
            setErrorMsg(
              "Google Maps 3D could not render here (check WebGL support or API key restrictions)."
            );
          }
        });

        const marker = new Marker3DElement({
          position: { lat: targetLat, lng: targetLng, altitude: 18 },
          altitudeMode: "RELATIVE_TO_GROUND",
          extruded: true,
          label: targetMember.displayName,
        });
        map3d.append(marker);

        map3d.addEventListener("pointerdown", () => {
          setOrbiting(false);
        });

        containerRef.current.appendChild(map3d);
        map3dRef.current = map3d;
        markerRef.current = marker;
        setStatus("ready");

        window.setTimeout(() => {
          if (!cancelled) startOrbit(targetMember, groundElev);
        }, 650);
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Photorealistic 3D Drone View isn't supported in this browser."
          );
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, member?.userId, member?.lat, member?.lng]);

  // Clean up on close
  useEffect(() => {
    if (!open) {
      if (map3dRef.current) {
        try {
          map3dRef.current.stopCameraAnimation();
        } catch {
          // ignore
        }
        map3dRef.current.remove();
        map3dRef.current = null;
      }
      markerRef.current = null;
    }
  }, [open]);

  if (!open || !member) return null;

  const streetViewUrl =
    member.lat !== null && member.lng !== null
      ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${member.lat},${member.lng}`
      : null;

  return (
    <div
      className="fixed inset-0 z-[180] bg-[#0B1221] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Real 3D Drone View of ${member.displayName}'s home`}
    >
      {/* Fullscreen Google Photorealistic 3D Canvas */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Loading Spinner */}
      {status === "loading" && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0B1221]/80 backdrop-blur-sm pointer-events-none">
          <div className="text-center space-y-2.5 px-6">
            <p className="text-4xl animate-bounce">🚁</p>
            <p className="text-lg font-extrabold text-[#FCD34D]">
              Launching 3D Drone Over {member.displayName}&apos;s House...
            </p>
            <p className="text-xs text-white/75">
              Loading Google Photorealistic 3D neighborhood mesh
            </p>
          </div>
        </div>
      )}

      {/* Friendly Fallback Error */}
      {status === "error" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1A1430]/95 p-6">
          <div className="max-w-sm text-center space-y-4">
            <p className="text-4xl">🗺️</p>
            <h2 className="text-xl font-extrabold text-[#FCD34D]">3D Drone View Unavailable</h2>
            <p className="text-sm text-white/80 leading-relaxed">{errorMsg}</p>
            <div className="flex flex-col gap-2">
              {streetViewUrl && (
                <a
                  href={streetViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tap-target rounded-2xl bg-[#EC4899] text-white font-extrabold py-3 px-4 inline-flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open Google Street View Instead
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="tap-target rounded-2xl bg-white text-[#1A1430] font-extrabold py-3 px-4"
              >
                Back to Vice 3D Map
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Floating Controls */}
      <div className="relative z-30 safe-pt p-3 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col gap-1.5 pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-full bg-[#1A1430]/90 backdrop-blur-md border border-[#FCD34D]/60 text-[#FEF3C7] text-xs font-extrabold flex items-center gap-1.5 shadow-xl self-start hover:bg-[#1A1430]"
          >
            <ArrowLeft className="w-4 h-4 text-[#FCD34D]" />
            Back to Vice Map
          </button>
          <div className="rounded-2xl bg-[#1A1430]/82 backdrop-blur-md border border-white/15 px-3 py-1.5 shadow-lg max-w-[260px]">
            <p className="text-xs font-extrabold text-[#FCD34D] truncate">
              🚁 {member.displayName}&apos;s Real 3D Home
            </p>
            <p className="text-[11px] text-white/80 truncate">
              {member.homeAddress || member.cityLabel || "Drag to spin • Pinch to zoom"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={toggleOrbit}
            title={orbiting ? "Pause 360° drone orbit" : "Resume 360° drone orbit"}
            className="min-h-[38px] px-3 rounded-full bg-[#1A1430]/90 backdrop-blur-md border border-white/25 text-xs font-extrabold flex items-center gap-1 shadow-xl"
          >
            {orbiting ? <Pause className="w-3.5 h-3.5 text-[#FCD34D]" /> : <Play className="w-3.5 h-3.5 text-[#10B981]" />}
            <span className="hidden sm:inline">{orbiting ? "Pause" : "Orbit"}</span>
          </button>
          <button
            type="button"
            onClick={toggleMode}
            title="Toggle street labels on or off"
            className="min-h-[38px] px-3 rounded-full bg-[#1A1430]/90 backdrop-blur-md border border-white/25 text-xs font-extrabold flex items-center gap-1 shadow-xl"
          >
            <Layers className="w-3.5 h-3.5 text-[#F472B6]" />
            <span className="hidden sm:inline">{mapMode === "HYBRID" ? "Labels" : "Clean"}</span>
          </button>
          {streetViewUrl && (
            <a
              href={streetViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open ground-level Google Street View"
              className="min-h-[38px] px-3 rounded-full bg-[#1A1430]/90 backdrop-blur-md border border-white/25 text-xs font-extrabold inline-flex items-center gap-1 shadow-xl"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#67E8F9]" />
              <span className="hidden sm:inline">Street</span>
            </a>
          )}
        </div>
      </div>

      {/* Bottom Floating Family Switcher & Actions */}
      <div className="relative z-30 mt-auto safe-pb p-3 flex flex-col gap-2 pointer-events-none">
        {allPinnedMembers.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pointer-events-auto">
            {allPinnedMembers.map((m) => (
              <button
                key={m.userId}
                type="button"
                onClick={() => onSelectMember(m)}
                className={`min-h-[36px] pl-1 pr-3 rounded-full text-xs font-extrabold flex items-center gap-1.5 shrink-0 border shadow-lg transition ${
                  m.userId === member.userId
                    ? "bg-[#F59E0B] text-[#1A1430] border-white"
                    : "bg-[#1A1430]/88 text-white border-white/25 hover:border-[#FCD34D]"
                }`}
              >
                <UserAvatar
                  displayName={m.displayName}
                  avatarUrl={m.avatarUrl}
                  avatarConfig={m.avatarConfig}
                  size="xs"
                />
                {m.displayName}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => onRingDoorbell(member)}
            className="min-h-[42px] px-4 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl border border-white/30"
          >
            <Bell className="w-4 h-4" />
            Ring Doorbell (+10)
          </button>
          {isOwnHome && (
            <button
              type="button"
              onClick={onCustomize}
              className="min-h-[42px] px-4 rounded-2xl bg-white text-[#1A1430] text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
            >
              <Palette className="w-4 h-4 text-[#C2410C]" />
              Customize
            </button>
          )}
          <span className="ml-auto hidden sm:inline-block rounded-full bg-[#1A1430]/75 px-3 py-1 text-[10px] font-bold text-white/75 border border-white/15">
            Drag to orbit • Pinch to zoom • Two fingers to tilt
          </span>
        </div>
      </div>
    </div>
  );
}
