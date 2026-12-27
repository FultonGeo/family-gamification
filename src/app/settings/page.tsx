"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Settings,
  ScrollText,
  ShieldCheck,
  Trophy,
  Map as MapIcon,
  RotateCw,
  Save,
  Lock,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  CIRCLE_TYPE_OPTIONS,
  DEFAULT_CIRCLE_SETTINGS,
  normalizeCircleSettings,
  type CircleSettings,
} from "@/lib/circle-settings";

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={`tap-target flex items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] px-4 py-3 ${
        disabled ? "opacity-70 cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <div className="min-w-0">
        <p className="font-bold text-sm text-[#231F1D]">{label}</p>
        <p className="text-[11px] text-[#5C5550] leading-snug">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 accent-[#1E6B52] shrink-0"
      />
    </label>
  );
}

export default function CircleSettingsPage() {
  const { activeCircle, refreshSession, showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [isHost, setIsHost] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);

  const [circleName, setCircleName] = useState("");
  const [circleType, setCircleType] = useState("primary_household");
  const [requireApproval, setRequireApproval] = useState(true);
  const [settings, setSettings] = useState<CircleSettings>({
    ...DEFAULT_CIRCLE_SETTINGS,
  });

  const loadSettings = useCallback(async () => {
    if (!activeCircle) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/circles/${encodeURIComponent(activeCircle.id)}/settings`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setIsHost(Boolean(data.isHost));
      setCircleName(data.circle?.name || activeCircle.name);
      setCircleType(data.circle?.circleType || "primary_household");
      setRequireApproval(data.circle?.requireApproval !== false);
      setSettings(normalizeCircleSettings(data.settings));
    } finally {
      setLoading(false);
    }
  }, [activeCircle]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const update = <K extends keyof CircleSettings>(key: K, value: CircleSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeCircle || !isHost) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/circles/${encodeURIComponent(activeCircle.id)}/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: circleName.trim() || undefined,
            circleType,
            requireApproval,
            settings,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings.");
      setCircleName(data.circle.name);
      setCircleType(data.circle.circleType);
      setRequireApproval(Boolean(data.circle.requireApproval));
      setSettings(normalizeCircleSettings(data.settings));
      await refreshSession();
      showToast("Circle settings saved!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!activeCircle || !isHost) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm("Reset all Circle settings back to their open-source defaults?")
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/circles/${encodeURIComponent(activeCircle.id)}/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resetDefaults: true }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not reset settings.");
      setSettings(normalizeCircleSettings(data.settings));
      await refreshSession();
      showToast("Settings reset to defaults!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not reset settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleRotateInvite = async () => {
    if (!activeCircle || !isHost) return;
    setRotating(true);
    try {
      const res = await fetch(
        `/api/circles/${encodeURIComponent(activeCircle.id)}/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rotateInviteToken: true }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not rotate invite link.");
      await refreshSession();
      showToast("Invite link rotated! Old invite links no longer work.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not rotate invite link.");
    } finally {
      setRotating(false);
    }
  };

  const readOnly = !isHost;

  return (
    <AppShell hintText="Customize quest schedules, XP goals, privacy rules, and map features for your Circle.">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Header */}
        <div className="space-y-2">
          <Link
            href="/circles"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5C5550] hover:text-[#C2410C]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Circles
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-extrabold text-[#231F1D] flex items-center gap-2">
                <Settings className="w-6 h-6 text-[#C2410C]" />
                Circle Admin Settings
              </h1>
              <p className="text-sm text-[#5C5550]">
                Customize how your family Circle works — quests, privacy, XP goals, and map features.
              </p>
            </div>
            {activeCircle && (
              <span className="text-xs font-extrabold px-3 py-1.5 rounded-full bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/40">
                {activeCircle.name}
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <p className="text-center py-10 text-[#5C5550]">Loading settings...</p>
        ) : (
          <>
            {readOnly && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 text-xs font-semibold text-[#78350F] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                Only the Circle Host (admin) can change these settings. You&apos;re viewing them read-only.
              </div>
            )}

            {/* 1. Circle Identity */}
            <section className="fqh-card p-5 space-y-3.5">
              <h2 className="text-lg font-extrabold text-[#231F1D]">Circle Identity</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Circle Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    disabled={readOnly}
                    value={circleName}
                    onChange={(e) => setCircleName(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Circle Type
                  </label>
                  <select
                    disabled={readOnly}
                    value={circleType}
                    onChange={(e) => setCircleType(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm min-h-[44px] disabled:opacity-70"
                  >
                    {CIRCLE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* 2. Quests & Mission Schedule */}
            <section className="fqh-card p-5 space-y-3.5">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <ScrollText className="w-5 h-5 text-[#C2410C]" />
                Quests &amp; Mission Schedule
              </h2>

              <ToggleRow
                label="Auto-Schedule New Quests"
                description="Automatically keep Main Quests, VIP Bounties, and Side Quests stocked on your Circle's rhythm."
                checked={settings.autoScheduleQuests}
                disabled={readOnly}
                onChange={(v) => update("autoScheduleQuests", v)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Side Quest Active Duration (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={readOnly}
                    value={settings.sideQuestDurationDays}
                    onChange={(e) =>
                      update("sideQuestDurationDays", Number(e.target.value) || 7)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                  <p className="text-[10px] text-[#5C5550] mt-0.5">
                    Default: 7 days (1 week) before moving to Completed.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Main Quest Active Duration (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={readOnly}
                    value={settings.mainQuestDurationDays}
                    onChange={(e) =>
                      update("mainQuestDurationDays", Number(e.target.value) || 7)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    VIP Bounty Active Duration (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={readOnly}
                    value={settings.bountyDurationDays}
                    onChange={(e) =>
                      update("bountyDurationDays", Number(e.target.value) || 7)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    New Side Quest Every (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    disabled={readOnly}
                    value={settings.sideQuestCadenceDays}
                    onChange={(e) =>
                      update("sideQuestCadenceDays", Number(e.target.value) || 2)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Max Active Side Quests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    disabled={readOnly}
                    value={settings.maxActiveSideQuests}
                    onChange={(e) =>
                      update("maxActiveSideQuests", Number(e.target.value) || 2)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Completed Quest Archive Retention
                  </label>
                  <select
                    disabled={readOnly}
                    value={settings.completedQuestRetentionDays}
                    onChange={(e) =>
                      update("completedQuestRetentionDays", Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm min-h-[44px] disabled:opacity-70"
                  >
                    <option value={0}>Keep forever</option>
                    <option value={7}>Hide after 7 days</option>
                    <option value={14}>Hide after 14 days</option>
                    <option value={30}>Hide after 30 days</option>
                    <option value={90}>Hide after 90 days</option>
                    <option value={365}>Hide after 1 year</option>
                  </select>
                </div>
              </div>

              <ToggleRow
                label="Allow Late Entries on Completed Quests"
                description="Let family members still answer and earn XP on quests after their timer finishes."
                checked={settings.allowLateQuestSubmissions}
                disabled={readOnly}
                onChange={(v) => update("allowLateQuestSubmissions", v)}
              />
              <ToggleRow
                label="Expand Completed Quests by Default"
                description="Automatically show the Completed Quests archive section without tapping 'Show'."
                checked={settings.showCompletedQuestsByDefault}
                disabled={readOnly}
                onChange={(v) => update("showCompletedQuestsByDefault", v)}
              />
              <ToggleRow
                label="Allow Members to Create Quests & Missions"
                description="When off, only the Circle Host can create custom quests or drop new map missions."
                checked={settings.allowMembersToCreateQuests}
                disabled={readOnly}
                onChange={(v) => update("allowMembersToCreateQuests", v)}
              />
            </section>

            {/* 3. Privacy, Safety & Invites */}
            <section className="fqh-card p-5 space-y-3.5">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <ShieldCheck className="w-5 h-5 text-[#1E6B52]" />
                Privacy, Safety &amp; Invites
              </h2>

              <ToggleRow
                label="Require Host Approval for New Invitees"
                description="Anyone opening your invite link waits in a holding lobby until you approve them."
                checked={requireApproval}
                disabled={readOnly}
                onChange={setRequireApproval}
              />
              <ToggleRow
                label="Allow Exact Street Home Pins"
                description="When off, home pins are shifted to approximate city level and street addresses are hidden."
                checked={settings.allowExactHomePins}
                disabled={readOnly}
                onChange={(v) => update("allowExactHomePins", v)}
              />

              <div>
                <label className="block text-xs font-bold text-[#5C5550] mb-1">
                  Default Care Spot Auto-Expiry
                </label>
                <select
                  disabled={readOnly}
                  value={settings.defaultCareSpotDays}
                  onChange={(e) =>
                    update("defaultCareSpotDays", Number(e.target.value))
                  }
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm min-h-[44px] disabled:opacity-70"
                >
                  <option value={3}>3 days</option>
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                  <option value={30}>30 days</option>
                </select>
              </div>

              {isHost && (
                <button
                  type="button"
                  disabled={rotating}
                  onClick={handleRotateInvite}
                  className="tap-target w-full rounded-xl bg-white border border-[#E6DDD0] text-[#231F1D] font-bold py-2.5 text-sm flex items-center justify-center gap-2 hover:bg-[#FFF7ED] disabled:opacity-50"
                >
                  <RotateCw className="w-4 h-4 text-[#C2410C]" />
                  {rotating
                    ? "Rotating Link..."
                    : "Rotate Invite Link (Invalidate Old Links)"}
                </button>
              )}
            </section>

            {/* 4. XP, Streaks & Team Goals */}
            <section className="fqh-card p-5 space-y-3.5">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <Trophy className="w-5 h-5 text-[#B45309]" />
                XP, Streaks &amp; Team Goals
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Weekly Team Co-op Goal (XP)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={10000}
                    step={50}
                    disabled={readOnly}
                    value={settings.weeklyCoopGoalXp}
                    onChange={(e) =>
                      update("weeklyCoopGoalXp", Number(e.target.value) || 500)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Monthly Streak Shields
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    disabled={readOnly}
                    value={settings.monthlyStreakShields}
                    onChange={(e) =>
                      update("monthlyStreakShields", Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Daily Spark Bonus (XP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    disabled={readOnly}
                    value={settings.dailySparkBonusXp}
                    onChange={(e) =>
                      update("dailySparkBonusXp", Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Daily Streak Grace Window (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    disabled={readOnly}
                    value={settings.dailyStreakGraceDays}
                    onChange={(e) =>
                      update("dailyStreakGraceDays", Number(e.target.value) || 2)
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm disabled:opacity-70"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#5C5550] mb-1">
                    Senior VIP XP Multiplier
                  </label>
                  <select
                    disabled={readOnly}
                    value={settings.seniorVipXpMultiplier}
                    onChange={(e) =>
                      update("seniorVipXpMultiplier", Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm min-h-[44px] disabled:opacity-70"
                  >
                    <option value={1}>1.0x (No bonus)</option>
                    <option value={1.25}>1.25x bonus</option>
                    <option value={1.5}>1.5x bonus (Default)</option>
                    <option value={2}>2.0x bonus</option>
                  </select>
                </div>
              </div>
            </section>

            {/* 5. Map & Feature Toggles */}
            <section className="fqh-card p-5 space-y-3">
              <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                <MapIcon className="w-5 h-5 text-[#C2410C]" />
                Map &amp; Feature Toggles
              </h2>
              <p className="text-xs text-[#5C5550]">
                Turn optional modules on or off to tailor the app for your family or community.
              </p>

              <div>
                <label className="block text-xs font-bold text-[#5C5550] mb-1">
                  Default Map View
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["3d", "2d"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={readOnly}
                      onClick={() => update("defaultMapView", mode)}
                      className={`min-h-[42px] rounded-xl text-sm font-extrabold border-2 transition ${
                        settings.defaultMapView === mode
                          ? "bg-[#231F1D] text-[#FCD34D] border-[#231F1D]"
                          : "bg-[#FBF9F5] text-[#5C5550] border-[#E6DDD0]"
                      } disabled:opacity-70`}
                    >
                      {mode === "3d" ? "3D Tilted Map" : "2D Top-Down Map"}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                label="Real 3D Drone View"
                description="Show the photorealistic Google Maps 3D drone orbit button on pinned homes."
                checked={settings.enableDrone3dView}
                disabled={readOnly}
                onChange={(v) => update("enableDrone3dView", v)}
              />
              <ToggleRow
                label="Map Missions (GTA-Style Blips)"
                description="Display active family quest blips directly on the Map tab."
                checked={settings.enableMapMissions}
                disabled={readOnly}
                onChange={(v) => update("enableMapMissions", v)}
              />
              <ToggleRow
                label="Real-Place Drops"
                description="Enable the Drops mode for local parks, museums, and family-planted trivia spots."
                checked={settings.enableRealPlaceDrops}
                disabled={readOnly}
                onChange={(v) => update("enableRealPlaceDrops", v)}
              />
              <ToggleRow
                label="US Geo-Radar Scavenger Hunt"
                description="Enable the hot/cold US landmark scavenger hunt game on the Map."
                checked={settings.enableGeoRadar}
                disabled={readOnly}
                onChange={(v) => update("enableGeoRadar", v)}
              />
              <ToggleRow
                label="Temporary Care Spots"
                description="Allow hospital, recovery, and gathering pins with voice wishes."
                checked={settings.enableCareSpots}
                disabled={readOnly}
                onChange={(v) => update("enableCareSpots", v)}
              />
              <ToggleRow
                label="Memorial Ofrendas"
                description="Enable permanent candle altars and remembrance pins for loved ones."
                checked={settings.enableMemorials}
                disabled={readOnly}
                onChange={(v) => update("enableMemorials", v)}
              />
              <ToggleRow
                label="Porch Theme Songs"
                description="Play 30-second theme song previews when visiting a family member's home."
                checked={settings.enablePorchMusic}
                disabled={readOnly}
                onChange={(v) => update("enablePorchMusic", v)}
              />
            </section>

            {/* Save / Reset Actions */}
            {isHost && (
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="tap-target flex-1 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-3.5 flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
                >
                  <Save className="w-5 h-5" />
                  {saving ? "Saving Settings..." : "Save Settings"}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleReset}
                  className="tap-target sm:w-auto px-5 rounded-2xl bg-white border-2 border-[#E6DDD0] text-[#5C5550] hover:text-[#231F1D] font-extrabold py-3.5 text-sm disabled:opacity-60"
                >
                  Reset Defaults
                </button>
              </div>
            )}
          </>
        )}
      </form>
    </AppShell>
  );
}
