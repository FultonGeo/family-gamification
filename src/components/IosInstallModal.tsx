"use client";

import React, { useEffect, useState } from "react";
import {
  Share,
  PlusSquare,
  Smartphone,
  Tablet,
  MoreVertical,
  Download,
  CheckCircle2,
  X,
  ArrowRight,
  ChevronLeft,
  Compass,
  Bell,
  Lock,
} from "lucide-react";
import { useApp } from "./AppContext";

type DeviceTab = "iphone" | "ipad" | "android";

function detectDevice(): { tab: DeviceTab; isIosNonSafari: boolean } {
  if (typeof window === "undefined") return { tab: "iphone", isIosNonSafari: false };
  const ua = window.navigator.userAgent || "";
  const isAndroid = /Android/i.test(ua);
  const isIpad =
    /iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIphone = /iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);

  if (isAndroid) return { tab: "android", isIosNonSafari: false };
  if (isIpad) return { tab: "ipad", isIosNonSafari: !isSafari };
  if (isIphone) return { tab: "iphone", isIosNonSafari: !isSafari };
  return { tab: "iphone", isIosNonSafari: false };
}

interface StepItem {
  title: string;
  body: React.ReactNode;
  badge: React.ReactNode;
}

export function IosInstallModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, deferredInstallPrompt, clearInstallPrompt, showToast } = useApp();
  const [device, setDevice] = useState<DeviceTab>("iphone");
  const [isIosNonSafari, setIsIosNonSafari] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      const detected = detectDevice();
      setDevice(detected.tab);
      setIsIosNonSafari(detected.isIosNonSafari);
      setStep(0);
    }
  }, [open]);

  if (!open) return null;

  const dismiss = (markDone: boolean) => {
    if (markDone) {
      try {
        window.localStorage.setItem("fqh_ios_install_dismissed", "1");
        if (user) window.localStorage.setItem(`fqh_app_install_dismissed_${user.id}`, "1");
      } catch {
        // ignore
      }
    }
    onClose();
  };

  const triggerNativeInstall = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    clearInstallPrompt();
    if (choice.outcome === "accepted") {
      showToast("Awesome! Family Quest Hub is installing on your home screen!");
      dismiss(true);
    }
  };

  const stepsByDevice: Record<DeviceTab, StepItem[]> = {
    iphone: [
      {
        title: isIosNonSafari ? "Open in Safari first" : "Tap the Share button",
        body: isIosNonSafari ? (
          <>
            iPhones only let <strong>Safari</strong> add web apps to your Home Screen. Tap the{" "}
            <strong>Share / Copy link</strong> icon, paste this address in{" "}
            <strong>Safari</strong>, and follow the next two quick steps!
          </>
        ) : (
          <>
            Look at the very bottom bar of Safari on your iPhone and tap the{" "}
            <strong>Share</strong> icon (a square with an arrow pointing up).
          </>
        ),
        badge: isIosNonSafari ? (
          <Compass className="w-7 h-7 text-[#C2410C]" />
        ) : (
          <Share className="w-7 h-7 text-[#0284C7]" />
        ),
      },
      {
        title: 'Choose "Add to Home Screen"',
        body: (
          <>
            Scroll down the white menu a little bit and tap{" "}
            <strong>Add to Home Screen</strong> (right next to the little plus-square icon).
          </>
        ),
        badge: <PlusSquare className="w-7 h-7 text-[#C2410C]" />,
      },
      {
        title: 'Tap "Add" — you\'re done!',
        body: (
          <>
            Tap <strong>Add</strong> in the top-right corner. You&apos;ll now see the{" "}
            <strong>Family Quest</strong> icon right on your Home Screen — open it like any
            other app!
          </>
        ),
        badge: <CheckCircle2 className="w-7 h-7 text-[#1E6B52]" />,
      },
    ],
    ipad: [
      {
        title: isIosNonSafari ? "Open in Safari on your iPad" : "Tap Share in the top bar",
        body: isIosNonSafari ? (
          <>
            On iPad, open this link in <strong>Safari</strong> to add it as a full-screen tablet
            app right next to your favorite icons.
          </>
        ) : (
          <>
            On iPad, the <strong>Share</strong> button sits near the <strong>top-right</strong>{" "}
            of the Safari toolbar (a square with an arrow pointing up).
          </>
        ),
        badge: isIosNonSafari ? (
          <Compass className="w-7 h-7 text-[#C2410C]" />
        ) : (
          <Share className="w-7 h-7 text-[#0284C7]" />
        ),
      },
      {
        title: 'Tap "Add to Home Screen"',
        body: (
          <>
            Scroll inside the pop-over menu and choose <strong>Add to Home Screen</strong>.
          </>
        ),
        badge: <PlusSquare className="w-7 h-7 text-[#C2410C]" />,
      },
      {
        title: 'Tap "Add" & launch full screen',
        body: (
          <>
            Tap <strong>Add</strong>! Opening from your iPad Home Screen or Dock gives you a
            big, calm, full-screen view perfect for photos and family games.
          </>
        ),
        badge: <CheckCircle2 className="w-7 h-7 text-[#1E6B52]" />,
      },
    ],
    android: [
      {
        title: deferredInstallPrompt ? "Tap the 1-Tap Install button" : "Tap the 3-dot menu",
        body: deferredInstallPrompt ? (
          <>
            Your phone supports instant install! Tap <strong>Install App</strong> below and
            we&apos;ll place Family Quest Hub right on your Home Screen automatically.
          </>
        ) : (
          <>
            In Chrome, tap the <strong>three dots (⋮)</strong> in the top-right corner of your
            browser.
          </>
        ),
        badge: deferredInstallPrompt ? (
          <Download className="w-7 h-7 text-[#1E6B52]" />
        ) : (
          <MoreVertical className="w-7 h-7 text-[#C2410C]" />
        ),
      },
      {
        title: 'Tap "Add to Home screen" or "Install app"',
        body: (
          <>
            Look for <strong>Install app</strong> or <strong>Add to Home screen</strong> in the
            menu and tap it.
          </>
        ),
        badge: <PlusSquare className="w-7 h-7 text-[#C2410C]" />,
      },
      {
        title: "Confirm & open from your Home Screen",
        body: (
          <>
            Tap <strong>Install / Add</strong>. Now you can open Family Quest Hub full screen
            with one tap — no browser bar and easy notifications!
          </>
        ),
        badge: <CheckCircle2 className="w-7 h-7 text-[#1E6B52]" />,
      },
    ],
  };

  const currentSteps = stepsByDevice[device];
  const current = currentSteps[step];

  return (
    <div
      className="fixed inset-0 z-[140] bg-[#231F1D]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Family Quest Hub to your Home Screen"
    >
      <div className="bg-white text-[#231F1D] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-6 border-2 border-[#E6DDD0] shadow-2xl space-y-4 safe-pb max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] flex items-center justify-center shrink-0">
              {device === "ipad" ? (
                <Tablet className="w-6 h-6" />
              ) : (
                <Smartphone className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-extrabold leading-tight">Get It Like a Real App</h2>
              <p className="text-sm text-[#5C5550]">
                Takes 15 seconds — no App Store needed!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismiss(true)}
            aria-label="Close install walkthrough"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-[#F3EDE2] text-[#231F1D] hover:bg-[#E6DDD0] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Why bother — reassurance strip */}
        <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-[#5C5550]">
          <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-2 space-y-1">
            <Smartphone className="w-4 h-4 mx-auto text-[#C2410C]" />
            <span className="block">Full Screen</span>
          </div>
          <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-2 space-y-1">
            <Bell className="w-4 h-4 mx-auto text-[#1E6B52]" />
            <span className="block">Family Alerts</span>
          </div>
          <div className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-2 space-y-1">
            <Lock className="w-4 h-4 mx-auto text-[#B45309]" />
            <span className="block">Stays Signed In</span>
          </div>
        </div>

        {/* Device Switcher */}
        <div className="grid grid-cols-3 gap-1 bg-[#F3EDE2] p-1 rounded-2xl border border-[#E6DDD0]">
          {(
            [
              ["iphone", "iPhone"],
              ["ipad", "iPad"],
              ["android", "Android"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setDevice(id);
                setStep(0);
              }}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold transition ${
                device === id
                  ? "bg-white text-[#231F1D] shadow-sm border border-[#E6DDD0]"
                  : "text-[#5C5550]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Instant 1-tap Android Install if supported */}
        {device === "android" && deferredInstallPrompt && (
          <button
            type="button"
            onClick={triggerNativeInstall}
            className="tap-target w-full rounded-2xl bg-[#1E6B52] hover:bg-[#16523e] text-white font-extrabold py-3 flex items-center justify-center gap-2 shadow-sm"
          >
            <Download className="w-5 h-5" />
            Install Family Quest App Now
          </button>
        )}

        {/* Active Step Card */}
        <div className="rounded-2xl bg-[#FBF9F5] border-2 border-[#E6DDD0] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#C2410C]">
              Step {step + 1} of {currentSteps.length}
            </span>
            <div className="flex gap-1.5">
              {currentSteps.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-2 rounded-full transition-all ${
                    idx === step
                      ? "w-6 bg-[#C2410C]"
                      : idx < step
                      ? "w-2 bg-[#1E6B52]"
                      : "w-2 bg-[#D6CCC0]"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white border border-[#E6DDD0] shadow-sm flex items-center justify-center shrink-0">
              {current.badge}
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-[#231F1D] leading-snug">
                {current.title}
              </h3>
              <p className="text-sm text-[#5C5550] leading-relaxed">{current.body}</p>
            </div>
          </div>
        </div>

        {/* Step Controls */}
        <div className="flex gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="tap-target rounded-2xl bg-[#F3EDE2] border border-[#E6DDD0] text-[#231F1D] font-bold px-4 flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          )}
          {step < currentSteps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(currentSteps.length - 1, s + 1))}
              className="tap-target flex-1 rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-base py-3 flex items-center justify-center gap-2 transition"
            >
              Next Step
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => dismiss(true)}
              className="tap-target flex-1 rounded-2xl bg-[#1E6B52] hover:bg-[#16523e] text-white font-extrabold text-base py-3 flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-5 h-5" />
              Got It — Let&apos;s Go!
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => dismiss(true)}
          className="w-full text-center text-xs font-bold text-[#5C5550] hover:text-[#231F1D] underline py-1"
        >
          Maybe later — don&apos;t show again (always available in Help)
        </button>
      </div>
    </div>
  );
}
