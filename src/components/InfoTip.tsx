"use client";

import React, { useEffect, useState } from "react";
import { HelpCircle, X } from "lucide-react";

export interface InfoTipStep {
  icon?: string;
  label: string;
  text: string;
}

export function InfoTip({
  title,
  summary,
  steps,
  children,
  variant = "icon",
  pillLabel = "How it works",
  dark = false,
  className = "",
}: {
  title: string;
  summary: string;
  steps?: InfoTipStep[];
  children?: React.ReactNode;
  variant?: "icon" | "pill";
  pillLabel?: string;
  dark?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={summary}
        aria-label={`${title} — ${summary}`}
        className={`inline-flex items-center justify-center gap-1 rounded-full transition cursor-pointer shrink-0 ${
          variant === "pill"
            ? dark
              ? "min-h-[30px] px-2.5 text-[11px] font-extrabold bg-white/15 hover:bg-white/25 text-[#FCD34D] border border-[#FCD34D]/45"
              : "min-h-[30px] px-2.5 text-[11px] font-extrabold bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/50"
            : dark
            ? "w-8 h-8 bg-white/15 hover:bg-white/25 text-[#FCD34D] border border-[#FCD34D]/40"
            : "w-7 h-7 bg-[#F3EDE2] hover:bg-[#FEF3C7] text-[#5C5550] hover:text-[#92400E] border border-[#E6DDD0]"
        } ${className}`}
      >
        <HelpCircle className={variant === "pill" ? "w-3.5 h-3.5" : "w-4 h-4"} />
        {variant === "pill" && <span>{pillLabel}</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[200] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div
            className="bg-white text-[#231F1D] w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-[#E6DDD0] shadow-2xl p-5 space-y-3.5 safe-pb"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] flex items-center justify-center shrink-0">
                  <HelpCircle className="w-5 h-5" />
                </span>
                <h3 className="text-lg font-extrabold leading-tight text-[#231F1D]">{title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close help"
                className="w-9 h-9 rounded-full bg-[#F3EDE2] hover:bg-[#E6DDD0] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5 text-[#231F1D]" />
              </button>
            </div>

            <p className="text-sm text-[#5C5550] leading-relaxed">{summary}</p>

            {steps && steps.length > 0 && (
              <div className="space-y-2">
                {steps.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3"
                  >
                    {s.icon && <span className="text-lg leading-none mt-0.5 shrink-0">{s.icon}</span>}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#231F1D]">{s.label}</p>
                      <p className="text-xs text-[#5C5550] leading-snug mt-0.5">{s.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {children}

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="tap-target w-full rounded-2xl bg-[#231F1D] hover:bg-[#322C29] text-white font-extrabold text-sm py-2.5"
            >
              Got it!
            </button>
          </div>
        </div>
      )}
    </>
  );
}
