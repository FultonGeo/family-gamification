import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  attachSessionCookie,
  generateOpaqueToken,
  hashToken,
  mapUserRow,
} from "@/lib/auth";

const bodySchema = z.object({
  refreshToken: z.string().min(16).max(256),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid refresh token." }, { status: 400 });
    }

    const refreshHash = hashToken(parsed.data.refreshToken);
    const sessionRes = await query<{ id: string; user_id: string }>(
      `SELECT id, user_id
         FROM user_sessions
        WHERE refresh_token_hash = $1
          AND expires_at > now()
        LIMIT 1`,
      [refreshHash]
    );

    const session = sessionRes.rows[0];
    if (!session) {
      return NextResponse.json({ error: "Session expired." }, { status: 401 });
    }

    const newSessionToken = generateOpaqueToken(32);
    const newExpiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365);
    await query(
      `UPDATE user_sessions
          SET session_token_hash = $2, expires_at = $3, last_seen_at = now()
        WHERE id = $1`,
      [session.id, hashToken(newSessionToken), newExpiresAt]
    );

    const userRes = await query(
      `SELECT id, display_name, email, phone, avatar_url, avatar_config, city_label,
              home_address, use_exact_pin, shared_home_host_id, home_customization,
              ST_Y(home_point) AS lat, ST_X(home_point) AS lng,
              xp, daily_streak, active_title, unlocked_titles, is_senior_vip,
              accessibility_prefs, last_active_at
         FROM users
        WHERE id = $1`,
      [session.user_id]
    );

    const res = NextResponse.json({
      ok: true,
      user: userRes.rows[0] ? mapUserRow(userRes.rows[0]) : null,
    });
    attachSessionCookie(res, newSessionToken, newExpiresAt, req);
    return res;
  } catch (err) {
    console.error("refresh error:", err);
    return NextResponse.json({ error: "Could not restore session." }, { status: 500 });
  }
}
