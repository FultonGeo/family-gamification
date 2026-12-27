"use client";

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushEnvironment {
  supported: boolean;
  isIos: boolean;
  isStandalone: boolean;
  needsIosHomeScreen: boolean;
  permission: NotificationPermission | "unsupported";
}

export function getPushEnvironment(): PushEnvironment {
  if (typeof window === "undefined") {
    return {
      supported: false,
      isIos: false,
      isStandalone: false,
      needsIosHomeScreen: false,
      permission: "unsupported",
    };
  }
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const needsIosHomeScreen = isIos && !isStandalone && !supported;
  const permission: NotificationPermission | "unsupported" =
    "Notification" in window ? Notification.permission : "unsupported";

  return { supported, isIos, isStandalone, needsIosHomeScreen, permission };
}

export interface ServerPushConfig {
  configured: boolean;
  publicKey: string | null;
  subscribedCount: number;
  endpoints: string[];
}

export async function fetchServerPushConfig(): Promise<ServerPushConfig> {
  try {
    const res = await fetch("/api/push/subscribe", { cache: "no-store" });
    if (!res.ok) {
      return { configured: false, publicKey: null, subscribedCount: 0, endpoints: [] };
    }
    const data = await res.json();
    return {
      configured: Boolean(data.configured),
      publicKey: typeof data.publicKey === "string" && data.publicKey ? data.publicKey : null,
      subscribedCount: Number(data.subscribedCount || 0),
      endpoints: Array.isArray(data.endpoints) ? data.endpoints.map(String) : [],
    };
  } catch {
    return { configured: false, publicKey: null, subscribedCount: 0, endpoints: [] };
  }
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/sw.js");
  if (!existing) {
    await navigator.serviceWorker.register("/sw.js");
  }
  return navigator.serviceWorker.ready;
}

export async function syncExistingPushSubscription(): Promise<{
  enabled: boolean;
  configured: boolean;
  permission: NotificationPermission | "unsupported";
}> {
  const env = getPushEnvironment();
  const cfg = await fetchServerPushConfig();
  if (!env.supported || !cfg.configured || !cfg.publicKey) {
    return { enabled: false, configured: cfg.configured, permission: env.permission };
  }

  if (env.permission !== "granted") {
    return { enabled: false, configured: cfg.configured, permission: env.permission };
  }

  try {
    const reg = await getReadyRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) as BufferSource,
      });
    }
    if (sub && !cfg.endpoints.includes(sub.endpoint)) {
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
    }
    return { enabled: Boolean(sub), configured: true, permission: env.permission };
  } catch {
    return { enabled: false, configured: true, permission: env.permission };
  }
}

export type SubscribeResult =
  | { ok: true }
  | {
      ok: false;
      reason: "ios_home_screen" | "unsupported" | "denied" | "not_configured" | "error";
      message: string;
    };

export async function subscribeToPush(): Promise<SubscribeResult> {
  const env = getPushEnvironment();
  if (env.needsIosHomeScreen) {
    return {
      ok: false,
      reason: "ios_home_screen",
      message: "On iPhone/iPad, tap Add to Home Screen first to enable alerts.",
    };
  }
  if (!env.supported) {
    return {
      ok: false,
      reason: "unsupported",
      message: "This browser does not support push alerts — we'll send email digests instead.",
    };
  }
  if (env.permission === "denied") {
    return {
      ok: false,
      reason: "denied",
      message: "Notifications are blocked in your browser settings. Enable them to receive alerts.",
    };
  }

  const cfg = await fetchServerPushConfig();
  const publicKey = cfg.publicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
  if (!cfg.configured || !publicKey) {
    return {
      ok: false,
      reason: "not_configured",
      message: "Push alerts aren't configured on the server yet.",
    };
  }

  try {
    const perm =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (perm !== "granted") {
      return {
        ok: false,
        reason: "denied",
        message: "Notifications were declined — we'll use email digests as a fallback.",
      };
    }

    const reg = await getReadyRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    if (!res.ok) {
      return {
        ok: false,
        reason: "error",
        message: "Could not save your push subscription. Please try again.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: "error",
      message: "Could not enable push alerts here.",
    };
  }
}

export async function unsubscribeFromPush(): Promise<{ ok: boolean }> {
  try {
    let endpoint: string | undefined;
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
      }
    }
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function sendTestPush(): Promise<{
  ok: boolean;
  sent: number;
  failed: number;
  error?: string;
}> {
  try {
    const res = await fetch("/api/push/test", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, sent: 0, failed: 0, error: data.error || "Could not send test alert." };
    }
    return {
      ok: true,
      sent: Number(data.sent || 0),
      failed: Number(data.failed || 0),
    };
  } catch {
    return { ok: false, sent: 0, failed: 0, error: "Network error sending test alert." };
  }
}
