"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Lock,
  Sparkles,
  CheckCircle2,
  BookOpen,
  MapPin,
  Volume2,
  Send,
  X,
} from "lucide-react";
import type { AvatarConfig, QuestListItem } from "@/lib/types";
import { VoiceRecorder } from "./VoiceRecorder";
import { ImageUploader } from "./ImageUploader";
import { UserAvatar } from "./UserAvatar";
import { useApp } from "./AppContext";

const WorldMapCanvas = dynamic(() => import("./WorldMapCanvas"), { ssr: false });

interface QuestSubmission {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarConfig?: AvatarConfig | null;
  relationshipLabel: string;
  isSeniorVip: boolean;
  submissionKind: string;
  masked: boolean;
  payload: Record<string, unknown> | null;
  isRevealed: boolean;
  createdAt: string;
}

interface QuestDetailResponse {
  quest: QuestListItem & { metadata: Record<string, unknown> };
  submissions: QuestSubmission[];
  anonymizedCards: Array<{
    submissionId: string;
    answer: string;
    authorId?: string;
    authorName?: string;
  }> | null;
  members: Array<{ userId: string; displayName: string }>;
  myState: {
    hasMyEntry: boolean;
    hasMyVote: boolean;
    canRevealSecrets: boolean;
  };
  allowLateSubmissions?: boolean;
}

