"use client";

import React, { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AppShell as Shell } from "@/components/AppShell";
import type { CircleMember } from "@/lib/types";
import { nextTitleInfo } from "@/lib/titles";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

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

  // Direct one-tap sign-in link generator (great for texting Dad or family!)
  const [directName, setDirectName] = useState("");
  const [directEmail, setDirectEmail] = useState("");
  const [directRel, setDirectRel] = useState("");
  const [directVip, setDirectVip] = useState(false);
  const [generatingDirect, setGeneratingDirect] = useState(false);
  const [directResult, setDirectResult] = useState<{
    url: string;
    message: string;
    name: string;
  } | null>(null);

  const loadMembers = useCallback(async () => {
    if (!activeCircle) return;
    const res = await fetch(`/api/circles/${activeCircle.id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setMembers(data.members || []);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/join/${data.circle.inviteToken}`;
    setInviteUrl(url);
    QRCode.toDataURL(url, { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [activeCircle]);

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
        // User cancelled or share failed — fall through to clipboard if needed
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

  const enableWebPush = async () => {
    const pubKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!pubKey || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      showToast("Push requires installing the app on iOS 16.4+ or using a supported browser.");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        showToast("Notifications were declined — we'll use email digests as fallback.");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pubKey) as BufferSource,
      });
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      setPushEnabled(true);
      showToast("Push alerts enabled!");
    } catch {
      showToast("Could not enable push alerts here.");
    }
  };

  const titleMeta = user ? nextTitleInfo(user.xp) : null;

  return (
    <Shell hintText="Here you can invite family with a QR code or a personal one-tap text link, adjust Large Text and Audio Hints, and see everyone's titles and streak shields.">
      <div className="space-y-6">
        {/* Profile XP & Titles */}
        {user && (
          <section className="fqh-card p-5 space-y-3 bg-[#0B1221] text-[#FDFBF7] border-amber-400/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase text-amber-300">
                  {user.isSeniorVip ? "★ VIP Family Member" : "Family Member"}
                </p>
                <h1 className="text-2xl font-extrabold">{user.displayName}</h1>
                <p className="text-sm text-slate-300">{user.cityLabel || user.email}</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-extrabold text-amber-400">{user.xp} XP</div>
                <div className="text-xs font-bold text-amber-100">{user.activeTitle}</div>
              </div>
            </div>

            {titleMeta?.next && (
              <p className="text-xs text-slate-300">
                <Award className="inline w-4 h-4 text-amber-400 mr-1" />
                {titleMeta.remaining} XP to unlock <strong>{titleMeta.next}</strong>
              </p>
            )}

            <div className="flex flex-wrap gap-1.5 pt-1">
              {user.unlockedTitles.map((t) => (
                <span
                  key={t}
                  className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40"
                >
                  {t}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Active Circle Streak Shields */}
        {activeCircle && (
          <section className="fqh-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-700" />
                {activeCircle.name}
              </h2>
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <span className="flex items-center gap-1 text-amber-700">
                  <Flame className="w-4 h-4" />
                  {activeCircle.streakWeeks}w
                </span>
                <span className="flex items-center gap-1 text-[#047857]">
                  <ShieldCheck className="w-4 h-4" />
                  {activeCircle.streakShields} Shields
                </span>
              </div>
            </div>
            <p className="text-sm text-[#57534E]">
              Monthly Streak Shields automatically protect your Circle&apos;s weekly streak during vacations or quiet weeks.
            </p>

            {/* Invite Link & QR Code */}
            <div className="rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-4 space-y-3 text-center">
              <p className="font-bold text-sm">Invite Family to {activeCircle.name}</p>
              {qrDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="Circle Invite QR Code"
                  className="w-40 h-40 mx-auto rounded-xl border border-[#E4D8C8] bg-white p-1"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={shareInvite}
                  className="tap-target w-full rounded-xl bg-[#D97706] text-white font-bold py-2.5 flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4" />
                  Share Invite Link
                </button>
                <button
                  onClick={copyInvite}
                  className="tap-target w-full rounded-xl bg-[#0B1221] text-amber-300 font-bold py-2.5 flex items-center justify-center gap-2"
                >
                  <Copy className="w-4 h-4" />
                  Copy Invite Link
                </button>
              </div>
            </div>

            {/* Direct One-Tap Sign-In Link for Dad / Family */}
            <form
              onSubmit={createDirectLink}
              className="rounded-2xl bg-amber-50/70 border border-amber-300 p-4 space-y-3"
            >
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-700" />
                  Send Dad / Family Member a One-Tap Sign-In Link
                </h3>
                <p className="text-xs text-[#57534E]">
                  Creates a personal 24-hour link you can text via iMessage — skips typing an email or password!
                </p>
              </div>
              <input
                type="text"
                required
                value={directName}
                onChange={(e) => setDirectName(e.target.value)}
                placeholder="Name (e.g., Dad / George)"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
              />
              <input
                type="email"
                required
                value={directEmail}
                onChange={(e) => setDirectEmail(e.target.value)}
                placeholder="Email (used as their account ID)"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
              />
              <input
                type="text"
                value={directRel}
                onChange={(e) => setDirectRel(e.target.value)}
                placeholder="Relationship Label (e.g., Nick's Dad)"
                className="w-full rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
              />
              <label className="tap-target flex items-center justify-between gap-3 rounded-xl bg-white border border-amber-200 px-3 py-2.5 cursor-pointer">
                <span className="text-sm font-bold">
                  Senior VIP Mode (Large Text + Audio Hints)
                </span>
                <input
                  type="checkbox"
                  checked={directVip}
                  onChange={(e) => setDirectVip(e.target.checked)}
                  className="w-5 h-5 accent-amber-600"
                />
              </label>
              <button
                type="submit"
                disabled={generatingDirect || !directName.trim() || !directEmail.trim()}
                className="tap-target w-full rounded-xl bg-[#0B1221] text-amber-300 font-bold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {generatingDirect ? "Creating Link..." : "Create One-Tap Sign-In Link"}
              </button>

              {directResult && (
                <div className="rounded-xl bg-white border border-emerald-300 p-3 space-y-2">
                  <p className="text-xs font-semibold text-emerald-900">{directResult.message}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={shareDirectLink}
                      className="tap-target w-full rounded-xl bg-[#047857] text-white font-bold py-2 text-sm flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4" />
                      Share via Text / iMessage
                    </button>
                    <button
                      type="button"
                      onClick={copyDirectLink}
                      className="tap-target w-full rounded-xl bg-[#F5EFE6] border border-[#E4D8C8] text-[#1C1917] font-bold py-2 text-sm flex items-center justify-center gap-1.5"
                    >
                      <Copy className="w-4 h-4" />
                      Copy Link
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Members with Relationship Labels */}
            <div className="space-y-2">
              <h3 className="font-extrabold text-sm text-[#57534E] uppercase tracking-wide">
                Members ({members.length})
              </h3>
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="rounded-2xl bg-white border border-[#E4D8C8] p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-extrabold text-base">
                      {m.displayName}{" "}
                      {m.isSeniorVip && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">
                          ★ VIP
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#57534E]">{m.relationshipLabel}</p>
                  </div>
                  <span className="text-xs font-bold text-amber-800">{m.activeTitle}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Create New Circle */}
        <form onSubmit={createCircle} className="fqh-card p-5 space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Plus className="w-5 h-5 text-amber-700" />
            Create a New Circle
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCircleName}
              onChange={(e) => setNewCircleName(e.target.value)}
              placeholder="e.g., Extended Cousins"
              className="flex-1 rounded-xl border border-[#E4D8C8] bg-white px-3 py-2.5"
            />
            <button
              type="submit"
              disabled={creatingCircle || !newCircleName.trim()}
              className="tap-target rounded-xl bg-[#D97706] text-white font-bold px-4 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>

        {/* Senior Accessibility & iOS Settings */}
        {user && (
          <section className="fqh-card p-5 space-y-3">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#047857]" />
              Accessibility &amp; iPhone App
            </h2>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base">Large Easy-Read Text</span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.largeText}
                onChange={(e) => updatePref("largeText", e.target.checked)}
                className="w-6 h-6 accent-amber-600"
              />
            </label>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-amber-700" />
                Audio Hints on Every Tab
              </span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.audioHints}
                onChange={(e) => updatePref("audioHints", e.target.checked)}
                className="w-6 h-6 accent-amber-600"
              />
            </label>
            <label className="tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#F5EFE6] px-4 py-3 cursor-pointer">
              <span className="font-bold text-base">High Contrast Borders</span>
              <input
                type="checkbox"
                checked={user.accessibilityPrefs.highContrast}
                onChange={(e) => updatePref("highContrast", e.target.checked)}
                className="w-6 h-6 accent-amber-600"
              />
            </label>
            <button
              type="button"
              onClick={enableWebPush}
              className="tap-target w-full rounded-2xl bg-[#047857] text-white font-bold py-3 flex items-center justify-center gap-2"
            >
              <Bell className="w-5 h-5" />
              {pushEnabled ? "Push Alerts Enabled!" : "Enable Push Alerts (iOS 16.4+)"}
            </button>
            <button
              type="button"
              onClick={() => setShowIosGuide(true)}
              className="tap-target w-full rounded-2xl bg-white border border-[#E4D8C8] font-bold py-3 flex items-center justify-center gap-2"
            >
              <Smartphone className="w-5 h-5 text-amber-700" />
              Show iPhone &ldquo;Add to Home Screen&rdquo; Guide
            </button>
          </section>
        )}

        <button
          onClick={logout}
          className="tap-target w-full rounded-2xl bg-white border-2 border-[#E4D8C8] text-[#9A3412] font-extrabold py-3 flex items-center justify-center gap-2"
        >
          <LogOut className="w-5 h-5" />
          Sign Out
        </button>
      </div>
    </Shell>
  );
}
