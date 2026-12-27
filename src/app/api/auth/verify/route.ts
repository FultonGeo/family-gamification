import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { looksLikeEmailName } from "@/lib/relationships";
import {
  attachSessionCookie,
  createSession,
  getOriginFromRequest,
  hashToken,
} from "@/lib/auth";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  const origin = getOriginFromRequest(req);
  if (!token) {
    return NextResponse.redirect(`${origin}/login?error=missing_token`);
  }

  try {
    const tokenHash = hashToken(token);
    const linkRes = await query<{
      id: string;
      email: string;
      display_name: string | null;
      invite_token: string | null;
      used_at: string | null;
      expires_at: string;
    }>(
      `SELECT id, email, display_name, invite_token, used_at, expires_at
         FROM auth_magic_links
        WHERE token_hash = $1
        LIMIT 1`,
      [tokenHash]
    );

    const link = linkRes.rows[0];
    if (!link || link.used_at || new Date(link.expires_at).getTime() < Date.now()) {
      return NextResponse.redirect(`${origin}/login?error=expired_link`);
    }

    await query("UPDATE auth_magic_links SET used_at = now() WHERE id = $1", [link.id]);

    const cleanedInviteName = link.display_name?.trim() || "";

    // Find or create user
    const existing = await query<{ id: string; display_name: string }>(
      "SELECT id, display_name FROM users WHERE email = $1 LIMIT 1",
      [link.email]
    );
    let userId: string;
    if (existing.rows[0]) {
      userId = existing.rows[0].id;
      const curName = String(existing.rows[0].display_name || "");
      if (cleanedInviteName && looksLikeEmailName(curName, link.email)) {
        await query(
          "UPDATE users SET display_name = $2, last_active_at = now() WHERE id = $1",
          [userId, cleanedInviteName]
        );
      } else {
        await query("UPDATE users SET last_active_at = now() WHERE id = $1", [userId]);
      }
    } else {
      const displayName =
        cleanedInviteName ||
        link.email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
      const created = await query<{ id: string }>(
        `INSERT INTO users (display_name, email)
         VALUES ($1, $2)
         RETURNING id`,
        [displayName, link.email]
      );
      userId = created.rows[0].id;
    }

    // Join invited circle if invite token was carried (respect Host approval Waiting Room!)
    let joinedCircleId: string | null = null;
    if (link.invite_token) {
      const circleRes = await query<{ id: string; require_approval: boolean }>(
        "SELECT id, COALESCE(require_approval, true) AS require_approval FROM circles WHERE invite_token = $1 LIMIT 1",
        [link.invite_token]
      );
      if (circleRes.rows[0]) {
        joinedCircleId = circleRes.rows[0].id;
        const initialStatus = circleRes.rows[0].require_approval ? "pending" : "approved";
        await query(
          `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role, status)
           VALUES ($1, $2, 'Family Member', 'member', $3)
           ON CONFLICT (circle_id, user_id) DO NOTHING`,
          [joinedCircleId, userId, initialStatus]
        );
      }
    }

    const { sessionToken, refreshToken, expiresAt } = await createSession(userId);
    const completeUrl = new URL(`${origin}/auth/complete`);
    completeUrl.searchParams.set("rt", refreshToken);
    if (joinedCircleId) {
      completeUrl.searchParams.set("circle", joinedCircleId);
    }

    const res = NextResponse.redirect(completeUrl.toString());
    attachSessionCookie(res, sessionToken, expiresAt, req);
    return res;
  } catch (err) {
    console.error("verify error:", err);
    return NextResponse.redirect(`${origin}/login?error=verify_failed`);
  }
}
