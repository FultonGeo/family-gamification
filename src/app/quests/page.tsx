"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  Crown,
  Plus,
  Clock,
  CheckCircle2,
  HelpCircle,
  X,
  Trophy,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { QuestGameModal } from "@/components/QuestGameCard";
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

interface TriviaQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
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
  const [quests, setQuests] = useState<QuestListItem[]>([]);
  const [templates, setTemplates] = useState<QuestTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeQuestId, setActiveQuestId] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerFilter, setPickerFilter] = useState<"all" | "main" | "side" | "bounty">("all");
  const [showBountyModal, setShowBountyModal] = useState(false);
  const [bountyTitle, setBountyTitle] = useState("");
  const [bountyPrompt, setBountyPrompt] = useState("");

  // Family Trivia Edition state
  const [triviaOpen, setTriviaOpen] = useState(false);
  const [triviaQuestions, setTriviaQuestions] = useState<TriviaQuestion[]>([]);
  const [triviaAnswers, setTriviaAnswers] = useState<Record<string, string>>({});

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

  const launchBounty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !bountyTitle.trim() || !bountyPrompt.trim()) return;
    const res = await fetch("/api/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        questType: "bounty",
        gameType: "pass_the_story",
        title: bountyTitle.trim(),
        promptText: bountyPrompt.trim(),
        xpReward: 150,
        durationHours: 168,
      }),
    });
    if (res.ok) {
      showToast("Posted new VIP Spotlight Bounty!");
      setShowBountyModal(false);
      setBountyTitle("");
      setBountyPrompt("");
      await loadQuests();
    }
  };

  const openTrivia = async () => {
    if (!activeCircle) return;
    setTriviaOpen(true);
    setTriviaAnswers({});
    const res = await fetch(`/api/trivia?circleId=${encodeURIComponent(activeCircle.id)}`);
    if (res.ok) {
      const data = await res.json();
      setTriviaQuestions(data.questions || []);
    }
  };

  const bounties = quests.filter((q) => q.questType === "bounty");
  const mainQuests = quests.filter((q) => q.questType === "main");
  const sideQuests = quests.filter((q) => q.questType === "side");
  const filteredTemplates =
    pickerFilter === "all" ? templates : templates.filter((t) => t.questType === pickerFilter);

  const renderCard = (q: QuestListItem, accentClass: string) => (
    <button
      key={q.id}
      type="button"
      onClick={() => setActiveQuestId(q.id)}
      className={`tap-target w-full text-left fqh-card p-4 space-y-2 border-l-8 ${accentClass} hover:shadow-md transition`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-full bg-[#F5EFE6] text-[#1C1917]">
          {GAME_LABELS[q.gameType] || q.gameType}
        </span>
        <span className="text-xs font-extrabold text-amber-800">{q.xpReward} XP</span>
      </div>
      <h3 className="text-lg font-extrabold leading-snug">{q.title}</h3>
      <p className="text-sm text-[#57534E] line-clamp-2">{q.promptText}</p>
      <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#57534E]">
        <span className="flex items-center gap-1">
          {q.hasSubmitted ? (
            <span className="text-[#047857] flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Played
            </span>
          ) : (
            <span className="text-amber-700 flex items-center gap-1">
              <Clock className="w-4 h-4" /> {q.submissionCount} entries waiting
            </span>
          )}
        </span>
        <span className="text-[#0B1221] underline">Open Quest →</span>
      </div>
    </button>
  );

  return (
    <AppShell hintText="Tap any quest card below to play or share a short voice story. No rush — take your time!">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Quest Log</h1>
            <p className="text-sm text-[#57534E]">
              Turn-based family stories &amp; quick games — zero pressure.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={openTrivia}
              className="tap-target rounded-2xl bg-[#047857] text-white font-bold px-3.5 py-2 text-sm flex items-center gap-1.5"
            >
              <HelpCircle className="w-4 h-4" />
              Family Trivia
            </button>
            <button
              onClick={() => setShowPicker(true)}
              className="tap-target rounded-2xl bg-[#0B1221] text-amber-300 font-bold px-3.5 py-2 text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              37 Seeds
            </button>
          </div>
        </div>

        {loading && <p className="text-center py-8 text-[#57534E]">Loading quests...</p>}

        {/* Dad & VIP Spotlights */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-600" />
              Dad &amp; VIP Spotlights
            </h2>
            <button
              onClick={() => setShowBountyModal(true)}
              className="text-sm font-bold text-amber-800 underline tap-target px-2"
            >
              + Post Bounty
            </button>
          </div>
          {bounties.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#57534E]">
              No spotlight bounties yet. Tap &ldquo;+ Post Bounty&rdquo; to ask Dad a special question!
            </p>
          ) : (
            <div className="space-y-3">
              {bounties.map((q) => renderCard(q, "border-l-amber-500"))}
            </div>
          )}
        </section>

        {/* Main Quests */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#C2410C]" />
            Main Quests (Memory Books)
          </h2>
          {mainQuests.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#57534E]">
              Launch a Main Quest from the 37 Seeds button above.
            </p>
          ) : (
            <div className="space-y-3">
              {mainQuests.map((q) => renderCard(q, "border-l-[#C2410C]"))}
            </div>
          )}
        </section>

        {/* Side Quests */}
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#047857]" />
            Side Quests &amp; Mini-Games
          </h2>
          {sideQuests.length === 0 ? (
            <p className="fqh-card p-4 text-sm text-[#57534E]">
              Pick a quick 60-second Side Quest from the 37 Seeds library.
            </p>
          ) : (
            <div className="space-y-3">
              {sideQuests.map((q) => renderCard(q, "border-l-[#047857]"))}
            </div>
          )}
        </section>
      </div>

      {/* Active Quest Interactive Modal */}
      {activeQuestId && (
        <QuestGameModal
          questId={activeQuestId}
          onClose={() => setActiveQuestId(null)}
          onUpdated={loadQuests}
        />
      )}

      {/* 37 Starter Prompts Seed Picker */}
      {showPicker && (
        <div className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-[#FDFBF7] w-full max-w-xl max-h-[90dvh] rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-3 safe-pb">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">Starter Quest Library ({templates.length})</h2>
              <button
                onClick={() => setShowPicker(false)}
                className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["all", "main", "side", "bounty"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setPickerFilter(f)}
                  className={`tap-target rounded-full px-3.5 text-sm font-bold capitalize ${
                    pickerFilter === f
                      ? "bg-[#0B1221] text-amber-300"
                      : "bg-[#F5EFE6] text-[#1C1917]"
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
                  className="rounded-2xl bg-white border border-[#E4D8C8] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <span className="text-amber-800">
                      {tpl.id} • {GAME_LABELS[tpl.gameType] || tpl.gameType}
                    </span>
                    <span>{tpl.xpReward} XP</span>
                  </div>
                  <h3 className="font-extrabold text-base">{tpl.title}</h3>
                  <p className="text-sm text-[#57534E]">{tpl.promptText}</p>
                  <button
                    onClick={() => launchTemplate(tpl)}
                    className="tap-target w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-extrabold text-sm py-2"
                  >
                    Launch Quest in {activeCircle?.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Custom VIP Bounty Modal */}
      {showBountyModal && (
        <div className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={launchBounty} className="bg-[#FDFBF7] w-full max-w-md rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">Ask a VIP Bounty</h2>
              <button
                type="button"
                onClick={() => setShowBountyModal(false)}
                className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={bountyTitle}
              onChange={(e) => setBountyTitle(e.target.value)}
              placeholder="Title (e.g., First Apartment Story)"
              className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
            />
            <textarea
              rows={3}
              required
              value={bountyPrompt}
              onChange={(e) => setBountyPrompt(e.target.value)}
              placeholder="e.g., Dad, how did you and Mom find your first apartment?"
              className="w-full rounded-xl border border-[#E4D8C8] bg-white p-3"
            />
            <button
              type="submit"
              className="tap-target w-full rounded-2xl bg-[#D97706] text-white font-extrabold text-lg py-3"
            >
              Post VIP Bounty (150 XP)
            </button>
          </form>
        </div>
      )}

      {/* Family Trivia Edition Modal */}
      {triviaOpen && (
        <div className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#FDFBF7] w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">Family Trivia Edition</h2>
              <button
                onClick={() => setTriviaOpen(false)}
                className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#57534E]">
              Auto-built from your Circle&apos;s recent Vault memories!
            </p>
            {triviaQuestions.map((tq, idx) => {
              const picked = triviaAnswers[tq.id];
              return (
                <div key={tq.id} className="rounded-2xl bg-white border border-[#E4D8C8] p-4 space-y-2.5">
                  <p className="font-bold text-sm">
                    Q{idx + 1}: {tq.prompt}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {tq.options.map((opt) => {
                      const isCorrect = opt === tq.correctAnswer;
                      const isPicked = picked === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setTriviaAnswers((prev) => ({ ...prev, [tq.id]: opt }))}
                          className={`tap-target rounded-xl border-2 px-3 py-2 text-left font-semibold text-sm ${
                            picked && isCorrect
                              ? "bg-emerald-100 border-emerald-500 text-emerald-950"
                              : isPicked && !isCorrect
                              ? "bg-orange-100 border-orange-500 text-orange-950"
                              : "bg-[#FDFBF7] border-[#E4D8C8]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {picked && (
                    <p className="text-xs font-semibold text-emerald-800">{tq.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </AppShell>
  );
}
