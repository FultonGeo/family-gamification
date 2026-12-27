"use client";

import React, { useEffect, useState } from "react";
import { Delete, CornerDownLeft, CheckCircle2 } from "lucide-react";
import { useApp } from "./AppContext";
import { InfoTip } from "./InfoTip";

interface WordleGuessRow {
  word: string;
  evals: string[];
}

export interface DailyWordleData {
  length: number;
  maxAttempts: number;
  guesses: WordleGuessRow[];
  solved: boolean;
  finished: boolean;
  answer: string | null;
  solvers: Array<{ displayName: string; solved: boolean; attempts: number }>;
}

const KB_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "DEL"],
];

export function DailyWordle({
  circleId,
  data,
  onUpdated,
}: {
  circleId: string;
  data: DailyWordleData;
  onUpdated: () => Promise<void>;
}) {
  const { showToast, refreshSession } = useApp();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const keyStatus: Record<string, "correct" | "present" | "absent"> = {};
  for (const row of data.guesses) {
    row.word.split("").forEach((ch, idx) => {
      const ev = row.evals[idx] as "correct" | "present" | "absent";
      if (ev === "correct") keyStatus[ch] = "correct";
      else if (ev === "present" && keyStatus[ch] !== "correct") keyStatus[ch] = "present";
      else if (!keyStatus[ch]) keyStatus[ch] = "absent";
    });
  }

  const submitGuess = async () => {
    if (draft.length !== 5 || busy || data.finished) return;
    setBusy(true);
    try {
      const res = await fetch("/api/daily-puzzles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "wordle_guess",
          circleId,
          word: draft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Could not submit word");
        return;
      }
      setDraft("");
      if (json.xp?.awarded) {
        showToast(
          json.solved
            ? `🎉 Solved Wordle! +${json.xp.awarded} XP`
            : `Nice try! +${json.xp.awarded} XP`
        );
        await refreshSession();
      }
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const pressKey = (k: string) => {
    if (data.finished || busy) return;
    if (k === "DEL") setDraft((d) => d.slice(0, -1));
    else if (k === "ENTER") submitGuess();
    else if (draft.length < 5) setDraft((d) => d + k);
  };

  useEffect(() => {
    if (data.finished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Backspace") {
        e.preventDefault();
        setDraft((d) => d.slice(0, -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        submitGuess();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        setDraft((d) => (d.length < 5 ? d + e.key.toUpperCase() : d));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const tileColor = (ev?: string) => {
    if (ev === "correct") return "bg-[#1E6B52] border-[#1E6B52] text-white";
    if (ev === "present") return "bg-[#D97706] border-[#D97706] text-white";
    if (ev === "absent") return "bg-[#78716C] border-[#78716C] text-white";
    return "bg-white border-[#D6CCC0] text-[#231F1D]";
  };

  return (
    <div className="fqh-card p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-[#231F1D]">🟩 Daily Family Wordle</h3>
          <p className="text-xs text-[#5C5550]">Same 5-letter word for the whole family today • +45 XP</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <InfoTip
            variant="pill"
            pillLabel="How to Play"
            title="How to Play Daily Wordle"
            summary="Guess the secret 5-letter word in 6 tries! After each guess, the tile colors change to show how close you are."
            steps={[
              { icon: "⌨️", label: "1. Type Any 5-Letter Word", text: "Use the buttons below (or your computer keyboard) and tap Enter to check your guess." },
              { icon: "🎯", label: "2. Use the Color Clues", text: "Each tile turns Green, Amber, or Gray to guide your next guess." },
              { icon: "🏆", label: "3. Solve Together", text: "Everyone in the family gets the same word each day — no spoilers until you finish!" },
            ]}
          >
            <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3 space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase text-[#5C5550]">Example Colors</p>
              <div className="flex items-center gap-2.5">
                <div className="flex gap-1">
                  <span className="w-8 h-8 rounded-lg bg-[#1E6B52] text-white font-black text-sm flex items-center justify-center">S</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">M</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">I</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">L</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">E</span>
                </div>
                <p className="text-[11px] text-[#231F1D]"><strong>S</strong> is in the <strong>right spot!</strong></p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex gap-1">
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">H</span>
                  <span className="w-8 h-8 rounded-lg bg-[#D97706] text-white font-black text-sm flex items-center justify-center">E</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">A</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">R</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">T</span>
                </div>
                <p className="text-[11px] text-[#231F1D]"><strong>E</strong> is in the word, <strong>wrong spot.</strong></p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex gap-1">
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">P</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">I</span>
                  <span className="w-8 h-8 rounded-lg bg-[#78716C] text-white font-black text-sm flex items-center justify-center">Z</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">Z</span>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#D6CCC0] text-[#231F1D] font-black text-sm flex items-center justify-center">A</span>
                </div>
                <p className="text-[11px] text-[#231F1D]"><strong>Z</strong> is <strong>not in the word.</strong></p>
              </div>
            </div>
          </InfoTip>
          {data.solved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-xs font-extrabold text-[#14532D]">
              <CheckCircle2 className="w-3.5 h-3.5" /> Solved!
            </span>
          )}
        </div>
      </div>

      {/* 6x5 Board */}
      <div className="grid gap-1.5 max-w-[280px] mx-auto">
        {Array.from({ length: 6 }).map((_, rIdx) => {
          const past = data.guesses[rIdx];
          const isCurrent = !past && rIdx === data.guesses.length && !data.finished;
          return (
            <div key={rIdx} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((__, cIdx) => {
                const ch = past ? past.word[cIdx] : isCurrent ? draft[cIdx] || "" : "";
                const ev = past ? past.evals[cIdx] : undefined;
                return (
                  <div
                    key={cIdx}
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center text-xl font-extrabold uppercase transition ${tileColor(
                      ev
                    )} ${isCurrent && ch ? "border-[#231F1D]" : ""}`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {data.finished && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3 text-center text-sm font-bold text-[#231F1D]">
          {data.solved ? "You cracked today's word!" : "Today's word was:"}{" "}
          <span className="font-extrabold tracking-widest text-[#C2410C]">{data.answer}</span>
        </div>
      )}

      {/* Friendly On-Screen Keyboard */}
      {!data.finished && (
        <div className="space-y-1.5">
          {KB_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex justify-center gap-1">
              {row.map((k) => {
                const st = keyStatus[k];
                const bg =
                  st === "correct"
                    ? "bg-[#1E6B52] text-white"
                    : st === "present"
                    ? "bg-[#D97706] text-white"
                    : st === "absent"
                    ? "bg-[#A8A29E] text-white"
                    : "bg-[#F3EDE2] text-[#231F1D] border border-[#E6DDD0]";
                const isWide = k === "ENTER" || k === "DEL";
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => pressKey(k)}
                    className={`min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center transition ${bg} ${
                      isWide ? "px-3 text-[11px]" : "flex-1 max-w-[34px]"
                    }`}
                  >
                    {k === "DEL" ? (
                      <Delete className="w-4 h-4" />
                    ) : k === "ENTER" ? (
                      <CornerDownLeft className="w-4 h-4" />
                    ) : (
                      k
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {data.solvers.length > 0 && (
        <div className="pt-2 border-t border-[#E6DDD0] text-xs font-semibold text-[#5C5550]">
          <strong className="text-[#231F1D]">Played today:</strong>{" "}
          {data.solvers
            .map((s) => `${s.displayName.split(" ")[0]} (${s.solved ? `${s.attempts}/6` : "X/6"})`)
            .join(" • ")}
        </div>
      )}
    </div>
  );
}
