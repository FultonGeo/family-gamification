"use client";

import React, { useState } from "react";
import { Shuffle, CheckCircle2 } from "lucide-react";
import { useApp } from "./AppContext";
import { InfoTip } from "./InfoTip";

interface GroupItem {
  theme: string;
  difficulty: 1 | 2 | 3 | 4;
  words: string[];
}

export interface DailyConnectionsData {
  id: string;
  title: string;
  words: string[];
  solvedGroups: GroupItem[];
  allGroups: GroupItem[] | null;
  mistakes: number;
  maxMistakes: number;
  solved: boolean;
  finished: boolean;
  solvers: Array<{ displayName: string; solved: boolean; attempts: number }>;
}

const DIFF_STYLE: Record<number, string> = {
  1: "bg-[#FEF3C7] border-[#F59E0B] text-[#78350F]",
  2: "bg-[#ECFDF5] border-[#1E6B52] text-[#14532D]",
  3: "bg-[#E0F2FE] border-[#0284C7] text-[#0C4A6E]",
  4: "bg-[#F3E8FF] border-[#9333EA] text-[#581C87]",
};

export function DailyConnections({
  circleId,
  data,
  onUpdated,
}: {
  circleId: string;
  data: DailyConnectionsData;
  onUpdated: () => Promise<void>;
}) {
  const { showToast, refreshSession } = useApp();
  const [selected, setSelected] = useState<string[]>([]);
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const solvedWordSet = new Set(data.solvedGroups.flatMap((g) => g.words));
  const baseWords = customOrder || data.words;
  const remainingWords = baseWords.filter((w) => !solvedWordSet.has(w));
  const displayGroups = data.finished && data.allGroups ? data.allGroups : data.solvedGroups;

  const toggleWord = (w: string) => {
    if (data.finished || busy) return;
    setSelected((prev) => {
      if (prev.includes(w)) return prev.filter((x) => x !== w);
      if (prev.length >= 4) return prev;
      return [...prev, w];
    });
  };

  const shuffleRemaining = () => {
    const copy = [...remainingWords];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCustomOrder([...Array.from(solvedWordSet), ...copy]);
  };

  const submitGroup = async () => {
    if (selected.length !== 4 || busy || data.finished) return;
    setBusy(true);
    try {
      const res = await fetch("/api/daily-puzzles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connections_guess",
          circleId,
          words: selected,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Could not submit");
        return;
      }
      if (json.matchedGroup) {
        showToast(`Nice! Found "${json.matchedGroup.theme}"!`);
        setSelected([]);
      } else if (json.oneAway) {
        showToast("So close — one away!");
      } else {
        showToast("Not quite a group — try again!");
      }
      if (json.xp?.awarded) {
        await refreshSession();
      }
      await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fqh-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-[#231F1D]">
            🧩 Daily 4×4 Connections
          </h3>
          <p className="text-xs text-[#5C5550]">
            Group 4 words with a hidden link • Theme: <strong>{data.title}</strong> • +50 XP
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <InfoTip
            variant="pill"
            pillLabel="How to Play"
            title="How to Play Connections"
            summary="Find 4 hidden groups of 4 words that share something in common!"
            steps={[
              { icon: "👆", label: "1. Pick 4 Matching Words", text: "Tap 4 tiles you think belong to the same category, then press Submit 4." },
              { icon: "😮", label: "2. Watch for 'One Away!'", text: "If 3 of your 4 words belong together, we'll tell you you're just one away." },
              { icon: "🎨", label: "3. Color Difficulty", text: "Groups reveal in Yellow (easiest), Green, Blue, and Purple (trickiest!)." },
              { icon: "❤️", label: "4. 4 Mistakes Allowed", text: "Use Shuffle anytime to spot fresh word patterns." },
            ]}
          />
          {data.solved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-xs font-extrabold text-[#14532D] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Solved!
            </span>
          )}
        </div>
      </div>

      {/* Revealed Groups */}
      {displayGroups.length > 0 && (
        <div className="space-y-2">
          {displayGroups
            .slice()
            .sort((a, b) => a.difficulty - b.difficulty)
            .map((g) => (
              <div
                key={g.theme}
                className={`rounded-2xl border-2 p-3 text-center ${DIFF_STYLE[g.difficulty] || DIFF_STYLE[1]}`}
              >
                <p className="font-extrabold text-xs uppercase tracking-wide">{g.theme}</p>
                <p className="text-xs font-bold mt-0.5">{g.words.join(" • ")}</p>
              </div>
            ))}
        </div>
      )}

      {/* Active Tile Grid */}
      {!data.finished && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {remainingWords.map((word) => {
              const isSelected = selected.includes(word);
              return (
                <button
                  key={word}
                  type="button"
                  onClick={() => toggleWord(word)}
                  className={`min-h-[54px] rounded-xl border-2 px-1.5 py-2 text-[11px] sm:text-xs font-extrabold leading-tight flex items-center justify-center text-center transition ${
                    isSelected
                      ? "bg-[#231F1D] text-white border-[#231F1D]"
                      : "bg-[#FBF9F5] text-[#231F1D] border-[#E6DDD0] hover:border-[#C2410C]"
                  }`}
                >
                  {word}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs font-bold text-[#5C5550]">
            <span>
              Mistakes left:{" "}
              <strong className="text-[#C2410C]">
                {"● ".repeat(Math.max(0, data.maxMistakes - data.mistakes))}
                {"○ ".repeat(Math.min(data.maxMistakes, data.mistakes))}
              </strong>
            </span>
            <span>{selected.length} / 4 selected</span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={shuffleRemaining}
              className="tap-target rounded-xl bg-[#F3EDE2] border border-[#E6DDD0] text-[#231F1D] px-3 font-bold text-xs flex items-center gap-1"
            >
              <Shuffle className="w-4 h-4" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              disabled={selected.length === 0}
              className="tap-target rounded-xl bg-white border border-[#E6DDD0] text-[#5C5550] px-3 font-bold text-xs disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={submitGroup}
              disabled={selected.length !== 4 || busy}
              className="tap-target flex-1 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-sm disabled:opacity-40"
            >
              {busy ? "Checking..." : "Submit 4"}
            </button>
          </div>
        </>
      )}

      {data.solvers.length > 0 && (
        <div className="pt-2 border-t border-[#E6DDD0] text-xs font-semibold text-[#5C5550]">
          <strong className="text-[#231F1D]">Played today:</strong>{" "}
          {data.solvers
            .map((s) => `${s.displayName.split(" ")[0]} (${s.solved ? "Solved" : "Tried"})`)
            .join(" • ")}
        </div>
      )}
    </div>
  );
}
