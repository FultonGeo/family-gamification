"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Users,
  Copy,
  Share2,
  ShieldCheck,
  Award,
  Bell,
  Smartphone,
  LogOut,
  Plus,
  Flame,
  Eye,
  Volume2,
  Send,
  Crown,
  HelpCircle,
  Lock,
  Sparkles,
  Trophy,
  RotateCw,
  CheckCircle2,
  Trash2,
  UserMinus,
  UserCog,
  Pencil,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppShell as Shell } from "@/components/AppShell";
import { UserAvatar } from "@/components/UserAvatar";
import { ProfileSettingsModal } from "@/components/ProfileSettingsModal";
import { InfoTip } from "@/components/InfoTip";
import { looksLikeEmailName, RELATIONSHIP_GROUPS } from "@/lib/relationships";
import type { CircleGroupItem, CircleMember } from "@/lib/types";
import { BADGE_CATALOG } from "@/lib/badge-catalog";
import { computeLevelInfo, nextTitleInfo } from "@/lib/titles";
import {
  getPushEnvironment,
  sendTestPush,
  subscribeToPush,
  syncExistingPushSubscription,
  unsubscribeFromPush,
} from "@/lib/push-client";

export default function CirclesProfilePage() {
  const {
    user,
    activeCircle,
    refreshSession,
    setActiveCircleId,
    setShowIosGuide,
    showToast,
    logout,
  } = useApp();

  const [members, setMembers] = useState<CircleMember[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [inviteUrl, setInviteUrl] = useState<string>("");
  const [newCircleName, setNewCircleName] = useState("");
  const [creatingCircle, setCreatingCircle] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(true);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
  const [needsIosHomeScreen, setNeedsIosHomeScreen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const env = getPushEnvironment();
    setNeedsIosHomeScreen(env.needsIosHomeScreen);
    setPushPermission(env.permission);
    syncExistingPushSubscription().then((st) => {
      setPushEnabled(st.enabled);
      setPushConfigured(st.configured);
      setPushPermission(st.permission);
    });
  }, [user]);
  const [coopGoal, setCoopGoal] = useState<{
    currentXp: number;
    targetXp: number;
    progressPct: number;
    reached: boolean;
  } | null>(null);

  // Direct one-tap sign-in link generator
  const [directName, setDirectName] = useState("");
  const [directEmail, setDirectEmail] = useState("");
  const [directRel, setDirectRel] = useState("Family Member");
  const [directVip, setDirectVip] = useState(false);
  const [generatingDirect, setGeneratingDirect] = useState(false);
  const [directResult, setDirectResult] = useState<{
    url: string;
    message: string;
    name: string;
  } | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  // Per-viewer "Who are they to me?" & Host Rename inline editors
  const [editingRelFor, setEditingRelFor] = useState<string | null>(null);
  const [relTypeDraft, setRelTypeDraft] = useState("Dad");
  const [relCustomDraft, setRelCustomDraft] = useState("");
  const [savingRel, setSavingRel] = useState(false);
  const [renamingFor, setRenamingFor] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  // Host Security, Waiting Room & Sub-Groups
  const [isHost, setIsHost] = useState(false);
  const [pendingMembers, setPendingMembers] = useState<
    Array<{
      userId: string;
      displayName: string;
      email: string;
      relationshipLabel: string;
      joinAnswer: string | null;
      joinedAt: string;
    }>
  >([]);
  const [requireApproval, setRequireApproval] = useState(true);
  const [securityQuestion, setSecurityQuestion] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [groups, setGroups] = useState<CircleGroupItem[]>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupEmoji, setNewGroupEmoji] = useState("👨‍👩‍👧");
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!activeCircle) return;
    const [cRes, gRes, grpRes] = await Promise.all([
      fetch(`/api/circles/${activeCircle.id}`, { cache: "no-store" }),
      fetch(`/api/gazette?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/circles/${activeCircle.id}/groups`, { cache: "no-store" }),
    ]);
    if (cRes.ok) {
      const data = await cRes.json();
      setMembers(data.members || []);
      setIsHost(Boolean(data.isHost));
      setPendingMembers(data.pendingMembers || []);
      setRequireApproval(data.circle?.requireApproval !== false);
      setSecurityQuestion(data.circle?.securityQuestion || "");
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const url = `${origin}/join/${data.circle.inviteToken}`;
      setInviteUrl(url);
      QRCode.toDataURL(url, { width: 220, margin: 1 })
        .then(setQrDataUrl)
        .catch(() => {});
    }
    if (gRes.ok) {
      const gData = await gRes.json();
      setCoopGoal(gData.coopGoal || null);
    }
    if (grpRes.ok) {
      const grpData = await grpRes.json();
      setGroups(grpData.groups || []);
    }
  }, [activeCircle]);

  const saveSecurity = async (opts: {
    rotateInviteToken?: boolean;
    nextRequireApproval?: boolean;
    nextQuestion?: string | null;
  }) => {
    if (!activeCircle) return;
    setSavingSecurity(true);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requireApproval: opts.nextRequireApproval,
          securityQuestion: opts.nextQuestion,
          rotateInviteToken: opts.rotateInviteToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update security");
      setRequireApproval(Boolean(data.requireApproval));
      setSecurityQuestion(data.securityQuestion || "");
      if (opts.rotateInviteToken && data.inviteToken) {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const url = `${origin}/join/${data.inviteToken}`;
        setInviteUrl(url);
        QRCode.toDataURL(url, { width: 220, margin: 1 })
          .then(setQrDataUrl)
          .catch(() => {});
        showToast("Invite link rotated! Old links no longer work.");
      } else {
        showToast("Circle security settings saved!");
      }
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update security");
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleMemberAction = async (
    targetUserId: string,
    action: "approve" | "deny" | "remove"
  ) => {
    if (!activeCircle) return;
    const res = await fetch(`/api/circles/${activeCircle.id}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetUserId, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Action failed");
      return;
    }
    showToast(
      action === "approve"
        ? "Approved! They can now enter the Circle."
        : action === "deny"
        ? "Request denied."
        : "Member removed."
    );
    await loadMembers();
    await refreshSession();
  };

  const saveMyRelationship = async (targetUserId: string) => {
    if (!activeCircle || savingRel) return;
    setSavingRel(true);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}/relationships`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId,
          relationshipType: relTypeDraft,
          customName: relCustomDraft.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save relationship");
      setEditingRelFor(null);
      showToast("Saved how they appear just for you!");
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save relationship");
    } finally {
      setSavingRel(false);
    }
  };

  const saveHostRename = async (targetUserId: string) => {
    if (!activeCircle || !renameDraft.trim() || savingRename) return;
    setSavingRename(true);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: targetUserId,
          action: "rename",
          displayName: renameDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not rename member");
      setRenamingFor(null);
      showToast(`Updated base name to "${renameDraft.trim()}"!`);
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not rename member");
    } finally {
      setSavingRename(false);
    }
  };

  const toggleGroupMember = (uid: string) => {
    setNewGroupMembers((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !newGroupName.trim() || newGroupMembers.length === 0) return;
    setCreatingGroup(true);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newGroupName.trim(),
          emoji: newGroupEmoji.trim() || "👥",
          memberIds: newGroupMembers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create group");
      setNewGroupName("");
      setNewGroupMembers([]);
      showToast("Sharing sub-group created!");
      await loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create group");
    } finally {
      setCreatingGroup(false);
    }
  };

  const deleteGroup = async (groupId: string) => {
    if (!activeCircle) return;
    const res = await fetch(
      `/api/circles/${activeCircle.id}/groups?groupId=${encodeURIComponent(groupId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      showToast("Sub-group removed.");
      await loadMembers();
    }
  };

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const copyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    showToast("Invite link copied!");
  };

  const shareInvite = async () => {
    if (!inviteUrl || !activeCircle) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Join ${activeCircle.name} on Family Quest Hub`,
          text: `Tap this link to join ${activeCircle.name} on Family Quest Hub:`,
          url: inviteUrl,
        });
        return;
      } catch {
        // User cancelled — fall through
      }
    }
    await copyInvite();
  };

  const createDirectLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !directName.trim() || !directEmail.trim()) return;
    setGeneratingDirect(true);
    setDirectResult(null);
    try {
      const res = await fetch(`/api/circles/${activeCircle.id}/direct-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: directName.trim(),
          email: directEmail.trim(),
          relationshipLabel: directRel.trim() || "Family Member",
          isSeniorVip: directVip,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create link");
      setDirectResult({
        url: data.directSignInUrl,
        message: data.message,
        name: directName.trim(),
      });
      setDirectName("");
      setDirectEmail("");
      setDirectRel("");
      setDirectVip(false);
      await loadMembers();
      showToast("Personal one-tap sign-in link ready!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create link");
    } finally {
      setGeneratingDirect(false);
    }
  };

  const shareDirectLink = async () => {
    if (!directResult || !activeCircle) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Your Family Quest Hub Link`,
          text: `Hi ${directResult.name}! Tap this one-time link to open ${activeCircle.name} (no password needed):`,
          url: directResult.url,
        });
        return;
      } catch {
        // Fall back to copy
      }
    }
    await navigator.clipboard.writeText(directResult.url);
    showToast("One-tap link copied! Paste it into a text message.");
  };

  const copyDirectLink = async () => {
    if (!directResult) return;
    await navigator.clipboard.writeText(directResult.url);
    showToast("One-tap link copied!");
  };

  const createCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCircleName.trim()) return;
    setCreatingCircle(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCircleName.trim(),
          circleType: "extended_cousins",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setNewCircleName("");
      await refreshSession();
      setActiveCircleId(data.circle.id);
      showToast(`Created "${data.circle.name}"!`);
    } finally {
      setCreatingCircle(false);
    }
  };

  const updatePref = async (key: "largeText" | "audioHints" | "highContrast", val: boolean) => {
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessibilityPrefs: { [key]: val } }),
    });
    await refreshSession();
    showToast("Accessibility preference updated!");
  };

  const updatePushPref = async (patch: {
    pushMuted?: boolean;
    pushSnoozedUntil?: string | null;
  }, toastMsg: string) => {
    setPushBusy(true);
    try {
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessibilityPrefs: patch }),
      });
      await refreshSession();
      showToast(toastMsg);
    } finally {
      setPushBusy(false);
    }
  };

  const snoozedUntilRaw = user?.accessibilityPrefs.pushSnoozedUntil || null;
  const snoozedUntilMs = snoozedUntilRaw ? new Date(snoozedUntilRaw).getTime() : 0;
  const isPushSnoozed = snoozedUntilMs > Date.now();
  const isPushMuted = Boolean(user?.accessibilityPrefs.pushMuted);

  const enableWebPush = async () => {
    if (needsIosHomeScreen) {
      setShowIosGuide(true);
      return;
    }
    setPushBusy(true);
    try {
      const res = await subscribeToPush();
      if (res.ok) {
        setPushEnabled(true);
        setPushPermission("granted");
        showToast("Push alerts enabled!");
      } else if (res.reason === "ios_home_screen") {
        setShowIosGuide(true);
      } else {
        if (res.reason === "denied") setPushPermission("denied");
        showToast(res.message);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    try {
      const res = await sendTestPush();
      if (res.ok && res.sent > 0) {
        showToast("Test alert sent! Check your notifications.");
      } else if (res.ok && res.sent === 0) {
        showToast("No active device subscription found — try toggling alerts off & on.");
      } else {
        showToast(res.error || "Could not send test alert.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      await unsubscribeFromPush();
      setPushEnabled(false);
      showToast("Push alerts turned off on this device.");
    } finally {
      setPushBusy(false);
    }
  };

  const titleMeta = user ? nextTitleInfo(user.xp) : null;
  const levelInfo = user ? computeLevelInfo(user.xp) : null;
  const unlockedBadgeSet = new Set(user?.unlockedBadges || []);

  return (
    <Shell hintText="Invite family with a QR code or one-tap text link, check your Level and Badges, and adjust Large Text or Audio Hints.">
      <div className="space-y-6">
        {/* High-Contrast Espresso Profile Hero Card (Contrast Bug Fixed!) */}
        {user && levelInfo && (
          <section className="rounded-3xl p-5 space-y-4 bg-[#231F1D] text-white shadow-lg border border-[#3E3734]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  displayName={user.displayName}
                  avatarUrl={user.avatarUrl}
                  avatarConfig={user.avatarConfig}
                  size="lg"
                  isSeniorVip={user.isSeniorVip}
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FCD34D]">
                    {user.isSeniorVip ? "★ VIP Family Member" : "Family Member"}
                  </p>
                  <h1 className="text-2xl font-extrabold truncate text-white">
                    {user.displayName}
                  </h1>
                  <p className="text-sm text-[#D6CEC8] truncate">
                    {user.cityLabel || user.email}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-2xl font-extrabold text-[#FCD34D]">{user.xp} XP</div>
                <div className="text-xs font-bold text-[#F3EDE2]">{user.activeTitle}</div>
              </div>
            </div>

            {/* Level Progress Bar + Daily Streak */}
            <div className="rounded-2xl bg-[#322C29] border border-[#4A423D] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-[#FCD34D] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Level {levelInfo.level}
                </span>
                <span className="text-[#F3EDE2] flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#FB923C]" />
                  {user.dailyStreak || 0}-Day Spark
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#191614] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#F97316] transition-all"
                  style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
                />
              </div>
              <p className="text-[11px] font-semibold text-[#D6CEC8]">
                {levelInfo.currentXpInLevel} / {levelInfo.xpForNextLevel} XP to Level{" "}
                {levelInfo.level + 1}
                {titleMeta?.next ? ` • ${titleMeta.remaining} XP to "${titleMeta.next}"` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="min-h-[44px] px-4 rounded-xl bg-white text-[#231F1D] text-sm font-extrabold hover:bg-[#FBF9F5] transition shadow-sm"
              >
                Edit Avatar &amp; Profile
              </button>
              <Link
                href="/help"
                className="min-h-[44px] px-4 rounded-xl bg-[#322C29] border border-[#5C534E] text-white text-sm font-bold hover:bg-[#3F3834] transition inline-flex items-center gap-1.5"
              >
                <HelpCircle className="w-4 h-4 text-[#FCD34D]" />
                Help &amp; FAQ
              </Link>
              {user.isAiOwner && (
                <Link
                  href="/ai-studio"
                  className="min-h-[44px] px-4 rounded-xl bg-[#C2410C] text-white text-sm font-extrabold hover:bg-[#9A3412] transition inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  AI Studio
                </Link>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {user.unlockedTitles.map((t) => (
                <span
                  key={t}
                  className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#322C29] text-[#FCD34D] border border-[#F59E0B]/40"
                >
                  <Award className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
                  {t}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Collectible Trophy Badges Shelf */}
        {user && (
          <section className="fqh-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <Trophy className="w-5 h-5 text-[#B45309]" />
                Trophy Badges
                <InfoTip
                  title="Trophy Badges & XP Levels"
                  summary="Every story, voice note, game, wave, and puzzle earns XP that levels you up and unlocks collectible family badges!"
                />
              </h2>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#78350F]">
                {unlockedBadgeSet.size} / {BADGE_CATALOG.length} Unlocked
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BADGE_CATALOG.map((b) => {
                const earned = unlockedBadgeSet.has(b.id);
                return (
                  <div
                    key={b.id}
                    className={`rounded-2xl border p-3 space-y-1 transition ${
                      earned
                        ? "bg-[#FFFBEB] border-[#F59E0B]/60"
                        : "bg-[#FBF9F5] border-[#E6DDD0] opacity-65"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-2xl ${earned ? "" : "grayscale"}`}>{b.emoji}</span>
                      {earned && (
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#1E6B52] text-white">
                          Earned
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-extrabold text-[#231F1D]">{b.name}</p>
                    <p className="text-[11px] text-[#5C5550] leading-snug">{b.description}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Active Circle Streak Shields & Co-op Weekly Goal */}
        {activeCircle && (
          <section className="fqh-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <Users className="w-5 h-5 text-[#C2410C]" />
                {activeCircle.name}
              </h2>
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <span className="flex items-center gap-1 text-[#C2410C]">
                  <Flame className="w-4 h-4" />
                  {activeCircle.streakWeeks}w
                </span>
                <span className="flex items-center gap-1 text-[#1E6B52]">
                  <ShieldCheck className="w-4 h-4" />
                  {activeCircle.streakShields} Shields
                </span>
              </div>
            </div>

            {coopGoal && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#14532D]">
                  <span>🎯 Team Weekly Goal</span>
                  <span>
                    {coopGoal.currentXp} / {coopGoal.targetXp} XP
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-white overflow-hidden border border-[#A7F3D0]">
                  <div
                    className="h-full rounded-full bg-[#1E6B52] transition-all"
                    style={{ width: `${Math.max(4, coopGoal.progressPct)}%` }}
                  />
                </div>
                <p className="text-[11px] font-semibold text-[#166534]">
                  {coopGoal.reached
                    ? "Goal reached! Every family member pitched in this week 🎉"
                    : "Everyone's stories, games, polls & waves count toward our team goal together!"}
                </p>
              </div>
            )}

            <p className="text-sm text-[#5C5550]">
              Monthly Streak Shields automatically protect your Circle&apos;s weekly streak during vacations or quiet weeks.
            </p>

            {/* Invite Link & QR Code */}
            <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-4 space-y-3 text-center">
              <p className="font-extrabold text-sm text-[#231F1D]">
                Invite Family to {activeCircle.name}
              </p>
              {qrDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="Circle Invite QR Code"
                  className="w-40 h-40 mx-auto rounded-xl border border-[#E6DDD0] bg-white p-1"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={shareInvite}
                  className="tap-target w-full rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-2.5 flex items-center justify-center gap-2 transition"
                >
                  <Share2 className="w-4 h-4" />
                  Share Invite Link
                </button>
                <button
                  onClick={copyInvite}
                  className="tap-target w-full rounded-xl bg-[#231F1D] hover:bg-[#3A3330] text-white font-extrabold py-2.5 flex items-center justify-center gap-2 transition"
                >
                  <Copy className="w-4 h-4" />
                  Copy Invite Link
                </button>
              </div>
            </div>

            {/* Direct One-Tap Sign-In Link */}
            <form
              onSubmit={createDirectLink}
              className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-4 space-y-3"
            >
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-1.5 text-[#231F1D]">
                  <Crown className="w-4 h-4 text-[#B45309]" />
                  Send Dad / Family Member a One-Tap Sign-In Link
                </h3>
                <p className="text-xs text-[#5C5550]">
                  Creates a personal 24-hour link you can text via iMessage — skips typing an email or password!
                </p>
              </div>
              <input
                type="text"
                required
                value={directName}
                onChange={(e) => setDirectName(e.target.value)}
                placeholder="Name (e.g., Dad / George)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2.5"
              />
              <input
                type="email"
                required
                value={directEmail}
                onChange={(e) => setDirectEmail(e.target.value)}
                placeholder="Email (used as their account ID)"
                className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2.5"
              />
              <div>
                <label className="block text-xs font-bold text-[#5C5550] mb-1">
                  Who are they to you?
                </label>
                <select
                  value={directRel}
                  onChange={(e) => setDirectRel(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2.5 min-h-[44px]"
                >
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
              <label className="tap-target flex items-center justify-between gap-3 rounded-xl bg-white border border-[#FDE68A] px-3 py-2.5 cursor-pointer">
                <span className="text-sm font-bold text-[#231F1D]">
                  Senior VIP Mode (Large Text + Audio Hints)
                </span>
                <input
                  type="checkbox"
                  checked={directVip}
                  onChange={(e) => setDirectVip(e.target.checked)}
                  className="w-5 h-5 accent-[#C2410C]"
                />
              </label>
              <button
                type="submit"
                disabled={generatingDirect || !directName.trim() || !directEmail.trim()}
                className="tap-target w-full rounded-xl bg-[#231F1D] hover:bg-[#3A3330] text-white font-extrabold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {generatingDirect ? "Creating Link..." : "Create One-Tap Sign-In Link"}
              </button>

              {directResult && (
                <div className="rounded-xl bg-white border border-[#A7F3D0] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#14532D]">{directResult.message}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={shareDirectLink}
                      className="tap-target w-full rounded-xl bg-[#1E6B52] text-white font-bold py-2 text-sm flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4" />
                      Share via Text / iMessage
                    </button>
                    <button
                      type="button"
                      onClick={copyDirectLink}
                      className="tap-target w-full rounded-xl bg-[#F3EDE2] border border-[#E6DDD0] text-[#231F1D] font-bold py-2 text-sm flex items-center justify-center gap-1.5"
                    >
                      <Copy className="w-4 h-4" />
                      Copy Link
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Members List with Per-Viewer "Who are they to you?" Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-xs text-[#5C5550] uppercase tracking-wider flex items-center gap-1.5">
                  Members ({members.length})
                  <InfoTip
                    title="Personal Family Names"
                    summary="Every person chooses who each relative is to THEM! For example: you can see 'Dad', your spouse sees 'Grandpa Joe', and your daughter sees 'Papaw'."
                    steps={[
                      { icon: "👤", label: "Set Who They Are to You", text: "Tap 'Who to me?' on any family member to pick their relationship from the full dropdown and choose what you call them." },
                      { icon: "🔒", label: "Private to Your View", text: "Your personal label only changes how YOU see them across the Map, Vault, Games, and Quests." },
                      { icon: "✏️", label: "Host Base Name Fix", text: "If someone signed up and their base name still looks like an email, the Host can tap the pencil icon to fix it instantly." },
                    ]}
                  />
                </h3>
              </div>
              {members.map((m) => {
                const isSelf = m.userId === user?.id;
                const isEmailBase = looksLikeEmailName(m.realDisplayName || m.displayName, m.email);
                const isEditingRel = editingRelFor === m.userId;
                const isRenaming = renamingFor === m.userId;
                return (
                  <div
                    key={m.userId}
                    className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          displayName={m.displayName}
                          avatarUrl={m.avatarUrl}
                          avatarConfig={m.avatarConfig}
                          size="sm"
                          isSeniorVip={m.isSeniorVip}
                        />
                        <div className="min-w-0">
                          <p className="font-extrabold text-base truncate text-[#231F1D]">
                            {m.displayName}{" "}
                            {m.isSeniorVip && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/40">
                                ★ VIP
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#5C5550] truncate">
                            {m.relationshipLabel}
                            {m.realDisplayName && m.realDisplayName !== m.displayName
                              ? ` • ${m.realDisplayName}`
                              : ""}
                            {isEmailBase ? " • (email name)" : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isSelf && (
                          <button
                            type="button"
                            title="Set who they are to you (only you see this)"
                            onClick={() => {
                              if (isEditingRel) {
                                setEditingRelFor(null);
                              } else {
                                setRenamingFor(null);
                                setEditingRelFor(m.userId);
                                setRelTypeDraft(m.myRelationship || m.relationshipLabel || "Dad");
                                setRelCustomDraft(m.myCustomName || "");
                              }
                            }}
                            className="min-h-[34px] px-2.5 rounded-xl bg-white border border-[#E6DDD0] hover:border-[#C2410C] text-[11px] font-extrabold text-[#231F1D] inline-flex items-center gap-1"
                          >
                            <UserCog className="w-3.5 h-3.5 text-[#C2410C]" />
                            {m.myCustomName || m.myRelationship ? "Edit" : "Who to me?"}
                          </button>
                        )}
                        {isHost && (
                          <button
                            type="button"
                            title="Host: Edit this person's real base name"
                            onClick={() => {
                              if (isRenaming) {
                                setRenamingFor(null);
                              } else {
                                setEditingRelFor(null);
                                setRenamingFor(m.userId);
                                setRenameDraft(
                                  isEmailBase ? "" : m.realDisplayName || m.displayName
                                );
                              }
                            }}
                            className={`p-1.5 rounded-lg border transition ${
                              isEmailBase
                                ? "border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]"
                                : "border-[#E6DDD0] bg-white text-[#5C5550]"
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isHost && !isSelf && (
                          <button
                            type="button"
                            onClick={() => handleMemberAction(m.userId, "remove")}
                            title={`Remove ${m.displayName}`}
                            className="p-1.5 rounded-lg border border-[#E6DDD0] bg-white text-[#9A3412] hover:bg-[#FEF2F2] transition"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Per-Viewer Relationship & Nickname Card */}
                    {isEditingRel && (
                      <div className="rounded-xl bg-white border border-[#F59E0B]/60 p-3 space-y-2">
                        <p className="text-xs font-extrabold text-[#231F1D]">
                          Who is {m.realDisplayName || m.displayName} to <em>you</em>?
                        </p>
                        <select
                          value={relTypeDraft}
                          onChange={(e) => setRelTypeDraft(e.target.value)}
                          className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2 text-sm min-h-[44px]"
                        >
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
                        <input
                          type="text"
                          value={relCustomDraft}
                          onChange={(e) => setRelCustomDraft(e.target.value)}
                          placeholder="What I call them (optional, e.g., Dad, Grandpa Joe, Papaw)"
                          className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2 text-sm"
                        />
                        <p className="text-[11px] text-[#5C5550]">
                          Only <strong>you</strong> see this label — other family members set their own!
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingRel}
                            onClick={() => saveMyRelationship(m.userId)}
                            className="flex-1 min-h-[38px] rounded-xl bg-[#1E6B52] text-white text-xs font-extrabold"
                          >
                            {savingRel ? "Saving..." : "Save For Me"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRelFor(null)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#F3EDE2] text-[#231F1D] text-xs font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Host Base Name Fix */}
                    {isRenaming && (
                      <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] p-3 space-y-2">
                        <p className="text-xs font-extrabold text-[#78350F]">
                          Host Fix: Set their real name (replaces email-based name)
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            placeholder="e.g., Jordan Miller"
                            className="flex-1 rounded-xl border border-[#E6DDD0] bg-white px-3 py-2 text-sm"
                          />
                          <button
                            type="button"
                            disabled={savingRename || !renameDraft.trim()}
                            onClick={() => saveHostRename(m.userId)}
                            className="min-h-[38px] px-3.5 rounded-xl bg-[#C2410C] text-white text-xs font-extrabold disabled:opacity-50"
                          >
                            {savingRename ? "Saving..." : "Rename"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Host Security & Waiting Room */}
        {activeCircle && isHost && (
          <section className="fqh-card p-5 space-y-4 border-2 border-[#1E6B52]/30">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <ShieldCheck className="w-5 h-5 text-[#1E6B52]" />
                Host Security &amp; Waiting Room
              </h2>
              {pendingMembers.length > 0 && (
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40">
                  {pendingMembers.length} Waiting
                </span>
              )}
            </div>

            {pendingMembers.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#92400E]">
                  Waiting for Your Approval
                </p>
                {pendingMembers.map((pm) => (
                  <div
                    key={pm.userId}
                    className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-extrabold text-sm text-[#231F1D] truncate">
                          {pm.displayName}
                        </p>
                        <p className="text-xs text-[#5C5550] truncate">
                          {pm.email} • {pm.relationshipLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMemberAction(pm.userId, "approve")}
                          className="min-h-[36px] px-3 rounded-xl bg-[#1E6B52] hover:bg-[#16523e] text-white text-xs font-extrabold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMemberAction(pm.userId, "deny")}
                          className="min-h-[36px] px-3 rounded-xl bg-white border border-[#E6DDD0] text-[#9A3412] text-xs font-bold hover:bg-[#FEF2F2]"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                    {pm.joinAnswer && (
                      <div className="rounded-xl bg-white border border-[#FDE68A] px-3 py-2 text-xs text-[#231F1D]">
                        <span className="font-bold text-[#78350F]">Security answer: </span>
                        {pm.joinAnswer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5C5550] rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2.5">
                All clear — no strangers or pending invite requests are waiting right now.
              </p>
            )}

            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-4 py-3 cursor-pointer">
              <div>
                <p className="font-bold text-sm text-[#231F1D]">Require Host Approval</p>
                <p className="text-[11px] text-[#5C5550]">
                  Anyone using the invite link waits in a holding room until you tap Approve.
                </p>
              </div>
              <input
                type="checkbox"
                checked={requireApproval}
                disabled={savingSecurity}
                onChange={(e) => saveSecurity({ nextRequireApproval: e.target.checked })}
                className="w-5 h-5 accent-[#1E6B52] shrink-0"
              />
            </label>

            <div className="space-y-2 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5">
              <label className="text-xs font-extrabold text-[#231F1D] block">
                Optional Family Security Question
              </label>
              <p className="text-[11px] text-[#5C5550]">
                Shown on the invite page so you can verify it&apos;s really family (e.g., &ldquo;What was Grandma&apos;s dog named?&rdquo;).
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={securityQuestion}
                  onChange={(e) => setSecurityQuestion(e.target.value)}
                  placeholder="Leave blank for none"
                  className="flex-1 rounded-xl border border-[#E6DDD0] bg-white px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={savingSecurity}
                  onClick={() =>
                    saveSecurity({ nextQuestion: securityQuestion.trim() || null })
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-[#231F1D] text-white text-xs font-extrabold hover:bg-[#3A3330] disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={savingSecurity}
              onClick={() => saveSecurity({ rotateInviteToken: true })}
              className="tap-target w-full rounded-xl bg-white border border-[#E6DDD0] text-[#231F1D] font-bold py-2.5 text-sm flex items-center justify-center gap-2 hover:bg-[#FFF7ED] disabled:opacity-50"
            >
              <RotateCw className="w-4 h-4 text-[#C2410C]" />
              Rotate Invite Link (Invalidate Old Links &amp; QR)
            </button>
          </section>
        )}

        {/* Reusable Sharing Sub-Groups */}
        {activeCircle && (
          <section className="fqh-card p-5 space-y-4">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <Lock className="w-5 h-5 text-[#C2410C]" />
                Sharing Sub-Groups
              </h2>
              <p className="text-xs text-[#5C5550]">
                Create reusable audiences like &ldquo;Siblings Only&rdquo; or &ldquo;Baby Updates&rdquo; to pick in one tap when posting stories or Care Spots.
              </p>
            </div>

            {groups.length > 0 && (
              <div className="space-y-2">
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl">{g.emoji}</span>
                      <div className="min-w-0">
                        <p className="font-extrabold text-sm text-[#231F1D] truncate">
                          {g.name}
                        </p>
                        <p className="text-[11px] text-[#5C5550]">
                          {g.memberIds.length} member{g.memberIds.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGroup(g.id)}
                      title={`Delete ${g.name}`}
                      className="p-2 rounded-xl text-[#9A3412] hover:bg-[#FEF2F2] transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={createGroup}
              className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-3"
            >
              <p className="text-xs font-extrabold text-[#231F1D]">New Sharing Sub-Group</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGroupEmoji}
                  onChange={(e) => setNewGroupEmoji(e.target.value)}
                  maxLength={4}
                  aria-label="Group emoji"
                  className="w-12 rounded-xl border border-[#E6DDD0] bg-white px-2 py-2 text-center text-base"
                />
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g., Siblings Only, Baby Updates"
                  className="flex-1 rounded-xl border border-[#E6DDD0] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#5C5550]">
                  Pick members (you&apos;re included automatically):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {members
                    .filter((m) => m.userId !== user?.id)
                    .map((m) => {
                      const selected = newGroupMembers.includes(m.userId);
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => toggleGroupMember(m.userId)}
                          className={`px-2.5 py-1.5 rounded-full text-xs font-bold border transition ${
                            selected
                              ? "bg-[#231F1D] text-white border-[#231F1D]"
                              : "bg-white text-[#231F1D] border-[#E6DDD0] hover:bg-[#FFF7ED]"
                          }`}
                        >
                          {selected ? "✓ " : ""}
                          {m.displayName}
                        </button>
                      );
                    })}
                  {members.filter((m) => m.userId !== user?.id).length === 0 && (
                    <span className="text-[11px] text-[#5C5550]">
                      Invite family members first to add them to a sub-group.
                    </span>
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingGroup || !newGroupName.trim() || newGroupMembers.length === 0}
                className="tap-target w-full rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-2 text-sm disabled:opacity-50"
              >
                {creatingGroup ? "Creating..." : "Create Sub-Group"}
              </button>
            </form>
          </section>
        )}

        {/* Create New Circle */}
        <form onSubmit={createCircle} className="fqh-card p-5 space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#C2410C]" />
            Create a New Circle
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCircleName}
              onChange={(e) => setNewCircleName(e.target.value)}
              placeholder="e.g., Extended Cousins"
              className="flex-1 rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5"
            />
            <button
              type="submit"
              disabled={creatingCircle || !newCircleName.trim()}
              className="tap-target rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold px-5 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>

        {/* Accessibility, Privacy & App Guide */}
        {user && (
          <section className="fqh-card p-5 space-y-3">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#1E6B52]" />
              Accessibility, Privacy &amp; App
            </h2>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base">Large Easy-Read Text</span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.largeText}
                onChange={(e) => updatePref("largeText", e.target.checked)}
                className="w-6 h-6 accent-[#C2410C]"
              />
            </label>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-[#C2410C]" />
                Audio Hints on Every Tab
              </span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.audioHints}
                onChange={(e) => updatePref("audioHints", e.target.checked)}
                className="w-6 h-6 accent-[#C2410C]"
              />
            </label>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base">High Contrast Borders</span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.highContrast}
                onChange={(e) => updatePref("highContrast", e.target.checked)}
                className="w-6 h-6 accent-[#C2410C]"
              />
            </label>
            <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-sm flex items-center gap-1.5 text-[#231F1D]">
                  <Bell className="w-4 h-4 text-[#1E6B52]" />
                  Push Notifications
                </span>
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                    pushEnabled && !isPushMuted && !isPushSnoozed
                      ? "bg-[#D1FAE5] text-[#065F46]"
                      : pushEnabled && (isPushMuted || isPushSnoozed)
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : pushPermission === "denied"
                      ? "bg-[#FEE2E2] text-[#991B1B]"
                      : needsIosHomeScreen
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : "bg-white text-[#5C5550] border border-[#E6DDD0]"
                  }`}
                >
                  {pushEnabled
                    ? isPushMuted
                      ? "Muted"
                      : isPushSnoozed
                      ? "Snoozed"
                      : "Alerts On"
                    : pushPermission === "denied"
                    ? "Blocked in Browser"
                    : needsIosHomeScreen
                    ? "Add to Home Screen (iOS)"
                    : !pushConfigured
                    ? "Unavailable"
                    : "Alerts Off"}
                </span>
              </div>
              {pushEnabled ? (
                <div className="space-y-2">
                  {(isPushMuted || isPushSnoozed) ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] px-3 py-2">
                      <span className="text-xs font-bold text-[#78350F]">
                        {isPushMuted
                          ? "All push alerts are muted."
                          : `Snoozed until ${new Date(snoozedUntilMs).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}`}
                      </span>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() =>
                          updatePushPref(
                            { pushMuted: false, pushSnoozedUntil: null },
                            "Push alerts resumed!"
                          )
                        }
                        className="min-h-[34px] px-3 rounded-lg bg-[#1E6B52] text-white text-xs font-extrabold shrink-0"
                      >
                        Resume
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          ["1h", 1],
                          ["8h", 8],
                          ["24h", 24],
                        ] as const
                      ).map(([lbl, hrs]) => (
                        <button
                          key={lbl}
                          type="button"
                          disabled={pushBusy}
                          onClick={() =>
                            updatePushPref(
                              {
                                pushMuted: false,
                                pushSnoozedUntil: new Date(
                                  Date.now() + hrs * 3600 * 1000
                                ).toISOString(),
                              },
                              `Alerts snoozed for ${lbl}!`
                            )
                          }
                          className="min-h-[36px] rounded-xl bg-white border border-[#E6DDD0] text-[#231F1D] text-xs font-bold hover:border-[#C2410C] disabled:opacity-60"
                        >
                          Snooze {lbl}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() =>
                          updatePushPref(
                            { pushMuted: true, pushSnoozedUntil: null },
                            "All push alerts muted."
                          )
                        }
                        className="min-h-[36px] rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[#78350F] text-xs font-extrabold disabled:opacity-60"
                      >
                        Mute All
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={handleTestPush}
                      className="tap-target rounded-xl bg-[#1E6B52] hover:bg-[#16523e] text-white font-extrabold py-2.5 text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Bell className="w-4 h-4" />
                      Send Test Alert
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={handleDisablePush}
                      className="tap-target rounded-xl bg-white border border-[#E6DDD0] text-[#9A3412] font-extrabold py-2.5 text-sm flex items-center justify-center disabled:opacity-60"
                    >
                      Turn Off
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={pushBusy || (!needsIosHomeScreen && (!pushConfigured || pushPermission === "denied"))}
                  onClick={enableWebPush}
                  className="tap-target w-full rounded-xl bg-[#1E6B52] hover:bg-[#16523e] text-white font-extrabold py-3 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {needsIosHomeScreen ? (
                    <>
                      <Smartphone className="w-5 h-5" />
                      Open iPhone Home Screen Guide
                    </>
                  ) : (
                    <>
                      <Bell className="w-5 h-5" />
                      {pushBusy ? "Enabling..." : "Enable Push Alerts"}
                    </>
                  )}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowIosGuide(true)}
              className="tap-target w-full rounded-2xl bg-white border border-[#E6DDD0] text-[#231F1D] font-bold py-3 flex items-center justify-center gap-2 hover:bg-[#FBF9F5]"
            >
              <Smartphone className="w-5 h-5 text-[#C2410C]" />
              Phone &amp; Tablet &ldquo;Add as App&rdquo; Walkthrough
            </button>
            <Link
              href="/help#privacy"
              className="tap-target w-full rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#14532D] font-extrabold py-3 flex items-center justify-center gap-2"
            >
              <Lock className="w-5 h-5 text-[#1E6B52]" />
              Baby-Safe Privacy, Security &amp; FAQ
            </Link>
          </section>
        )}

        <button
          onClick={logout}
          className="tap-target w-full rounded-2xl bg-white border-2 border-[#E6DDD0] text-[#9A3412] font-extrabold py-3 flex items-center justify-center gap-2 hover:bg-[#FFF7ED]"
        >
          <LogOut className="w-5 h-5" />
          Sign Out
        </button>
      </div>
      <ProfileSettingsModal
        open={avatarModalOpen}
        initialTab="avatar"
        onClose={() => setAvatarModalOpen(false)}
      />
    </Shell>
  );
}
