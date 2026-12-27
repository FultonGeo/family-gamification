import { NextRequest, NextResponse } from "next/server";
import { ensureCircleSettingsSchema } from "@/lib/circle-settings-server";
import { query } from "@/lib/db";
import { sendPushToCircle, sendPushToCircleHosts } from "@/lib/push";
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
    await ensureCircleSettingsSchema();

    const tokenHash = hashToken(token);
    const linkRes = await query<{
      id: string;
      email: string;
      display_name: string | null;
      invite_token: string | null;
      relationship_label: string | null;
      invited_by_user_id: string | null;
      used_at: string | null;
      expires_at: string;
    }>(
      `SELECT id, email, display_name, invite_token, relationship_label, invited_by_user_id, used_at, expires_at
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
      const circleRes = await query<{ id: string; name: string; require_approval: boolean }>(
        "SELECT id, name, COALESCE(require_approval, true) AS require_approval FROM circles WHERE invite_token = $1 LIMIT 1",
        [link.invite_token]
      );
      if (circleRes.rows[0]) {
        joinedCircleId = circleRes.rows[0].id;
        const circleName = String(circleRes.rows[0].name);
        const initialStatus = circleRes.rows[0].require_approval ? "pending" : "approved";
        const relLabel = link.relationship_label?.trim() || "Family Member";

        const existingMem = await query<{ status: string }>(
          "SELECT COALESCE(status, 'approved') AS status FROM circle_memberships WHERE circle_id = $1 AND user_id = $2 LIMIT 1",
          [joinedCircleId, userId]
        );
        const wasAlreadyMember = Boolean(existingMem.rows[0]);

        await query(
          `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role, status)
           VALUES ($1, $2, $3, 'member', $4)
           ON CONFLICT (circle_id, user_id) DO UPDATE SET
             relationship_label = CASE
               WHEN circle_memberships.status = 'pending' AND $3 <> 'Family Member' THEN $3
               ELSE circle_memberships.relationship_label
             END`,
          [joinedCircleId, userId, relLabel, initialStatus]
        );

        // Auto-populate the inviter's personal relationship label for this newcomer
        if (link.invited_by_user_id && link.invited_by_user_id !== userId && relLabel !== "Family Member") {
          try {
            const inviterCheck = await query<{ id: string }>(
              `SELECT user_id AS id
                 FROM circle_memberships
                WHERE circle_id = $1 AND user_id = $2 AND COALESCE(status, 'approved') = 'approved'
                LIMIT 1`,
              [joinedCircleId, link.invited_by_user_id]
            );
            if (inviterCheck.rows[0]) {
              await query(
                `INSERT INTO user_relationships (circle_id, viewer_user_id, target_user_id, relationship_type)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (circle_id, viewer_user_id, target_user_id) DO NOTHING`,
                [joinedCircleId, link.invited_by_user_id, userId, relLabel]
              );
            }
          } catch {
            // Optional enhancement — ignore if table unavailable
          }
        }

        if (!wasAlreadyMember) {
          const joinerName =
            cleanedInviteName ||
            link.email
              .split("@")[0]
              .replace(/[._-]+/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase());
          if (initialStatus === "pending") {
            await sendPushToCircleHosts({
              circleId: joinedCircleId,
              excludeUserId: userId,
              actorUserId: userId,
              actorBaseName: joinerName,
              buildPayload: (name) => ({
                title: `🛡️ ${name} asked to join ${circleName}`,
                body: "Tap Circles to approve their request.",
                url: "/circles",
                tag: `fqh-join-${joinedCircleId}`,
              }),
            }).catch(() => {});
          } else {
            await sendPushToCircle({
              circleId: joinedCircleId,
              excludeUserId: userId,
              actorUserId: userId,
              actorBaseName: joinerName,
              buildPayload: (name) => ({
                title: `🎉 ${name} joined ${circleName}!`,
                body: "Tap to welcome them and pick who they are to you.",
                url: "/circles",
                tag: `fqh-join-${joinedCircleId}`,
              }),
            }).catch(() => {});
          }
        }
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
