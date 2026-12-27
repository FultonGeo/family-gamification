"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, CheckCircle2 } from "lucide-react";
import { useApp } from "./AppContext";
import { InfoTip } from "./InfoTip";

interface CardItem {
  uid: string;
  pairId: string;
  emoji: string;
  label: string;
}

export interface DailyMemoryData {
  theme: string;
  pairs: Array<{ id: string; emoji: string; label: string }>;
  solved: boolean;
  bestMoves: number | null;
  solvers: Array<{ displayName: string; moves: number }>;
}

export function MemoryMatchGame({
  circleId,
  data,
  onUpdated,
}: {
  circleId: string;
  data: DailyMemoryData;
  onUpdated: () => Promise<void>;
}) {
  const { showToast, refreshSession } = useApp();
  const [seed, setSeed] = useState(1);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(false);

  const deck: CardItem[] = useMemo(() => {
    const items: CardItem[] = [];
    for (const p of data.pairs) {
      items.push({ uid: `${p.id}-a`, pairId: p.id, emoji: p.emoji, label: p.label });
      items.push({ uid: `${p.id}-b`, pairId: p.id, emoji: p.emoji, label: p.label });
    }
    let s = seed * 2654435761;
    for (let i = items.length - 1; i > 0; i--) {
      s = Math.imul(s ^ (s >>> 13), 1274126177);
      const j = (s >>> 0) % (i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }, [data.pairs, seed]);

  const flipCard = (card: CardItem) => {
    if (flipped.length === 2 || flipped.includes(card.uid) || matched.includes(card.pairId)) {
      return;
    }
    const next = [...flipped, card.uid];
    setFlipped(next);

    if (next.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const first = deck.find((c) => c.uid === next[0]);
      if (first && first.pairId === card.pairId) {
        const nextMatched = [...matched, card.pairId];
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length === data.pairs.length) {
          setDone(true);
          fetch("/api/daily-puzzles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "memory_complete",
              circleId,
              moves: nextMoves,
            }),
          })
            .then((r) => r.json())
            .then(async (json) => {
              if (json.xp?.awarded) {
                showToast(`Matched all pairs in ${nextMoves} moves! +${json.xp.awarded} XP`);
                await refreshSession();
              } else {
                showToast(`Matched all pairs in ${nextMoves} moves!`);
              }
              await onUpdated();
            })
            .catch(() => {});
        }
      } else {
        window.setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  const reset = () => {
    setSeed((s) => s + 1);
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setDone(false);
  };

  return (
    <div className="fqh-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-[#231F1D]">🃏 Memory Card Match</h3>
          <p className="text-xs text-[#5C5550]">
            Today&apos;s deck: <strong>{data.theme}</strong> • Moves: {moves} • +35 XP
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <InfoTip
            variant="pill"
            pillLabel="How to Play"
            title="How to Play Memory Match"
            summary="Flip two cards at a time to uncover matching pairs in the fewest moves!"
            steps={[
              { icon: "🃏", label: "1. Flip Two Cards", text: "Tap any two '?' cards to peek at their icons." },
              { icon: "✨", label: "2. Remember & Match", text: "Matching pairs stay open in green. Different cards flip back over — remember where they were!" },
              { icon: "🏆", label: "3. Fewest Moves Wins", text: "Compare your best move count with the rest of the family today." },
            ]}
          />
          <button
            type="button"
            onClick={reset}
            className="min-h-[38px] px-3 rounded-xl bg-[#F3EDE2] border border-[#E6DDD0] text-xs font-extrabold text-[#231F1D] flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {deck.map((card) => {
          const isUp = flipped.includes(card.uid) || matched.includes(card.pairId);
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => flipCard(card)}
              className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-3xl transition ${
                matched.includes(card.pairId)
                  ? "bg-[#ECFDF5] border-[#1E6B52]"
                  : isUp
                  ? "bg-white border-[#C2410C]"
                  : "bg-[#231F1D] border-[#3E3734] text-[#FCD34D] hover:bg-[#322C29]"
              }`}
              aria-label={isUp ? card.label : "Face down card"}
            >
              {isUp ? card.emoji : "?"}
            </button>
          );
        })}
      </div>

      {(done || data.solved) && (
        <div className="flex items-center justify-between rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-extrabold text-[#14532D]">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#1E6B52]" />
            {done ? `Finished in ${moves} moves!` : `Best today: ${data.bestMoves} moves`}
          </span>
          <button type="button" onClick={reset} className="underline">
            Play again
          </button>
        </div>
      )}

      {data.solvers.length > 0 && (
        <div className="pt-2 border-t border-[#E6DDD0] text-xs font-semibold text-[#5C5550]">
          <strong className="text-[#231F1D]">Family bests today:</strong>{" "}
          {data.solvers.map((s) => `${s.displayName.split(" ")[0]} (${s.moves} moves)`).join(" • ")}
        </div>
      )}
    </div>
  );
}
