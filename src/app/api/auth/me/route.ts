import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserFromRequest, isDemoLoginEnabled } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { authenticated: false, user: null, demoEnabled: isDemoLoginEnabled() },
      { status: 200 }
    );
  }

  const circlesRes = await query(
    `SELECT c.id, c.name, c.circle_type, c.invite_token, c.streak_weeks, c.streak_shields,
            c.created_at, cm.role, cm.relationship_label,
            (SELECT count(*)::int FROM circle_memberships cm2 WHERE cm2.circle_id = c.id) AS member_count
       FROM circles c
       JOIN circle_memberships cm ON cm.circle_id = c.id
      WHERE cm.user_id = $1
      ORDER BY c.created_at ASC`,
    [user.id]
  );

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
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));

  return NextResponse.json({
    authenticated: true,
    user,
    circles,
    demoEnabled: isDemoLoginEnabled(),
  });
}
