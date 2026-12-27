"use client";

import React from "react";
import { OFRENDA_OBJECT_MAP } from "@/lib/memorial-match";
import type { MemorialItem, OfrendaItem } from "@/lib/types";

/**
 * Interactive 3-Tier Stylized 3D Digital Ofrenda
 * Features papel picado banners, marigold garlands, candlelight,
 * Remembrance Day Golden Glow, and tappable offerings on every tier.
 */
export function Ofrenda3DScene({
  memorial,
  selectedItemId,
  onSelectItem,
}: {
  memorial: MemorialItem;
  selectedItemId: string | null;
  onSelectItem: (item: OfrendaItem) => void;
}) {
  const tier1 = memorial.items.filter((i) => i.tier === 1);
  const tier2 = memorial.items.filter((i) => i.tier === 2);
  const tier3 = memorial.items.filter((i) => i.tier === 3);

  const years =
    memorial.birthYear || memorial.passingYear
      ? `${memorial.birthYear || "?"} – ${memorial.passingYear || "?"}`
      : null;

  const renderTierObjects = (list: OfrendaItem[], emptyHint: string) => (
    <div className="flex flex-wrap items-center justify-center gap-2 min-h-[42px] px-2">
      {list.length === 0 ? (
        <span className="text-[10px] font-semibold text-[#FDE68A]/60 italic">{emptyHint}</span>
      ) : (
        list.map((item) => {
          const def = OFRENDA_OBJECT_MAP[item.objectType] || { emoji: "🕯️", label: "Offering" };
          const active = selectedItemId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem(item)}
              title={`${def.label} placed by ${item.placedByName}`}
              className={`relative w-10 h-10 rounded-xl flex items-center justify-center text-2xl transition transform hover:scale-110 ${
                active
                  ? "bg-[#F59E0B] ring-2 ring-white scale-110 shadow-lg"
                  : "bg-[#3B1F2B]/80 border border-[#F59E0B]/45 hover:bg-[#582B3D]"
              }`}
            >
              <span>{def.emoji}</span>
              {item.audioUrl && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#10B981] border border-white text-[8px] flex items-center justify-center">
                  ♪
                </span>
              )}
            </button>
          );
        })
      )}
    </div>
  );

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border-2 p-4 space-y-2 shadow-2xl ${
        memorial.remembranceGlow.isGlowing
          ? "border-[#FCD34D] shadow-[0_0_32px_rgba(251,191,36,0.45)]"
          : "border-[#F59E0B]/50"
      }`}
      style={{
        background:
          "radial-gradient(circle at 50% 25%, #5C2232 0%, #2B1320 55%, #160A11 100%)",
      }}
    >
      {/* Papel Picado Banner Strip */}
      <div className="flex justify-center gap-1.5 pb-1" aria-hidden="true">
        {["#EC4899", "#F59E0B", "#10B981", "#38BDF8", "#F97316", "#A855F7", "#FCD34D"].map(
          (col, idx) => (
            <div
              key={idx}
              className="w-7 h-5 rounded-b-md shadow-sm opacity-90"
              style={{
                backgroundColor: col,
                clipPath: "polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)",
              }}
            />
          )
        )}
      </div>

      {memorial.remembranceGlow.isGlowing && (
        <div className="text-center">
          <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-[#F59E0B]/25 border border-[#FCD34D] text-[#FEF08A] text-[10px] font-extrabold uppercase tracking-wider">
            ✨ {memorial.remembranceGlow.reason}
          </span>
        </div>
      )}

      {/* TIER 1 (Top — Portrait & Highest Offerings) */}
      <div className="relative mx-auto max-w-[260px] rounded-2xl bg-gradient-to-b from-[#451A2B] to-[#2E101D] border-2 border-[#F59E0B]/60 p-3 text-center space-y-2 shadow-lg">
        <div className="flex items-center justify-center gap-3">
          <span className="text-xl animate-pulse">🕯️</span>
          <div className="w-20 h-20 rounded-2xl overflow-hidden border-[3px] border-[#FCD34D] bg-[#231F1D] flex items-center justify-center shadow-[0_0_20px_rgba(251,191,36,0.4)]">
            {memorial.portraitUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={memorial.portraitUrl}
                alt={memorial.fullName}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="w-full h-full object-cover select-none fqh-photo-protected"
              />
            ) : (
              <span className="text-3xl">🌼</span>
            )}
          </div>
          <span className="text-xl animate-pulse">🕯️</span>
        </div>
        <div>
          <p className="text-sm font-extrabold text-[#FEF3C7] leading-tight">
            {memorial.fullName}
          </p>
          {years && <p className="text-[11px] font-bold text-[#FCD34D]">{years}</p>}
        </div>
        {tier1.length > 0 && renderTierObjects(tier1, "")}
      </div>

      {/* Marigold Garland Divider */}
      <div className="flex justify-center gap-1 text-sm leading-none select-none" aria-hidden="true">
        {"🌼🧡🌼🧡🌼🧡🌼🧡🌼".split("").map((ch, i) => (
          <span key={i}>{ch}</span>
        ))}
      </div>

      {/* TIER 2 (Middle — Perspective Ledge) */}
      <div className="mx-auto max-w-[330px] rounded-2xl bg-gradient-to-b from-[#6B2135] to-[#411321] border-t-4 border-[#F59E0B] border-x border-b border-[#F59E0B]/40 py-2.5 shadow-xl">
        <p className="text-[9px] font-extrabold uppercase tracking-widest text-[#FDE68A]/75 text-center mb-1">
          Middle Tier • Candles, Music &amp; Keepsakes
        </p>
        {renderTierObjects(tier2, "Place a candle or favorite song")}
      </div>

      {/* TIER 3 (Base — Wide Altar Floor) */}
      <div className="mx-auto w-full rounded-2xl bg-gradient-to-b from-[#7C2D12] to-[#431407] border-t-4 border-[#FCD34D] border-x border-b border-[#F59E0B]/50 py-3 shadow-2xl">
        <p className="text-[9px] font-extrabold uppercase tracking-widest text-[#FEF08A]/80 text-center mb-1">
          Base Tier • Flowers, Dishes &amp; Letters
        </p>
        {renderTierObjects(tier3, "Add marigolds, favorite food, or a letter")}
      </div>
    </div>
  );
}
