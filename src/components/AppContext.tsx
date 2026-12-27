"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { CircleSummary, PendingCircleSummary, UserProfile } from "@/lib/types";
import { clearRefreshToken, loadRefreshToken, saveRefreshToken } from "@/lib/indexeddb-auth";
import { installGlobalModalScrollLock } from "@/lib/scroll-lock";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AppContextValue {
  loading: boolean;
  user: UserProfile | null;
  circles: CircleSummary[];
  pendingCircles: PendingCircleSummary[];
  activeCircle: CircleSummary | null;
  toast: string | null;
  showIosGuide: boolean;
  setShowIosGuide: (open: boolean) => void;
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  clearInstallPrompt: () => void;
  gamesTurnCount: number;
  refreshGamesBadge: () => Promise<void>;
  setActiveCircleId: (id: string) => void;
  showToast: (msg: string) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const PUBLIC_PATHS = ["/login", "/auth/complete"];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [pendingCircles, setPendingCircles] = useState<PendingCircleSummary[]>([]);
  const [activeCircleId, setActiveCircleIdState] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [gamesTurnCount, setGamesTurnCount] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const setActiveCircleId = useCallback((id: string) => {
    setActiveCircleIdState(id);
    try {
      window.localStorage.setItem("fqh_active_circle", id);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const clearInstallPrompt = useCallback(() => {
    setDeferredInstallPrompt(null);
  }, []);

  // Register Service Worker for Web Push (iOS 16.4+ & Web)
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Lock main page scrolling whenever any popup/modal (.fixed.inset-0) is open
  useEffect(() => {
    return installGlobalModalScrollLock();
  }, []);

  // Capture Android / Chrome native PWA install prompt
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // Walk users through adding Family Quest Hub like a real app on FIRST authenticated sign-in on any phone/tablet!
  useEffect(() => {
    if (typeof window === "undefined" || !user) return;
    const isPublic =
      PUBLIC_PATHS.some((p) => pathname.startsWith(p)) || pathname.startsWith("/join/");
    if (isPublic) return;

    const ua = window.navigator.userAgent || "";
    const isMobileOrTablet =
      /iPad|iPhone|iPod|Android|Mobile|Tablet/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone =
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches;
    const dismissed =
      window.localStorage.getItem(`fqh_app_install_dismissed_${user.id}`) === "1" ||
      window.localStorage.getItem("fqh_ios_install_dismissed") === "1";

    if (isMobileOrTablet && !isStandalone && !dismissed) {
      setShowIosGuide(true);
    }
  }, [user, pathname]);

  // Apply senior accessibility preferences globally on <html>
  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = document.documentElement;
    el.dataset.largeText = user?.accessibilityPrefs?.largeText ? "true" : "false";
    el.dataset.highContrast = user?.accessibilityPrefs?.highContrast ? "true" : "false";
  }, [user]);

  const refreshSession = useCallback(async () => {
    try {
      let res = await fetch("/api/auth/me", { cache: "no-store" });
      let data = await res.json();

      if (!data.authenticated) {
        const storedRt = await loadRefreshToken();
        if (storedRt) {
          const refRes = await fetch("/api/auth/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: storedRt }),
          });
          if (refRes.ok) {
            res = await fetch("/api/auth/me", { cache: "no-store" });
            data = await res.json();
          } else {
            await clearRefreshToken();
          }
        }
      }

      if (data.authenticated && data.user) {
        setUser(data.user);
        const list: CircleSummary[] = data.circles || [];
        setCircles(list);
        setPendingCircles(data.pendingCircles || []);
        const saved =
          typeof window !== "undefined" ? window.localStorage.getItem("fqh_active_circle") : null;
        if (saved && list.some((c) => c.id === saved)) {
          setActiveCircleIdState(saved);
        } else if (list.length > 0) {
          setActiveCircleIdState(list[0].id);
        } else {
          setActiveCircleIdState(null);
        }
      } else {
        setUser(null);
        setCircles([]);
        setPendingCircles([]);
        setActiveCircleIdState(null);
      }
    } catch {
      // Network hiccup — keep current state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const activeCircle =
    circles.find((c) => c.id === activeCircleId) || circles[0] || null;

  const refreshGamesBadge = useCallback(async () => {
    if (!user || !activeCircle) {
      setGamesTurnCount(0);
      return;
    }
    try {
      const res = await fetch(`/api/games?circleId=${encodeURIComponent(activeCircle.id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const count = (data.games || []).filter((g: {
        status: string;
        gameType: string;
        createdBy: string;
        opponentId: string | null;
        currentTurnUserId: string | null;
        state?: Record<string, unknown>;
      }) => {
        if (g.status === "finished") return false;
        if (g.gameType === "trivia_duel") {
          const isC = g.createdBy === user.id;
          const isO = g.opponentId === user.id;
          if (isC && !g.state?.challengerSubmitted) return true;
          if (isO && !g.state?.opponentSubmitted) return true;
          return false;
        }
        return g.currentTurnUserId === user.id;
      }).length;
      setGamesTurnCount(count);
    } catch {
      // Ignore badge hiccup
    }
  }, [user, activeCircle]);

  useEffect(() => {
    refreshGamesBadge();
  }, [refreshGamesBadge]);

  // Redirect unauthenticated users to /login on protected app tabs
  useEffect(() => {
    if (loading) return;
    const isPublic =
      PUBLIC_PATHS.some((p) => pathname.startsWith(p)) || pathname.startsWith("/join/");
    if (!user && !isPublic) {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await clearRefreshToken();
    setUser(null);
    setCircles([]);
    setPendingCircles([]);
    setActiveCircleIdState(null);
    setGamesTurnCount(0);
    router.replace("/login");
  }, [router]);

  return (
    <AppContext.Provider
      value={{
        loading,
        user,
        circles,
        pendingCircles,
        activeCircle,
        toast,
        showIosGuide,
        setShowIosGuide,
        deferredInstallPrompt,
        clearInstallPrompt,
        gamesTurnCount,
        refreshGamesBadge,
        setActiveCircleId,
        showToast,
        refreshSession,
        logout,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(env(safe-area-inset-top,0px)+68px)] left-1/2 -translate-x-1/2 z-[150] px-5 py-3 rounded-2xl bg-[#231F1D] text-white border border-[#C2410C]/60 shadow-xl font-bold text-sm max-w-[92vw] text-center"
        >
          {toast}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export { saveRefreshToken };
