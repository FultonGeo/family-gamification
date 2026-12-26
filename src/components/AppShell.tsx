"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Map as MapIcon,
  ScrollText,
  BookHeart,
  Users,
  ShieldCheck,
  Volume2,
  Flame,
  Sparkles,
  LogOut,
} from "lucide-react";
import { useApp } from "./AppContext";
import { IosInstallModal } from "./IosInstallModal";

const TABS = [
  { href: "/", label: "World Map", icon: MapIcon },
  { href: "/quests", label: "Quest Log", icon: ScrollText },
  { href: "/vault", label: "The Vault", icon: BookHeart },
  { href: "/circles", label: "Circles", icon: Users },
];

export function AppShell({
  children,
  hintText,
  fullBleed = false,
}: {
  children: React.ReactNode;
  hintText?: string;
  fullBleed?: boolean;
}) {
  const pathname = usePathname();
  const {
    user,
    circles,
    activeCircle,
    setActiveCircleId,
    loading,
    showIosGuide,
    setShowIosGuide,
    refreshSession,
    showToast,
    logout,
  } = useApp();

  // First-time user onboarding state (when circles.length === 0)
  const [displayName, setDisplayName] = useState("");
  const [circleName, setCircleName] = useState("");
  const [circleType, setCircleType] = useState("primary_household");
  const [relationshipLabel, setRelationshipLabel] = useState("Circle Host");
  const [cityLabel, setCityLabel] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const speakHint = () => {
    if (!hintText || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(hintText);
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  const handleCreateFirstCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!circleName.trim()) return;
    setSubmitting(true);
    setOnboardingError(null);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: circleName.trim(),
          circleType,
          relationshipLabel: relationshipLabel.trim() || "Circle Host",
          displayName: displayName.trim() || undefined,
          cityLabel: cityLabel.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create Circle.");
      await refreshSession();
      setActiveCircleId(data.circle.id);
      showToast(`Created "${data.circle.name}" with 3 starter quests!`);
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : "Could not create Circle.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setSubmitting(true);
    setOnboardingError(null);
    try {
      const cleaned = inviteCode.trim().split("/join/").pop()?.trim() || inviteCode.trim();
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken: cleaned,
          relationshipLabel: relationshipLabel.trim() || "Family Member",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invite code not found.");
      await refreshSession();
      setActiveCircleId(data.circleId);
      showToast(`Joined "${data.circleName}"!`);
    } catch (err) {
      setOnboardingError(err instanceof Error ? err.message : "Could not join Circle.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F5EFE6] p-6">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-[#0B1221] text-amber-400 flex items-center justify-center mx-auto shadow-lg">
            <Sparkles className="w-8 h-8" />
          </div>
          <p className="text-lg font-semibold text-[#1C1917]">Opening Family Quest Hub...</p>
        </div>
      </div>
    );
  }

  // Warm first-time onboarding for real users who haven't joined/created a Circle yet
  if (circles.length === 0) {
    return (
      <div className="min-h-dvh bg-[#F5EFE6] text-[#1C1917] px-5 py-8 safe-pt safe-pb flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto space-y-5">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-[#0B1221] text-amber-400 flex items-center justify-center mx-auto shadow-lg border-2 border-amber-400/50">
              <Sparkles className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-extrabold">Welcome — Create Your First Family Circle</h1>
            <p className="text-sm text-[#57534E]">
              Signed in as <strong>{user.email}</strong>. Start a private family hub in seconds — we&apos;ll load 3 starter quests automatically.
            </p>
          </div>

          <form onSubmit={handleCreateFirstCircle} className="fqh-card p-5 space-y-3.5">
            <div>
              <label className="block text-sm font-bold mb-1">Your Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={user.displayName}
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3.5 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Circle Name</label>
              <input
                type="text"
                required
                value={circleName}
                onChange={(e) => setCircleName(e.target.value)}
                placeholder="e.g., The Fulton Family"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3.5 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Circle Type</label>
              <select
                value={circleType}
                onChange={(e) => setCircleType(e.target.value)}
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3.5 py-2.5 min-h-[48px]"
              >
                <option value="primary_household">Primary Household</option>
                <option value="siblings_and_dad">Siblings &amp; Dad</option>
                <option value="extended_cousins">Extended Cousins</option>
                <option value="close_friends">Close Friends</option>
                <option value="all_hands_milestone">All-Hands Milestone Events</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Your Relationship Label</label>
              <input
                type="text"
                value={relationshipLabel}
                onChange={(e) => setRelationshipLabel(e.target.value)}
                placeholder="e.g., Host, Dad, Daughter"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3.5 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Home City (Optional)</label>
              <input
                type="text"
                value={cityLabel}
                onChange={(e) => setCityLabel(e.target.value)}
                placeholder="e.g., Columbus, OH"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3.5 py-2.5"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !circleName.trim()}
              className="tap-target w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-lg py-3 disabled:opacity-50"
            >
              {submitting ? "Creating Circle..." : "Create My Family Circle"}
            </button>
          </form>

          <form onSubmit={handleJoinByCode} className="fqh-card p-5 space-y-3">
            <h2 className="text-base font-extrabold">Already have an invite code or link?</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Paste invite code or link"
                className="flex-1 rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={submitting || !inviteCode.trim()}
                className="tap-target rounded-xl bg-[#0B1221] text-amber-300 font-bold px-4 disabled:opacity-50"
              >
                Join
              </button>
            </div>
            {onboardingError && (
              <p className="text-sm font-semibold text-[#9A3412]">{onboardingError}</p>
            )}
          </form>

          <button
            type="button"
            onClick={logout}
            className="tap-target w-full rounded-2xl bg-white border border-[#E4D8C8] text-[#57534E] font-bold py-2.5 flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
        <IosInstallModal open={showIosGuide} onClose={() => setShowIosGuide(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F5EFE6] text-[#1C1917]">
      {/* Persistent Top Circle Bar with Safe Area Inset */}
      <header className="sticky top-0 z-40 bg-[#0B1221] text-[#FDFBF7] border-b border-amber-500/25 safe-pt px-3 pb-2.5 shadow-md">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            {circles.length > 1 ? (
              <select
                aria-label="Active family Circle"
                value={activeCircle?.id || ""}
                onChange={(e) => setActiveCircleId(e.target.value)}
                className="bg-[#131F36] text-amber-100 border border-amber-400/40 rounded-xl px-3 py-2 font-bold min-h-[44px] max-w-[200px] truncate"
              >
                {circles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-bold text-base truncate text-amber-100">
                {activeCircle?.name || "Family Quest Hub"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeCircle && (
              <div
                title="Weekly Streak & Shields"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#131F36] border border-amber-500/30 text-xs font-bold text-amber-200"
              >
                <Flame className="w-4 h-4 text-amber-400" />
                <span>{activeCircle.streakWeeks}w</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400 ml-1" />
                <span>{activeCircle.streakShields}</span>
              </div>
            )}
            <span className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl bg-amber-500 text-[#0B1221] text-xs font-extrabold">
              {user.xp} XP
            </span>
          </div>
        </div>
      </header>

      {/* Senior / VIP Friendly Audio Hint Strip */}
      {user.accessibilityPrefs.audioHints && hintText && (
        <div className="bg-amber-100 border-b border-amber-300 px-4 py-2.5 z-30">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <button
              onClick={speakHint}
              className="tap-target shrink-0 px-3 rounded-xl bg-amber-500 text-[#0B1221] font-bold flex items-center gap-1.5 text-sm shadow-sm"
              aria-label="Read helpful tip aloud"
            >
              <Volume2 className="w-5 h-5" />
              Listen
            </button>
            <p className="text-sm font-medium text-[#1C1917] leading-snug">{hintText}</p>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main
        className={
          fullBleed
            ? "flex-1 relative min-h-0 flex flex-col"
            : "flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-28"
        }
      >
        {children}
      </main>

      {/* Persistent 4-Tab Thumb Navigation Bar */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-50 bg-[#0B1221]/95 backdrop-blur-md border-t border-amber-500/25 safe-pb"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-4 gap-1 px-2 pt-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`tap-target flex flex-col items-center justify-center rounded-2xl py-1.5 px-1 transition ${
                  active
                    ? "bg-amber-500 text-[#0B1221] font-extrabold shadow-sm"
                    : "text-slate-300 hover:text-white font-semibold"
                }`}
              >
                <Icon className="w-6 h-6 mb-0.5" />
                <span className="text-[12px] leading-none">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <IosInstallModal open={showIosGuide} onClose={() => setShowIosGuide(false)} />
    </div>
  );
}
