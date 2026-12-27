"use client";

import React, { useState } from "react";
import { X, Trophy, Sparkles, Clock } from "lucide-react";
import type { AvatarConfig } from "@/lib/types";
import { UserAvatar } from "./UserAvatar";
import { useApp } from "./AppContext";
import { InfoTip } from "./InfoTip";

const GAME_RULES: Record<AsyncGameItem["gameType"], { title: string; summary: string; steps: Array<{ icon: string; label: string; text: string }> }> = {
  checkers: {
    title: "Checkers Rules",
    summary: "Classic 8×8 Checkers played at your own pace — make a move whenever you have a minute!",
    steps: [
      { icon: "👆", label: "Move", text: "Tap one of your pieces, then tap a glowing diagonal square to slide forward." },
      { icon: "🦘", label: "Capture", text: "Jump diagonally over an opponent's piece to capture it." },
      { icon: "👑", label: "King", text: "Reach the opposite back row to become a King and move both directions!" },
    ],
  },
  emoji_charades: {
    title: "Emoji Charades Rules",
    summary: "Decode a secret movie, food, or holiday from emoji clues!",
    steps: [
      { icon: "🎭", label: "Read the Emojis", text: "Look at the emoji combination and guess what phrase or title it stands for." },
      { icon: "✍️", label: "Type Your Guess", text: "Enter your answer and submit — spelling doesn't have to be exact case." },
    ],
  },
  connect4: {
    title: "Connect Four Rules",
    summary: "Take turns dropping colored discs from the top — first to connect 4 wins!",
    steps: [
      { icon: "⬇️", label: "Drop a Disc", text: "Tap any column button to drop your disc to the lowest empty slot." },
      { icon: "🏆", label: "Win", text: "Line up 4 of your color horizontally, vertically, or diagonally." },
    ],
  },
  tictactoe: {
    title: "Tic-Tac-Toe Rules",
    summary: "Quick classic 3×3 match — take turns placing X or O.",
    steps: [
      { icon: "🎯", label: "Goal", text: "Get 3 of your mark in a row (across, down, or diagonal) before your opponent!" },
    ],
  },
  hangman: {
    title: "Word Guess Rules",
    summary: "Guess the hidden secret word one letter at a time using the clue!",
    steps: [
      { icon: "🔤", label: "Pick Letters", text: "Tap alphabet letters to reveal where they sit in the secret word." },
      { icon: "❤️", label: "Watch Chances", text: "Too many wrong letters ends the round — solve it first to win!" },
    ],
  },
  trivia_duel: {
    title: "Trivia Showdown Rules",
    summary: "Both players answer the exact same 5 questions on their own schedule!",
    steps: [
      { icon: "⚡", label: "No Rush", text: "Answer when you're free. The winner is revealed once both players finish." },
    ],
  },
};

