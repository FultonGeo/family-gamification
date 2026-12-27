"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Map as MapIcon,
  ScrollText,
  Gamepad2,
  BookHeart,
  Users,
  ShieldCheck,
  Volume2,
  Flame,
  Sparkles,
  LogOut,
  HelpCircle,
  Settings,
} from "lucide-react";
import { useApp } from "./AppContext";
import { IosInstallModal } from "./IosInstallModal";
import { UserAvatar } from "./UserAvatar";
import { ProfileSettingsModal } from "./ProfileSettingsModal";
import { PushPromptBanner } from "./PushPromptBanner";
import { HouseholdInviteBanner } from "./HouseholdInviteBanner";
import { WelcomeTour } from "./WelcomeTour";
import { looksLikeEmailName, RELATIONSHIP_GROUPS } from "@/lib/relationships";

const TABS = [
  { href: "/", label: "Map", icon: MapIcon, tip: "Vice 3D Map, personal 3D houses, Real-Place Drops & Geo-Radar" },
  { href: "/quests", label: "Quests", icon: ScrollText, tip: "Weekly family story prompts, bounties & hunts" },
  { href: "/games", label: "Games", icon: Gamepad2, tip: "Daily Wordle, Connections, Memory Match & 6 family games" },
  { href: "/vault", label: "Vault", icon: BookHeart, tip: "Private feed, baby-safe photos, recipes, quotes & capsules" },
  { href: "/circles", label: "Circles", icon: Users, tip: "Members, personal nicknames, invites, badges & settings" },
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
    pendingCircles,
    activeCircle,
    setActiveCircleId,
    loading,
    showIosGuide,
    setShowIosGuide,
    gamesTurnCount,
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
  const [profileOpen, setProfileOpen] = useState(false);
  const [nameBannerDismissed, setNameBannerDismissed] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Auto-start walkthrough once per user after they have a Circle (and install modal is closed)
  useEffect(() => {
    if (typeof window === "undefined" || !user) return;
    if (circles.length === 0 || showIosGuide) return;
    if (navigator.webdriver) return;
    try {
      if (window.localStorage.getItem(`fqh_tour_done_${user.id}`) !== "1") {
        setTourOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [user, circles.length, showIosGuide]);

  // Allow replaying the walkthrough from Help & Privacy
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStartTour = () => setTourOpen(true);
    window.addEventListener("fqh:start-tour", handleStartTour);
    return () => window.removeEventListener("fqh:start-tour", handleStartTour);
  }, []);

  const closeTour = () => {
    if (typeof window !== "undefined" && user) {
      try {
        window.localStorage.setItem(`fqh_tour_done_${user.id}`, "1");
      } catch {
        // Ignore storage errors
      }
    }
    setTourOpen(false);
  };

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
      <div className="min-h-dvh flex items-center justify-center bg-[#FBF9F5] p-6">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-[#FFF7ED] border-2 border-[#FDBA74] text-[#C2410C] flex items-center justify-center mx-auto shadow-sm">
            <Sparkles className="w-8 h-8" />
          </div>
          <p className="text-lg font-bold text-[#231F1D]">Opening Family Quest Hub...</p>
        </div>
      </div>
    );
  }

  // Warm Waiting Room for newcomers awaiting Host approval — ZERO Circle data exposed!
  if (circles.length === 0 && pendingCircles.length > 0) {
    return (
      <div className="min-h-dvh bg-[#FBF9F5] text-[#231F1D] px-5 py-10 safe-pt safe-pb flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto fqh-card p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] text-[#B45309] flex items-center justify-center mx-auto text-3xl">
            🛡️
          </div>
          <h1 className="text-2xl font-extrabold">Waiting for Host Approval</h1>
          <p className="text-sm text-[#5C5550] leading-relaxed">
            Your request to join{" "}
            <strong className="text-[#231F1D]">
              {pendingCircles.map((c) => c.name).join(", ")}
            </strong>{" "}
            is safely in the family lobby. For everyone&apos;s privacy (especially baby photos and addresses), the host approves every new member before anything unlocks.
          </p>
          <button
            type="button"
            onClick={() => refreshSession()}
            className="tap-target w-full rounded-2xl bg-[#1E6B52] text-white font-extrabold py-3"
          >
            Check Approval Status
          </button>
          <button
            type="button"
            onClick={logout}
            className="tap-target w-full rounded-2xl bg-[#F3EDE2] text-[#5C5550] font-bold py-2.5 text-sm"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Warm first-time onboarding for real users who haven't joined/created a Circle yet
  if (circles.length === 0) {
    return (
      <div className="min-h-dvh bg-[#FBF9F5] text-[#231F1D] px-5 py-8 safe-pt safe-pb flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto space-y-5">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-[#C2410C] text-white flex items-center justify-center mx-auto shadow-md">
              <Sparkles className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-extrabold">Welcome — Create Your First Family Circle</h1>
            <p className="text-sm text-[#5C5550]">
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
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3.5 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Circle Name</label>
              <input
                type="text"
                required
                value={circleName}
                onChange={(e) => setCircleName(e.target.value)}
                placeholder="e.g., The Miller Family"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3.5 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Circle Type</label>
              <select
                value={circleType}
                onChange={(e) => setCircleType(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3.5 py-2.5 min-h-[48px]"
              >
                <option value="primary_household">Primary Household</option>
                <option value="siblings_and_dad">Siblings &amp; Dad</option>
                <option value="extended_cousins">Extended Cousins</option>
                <option value="close_friends">Close Friends</option>
                <option value="all_hands_milestone">All-Hands Milestone Events</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Your Role in the Family</label>
              <select
                value={relationshipLabel}
                onChange={(e) => setRelationshipLabel(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3.5 py-2.5 min-h-[48px]"
              >
                <option value="Circle Host">Circle Host</option>
                {RELATIONSHIP_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">Home City (Optional)</label>
              <input
                type="text"
                value={cityLabel}
                onChange={(e) => setCityLabel(e.target.value)}
                placeholder="e.g., Columbus, OH"
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3.5 py-2.5"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !circleName.trim()}
              className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-lg py-3 disabled:opacity-50"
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
                className="flex-1 rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={submitting || !inviteCode.trim()}
                className="tap-target rounded-xl bg-[#231F1D] text-white font-bold px-4 disabled:opacity-50"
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
            className="tap-target w-full rounded-2xl bg-white border border-[#E6DDD0] text-[#5C5550] font-bold py-2.5 flex items-center justify-center gap-2"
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
    <div className="min-h-dvh flex flex-col bg-[#FBF9F5] text-[#231F1D]">
      {/* Warm Hearth Light Frosted Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md text-[#231F1D] border-b border-[#E6DDD0] safe-pt px-3 pb-2.5 shadow-sm">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-xl bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            {circles.length > 1 ? (
              <select
                aria-label="Active family Circle"
                value={activeCircle?.id || ""}
                onChange={(e) => setActiveCircleId(e.target.value)}
                className="bg-[#FBF9F5] text-[#231F1D] border border-[#E6DDD0] rounded-xl px-3 py-1.5 font-extrabold min-h-[42px] max-w-[185px] truncate"
              >
                {circles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-extrabold text-base truncate text-[#231F1D]">
                {activeCircle?.name || "Family Quest Hub"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeCircle && (
              <div
                data-tour="streak"
                title="Weekly Streak & Shields"
                className="hidden xs:flex sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FBF9F5] border border-[#E6DDD0] text-xs font-extrabold text-[#231F1D]"
              >
                <Flame className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>{activeCircle.streakWeeks}w</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E6B52] ml-0.5" />
                <span>{activeCircle.streakShields}</span>
              </div>
            )}
            <span className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/40 text-xs font-extrabold">
              {user.xp} XP
            </span>
            {user.isAiOwner && (
              <Link
                href="/ai-studio"
                aria-label="Open Owner AI Studio"
                title="Owner AI Studio (Only visible to you)"
                className="min-h-[38px] px-2.5 rounded-xl bg-[#231F1D] text-[#FCD34D] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 hover:bg-[#3A3330] transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI</span>
              </Link>
            )}
            {activeCircle && (activeCircle.role === "owner" || activeCircle.role === "admin") && (
              <Link
                href="/settings"
                aria-label="Circle Admin Settings"
                title="Circle Admin Settings"
                className="w-10 h-10 rounded-full bg-[#FBF9F5] border border-[#E6DDD0] hover:border-[#C2410C]/50 text-[#5C5550] hover:text-[#C2410C] flex items-center justify-center transition shrink-0"
              >
                <Settings className="w-5 h-5" />
              </Link>
            )}
            <Link
              href="/help"
              data-tour="help"
              aria-label="Help, FAQ and Privacy Center"
              title="Help, FAQ & Baby-Safe Privacy"
              className="w-10 h-10 rounded-full bg-[#FBF9F5] border border-[#E6DDD0] hover:border-[#C2410C]/50 text-[#5C5550] hover:text-[#C2410C] flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-5 h-5" />
            </Link>
            <button
              type="button"
              data-tour="profile"
              onClick={() => setProfileOpen(true)}
              aria-label="Open profile and settings"
              title={`${user.displayName} — Profile & Settings`}
              className="flex items-center gap-1.5 rounded-full bg-[#FBF9F5] border border-[#E6DDD0] hover:border-[#C2410C] p-0.5 sm:pr-2.5 transition shrink-0 min-h-[40px] min-w-[40px] justify-center"
            >
              <UserAvatar
                displayName={user.displayName}
                avatarUrl={user.avatarUrl}
                avatarConfig={user.avatarConfig}
                size="sm"
                isSeniorVip={user.isSeniorVip}
              />
              <span className="hidden sm:inline text-xs font-extrabold text-[#231F1D] max-w-[80px] truncate">
                {user.displayName.split(/\s+/)[0]}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Friendly prompt when someone's display name still looks like their email */}
      {!nameBannerDismissed && looksLikeEmailName(user.displayName, user.email) && (
        <div className="bg-[#FFFBEB] border-b border-[#F59E0B]/50 px-3 py-2 z-30">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="text-left text-xs font-extrabold text-[#78350F] hover:underline"
            >
              👋 Your profile is still showing your email as your name — tap here to set your real name!
            </button>
            <button
              type="button"
              onClick={() => setNameBannerDismissed(true)}
              aria-label="Dismiss name reminder"
              className="text-xs font-bold text-[#92400E] px-2 py-1 rounded-lg hover:bg-[#FEF3C7] shrink-0"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Consent-based Shared House Invites */}
      <HouseholdInviteBanner />

      {/* Proactive Web Push Alerts prompt */}
      <PushPromptBanner />

      {/* Senior / VIP Friendly Audio Hint Strip */}
      {user.accessibilityPrefs.audioHints && hintText && (
        <div className="bg-[#FEF3C7] border-b border-[#F59E0B]/50 px-4 py-2.5 z-30">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <button
              onClick={speakHint}
              className="tap-target shrink-0 px-3 rounded-xl bg-[#231F1D] text-white font-bold flex items-center gap-1.5 text-sm shadow-sm"
              aria-label="Read helpful tip aloud"
            >
              <Volume2 className="w-5 h-5" />
              Listen
            </button>
            <p className="text-sm font-semibold text-[#231F1D] leading-snug">{hintText}</p>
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

      {/* Warm Hearth Light Frosted 5-Tab Thumb Navigation Bar */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#E6DDD0] shadow-[0_-2px_12px_rgba(35,31,29,0.06)] safe-pb"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 gap-1 px-1.5 pt-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
            const showBadge = tab.href === "/games" && gamesTurnCount > 0;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                data-tour={`tab-${tab.label.toLowerCase()}`}
                title={tab.tip}
                className={`relative tap-target flex flex-col items-center justify-center rounded-2xl py-1.5 px-1 transition ${
                  active
                    ? "bg-[#C2410C] text-white font-extrabold shadow-sm"
                    : "text-[#5C5550] hover:text-[#231F1D] hover:bg-[#FBF9F5] font-bold"
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-0.5" />
                  {showBadge && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1E6B52] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                      {gamesTurnCount > 9 ? "9+" : gamesTurnCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <ProfileSettingsModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      />
      <WelcomeTour
        open={tourOpen && !profileOpen}
        onClose={closeTour}
        firstName={user.displayName.split(/\s+/)[0]}
        audioHints={user.accessibilityPrefs.audioHints}
      />
      <IosInstallModal open={showIosGuide} onClose={() => setShowIosGuide(false)} />
    </div>
  );
}
