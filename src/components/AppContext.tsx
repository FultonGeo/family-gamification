"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { CircleSummary, UserProfile } from "@/lib/types";
import { clearRefreshToken, loadRefreshToken, saveRefreshToken } from "@/lib/indexeddb-auth";

interface AppContextValue {
  loading: boolean;
  user: UserProfile | null;
  circles: CircleSummary[];
  activeCircle: CircleSummary | null;
  demoEnabled: boolean;
  toast: string | null;
  showIosGuide: boolean;
  setShowIosGuide: (open: boolean) => void;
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
  const [activeCircleId, setActiveCircleIdState] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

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

  // Register Service Worker for Web Push (iOS 16.4+ & Web)
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Detect iOS Safari non-standalone mode for onboarding modal
  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
    const isStandalone =
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches;
    const dismissed = window.localStorage.getItem("fqh_ios_install_dismissed") === "1";

    if (isIos && isSafari && !isStandalone && !dismissed) {
      setShowIosGuide(true);
    }
  }, []);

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

      // If cookie was evicted (e.g., iOS Safari 7-day rule), recover silently via IndexedDB refresh token!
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

      setDemoEnabled(Boolean(data.demoEnabled));
      if (data.authenticated && data.user) {
        setUser(data.user);
        const list: CircleSummary[] = data.circles || [];
        setCircles(list);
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
    setActiveCircleIdState(null);
    router.replace("/login");
  }, [router]);

  const activeCircle =
    circles.find((c) => c.id === activeCircleId) || circles[0] || null;

  return (
    <AppContext.Provider
      value={{
        loading,
        user,
        circles,
        activeCircle,
        demoEnabled,
        toast,
        showIosGuide,
        setShowIosGuide,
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
          className="fixed top-[calc(env(safe-area-inset-top,0px)+68px)] left-1/2 -translate-x-1/2 z-[100] px-5 py-3 rounded-2xl bg-[#0B1221] text-amber-300 border border-amber-400/50 shadow-xl font-semibold text-base max-w-[92vw] text-center"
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
