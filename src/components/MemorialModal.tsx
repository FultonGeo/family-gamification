"use client";

import React, { useEffect, useState } from "react";
import { X, Users, Plus, Volume2, Home, Sparkles, GitMerge } from "lucide-react";
import { useApp } from "./AppContext";
import { Ofrenda3DScene } from "./Ofrenda3DScene";
import { House3DScene } from "./House3DScene";
import { VoiceRecorder } from "./VoiceRecorder";
import { ImageUploader } from "./ImageUploader";
import { OFRENDA_OBJECTS } from "@/lib/memorial-match";
import type { MemorialItem, OfrendaItem } from "@/lib/types";

interface DuplicateSuggestion {
  memorial: {
    id: string;
    fullName: string;
    relationshipSummary: string | null;
    birthYear: number | null;
    passingYear: number | null;
    createdByName?: string;
  };
  score: number;
  reasons: string[];
}

export function MemorialModal({
  open,
  mode,
  memorial,
  allMemorials,
  isHost = false,
  onClose,
  onUpdated,
  onSelectExisting,
}: {
  open: boolean;
  mode: "create" | "view";
  memorial: MemorialItem | null;
  allMemorials: MemorialItem[];
  isHost?: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onSelectExisting?: (id: string) => void;
}) {
  const { user, activeCircle, showToast, refreshSession } = useApp();

  // Create form state
  const [fullName, setFullName] = useState("");
  const [maidenName, setMaidenName] = useState("");
  const [nicknames, setNicknames] = useState("");
  const [relSummary, setRelSummary] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [passingDate, setPassingDate] = useState("");
  const [bio, setBio] = useState("");
  const [favoriteSaying, setFavoriteSaying] = useState("");
  const [favoriteSong, setFavoriteSong] = useState("");
  const [favoriteDish, setFavoriteDish] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [portraitUrl, setPortraitUrl] = useState<string | null>(null);
  const [dupes, setDupes] = useState<DuplicateSuggestion[]>([]);
  const [saving, setSaving] = useState(false);

  // View / Ofrenda state
  const [viewTab, setViewTab] = useState<"ofrenda" | "home">("ofrenda");
  const [selectedItem, setSelectedItem] = useState<OfrendaItem | null>(null);
  const [placing, setPlacing] = useState(false);
  const [objType, setObjType] = useState("candle");
  const [objTier, setObjTier] = useState<1 | 2 | 3>(2);
  const [objNote, setObjNote] = useState("");
  const [objAudio, setObjAudio] = useState<string | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState("");

  // Live anti-duplicate fuzzy check while typing!
  useEffect(() => {
    if (!open || mode !== "create" || !activeCircle) return;
    if (fullName.trim().length < 2 && relSummary.trim().length < 2) {
      setDupes([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const bYear = birthDate ? birthDate.slice(0, 4) : "";
      const pYear = passingDate ? passingDate.slice(0, 4) : "";
      const qs = new URLSearchParams({
        circleId: activeCircle.id,
        fullName: fullName.trim(),
        maidenName: maidenName.trim(),
        nicknames: nicknames.trim(),
        relationship: relSummary.trim(),
        ...(bYear ? { birthYear: bYear } : {}),
        ...(pYear ? { passingYear: pYear } : {}),
      });
      const res = await fetch(`/api/memorials/check-duplicate?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDupes(data.matches || []);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [open, mode, activeCircle, fullName, maidenName, nicknames, relSummary, birthDate, passingDate]);

  useEffect(() => {
    if (open && mode === "view") {
      setSelectedItem(null);
      setPlacing(false);
      setViewTab("ofrenda");
    }
  }, [open, mode, memorial?.id]);

  if (!open || !activeCircle) return null;

  const createMemorial = async (confirmNotDuplicate = false) => {
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/memorials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          fullName: fullName.trim(),
          maidenName: maidenName.trim() || undefined,
          nicknames: nicknames.split(",").map((s) => s.trim()).filter(Boolean),
          relationshipSummary: relSummary.trim() || undefined,
          birthDate: birthDate || undefined,
          passingDate: passingDate || undefined,
          birthYear: birthDate ? Number(birthDate.slice(0, 4)) || null : null,
          passingYear: passingDate ? Number(passingDate.slice(0, 4)) || null : null,
          bio: bio.trim() || undefined,
          favoriteSaying: favoriteSaying.trim() || undefined,
          favoriteSong: favoriteSong.trim() || undefined,
          favoriteDish: favoriteDish.trim() || undefined,
          portraitUrl,
          homeAddress: homeAddress.trim() || undefined,
          confirmNotDuplicate,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.duplicates) {
        setDupes(data.duplicates);
        showToast("We found a matching loved one — check above to avoid a duplicate!");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Could not create memorial");
      showToast(`🕯️ Digital Ofrenda created! +${data.xp?.awarded || 75} XP`);
      setFullName("");
      setMaidenName("");
      setNicknames("");
      setRelSummary("");
      setBirthDate("");
      setPassingDate("");
      setBio("");
      setFavoriteSaying("");
      setFavoriteSong("");
      setFavoriteDish("");
      setHomeAddress("");
      setPortraitUrl(null);
      setDupes([]);
      await onUpdated();
      await refreshSession();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save memorial");
    } finally {
      setSaving(false);
    }
  };

  const joinAsCoKeeper = async (id: string) => {
    const res = await fetch(`/api/memorials/${id}/co-keep`, { method: "POST" });
    if (res.ok) {
      showToast("💛 You're now a Co-Keeper of this Ofrenda!");
      await onUpdated();
      onSelectExisting?.(id);
    }
  };

  const placeOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memorial) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/memorials/${memorial.id}/ofrenda`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objectType: objType,
          tier: objTier,
          note: objNote.trim() || undefined,
          audioUrl: objAudio || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not place offering");
      showToast(`🕯️ Placed on Ofrenda! +${data.xp?.awarded || 30} XP`);
      setObjNote("");
      setObjAudio(null);
      setPlacing(false);
      await onUpdated();
      await refreshSession();
    } finally {
      setSaving(false);
    }
  };

  const mergeMemorial = async () => {
    if (!memorial || !mergeTargetId) return;
    const res = await fetch("/api/memorials/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        sourceId: memorial.id,
        targetId: mergeTargetId,
      }),
    });
    if (res.ok) {
      showToast("Memorials merged cleanly!");
      await onUpdated();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-[#160A11]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white text-[#231F1D] w-full max-w-lg max-h-[93dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-[#F59E0B]/60 shadow-2xl p-5 space-y-4 safe-pb">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309]">
              {mode === "create" ? "Create Memorial & 3D Ofrenda" : "Memorial & Digital Ofrenda"}
            </p>
            <h2 className="text-xl font-extrabold">
              {mode === "create" ? "Honor a Loved One" : memorial?.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ---------- CREATE MODE (with Live Anti-Duplicate!) ---------- */}
        {mode === "create" && (
          <div className="space-y-3">
            {dupes.length > 0 && (
              <div className="rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] p-3.5 space-y-2">
                <p className="text-xs font-extrabold text-[#92400E] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Possible Match Found — Avoid Duplicate!
                </p>
                {dupes.map((d) => (
                  <div key={d.memorial.id} className="rounded-xl bg-white border border-[#FCD34D] p-3 space-y-1.5 text-xs">
                    <p className="font-extrabold text-sm">
                      {d.memorial.fullName}{" "}
                      {d.memorial.birthYear || d.memorial.passingYear
                        ? `(${d.memorial.birthYear || "?"}–${d.memorial.passingYear || "?"})`
                        : ""}
                    </p>
                    <p className="text-[#5C5550]">
                      Started by {d.memorial.createdByName || "Family"} • {d.reasons.join(", ")}
                    </p>
                    <button
                      type="button"
                      onClick={() => joinAsCoKeeper(d.memorial.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#1E6B52] text-white font-extrabold flex items-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Join as Co-Keeper Instead
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name (e.g., Mary Fulton)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={maidenName}
                onChange={(e) => setMaidenName(e.target.value)}
                placeholder="Maiden Name (optional)"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
              />
              <input
                type="text"
                value={nicknames}
                onChange={(e) => setNicknames(e.target.value)}
                placeholder="Nicknames (Mom, Nana)"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
              />
            </div>
            <input
              type="text"
              value={relSummary}
              onChange={(e) => setRelSummary(e.target.value)}
              placeholder="Relationship (e.g., Mom, Grandma, Uncle)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-[#5C5550]">
                Birth Date (optional)
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2 text-sm text-[#231F1D]"
                />
              </label>
              <label className="text-[11px] font-bold text-[#5C5550]">
                Passing Date (optional)
                <input
                  type="date"
                  value={passingDate}
                  onChange={(e) => setPassingDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2 text-sm text-[#231F1D]"
                />
              </label>
            </div>
            <input
              type="text"
              value={homeAddress}
              onChange={(e) => setHomeAddress(e.target.value)}
              placeholder="Optional: Their Hometown / House Address (for 3D Home pin)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
            />
            <input
              type="text"
              value={favoriteSaying}
              onChange={(e) => setFavoriteSaying(e.target.value)}
              placeholder="Favorite Saying or Quote"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={favoriteSong}
                onChange={(e) => setFavoriteSong(e.target.value)}
                placeholder="Favorite Song"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
              />
              <input
                type="text"
                value={favoriteDish}
                onChange={(e) => setFavoriteDish(e.target.value)}
                placeholder="Favorite Dish"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A short tribute or remembrance note..."
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 text-sm"
            />
            <ImageUploader
              circleId={activeCircle.id}
              urls={portraitUrl ? [portraitUrl] : []}
              onChangeUrls={(u) => setPortraitUrl(u[0] || null)}
              label="Optional Portrait Photo (Private & View-Only)"
            />
            <button
              type="button"
              disabled={saving || !fullName.trim()}
              onClick={() => createMemorial(dupes.length > 0)}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {saving
                ? "Creating Ofrenda..."
                : dupes.length > 0
                ? "This Is Someone Different — Create New"
                : "Create Memorial & 3D Ofrenda (+75 XP)"}
            </button>
          </div>
        )}

        {/* ---------- VIEW MODE (Interactive 3D Ofrenda!) ---------- */}
        {mode === "view" && memorial && (
          <div className="space-y-3.5">
            {memorial.homeAddress && (
              <div className="grid grid-cols-2 gap-1 bg-[#F3EDE2] p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setViewTab("ofrenda")}
                  className={`min-h-[38px] rounded-xl text-xs font-extrabold ${
                    viewTab === "ofrenda" ? "bg-[#231F1D] text-[#FCD34D]" : "text-[#5C5550]"
                  }`}
                >
                  🕯️ 3D Ofrenda
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab("home")}
                  className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 ${
                    viewTab === "home" ? "bg-[#231F1D] text-white" : "text-[#5C5550]"
                  }`}
                >
                  <Home className="w-3.5 h-3.5" /> 3D Home
                </button>
              </div>
            )}

            {viewTab === "ofrenda" ? (
              <Ofrenda3DScene
                memorial={memorial}
                selectedItemId={selectedItem?.id || null}
                onSelectItem={setSelectedItem}
              />
            ) : (
              <House3DScene
                customization={memorial.homeCustomization}
                displayName={memorial.fullName}
              />
            )}

            {selectedItem && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 space-y-1.5 text-sm">
                <p className="text-xs font-extrabold text-[#92400E]">
                  Placed by {selectedItem.placedByName} • Tier {selectedItem.tier}
                </p>
                {selectedItem.note && <p className="text-[#231F1D]">{selectedItem.note}</p>}
                {selectedItem.audioUrl && (
                  <div className="flex items-center gap-2 pt-1">
                    <Volume2 className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <audio controls src={selectedItem.audioUrl} className="w-full" />
                  </div>
                )}
              </div>
            )}

            {(memorial.favoriteSaying || memorial.favoriteSong || memorial.favoriteDish || memorial.bio) && (
              <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-1 text-xs">
                {memorial.favoriteSaying && (
                  <p className="font-bold italic text-[#231F1D]">&ldquo;{memorial.favoriteSaying}&rdquo;</p>
                )}
                {memorial.favoriteSong && <p>🎵 <strong>Song:</strong> {memorial.favoriteSong}</p>}
                {memorial.favoriteDish && <p>🍲 <strong>Dish:</strong> {memorial.favoriteDish}</p>}
                {memorial.bio && <p className="text-[#5C5550] pt-1">{memorial.bio}</p>}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPlacing((v) => !v)}
                className="tap-target flex-1 rounded-2xl bg-[#C2410C] text-white font-extrabold text-sm py-2.5 flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Place Offering on Ofrenda (+30 XP)
              </button>
              {user && !memorial.coKeeperIds.includes(user.id) && (
                <button
                  type="button"
                  onClick={() => joinAsCoKeeper(memorial.id)}
                  className="tap-target rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#14532D] font-bold text-xs px-3"
                >
                  Co-Keep
                </button>
              )}
            </div>

            {placing && (
              <form onSubmit={placeOffering} className="rounded-2xl bg-[#FBF9F5] border-2 border-[#F59E0B] p-4 space-y-3">
                <p className="text-xs font-extrabold uppercase text-[#92400E]">Choose a 3D Object</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {OFRENDA_OBJECTS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setObjType(o.id);
                        setObjTier(o.defaultTier);
                      }}
                      title={o.meaning}
                      className={`rounded-xl border-2 p-2 text-center ${
                        objType === o.id
                          ? "border-[#C2410C] bg-[#FFF7ED]"
                          : "border-[#E6DDD0] bg-white"
                      }`}
                    >
                      <span className="text-xl block">{o.emoji}</span>
                      <span className="text-[9px] font-bold block truncate">{o.label}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
                  {([1, 2, 3] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setObjTier(t)}
                      className={`min-h-[34px] rounded-xl border ${
                        objTier === t ? "bg-[#231F1D] text-white" : "bg-white border-[#E6DDD0]"
                      }`}
                    >
                      Tier {t} {t === 1 ? "(Top)" : t === 2 ? "(Mid)" : "(Base)"}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={objNote}
                  onChange={(e) => setObjNote(e.target.value)}
                  placeholder="Share a memory or reason for this offering..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white p-2.5 text-sm"
                />
                <VoiceRecorder
                  circleId={activeCircle.id}
                  onUploaded={setObjAudio}
                  label="Add Voice Tribute (Optional)"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="tap-target w-full rounded-xl bg-[#1E6B52] text-white font-extrabold py-2.5 disabled:opacity-50"
                >
                  {saving ? "Placing..." : "Place on Ofrenda"}
                </button>
              </form>
            )}

            {/* Host Duplicate Merge Tool */}
            {isHost && allMemorials.length >= 2 && (
              <div className="rounded-xl bg-[#F3EDE2] p-3 space-y-2 text-xs">
                <p className="font-extrabold flex items-center gap-1 text-[#5C5550]">
                  <GitMerge className="w-3.5 h-3.5" /> Host Tool: Merge Duplicate
                </p>
                <div className="flex gap-2">
                  <select
                    value={mergeTargetId}
                    onChange={(e) => setMergeTargetId(e.target.value)}
                    className="flex-1 rounded-xl border border-[#E6DDD0] bg-white px-2 py-1.5"
                  >
                    <option value="">Merge this into...</option>
                    {allMemorials
                      .filter((m) => m.id !== memorial.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!mergeTargetId}
                    onClick={mergeMemorial}
                    className="px-3 py-1.5 rounded-xl bg-[#231F1D] text-white font-bold disabled:opacity-40"
                  >
                    Merge
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
