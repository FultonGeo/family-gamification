"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Crown,
  Plus,
  Clock,
  CheckCircle2,
  X,
  Trophy,
  Search,
  Settings,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { QuestGameModal } from "@/components/QuestGameCard";
import { InfoTip } from "@/components/InfoTip";
import { normalizeCircleSettings, type CircleSettings } from "@/lib/circle-settings";
import type { QuestListItem } from "@/lib/types";

interface QuestTemplate {
  id: string;
  questType: "main" | "side" | "bounty";
  gameType: string;
  title: string;
  promptText: string;
  xpReward: number;
  durationHours: number;
  targetRole: string | null;
}

const GAME_LABELS: Record<string, string> = {
  pass_the_story: "Pass the Story",
  two_truths: "Two Truths & A Tall Tale",
  who_said_it: "Who Said It?",
  geo_guess: "Geo-Guess",
  then_vs_now: "Then vs. Now",
  mystery_sound: "Mystery Sound",
  light_up_map: "Light Up the Map",
  family_trivia: "Family Trivia",
};

export default function QuestLogPage() {
  const { activeCircle, showToast } = useApp();
  const isHost = activeCircle?.role === "owner" || activeCircle?.role === "admin";
  const [circleSettings, setCircleSettings] = useState<CircleSettings>(() =>
    normalizeCircleSettings(activeCircle?.settings)
  );
  const [quests, setQuests] = useState<QuestListItem[]>([]);
  const [templates, setTemplates] = useState<QuestTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeQuestId, setActiveQuestId] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerFilter, setPickerFilter] = useState<"all" | "main" | "side" | "bounty">("all");
  const [pickerSearch, setPickerSearch] = useState("");
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customType, setCustomType] = useState<"main" | "side" | "bounty">("side");
  const [customGame, setCustomGame] = useState("pass_the_story");
  const [customTitle, setCustomTitle] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [customXp, setCustomXp] = useState(100);
  const [showCompleted, setShowCompleted] = useState(() =>
    normalizeCircleSettings(activeCircle?.settings).showCompletedQuestsByDefault
  );

  const loadQuests = useCallback(async () => {
    if (!activeCircle) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/quests?circleId=${encodeURIComponent(activeCircle.id)}&includeTemplates=true`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setQuests(data.quests || []);
      setTemplates(data.templates || []);
      if (data.circleSettings) {
        const norm = normalizeCircleSettings(data.circleSettings);
        setCircleSettings(norm);
        if (norm.showCompletedQuestsByDefault) setShowCompleted(true);
      }
    } finally {
      setLoading(false);
    }
  }, [activeCircle]);

  useEffect(() => {
    loadQuests();
  }, [loadQuests]);

  const launchTemplate = async (tpl: QuestTemplate) => {
    if (!activeCircle) return;
    const res = await fetch("/api/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ circleId: activeCircle.id, templateId: tpl.id }),
    });
    if (res.ok) {
      showToast(`Launched "${tpl.title}"!`);
      setShowPicker(false);
      await loadQuests();
    }
  };

  const launchCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !customTitle.trim() || !customPrompt.trim()) return;
    const res = await fetch("/api/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        questType: customType,
        gameType: customGame,
        title: customTitle.trim(),
        promptText: customPrompt.trim(),
        xpReward: customXp,
        durationHours:
          (customType === "main"
            ? circleSettings.mainQuestDurationDays
            : customType === "bounty"
            ? circleSettings.bountyDurationDays
            : circleSettings.sideQuestDurationDays) * 24,
      }),
    });
    if (res.ok) {
      showToast(`Posted "${customTitle.trim()}"!`);
      setShowCustomModal(false);
      setCustomTitle("");
      setCustomPrompt("");
      await loadQuests();
    }
  };

  const activeQuests = quests.filter((q) => q.status === "active");
  const completedQuests = quests.filter((q) => q.status !== "active");
  const bounties = activeQuests.filter((q) => q.questType === "bounty");
  const mainQuests = activeQuests.filter((q) => q.questType === "main");
  const sideQuests = activeQuests.filter((q) => q.questType === "side");
  const filteredTemplates = templates.filter((t) => {
    if (pickerFilter !== "all" && t.questType !== pickerFilter) return false;
    if (pickerSearch.trim()) {
      const s = pickerSearch.toLowerCase();
      return (
        t.title.toLowerCase().includes(s) ||
        t.promptText.toLowerCase().includes(s) ||
        t.id.toLowerCase().includes(s)
      );
    }
    return true;
  });

  const renderCard = (q: QuestListItem, accentClass: string) => (
    <button
      key={q.id}
      type="button"
      onClick={() => setActiveQuestId(q.id)}
      className={`tap-target w-full text-left fqh-card p-4 space-y-2 border-l-8 ${accentClass} hover:shadow-md transition`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-full bg-[#FBF9F5] border border-[#E6DDD0] text-[#231F1D]">
          {GAME_LABELS[q.gameType] || q.gameType}
        </span>
        <span className="text-xs font-extrabold text-[#92400E] bg-[#FEF3C7] px-2.5 py-0.5 rounded-full">
          {q.xpReward} XP
        </span>
      </div>
      <h3 className="text-lg font-extrabold leading-snug text-[#231F1D]">{q.title}</h3>
      <p className="text-sm text-[#5C5550] line-clamp-2">{q.promptText}</p>
      <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#5C5550]">
        <span className="flex items-center gap-1">
          {q.hasSubmitted ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#14532D] border border-[#A7F3D0]">
              <CheckCircle2 className="w-3.5 h-3.5" /> Done ✓
            </span>
          ) : (
            <span className="text-[#9A3412] flex items-center gap-1">
              <Clock className="w-4 h-4" /> {q.submissionCount} entries waiting
            </span>
          )}
        </span>
        <span className="text-[#231F1D] underline">
          {q.hasSubmitted ? "View →" : "Open Quest →"}
        </span>
      </div>
    </button>
  );

  return (
    <AppShell hintText="Tap any quest card to share a short voice story or photo. Browse 75+ starter ideas or invent your own family quest!">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <div>
              <h1 className="text-2xl font-extrabold text-[#231F1D]">Quest Log</h1>
              <p className="text-sm text-[#5C5550]">
                Turn-based stories, baby milestones &amp; scavenger hunts!
              </p>
            </div>
            <InfoTip
              title="How Family Quests Work"
              summary="Low-pressure weekly prompts that turn family memories into fun mini-games and Vault keepsakes."
              steps={[
                { icon: "👑", label: "VIP Bounties", text: "Special spotlights celebrating grandparents & VIP members — interacting earns a 1.5x XP bonus!" },
                { icon: "📖", label: "Main Quests", text: "Weekly circle-wide games like Pass the Story, Two Truths & Who Said It." },
                { icon: "⚡", label: "Side Quests", text: "Quick photo, sound, or memory prompts you can finish in under a minute." },
              ]}
            />
          </div>
          {(circleSettings.allowMembersToCreateQuests || isHost) && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setCustomType("side");
                  setShowCustomModal(true);
                }}
                className="tap-target rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Create Quest
              </button>
              <button
                onClick={() => setShowPicker(true)}
                className="tap-target rounded-2xl bg-[#231F1D] text-white font-extrabold px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-[#FCD34D]" />
                Library ({templates.length || 76})
              </button>
            </div>
          )}
        </div>

        {/* Auto-Schedule Cadence Pill */}
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] px-3.5 py-2.5 text-xs font-semibold text-[#78350F] flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <span>
              {circleSettings.autoScheduleQuests ? (
                <>
                  <strong>Auto-Scheduled:</strong> Main Quests &amp; VIP Bounties stay active for{" "}
                  {circleSettings.mainQuestDurationDays}d • Side Quests stay active for{" "}
                  {circleSettings.sideQuestDurationDays}d (new one every{" "}
                  {circleSettings.sideQuestCadenceDays}d).
                </>
              ) : (
                <>
                  <strong>Auto-scheduling is off</strong> — launch quests anytime from the Library or Create Quest.
                </>
              )}
            </span>
          </div>
          {isHost && (
            <Link
              href="/settings"
              className="shrink-0 inline-flex items-center gap-1 font-extrabold text-[#9A3412] hover:underline whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </Link>
          )}
        </div>

        {loading && <p className="text-center py-8 text-[#5C5550]">Loading quests...</p>}

        {/* Dad & VIP Spotlights */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
              <Crown className="w-5 h-5 text-[#B45309]" />
              Dad &amp; VIP Spotlights
            </h2>
            {(circleSettings.allowMembersToCreateQuests || isHost) && (
              <button
                onClick={() => {
                  setCustomType("bounty");
                  setCustomXp(150);
                  setShowCustomModal(true);
                }}
                className="text-xs font-extrabold text-[#9A3412] underline tap-target px-2"
              >
                + Post Bounty
              </button>
            )}
          </div>
          {bounties.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#5C5550]">
              No spotlight bounties yet. Tap &ldquo;+ Post Bounty&rdquo; to ask a special elder question!
            </p>
          ) : (
            <div className="space-y-3">
              {bounties.map((q) => renderCard(q, "border-l-[#F59E0B]"))}
            </div>
          )}
        </section>

        {/* Main Quests */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
            <Trophy className="w-5 h-5 text-[#C2410C]" />
            Main Quests (Memory Books)
          </h2>
          {mainQuests.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#5C5550]">
              Pick a Main Quest from the Library button above!
            </p>
          ) : (
            <div className="space-y-3">
              {mainQuests.map((q) => renderCard(q, "border-l-[#C2410C]"))}
            </div>
          )}
        </section>

        {/* Side Quests */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
            <Sparkles className="w-5 h-5 text-[#1E6B52]" />
            Side Quests &amp; Micro-Hunts
          </h2>
          {sideQuests.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#5C5550]">
              Fresh side quests arrive every other day — or launch one right now!
            </p>
          ) : (
            <div className="space-y-3">
              {sideQuests.map((q) => renderCard(q, "border-l-[#1E6B52]"))}
            </div>
          )}
        </section>

        {/* Completed Quests Archive */}
        {completedQuests.length > 0 && (
          <section className="space-y-2.5 pt-2">
            <div>
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="text-sm font-extrabold text-[#5C5550] underline tap-target px-1"
              >
                {showCompleted ? "Hide" : "Show"} Completed Quests ({completedQuests.length})
              </button>
              <p className="text-xs text-[#5C5550] px-1">
                Quests move here once their active timer ends — you can still open them to view answers
                {circleSettings.allowLateQuestSubmissions ? " or submit a late entry" : ""}.
              </p>
            </div>
            {showCompleted && (
              <div className="space-y-3 opacity-90">
                {completedQuests.map((q) => renderCard(q, "border-l-stone-400"))}
              </div>
            )}
          </section>
        )}
      </div>

      {activeQuestId && (
        <QuestGameModal
          questId={activeQuestId}
          onClose={() => setActiveQuestId(null)}
          onUpdated={loadQuests}
        />
      )}

      {/* Expanded Starter Prompt Library Picker */}
      {showPicker && (
        <div className="fixed inset-0 z-[120] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-xl max-h-[90dvh] rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-3 safe-pb border-2 border-[#E6DDD0]">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-[#231F1D]">
                Quest Library ({templates.length})
              </h2>
              <button
                onClick={() => setShowPicker(false)}
                className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#5C5550] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search baby, road trip, recipe, joke..."
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] pl-9 pr-3 py-2.5 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "main", "side", "bounty"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setPickerFilter(f)}
                  className={`min-h-[36px] rounded-full px-3.5 text-xs font-extrabold capitalize ${
                    pickerFilter === f ? "bg-[#C2410C] text-white" : "bg-[#F3EDE2] text-[#231F1D]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto space-y-2.5 pr-1">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <span className="text-[#9A3412]">
                      {tpl.id} • {GAME_LABELS[tpl.gameType] || tpl.gameType}
                    </span>
                    <span className="text-[#78350F]">{tpl.xpReward} XP</span>
                  </div>
                  <h3 className="font-extrabold text-base text-[#231F1D]">{tpl.title}</h3>
                  <p className="text-sm text-[#5C5550]">{tpl.promptText}</p>
                  <button
                    onClick={() => launchTemplate(tpl)}
                    className="tap-target w-full rounded-xl bg-[#231F1D] hover:bg-[#3A3330] text-white font-extrabold text-xs py-2"
                  >
                    Launch Quest in {activeCircle?.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Custom Quest / Bounty Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-[120] bg-[#231F1D]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={launchCustom}
            className="bg-white w-full max-w-md rounded-3xl p-5 space-y-3.5 border-2 border-[#E6DDD0] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-[#231F1D]">Create a Custom Quest</h2>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="w-10 h-10 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customType}
                onChange={(e) => setCustomType(e.target.value as "main" | "side" | "bounty")}
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 min-h-[46px]"
              >
                <option value="side">Side Quest</option>
                <option value="main">Main Quest</option>
                <option value="bounty">VIP Bounty</option>
              </select>
              <select
                value={customGame}
                onChange={(e) => setCustomGame(e.target.value)}
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-2.5 min-h-[46px]"
              >
                <option value="pass_the_story">Story / Photo</option>
                <option value="who_said_it">Who Said It?</option>
                <option value="two_truths">Two Truths</option>
                <option value="mystery_sound">Mystery Sound</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Title (e.g., Baby's First Halloween Outfit)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
            />
            <textarea
              rows={3}
              required
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Describe the prompt or question for your family..."
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
            />
            <button
              type="submit"
              className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-base py-3"
            >
              Launch Quest ({customXp} XP)
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}
