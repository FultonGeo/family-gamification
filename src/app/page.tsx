"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { MapPin, Star, Plus, X, Volume2, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { ImageUploader } from "@/components/ImageUploader";
import { MAP_THEMES, type MapTheme } from "@/lib/map-styles";
import type { CircleMember, LandmarkPin } from "@/lib/types";

const WorldMapCanvas = dynamic(() => import("@/components/WorldMapCanvas"), { ssr: false });

export default function WorldMapPage() {
  const { activeCircle, showToast, refreshSession } = useApp();
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [landmarks, setLandmarks] = useState<LandmarkPin[]>([]);
  const [litCitiesCount, setLitCitiesCount] = useState(0);
  const [selectedPin, setSelectedPin] = useState<LandmarkPin | null>(null);
  const [selectedMember, setSelectedMember] = useState<CircleMember | null>(null);
  const [mapTheme, setMapTheme] = useState<MapTheme>("arcade");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("fqh_map_theme") as MapTheme | null;
      if (saved === "arcade" || saved === "heirloom" || saved === "night") {
        setMapTheme(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const chooseMapTheme = (t: MapTheme) => {
    setMapTheme(t);
    try {
      window.localStorage.setItem("fqh_map_theme", t);
    } catch {
      // ignore
    }
  };

  // Drop new Gold Star Landmark mode
  const [pickMode, setPickMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [locLabel, setLocLabel] = useState("");
  const [story, setStory] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadMap = useCallback(async () => {
    if (!activeCircle) return;
    try {
      const res = await fetch(`/api/map?circleId=${encodeURIComponent(activeCircle.id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setMembers(data.members || []);
      setLandmarks(data.landmarks || []);
      setLitCitiesCount(Number(data.litCitiesCount || 0));
    } catch {
      // Ignore transient network errors
    }
  }, [activeCircle]);

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  const saveLandmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !pickedCoords || !title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          title: title.trim(),
          landmarkYear: year.trim() || undefined,
          locationLabel: locLabel.trim() || undefined,
          contentText: story.trim() || undefined,
          audioUrl: audioUrl || undefined,
          mediaUrls: photoUrl ? [photoUrl] : [],
          lat: pickedCoords.lat,
          lng: pickedCoords.lng,
          isPinnedLandmark: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not pin landmark");
      showToast(`Gold Star pinned! +${data.xp?.awarded || 80} XP`);
      setPickMode(false);
      setPickedCoords(null);
      setTitle("");
      setYear("");
      setLocLabel("");
      setStory("");
      setAudioUrl(null);
      setPhotoUrl(null);
      await loadMap();
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save landmark");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      fullBleed
      hintText="Tap any glowing Gold Star to read or hear a family memory. Tap 'Pin Landmark' to add your own spot to the map!"
    >
      <div className="relative w-full h-[calc(100dvh-132px)] min-h-[460px] bg-[#060E1F]">
        <WorldMapCanvas
          members={members}
          landmarks={landmarks}
          theme={mapTheme}
          onSelectLandmark={(pin) => {
            setSelectedMember(null);
            setSelectedPin(pin);
          }}
          onSelectMember={(m) => {
            setSelectedPin(null);
            setSelectedMember(m);
          }}
          pickMode={pickMode}
          pickedCoords={pickedCoords}
          onPickCoords={(c) => setPickedCoords(c)}
        />

        {/* Top-left Cooperative Fog-of-War HUD Pill & Map Style Switcher */}
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-2 max-w-[78vw]">
          <div className="flex items-center gap-2 bg-[#0B1221]/90 backdrop-blur-md text-amber-200 border border-amber-400/50 rounded-2xl px-3.5 py-2 shadow-lg">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="text-xs leading-tight">
              <div className="font-extrabold text-amber-300 text-sm">
                {litCitiesCount} Cities Lit Up
              </div>
              <div className="text-slate-300">
                {landmarks.length} Gold Star Landmarks • {members.length} Family Pins
              </div>
            </div>
          </div>

          <div
            role="group"
            aria-label="Map style"
            className="inline-flex self-start items-center gap-1 bg-[#0B1221]/90 backdrop-blur-md border border-amber-400/40 rounded-2xl p-1 shadow-lg"
          >
            {MAP_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => chooseMapTheme(t.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold transition ${
                  mapTheme === t.id
                    ? "bg-amber-500 text-[#0B1221]"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {pickMode && (
            <div className="bg-amber-500 text-[#0B1221] font-extrabold text-sm px-3.5 py-2 rounded-2xl shadow-lg">
              {pickedCoords
                ? `Pinned (${pickedCoords.lat}, ${pickedCoords.lng}) — add your story below!`
                : "Tap anywhere on the map to drop your Gold Star"}
            </div>
          )}
        </div>

        {/* Floating Pin a Landmark Button */}
        {!pickMode && !selectedPin && !selectedMember && (
          <button
            type="button"
            onClick={() => {
              setSelectedPin(null);
              setSelectedMember(null);
              setPickMode(true);
            }}
            className="tap-target fixed bottom-[calc(env(safe-area-inset-bottom,0px)+106px)] right-4 z-30 rounded-full bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-extrabold px-5 py-3.5 shadow-2xl flex items-center gap-2 border-2 border-[#FEF3C7]"
          >
            <Plus className="w-5 h-5" />
            Pin Landmark
          </button>
        )}

        {/* Quick Privacy Caption */}
        {!pickMode && !selectedPin && !selectedMember && (
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+114px)] left-3 z-20 bg-[#0B1221]/85 text-slate-200 text-xs px-3 py-1.5 rounded-xl border border-slate-600/60 max-w-[52vw]">
            <MapPin className="inline w-3.5 h-3.5 text-sky-400 mr-1" />
            City-level privacy pins
          </div>
        )}

        {/* Gold Star Landmark Memory Drawer */}
        {selectedPin && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <div className="max-w-lg mx-auto bg-[#FDFBF7] text-[#1C1917] rounded-3xl border-2 border-amber-400 shadow-2xl p-5 space-y-3 max-h-[60dvh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full mb-1">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                    Gold Star Landmark {selectedPin.landmarkYear ? `• ${selectedPin.landmarkYear}` : ""}
                  </span>
                  <h2 className="text-xl font-extrabold">{selectedPin.title}</h2>
                  <p className="text-xs font-semibold text-[#57534E]">
                    {selectedPin.locationLabel || "Saved Spot"} • By {selectedPin.authorName} (
                    {selectedPin.authorRelationship})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedPin(null)}
                  aria-label="Close landmark"
                  className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {selectedPin.contentText && (
                <p className="text-base leading-relaxed">{selectedPin.contentText}</p>
              )}
              {selectedPin.mediaUrls.length > 0 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedPin.mediaUrls[0]}
                  alt={selectedPin.title}
                  className="w-full rounded-2xl object-cover max-h-52"
                />
              )}
              {selectedPin.audioUrl && (
                <div className="flex items-center gap-2 bg-[#F5EFE6] p-2.5 rounded-2xl">
                  <Volume2 className="w-5 h-5 text-amber-700 shrink-0" />
                  <audio controls src={selectedPin.audioUrl} className="w-full" />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Member Pin Drawer */}
        {selectedMember && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <div className="max-w-md mx-auto bg-[#FDFBF7] text-[#1C1917] rounded-3xl border-2 border-sky-400 shadow-2xl p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase text-sky-800">
                  {selectedMember.isSeniorVip ? "★ VIP Family Patriarch / Elder" : "Circle Member"}
                  {selectedMember.isRecentlyActive ? " • Active recently" : ""}
                </p>
                <h2 className="text-xl font-extrabold">{selectedMember.displayName}</h2>
                <p className="text-sm text-[#57534E]">
                  {selectedMember.relationshipLabel} • {selectedMember.cityLabel || "Location hidden"}
                </p>
                <p className="text-xs font-bold text-amber-800 mt-1">{selectedMember.activeTitle}</p>
              </div>
              <button
                onClick={() => setSelectedMember(null)}
                aria-label="Close member card"
                className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* New Landmark Sheet */}
        {pickMode && activeCircle && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-40 px-3">
            <form
              onSubmit={saveLandmark}
              className="max-w-lg mx-auto bg-[#FDFBF7] text-[#1C1917] rounded-3xl border-2 border-amber-500 shadow-2xl p-5 space-y-3 max-h-[60dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Star className="w-5 h-5 fill-amber-500 text-amber-600" />
                  New Gold Star Landmark
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setPickMode(false);
                    setPickedCoords(null);
                  }}
                  className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Landmark Title (e.g., Grandpa's First Shop)"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={locLabel}
                  onChange={(e) => setLocLabel(e.target.value)}
                  placeholder="City, State"
                  className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                />
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="Year (e.g., 1974)"
                  className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                />
              </div>
              <textarea
                rows={2}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder="Share a quick memory from this spot..."
                className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
              />
              <VoiceRecorder
                circleId={activeCircle.id}
                onUploaded={setAudioUrl}
                label="Add Voice Memory"
              />
              <ImageUploader circleId={activeCircle.id} onUploaded={setPhotoUrl} />
              <button
                type="submit"
                disabled={saving || !pickedCoords || !title.trim()}
                className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold text-lg py-3 disabled:opacity-50"
              >
                {saving
                  ? "Pinning..."
                  : pickedCoords
                  ? "Drop Permanent Gold Star"
                  : "Tap the map above first!"}
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
