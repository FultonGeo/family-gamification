"use client";

import React from "react";
import { Share, PlusSquare, Smartphone, X } from "lucide-react";

export function IosInstallModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const dismissForever = () => {
    try {
      window.localStorage.setItem("fqh_ios_install_dismissed", "1");
    } catch {
      // ignore
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Family Quest Hub to Home Screen"
    >
      <div className="bg-[#FDFBF7] text-[#1C1917] rounded-3xl w-full max-w-md p-6 border-2 border-amber-400/60 shadow-2xl safe-pb">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#0B1221] text-amber-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold leading-tight">Add to Home Screen</h2>
              <p className="text-sm text-[#57534E]">
                Feels just like a real iPhone app — no browser bar!
              </p>
            </div>
          </div>
          <button
            onClick={dismissForever}
            aria-label="Close install guide"
            className="tap-target rounded-full flex items-center justify-center text-[#57534E] hover:bg-stone-200"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <ol className="space-y-3 my-5 text-base">
          <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8]">
            <span className="w-8 h-8 rounded-full bg-[#0B1221] text-amber-300 font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <span className="flex-1">
              Tap the Safari <strong>Share</strong> icon{" "}
              <Share className="inline w-5 h-5 text-blue-600 -mt-0.5" /> at the bottom of your screen.
            </span>
          </li>
          <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8]">
            <span className="w-8 h-8 rounded-full bg-[#0B1221] text-amber-300 font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <span className="flex-1">Scroll down the menu to find the home screen option.</span>
          </li>
          <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8]">
            <span className="w-8 h-8 rounded-full bg-[#0B1221] text-amber-300 font-bold flex items-center justify-center shrink-0">
              3
            </span>
            <span className="flex-1">
              Tap <strong>Add to Home Screen</strong>{" "}
              <PlusSquare className="inline w-5 h-5 text-amber-600 -mt-0.5" />, then tap{" "}
              <strong>Add</strong>.
            </span>
          </li>
        </ol>

        <button
          onClick={dismissForever}
          className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-bold text-lg py-3 hover:bg-[#131F36] transition"
        >
          Got it — continue to the Hub
        </button>
      </div>
    </div>
  );
}