export function QuestGameModal({
  questId,
  onClose,
  onUpdated,
  onCompleted,
}: {
  questId: string;
  onClose: () => void;
  onUpdated: () => void;
  onCompleted?: (info: { xpAwarded: number; title: string; updated: boolean }) => void;
}) {
  const { user, activeCircle, showToast, refreshSession } = useApp();
  const [detail, setDetail] = useState<QuestDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states for various game modes
  const [text, setText] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [statements, setStatements] = useState(["", "", ""]);
  const [lieIndex, setLieIndex] = useState(2);
  const [selectedVote, setSelectedVote] = useState<number | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [showMemoryBook, setShowMemoryBook] = useState(false);
  const [editingEntry, setEditingEntry] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/quests/${questId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load quest");
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quest");
    } finally {
      setLoading(false);
    }
  }, [questId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitTurn = async (
    submissionKind: "entry" | "vote" | "guess",
    payload: Record<string, unknown>,
    shareToVault = false
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/quests/${questId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionKind, payload, shareToVault }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit turn");
      const awarded = Number(data.xp?.awarded || 0);
      if (data.updated) {
        showToast("Entry updated!");
      } else {
        const bonusNote = data.xp?.multiplierApplied ? " (1.5x Senior Spotlight bonus!)" : "";
        showToast(`+${awarded} XP earned!${bonusNote}`);
      }
      setText("");
      setAudioUrl(null);
      setPhotoUrl(null);
      setEditingEntry(false);
      await refreshSession();
      onUpdated();
      onCompleted?.({
        xpAwarded: awarded,
        title: detail?.quest.title || "Family Mission",
        updated: Boolean(data.updated),
      });

      // Once-and-done UX: close modal immediately on standard story/bounty/creator submissions
      const gt = detail?.quest.gameType;
      const shouldAutoClose =
        submissionKind === "entry" &&
        gt !== "who_said_it";
      if (shouldAutoClose) {
        onClose();
        return;
      }

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  const publishMemoryBook = async () => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/quests/${questId}/publish-memory`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to publish");
      showToast("Saved Memory Book Card to The Vault!");
      await load();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish");
    } finally {
      setSubmitting(false);
    }
  };

  const q = detail?.quest;
  const meta = (q?.metadata || {}) as Record<string, unknown>;
  const gameType = q?.gameType;
  const allowLate = detail?.allowLateSubmissions !== false;
  const isClosed = Boolean(q && q.status !== "active");
  const isReadOnly = isClosed && !allowLate;

  return (
    <div className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] text-[#1C1917] w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-[#E4D8C8] shadow-2xl p-5 safe-pb">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            {q && (
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                {q.questType === "bounty"
                  ? "VIP Spotlight Bounty"
                  : q.questType === "main"
                  ? "Main Quest"
                  : "Side Quest"}{" "}
                • {q.xpReward} XP
              </span>
            )}
            <h2 className="text-2xl font-extrabold leading-tight">
              {q?.title || "Loading Quest..."}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close quest"
            className="tap-target rounded-full flex items-center justify-center bg-[#F5EFE6] text-[#1C1917]"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {loading && <p className="py-10 text-center text-[#57534E]">Loading quest details...</p>}

        {!loading && q && activeCircle && detail && (
          <div className="space-y-5">
            <p className="text-base text-[#292524] bg-[#F5EFE6] border border-[#E4D8C8] rounded-2xl p-4">
              {q.promptText}
            </p>

            {isClosed && (
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs font-bold border ${
                  isReadOnly
                    ? "bg-stone-100 border-stone-300 text-stone-700"
                    : "bg-[#FFFBEB] border-[#FCD34D] text-[#78350F]"
                }`}
              >
                {isReadOnly
                  ? "This quest has ended and is now view-only."
                  : "This quest's timer has ended, and late entries are still welcome!"}
              </div>
            )}

            {/* ---------- TWO TRUTHS & A TALL TALE ---------- */}
            {gameType === "two_truths" && (
              <div className="space-y-4">
                {Array.isArray(meta.statements) && meta.statements.length === 3 ? (
                  <>
                    <p className="text-sm font-bold text-[#57534E]">
                      {String(meta.authorName || "A family member")} shared 2 truths and 1 tall tale.
                      Tap the one you think is the <strong>BLUFF</strong>:
                    </p>
                    <div className="space-y-2.5">
                      {(meta.statements as string[]).map((stmt, idx) => {
                        const revealed = detail.myState.canRevealSecrets && meta.lieIndex !== undefined;
                        const isLie = revealed && Number(meta.lieIndex) === idx;
                        const picked = selectedVote === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={revealed}
                            onClick={() => setSelectedVote(idx)}
                            className={`tap-target w-full text-left rounded-2xl p-4 border-2 transition ${
                              isLie
                                ? "bg-amber-100 border-amber-500 text-[#1C1917]"
                                : picked
                                ? "bg-[#0B1221] text-amber-200 border-amber-400"
                                : "bg-white border-[#E4D8C8] hover:border-amber-400"
                            }`}
                          >
                            <span className="font-extrabold mr-2">{idx + 1}.</span>
                            {stmt}
                            {isLie && (
                              <span className="block mt-1.5 text-sm font-extrabold text-amber-900">
                                ★ THE TALL TALE (BLUFF)!
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {!isReadOnly && !detail.myState.hasMyVote && !detail.myState.canRevealSecrets && (
                      <button
                        type="button"
                        disabled={selectedVote === null || submitting}
                        onClick={() => submitTurn("vote", { guessIndex: selectedVote })}
                        className="tap-target w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-lg py-3 disabled:opacity-50"
                      >
                        {submitting ? "Locking in vote..." : "Cast Secret Vote & Reveal"}
                      </button>
                    )}

                    {detail.myState.canRevealSecrets && (
                      <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-4 space-y-2.5">
                        <div className="flex items-center gap-2 font-extrabold text-emerald-900">
                          <CheckCircle2 className="w-5 h-5" />
                          Family Votes Unlocked!
                        </div>
                        {detail.submissions
                          .filter((s) => s.submissionKind === "vote")
                          .map((s) => (
                            <p key={s.id} className="text-sm text-emerald-950">
                              <strong>{s.displayName}</strong> guessed #{Number(s.payload?.guessIndex ?? 0) + 1}{" "}
                              {s.payload?.isCorrect ? "— spotted the bluff! 🎉" : "— got fooled!"}
                            </p>
                          ))}
                        <button
                          type="button"
                          onClick={onClose}
                          className="tap-target w-full rounded-xl bg-[#047857] text-white font-extrabold py-2.5 mt-1"
                        >
                          Done — Back to Quests
                        </button>
                      </div>
                    )}
                  </>
                ) : isReadOnly ? (
                  <p className="text-sm text-[#57534E]">No bluff was posted before this quest closed.</p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm font-bold text-[#57534E]">
                      Write 3 short stories below and mark which one is the tall tale:
                    </p>
                    {statements.map((st, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-sm font-bold">Statement {idx + 1}</label>
                          <button
                            type="button"
                            onClick={() => setLieIndex(idx)}
                            className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${
                              lieIndex === idx
                                ? "bg-[#C2410C] text-white"
                                : "bg-[#F5EFE6] text-[#57534E]"
                            }`}
                          >
                            {lieIndex === idx ? "Tall Tale (Bluff)" : "Mark as Bluff"}
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={st}
                          onChange={(e) => {
                            const next = [...statements];
                            next[idx] = e.target.value;
                            setStatements(next);
                          }}
                          className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                          placeholder="Share a short story..."
                        />
                      </div>
                    ))}
                    {!isReadOnly && (
                    <button
                      type="button"
                      disabled={submitting || statements.some((s) => !s.trim())}
                      onClick={() => submitTurn("entry", { statements, lieIndex })}
                      className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold text-lg py-3 disabled:opacity-50"
                    >
                      Post Two Truths & A Tall Tale
                    </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ---------- WHO SAID IT? ---------- */}
            {gameType === "who_said_it" && (
              <div className="space-y-4">
                {!isReadOnly && !detail.myState.hasMyEntry && (
                  <div className="space-y-3 rounded-2xl bg-white border border-[#E4D8C8] p-4">
                    <p className="font-bold text-base">
                      Step 1: Add your blind answer to unlock everyone else&apos;s!
                    </p>
                    <textarea
                      rows={3}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      autoCorrect="on"
                      placeholder="Write or tap the keyboard mic to dictate your answer..."
                      className="w-full rounded-xl border border-[#E4D8C8] bg-[#FDFBF7] p-3"
                    />
                    <button
                      type="button"
                      disabled={submitting || !text.trim()}
                      onClick={() => submitTurn("entry", { answer: text.trim() })}
                      className="tap-target w-full rounded-2xl bg-[#D97706] text-white font-extrabold text-lg py-3 disabled:opacity-50"
                    >
                      Submit Blind Answer & Unlock
                    </button>
                  </div>
                )}

                {!detail.myState.canRevealSecrets && detail.submissions.length > 0 && (
                  <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 p-4 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-900">
                      <Lock className="w-5 h-5" />
                      {detail.submissions.length} family answers hidden until you play!
                    </div>
                    <p className="fqh-curiosity-blur text-base bg-white rounded-xl p-3">
                      Secret family story waiting to be uncovered as soon as you add yours.
                    </p>
                  </div>
                )}

                {detail.myState.canRevealSecrets && detail.anonymizedCards && (
                  <div className="space-y-3">
                    <p className="font-bold text-base">
                      Step 2: Match each shuffled answer to the family member who wrote it!
                    </p>
                    {detail.anonymizedCards.map((card) => (
                      <div key={card.submissionId} className="rounded-2xl bg-white border border-[#E4D8C8] p-4 space-y-2">
                        <p className="text-base font-medium">&ldquo;{card.answer}&rdquo;</p>
                        {card.authorName ? (
                          <p className="text-sm font-extrabold text-[#047857]">
                            Written by {card.authorName}!
                          </p>
                        ) : (
                          <select
                            value={matches[card.submissionId] || ""}
                            onChange={(e) =>
                              setMatches((prev) => ({ ...prev, [card.submissionId]: e.target.value }))
                            }
                            className="w-full rounded-xl border border-[#E4D8C8] bg-[#F5EFE6] p-2.5 min-h-[48px]"
                          >
                            <option value="">Who said this?</option>
                            {detail.members.map((m) => (
                              <option key={m.userId} value={m.userId}>
                                {m.displayName}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                    {!isReadOnly && !detail.myState.hasMyVote ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => submitTurn("vote", { matches })}
                        className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold py-3"
                      >
                        Reveal Authors
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onClose}
                        className="tap-target w-full rounded-2xl bg-[#047857] text-white font-extrabold py-3"
                      >
                        Done — Back to Quests
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ---------- GEO-GUESS THE MEMORY ---------- */}
            {gameType === "geo_guess" && (
              <div className="space-y-4">
                {meta.secretLat === undefined && !meta.clueText && !detail.myState.hasMyEntry ? (
                  isReadOnly ? (
                    <p className="text-sm text-[#57534E]">No mystery spot was set before this quest closed.</p>
                  ) : (
                  <div className="space-y-3">
                    <p className="text-sm font-bold text-[#57534E]">
                      Pick the secret location on the map and write a clue for your family to guess!
                    </p>
                    <div className="h-[240px] rounded-2xl overflow-hidden border-2 border-amber-500/40 relative">
                      <WorldMapCanvas
                        members={[]}
                        landmarks={[]}
                        compact
                        pickMode
                        pickedCoords={pickedCoords}
                        onPickCoords={setPickedCoords}
                      />
                    </div>
                    <input
                      type="text"
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      placeholder="Location Name (revealed after guesses)"
                      className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                    />
                    <textarea
                      rows={2}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Give a fun clue without naming the spot..."
                      className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                    />
                    <button
                      type="button"
                      disabled={submitting || !pickedCoords || !locationLabel.trim()}
                      onClick={() =>
                        pickedCoords &&
                        submitTurn("entry", {
                          lat: pickedCoords.lat,
                          lng: pickedCoords.lng,
                          secretLabel: locationLabel.trim(),
                          clueText: text.trim(),
                          revealStory: text.trim(),
                        })
                      }
                      className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold text-lg py-3 disabled:opacity-50"
                    >
                      Set Mystery Spot for Family
                    </button>
                  </div>
                  )
                ) : (
                  <>
                    {Boolean(meta.clueText) && (
                      <p className="text-sm font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        Clue: {String(meta.clueText)}
                      </p>
                    )}
                    <div className="h-[260px] rounded-2xl overflow-hidden border-2 border-amber-500/40 relative">
                      <WorldMapCanvas
                        members={[]}
                        landmarks={[]}
                        compact
                        pickMode={!detail.myState.canRevealSecrets}
                        pickedCoords={pickedCoords}
                        onPickCoords={setPickedCoords}
                        revealCoords={
                          detail.myState.canRevealSecrets && meta.secretLat !== undefined
                            ? {
                                lat: Number(meta.secretLat),
                                lng: Number(meta.secretLng),
                                label: String(meta.secretLabel || "Memory Spot"),
                              }
                            : null
                        }
                      />
                      {!detail.myState.canRevealSecrets && (
                        <div className="absolute top-2.5 left-2.5 bg-[#0B1221]/90 text-amber-300 text-xs font-bold px-3 py-1.5 rounded-full border border-amber-400/50">
                          <MapPin className="inline w-3.5 h-3.5 mr-1" />
                          Tap anywhere on the map to drop your guess
                        </div>
                      )}
                    </div>

                    {!isReadOnly && !detail.myState.canRevealSecrets ? (
                      <button
                        type="button"
                        disabled={!pickedCoords || submitting}
                        onClick={() =>
                          pickedCoords &&
                          submitTurn("guess", { lat: pickedCoords.lat, lng: pickedCoords.lng })
                        }
                        className="tap-target w-full rounded-2xl bg-[#D97706] text-white font-extrabold text-lg py-3 disabled:opacity-50"
                      >
                        {pickedCoords
                          ? `Lock Guess (${pickedCoords.lat}, ${pickedCoords.lng}) & Reveal`
                          : "Tap the map above to drop your pin"}
                      </button>
                    ) : (
                      <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 p-4 space-y-2">
                        <h3 className="text-lg font-extrabold text-emerald-900">
                          ★ {String(meta.secretLabel || "Revealed Location")}
                        </h3>
                        <p className="text-base text-emerald-950">{String(meta.revealStory || "")}</p>
                        {detail.submissions
                          .filter((s) => s.submissionKind === "guess")
                          .map((s) => (
                            <p key={s.id} className="text-sm font-bold text-emerald-800">
                              {s.displayName}: {String(s.payload?.distanceMiles ?? "?")} miles away
                            </p>
                          ))}
                        <button
                          type="button"
                          onClick={onClose}
                          className="tap-target w-full rounded-xl bg-[#047857] text-white font-extrabold py-2.5 mt-1"
                        >
                          Done — Back to Quests
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ---------- PASS THE STORY / THEN VS NOW / MYSTERY SOUND / LIGHT UP MAP ---------- */}
            {gameType !== "two_truths" && gameType !== "who_said_it" && gameType !== "geo_guess" && (
              <div className="space-y-4">
                {detail.submissions.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-extrabold text-base">Family Entries</h3>
                      {q.questType === "main" && (
                        <button
                          type="button"
                          onClick={() => setShowMemoryBook((v) => !v)}
                          className="text-sm font-bold text-amber-800 flex items-center gap-1 underline"
                        >
                          <BookOpen className="w-4 h-4" />
                          Memory Book View
                        </button>
                      )}
                    </div>

                    {showMemoryBook ? (
                      <div className="rounded-3xl bg-[#FFFDF8] border-2 border-amber-400 p-5 space-y-4 shadow-inner">
                        <div className="text-center border-b border-amber-200 pb-3">
                          <p className="text-xs uppercase tracking-widest font-bold text-amber-700">
                            {activeCircle.name} • Memory Book Card
                          </p>
                          <h4 className="text-xl font-extrabold">{q.title}</h4>
                        </div>
                        {detail.submissions.map((s) => (
                          <div key={s.id} className="border-l-4 border-amber-400 pl-3">
                            <p className="text-sm font-extrabold text-amber-900">
                              {s.displayName} ({s.relationshipLabel})
                            </p>
                            <p className="text-base mt-1">{String(s.payload?.text || s.payload?.answer || "")}</p>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={publishMemoryBook}
                          disabled={submitting}
                          className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-bold py-2.5"
                        >
                          Save Memory Book Card to Vault
                        </button>
                      </div>
                    ) : (
                      detail.submissions.map((s) => (
                        <div key={s.id} className="rounded-2xl bg-white border border-[#E4D8C8] p-3.5 space-y-2">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              displayName={s.displayName}
                              avatarUrl={s.avatarUrl}
                              avatarConfig={s.avatarConfig}
                              size="xs"
                              isSeniorVip={s.isSeniorVip}
                            />
                            <p className="text-sm font-extrabold text-[#1C1917]">
                              {s.displayName}{" "}
                              <span className="font-normal text-[#57534E]">• {s.relationshipLabel}</span>
                            </p>
                          </div>
                          {s.masked ? (
                            <p className="fqh-curiosity-blur text-sm">
                              Hidden sound or clue waiting for your guess!
                            </p>
                          ) : (
                            <>
                              {s.payload?.text ? (
                                <p className="text-base">{String(s.payload.text)}</p>
                              ) : null}
                              {s.payload?.audioUrl ? (
                                <div className="flex items-center gap-2 pt-1">
                                  <Volume2 className="w-5 h-5 text-amber-700 shrink-0" />
                                  <audio controls src={String(s.payload.audioUrl)} className="w-full" />
                                </div>
                              ) : null}
                              {s.payload?.photoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={String(s.payload.photoUrl)}
                                  alt="Quest entry"
                                  className="w-full rounded-xl object-cover max-h-64"
                                />
                              ) : null}
                            </>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detail.myState.hasMyEntry && !editingEntry ? (
                  <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 space-y-3">
                    <div className="flex items-center gap-2 font-extrabold text-emerald-900">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>You&apos;ve completed this quest!</span>
                    </div>
                    <p className="text-sm text-emerald-950">
                      Your story has been saved and shared to The Vault.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="tap-target flex-1 rounded-xl bg-[#047857] text-white font-extrabold py-2.5 px-4"
                      >
                        Done
                      </button>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            const mine = detail.submissions.find((s) => s.userId === user?.id);
                            setText(String(mine?.payload?.text || ""));
                            setEditingEntry(true);
                          }}
                          className="tap-target rounded-xl bg-white border border-emerald-400 text-emerald-900 font-bold py-2.5 px-4 text-sm"
                        >
                          Edit my entry
                        </button>
                      )}
                    </div>
                  </div>
                ) : isReadOnly ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold py-2.5"
                  >
                    Close
                  </button>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-[#E4D8C8]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-extrabold text-base">
                        {editingEntry
                          ? "Update Your Entry"
                          : user?.isSeniorVip
                          ? "Add Your Story (Voice or Typing)"
                          : "Add Your Turn"}
                      </h3>
                      {editingEntry && (
                        <button
                          type="button"
                          onClick={() => setEditingEntry(false)}
                          className="text-xs font-bold text-[#57534E] underline"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <VoiceRecorder
                      circleId={activeCircle.id}
                      onUploaded={(url) => setAudioUrl(url)}
                      label="Record Your Answer"
                    />
                    <ImageUploader
                      circleId={activeCircle.id}
                      onUploaded={(url) => setPhotoUrl(url)}
                      label={gameType === "then_vs_now" ? "Upload 'Now' Photo" : "Attach a Photo (Optional)"}
                    />
                    <textarea
                      rows={3}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      autoCorrect="on"
                      placeholder="Type a short note or tap your keyboard microphone to dictate..."
                      className="w-full rounded-2xl border border-[#E4D8C8] bg-white p-3.5"
                    />
                    {gameType === "light_up_map" && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={locationLabel}
                          onChange={(e) => setLocationLabel(e.target.value)}
                          placeholder="City or Landmark Name (e.g., Mill Creek Park, OH)"
                          className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
                        />
                        <div className="h-[200px] rounded-2xl overflow-hidden border border-amber-400">
                          <WorldMapCanvas
                            members={[]}
                            landmarks={[]}
                            compact
                            pickMode
                            pickedCoords={pickedCoords}
                            onPickCoords={setPickedCoords}
                          />
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={submitting || (!text.trim() && !audioUrl && !photoUrl)}
                      onClick={() =>
                        submitTurn(
                          "entry",
                          {
                            text: text.trim(),
                            ...(audioUrl ? { audioUrl } : {}),
                            ...(photoUrl ? { photoUrl } : {}),
                            ...(pickedCoords ? { lat: pickedCoords.lat, lng: pickedCoords.lng } : {}),
                            ...(locationLabel.trim() ? { locationLabel: locationLabel.trim() } : {}),
                          },
                          true
                        )
                      }
                      className="tap-target w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-lg py-3 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Send className="w-5 h-5" />
                      {submitting ? "Saving..." : editingEntry ? "Save Updated Entry" : "Submit & Share"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {error && (
              <p className="text-sm font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl p-3">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
