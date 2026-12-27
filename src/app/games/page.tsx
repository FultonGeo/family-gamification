"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Gamepad2,
  Brain,
  Trophy,
  Plus,
  Sparkles,
  CheckCircle2,
  Clock,
  Swords,
  Calendar,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { AsyncGameModal, type AsyncGameItem } from "@/components/AsyncGameBoard";
import { DailyWordle, type DailyWordleData } from "@/components/DailyWordle";
import { DailyConnections, type DailyConnectionsData } from "@/components/DailyConnections";
import { MemoryMatchGame, type DailyMemoryData } from "@/components/MemoryMatchGame";
import { PersonalQuizSection } from "@/components/PersonalQuizSection";
import { UserAvatar } from "@/components/UserAvatar";
import { InfoTip } from "@/components/InfoTip";
import type { CircleMember } from "@/lib/types";
import { TRIVIA_CATEGORIES } from "@/lib/trivia-bank";

interface TriviaQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  categoryLabel: string;
}

interface RecentTriviaScore {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  avatarConfig: CircleMember["avatarConfig"];
  category: string;
  score: number;
  total: number;
  createdAt: string;
}

const GAME_CARDS = [
  { type: "checkers" as const, emoji: "🟠", title: "Async Checkers", desc: "Classic 8×8 board — play a move whenever you're free!" },
  { type: "emoji_charades" as const, emoji: "🎭", title: "Emoji Charades", desc: "Decode a movie, meal, or holiday from emoji clues!" },
  { type: "connect4" as const, emoji: "🟡", title: "Connect Four", desc: "Drop discs at your own pace. Four in a row wins!" },
  { type: "tictactoe" as const, emoji: "❌", title: "Tic-Tac-Toe", desc: "Quick classic 3×3 match for any generation." },
  { type: "hangman" as const, emoji: "🔤", title: "Word Guess", desc: "Pick a secret word & clue or guess the bot's word." },
  { type: "trivia_duel" as const, emoji: "⚡", title: "Trivia Showdown", desc: "Same 5 questions — play whenever you're free!" },
];

type GameTypeKey = (typeof GAME_CARDS)[number]["type"];

