"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  BookOpen,
  Radio,
  Mic,
  Puzzle,
  Newspaper,
  UtensilsCrossed,
  Clock,
  Lock,
  Printer,
  Trash2,
  Eye,
  EyeOff,
  Search,
  Send,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { VoiceRecorder } from "@/components/VoiceRecorder";

type ToolTab =
  | "heirloom_book"
  | "family_radio"
  | "voice_copilot"
  | "family_game_gen"
  | "gazette_editorial"
  | "vault_assistant"
  | "capsule_interviewer";

interface BudgetInfo {
  dailyRuns: number;
  monthlyRuns: number;
  monthlySpendUsd: number;
  maxDailyRuns: number;
  maxMonthlyRuns: number;
  monthlyBudgetUsd: number;
  modelName: string;
  geminiConfigured: boolean;
  canRunGemini: boolean;
  blockedReason: string | null;
}

interface ReadinessInfo {
  memories: number;
  voiceNotes: number;
  recipes: number;
  quotes: number;
  landmarks: number;
  members: number;
  quests: number;
  tier: string;
}

interface SavedArtifact {
  id: string;
  artifactType: string;
  title: string;
  summary: string | null;
  payload: Record<string, unknown>;
  isPublished: boolean;
  createdAt: string;
}

interface RecipeItem {
  id: string;
  title: string;
  authorName: string;
  servings: string;
  ingredients: string[];
}

const TOOL_TABS: Array<{ id: ToolTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "heirloom_book", label: "Book", icon: BookOpen },
  { id: "family_radio", label: "Radio", icon: Radio },
  { id: "voice_copilot", label: "Co-Pilot", icon: Mic },
  { id: "family_game_gen", label: "Games", icon: Puzzle },
  { id: "gazette_editorial", label: "Gazette", icon: Newspaper },
  { id: "vault_assistant", label: "Recipes/Ask", icon: UtensilsCrossed },
  { id: "capsule_interviewer", label: "Capsules", icon: Clock },
];

