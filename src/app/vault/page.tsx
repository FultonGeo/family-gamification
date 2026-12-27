"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Heart,
  Laugh,
  Sparkles,
  Volume2,
  Star,
  Send,
  MessageCircle,
  Camera,
  X,
  Lock,
  Clock,
  Quote,
  UtensilsCrossed,
  Newspaper,
  History,
  Hand,
  Trophy,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { ImageUploader } from "@/components/ImageUploader";
import { ProtectedPhoto } from "@/components/ProtectedPhoto";
import { UserAvatar } from "@/components/UserAvatar";
import { AudiencePicker, type AudienceSelection } from "@/components/AudiencePicker";
import { MemorialModal } from "@/components/MemorialModal";
import { InfoTip } from "@/components/InfoTip";
import type {
  CircleGroupItem,
  FamilyWaveItem,
  MemorialItem,
  PostKind,
  VaultPost,
} from "@/lib/types";

const EMOTIONS = [
  { type: "heart" as const, label: "Heart", icon: Heart, activeClass: "bg-rose-100 border-rose-400 text-rose-800" },
  { type: "laugh" as const, label: "Laugh", icon: Laugh, activeClass: "bg-amber-100 border-amber-400 text-amber-900" },
  { type: "hug" as const, label: "Hug", icon: Sparkles, activeClass: "bg-emerald-100 border-emerald-400 text-emerald-900" },
];

interface WaveMember {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  avatarConfig: VaultPost["authorAvatarConfig"];
  isSeniorVip: boolean;
  relationshipLabel: string;
}

interface DailyPollState {
  id: string;
  question: string;
  options: Array<{ id: string; label: string; emoji: string }>;
  myOptionId: string | null;
  totalVotes: number;
  votes: Record<string, Array<{ userId: string; displayName: string }>>;
}

interface GazetteData {
  monthLabel: string;
  stats: {
    memories: number;
    photos: number;
    voiceNotes: number;
    recipes: number;
    capsules: number;
    reactions: number;
    waves: number;
    monthXp: number;
  };
  highlights: {
    topStoryteller: { name: string; count: number } | null;
    topGamer: { name: string; wins: number } | null;
    featuredQuote: { text: string; speaker: string } | null;
  };
  coopGoal: {
    currentXp: number;
    targetXp: number;
    progressPct: number;
    reached: boolean;
  };
  weeklyLeaderboard: Array<{
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    avatarConfig: VaultPost["authorAvatarConfig"];
    activeTitle: string;
    weekXp: number;
  }>;
  editorial?: {
    headline?: string;
    subhead?: string;
    leadParagraph?: string;
    bodyParagraphs?: string[];
    closingToast?: string;
  } | null;
}

interface PublishedLibraryItem {
  id: string;
  artifactType: string;
  title: string;
  summary: string | null;
  payload: Record<string, unknown>;
}