export default function GamesArcadePage() {
  const { activeCircle, user, showToast, refreshSession, refreshGamesBadge } = useApp();
  const [section, setSection] = useState<"daily" | "multiplayer" | "trivia">("daily");

  // Daily puzzles state
  const [dailyData, setDailyData] = useState<{
    date: string;
    wordle: DailyWordleData;
    connections: DailyConnectionsData;
    memory: DailyMemoryData;
  } | null>(null);
  const [customGamePack, setCustomGamePack] = useState<{
    title: string;
    trivia: TriviaQuestion[];
  } | null>(null);

  // Multiplayer state
  const [games, setGames] = useState<AsyncGameItem[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [selectedOpponent, setSelectedOpponent] = useState<string>("open");
  const [hangmanWord, setHangmanWord] = useState("");
  const [hangmanClue, setHangmanClue] = useState("");
  const [charadeEmojis, setCharadeEmojis] = useState("");
  const [charadeAnswer, setCharadeAnswer] = useState("");
  const [duelCategory, setDuelCategory] = useState("mixed");
  const [creatingType, setCreatingType] = useState<string | null>(null);
  const [showSetupFor, setShowSetupFor] = useState<GameTypeKey | null>(null);

  // Trivia Arcade state
  const [triviaCount, setTriviaCount] = useState<5 | 10>(5);
  const [activeTriviaCat, setActiveTriviaCat] = useState<string | null>(null);
  const [activeTriviaTitle, setActiveTriviaTitle] = useState("");
  const [triviaQuestions, setTriviaQuestions] = useState<TriviaQuestion[]>([]);
  const [triviaVaultNote, setTriviaVaultNote] = useState<string | null>(null);
  const [triviaAnswers, setTriviaAnswers] = useState<Record<string, string>>({});
  const [triviaScoreSaved, setTriviaScoreSaved] = useState(false);
  const [recentScores, setRecentScores] = useState<RecentTriviaScore[]>([]);
  const [loadingTrivia, setLoadingTrivia] = useState(false);

  const loadDaily = useCallback(async () => {
    if (!activeCircle) return;
    const [dRes, aRes] = await Promise.all([
      fetch(`/api/daily-puzzles?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/ai/artifacts?circleId=${encodeURIComponent(activeCircle.id)}&type=family_game`, { cache: "no-store" }),
    ]);
    if (dRes.ok) {
      setDailyData(await dRes.json());
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      const first = (aData.artifacts || []).find((x: { isPublished?: boolean }) => x.isPublished);
      if (first?.payload?.trivia) {
        setCustomGamePack({
          title: String(first.title || "Custom Family Edition"),
          trivia: (first.payload.trivia as Array<{
            prompt: string;
            options: string[];
            correctAnswer: string;
            explanation: string;
          }>).map((q, i) => ({
            id: `custom-${first.id}-${i}`,
            prompt: q.prompt,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            categoryLabel: "Our Family",
          })),
        });
      } else {
        setCustomGamePack(null);
      }
    }
  }, [activeCircle]);

  const loadGames = useCallback(async () => {
    if (!activeCircle) return;
    const [gRes, cRes] = await Promise.all([
      fetch(`/api/games?circleId=${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
      fetch(`/api/circles/${encodeURIComponent(activeCircle.id)}`, { cache: "no-store" }),
    ]);
    if (gRes.ok) {
      const gData = await gRes.json();
      setGames(gData.games || []);
    }
    if (cRes.ok) {
      const cData = await cRes.json();
      setMembers(cData.members || []);
    }
    await refreshGamesBadge();
  }, [activeCircle, refreshGamesBadge]);

  const loadRecentScores = useCallback(async () => {
    if (!activeCircle) return;
    const res = await fetch(
      `/api/trivia?circleId=${encodeURIComponent(activeCircle.id)}&category=mixed&count=3`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      setRecentScores(data.recentScores || []);
    }
  }, [activeCircle]);

  useEffect(() => {
    loadDaily();
    loadGames();
    loadRecentScores();
  }, [loadDaily, loadGames, loadRecentScores]);

  const launchGame = async (gameType: GameTypeKey) => {
    if (!activeCircle) return;
    setCreatingType(gameType);
    try {
      const isBot = selectedOpponent === "bot";
      const opponentId = !isBot && selectedOpponent !== "open" ? selectedOpponent : null;
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleId: activeCircle.id,
          gameType,
          isBot,
          opponentId,
          ...(gameType === "hangman" && !isBot && hangmanWord.trim()
            ? { secretWord: hangmanWord.trim(), clue: hangmanClue.trim() }
            : {}),
          ...(gameType === "emoji_charades" && !isBot && charadeEmojis.trim() && charadeAnswer.trim()
            ? { emojis: charadeEmojis.trim(), answer: charadeAnswer.trim() }
            : {}),
          ...(gameType === "trivia_duel" ? { category: duelCategory } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start game.");
      setShowSetupFor(null);
      setHangmanWord("");
      setHangmanClue("");
      setCharadeEmojis("");
      setCharadeAnswer("");
      await loadGames();
      setActiveGameId(data.gameId);
      showToast("Game started!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not start game.");
    } finally {
      setCreatingType(null);
    }
  };

  const startTriviaPack = async (catId: string, label: string) => {
    if (!activeCircle) return;
    setLoadingTrivia(true);
    setActiveTriviaCat(catId);
    setActiveTriviaTitle(label);
    setTriviaAnswers({});
    setTriviaScoreSaved(false);
    setTriviaVaultNote(null);
    try {
      const res = await fetch(
        `/api/trivia?circleId=${encodeURIComponent(activeCircle.id)}&category=${encodeURIComponent(
          catId
        )}&count=${triviaCount}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setTriviaQuestions(data.questions || []);
        setTriviaVaultNote(data.vaultNote || null);
        setRecentScores(data.recentScores || []);
      }
    } finally {
      setLoadingTrivia(false);
    }
  };

  const answeredCount = triviaQuestions.filter((q) => Boolean(triviaAnswers[q.id])).length;
  const triviaComplete = triviaQuestions.length > 0 && answeredCount === triviaQuestions.length;
  const triviaScore = triviaQuestions.filter(
    (q) => triviaAnswers[q.id] === q.correctAnswer
  ).length;

  useEffect(() => {
    if (!triviaComplete || triviaScoreSaved || !activeCircle || !activeTriviaCat) return;
    setTriviaScoreSaved(true);
    fetch("/api/trivia/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleId: activeCircle.id,
        category: activeTriviaCat,
        score: triviaScore,
        total: triviaQuestions.length,
      }),
    })
      .then((r) => r.json())
      .then(async (data) => {
        if (data?.xp?.awarded) {
          showToast(`Scored ${triviaScore}/${triviaQuestions.length}! +${data.xp.awarded} XP`);
        }
        await refreshSession();
        await loadRecentScores();
      })
      .catch(() => {});
  }, [
    triviaComplete,
    triviaScoreSaved,
    activeCircle,
    activeTriviaCat,
    triviaScore,
    triviaQuestions.length,
    showToast,
    refreshSession,
    loadRecentScores,
  ]);

  const activeGame = games.find((g) => g.id === activeGameId) || null;
  const otherMembers = members.filter((m) => m.userId !== user?.id);

  const myTurnGames = games.filter((g) => {
    if (g.status === "finished") return false;
    if (g.gameType === "trivia_duel") {
      const amCreator = g.createdBy === user?.id;
      const amOpponent = g.opponentId === user?.id;
      if (amCreator && !g.state.challengerSubmitted) return true;
      if (amOpponent && !g.state.opponentSubmitted) return true;
      return false;
    }
    return g.currentTurnUserId === user?.id;
  });

  const openChallenges = games.filter(
    (g) => g.status === "waiting" && !g.isBot && !g.opponentId && g.createdBy !== user?.id
  );
  const waitingGames = games.filter(
    (g) => g.status !== "finished" && !myTurnGames.includes(g) && !openChallenges.includes(g)
  );
  const finishedGames = games.filter((g) => g.status === "finished");

  const renderGameRow = (g: AsyncGameItem, accent: string) => (
    <button
      key={g.id}
      type="button"
      onClick={() => setActiveGameId(g.id)}
      className={`tap-target w-full text-left fqh-card p-4 border-l-8 ${accent} flex items-center justify-between gap-3 hover:shadow-md transition`}
    >
      <div className="min-w-0">
        <p className="font-extrabold text-base truncate text-[#231F1D]">{g.title}</p>
        <p className="text-xs font-semibold text-[#5C5550] truncate">
          {g.creatorName} vs {g.opponentName || "Open to Family"}
        </p>
        {g.status === "finished" && (
          <p className="text-xs font-extrabold text-[#1E6B52] mt-0.5 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            {g.winnerLabel === "Tie Game" ? "Tie Game" : `Winner: ${g.winnerLabel}`}
          </p>
        )}
      </div>
      <span className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-[#231F1D] text-white shrink-0">
        {g.status === "finished" ? "View" : "Play →"}
      </span>
    </button>
  );

  return (
    <AppShell hintText="Play today's shared Daily Puzzles (Wordle, Connections & Memory Match), 6 turn-based games, or 200+ trivia questions!">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold text-[#231F1D]">Games &amp; Trivia</h1>
            <p className="text-sm text-[#5C5550]">
              Daily rituals, 6 family games &amp; 200+ trivia questions!
            </p>
          </div>
          <InfoTip
            variant="pill"
            pillLabel="Guide"
            title="How Games & Trivia Work"
            summary="Every game has its own 'How to Play' or 'Rules' button right inside the card — zero pressure, play whenever you have a spare minute!"
            steps={[
              { icon: "📅", label: "Daily Puzzles", text: "Shared Wordle, Connections & Memory Match reset every day for the whole Circle." },
              { icon: "🎮", label: "Matches (Async)", text: "Turn-based games like Checkers & Connect Four — no need to be online at the same time!" },
              { icon: "🧠", label: "Quizzes & Trivia", text: "Themed trivia packs plus 'How Well Do You Know Me?' quizzes written by family." },
            ]}
          />
        </div>

        {/* 3-Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 bg-white border border-[#E6DDD0] p-1 rounded-2xl shadow-sm">
          <button
            type="button"
            onClick={() => setSection("daily")}
            className={`min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 transition ${
              section === "daily" ? "bg-[#C2410C] text-white shadow-sm" : "text-[#5C5550]"
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            Daily
          </button>
          <button
            type="button"
            onClick={() => setSection("multiplayer")}
            className={`min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 transition ${
              section === "multiplayer" ? "bg-[#231F1D] text-white shadow-sm" : "text-[#5C5550]"
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            Matches ({myTurnGames.length || 6})
          </button>
          <button
            type="button"
            onClick={() => setSection("trivia")}
            className={`min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 transition ${
              section === "trivia" ? "bg-[#1E6B52] text-white shadow-sm" : "text-[#5C5550]"
            }`}
          >
            <Brain className="w-4 h-4 shrink-0" />
            Quizzes
          </button>
        </div>

        {/* ---------- DAILY PUZZLES ---------- */}
        {section === "daily" && (
          <div className="space-y-5">
            {!dailyData || !activeCircle ? (
              <p className="py-8 text-center text-[#5C5550]">Loading today&apos;s puzzles...</p>
            ) : (
              <>
                {customGamePack && (
                  <button
                    type="button"
                    onClick={() => {
                      setSection("trivia");
                      setActiveTriviaCat("custom_family");
                      setActiveTriviaTitle(customGamePack.title);
                      setTriviaQuestions(customGamePack.trivia);
                      setTriviaAnswers({});
                      setTriviaScoreSaved(true);
                    }}
                    className="w-full rounded-2xl bg-[#231F1D] text-white p-4 text-left flex items-center justify-between gap-3 border border-[#F59E0B]/50 shadow-md"
                  >
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FCD34D]">
                        ✨ Host Special Edition
                      </p>
                      <p className="font-extrabold text-base">{customGamePack.title}</p>
                      <p className="text-xs text-[#D6CEC8]">
                        Play custom trivia built from our family&apos;s real Vault stories!
                      </p>
                    </div>
                    <span className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-white text-[#231F1D] shrink-0">
                      Play →
                    </span>
                  </button>
                )}
                <DailyWordle circleId={activeCircle.id} data={dailyData.wordle} onUpdated={loadDaily} />
                <DailyConnections circleId={activeCircle.id} data={dailyData.connections} onUpdated={loadDaily} />
                <MemoryMatchGame circleId={activeCircle.id} data={dailyData.memory} onUpdated={loadDaily} />
              </>
            )}
          </div>
        )}

        {/* ---------- MULTIPLAYER (6 GAMES) ---------- */}
        {section === "multiplayer" && (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold flex items-center gap-2 text-[#231F1D]">
                  <Plus className="w-5 h-5 text-[#C2410C]" />
                  Start a New Match
                </h2>
                <InfoTip
                  title="Turn-Based Family Matches"
                  summary="Play classic games on your own schedule! Challenge a specific relative, open a match to anyone, or practice against the friendly bot."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {GAME_CARDS.map((card) => (
                  <button
                    key={card.type}
                    type="button"
                    title={`Start a game of ${card.title}: ${card.desc}`}
                    onClick={() => setShowSetupFor(card.type)}
                    className="tap-target fqh-card p-3.5 text-left space-y-1 hover:border-[#C2410C] transition"
                  >
                    <span className="text-2xl block">{card.emoji}</span>
                    <p className="font-extrabold text-sm text-[#231F1D]">{card.title}</p>
                    <p className="text-xs text-[#5C5550] leading-snug">{card.desc}</p>
                  </button>
                ))}
              </div>
            </section>

            {myTurnGames.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-extrabold flex items-center gap-1.5 text-[#9A3412]">
                  <Sparkles className="w-4 h-4 text-[#C2410C]" />
                  Your Turn ({myTurnGames.length})
                </h2>
                {myTurnGames.map((g) => renderGameRow(g, "border-l-[#C2410C]"))}
              </section>
            )}

            {openChallenges.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-extrabold flex items-center gap-1.5 text-[#14532D]">
                  <Swords className="w-4 h-4 text-[#1E6B52]" />
                  Open Family Challenges ({openChallenges.length})
                </h2>
                {openChallenges.map((g) => renderGameRow(g, "border-l-[#1E6B52]"))}
              </section>
            )}

            {waitingGames.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-extrabold flex items-center gap-1.5 text-[#5C5550]">
                  <Clock className="w-4 h-4" />
                  Waiting on Family ({waitingGames.length})
                </h2>
                {waitingGames.map((g) => renderGameRow(g, "border-l-sky-500"))}
              </section>
            )}

            {finishedGames.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-extrabold flex items-center gap-1.5 text-[#5C5550]">
                  <CheckCircle2 className="w-4 h-4 text-[#1E6B52]" />
                  Finished Matches ({finishedGames.length})
                </h2>
                {finishedGames.slice(0, 8).map((g) => renderGameRow(g, "border-l-stone-400"))}
              </section>
            )}
          </div>
        )}

        {/* ---------- QUIZZES & TRIVIA ARCADE (200+ Qs) ---------- */}
        {section === "trivia" && (
          <div className="space-y-6">
            {!activeTriviaCat ? (
              <>
                {activeCircle && <PersonalQuizSection circleId={activeCircle.id} />}

                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-[#231F1D]">
                      Trivia Packs (200+ Qs)
                    </h2>
                    <div className="inline-flex rounded-xl bg-white border border-[#E6DDD0] p-0.5 text-xs font-extrabold">
                      {([5, 10] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTriviaCount(n)}
                          className={`min-h-[34px] px-3 rounded-lg transition ${
                            triviaCount === n ? "bg-[#1E6B52] text-white" : "text-[#5C5550]"
                          }`}
                        >
                          {n} Qs
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {TRIVIA_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => startTriviaPack(cat.id, cat.label)}
                        className="tap-target fqh-card p-4 text-left space-y-1 hover:border-[#1E6B52] transition"
                      >
                        <span className="text-2xl">{cat.emoji}</span>
                        <h3 className="font-extrabold text-base text-[#231F1D]">{cat.label}</h3>
                        <p className="text-xs text-[#5C5550] leading-snug">{cat.description}</p>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => startTriviaPack("mixed", "Quick Mix Trivia")}
                      className="tap-target rounded-2xl p-4 text-left space-y-1 bg-[#231F1D] text-white border border-[#3E3734] hover:bg-[#322C29] transition shadow"
                    >
                      <span className="text-2xl">🎲</span>
                      <h3 className="font-extrabold text-base text-[#FCD34D]">Quick Mix</h3>
                      <p className="text-xs text-[#D6CEC8] leading-snug">
                        A fun shuffle pulling from all 200+ curated questions!
                      </p>
                    </button>
                  </div>
                </section>

                {recentScores.length > 0 && (
                  <section className="fqh-card p-4 space-y-2.5">
                    <h2 className="font-extrabold text-sm flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-[#B45309]" />
                      Recent Family Trivia Scores
                    </h2>
                    {recentScores.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar
                            displayName={s.displayName}
                            avatarUrl={s.avatarUrl}
                            avatarConfig={s.avatarConfig}
                            size="xs"
                          />
                          <span className="font-bold truncate">{s.displayName}</span>
                          <span className="text-xs text-[#5C5550] truncate">• {s.category}</span>
                        </div>
                        <span className="font-extrabold text-[#1E6B52] shrink-0">
                          {s.score}/{s.total}
                        </span>
                      </div>
                    ))}
                  </section>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold">{activeTriviaTitle}</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTriviaCat(null)}
                    className="text-sm font-bold text-[#5C5550] underline"
                  >
                    ← All Packs
                  </button>
                </div>

                {triviaVaultNote && (
                  <p className="text-xs font-semibold text-[#78350F] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl p-3">
                    {triviaVaultNote}
                  </p>
                )}

                {loadingTrivia && (
                  <p className="py-8 text-center text-[#5C5550]">Loading questions...</p>
                )}

                {!loadingTrivia &&
                  triviaQuestions.map((q, idx) => {
                    const picked = triviaAnswers[q.id];
                    return (
                      <div key={q.id} className="fqh-card p-4 space-y-2.5">
                        <span className="inline-block text-[11px] font-extrabold uppercase tracking-wide text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                          {q.categoryLabel}
                        </span>
                        <p className="font-bold text-base">
                          Q{idx + 1}: {q.prompt}
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {q.options.map((opt) => {
                            const isCorrect = opt === q.correctAnswer;
                            const isPicked = picked === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={Boolean(picked)}
                                onClick={() =>
                                  setTriviaAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`tap-target rounded-xl border-2 px-3.5 py-2.5 text-left font-semibold text-sm transition ${
                                  picked && isCorrect
                                    ? "bg-[#ECFDF5] border-[#1E6B52] text-[#14532D]"
                                    : isPicked && !isCorrect
                                    ? "bg-[#FFF7ED] border-[#C2410C] text-[#9A3412]"
                                    : "bg-white border-[#E6DDD0] hover:border-[#C2410C]"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked && (
                          <p className="text-xs font-semibold text-[#1E6B52]">{q.explanation}</p>
                        )}
                      </div>
                    );
                  })}

                {triviaComplete && (
                  <div className="rounded-3xl p-6 text-center space-y-3 bg-[#231F1D] text-white border border-[#3E3734] shadow-lg">
                    <Trophy className="w-10 h-10 text-[#FCD34D] mx-auto" />
                    <h3 className="text-2xl font-extrabold">
                      You scored {triviaScore} / {triviaQuestions.length}!
                    </h3>
                    <div className="flex flex-wrap gap-2 justify-center">
                      <button
                        type="button"
                        onClick={() => startTriviaPack(activeTriviaCat, activeTriviaTitle)}
                        className="tap-target rounded-xl bg-white text-[#231F1D] font-extrabold px-5 py-2.5"
                      >
                        Play Again
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDuelCategory(activeTriviaCat);
                          setSection("multiplayer");
                          setShowSetupFor("trivia_duel");
                        }}
                        className="tap-target rounded-xl bg-[#1E6B52] text-white font-extrabold px-5 py-2.5"
                      >
                        Challenge Family!
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* New Match Setup Sheet */}
      {showSetupFor && (
        <div className="fixed inset-0 z-[120] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-4 safe-pb border-2 border-[#E6DDD0] shadow-2xl">
            <h2 className="text-xl font-extrabold text-[#231F1D]">
              New {GAME_CARDS.find((c) => c.type === showSetupFor)?.title}
            </h2>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wide text-[#5C5550]">
                Who do you want to play?
              </label>
              <select
                value={selectedOpponent}
                onChange={(e) => setSelectedOpponent(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 min-h-[48px]"
              >
                <option value="open">Open Challenge (anyone in Circle can join)</option>
                <option value="bot">Practice Bot (play solo right now!)</option>
                {otherMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.displayName} ({m.relationshipLabel})
                  </option>
                ))}
              </select>
            </div>

            {showSetupFor === "hangman" && selectedOpponent !== "bot" && (
              <div className="space-y-2 rounded-2xl bg-[#FBF9F5] p-3.5 border border-[#E6DDD0]">
                <p className="text-xs font-bold text-[#5C5550]">
                  Optional: Pick a secret word &amp; clue (leave blank for a random word!)
                </p>
                <input
                  type="text"
                  value={hangmanWord}
                  onChange={(e) => setHangmanWord(e.target.value)}
                  placeholder="Secret word (e.g., PANCAKE)"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2"
                />
                <input
                  type="text"
                  value={hangmanClue}
                  onChange={(e) => setHangmanClue(e.target.value)}
                  placeholder="Short clue (e.g., Sunday breakfast)"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2"
                />
              </div>
            )}

            {showSetupFor === "emoji_charades" && selectedOpponent !== "bot" && (
              <div className="space-y-2 rounded-2xl bg-[#FBF9F5] p-3.5 border border-[#E6DDD0]">
                <p className="text-xs font-bold text-[#5C5550]">
                  Optional: Make your own emoji clue (leave blank for a surprise puzzle!)
                </p>
                <input
                  type="text"
                  value={charadeEmojis}
                  onChange={(e) => setCharadeEmojis(e.target.value)}
                  placeholder="Emojis (e.g., 🍕🎉🏠)"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2"
                />
                <input
                  type="text"
                  value={charadeAnswer}
                  onChange={(e) => setCharadeAnswer(e.target.value)}
                  placeholder="Answer (e.g., PIZZA PARTY)"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white px-3 py-2"
                />
              </div>
            )}

            {showSetupFor === "trivia_duel" && (
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#5C5550]">
                  Trivia Pack
                </label>
                <select
                  value={duelCategory}
                  onChange={(e) => setDuelCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] px-3 py-2.5 min-h-[48px]"
                >
                  <option value="mixed">Quick Mix (All Categories)</option>
                  {TRIVIA_CATEGORIES.filter((c) => c.id !== "family_vault").map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSetupFor(null)}
                className="tap-target rounded-2xl bg-[#F3EDE2] border border-[#E6DDD0] px-4 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingType !== null}
                onClick={() => launchGame(showSetupFor)}
                className="tap-target flex-1 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold py-3 disabled:opacity-50"
              >
                {creatingType ? "Starting..." : "Start Game"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeGame && (
        <AsyncGameModal
          game={activeGame}
          onClose={() => setActiveGameId(null)}
          onUpdated={loadGames}
        />
      )}
    </AppShell>
  );
}
