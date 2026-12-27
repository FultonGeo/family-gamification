"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Volume2 } from "lucide-react";

interface TourStep {
  target?: string;
  title: string;
  body: string;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface WelcomeTourProps {
  open: boolean;
  onClose: () => void;
  firstName: string;
  audioHints?: boolean;
}

const SPOTLIGHT_PAD = 6;
const CARD_GAP = 12;
const VIEWPORT_MARGIN = 12;

export function WelcomeTour({ open, onClose, firstName, audioHints = false }: WelcomeTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);

  const steps = useMemo<TourStep[]>(
    () => [
      {
        title: `Welcome to Family Quest Hub, ${firstName || "friend"}! 👋`,
        body: "Here's a quick 1-minute tour of the basic parts of the app so you know where everything lives.",
      },
      {
        target: "tab-map",
        title: "Map",
        body: "Your family's 3D map with personal houses, pulsing mission blips, and Real-Place Drops.",
      },
      {
        target: "tab-quests",
        title: "Quests",
        body: "Weekly family story prompts. Tap a card to share a short voice story or photo and earn XP.",
      },
      {
        target: "tab-games",
        title: "Games",
        body: "Daily Wordle, Connections, Memory Match, and turn-based family games. The badge shows when it's your turn.",
      },
      {
        target: "tab-vault",
        title: "Vault",
        body: "Your private family feed, GPS-stripped view-only photos, recipes, quotes, and time capsules.",
      },
      {
        target: "tab-circles",
        title: "Circles",
        body: "Manage family members, personalized invite links, badges, Circle Admin Settings, and accessibility settings.",
      },
      {
        target: "streak",
        title: "Streak & Shields",
        body: "Keep the weekly family streak alive together. Shields protect your streak if your family misses a week.",
      },
      {
        target: "help",
        title: "Help & Privacy",
        body: "Find the FAQ and privacy details here. You can also replay this walkthrough anytime from this page.",
      },
      {
        target: "profile",
        title: "Your Profile",
        body: "Tap your avatar anytime to set your real name, customize your avatar, and adjust your settings.",
      },
      {
        title: "You're all set!",
        body: "Jump in, explore your family map, and share your first story whenever you're ready.",
      },
    ],
    [firstName],
  );

  const current = steps[stepIndex] ?? steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  const cancelSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const handleClose = useCallback(() => {
    cancelSpeech();
    onClose();
  }, [cancelSpeech, onClose]);

  const speakStep = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(`${current.title}. ${current.body}`);
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  }, [current.title, current.body]);

  // Reset to step 0 whenever the tour opens
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    } else {
      cancelSpeech();
    }
  }, [open, cancelSpeech]);

  // Cancel speech on unmount
  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, [cancelSpeech]);

  // Measure target element rect and viewport
  const measure = useCallback(() => {
    if (!open || typeof window === "undefined") return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    if (!current.target) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(`[data-tour="${current.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [open, current.target]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
  }, [open, stepIndex, measure]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, measure]);

  // Focus the primary button on each step
  useEffect(() => {
    if (!open) return;
    nextBtnRef.current?.focus();
  }, [open, stepIndex]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === "ArrowRight") {
        if (!isLast) {
          e.preventDefault();
          cancelSpeech();
          setStepIndex((i) => Math.min(i + 1, steps.length - 1));
        }
      } else if (e.key === "ArrowLeft") {
        if (!isFirst) {
          e.preventDefault();
          cancelSpeech();
          setStepIndex((i) => Math.max(i - 1, 0));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isFirst, isLast, steps.length, handleClose, cancelSpeech]);

  if (!open) return null;

  const vw = viewport.w || (typeof window !== "undefined" ? window.innerWidth : 430);
  const vh = viewport.h || (typeof window !== "undefined" ? window.innerHeight : 932);
  const cardWidth = Math.min(340, vw - VIEWPORT_MARGIN * 2);

  let cardStyle: React.CSSProperties;
  if (targetRect) {
    const rawLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(VIEWPORT_MARGIN, Math.min(rawLeft, vw - cardWidth - VIEWPORT_MARGIN));
    const placeAbove = targetRect.top > vh / 2;

    if (placeAbove) {
      cardStyle = {
        position: "fixed",
        width: `${cardWidth}px`,
        left: `${clampedLeft}px`,
        bottom: `${vh - (targetRect.top - SPOTLIGHT_PAD) + CARD_GAP}px`,
      };
    } else {
      cardStyle = {
        position: "fixed",
        width: `${cardWidth}px`,
        left: `${clampedLeft}px`,
        top: `${targetRect.top + targetRect.height + SPOTLIGHT_PAD + CARD_GAP}px`,
      };
    }
  } else {
    cardStyle = {
      position: "fixed",
      width: `${cardWidth}px`,
      left: "50%",
      top: "50%",
      transform: "translate(-50%, -50%)",
    };
  }

  const spotlightStyle: React.CSSProperties | null = targetRect
    ? {
        position: "fixed",
        top: `${targetRect.top - SPOTLIGHT_PAD}px`,
        left: `${targetRect.left - SPOTLIGHT_PAD}px`,
        width: `${targetRect.width + SPOTLIGHT_PAD * 2}px`,
        height: `${targetRect.height + SPOTLIGHT_PAD * 2}px`,
        boxShadow: "0 0 0 9999px rgba(35,31,29,0.65)",
      }
    : null;

  return (
    <div
      className={`fixed inset-0 z-[130] ${targetRect ? "" : "bg-[#231F1D]/65"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fqh-tour-title"
    >
      {spotlightStyle && (
        <div
          style={spotlightStyle}
          className="rounded-2xl ring-4 ring-[#FDBA74] pointer-events-none transition-[top,left,width,height] duration-200 ease-out"
        />
      )}

      <div
        style={cardStyle}
        className="fqh-card bg-white border border-[#E6DDD0] rounded-2xl p-4 shadow-2xl text-[#231F1D] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#C2410C]">
            Step {stepIndex + 1} of {steps.length}
          </span>
          {audioHints && (
            <button
              type="button"
              onClick={speakStep}
              className="tap-target inline-flex items-center gap-1 rounded-xl bg-[#231F1D] text-white px-2.5 py-1 text-xs font-bold"
              aria-label="Read this step aloud"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Listen
            </button>
          )}
        </div>

        <div className="space-y-1">
          <h2 id="fqh-tour-title" className="text-lg font-extrabold leading-snug text-[#231F1D]">
            {current.title}
          </h2>
          <p className="text-sm text-[#5C5550] leading-relaxed">{current.body}</p>
        </div>

        <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-hidden="true">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex ? "w-5 bg-[#C2410C]" : "w-1.5 bg-[#E6DDD0]"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {!isLast ? (
            <button
              type="button"
              onClick={handleClose}
              className="tap-target rounded-xl px-3 py-2 text-xs font-bold text-[#5C5550] hover:bg-[#FBF9F5]"
            >
              Skip
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => {
                  cancelSpeech();
                  setStepIndex((i) => Math.max(i - 1, 0));
                }}
                className="tap-target rounded-xl bg-[#F3EDE2] text-[#231F1D] px-3.5 py-2 text-sm font-bold hover:bg-[#E6DDD0]"
              >
                Back
              </button>
            )}
            <button
              ref={nextBtnRef}
              type="button"
              onClick={() => {
                if (isLast) {
                  handleClose();
                } else {
                  cancelSpeech();
                  setStepIndex((i) => Math.min(i + 1, steps.length - 1));
                }
              }}
              className="tap-target rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white px-4 py-2 text-sm font-extrabold shadow-sm"
            >
              {isLast ? "Let's go" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
