"use client";

// Persistent IndexedDB + localStorage token storage to prevent iOS Safari 7-day script storage eviction
const DB_NAME = "fqh_auth_db";
const STORE_NAME = "tokens";
const KEY_NAME = "refresh_token";
const LS_KEY = "fqh_refresh_token";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB unavailable"));
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRefreshToken(token: string): Promise<void> {
  try {
    window.localStorage.setItem(LS_KEY, token);
  } catch {
    // Best-effort mirror
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(token, KEY_NAME);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort persistence
  }
}

export async function loadRefreshToken(): Promise<string | null> {
  try {
    const db = await openDb();
    const idbVal = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(KEY_NAME);
      req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    if (idbVal) return idbVal;
  } catch {
    // Fall back to localStorage
  }
  try {
    const lsVal = window.localStorage.getItem(LS_KEY);
    return lsVal && lsVal.length >= 16 ? lsVal : null;
  } catch {
    return null;
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    window.localStorage.removeItem(LS_KEY);
  } catch {
    // Ignore
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(KEY_NAME);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