function defaultFutureDate(): string {
  const d = new Date(Date.now() + 30 * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function VaultFeedPage() {
  const { activeCircle, user, showToast, refreshSession } = useApp();
  const [posts, setPosts] = useState<VaultPost[]>([]);
  const [throwback, setThrowback] = useState<VaultPost | null>(null);
  const [sortMode, setSortMode] = useState<"pulse" | "latest">("pulse");
  const [filter, setFilter] = useState<
    "all" | "photos" | "audio" | "recipes" | "quotes" | "capsules" | "landmarks"
  >("all");
  const [loading, setLoading] = useState(true);

  // Waves state
  const [waves, setWaves] = useState<FamilyWaveItem[]>([]);
  const [waveMembers, setWaveMembers] = useState<WaveMember[]>([]);
  const [sendingWave, setSendingWave] = useState(false);

  // Daily poll & Gazette state
  const [poll, setPoll] = useState<DailyPollState | null>(null);
  const [gazetteOpen, setGazetteOpen] = useState(false);
  const [gazette, setGazette] = useState<GazetteData | null>(null);
  const [publishedLibrary, setPublishedLibrary] = useState<PublishedLibraryItem[]>([]);
  const [openArtifact, setOpenArtifact] = useState<PublishedLibraryItem | null>(null);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerKind, setComposerKind] = useState<PostKind>("memory");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [babySafeWatermark, setBabySafeWatermark] = useState(false);
  const [quoteSpeaker, setQuoteSpeaker] = useState("");
  const [quoteYear, setQuoteYear] = useState("");
  const [recipePrep, setRecipePrep] = useState("");
  const [recipeServings, setRecipeServings] = useState("");
  const [recipeIngredients, setRecipeIngredients] = useState("");
  const [recipeSteps, setRecipeSteps] = useState("");
  const [capsuleDate, setCapsuleDate] = useState(defaultFutureDate());
  const [audience, setAudience] = useState<AudienceSelection>({
    scope: "circle",
    targetGroupId: null,
    targetUserIds: [],
  });
  const [groups, setGroups] = useState<CircleGroupItem[]>([]);
  const [memorials, setMemorials] = useState<MemorialItem[]>([]);
  const [memModalOpen, setMemModalOpen] = useState(false);
  const [memMode, setMemMode] = useState<"create" | "view">("view");
  const [activeMem, setActiveMem] = useState<MemorialItem | null>(null);
  const [posting, setPosting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxWatermark, setLightboxWatermark] = useState(false);

  // Reply state
  const [replyOpenFor, setReplyOpenFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyAudioUrl, setReplyAudioUrl] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!activeCircle) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/posts?circleId=${encodeURIComponent(activeCircle.id)}&filter=${filter}&sort=${sortMode}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setPosts(data.posts || []);
      setThrowback(data.throwback || null);
    } finally {
      setLoading(false);
    }
  }, [activeCircle, filter, sortMode]);

  const loadExtras = useCallback(async () => {
    if (!activeCircle) return;
    const [wRes, pRes, aRes, gRes, mRes] = await Promise.all([
      fetch(`/api/waves?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/daily-puzzles?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/ai/artifacts?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/circles/${encodeURIComponent(activeCircle.id)}/groups`, { cache: "no-store" }),
      fetch(`/api/memorials?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
    ]);
    if (wRes.ok) {
      const wData = await wRes.json();
      setWaves(wData.waves || []);
      setWaveMembers(wData.members || []);
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      setPoll(pData.poll || null);
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      const filtered = (aData.artifacts || []).filter(
        (x: PublishedLibraryItem) =>
          x.artifactType === "heirloom_book" || x.artifactType === "family_radio"
      );
      setPublishedLibrary(filtered);
    }
    if (gRes.ok) setGroups((await gRes.json()).groups || []);
    if (mRes.ok) {
      const ms: MemorialItem[] = (await mRes.json()).memorials || [];
      setMemorials(ms);
      setActiveMem((prev) => (prev ? ms.find((x) => x.id === prev.id) || null : null));
    }
  }, [activeCircle]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    loadExtras();
  }, [loadExtras]);

  const openGazette = async () => {
    if (!activeCircle) return;
    setGazetteOpen(true);
    const res = await fetch(`/api/gazette?circleId=${encodeURIComponent(activeCircle.id)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      setGazette(await res.json());
    }
  };

  const sendWave = async (toUserId: string | null, nameLabel: string, emoji = "👋") => {
    if (!activeCircle || sendingWave) return;
    setSendingWave(true);
    try {
      const res = await fetch("/api/waves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          toUserId,
          emoji,
          message: toUserId ? `Thinking of you, ${nameLabel}!` : "Sending a warm wave to the whole family!",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`${emoji} Sent to ${nameLabel}! +${data.xp?.awarded || 10} XP`);
        await loadExtras();
        await refreshSession();
      }
    } finally {
      setSendingWave(false);
    }
  };

  const votePoll = async (optionId: string) => {
    if (!activeCircle) return;
    const res = await fetch("/api/daily-puzzles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "poll_vote",
        circleId: activeCircle.id,
        optionId,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.xp?.awarded) {
        showToast(`Vote saved! +${data.xp.awarded} XP`);
        await refreshSession();
      }
      await loadExtras();
    }
  };

  const openComposerFor = (kind: PostKind) => {
    setComposerKind(kind);
    setComposerOpen(true);
  };

  const resetComposer = () => {
    setTitle("");
    setContent("");
    setAudioUrl(null);
    setPhotoUrls([]);
    setBabySafeWatermark(false);
    setQuoteSpeaker("");
    setQuoteYear("");
    setRecipePrep("");
    setRecipeServings("");
    setRecipeIngredients("");
    setRecipeSteps("");
    setCapsuleDate(defaultFutureDate());
    setComposerOpen(false);
  };

  const submitMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle) return;
    if (composerKind !== "recipe" && !content.trim() && !audioUrl && photoUrls.length === 0) return;

    setPosting(true);
    try {
      const extraData: Record<string, unknown> = { babySafeWatermark };
      let finalContent = content.trim();

      if (composerKind === "quote") {
        extraData.speaker = quoteSpeaker.trim() || "Family Member";
        if (quoteYear.trim()) extraData.year = quoteYear.trim();
      } else if (composerKind === "recipe") {
        extraData.prepTime = recipePrep.trim() || undefined;
        extraData.servings = recipeServings.trim() || undefined;
        extraData.ingredients = recipeIngredients
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        extraData.steps = recipeSteps
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (!finalContent) finalContent = `Family recipe shared by ${user?.displayName || "Family"}`;
      }

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          postKind: composerKind,
          unlockAt: composerKind === "capsule" ? new Date(`${capsuleDate}T12:00:00Z`).toISOString() : null,
          extraData,
          title: title.trim() || undefined,
          contentText: finalContent || undefined,
          audioUrl: audioUrl || undefined,
          mediaUrls: photoUrls,
          visibilityScope: audience.scope,
          targetGroupId: audience.targetGroupId,
          targetUserIds: audience.targetUserIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not share");

      const badgeNote =
        data.xp?.newlyUnlockedBadges?.length > 0 ? " + New Badge unlocked! 🏆" : "";
      showToast(`Saved to The Vault! +${data.xp?.awarded || 50} XP${badgeNote}`);
      resetComposer();
      await loadFeed();
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not share");
    } finally {
      setPosting(false);
    }
  };

  const toggleEmotion = async (postId: string, type: "heart" | "laugh" | "hug") => {
    const res = await fetch(`/api/posts/${postId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reactionType: type }),
    });
    const data = await res.json();
    if (res.ok && data.toggled === "added" && data.xp?.multiplierApplied) {
      showToast(`+${data.xp.awarded} XP (1.5x Senior Spotlight bonus!)`);
    }
    await loadFeed();
  };

  const sendReply = async (postId: string) => {
    if (!replyText.trim() && !replyAudioUrl) return;
    const res = await fetch(`/api/posts/${postId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reactionType: "comment",
        commentText: replyText.trim() || undefined,
        audioReplyUrl: replyAudioUrl || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      const bonus = data.xp?.multiplierApplied ? " (1.5x Senior Spotlight bonus!)" : "";
      showToast(`Reply saved! +${data.xp?.awarded || 25} XP${bonus}`);
      setReplyText("");
      setReplyAudioUrl(null);
      setReplyOpenFor(null);
      await loadFeed();
      await refreshSession();
    }
  };

  const otherWaveMembers = waveMembers.filter((m) => m.userId !== user?.id);

  return (
    <AppShell hintText="Switch between 'For You' (our smart Family Pulse) and 'Latest' anytime. Photos are private, GPS-stripped, and view-only!">
      <div className="space-y-4">
        {/* Header + Gazette Button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <div>
              <h1 className="text-2xl font-extrabold text-[#231F1D]">The Vault</h1>
              <p className="text-sm text-[#5C5550]">
                Stories, recipes, quotes &amp; baby-safe moments
              </p>
            </div>
            <InfoTip
              title="How The Vault Works"
              summary="Your private, search-engine-blocked family scrapbook — zero public links, GPS stripped automatically from every photo."
              steps={[
                { icon: "✨", label: "For You vs Latest", text: "'For You' surfaces unseen posts, active replies & quiet memories that need love. Switch to 'Latest' anytime for newest-first." },
                { icon: "👋", label: "Thinking of You Waves", text: "Send a 1-tap wave (+10 XP) to let someone know you're thinking of them." },
                { icon: "🔒", label: "Time Capsules", text: "Lock a letter, photo, or voice note until a future birthday or holiday — nobody can peek early!" },
                { icon: "🍲", label: "Recipes & Quotes", text: "Filter posts anytime to browse the family Recipe Book or Quote Wall." },
              ]}
            />
          </div>
          <button
            type="button"
            title="Open the monthly Family Gazette summary & weekly team leaderboard"
            onClick={openGazette}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#FFFBEB] border border-[#F59E0B]/50 text-[#78350F] text-xs font-extrabold flex items-center gap-1.5 shadow-sm hover:bg-[#FEF3C7] shrink-0"
          >
            <Newspaper className="w-4 h-4 text-[#B45309]" />
            Gazette
          </button>
        </div>

        {/* Host's Curated Library (Heirloom Books & Family Radio published from AI Studio) */}
        {publishedLibrary.length > 0 && (
          <section className="fqh-card p-3.5 space-y-2 border-[#FCD34D] bg-[#FFFBEB]">
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#92400E]">
              ✨ Special Family Editions
            </p>
            <div className="flex flex-wrap gap-2">
              {publishedLibrary.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOpenArtifact(item)}
                  className="min-h-[38px] px-3 rounded-xl bg-white border border-[#F59E0B]/40 text-xs font-extrabold text-[#231F1D] hover:bg-[#FEF3C7] transition"
                >
                  {item.artifactType === "family_radio" ? "📻" : "📖"} {item.title}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Loved Ones & 3D Ofrendas Strip */}
        <section className="rounded-2xl bg-[#2B1320] text-[#FEF3C7] border border-[#F59E0B]/50 p-3.5 space-y-2 shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#FCD34D]">
              🕯️ Loved Ones &amp; Digital Ofrendas
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveMem(null);
                setMemMode("create");
                setMemModalOpen(true);
              }}
              className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[#F59E0B] text-[#231F1D]"
            >
              + Honor Loved One
            </button>
          </div>
          {memorials.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {memorials.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveMem(m);
                    setMemMode("view");
                    setMemModalOpen(true);
                  }}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold shrink-0 border ${
                    m.remembranceGlow.isGlowing
                      ? "bg-[#F59E0B]/25 border-[#FEF08A] text-[#FEF08A]"
                      : "bg-[#451A2B] border-[#F59E0B]/40 text-white"
                  }`}
                >
                  {m.remembranceGlow.isGlowing ? "✨" : "🕯️"} {m.fullName}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Baby-Safe Privacy Lock Banner */}
        <Link
          href="/help#privacy"
          className="flex items-center justify-between gap-2 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-semibold text-[#14532D] hover:bg-[#D1FAE5] transition"
        >
          <span className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1E6B52] shrink-0" />
            <span>
              <strong>Private to {activeCircle?.name}:</strong> View-only photos • GPS stripped • Hidden from Google
            </span>
          </span>
          <span className="font-extrabold underline shrink-0">Safety →</span>
        </Link>

        {/* 1-Tap "Thinking of You" Wave Strip */}
        {activeCircle && (
          <section className="fqh-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#5C5550] flex items-center gap-1.5">
                <Hand className="w-4 h-4 text-[#C2410C]" />
                1-Tap &ldquo;Thinking of You&rdquo;
              </p>
              <button
                type="button"
                disabled={sendingWave}
                onClick={() => sendWave(null, activeCircle.name, "👋")}
                className="text-xs font-extrabold px-3 py-1.5 rounded-full bg-[#C2410C] text-white hover:bg-[#9A3412] transition disabled:opacity-50"
              >
                Wave to All 👋
              </button>
            </div>
            {otherWaveMembers.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {otherWaveMembers.map((m) => (
                  <button
                    key={m.userId}
                    type="button"
                    disabled={sendingWave}
                    onClick={() => sendWave(m.userId, m.displayName.split(" ")[0], "💛")}
                    className="flex flex-col items-center gap-1 shrink-0 min-w-[64px] rounded-2xl p-1.5 hover:bg-[#FBF9F5] transition"
                  >
                    <UserAvatar
                      displayName={m.displayName}
                      avatarUrl={m.avatarUrl}
                      avatarConfig={m.avatarConfig}
                      size="sm"
                      isSeniorVip={m.isSeniorVip}
                    />
                    <span className="text-[11px] font-bold text-[#231F1D] truncate max-w-[64px]">
                      {m.displayName.split(" ")[0]}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {waves.length > 0 && (
              <div className="rounded-xl bg-[#FBF9F5] border border-[#E6DDD0] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-[#231F1D]">
                  {waves[0].emoji} <strong>{waves[0].fromName.split(" ")[0]}</strong>{" "}
                  {waves[0].toName
                    ? `waved at ${waves[0].toName.split(" ")[0]}`
                    : "waved at everyone"}
                </span>
                {waves[0].fromUserId !== user?.id && (
                  <button
                    type="button"
                    onClick={() => sendWave(waves[0].fromUserId, waves[0].fromName.split(" ")[0], "👋")}
                    className="font-extrabold text-[#C2410C] underline shrink-0"
                  >
                    Wave back
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Daily Family Poll ("This or That") */}
        {poll && (
          <section className="fqh-card p-4 space-y-2.5 bg-[#FFFBEB] border-[#FCD34D]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#92400E]">
                ✨ Today&apos;s Family Poll • +15 XP
              </span>
              <span className="text-[11px] font-bold text-[#78350F]">
                {poll.totalVotes} {poll.totalVotes === 1 ? "vote" : "votes"}
              </span>
            </div>
            <p className="font-extrabold text-base text-[#231F1D]">{poll.question}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {poll.options.map((opt) => {
                const voters = poll.votes[opt.id] || [];
                const pct = poll.totalVotes > 0 ? Math.round((voters.length / poll.totalVotes) * 100) : 0;
                const picked = poll.myOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => votePoll(opt.id)}
                    className={`relative overflow-hidden min-h-[46px] rounded-xl border-2 px-3 py-2 text-left text-xs font-extrabold transition ${
                      picked
                        ? "bg-white border-[#C2410C] text-[#9A3412]"
                        : "bg-white border-[#E6DDD0] text-[#231F1D] hover:border-[#C2410C]/60"
                    }`}
                  >
                    {poll.myOptionId && (
                      <span
                        className="absolute inset-y-0 left-0 bg-[#FED7AA]/45 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    )}
                    <span className="relative flex items-center justify-between gap-1">
                      <span>
                        {opt.emoji} {opt.label}
                      </span>
                      {poll.myOptionId && <span>{pct}%</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            {poll.myOptionId && (
              <p className="text-[11px] font-semibold text-[#78350F]">
                {poll.options
                  .map((o) => {
                    const names = (poll.votes[o.id] || []).map((v) => v.displayName.split(" ")[0]);
                    return names.length ? `${o.emoji} ${names.join(", ")}` : null;
                  })
                  .filter(Boolean)
                  .join("  •  ")}
              </p>
            )}
          </section>
        )}

        {/* Quick Share Bar (4 rich types!) */}
        {activeCircle && !composerOpen && (
          <div className="fqh-card p-3.5 space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#5C5550]">
              Share to {activeCircle.name}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => openComposerFor("memory")}
                className="tap-target rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-[11px] py-2.5 px-1 flex flex-col items-center justify-center gap-1"
              >
                <Camera className="w-4 h-4" />
                Photo/Note
              </button>
              <button
                type="button"
                onClick={() => openComposerFor("quote")}
                className="tap-target rounded-2xl bg-[#FFF7ED] border border-[#FDBA74] text-[#9A3412] font-extrabold text-[11px] py-2.5 px-1 flex flex-col items-center justify-center gap-1"
              >
                <Quote className="w-4 h-4" />
                Quote Wall
              </button>
              <button
                type="button"
                onClick={() => openComposerFor("recipe")}
                className="tap-target rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#14532D] font-extrabold text-[11px] py-2.5 px-1 flex flex-col items-center justify-center gap-1"
              >
                <UtensilsCrossed className="w-4 h-4" />
                Recipe
              </button>
              <button
                type="button"
                onClick={() => openComposerFor("capsule")}
                className="tap-target rounded-2xl bg-[#231F1D] text-[#FCD34D] font-extrabold text-[11px] py-2.5 px-1 flex flex-col items-center justify-center gap-1"
              >
                <Clock className="w-4 h-4" />
                Capsule
              </button>
            </div>
          </div>
        )}

        {/* Upgraded 4-Tab Memory Composer */}
        {composerOpen && activeCircle && (
          <form onSubmit={submitMemory} className="fqh-card p-4 space-y-3 border-2 border-[#C2410C]/40">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-lg text-[#231F1D]">
                {composerKind === "quote"
                  ? "💬 Save to Quote Wall"
                  : composerKind === "recipe"
                  ? "🍲 Add Heirloom Recipe"
                  : composerKind === "capsule"
                  ? "⏳ Seal a Time Capsule"
                  : "📸 Add a Family Memory"}
              </h2>
              <button
                type="button"
                onClick={resetComposer}
                aria-label="Close composer"
                className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 bg-[#F3EDE2] p-1 rounded-xl text-[11px] font-extrabold">
              {(
                [
                  ["memory", "Memory"],
                  ["quote", "Quote"],
                  ["recipe", "Recipe"],
                  ["capsule", "Capsule"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setComposerKind(k)}
                  className={`min-h-[34px] rounded-lg transition ${
                    composerKind === k ? "bg-white text-[#231F1D] shadow-sm" : "text-[#5C5550]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {composerKind === "capsule" && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3 space-y-1.5">
                <label className="block text-xs font-extrabold text-[#78350F]">
                  Unlock Date (stays sealed &amp; hidden until this date!)
                </label>
                <input
                  type="date"
                  required
                  value={capsuleDate}
                  min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                  onChange={(e) => setCapsuleDate(e.target.value)}
                  className="w-full rounded-xl border border-[#FCD34D] bg-white px-3 py-2"
                />
              </div>
            )}

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                composerKind === "recipe"
                  ? "Recipe Name (e.g., Grandma's Apple Pie)"
                  : composerKind === "capsule"
                  ? "Letter Title (e.g., For Baby's 1st Birthday)"
                  : "Title (optional)"
              }
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
            />

            {composerKind === "quote" && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={quoteSpeaker}
                  onChange={(e) => setQuoteSpeaker(e.target.value)}
                  placeholder="Who said it?"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
                <input
                  type="text"
                  value={quoteYear}
                  onChange={(e) => setQuoteYear(e.target.value)}
                  placeholder="Year / Age (optional)"
                  className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
              </div>
            )}

            {composerKind === "recipe" ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={recipePrep}
                    onChange={(e) => setRecipePrep(e.target.value)}
                    placeholder="Prep/Bake (e.g. 45 min)"
                    className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5"
                  />
                  <input
                    type="text"
                    value={recipeServings}
                    onChange={(e) => setRecipeServings(e.target.value)}
                    placeholder="Servings (e.g. 6)"
                    className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5"
                  />
                </div>
                <textarea
                  rows={3}
                  value={recipeIngredients}
                  onChange={(e) => setRecipeIngredients(e.target.value)}
                  placeholder="Ingredients (one per line)..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
                <textarea
                  rows={3}
                  value={recipeSteps}
                  onChange={(e) => setRecipeSteps(e.target.value)}
                  placeholder="Steps (one per line)..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
                <textarea
                  rows={2}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Optional story behind this recipe..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
              </div>
            ) : (
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                autoCorrect="on"
                placeholder={
                  composerKind === "quote"
                    ? "Type the hilarious or sweet quote exactly as they said it..."
                    : composerKind === "capsule"
                    ? "Write a letter for your family to open in the future..."
                    : "Tell a story, joke, or check-in note..."
                }
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
              />
            )}

            {composerKind !== "quote" && (
              <>
                <ImageUploader
                  circleId={activeCircle.id}
                  multiple
                  maxFiles={6}
                  urls={photoUrls}
                  onChangeUrls={setPhotoUrls}
                  label="Add Photos (up to 6)"
                />
                {photoUrls.length > 0 && (
                  <label className="flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2.5 text-xs font-bold text-[#14532D] cursor-pointer">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-[#1E6B52]" />
                      Add &ldquo;Private • View Only&rdquo; baby-safe watermark overlay
                    </span>
                    <input
                      type="checkbox"
                      checked={babySafeWatermark}
                      onChange={(e) => setBabySafeWatermark(e.target.checked)}
                      className="w-5 h-5 accent-[#1E6B52]"
                    />
                  </label>
                )}
              </>
            )}

            <VoiceRecorder circleId={activeCircle.id} onUploaded={setAudioUrl} />

            <AudiencePicker
              value={audience}
              onChange={setAudience}
              groups={groups}
              members={waveMembers}
              currentUserId={user?.id}
            />

            <button
              type="submit"
              disabled={
                posting ||
                (composerKind !== "recipe" && !content.trim() && !audioUrl && photoUrls.length === 0)
              }
              className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-lg py-3 disabled:opacity-50"
            >
              {posting
                ? "Saving..."
                : composerKind === "capsule"
                ? "Seal Time Capsule (+95 XP)"
                : composerKind === "recipe"
                ? "Save Family Recipe (+85 XP)"
                : composerKind === "quote"
                ? "Pin to Quote Wall (+55 XP)"
                : "Post to The Vault"}
            </button>
          </form>
        )}

        {/* Smart Feed Sort Switcher + Filter Chips */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white border border-[#E6DDD0] p-0.5 text-xs font-extrabold shadow-sm">
              <button
                type="button"
                onClick={() => setSortMode("pulse")}
                className={`min-h-[34px] px-3 rounded-lg transition flex items-center gap-1 ${
                  sortMode === "pulse" ? "bg-[#C2410C] text-white" : "text-[#5C5550]"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                For You
              </button>
              <button
                type="button"
                onClick={() => setSortMode("latest")}
                className={`min-h-[34px] px-3 rounded-lg transition flex items-center gap-1 ${
                  sortMode === "latest" ? "bg-[#231F1D] text-white" : "text-[#5C5550]"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Latest
              </button>
            </div>
            <Link href="/help#feed" className="text-[11px] font-bold text-[#5C5550] underline">
              How ranking works
            </Link>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ["all", "All"],
                ["photos", "Photos"],
                ["audio", "Voice"],
                ["recipes", "Recipes"],
                ["quotes", "Quotes"],
                ["capsules", "Capsules"],
                ["landmarks", "Landmarks"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`min-h-[40px] rounded-full px-4 text-xs font-extrabold whitespace-nowrap shrink-0 transition ${
                  filter === id
                    ? "bg-[#231F1D] text-white"
                    : "bg-white border border-[#E6DDD0] text-[#231F1D]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Memory Rewind Throwback Card */}
        {throwback && sortMode === "pulse" && filter === "all" && (
          <div className="rounded-2xl bg-[#FFF7ED] border border-[#FDBA74] p-3.5 space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#9A3412] flex items-center gap-1">
              <History className="w-3.5 h-3.5" />
              Memory Rewind • From{" "}
              {new Date(throwback.createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </p>
            <p className="font-extrabold text-sm text-[#231F1D]">
              {throwback.title || throwback.contentText?.slice(0, 80) || "A favorite Vault story"}
            </p>
            <p className="text-xs text-[#5C5550]">Shared by {throwback.authorName}</p>
          </div>
        )}

        {loading && <p className="text-center py-8 text-[#5C5550]">Loading memories...</p>}

        {!loading && posts.length === 0 && (
          <div className="fqh-card p-6 text-center space-y-2">
            <p className="font-extrabold text-lg">Your Circle Vault is ready for its first story!</p>
            <p className="text-sm text-[#5C5550]">
              Tap any button above to share a photo, recipe, quote, or sealed time capsule.
            </p>
          </div>
        )}

        {/* Feed Cards */}
        <div className="space-y-4">
          {posts.map((post) => {
            const comments = post.reactions.filter(
              (r) => r.reactionType === "comment" || r.commentText || r.audioReplyUrl
            );
            const hasWatermark = Boolean(post.extraData?.babySafeWatermark);
            const recipeData = (post.extraData || {}) as {
              prepTime?: string;
              servings?: string;
              ingredients?: string[];
              steps?: string[];
              speaker?: string;
              year?: string;
            };

            return (
              <article key={post.id} className="fqh-card p-5 space-y-3">
                {/* Smart Pulse Reason Pill */}
                {sortMode === "pulse" && post.pulseReason && (
                  <span className="inline-block text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FBF9F5] border border-[#E6DDD0] text-[#5C5550]">
                    {post.pulseReason}
                  </span>
                )}

                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      displayName={post.authorName}
                      avatarUrl={post.authorAvatarUrl}
                      avatarConfig={post.authorAvatarConfig}
                      size="sm"
                      isSeniorVip={post.isSeniorVip}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base truncate text-[#231F1D]">
                          {post.authorName}
                        </span>
                        {post.isSeniorVip && (
                          <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/40">
                            ★ VIP
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#5C5550]">
                        {post.authorRelationship} •{" "}
                        {new Date(post.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                  {post.isPinnedLandmark && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-[#FEF3C7] text-[#78350F] px-2.5 py-1 rounded-full shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      {post.landmarkYear || "Landmark"}
                    </span>
                  )}
                  {post.postKind === "recipe" && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-[#ECFDF5] text-[#14532D] px-2.5 py-1 rounded-full shrink-0">
                      <UtensilsCrossed className="w-3.5 h-3.5" /> Recipe
                    </span>
                  )}
                  {post.postKind === "quote" && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-[#FFF7ED] text-[#9A3412] px-2.5 py-1 rounded-full shrink-0">
                      <Quote className="w-3.5 h-3.5" /> Quote
                    </span>
                  )}
                  {(post as VaultPost & { visibilityLabel?: string | null }).visibilityLabel && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-[#ECFDF5] text-[#14532D] border border-[#A7F3D0] px-2 py-0.5 rounded-full shrink-0">
                      <Lock className="w-3 h-3" />
                      {(post as VaultPost & { visibilityLabel?: string | null }).visibilityLabel}
                    </span>
                  )}
                </div>

                {/* SEALED TIME CAPSULE */}
                {post.isSealed ? (
                  <div className="rounded-2xl bg-[#231F1D] text-white p-5 text-center space-y-2 border border-[#4A423D]">
                    <div className="w-12 h-12 rounded-full bg-[#F59E0B]/20 border border-[#FCD34D] text-[#FCD34D] flex items-center justify-center mx-auto">
                      <Lock className="w-6 h-6" />
                    </div>
                    <h2 className="text-lg font-extrabold">
                      {post.title || "Sealed Family Time Capsule"}
                    </h2>
                    <p className="text-xs text-[#D6CEC8]">
                      Locked securely on the server until{" "}
                      <strong className="text-[#FCD34D]">
                        {post.unlockAt
                          ? new Date(post.unlockAt).toLocaleDateString(undefined, {
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "future date"}
                      </strong>
                      .
                    </p>
                  </div>
                ) : (
                  <>
                    {post.title && (
                      <h2 className="text-xl font-extrabold leading-snug text-[#231F1D]">
                        {post.title}
                      </h2>
                    )}

                    {/* QUOTE WALL CARD */}
                    {post.postKind === "quote" ? (
                      <blockquote className="rounded-2xl bg-[#FFF7ED] border-l-4 border-[#C2410C] p-4 space-y-1.5">
                        <p className="text-lg font-bold italic text-[#231F1D] leading-relaxed">
                          &ldquo;{post.contentText}&rdquo;
                        </p>
                        <footer className="text-xs font-extrabold text-[#9A3412]">
                          — {recipeData.speaker || post.authorName}
                          {recipeData.year ? ` (${recipeData.year})` : ""}
                        </footer>
                      </blockquote>
                    ) : (
                      post.contentText && (
                        <p className="text-base whitespace-pre-line leading-relaxed text-[#231F1D]">
                          {post.contentText}
                        </p>
                      )
                    )}

                    {/* HEIRLOOM RECIPE DETAILS */}
                    {post.postKind === "recipe" && (
                      <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-4 space-y-3 text-sm">
                        {(recipeData.prepTime || recipeData.servings) && (
                          <div className="flex flex-wrap gap-2 text-xs font-extrabold text-[#14532D]">
                            {recipeData.prepTime && (
                              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0]">
                                ⏱ {recipeData.prepTime}
                              </span>
                            )}
                            {recipeData.servings && (
                              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0]">
                                🍽 Serves {recipeData.servings}
                              </span>
                            )}
                          </div>
                        )}
                        {Array.isArray(recipeData.ingredients) && recipeData.ingredients.length > 0 && (
                          <div>
                            <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1">
                              Ingredients
                            </p>
                            <ul className="list-disc list-inside space-y-0.5 text-[#231F1D]">
                              {recipeData.ingredients.map((ing, i) => (
                                <li key={i}>{ing}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {Array.isArray(recipeData.steps) && recipeData.steps.length > 0 && (
                          <div>
                            <p className="text-xs font-extrabold uppercase text-[#5C5550] mb-1">
                              Steps
                            </p>
                            <ol className="list-decimal list-inside space-y-1 text-[#231F1D]">
                              {recipeData.steps.map((st, i) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    )}

                    {/* PROTECTED VIEW-ONLY PHOTOS */}
                    {post.mediaUrls.length > 0 && (
                      <div
                        className={`grid gap-2 ${
                          post.mediaUrls.length === 1 ? "grid-cols-1" : "grid-cols-2"
                        }`}
                      >
                        {post.mediaUrls.map((url, idx) => (
                          <ProtectedPhoto
                            key={idx}
                            src={url}
                            alt={post.title || `Family photo ${idx + 1}`}
                            showWatermark={hasWatermark}
                            viewerName={user?.displayName}
                            circleName={activeCircle?.name}
                            wrapperClassName="w-full rounded-2xl bg-[#F3EDE2] border border-[#E6DDD0] cursor-pointer"
                            className={`w-full object-cover ${
                              post.mediaUrls.length === 1 ? "max-h-80" : "aspect-square"
                            }`}
                            onClick={() => {
                              setLightboxUrl(url);
                              setLightboxWatermark(hasWatermark);
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {post.audioUrl && (
                      <div className="flex items-center gap-2 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
                        <Volume2 className="w-5 h-5 text-[#C2410C] shrink-0" />
                        <audio controls src={post.audioUrl} className="w-full" />
                      </div>
                    )}

                    {/* Warm Emotive Buttons */}
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6DDD0]">
                      {EMOTIONS.map(({ type, label, icon: Icon, activeClass }) => {
                        const mine = post.reactions.some(
                          (r) =>
                            r.reactionType === type &&
                            !r.commentText &&
                            !r.audioReplyUrl &&
                            r.userId === user?.id
                        );
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => toggleEmotion(post.id, type)}
                            className={`tap-target rounded-full border px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 transition ${
                              mine ? activeClass : "bg-[#FBF9F5] border-[#E6DDD0] text-[#231F1D]"
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setReplyOpenFor(replyOpenFor === post.id ? null : post.id);
                          setReplyText("");
                          setReplyAudioUrl(null);
                        }}
                        className="tap-target rounded-full border border-[#E6DDD0] bg-white px-3.5 py-2 text-sm font-bold flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Reply
                      </button>
                    </div>

                    {post.reactions.some(
                      (r) => r.reactionType !== "comment" && !r.commentText && !r.audioReplyUrl
                    ) && (
                      <p className="text-xs font-semibold text-[#5C5550]">
                        Warmth from{" "}
                        {Array.from(
                          new Set(
                            post.reactions
                              .filter(
                                (r) => r.reactionType !== "comment" && !r.commentText && !r.audioReplyUrl
                              )
                              .map((r) => r.displayName)
                          )
                        ).join(", ")}
                      </p>
                    )}

                    {/* Inline Replies */}
                    {comments.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {comments.map((c) => (
                          <div key={c.id} className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 text-sm space-y-1.5">
                            <div className="flex items-center gap-2">
                              <UserAvatar
                                displayName={c.displayName}
                                avatarUrl={c.avatarUrl}
                                avatarConfig={c.avatarConfig}
                                size="xs"
                              />
                              <p className="font-bold">
                                {c.displayName}{" "}
                                <span className="font-normal text-[#5C5550]">
                                  • {c.relationshipLabel}
                                </span>
                              </p>
                            </div>
                            {c.commentText && <p>{c.commentText}</p>}
                            {c.audioReplyUrl && (
                              <audio controls src={c.audioReplyUrl} className="w-full" />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {replyOpenFor === post.id && activeCircle && (
                      <div className="space-y-2.5 pt-2">
                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write a warm note or dictate..."
                          className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
                        />
                        <VoiceRecorder
                          circleId={activeCircle.id}
                          onUploaded={setReplyAudioUrl}
                          label="Record Voice Reply"
                        />
                        <button
                          type="button"
                          disabled={!replyText.trim() && !replyAudioUrl}
                          onClick={() => sendReply(post.id)}
                          className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Send className="w-4 h-4" />
                          Send Reply
                        </button>
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>

      {/* Protected Fullscreen Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen protected family photo"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[150] bg-[#181513]/95 flex flex-col items-center justify-center p-4 gap-3"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo"
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 z-30"
          >
            <X className="w-6 h-6" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="max-w-full max-h-[82dvh] rounded-2xl overflow-hidden shadow-2xl">
            <ProtectedPhoto
              src={lightboxUrl}
              alt="Full screen private family memory"
              showWatermark={lightboxWatermark}
              viewerName={user?.displayName}
              circleName={activeCircle?.name}
              className="max-w-full max-h-[82dvh] object-contain"
            />
          </div>
          <p className="text-xs font-semibold text-[#D6CEC8] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#6EE7B7]" />
            Protected Family View — right-click &amp; download disabled
          </p>
        </div>
      )}

      {/* Monthly Family Gazette Modal */}
      {gazetteOpen && (
        <div className="fixed inset-0 z-[130] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-[#231F1D] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border-2 border-[#E6DDD0] shadow-2xl safe-pb">
            <div className="flex items-start justify-between gap-2 border-b border-[#E6DDD0] pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309]">
                  🗞️ The Family Gazette
                </p>
                <h2 className="text-2xl font-extrabold">
                  {gazette?.monthLabel || "Monthly Recap"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGazetteOpen(false)}
                className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!gazette ? (
              <p className="py-8 text-center text-[#5C5550]">Printing this month&apos;s edition...</p>
            ) : (
              <div className="space-y-4">
                {gazette.editorial && gazette.editorial.headline && (
                  <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-4 space-y-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#92400E]">
                      Front Page Column
                    </p>
                    <h3 className="text-lg font-extrabold font-serif text-[#231F1D]">
                      {gazette.editorial.headline}
                    </h3>
                    {gazette.editorial.leadParagraph && (
                      <p className="text-sm font-semibold text-[#231F1D]">
                        {gazette.editorial.leadParagraph}
                      </p>
                    )}
                    {Array.isArray(gazette.editorial.bodyParagraphs) &&
                      gazette.editorial.bodyParagraphs.map((bp, i) => (
                        <p key={i} className="text-xs text-[#5C5550] leading-relaxed">
                          {bp}
                        </p>
                      ))}
                    {gazette.editorial.closingToast && (
                      <p className="text-xs italic font-bold text-[#78350F]">
                        {gazette.editorial.closingToast}
                      </p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
                    <p className="text-2xl font-extrabold text-[#C2410C]">{gazette.stats.memories}</p>
                    <p className="text-[11px] font-bold text-[#5C5550]">Memories</p>
                  </div>
                  <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
                    <p className="text-2xl font-extrabold text-[#1E6B52]">{gazette.stats.photos}</p>
                    <p className="text-[11px] font-bold text-[#5C5550]">Photos</p>
                  </div>
                  <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3">
                    <p className="text-2xl font-extrabold text-[#B45309]">{gazette.stats.monthXp}</p>
                    <p className="text-[11px] font-bold text-[#5C5550]">Family XP</p>
                  </div>
                </div>

                {gazette.highlights.featuredQuote && (
                  <blockquote className="rounded-2xl bg-[#FFF7ED] border-l-4 border-[#C2410C] p-3.5 text-sm">
                    <p className="font-bold italic">&ldquo;{gazette.highlights.featuredQuote.text}&rdquo;</p>
                    <footer className="text-xs font-extrabold text-[#9A3412] mt-1">
                      — {gazette.highlights.featuredQuote.speaker}
                    </footer>
                  </blockquote>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                    <p className="font-extrabold text-[#14532D]">🎙️ Voice Notes: {gazette.stats.voiceNotes}</p>
                    <p className="font-extrabold text-[#14532D]">🍲 Recipes: {gazette.stats.recipes}</p>
                    <p className="font-extrabold text-[#14532D]">⏳ Capsules: {gazette.stats.capsules}</p>
                  </div>
                  <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3 space-y-1">
                    <p className="font-extrabold text-[#78350F]">
                      Top Storyteller:{" "}
                      {gazette.highlights.topStoryteller?.name.split(" ")[0] || "—"}
                    </p>
                    <p className="font-extrabold text-[#78350F]">
                      Arcade Champ:{" "}
                      {gazette.highlights.topGamer?.name.split(" ")[0] || "—"}
                    </p>
                    <p className="font-extrabold text-[#78350F]">
                      Waves Sent: {gazette.stats.waves}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-[#B45309]" />
                    Friendly Weekly Leaderboard
                  </h3>
                  {gazette.weeklyLeaderboard.map((m, idx) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FBF9F5] border border-[#E6DDD0] px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-extrabold text-[#C2410C] w-5">#{idx + 1}</span>
                        <UserAvatar
                          displayName={m.displayName}
                          avatarUrl={m.avatarUrl}
                          avatarConfig={m.avatarConfig}
                          size="xs"
                        />
                        <span className="font-bold truncate">{m.displayName}</span>
                      </div>
                      <span className="font-extrabold text-[#1E6B52] shrink-0">
                        {m.weekXp} XP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Published Heirloom Book / Family Radio Reader Modal */}
      {openArtifact && (
        <div className="fixed inset-0 z-[135] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-[#231F1D] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border-2 border-[#E6DDD0] shadow-2xl safe-pb">
            <div className="flex items-start justify-between gap-2 border-b border-[#E6DDD0] pb-3">
              <h2 className="text-xl font-extrabold font-serif">{openArtifact.title}</h2>
              <button
                type="button"
                onClick={() => setOpenArtifact(null)}
                className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {openArtifact.artifactType === "heirloom_book" && (
              <div className="space-y-4">
                <p className="text-sm italic text-[#5C5550]">
                  {String(openArtifact.payload.dedication || "")}
                </p>
                {((openArtifact.payload.chapters as Array<{
                  title: string;
                  subtitle: string;
                  narrative: string;
                  pullQuote: string;
                }>) || []).map((ch, idx) => (
                  <div key={idx} className="space-y-1.5 border-b border-[#E6DDD0] last:border-0 pb-3">
                    <h3 className="font-extrabold text-[#9A3412]">{ch.title}</h3>
                    <p className="text-sm whitespace-pre-line leading-relaxed">{ch.narrative}</p>
                    {ch.pullQuote && (
                      <blockquote className="border-l-4 border-[#C2410C] pl-3 italic text-xs font-semibold">
                        &ldquo;{ch.pullQuote}&rdquo;
                      </blockquote>
                    )}
                  </div>
                ))}
              </div>
            )}
            {openArtifact.artifactType === "family_radio" && (
              <div className="space-y-3">
                <p className="text-xs italic text-[#5C5550]">
                  {String(openArtifact.payload.introScript || "")}
                </p>
                {((openArtifact.payload.segments as Array<{
                  id: string;
                  authorName: string;
                  hostLine: string;
                  audioUrl: string;
                }>) || []).map((seg, idx) => (
                  <div key={seg.id || idx} className="rounded-xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 space-y-1.5">
                    <p className="text-xs font-extrabold text-[#9A3412]">
                      Track {idx + 1} • {seg.authorName}
                    </p>
                    <p className="text-xs text-[#5C5550]">{seg.hostLine}</p>
                    <audio controls src={seg.audioUrl} className="w-full" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <MemorialModal
        open={memModalOpen}
        mode={memMode}
        memorial={activeMem}
        allMemorials={memorials}
        isHost={activeCircle?.role === "owner" || activeCircle?.role === "admin"}
        onClose={() => setMemModalOpen(false)}
        onUpdated={loadExtras}
        onSelectExisting={(id) => {
          const found = memorials.find((m) => m.id === id);
          if (found) {
            setActiveMem(found);
            setMemMode("view");
          }
        }}
      />
    </AppShell>
  );
}
