"use client";

import React, { useEffect, useState } from "react";
import { Bell, Smartphone, X } from "lucide-react";
import { useApp } from "./AppContext";
import {
  getPushEnvironment,
  subscribeToPush,
  syncExistingPushSubscription,
} from "@/lib/push-client";

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export function PushPromptBanner() {
  const { user, circles, showIosGuide, setShowIosGuide, showToast } = useApp();
  const [visible, setVisible] = useState(false);
  const [needsIos, setNeedsIos] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !user || circles.length === 0) {
      setVisible(false);
      return;
    }

    const snoozeKey = `fqh_push_prompt_snooze_${user.id}`;
    try {
      const snoozedUntil = Number(window.localStorage.getItem(snoozeKey) || "0");
      if (snoozedUntil > Date.now()) {
        setVisible(false);
        return;
      }
    } catch {
      // ignore storage issues
    }

    let cancelled = false;
    (async () => {
      const env = getPushEnvironment();
      if (env.needsIosHomeScreen) {
        if (!cancelled) {
          setNeedsIos(true);
          setVisible(true);
        }
        return;
      }

      if (!env.supported || env.permission === "denied") {
        if (!cancelled) setVisible(false);
        return;
      }

      const status = await syncExistingPushSubscription();
      if (cancelled) return;
      if (!status.configured || status.enabled || status.permission === "denied") {
        setVisible(false);
      } else {
        setNeedsIos(false);
        setVisible(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, circles.length]);

  if (!user || !visible || showIosGuide) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(
        `fqh_push_prompt_snooze_${user.id}`,
        String(Date.now() + SNOOZE_MS)
      );
    } catch {
      // ignore storage issues
    }
    setVisible(false);
  };

  const handleEnable = async () => {
    setBusy(true);
    try {
      const res = await subscribeToPush();
      if (res.ok) {
        showToast("Push alerts enabled! You're all set.");
        setVisible(false);
      } else if (res.reason === "ios_home_screen") {
        setShowIosGuide(true);
      } else if (res.reason === "denied") {
        showToast(res.message);
        setVisible(false);
      } else {
        showToast(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[#ECFDF5] border-b border-[#6EE7B7] px-3 py-2.5 z-30">
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0">
          <span className="mt-0.5 w-7 h-7 rounded-xl bg-[#1E6B52] text-white flex items-center justify-center shrink-0">
            {needsIos ? <Smartphone className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          </span>
          <p className="text-xs font-semibold text-[#064E3B] leading-snug">
            {needsIos ? (
              <>
                <strong className="font-extrabold">Want family push alerts on your iPhone/iPad?</strong>{" "}
                Add the app to your Home Screen first so iOS can send notifications.
              </>
            ) : (
              <>
                <strong className="font-extrabold">Turn on family alerts?</strong>{" "}
                Hear right away when family waves, rings your doorbell, shares photos, or takes a game turn.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={needsIos ? () => setShowIosGuide(true) : handleEnable}
            className="min-h-[36px] px-3 rounded-xl bg-[#1E6B52] hover:bg-[#16523F] text-white text-xs font-extrabold whitespace-nowrap transition disabled:opacity-60"
          >
            {needsIos ? "How to Add" : busy ? "Enabling..." : "Enable Alerts"}
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss notification prompt"
            className="min-h-[36px] px-2 rounded-xl text-xs font-bold text-[#065F46] hover:bg-[#D1FAE5] flex items-center gap-1 whitespace-nowrap"
          >
            <span className="hidden sm:inline">Not now</span>
            <X className="w-4 h-4 sm:hidden" />
          </button>
        </div>
      </div>
    </div>
  );
}