export interface AsyncGameItem {
  id: string;
  circleId: string;
  gameType: "connect4" | "tictactoe" | "hangman" | "trivia_duel" | "checkers" | "emoji_charades";
  title: string;
  status: string;
  createdBy: string;
  creatorName: string;
  creatorAvatarUrl: string | null;
  creatorAvatarConfig: AvatarConfig | null;
  opponentId: string | null;
  opponentName: string | null;
  opponentAvatarUrl: string | null;
  opponentAvatarConfig: AvatarConfig | null;
  isBot: boolean;
  currentTurnUserId: string | null;
  winnerUserId: string | null;
  winnerLabel: string | null;
  state: Record<string, unknown>;
  lastMoveAt: string;
  createdAt: string;
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function AsyncGameModal({
  game,
  onClose,
  onUpdated,
}: {
  game: AsyncGameItem;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const { user, showToast, refreshSession } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duelAnswers, setDuelAnswers] = useState<Record<string, string>>({});
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [emojiGuess, setEmojiGuess] = useState("");

  if (!user) return null;

  const isCreator = user.id === game.createdBy;
  const isFinished = game.status === "finished";
  const isOpenJoin = !game.isBot && !game.opponentId && !isCreator;
  const isMyTurn =
    !isFinished &&
    (game.gameType === "trivia_duel"
      ? !(isCreator
          ? Boolean(game.state.challengerSubmitted)
          : Boolean(game.state.opponentSubmitted))
      : game.gameType === "hangman" || game.gameType === "emoji_charades"
      ? game.isBot || (!isCreator && (game.currentTurnUserId === user.id || isOpenJoin))
      : game.currentTurnUserId === user.id || isOpenJoin);

  const sendMove = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/games/${game.id}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Move failed");
      if (data.status === "finished" && data.xpAwarded) {
        showToast(
          `${data.winnerLabel === "Tie Game" ? "It's a tie!" : `${data.winnerLabel} won!`} +${data.xpAwarded} XP`
        );
        await refreshSession();
      }
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make move.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] text-[#1C1917] w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-[#E4D8C8] shadow-2xl p-5 space-y-4 safe-pb">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-extrabold">{game.title}</h2>
              <InfoTip
                variant="pill"
                pillLabel="Rules"
                title={GAME_RULES[game.gameType].title}
                summary={GAME_RULES[game.gameType].summary}
                steps={GAME_RULES[game.gameType].steps}
              />
            </div>
            <div className="flex items-center gap-2 mt-1.5 text-xs font-bold text-[#57534E]">
              <UserAvatar
                displayName={game.creatorName}
                avatarUrl={game.creatorAvatarUrl}
                avatarConfig={game.creatorAvatarConfig}
                size="xs"
              />
              <span>{game.creatorName}</span>
              <span className="text-amber-700">vs</span>
              {game.opponentName ? (
                <>
                  {!game.isBot && (
                    <UserAvatar
                      displayName={game.opponentName}
                      avatarUrl={game.opponentAvatarUrl}
                      avatarConfig={game.opponentAvatarConfig}
                      size="xs"
                    />
                  )}
                  <span>{game.opponentName}</span>
                </>
              ) : (
                <span className="italic">Open Challenge</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game"
            className="tap-target rounded-full bg-[#F5EFE6] flex items-center justify-center shrink-0"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Status Banner */}
        {isFinished ? (
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 p-3 flex items-center gap-2 font-extrabold text-emerald-900">
            <Trophy className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              {game.winnerLabel === "Tie Game"
                ? "Friendly Tie Game!"
                : `Winner: ${game.winnerLabel}!`}
            </span>
          </div>
        ) : isMyTurn ? (
          <div className="rounded-2xl bg-amber-100 border border-amber-400 px-3.5 py-2 text-sm font-extrabold text-amber-950 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Your turn — take your time!</span>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] px-3.5 py-2 text-sm font-bold text-[#57534E] flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Waiting for your family member&apos;s turn.</span>
          </div>
        )}

        {/* ---------- CONNECT FOUR ---------- */}
        {game.gameType === "connect4" && (() => {
          const board = (game.state.board as number[][]) || [];
          return (
            <div className="space-y-3">
              <div className="grid grid-cols-7 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6].map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={`Drop in column ${col + 1}`}
                    disabled={!isMyTurn || busy || (board[0] && board[0][col] !== 0)}
                    onClick={() => sendMove({ col })}
                    className="min-h-[38px] rounded-xl bg-[#0B1221] text-amber-300 text-xs font-extrabold disabled:opacity-35 hover:bg-amber-500 hover:text-[#0B1221] transition"
                  >
                    ↓{col + 1}
                  </button>
                ))}
              </div>
              <div className="rounded-2xl bg-[#1E3A8A] p-2.5 shadow-inner border-2 border-[#0B1221]">
                <div className="grid grid-cols-7 gap-1.5">
                  {board.map((row, rIdx) =>
                    row.map((cell, cIdx) => {
                      const lm = game.state.lastMove as { row: number; col: number } | null;
                      const isLast = lm && lm.row === rIdx && lm.col === cIdx;
                      return (
                        <button
                          key={`${rIdx}-${cIdx}`}
                          type="button"
                          disabled={!isMyTurn || busy || (board[0] && board[0][cIdx] !== 0)}
                          onClick={() => sendMove({ col: cIdx })}
                          aria-label={`Row ${rIdx + 1} Column ${cIdx + 1}`}
                          className={`aspect-square rounded-full transition border-2 ${
                            cell === 1
                              ? "bg-amber-400 border-amber-200 shadow-md"
                              : cell === 2
                              ? "bg-rose-500 border-rose-200 shadow-md"
                              : "bg-[#F5EFE6] border-[#0F172A]/30"
                          } ${isLast ? "ring-2 ring-white scale-105" : ""}`}
                        />
                      );
                    })
                  )}
                </div>
              </div>
              <div className="flex justify-center gap-4 text-xs font-bold text-[#57534E]">
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-400 inline-block" />
                  {game.creatorName}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-rose-500 inline-block" />
                  {game.opponentName || "Challenger"}
                </span>
              </div>
            </div>
          );
        })()}

        {/* ---------- TIC-TAC-TOE ---------- */}
        {game.gameType === "tictactoe" && (() => {
          const board = (game.state.board as number[]) || [];
          return (
            <div className="grid grid-cols-3 gap-2.5 max-w-[300px] mx-auto py-2">
              {board.map((val, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Square ${idx + 1}`}
                  disabled={!isMyTurn || busy || val !== 0}
                  onClick={() => sendMove({ cell: idx })}
                  className={`aspect-square rounded-2xl border-2 text-4xl font-extrabold flex items-center justify-center transition ${
                    val === 1
                      ? "bg-amber-100 border-amber-500 text-amber-900"
                      : val === 2
                      ? "bg-rose-100 border-rose-500 text-rose-900"
                      : "bg-white border-[#E4D8C8] hover:border-amber-400"
                  }`}
                >
                  {val === 1 ? "X" : val === 2 ? "O" : ""}
                </button>
              ))}
            </div>
          );
        })()}

        {/* ---------- WORD GUESS (HANGMAN) ---------- */}
        {game.gameType === "hangman" && (() => {
          const guessed = (game.state.guessedLetters as string[]) || [];
          const maskedWord = String(game.state.maskedWord || "");
          const wrongCount = Number(game.state.wrongCount || 0);
          const maxWrong = Number(game.state.maxWrong || 6);
          const secretWord = game.state.secretWord ? String(game.state.secretWord) : null;
          const clue = String(game.state.clue || "");

          return (
            <div className="space-y-4 text-center">
              <div className="rounded-2xl bg-[#0B1221] text-amber-100 p-4 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  Clue: {clue}
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold tracking-[0.22em] font-mono">
                  {isFinished && secretWord ? secretWord.split("").join(" ") : maskedWord}
                </p>
                <p className="text-xs font-semibold text-slate-300">
                  Tries remaining:{" "}
                  <strong className="text-amber-300">{Math.max(0, maxWrong - wrongCount)}</strong> /{" "}
                  {maxWrong}
                </p>
              </div>

              {isMyTurn && !isFinished ? (
                <div className="grid grid-cols-7 gap-1.5">
                  {ALPHABET.map((letter) => {
                    const used = guessed.includes(letter);
                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={used || busy}
                        onClick={() => sendMove({ letter })}
                        className={`min-h-[42px] rounded-xl font-extrabold text-sm border transition ${
                          used
                            ? "bg-slate-200 border-slate-300 text-slate-400"
                            : "bg-white border-[#E4D8C8] hover:border-amber-500 text-[#1C1917]"
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              ) : (
                !isFinished && (
                  <p className="text-sm text-[#57534E]">
                    Guessed so far: {guessed.length ? guessed.join(", ") : "none yet"}
                  </p>
                )
              )}
            </div>
          );
        })()}

        {/* ---------- TRIVIA SHOWDOWN ---------- */}
        {game.gameType === "trivia_duel" && (() => {
          const questions = (game.state.questions as Array<{
            id: string;
            prompt: string;
            options: string[];
            correctAnswer?: string;
            explanation?: string;
          }>) || [];
          const viewerSubmitted = isCreator
            ? Boolean(game.state.challengerSubmitted)
            : Boolean(game.state.opponentSubmitted);
          const viewerAnswers = (game.state.viewerAnswers as Record<string, string>) || duelAnswers;
          const allAnswered =
            questions.length > 0 && questions.every((q) => Boolean(duelAnswers[q.id]));

          return (
            <div className="space-y-3">
              {(isFinished || viewerSubmitted) && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-[#F5EFE6] p-3 text-center">
                    <p className="text-xs font-bold text-[#57534E]">{game.creatorName}</p>
                    <p className="text-xl font-extrabold text-amber-800">
                      {game.state.challengerScore !== null
                        ? `${String(game.state.challengerScore)}/${questions.length}`
                        : "Playing..."}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5EFE6] p-3 text-center">
                    <p className="text-xs font-bold text-[#57534E]">
                      {game.opponentName || "Opponent"}
                    </p>
                    <p className="text-xl font-extrabold text-amber-800">
                      {game.state.opponentScore !== null
                        ? `${String(game.state.opponentScore)}/${questions.length}`
                        : "Waiting..."}
                    </p>
                  </div>
                </div>
              )}

              {questions.map((q, idx) => {
                const picked = viewerAnswers[q.id];
                return (
                  <div key={q.id} className="rounded-2xl bg-white border border-[#E4D8C8] p-3.5 space-y-2">
                    <p className="text-sm font-bold">
                      Q{idx + 1}: {q.prompt}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {q.options.map((opt) => {
                        const isPicked = picked === opt;
                        const isCorrect = q.correctAnswer && opt === q.correctAnswer;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={viewerSubmitted || isFinished}
                            onClick={() =>
                              setDuelAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`min-h-[42px] rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold transition ${
                              viewerSubmitted && isCorrect
                                ? "bg-emerald-100 border-emerald-500 text-emerald-950"
                                : viewerSubmitted && isPicked && !isCorrect
                                ? "bg-orange-100 border-orange-500 text-orange-950"
                                : isPicked
                                ? "bg-[#0B1221] text-amber-200 border-amber-400"
                                : "bg-[#FDFBF7] border-[#E4D8C8]"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {viewerSubmitted && q.explanation && (
                      <p className="text-xs font-semibold text-emerald-800">{q.explanation}</p>
                    )}
                  </div>
                );
              })}

              {!viewerSubmitted && !isFinished && (
                <button
                  type="button"
                  disabled={!allAnswered || busy}
                  onClick={() => sendMove({ answers: duelAnswers })}
                  className="tap-target w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-base py-3 disabled:opacity-50"
                >
                  {busy ? "Scoring..." : "Submit My Answers"}
                </button>
              )}
            </div>
          );
        })()}

        {/* ---------- CHECKERS ---------- */}
        {game.gameType === "checkers" && (() => {
          const board = (game.state.board as number[]) || Array(64).fill(0);
          const myMan = isCreator ? 1 : 2;
          const myKing = isCreator ? 3 : 4;
          const handleSquareTap = async (idx: number) => {
            if (!isMyTurn || busy) return;
            const piece = board[idx];
            if (piece === myMan || piece === myKing) {
              setSelectedSquare(idx === selectedSquare ? null : idx);
              return;
            }
            if (selectedSquare !== null && piece === 0) {
              await sendMove({ from: selectedSquare, to: idx });
              setSelectedSquare(null);
            }
          };

          return (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#5C5550] text-center">
                {isFinished
                  ? "Match complete!"
                  : isMyTurn
                  ? "Tap one of your pieces, then tap a dark diagonal square to move or jump."
                  : "Waiting on your opponent's move..."}
              </p>
              <div className="grid grid-cols-8 aspect-square w-full max-w-[360px] mx-auto rounded-2xl overflow-hidden border-2 border-[#231F1D] shadow-md">
                {board.map((val, idx) => {
                  const r = Math.floor(idx / 8);
                  const c = idx % 8;
                  const isDark = (r + c) % 2 === 1;
                  const isSel = selectedSquare === idx;
                  const isLast = game.state.lastFrom === idx || game.state.lastTo === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!isDark}
                      onClick={() => handleSquareTap(idx)}
                      className={`relative flex items-center justify-center transition ${
                        isDark ? "bg-[#5C4638]" : "bg-[#F3EDE2]"
                      } ${isSel ? "ring-4 ring-inset ring-[#FCD34D]" : isLast ? "ring-2 ring-inset ring-amber-300/70" : ""}`}
                    >
                      {val !== 0 && (
                        <span
                          className={`w-[74%] h-[74%] rounded-full border-2 shadow flex items-center justify-center text-[10px] font-extrabold ${
                            val === 1 || val === 3
                              ? "bg-[#C2410C] border-[#FED7AA] text-white"
                              : "bg-[#231F1D] border-[#D6CEC8] text-[#FCD34D]"
                          }`}
                        >
                          {val === 3 || val === 4 ? "★" : ""}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-center gap-4 text-xs font-bold text-[#5C5550]">
                <span>🟠 {game.creatorName.split(" ")[0]} (moves up)</span>
                <span>⚫ {(game.opponentName || "Family").split(" ")[0]} (moves down)</span>
              </div>
            </div>
          );
        })()}

        {/* ---------- EMOJI CHARADES ---------- */}
        {game.gameType === "emoji_charades" && (() => {
          const emojis = String(game.state.emojis || "❓");
          const category = String(game.state.category || "Family");
          const maskedAnswer = String(game.state.maskedAnswer || "");
          const guesses = (game.state.guesses as string[]) || [];
          const maxGuesses = Number(game.state.maxGuesses || 4);
          const answer = game.state.answer ? String(game.state.answer) : null;
          const canGuess = !isFinished && (game.isBot || !isCreator);

          return (
            <div className="space-y-4 text-center">
              <div className="rounded-3xl bg-[#FFFBEB] border-2 border-[#FCD34D] p-6 space-y-2">
                <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white text-[#92400E] border border-[#F59E0B]/40">
                  Category: {category}
                </span>
                <p className="text-5xl tracking-wider py-2">{emojis}</p>
                <p className="font-mono text-lg font-extrabold tracking-widest text-[#231F1D]">
                  {isFinished && answer ? answer : maskedAnswer}
                </p>
                <p className="text-xs font-semibold text-[#5C5550]">
                  Guesses used: {guesses.length} / {maxGuesses}
                </p>
              </div>

              {guesses.length > 0 && (
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {guesses.map((g, i) => (
                    <span
                      key={i}
                      className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F3EDE2] text-[#5C5550]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {canGuess && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!emojiGuess.trim()) return;
                    await sendMove({ guess: emojiGuess.trim() });
                    setEmojiGuess("");
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={emojiGuess}
                    onChange={(e) => setEmojiGuess(e.target.value)}
                    placeholder="Type your guess..."
                    className="flex-1 rounded-xl border-2 border-[#E6DDD0] bg-white px-3 py-2.5"
                  />
                  <button
                    type="submit"
                    disabled={busy || !emojiGuess.trim()}
                    className="tap-target rounded-xl bg-[#C2410C] text-white font-extrabold px-5 disabled:opacity-50"
                  >
                    Guess
                  </button>
                </form>
              )}

              {!canGuess && !isFinished && (
                <p className="text-xs font-semibold text-[#5C5550]">
                  Secret answer: <strong>{answer}</strong> — waiting for family to guess!
                </p>
              )}
            </div>
          );
        })()}

        {error && (
          <p className="text-sm font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl p-2.5">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
