import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { query } from "./db";
import type { AccessibilityPrefs, UserProfile } from "./types";

export const SESSION_COOKIE_NAME = "fqh_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days for low-friction senior access

export function hashToken(raw: string): string {
  const secret = process.env.AUTH_SECRET || "dev-local-secret-change-in-prod";
  return crypto.createHmac("sha256", secret).update(raw).digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function isDemoLoginEnabled(): boolean {
  return process.env.ENABLE_DEMO_LOGIN === "true" || process.env.NODE_ENV !== "production";
}

export function mapUserRow(row: Record<string, unknown>): UserProfile {
  const prefs = (row.accessibility_prefs || {}) as Partial<AccessibilityPrefs>;
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    cityLabel: row.city_label ? String(row.city_label) : null,
    lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lng: row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
    xp: Number(row.xp || 0),
    activeTitle: String(row.active_title || "Family Explorer"),
    unlockedTitles: Array.isArray(row.unlocked_titles)
      ? row.unlocked_titles.map(String)
      : ["Family Explorer"],
    isSeniorVip: Boolean(row.is_senior_vip),
    accessibilityPrefs: {
      largeText: Boolean(prefs.largeText),
      audioHints: Boolean(prefs.audioHints),
      highContrast: Boolean(prefs.highContrast),
    },
    lastActiveAt: row.last_active_at
      ? new Date(String(row.last_active_at)).toISOString()
      : new Date().toISOString(),
  };
}

export async function createSession(userId: string): Promise<{
  sessionToken: string;
  refreshToken: string;
  expiresAt: Date;
}> {
  const sessionToken = generateOpaqueToken(32);
  const refreshToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

  await query(
    `INSERT INTO user_sessions (user_id, session_token_hash, refresh_token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, hashToken(sessionToken), hashToken(refreshToken), expiresAt]
  );

  return { sessionToken, refreshToken, expiresAt };
}

export function isSecureRequest(req?: NextRequest): boolean {
  if (!req) return process.env.NODE_ENV === "production";
  const fwdProto = req.headers.get("x-forwarded-proto");
  if (fwdProto) return fwdProto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

export function attachSessionCookie(
  res: NextResponse,
  sessionToken: string,
  expiresAt: Date,
  req?: NextRequest
): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: sessionToken,
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: 0,
  });
}

async function fetchUserBySessionToken(rawToken: string): Promise<UserProfile | null> {
  const tokenHash = hashToken(rawToken);
  const res = await query(
    `SELECT u.id, u.display_name, u.email, u.phone, u.avatar_url, u.city_label,
            ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng,
            u.xp, u.active_title, u.unlocked_titles, u.is_senior_vip,
            u.accessibility_prefs, u.last_active_at, s.id AS session_id
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.session_token_hash = $1
        AND s.expires_at > now()
      LIMIT 1`,
    [tokenHash]
  );
  if (!res.rows[0]) return null;
  // Touch last_seen_at asynchronously without blocking request
  query("UPDATE user_sessions SET last_seen_at = now() WHERE id = $1", [res.rows[0].session_id]).catch(() => {});
  return mapUserRow(res.rows[0]);
}

export async function getCurrentUserFromRequest(req: NextRequest): Promise<UserProfile | null> {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  return fetchUserBySessionToken(rawToken);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  return fetchUserBySessionToken(rawToken);
}

export async function assertCircleMember(
  userId: string,
  circleId: string
): Promise<{ role: string; relationshipLabel: string } | null> {
  const res = await query<{ role: string; relationship_label: string }>(
    `SELECT role, relationship_label
       FROM circle_memberships
      WHERE user_id = $1 AND circle_id = $2
      LIMIT 1`,
    [userId, circleId]
  );
  if (!res.rows[0]) return null;
  return {
    role: res.rows[0].role,
    relationshipLabel: res.rows[0].relationship_label,
  };
}

export function getOriginFromRequest(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
