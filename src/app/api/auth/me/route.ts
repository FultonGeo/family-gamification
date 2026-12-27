import { NextRequest, NextResponse } from "next/server";
import { isAiOwnerEmail } from "@/lib/ai-guard";
import { getCurrentUserFromRequest, renewSessionIfNeeded } from "@/lib/auth";
import { getUserBadgeIds } from "@/lib/badges";
import { normalizeCircleSettings } from "@/lib/circle-settings";
import { ensureCircleSettingsSchema } from "@/lib/circle-settings-server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200 }
    );
  }

  await ensureCircleSettingsSchema();

  const [circlesRes, pendingRes, unlockedBadges] = await Promise.all([
    query(
      `SELECT c.id, c.name, c.circle_type, c.invite_token, c.streak_weeks, c.streak_shields,
              c.settings, c.created_at, cm.role, cm.relationship_label,
              (SELECT count(*)::int FROM circle_memberships cm2 WHERE cm2.circle_id = c.id AND COALESCE(cm2.status, 'approved') = 'approved') AS member_count
         FROM circles c
         JOIN circle_memberships cm ON cm.circle_id = c.id
        WHERE cm.user_id = $1 AND COALESCE(cm.status, 'approved') = 'approved'
        ORDER BY c.created_at ASC`,
      [user.id]
    ),
    query(
      `SELECT c.id, c.name, cm.relationship_label, cm.joined_at
         FROM circles c
         JOIN circle_memberships cm ON cm.circle_id = c.id
        WHERE cm.user_id = $1 AND cm.status = 'pending'
        ORDER BY cm.joined_at DESC`,
      [user.id]
    ),
    getUserBadgeIds(user.id),
  ]);

  const circles = circlesRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    circleType: String(r.circle_type),
    inviteToken: String(r.invite_token),
    streakWeeks: Number(r.streak_weeks || 0),
    streakShields: Number(r.streak_shields || 0),
    role: String(r.role),
    relationshipLabel: String(r.relationship_label),
    memberCount: Number(r.member_count || 1),
    settings: normalizeCircleSettings(r.settings),
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));

  const pendingCircles = pendingRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    relationshipLabel: String(r.relationship_label || "Family Member"),
    joinedAt: new Date(String(r.joined_at)).toISOString(),
  }));

  const res = NextResponse.json({
    authenticated: true,
    user: { ...user, unlockedBadges, isAiOwner: isAiOwnerEmail(user.email) },
    circles,
    pendingCircles,
  });
  await renewSessionIfNeeded(req, res);
  return res;
}
