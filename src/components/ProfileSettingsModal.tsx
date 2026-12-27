"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Award,
  MapPin,
  Eye,
  Volume2,
  Bell,
  Smartphone,
  LogOut,
  Sparkles,
  Check,
  Settings,
} from "lucide-react";
import { useApp } from "./AppContext";
import { UserAvatar } from "./UserAvatar";
import { AvatarBuilder } from "./AvatarBuilder";
import { HomeCustomizerModal } from "./HomeCustomizerModal";
import { nextTitleInfo } from "@/lib/titles";
import {
  getPushEnvironment,
  sendTestPush,
  subscribeToPush,
  syncExistingPushSubscription,
  unsubscribeFromPush,
} from "@/lib/push-client";

export function ProfileSettingsModal({
  open,
  initialTab = "profile",
  onClose,
}: {
  open: boolean;
  initialTab?: "profile" | "avatar";
  onClose: () => void;
}) {
  const { user, refreshSession, setShowIosGuide, showToast, logout } = useApp();
  const [tab, setTab] = useState<"profile" | "avatar">(initialTab);
  const [displayName, setDisplayName] = useState("");
  const [cityLabel, setCityLabel] = useState("");
  const [activeTitle, setActiveTitle] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(true);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
  const [needsIosHomeScreen, setNeedsIosHomeScreen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [homeModalOpen, setHomeModalOpen] = useState(false);

  useEffect(() => {
    if (open && user) {
      setTab(initialTab);
      setDisplayName(user.displayName);
      setCityLabel(user.cityLabel || "");
      setActiveTitle(user.activeTitle);
      const env = getPushEnvironment();
      setNeedsIosHomeScreen(env.needsIosHomeScreen);
      setPushPermission(env.permission);
      syncExistingPushSubscription().then((st) => {
        setPushEnabled(st.enabled);
        setPushConfigured(st.configured);
        setPushPermission(st.permission);
      });
    }
  }, [open, initialTab, user]);

  if (!open || !user) return null;

  const titleMeta = nextTitleInfo(user.xp);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim() || user.displayName,
          cityLabel: cityLabel.trim(),
          activeTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save profile.");
      await refreshSession();
      showToast("Profile & map pin updated!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const updatePref = async (key: "largeText" | "audioHints" | "highContrast", val: boolean) => {
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessibilityPrefs: { [key]: val } }),
    });
    await refreshSession();
    showToast("Setting updated!");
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

  const snoozedUntilRaw = user.accessibilityPrefs.pushSnoozedUntil || null;
  const snoozedUntilMs = snoozedUntilRaw ? new Date(snoozedUntilRaw).getTime() : 0;
  const isPushSnoozed = snoozedUntilMs > Date.now();
  const isPushMuted = Boolean(user.accessibilityPrefs.pushMuted);

  const enableWebPush = async () => {
    if (needsIosHomeScreen) {
      onClose();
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
        onClose();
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

  return (
    <div className="fixed inset-0 z-[120] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white text-[#231F1D] w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-[#E6DDD0] shadow-2xl p-5 space-y-4 safe-pb">
        {/* Header */}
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
              <h2 className="text-xl font-extrabold truncate">{user.displayName}</h2>
              <p className="text-xs font-semibold text-[#57534E] truncate">{user.email}</p>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/40">
                  {user.xp} XP
                </span>
                <span className="text-xs font-bold text-[#9A3412]">{user.activeTitle}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile and settings"
            className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center shrink-0"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {titleMeta.next && (
          <div className="rounded-2xl bg-[#231F1D] text-white px-3.5 py-2.5 text-xs flex items-center gap-2">
            <Award className="w-4 h-4 text-[#FCD34D] shrink-0" />
            <span>
              <strong>{titleMeta.remaining} XP</strong> until you unlock{" "}
              <strong>{titleMeta.next}</strong>
            </span>
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5EFE6] p-1 rounded-2xl border border-[#E4D8C8]">
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`min-h-[42px] rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
              tab === "profile" ? "bg-[#C2410C] text-white" : "text-[#5C5550]"
            }`}
          >
            <Settings className="w-4 h-4" />
            Profile &amp; Settings
          </button>
          <button
            type="button"
            onClick={() => setTab("avatar")}
            className={`min-h-[42px] rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
              tab === "avatar" ? "bg-[#C2410C] text-white" : "text-[#5C5550]"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Customize Avatar
          </button>
        </div>

        {tab === "avatar" ? (
          <AvatarBuilder onSaved={() => setTab("profile")} />
        ) : (
          <div className="space-y-5">
            {/* Customize 3D Home CTA */}
            <button
              type="button"
              onClick={() => setHomeModalOpen(true)}
              className="tap-target w-full rounded-2xl bg-[#231F1D] hover:bg-[#322C29] text-white font-extrabold py-3 px-4 flex items-center justify-center gap-2 shadow"
            >
              <span>🏠</span>
              Add My Real Address &amp; Customize 3D Home
            </button>

            {/* Profile Info Form */}
            <form onSubmit={saveProfile} className="space-y-3 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wide text-[#57534E] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wide text-[#57534E] mb-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-700" />
                  Home City (lights up the World Map)
                </label>
                <input
                  type="text"
                  value={cityLabel}
                  onChange={(e) => setCityLabel(e.target.value)}
                  placeholder="e.g., Columbus, OH"
                  className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
                />
                <p className="text-[11px] text-[#57534E] mt-1">
                  City-level privacy pin — exact addresses are never shown.
                </p>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wide text-[#57534E] mb-1">
                  Active Title
                </label>
                <select
                  value={activeTitle}
                  onChange={(e) => setActiveTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5 min-h-[46px]"
                >
                  {user.unlockedTitles.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="tap-target w-full rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
            </form>

            {/* Accessibility */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#047857]" />
                Accessibility &amp; Display
              </h3>
              <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-2.5 cursor-pointer border border-[#E4D8C8]">
                <span className="font-bold text-sm">Large Easy-Read Text</span>
                <input
                  type="checkbox"
                  checked={user.accessibilityPrefs.largeText}
                  onChange={(e) => updatePref("largeText", e.target.checked)}
                  className="w-5 h-5 accent-amber-600"
                />
              </label>
              <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-2.5 cursor-pointer border border-[#E4D8C8]">
                <span className="font-bold text-sm flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-amber-700" />
                  Audio Hints on Every Tab
                </span>
                <input
                  type="checkbox"
                  checked={user.accessibilityPrefs.audioHints}
                  onChange={(e) => updatePref("audioHints", e.target.checked)}
                  className="w-5 h-5 accent-amber-600"
                />
              </label>
              <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-2.5 cursor-pointer border border-[#E4D8C8]">
                <span className="font-bold text-sm">High Contrast Borders</span>
                <input
                  type="checkbox"
                  checked={user.accessibilityPrefs.highContrast}
                  onChange={(e) => updatePref("highContrast", e.target.checked)}
                  className="w-5 h-5 accent-amber-600"
                />
              </label>
            </div>

            {/* App & Notifications */}
            <div className="space-y-2 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#231F1D] flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[#1E6B52]" />
                  Push Notifications
                </span>
                <span
                  className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                    pushEnabled && !isPushMuted && !isPushSnoozed
                      ? "bg-[#D1FAE5] text-[#065F46]"
                      : pushEnabled && (isPushMuted || isPushSnoozed)
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : pushPermission === "denied"
                      ? "bg-[#FEE2E2] text-[#991B1B]"
                      : needsIosHomeScreen
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : "bg-white text-[#5C5550] border border-[#E4D8C8]"
                  }`}
                >
                  {pushEnabled
                    ? isPushMuted
                      ? "Muted"
                      : isPushSnoozed
                      ? `Snoozed`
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
                      <span className="text-[11px] font-bold text-[#78350F]">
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
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#1E6B52] text-white text-[11px] font-extrabold shrink-0"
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
                          className="min-h-[34px] rounded-xl bg-white border border-[#E4D8C8] text-[#231F1D] text-[11px] font-bold hover:border-[#C2410C] disabled:opacity-60"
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
                        className="min-h-[34px] rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[#78350F] text-[11px] font-extrabold disabled:opacity-60"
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
                      className="tap-target rounded-xl bg-[#1E6B52] hover:bg-[#16523F] text-white font-bold py-2 text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Send Test Alert
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={handleDisablePush}
                      className="tap-target rounded-xl bg-white border border-[#E4D8C8] text-[#9A3412] font-bold py-2 text-xs flex items-center justify-center disabled:opacity-60"
                    >
                      Turn Off Alerts
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={pushBusy || (!needsIosHomeScreen && (!pushConfigured || pushPermission === "denied"))}
                  onClick={enableWebPush}
                  className="tap-target w-full rounded-xl bg-[#1E6B52] hover:bg-[#16523F] text-white font-bold py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {needsIosHomeScreen ? (
                    <>
                      <Smartphone className="w-4 h-4" />
                      Open iPhone Home Screen Guide
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      {pushBusy ? "Enabling..." : "Enable Push Alerts"}
                    </>
                  )}
                </button>
              )}
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setShowIosGuide(true);
                }}
                className="tap-target w-full rounded-2xl bg-white border border-[#E4D8C8] font-bold py-2.5 text-sm flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4 text-amber-700" />
                iPhone &ldquo;Add to Home Screen&rdquo; Guide
              </button>
            </div>

            <button
              type="button"
              onClick={logout}
              className="tap-target w-full rounded-2xl bg-white border-2 border-[#E4D8C8] text-[#9A3412] font-extrabold py-2.5 flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        )}
      </div>
      <HomeCustomizerModal
        open={homeModalOpen}
        onClose={() => setHomeModalOpen(false)}
      />
    </div>
  );
}
