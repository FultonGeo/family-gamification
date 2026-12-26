"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Heart,
  Laugh,
  Sparkles,
  Volume2,
  Star,
  Send,
  MessageCircle,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { ImageUploader } from "@/components/ImageUploader";
import type { VaultPost } from "@/lib/types";

const EMOTIONS = [
  { type: "heart" as const, label: "Heart", icon: Heart, activeClass: "bg-rose-100 border-rose-400 text-rose-800" },
  { type: "laugh" as const, label: "Laugh", icon: Laugh, activeClass: "bg-amber-100 border-amber-400 text-amber-900" },
  { type: "hug" as const, label: "Hug", icon: Sparkles, activeClass: "bg-emerald-100 border-emerald-400 text-emerald-900" },
];

export default function VaultFeedPage() {
  const { activeCircle, user, showToast, refreshSession } = useApp();
  const [posts, setPosts] = useState<VaultPost[]>([]);
  const [filter, setFilter] = useState<"all" | "audio" | "landmarks" | "quests">("all");
  const [loading, setLoading] = useState(true);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  // Reply state
  const [replyOpenFor, setReplyOpenFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyAudioUrl, setReplyAudioUrl] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!activeCircle) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/posts?circleId=${encodeURIComponent(activeCircle.id)}&filter=${filter}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setPosts(data.posts || []);
    } finally {
      setLoading(false);
    }
  }, [activeCircle, filter]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const submitMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || (!content.trim() && !audioUrl && !photoUrl)) return;
    setPosting(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          title: title.trim() || undefined,
          contentText: content.trim() || undefined,
          audioUrl: audioUrl || undefined,
          mediaUrls: photoUrl ? [photoUrl] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not share memory");
      showToast(`Shared to The Vault! +${data.xp?.awarded || 50} XP`);
      setTitle("");
      setContent("");
      setAudioUrl(null);
      setPhotoUrl(null);
      setComposerOpen(false);
      await loadFeed();
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not share memory");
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

  return (
    <AppShell hintText="Everything here is in plain chronological order — no algorithms. Leave a Heart, Hug, or quick voice reply on any story!">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold">The Vault</h1>
            <p className="text-sm text-[#57534E]">Chronological family memories</p>
          </div>
          <button
            onClick={() => setComposerOpen((v) => !v)}
            className="tap-target rounded-2xl bg-[#D97706] text-white font-extrabold px-4 py-2.5 flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-5 h-5" />
            Share
          </button>
        </div>

        {/* Quick Memory Composer */}
        {composerOpen && activeCircle && (
          <form onSubmit={submitMemory} className="fqh-card p-4 space-y-3 border-amber-400">
            <h2 className="font-extrabold text-lg">Add a Family Memory</h2>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional)"
              className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              autoCorrect="on"
              placeholder="Tell a story, joke, or check-in note..."
              className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
            />
            <VoiceRecorder circleId={activeCircle.id} onUploaded={setAudioUrl} />
            <ImageUploader circleId={activeCircle.id} onUploaded={setPhotoUrl} />
            <button
              type="submit"
              disabled={posting || (!content.trim() && !audioUrl && !photoUrl)}
              className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold text-lg py-3 disabled:opacity-50"
            >
              {posting ? "Saving..." : "Post to The Vault"}
            </button>
          </form>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["audio", "Voice Notes"],
              ["landmarks", "Landmarks"],
              ["quests", "Quest Cards"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`tap-target rounded-full px-4 text-sm font-bold transition ${
                filter === id
                  ? "bg-[#0B1221] text-amber-300"
                  : "bg-white border border-[#E4D8C8] text-[#1C1917]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && <p className="text-center py-8 text-[#57534E]">Loading memories...</p>}

        {!loading && posts.length === 0 && (
          <div className="fqh-card p-6 text-center space-y-2">
            <p className="font-bold text-lg">Your Circle Vault is ready for its first story!</p>
            <p className="text-sm text-[#57534E]">
              Tap &ldquo;Share&rdquo; above to record a quick hello or post a favorite photo.
            </p>
          </div>
        )}

        {/* Strictly Chronological Cards — No Numeric Like Counts */}
        <div className="space-y-4">
          {posts.map((post) => {
            const comments = post.reactions.filter(
              (r) => r.reactionType === "comment" || r.commentText || r.audioReplyUrl
            );
            return (
              <article key={post.id} className="fqh-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base">{post.authorName}</span>
                      {post.isSeniorVip && (
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950">
                          ★ VIP
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#57534E]">
                      {post.authorRelationship} •{" "}
                      {new Date(post.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  {post.isPinnedLandmark && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      {post.landmarkYear || "Landmark"}
                    </span>
                  )}
                </div>

                {post.title && <h2 className="text-xl font-extrabold leading-snug">{post.title}</h2>}
                {post.contentText && (
                  <p className="text-base whitespace-pre-line leading-relaxed">{post.contentText}</p>
                )}

                {post.mediaUrls.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {post.mediaUrls.map((url, idx) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={idx}
                        src={url}
                        alt={post.title || "Family photo"}
                        className="w-full rounded-2xl object-cover max-h-80"
                      />
                    ))}
                  </div>
                )}

                {post.audioUrl && (
                  <div className="flex items-center gap-2 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-3">
                    <Volume2 className="w-5 h-5 text-amber-700 shrink-0" />
                    <audio controls src={post.audioUrl} className="w-full" />
                  </div>
                )}

                {/* Warm Emotive Buttons (no global counts!) */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E4D8C8]">
                  {EMOTIONS.map(({ type, label, icon: Icon, activeClass }) => {
                    const who = post.reactions
                      .filter((r) => r.reactionType === type && !r.commentText && !r.audioReplyUrl)
                      .map((r) => r.displayName);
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
                        title={who.length ? `From: ${who.join(", ")}` : label}
                        className={`tap-target rounded-full border px-3.5 py-2 text-sm font-bold flex items-center gap-1.5 transition ${
                          mine ? activeClass : "bg-[#F5EFE6] border-[#E4D8C8] text-[#1C1917]"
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
                    className="tap-target rounded-full border border-[#E4D8C8] bg-white px-3.5 py-2 text-sm font-bold flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Reply
                  </button>
                </div>

                {/* Emotive Attribution Names (Warm human names instead of vanity numbers) */}
                {post.reactions.some((r) => r.reactionType !== "comment" && !r.commentText && !r.audioReplyUrl) && (
                  <p className="text-xs font-semibold text-[#57534E]">
                    Warmth from{" "}
                    {Array.from(
                      new Set(
                        post.reactions
                          .filter((r) => r.reactionType !== "comment" && !r.commentText && !r.audioReplyUrl)
                          .map((r) => r.displayName)
                      )
                    ).join(", ")}
                  </p>
                )}

                {/* Inline Replies */}
                {comments.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {comments.map((c) => (
                      <div key={c.id} className="rounded-2xl bg-[#F5EFE6] p-3 text-sm space-y-1.5">
                        <p className="font-bold">
                          {c.displayName}{" "}
                          <span className="font-normal text-[#57534E]">• {c.relationshipLabel}</span>
                        </p>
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
                      className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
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
                      className="tap-target w-full rounded-xl bg-[#0B1221] text-amber-300 font-bold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      Send Reply
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
