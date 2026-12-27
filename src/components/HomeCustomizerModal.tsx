"use client";

import React, { useEffect, useRef, useState } from "react";
import { X, Check, MapPin, Lock, Sparkles, Home, Camera, ExternalLink, Music, Play, Square, Search } from "lucide-react";
import { useApp } from "./AppContext";
import { House3DScene } from "./House3DScene";
import { ImageUploader } from "./ImageUploader";
import {
  CARD_THEMES,
  DOOR_COLORS,
  HOUSE_STYLES,
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
  ROOF_COLORS,
  ROOF_STYLES,
  SKY_MOODS,
  VEHICLES,
  WALL_COLORS,
  WALL_MATERIALS,
  YARD_ITEMS,
  type AnthemTrack,
  type DoorPosition,
  type GarageSide,
  type HomeCustomization,
  type HouseBlueprint,
} from "@/lib/home-customizer";
import type { CircleMember } from "@/lib/types";

async function resizeImageToDataUrl(file: File, maxDim = 1024): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        resolve({ base64: dataUrl, mimeType: "image/jpeg" });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function HomeCustomizerModal({
  open,
  onClose,
  onSaved,
  onStartMapPlacement,
  circleMembers = [],
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: (coords?: { lat: number; lng: number } | null) => void;
  onStartMapPlacement?: () => void;
  circleMembers?: CircleMember[];
}) {
  const { user, activeCircle, refreshSession, showToast } = useApp();
  const [tab, setTab] = useState<"address" | "design" | "myspace">("design");
  const [homeAddress, setHomeAddress] = useState("");
  const [cityLabel, setCityLabel] = useState("");
  const [useExactPin, setUseExactPin] = useState(true);
  const [sharedHostId, setSharedHostId] = useState<string>("");
  const [custom, setCustom] = useState<HomeCustomization>(() =>
    normalizeHomeCustomization(null)
  );
  const [saving, setSaving] = useState(false);

  // AI Photo / Street View Builder State
  const [scanning, setScanning] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [streetViewLink, setStreetViewLink] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // iTunes House Theme Song Search State
  const [songQuery, setSongQuery] = useState("");
  const [songResults, setSongResults] = useState<AnthemTrack[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [songError, setSongError] = useState<string | null>(null);
  const [previewingUrl, setPreviewingUrl] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Consent-based Share House Invite State
  const [inviteTargetId, setInviteTargetId] = useState("");
  const [inviteSending, setInviteSending] = useState(false);
  const [outgoingInvites, setOutgoingInvites] = useState<
    Array<{ id: string; toUserId: string; toName: string }>
  >([]);

  const loadOutgoingInvites = async () => {
    try {
      const res = await fetch("/api/homes/share-invite", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setOutgoingInvites(Array.isArray(data.outgoing) ? data.outgoing : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (open && user) loadOutgoingInvites();
  }, [open, user]);

  const sendShareInvite = async () => {
    if (!activeCircle || !inviteTargetId) return;
    setInviteSending(true);
    try {
      const res = await fetch("/api/homes/share-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          targetUserId: inviteTargetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send invite.");
      showToast(
        data.alreadyPending
          ? "Invite is already pending their approval."
          : "Sent house-share invite! Once they accept, you'll share one 3D house."
      );
      setInviteTargetId("");
      await loadOutgoingInvites();
      window.dispatchEvent(new Event("fqh:house-invites-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send invite.");
    } finally {
      setInviteSending(false);
    }
  };

  const cancelShareInvite = async (inviteId: string) => {
    try {
      const res = await fetch("/api/homes/share-invite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId, action: "cancel" }),
      });
      if (!res.ok) throw new Error("Could not cancel invite.");
      showToast("Cancelled house-share invite.");
      await loadOutgoingInvites();
      window.dispatchEvent(new Event("fqh:house-invites-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel invite.");
    }
  };

  const stopSongPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewingUrl(null);
  };

  useEffect(() => {
    if (!open) stopSongPreview();
    return () => stopSongPreview();
  }, [open]);

  const searchSongs = async () => {
    const q = songQuery.trim();
    if (!q) return;
    setSearchingSongs(true);
    setSongError(null);
    stopSongPreview();
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      setSongResults(Array.isArray(data.tracks) ? data.tracks : []);
      if (data.error) setSongError(String(data.error));
      else if (!data.tracks || data.tracks.length === 0) {
        setSongError("No songs found — try another title or artist.");
      }
    } catch {
      setSongError("Could not reach music search right now.");
    } finally {
      setSearchingSongs(false);
    }
  };

  const toggleSongPreview = (url: string) => {
    if (previewingUrl === url) {
      stopSongPreview();
      return;
    }
    stopSongPreview();
    const audio = new Audio(url);
    audio.volume = 0.65;
    audio.onended = () => setPreviewingUrl(null);
    audio.play().catch(() => setPreviewingUrl(null));
    previewAudioRef.current = audio;
    setPreviewingUrl(url);
  };

  const selectAnthemTrack = (track: AnthemTrack) => {
    stopSongPreview();
    setCustom((c) => ({
      ...c,
      anthemTrack: track,
      anthem: `${track.title}${track.artist ? ` — ${track.artist}` : ""}`.slice(0, 90),
    }));
    setSongResults([]);
    setSongQuery("");
    setSongError(null);
  };

  const clearAnthemTrack = () => {
    stopSongPreview();
    setCustom((c) => ({ ...c, anthemTrack: null, anthem: "" }));
  };

  useEffect(() => {
    if (open && user) {
      setHomeAddress(user.homeAddress || "");
      setCityLabel(user.cityLabel || "");
      setUseExactPin(user.useExactPin !== false);
      setSharedHostId(user.sharedHomeHostId || "");
      const norm = normalizeHomeCustomization(user.homeCustomization);
      setCustom(norm);
      setAiStatusMsg(norm.blueprint?.aiSummary || null);
      setStreetViewLink(
        user.lat !== null && user.lng !== null
          ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${user.lat},${user.lng}`
          : null
      );
      if (!user.homeAddress && !user.sharedHomeHostId) setTab("address");
      else setTab("design");
    }
  }, [open, user]);

  if (!open || !user) return null;

  const bp = normalizeHouseBlueprint(custom.blueprint, custom.houseStyle);

  const updateBp = (patch: Partial<HouseBlueprint>) => {
    setCustom((prev) => ({
      ...prev,
      blueprint: {
        ...normalizeHouseBlueprint(prev.blueprint, prev.houseStyle),
        ...patch,
      },
    }));
  };

  const toggleYardItem = (id: string) => {
    setCustom((prev) => {
      if (prev.yardItems.includes(id)) {
        return { ...prev, yardItems: prev.yardItems.filter((x) => x !== id) };
      }
      if (prev.yardItems.length >= 4) {
        return { ...prev, yardItems: [...prev.yardItems.slice(1), id] };
      }
      return { ...prev, yardItems: [...prev.yardItems, id] };
    });
  };

  const applyAiResult = (data: {
    customization?: Partial<HomeCustomization>;
    summary?: string;
  }) => {
    if (data.customization) {
      setCustom((prev) =>
        normalizeHomeCustomization({
          ...prev,
          ...data.customization,
          blueprint: {
            ...normalizeHouseBlueprint(prev.blueprint, prev.houseStyle),
            ...(data.customization?.blueprint || {}),
          },
        })
      );
    }
    const msg = data.summary || data.customization?.blueprint?.aiSummary || "Matched your house!";
    setAiStatusMsg(msg);
    showToast("✨ 3D House matched from your photo! Tap Save below.");
  };

  const handleScanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true);
    setAiStatusMsg("Scanning house exterior with AI...");
    try {
      const { base64, mimeType } = await resizeImageToDataUrl(file, 1024);
      const res = await fetch("/api/homes/analyze-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle?.id,
          imageBase64: base64,
          mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.message || "Could not analyze photo");
      }
      applyAiResult(data);
    } catch (err) {
      setAiStatusMsg(err instanceof Error ? err.message : "Could not scan photo.");
      showToast(err instanceof Error ? err.message : "Could not scan photo.");
    } finally {
      setScanning(false);
    }
  };

  const handleScanExistingPhoto = async () => {
    if (!custom.housePhotoUrl) return;
    setScanning(true);
    setAiStatusMsg("Scanning your saved house photo...");
    try {
      const res = await fetch("/api/homes/analyze-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle?.id,
          photoUrl: custom.housePhotoUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.message || "Could not analyze photo");
      }
      applyAiResult(data);
    } catch (err) {
      setAiStatusMsg(err instanceof Error ? err.message : "Could not scan photo.");
      showToast(err instanceof Error ? err.message : "Could not scan photo.");
    } finally {
      setScanning(false);
    }
  };

  const handleTryStreetView = async () => {
    setScanning(true);
    setAiStatusMsg("Checking Google Street View...");
    try {
      const res = await fetch("/api/homes/analyze-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle?.id,
          useStreetView: true,
          lat: user.lat ?? undefined,
          lng: user.lng ?? undefined,
        }),
      });
      const data = await res.json();
      if (data.streetViewUrl) setStreetViewLink(data.streetViewUrl);
      if (data.needsPhotoUpload) {
        setAiStatusMsg(data.message);
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Street View scan failed");
      }
      applyAiResult(data);
    } catch (err) {
      setAiStatusMsg(err instanceof Error ? err.message : "Could not fetch Street View.");
    } finally {
      setScanning(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sharedHomeHostId: sharedHostId || null,
          ...(sharedHostId
            ? {}
            : {
                homeAddress: homeAddress.trim() || null,
                cityLabel: cityLabel.trim() || undefined,
                useExactPin,
              }),
          homeCustomization: {
            ...custom,
            blueprint: bp,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save home");
      await refreshSession();
      showToast(
        data.addressMatchType === "exact"
          ? "🏠 Personal 3D house locked right on your lot!"
          : "🏠 Personal 3D house saved!"
      );
      onSaved?.(
        data.user?.lat && data.user?.lng
          ? { lat: data.user.lat, lng: data.user.lng }
          : null
      );
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save home");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] bg-[#231F1D]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSave}
        className="bg-white text-[#231F1D] w-full max-w-lg max-h-[93dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border-2 border-[#E6DDD0] shadow-2xl"
      >
        {/* Pinned Top Header + Live 3D House Preview + Sub-Tabs */}
        <div className="shrink-0 p-4 pb-2.5 space-y-2.5 border-b border-[#E6DDD0] bg-white">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-1.5 leading-tight">
                <Home className="w-5 h-5 text-[#C2410C]" />
                Customize My 3D Home
              </h2>
              <p className="text-[11px] text-[#5C5550]">
                Your house stays pinned in view while you scroll below!
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close home customizer"
              className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Live 3D Isometric House Preview (stays visible while scrolling!) */}
          <House3DScene customization={custom} displayName={user.displayName} compact />

          {/* Sub-Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-[#F3EDE2] p-1 rounded-2xl border border-[#E6DDD0]">
            {(
              [
                ["address", "📍 Address"],
                ["design", "🎨 Build 3D"],
                ["myspace", "✨ Porch"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition ${
                  tab === id ? "bg-[#231F1D] text-white" : "text-[#5C5550]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Controls Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">

        {/* TAB 1: REAL ADDRESS & SHARED HOUSEHOLD */}
        {tab === "address" && (() => {
          const shareCandidates = circleMembers.filter(
            (m) => m.userId !== user.id && !m.sharedHomeHostId && (m.lat !== null || m.homeAddress)
          );
          const residentsSharingMine = circleMembers.filter(
            (m) => m.sharedHomeHostId === user.id
          );
          const inviteCandidates = circleMembers.filter(
            (m) =>
              m.userId !== user.id &&
              m.sharedHomeHostId !== user.id &&
              !outgoingInvites.some((i) => i.toUserId === m.userId)
          );
          return (
            <div className="space-y-3">
              {(shareCandidates.length > 0 || residentsSharingMine.length > 0 || sharedHostId) && (
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#F59E0B]/60 p-3.5 space-y-2">
                  <label className="block text-xs font-extrabold text-[#78350F]">
                    👨‍👩‍👧 Live in the Same House as Someone Else?
                  </label>
                  <select
                    value={sharedHostId}
                    onChange={(e) => setSharedHostId(e.target.value)}
                    className="w-full rounded-xl border border-[#FCD34D] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="">🏠 My Own Separate House</option>
                    {shareCandidates.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        Share house with {m.displayName}
                        {m.cityLabel ? ` (${m.cityLabel})` : ""}
                      </option>
                    ))}
                  </select>
                  {sharedHostId ? (
                    <p className="text-[11px] font-semibold text-[#92400E]">
                      You&apos;ll share ONE 3D house on the map! Anyone living here can customize, move, or rotate it for everyone.
                    </p>
                  ) : residentsSharingMine.length > 0 ? (
                    <p className="text-[11px] font-semibold text-[#14532D]">
                      Sharing this house: {residentsSharingMine.map((r) => r.displayName).join(", ")}
                    </p>
                  ) : null}
                </div>
              )}

              {!sharedHostId && (inviteCandidates.length > 0 || outgoingInvites.length > 0) && (
                <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-2">
                  <p className="text-xs font-extrabold text-[#065F46]">
                    🏠 Invite Someone to Share Your House (With Their Permission)
                  </p>
                  {inviteCandidates.length > 0 && (
                    <div className="flex gap-1.5">
                      <select
                        value={inviteTargetId}
                        onChange={(e) => setInviteTargetId(e.target.value)}
                        className="flex-1 min-w-0 rounded-xl border border-[#6EE7B7] bg-white px-3 py-2 text-xs min-h-[40px]"
                      >
                        <option value="">Select family member...</option>
                        {inviteCandidates.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!inviteTargetId || inviteSending}
                        onClick={sendShareInvite}
                        className="min-h-[40px] px-3 rounded-xl bg-[#1E6B52] text-white text-xs font-extrabold shrink-0 disabled:opacity-50"
                      >
                        {inviteSending ? "Sending..." : "Send Invite"}
                      </button>
                    </div>
                  )}
                  {outgoingInvites.length > 0 && (
                    <div className="space-y-1">
                      {outgoingInvites.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between text-[11px] font-bold text-[#065F46] bg-white/70 rounded-xl px-2.5 py-1.5 border border-[#A7F3D0]"
                        >
                          <span>⏳ Waiting for {inv.toName} to accept</span>
                          <button
                            type="button"
                            onClick={() => cancelShareInvite(inv.id)}
                            className="text-[#9A3412] underline font-extrabold"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!sharedHostId && (
                <>
                  <div>
                    <label className="block text-xs font-extrabold uppercase text-[#5C5550] mb-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#C2410C]" />
                      Real Street Address
                    </label>
                    <input
                      type="text"
                      value={homeAddress}
                      onChange={(e) => setHomeAddress(e.target.value)}
                      placeholder="e.g., 123 Main St, Columbus, OH 43215"
                      className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold uppercase text-[#5C5550] mb-1">
                      City Label (Optional)
                    </label>
                    <input
                      type="text"
                      value={cityLabel}
                      onChange={(e) => setCityLabel(e.target.value)}
                      placeholder="e.g., Columbus, OH"
                      className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                    />
                  </div>
                  <label className="flex items-start justify-between gap-3 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-[#14532D] flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5 text-[#1E6B52]" />
                        Pin Right On My Real House
                      </p>
                      <p className="text-[11px] text-[#166534]">
                        Visible ONLY inside your private, invite-only family Circle. Turn off anytime for approximate city-level pinning.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={useExactPin}
                      onChange={(e) => setUseExactPin(e.target.checked)}
                      className="w-5 h-5 accent-[#1E6B52] shrink-0 mt-1"
                    />
                  </label>
                </>
              )}
              {onStartMapPlacement && (user.lat !== null || sharedHostId) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartMapPlacement();
                  }}
                  className="tap-target w-full rounded-2xl bg-[#231F1D] hover:bg-[#322C29] text-[#FCD34D] text-xs font-extrabold py-3 px-4 flex items-center justify-center gap-1.5"
                >
                  🧭 Move &amp; Rotate My 3D House on the Map
                </button>
              )}
            </div>
          );
        })()}

        {/* TAB 2: AI PHOTO SCAN + FULL 3D ARCHITECTURAL BUILDER */}
        {tab === "design" && (
          <div className="space-y-4">
            {/* ✨ AI Photo / Street View Auto-Builder */}
            <div className="rounded-2xl bg-gradient-to-br from-[#2B1055] to-[#4C1D5F] text-white border-2 border-[#F472B6]/60 p-3.5 space-y-2.5 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold flex items-center gap-1.5 text-[#FCD34D]">
                    <Sparkles className="w-4 h-4" />
                    Auto-Build 3D House from Photo or Street View
                  </p>
                  <p className="text-[11px] text-white/80 mt-0.5">
                    Matches your stories, brick/siding, roof shape, exact colors, garage &amp; yard automatically!
                  </p>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleScanFile}
                className="hidden"
              />

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1A1430] text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" />
                  {scanning ? "Scanning..." : "Upload Photo / Screenshot"}
                </button>
                {custom.housePhotoUrl && (
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleScanExistingPhoto}
                    className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 disabled:opacity-60"
                  >
                    Scan Saved Photo
                  </button>
                )}
                <button
                  type="button"
                  disabled={scanning}
                  onClick={handleTryStreetView}
                  className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 disabled:opacity-60"
                >
                  Auto Street View
                </button>
                {streetViewLink && (
                  <a
                    href={streetViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl bg-[#EC4899]/80 hover:bg-[#EC4899] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Street View
                  </a>
                )}
              </div>

              {aiStatusMsg && (
                <p className="text-[11px] font-semibold bg-black/25 border border-white/15 rounded-xl px-2.5 py-2 text-[#FEF3C7]">
                  {aiStatusMsg}
                </p>
              )}
              <p className="text-[10px] text-white/60">
                Opt-in for exterior house photos only. Your private Vault &amp; family photos are never sent to AI.
              </p>
            </div>

            {/* Architecture Blueprint Controls */}
            <div className="space-y-2.5 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
              <p className="text-[11px] font-extrabold uppercase text-[#5C5550]">
                Architecture Details
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updateBp({ stories: n })}
                    className={`min-h-[34px] rounded-xl text-xs font-extrabold border ${
                      bp.stories === n
                        ? "bg-[#231F1D] text-white border-[#231F1D]"
                        : "bg-white border-[#E6DDD0]"
                    }`}
                  >
                    {n}-Story
                  </button>
                ))}
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase text-[#5C5550] mb-1">Roof Shape</p>
                <div className="grid grid-cols-5 gap-1">
                  {ROOF_STYLES.map((rs) => (
                    <button
                      key={rs.id}
                      type="button"
                      onClick={() => updateBp({ roofStyle: rs.id })}
                      className={`min-h-[32px] rounded-lg text-[10px] font-extrabold border ${
                        bp.roofStyle === rs.id
                          ? "bg-[#C2410C] text-white border-[#C2410C]"
                          : "bg-white border-[#E6DDD0]"
                      }`}
                    >
                      {rs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase text-[#5C5550] mb-1">Wall Material</p>
                <div className="grid grid-cols-5 gap-1">
                  {WALL_MATERIALS.map((wm) => (
                    <button
                      key={wm.id}
                      type="button"
                      onClick={() => updateBp({ wallMaterial: wm.id })}
                      className={`min-h-[32px] rounded-lg text-[10px] font-extrabold border ${
                        bp.wallMaterial === wm.id
                          ? "bg-[#1E6B52] text-white border-[#1E6B52]"
                          : "bg-white border-[#E6DDD0]"
                      }`}
                    >
                      {wm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase text-[#5C5550] mb-1">Garage</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(["none", "left", "right"] as GarageSide[]).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() =>
                          updateBp({ hasGarage: side !== "none", garageSide: side })
                        }
                        className={`min-h-[32px] rounded-lg text-[10px] font-extrabold border capitalize ${
                          (bp.hasGarage ? bp.garageSide : "none") === side
                            ? "bg-[#231F1D] text-white border-[#231F1D]"
                            : "bg-white border-[#E6DDD0]"
                        }`}
                      >
                        {side}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-[#5C5550] mb-1">Front Door</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(["left", "center", "right"] as DoorPosition[]).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => updateBp({ doorPosition: pos })}
                        className={`min-h-[32px] rounded-lg text-[10px] font-extrabold border capitalize ${
                          bp.doorPosition === pos
                            ? "bg-[#231F1D] text-white border-[#231F1D]"
                            : "bg-white border-[#E6DDD0]"
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {bp.hasGarage && (
                <div className="flex gap-1.5">
                  {([1, 2] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => updateBp({ garageDoors: cnt })}
                      className={`flex-1 min-h-[30px] rounded-lg text-[11px] font-extrabold border ${
                        bp.garageDoors === cnt
                          ? "bg-[#C2410C] text-white border-[#C2410C]"
                          : "bg-white border-[#E6DDD0]"
                      }`}
                    >
                      {cnt}-Car Garage
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[
                  { key: "hasPorch" as const, label: "Front Porch" },
                  { key: "hasShutters" as const, label: "Shutters" },
                  { key: "hasChimney" as const, label: "Chimney" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateBp({ [key]: !bp[key] })}
                    className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold border ${
                      bp[key]
                        ? "bg-[#1E6B52] text-white border-[#1E6B52]"
                        : "bg-white border-[#E6DDD0] text-[#5C5550]"
                    }`}
                  >
                    {bp[key] ? "✓ " : ""}
                    {label}
                  </button>
                ))}
              </div>

              <div className="pt-1 border-t border-[#E6DDD0] space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-[#5C5550]">
                  <span>Front Door Facing</span>
                  <span className="text-[#C2410C]">{bp.rotationDeg}°</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {([
                    ["N", 0],
                    ["E", 90],
                    ["S", 180],
                    ["W", 270],
                  ] as const).map(([lbl, deg]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => updateBp({ rotationDeg: deg })}
                      className={`min-h-[30px] rounded-lg text-[10px] font-extrabold border ${
                        bp.rotationDeg === deg
                          ? "bg-[#231F1D] text-[#FCD34D] border-[#231F1D]"
                          : "bg-white border-[#E6DDD0]"
                      }`}
                    >
                      {lbl} ({deg}°)
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={bp.rotationDeg}
                  onChange={(e) => updateBp({ rotationDeg: Number(e.target.value) })}
                  className="w-full accent-[#C2410C]"
                />
                {onStartMapPlacement && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartMapPlacement();
                    }}
                    className="w-full min-h-[34px] rounded-xl bg-[#231F1D] text-[#FCD34D] text-[11px] font-extrabold"
                  >
                    🧭 Fine-Tune Position &amp; Angle on Map →
                  </button>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1.5">House Style</p>
              <div className="grid grid-cols-4 gap-1.5">
                {HOUSE_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setCustom((c) => ({ ...c, houseStyle: st.id }))}
                    className={`rounded-xl border-2 p-2 text-center text-[11px] font-bold transition ${
                      custom.houseStyle === st.id
                        ? "border-[#C2410C] bg-[#FFF7ED] text-[#9A3412]"
                        : "border-[#E6DDD0] bg-white"
                    }`}
                  >
                    <span className="text-lg block">{st.emoji}</span>
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase text-[#5C5550] mb-1">Walls</p>
                <div className="flex flex-wrap gap-1.5">
                  {!WALL_COLORS.some((x) => x.hex.toLowerCase() === custom.wallColor.toLowerCase()) && (
                    <span
                      title={`Matched color ${custom.wallColor}`}
                      className="w-7 h-7 rounded-full border-2 border-[#231F1D] scale-110"
                      style={{ backgroundColor: custom.wallColor }}
                    />
                  )}
                  {WALL_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setCustom((c) => ({ ...c, wallColor: col.hex }))}
                      title={col.label}
                      className={`w-7 h-7 rounded-full border-2 ${
                        custom.wallColor.toLowerCase() === col.hex.toLowerCase()
                          ? "border-[#231F1D] scale-110"
                          : "border-white shadow"
                      }`}
                      style={{ backgroundColor: col.hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-[#5C5550] mb-1">Roof</p>
                <div className="flex flex-wrap gap-1.5">
                  {!ROOF_COLORS.some((x) => x.hex.toLowerCase() === custom.roofColor.toLowerCase()) && (
                    <span
                      title={`Matched color ${custom.roofColor}`}
                      className="w-7 h-7 rounded-full border-2 border-[#231F1D] scale-110"
                      style={{ backgroundColor: custom.roofColor }}
                    />
                  )}
                  {ROOF_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setCustom((c) => ({ ...c, roofColor: col.hex }))}
                      title={col.label}
                      className={`w-7 h-7 rounded-full border-2 ${
                        custom.roofColor.toLowerCase() === col.hex.toLowerCase()
                          ? "border-[#231F1D] scale-110"
                          : "border-white shadow"
                      }`}
                      style={{ backgroundColor: col.hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-[#5C5550] mb-1">Door</p>
                <div className="flex flex-wrap gap-1.5">
                  {!DOOR_COLORS.some((x) => x.hex.toLowerCase() === custom.doorColor.toLowerCase()) && (
                    <span
                      title={`Matched color ${custom.doorColor}`}
                      className="w-7 h-7 rounded-full border-2 border-[#231F1D] scale-110"
                      style={{ backgroundColor: custom.doorColor }}
                    />
                  )}
                  {DOOR_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setCustom((c) => ({ ...c, doorColor: col.hex }))}
                      title={col.label}
                      className={`w-7 h-7 rounded-full border-2 ${
                        custom.doorColor.toLowerCase() === col.hex.toLowerCase()
                          ? "border-[#231F1D] scale-110"
                          : "border-white shadow"
                      }`}
                      style={{ backgroundColor: col.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1.5">Sky Vibe</p>
              <div className="grid grid-cols-4 gap-1.5">
                {SKY_MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCustom((c) => ({ ...c, skyMood: m.id }))}
                    className={`rounded-xl border-2 p-2 text-[11px] font-bold ${
                      custom.skyMood === m.id
                        ? "border-[#C2410C] bg-[#FFF7ED]"
                        : "border-[#E6DDD0] bg-white"
                    }`}
                  >
                    <span className="text-base block">{m.emoji}</span>
                    {m.label.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1.5">Driveway Vehicle</p>
              <div className="grid grid-cols-3 gap-1.5">
                {VEHICLES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setCustom((c) => ({ ...c, vehicle: v.id }))}
                    className={`rounded-xl border-2 px-2 py-2 text-xs font-bold flex items-center justify-center gap-1 ${
                      custom.vehicle === v.id
                        ? "border-[#C2410C] bg-[#FFF7ED]"
                        : "border-[#E6DDD0] bg-white"
                    }`}
                  >
                    <span>{v.emoji}</span>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1.5">
                Yard Flair (pick up to 4)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {YARD_ITEMS.map((y) => {
                  const active = custom.yardItems.includes(y.id);
                  return (
                    <button
                      key={y.id}
                      type="button"
                      onClick={() => toggleYardItem(y.id)}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-bold border transition ${
                        active
                          ? "bg-[#231F1D] text-white border-[#231F1D]"
                          : "bg-white border-[#E6DDD0] text-[#231F1D]"
                      }`}
                    >
                      {y.emoji} {y.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PORCH & MYSPACE FLAIR */}
        {tab === "myspace" && (
          <div className="space-y-3">
            <input
              type="text"
              value={custom.nickname}
              onChange={(e) => setCustom((c) => ({ ...c, nickname: e.target.value }))}
              placeholder="House Nickname (e.g., The Fulton HQ)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <input
              type="text"
              value={custom.statusBanner}
              onChange={(e) => setCustom((c) => ({ ...c, statusBanner: e.target.value }))}
              placeholder="Porch Status Banner (e.g., Come grab coffee!)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase text-[#5C5550] flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#C2410C]" />
                  House Theme Song (30s preview plays when family visits!)
                </p>
              </div>

              {custom.anthemTrack ? (
                <div className="flex items-center gap-2.5 rounded-xl bg-white border border-[#E6DDD0] p-2">
                  {custom.anthemTrack.artworkUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={custom.anthemTrack.artworkUrl}
                      alt={custom.anthemTrack.title}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-[#FEF3C7] flex items-center justify-center shrink-0">
                      🎵
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#231F1D] truncate">
                      {custom.anthemTrack.title}
                    </p>
                    <p className="text-[11px] text-[#5C5550] truncate">
                      {custom.anthemTrack.artist}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSongPreview(custom.anthemTrack!.previewUrl)}
                    aria-label={previewingUrl === custom.anthemTrack.previewUrl ? "Stop preview" : "Preview song"}
                    className="w-9 h-9 rounded-full bg-[#1E6B52] text-white flex items-center justify-center shrink-0"
                  >
                    {previewingUrl === custom.anthemTrack.previewUrl ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={clearAnthemTrack}
                    aria-label="Remove theme song"
                    className="w-9 h-9 rounded-full bg-[#F5EFE6] text-[#9A3412] flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : custom.anthem ? (
                <p className="text-[11px] text-[#5C5550]">
                  Current text anthem: <strong>{custom.anthem}</strong> — search below to attach real playable audio!
                </p>
              ) : null}

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      searchSongs();
                    }
                  }}
                  placeholder="Search any song or artist (e.g., Mr. Brightside)..."
                  className="flex-1 min-w-0 rounded-xl border border-[#E6DDD0] bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={searchingSongs || !songQuery.trim()}
                  onClick={searchSongs}
                  className="min-h-[40px] px-3 rounded-xl bg-[#231F1D] text-white text-xs font-extrabold flex items-center gap-1 shrink-0 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  {searchingSongs ? "..." : "Search"}
                </button>
              </div>

              {songError && (
                <p className="text-[11px] font-semibold text-[#9A3412]">{songError}</p>
              )}

              {songResults.length > 0 && (
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                  {songResults.slice(0, 6).map((t, idx) => (
                    <div
                      key={t.trackId || `${t.title}-${idx}`}
                      className="flex items-center gap-2 rounded-xl bg-white border border-[#E6DDD0] p-2"
                    >
                      {t.artworkUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={t.artworkUrl}
                          alt={t.title}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#FEF3C7] flex items-center justify-center shrink-0">
                          🎵
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#231F1D] truncate">{t.title}</p>
                        <p className="text-[10px] text-[#5C5550] truncate">{t.artist}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSongPreview(t.previewUrl)}
                        aria-label={previewingUrl === t.previewUrl ? "Stop preview" : "Preview song"}
                        className="w-8 h-8 rounded-full bg-[#F5EFE6] text-[#231F1D] flex items-center justify-center shrink-0"
                      >
                        {previewingUrl === t.previewUrl ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3 ml-0.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => selectAnthemTrack(t)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#1E6B52] text-white text-[11px] font-extrabold shrink-0"
                      >
                        Pick
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <textarea
              rows={2}
              value={custom.bio}
              onChange={(e) => setCustom((c) => ({ ...c, bio: e.target.value }))}
              placeholder="Welcome note on your front porch..."
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <div>
              <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1.5 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
                Home Card Theme
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CARD_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCustom((c) => ({ ...c, cardTheme: t.id }))}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-extrabold border-2 ${
                      custom.cardTheme === t.id
                        ? "bg-[#C2410C] text-white border-[#C2410C]"
                        : "bg-white border-[#E6DDD0] text-[#231F1D]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            {activeCircle && (
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase text-[#5C5550]">
                  Optional Real House Photo (Private &amp; View-Only)
                </p>
                <ImageUploader
                  circleId={activeCircle.id}
                  urls={custom.housePhotoUrl ? [custom.housePhotoUrl] : []}
                  onChangeUrls={(urls) =>
                    setCustom((c) => ({ ...c, housePhotoUrl: urls[0] || null }))
                  }
                  label="Upload Photo of Your Real House"
                />
              </div>
            )}
          </div>
        )}

        </div>

        {/* Pinned Bottom Save Bar */}
        <div className="shrink-0 p-4 pt-3 border-t border-[#E6DDD0] bg-white safe-pb">
          <button
            type="submit"
            disabled={saving}
            className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-base py-3 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Check className="w-5 h-5" />
            {saving ? "Locating & Saving Home..." : "Save My Real Home & Pin"}
          </button>
        </div>
      </form>
    </div>
  );
}