export default function AiStudioPage() {
  const { user, activeCircle, showToast, refreshSession } = useApp();
  const [activeTool, setActiveTool] = useState<ToolTab>("heirloom_book");
  const [budget, setBudget] = useState<BudgetInfo | null>(null);
  const [readiness, setReadiness] = useState<ReadinessInfo | null>(null);
  const [artifacts, setArtifacts] = useState<SavedArtifact[]>([]);
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [running, setRunning] = useState(false);
  const [lastNote, setLastNote] = useState<string | null>(null);

  // Tool inputs
  const [bookTitle, setBookTitle] = useState("");
  const [bookFocus, setBookFocus] = useState("");
  const [bookResult, setBookResult] = useState<Record<string, unknown> | null>(null);

  const [radioTitle, setRadioTitle] = useState("");
  const [radioResult, setRadioResult] = useState<Record<string, unknown> | null>(null);

  const [copilotText, setCopilotText] = useState("");
  const [copilotAudioUrl, setCopilotAudioUrl] = useState<string | null>(null);
  const [copilotDraft, setCopilotDraft] = useState<{
    postKind: "memory" | "quote" | "recipe";
    title: string;
    contentText: string;
    extraData: Record<string, unknown>;
    summaryNote?: string;
    audioUrl?: string | null;
  } | null>(null);

  const [gameResult, setGameResult] = useState<Record<string, unknown> | null>(null);
  const [editorNote, setEditorNote] = useState("");
  const [gazetteResult, setGazetteResult] = useState<Record<string, unknown> | null>(null);

  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [multiplier, setMultiplier] = useState(2);
  const [scaledResult, setScaledResult] = useState<{
    title: string;
    multiplier: number;
    scaledIngredients: string[];
    tips: string[];
  } | null>(null);
  const [askQuestion, setAskQuestion] = useState("");
  const [askResult, setAskResult] = useState<{
    answer: string;
    citations: Array<{ postId: string; title: string; authorName: string; snippet: string; date: string }>;
  } | null>(null);

  const [capsuleOccasion, setCapsuleOccasion] = useState("Baby's 1st Birthday");
  const [capsuleDate, setCapsuleDate] = useState("");
  const [capsuleResult, setCapsuleResult] = useState<{
    occasion: string;
    prompts: Array<{
      userId: string;
      displayName: string;
      title: string;
      question: string;
      whyThisPerson: string;
    }>;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    if (!activeCircle || !user?.isAiOwner) return;
    const res = await fetch(`/api/ai/status?circleId=${encodeURIComponent(activeCircle.id)}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    setBudget(data.budget || null);
    setReadiness(data.readiness || null);
    setArtifacts(data.artifacts || []);
    setRecipes(data.recipes || []);
    if (data.recipes?.length && !selectedRecipeId) {
      setSelectedRecipeId(data.recipes[0].id);
    }
  }, [activeCircle, user?.isAiOwner, selectedRecipeId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const callAi = async (payload: Record<string, unknown>) => {
    if (!activeCircle) return null;
    setRunning(true);
    setLastNote(null);
    try {
      const res = await fetch("/api/ai/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, circleId: activeCircle.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Could not run AI tool");
        return null;
      }
      if (json.budget) setBudget(json.budget);
      if (json.note) setLastNote(json.note);
      await loadStatus();
      return json;
    } finally {
      setRunning(false);
    }
  };

  const togglePublish = async (id: string, nextVal: boolean) => {
    const res = await fetch("/api/ai/artifacts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isPublished: nextVal }),
    });
    if (res.ok) {
      showToast(nextVal ? "Published to your family Circle!" : "Hidden from family view.");
      await loadStatus();
    }
  };

  const deleteArtifact = async (id: string) => {
    const res = await fetch(`/api/ai/artifacts?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("Deleted saved draft.");
      await loadStatus();
    }
  };

  const saveCopilotDraftToVault = async () => {
    if (!activeCircle || !copilotDraft) return;
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        postKind: copilotDraft.postKind,
        title: copilotDraft.title,
        contentText: copilotDraft.contentText,
        extraData: copilotDraft.extraData,
        audioUrl: copilotDraft.audioUrl || undefined,
      }),
    });
    if (res.ok) {
      showToast("Saved organized draft to The Vault! 🎉");
      setCopilotDraft(null);
      setCopilotText("");
      setCopilotAudioUrl(null);
      await refreshSession();
      await loadStatus();
    }
  };

  const launchInterviewAsQuest = async (title: string, promptText: string, targetUserId: string) => {
    if (!activeCircle) return;
    const res = await fetch("/api/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        questType: "bounty",
        gameType: "pass_the_story",
        title,
        promptText,
        targetUserId,
        xpReward: 150,
        durationHours: 168,
      }),
    });
    if (res.ok) {
      showToast(`Launched quest: "${title}"!`);
    }
  };

  if (user && !user.isAiOwner) {
    return (
      <AppShell>
        <div className="fqh-card p-8 text-center space-y-3 mt-6">
          <div className="w-14 h-14 rounded-2xl bg-[#F3EDE2] text-[#5C5550] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[#231F1D]">Owner-Only AI Studio</h1>
          <p className="text-sm text-[#5C5550]">
            AI tools are currently managed privately by the family host to protect privacy and keep costs under control. Published books, radio episodes, and custom games appear automatically in your Vault and Games tabs!
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hintText="Only you can trigger AI Studio runs. Baby photos are NEVER sent to AI, and hard daily/monthly caps prevent runaway costs!">
      <div className="space-y-5 print:space-y-3">
        <div className="flex items-start justify-between gap-2 print:hidden">
          <div>
            <h1 className="text-2xl font-extrabold text-[#231F1D] flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-[#C2410C]" />
              Owner AI Studio
            </h1>
            <p className="text-xs text-[#5C5550]">
              Private host workspace • Only you can run AI • Publish finished gems to family
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-[11px] font-extrabold text-[#14532D] shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            Owner Only
          </span>
        </div>

        {/* Budget Circuit Breaker & Privacy Bar */}
        {budget && (
          <section className="rounded-3xl bg-[#231F1D] text-white p-4 space-y-3 shadow-md print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#FCD34D]">
                {budget.geminiConfigured
                  ? `Engine: ${budget.modelName}`
                  : "Engine: Free Local Preview ($0.00)"}
              </span>
              <span className="inline-flex items-center gap-1 text-[#6EE7B7] font-bold">
                <Lock className="w-3.5 h-3.5" />
                Baby Photos Never Sent to AI
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-[#322C29] p-2.5">
                <p className="text-base font-extrabold text-white">
                  {budget.dailyRuns}/{budget.maxDailyRuns}
                </p>
                <p className="text-[10px] font-bold text-[#D6CEC8] uppercase">Today</p>
              </div>
              <div className="rounded-2xl bg-[#322C29] p-2.5">
                <p className="text-base font-extrabold text-white">
                  {budget.monthlyRuns}/{budget.maxMonthlyRuns}
                </p>
                <p className="text-[10px] font-bold text-[#D6CEC8] uppercase">This Month</p>
              </div>
              <div className="rounded-2xl bg-[#322C29] p-2.5">
                <p className="text-base font-extrabold text-[#FCD34D]">
                  ${budget.monthlySpendUsd.toFixed(3)}
                </p>
                <p className="text-[10px] font-bold text-[#D6CEC8] uppercase">
                  Cap ${budget.monthlyBudgetUsd.toFixed(2)}
                </p>
              </div>
            </div>
            {!budget.geminiConfigured && (
              <p className="text-[11px] text-[#FDE68A] bg-[#322C29] rounded-xl px-3 py-2">
                Tip: Every tool works right now at <strong>$0.00</strong> using the smart local engine! Add <code>GEMINI_API_KEY</code> to <code>.env.local</code> (and run <code>npm run sync:env</code>) anytime to upgrade to live Gemini 2.5 Flash.
              </p>
            )}
          </section>
        )}

        {/* Data Readiness Strip */}
        {readiness && (
          <div className="fqh-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
            <span className="font-extrabold text-[#231F1D]">
              Archive Richness:{" "}
              <span className="text-[#1E6B52]">{readiness.tier}</span>
            </span>
            <span className="text-[#5C5550] font-semibold">
              {readiness.memories} stories • {readiness.voiceNotes} voice • {readiness.recipes} recipes • {readiness.quotes} quotes
            </span>
          </div>
        )}

        {/* Tool Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
          {TOOL_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTool(id);
                setLastNote(null);
              }}
              className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                activeTool === id
                  ? "bg-[#C2410C] text-white shadow-sm"
                  : "bg-white border border-[#E6DDD0] text-[#231F1D]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {lastNote && (
          <p className="text-xs font-semibold text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3.5 py-2 print:hidden">
            {lastNote}
          </p>
        )}

        {/* ---------------- TOOL 1: HEIRLOOM BOOK ---------------- */}
        {activeTool === "heirloom_book" && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1 print:hidden">
              <h2 className="text-lg font-extrabold">📖 Voice-to-Heirloom Book</h2>
              <p className="text-xs text-[#5C5550]">
                Compiles your Circle&apos;s unlocked stories, quotes &amp; recipes into a printable chaptered keepsake book.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 print:hidden">
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="Book Title (optional)"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
              />
              <input
                type="text"
                value={bookFocus}
                onChange={(e) => setBookFocus(e.target.value)}
                placeholder="Focus on one person (e.g., George)"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
              />
            </div>
            <div className="flex gap-2 print:hidden">
              <button
                type="button"
                disabled={running}
                onClick={async () => {
                  const res = await callAi({
                    tool: "heirloom_book",
                    bookTitle: bookTitle.trim() || undefined,
                    focusName: bookFocus.trim() || undefined,
                  });
                  if (res?.data) {
                    setBookResult(res.data);
                    showToast("Heirloom Book draft created!");
                  }
                }}
                className="tap-target flex-1 rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
              >
                {running ? "Writing Book..." : "Generate Heirloom Book"}
              </button>
              {bookResult && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="tap-target rounded-2xl bg-[#231F1D] text-white font-bold px-4 flex items-center gap-1.5 text-sm"
                >
                  <Printer className="w-4 h-4" />
                  Print / PDF
                </button>
              )}
            </div>
            {bookResult && (
              <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-5 space-y-4">
                <div className="text-center border-b border-[#E6DDD0] pb-3">
                  <h3 className="text-2xl font-extrabold font-serif text-[#231F1D]">
                    {String(bookResult.bookTitle || "")}
                  </h3>
                  <p className="text-sm italic text-[#5C5550] mt-1">
                    {String(bookResult.dedication || "")}
                  </p>
                </div>
                {((bookResult.chapters as Array<{
                  title: string;
                  subtitle: string;
                  narrative: string;
                  pullQuote: string;
                  contributors: string[];
                }>) || []).map((ch, idx) => (
                  <div key={idx} className="space-y-2 border-b border-[#E6DDD0] last:border-0 pb-4">
                    <h4 className="text-lg font-extrabold text-[#9A3412]">{ch.title}</h4>
                    <p className="text-xs font-bold text-[#5C5550]">{ch.subtitle}</p>
                    <p className="text-sm whitespace-pre-line leading-relaxed">{ch.narrative}</p>
                    {ch.pullQuote && (
                      <blockquote className="border-l-4 border-[#C2410C] pl-3 italic text-sm font-semibold text-[#231F1D]">
                        &ldquo;{ch.pullQuote}&rdquo;
                      </blockquote>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------- TOOL 2: FAMILY RADIO ---------------- */}
        {activeTool === "family_radio" && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">📻 Magic &ldquo;Family Radio&rdquo; Episode</h2>
              <p className="text-xs text-[#5C5550]">
                Bundles real family voice clips into one cozy private audio show with host intros.
              </p>
            </div>
            <input
              type="text"
              value={radioTitle}
              onChange={(e) => setRadioTitle(e.target.value)}
              placeholder="Episode Title (e.g., Sunday Car Ride #1)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <button
              type="button"
              disabled={running}
              onClick={async () => {
                const res = await callAi({
                  tool: "family_radio",
                  episodeTitle: radioTitle.trim() || undefined,
                });
                if (res?.data) {
                  setRadioResult(res.data);
                  showToast("Family Radio episode created!");
                }
              }}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {running ? "Assembling Episode..." : "Build Family Radio Episode"}
            </button>
            {radioResult && (
              <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-4 space-y-3">
                <h3 className="font-extrabold text-lg">{String(radioResult.episodeTitle)}</h3>
                <p className="text-xs italic text-[#5C5550]">{String(radioResult.introScript)}</p>
                {((radioResult.segments as Array<{
                  id: string;
                  title: string;
                  authorName: string;
                  hostLine: string;
                  audioUrl: string;
                }>) || []).map((seg, idx) => (
                  <div key={seg.id || idx} className="rounded-xl bg-white border border-[#E6DDD0] p-3 space-y-1.5">
                    <p className="text-xs font-extrabold text-[#9A3412]">
                      Track {idx + 1} • {seg.authorName}
                    </p>
                    <p className="text-xs text-[#5C5550]">{seg.hostLine}</p>
                    <audio controls src={seg.audioUrl} className="w-full" />
                  </div>
                ))}
                <p className="text-xs italic text-[#5C5550]">{String(radioResult.outroScript)}</p>
              </div>
            )}
          </div>
        )}

        {/* ---------------- TOOL 3: VOICE CO-PILOT ---------------- */}
        {activeTool === "voice_copilot" && activeCircle && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">🎙️ Zero-Typing Voice Co-Pilot</h2>
              <p className="text-xs text-[#5C5550]">
                Record audio or type rough notes — AI turns it into a clean Memory, Quote, or formatted Recipe draft!
              </p>
            </div>
            <VoiceRecorder
              circleId={activeCircle.id}
              onUploaded={setCopilotAudioUrl}
              label="Record a Story or Recipe"
            />
            <textarea
              rows={4}
              value={copilotText}
              onChange={(e) => setCopilotText(e.target.value)}
              placeholder='Or paste rough notes (e.g. "Grandmas pancakes 2 cups flour 1 tbsp sugar 2 eggs mix and cook golden on griddle")'
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <button
              type="button"
              disabled={running || (!copilotText.trim() && !copilotAudioUrl)}
              onClick={async () => {
                const res = await callAi({
                  tool: "voice_copilot",
                  transcriptText: copilotText.trim() || undefined,
                  audioUrl: copilotAudioUrl || undefined,
                });
                if (res?.draft) {
                  setCopilotDraft(res.draft);
                  showToast("Draft organized!");
                }
              }}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {running ? "Organizing..." : "Organize into Vault Post"}
            </button>
            {copilotDraft && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2.5 text-sm">
                <p className="text-xs font-extrabold uppercase text-[#14532D]">
                  Detected: {copilotDraft.postKind}
                </p>
                <p className="font-extrabold text-base">{copilotDraft.title}</p>
                <p className="whitespace-pre-line">{copilotDraft.contentText}</p>
                {Array.isArray(copilotDraft.extraData?.ingredients) && (
                  <p className="text-xs text-[#166534]">
                    <strong>Ingredients:</strong>{" "}
                    {(copilotDraft.extraData.ingredients as string[]).join(", ")}
                  </p>
                )}
                {copilotDraft.summaryNote && (
                  <p className="text-xs italic text-[#166534]">{copilotDraft.summaryNote}</p>
                )}
                <button
                  type="button"
                  onClick={saveCopilotDraftToVault}
                  className="tap-target w-full rounded-xl bg-[#1E6B52] text-white font-extrabold py-2.5 flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve &amp; Save to The Vault
                </button>
              </div>
            )}
          </div>
        )}

        {/* ---------------- TOOL 4: CUSTOM FAMILY GAMES ---------------- */}
        {activeTool === "family_game_gen" && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">🧩 Real-Memory Trivia &amp; Connections</h2>
              <p className="text-xs text-[#5C5550]">
                Turns your actual Vault stories into a custom 4×4 Connections board &amp; 5 Trivia questions. Publish it in the Saved Library below!
              </p>
            </div>
            <button
              type="button"
              disabled={running}
              onClick={async () => {
                const res = await callAi({ tool: "family_game_gen" });
                if (res?.data) {
                  setGameResult(res.data);
                  showToast("Custom Family Game Pack created!");
                }
              }}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {running ? "Generating Pack..." : "Generate Custom Family Game Pack"}
            </button>
            {gameResult && (
              <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-4 space-y-3 text-xs">
                <h3 className="font-extrabold text-base">{String(gameResult.title)}</h3>
                {((gameResult.connections as Array<{ theme: string; words: string[] }>) || []).map(
                  (g, i) => (
                    <div key={i} className="rounded-xl bg-white border border-[#E6DDD0] p-2.5">
                      <p className="font-extrabold text-[#9A3412]">{g.theme}</p>
                      <p className="font-semibold">{g.words.join(" • ")}</p>
                    </div>
                  )
                )}
                {((gameResult.trivia as Array<{ prompt: string; correctAnswer: string }>) || []).map(
                  (q, i) => (
                    <p key={i} className="text-[#231F1D]">
                      <strong>Q{i + 1}:</strong> {q.prompt} —{" "}
                      <span className="text-[#1E6B52] font-bold">{q.correctAnswer}</span>
                    </p>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* ---------------- TOOL 5: GAZETTE EDITORIAL ---------------- */}
        {activeTool === "gazette_editorial" && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">🗞️ Auto-Written Family Gazette</h2>
              <p className="text-xs text-[#5C5550]">
                Writes this month&apos;s front-page newspaper column. Once published, it automatically shows inside the Gazette modal in The Vault!
              </p>
            </div>
            <input
              type="text"
              value={editorNote}
              onChange={(e) => setEditorNote(e.target.value)}
              placeholder="Optional personal editor's note (e.g., Happy Birthday Dad!)"
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
            />
            <button
              type="button"
              disabled={running}
              onClick={async () => {
                const res = await callAi({
                  tool: "gazette_editorial",
                  editorNote: editorNote.trim() || undefined,
                });
                if (res?.data) {
                  setGazetteResult(res.data);
                  showToast("Gazette column drafted!");
                }
              }}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {running ? "Printing Column..." : "Write This Month's Gazette"}
            </button>
            {gazetteResult && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-4 space-y-2">
                <h3 className="text-xl font-extrabold font-serif">{String(gazetteResult.headline)}</h3>
                <p className="text-xs font-bold text-[#92400E]">{String(gazetteResult.subhead)}</p>
                <p className="text-sm font-semibold">{String(gazetteResult.leadParagraph)}</p>
                {((gazetteResult.bodyParagraphs as string[]) || []).map((bp, i) => (
                  <p key={i} className="text-sm text-[#231F1D]">{bp}</p>
                ))}
                <p className="text-xs italic font-bold text-[#78350F]">
                  {String(gazetteResult.closingToast)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ---------------- TOOL 6: RECIPE SCALER & ASK VAULT ---------------- */}
        {activeTool === "vault_assistant" && (
          <div className="space-y-4">
            <div className="fqh-card p-5 space-y-3">
              <h2 className="text-lg font-extrabold">🍲 Smart Recipe Scaler ($0 Math)</h2>
              {recipes.length === 0 ? (
                <p className="text-xs text-[#5C5550]">
                  Add a Recipe in The Vault first to unlock instant scaling!
                </p>
              ) : (
                <>
                  <select
                    value={selectedRecipeId}
                    onChange={(e) => setSelectedRecipeId(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
                  >
                    {recipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.authorName})
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap gap-2">
                    {[0.5, 1.5, 2, 3, 4].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMultiplier(m)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold border ${
                          multiplier === m
                            ? "bg-[#1E6B52] text-white border-[#1E6B52]"
                            : "bg-white border-[#E6DDD0]"
                        }`}
                      >
                        {m}× Batch
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={running}
                    onClick={async () => {
                      const res = await callAi({
                        tool: "vault_assistant",
                        subMode: "scale_recipe",
                        recipePostId: selectedRecipeId,
                        multiplier,
                      });
                      if (res?.scaledIngredients) setScaledResult(res);
                    }}
                    className="tap-target w-full rounded-2xl bg-[#1E6B52] text-white font-extrabold py-2.5"
                  >
                    Scale Recipe to {multiplier}×
                  </button>
                  {scaledResult && (
                    <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2 text-sm">
                      <p className="font-extrabold text-[#14532D]">
                        {scaledResult.title} — {scaledResult.multiplier}× Batch
                      </p>
                      <ul className="list-disc list-inside space-y-0.5">
                        {scaledResult.scaledIngredients.map((ing, i) => (
                          <li key={i}>{ing}</li>
                        ))}
                      </ul>
                      {scaledResult.tips.map((t, i) => (
                        <p key={i} className="text-xs italic text-[#166534]">Tip: {t}</p>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="fqh-card p-5 space-y-3">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Search className="w-5 h-5 text-[#C2410C]" />
                Ask Your Private Vault
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={askQuestion}
                  onChange={(e) => setAskQuestion(e.target.value)}
                  placeholder='e.g. "What dessert did Mom make?"'
                  className="flex-1 rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 text-sm"
                />
                <button
                  type="button"
                  disabled={running || !askQuestion.trim()}
                  onClick={async () => {
                    const res = await callAi({
                      tool: "vault_assistant",
                      subMode: "ask_vault",
                      question: askQuestion.trim(),
                    });
                    if (res?.data) setAskResult(res.data);
                  }}
                  className="tap-target rounded-xl bg-[#C2410C] text-white font-extrabold px-4 disabled:opacity-50"
                >
                  Ask
                </button>
              </div>
              {askResult && (
                <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-4 space-y-2 text-sm">
                  <p className="font-semibold">{askResult.answer}</p>
                  {askResult.citations?.map((c) => (
                    <div key={c.postId} className="rounded-xl bg-white border border-[#E6DDD0] p-2.5 text-xs">
                      <p className="font-extrabold text-[#9A3412]">
                        {c.title} • {c.authorName} ({c.date})
                      </p>
                      <p className="text-[#5C5550]">{c.snippet}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---------------- TOOL 7: TIME-CAPSULE INTERVIEWER ---------------- */}
        {activeTool === "capsule_interviewer" && (
          <div className="fqh-card p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">⏳ Time-Capsule Interviewer</h2>
              <p className="text-xs text-[#5C5550]">
                Generates 1 unique, non-overlapping question per relative for a special milestone or baby&apos;s birthday.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={capsuleOccasion}
                onChange={(e) => setCapsuleOccasion(e.target.value)}
                placeholder="Occasion (e.g., Baby's 1st Birthday)"
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
              />
              <input
                type="date"
                value={capsuleDate}
                onChange={(e) => setCapsuleDate(e.target.value)}
                className="rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={running || !capsuleOccasion.trim()}
              onClick={async () => {
                const res = await callAi({
                  tool: "capsule_interviewer",
                  occasion: capsuleOccasion.trim(),
                  unlockDate: capsuleDate || undefined,
                });
                if (res?.data) {
                  setCapsuleResult(res.data);
                  showToast("Tailored interview prompts ready!");
                }
              }}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {running ? "Drafting Questions..." : "Generate Unique Family Questions"}
            </button>
            {capsuleResult && (
              <div className="space-y-2.5">
                {capsuleResult.prompts.map((p) => (
                  <div
                    key={p.userId}
                    className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-2"
                  >
                    <p className="text-xs font-extrabold text-[#9A3412]">{p.displayName}</p>
                    <p className="font-bold text-sm">{p.question}</p>
                    <p className="text-[11px] text-[#5C5550]">{p.whyThisPerson}</p>
                    <button
                      type="button"
                      onClick={() => launchInterviewAsQuest(p.title, p.question, p.userId)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#231F1D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Launch as Quest for {p.displayName.split(" ")[0]}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------- SAVED AI ARTIFACTS LIBRARY ---------------- */}
        <section className="space-y-3 print:hidden">
          <h2 className="text-lg font-extrabold text-[#231F1D]">
            Saved AI Library ({artifacts.length})
          </h2>
          {artifacts.length === 0 ? (
            <p className="fqh-card p-4 text-xs text-[#5C5550] text-center">
              Generated Books, Radio Episodes, Game Packs, and Gazette columns save right here — private until you tap Publish!
            </p>
          ) : (
            <div className="space-y-2.5">
              {artifacts.map((a) => (
                <div
                  key={a.id}
                  className="fqh-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#F3EDE2] text-[#231F1D]">
                        {a.artifactType.replace("_", " ")}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          a.isPublished
                            ? "bg-[#ECFDF5] text-[#14532D] border border-[#A7F3D0]"
                            : "bg-[#FFFBEB] text-[#78350F] border border-[#FCD34D]"
                        }`}
                      >
                        {a.isPublished ? "Live for Family" : "Private Draft"}
                      </span>
                    </div>
                    <p className="font-extrabold text-sm text-[#231F1D] mt-1 truncate">
                      {a.title}
                    </p>
                    {a.summary && (
                      <p className="text-xs text-[#5C5550] truncate">{a.summary}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePublish(a.id, !a.isPublished)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 ${
                        a.isPublished
                          ? "bg-[#F3EDE2] text-[#231F1D]"
                          : "bg-[#1E6B52] text-white"
                      }`}
                    >
                      {a.isPublished ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> Unpublish
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Publish
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteArtifact(a.id)}
                      aria-label="Delete artifact"
                      className="w-9 h-9 rounded-xl bg-white border border-[#E6DDD0] text-[#9A3412] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
