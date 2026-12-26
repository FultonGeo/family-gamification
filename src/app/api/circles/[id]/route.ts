import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const circleRes = await query(
    `SELECT id, name, circle_type, invite_token, streak_weeks, streak_shields,
            last_active_week, created_at
       FROM circles WHERE id = $1`,
    [circleId]
  );
  if (!circleRes.rows[0]) {
    return NextResponse.json({ error: "Circle not found" }, { status: 404 });
  }

  const membersRes = await query(
    `SELECT u.id AS user_id, u.display_name, u.email, u.avatar_url, u.city_label,
            ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng,
            u.xp, u.active_title, u.is_senior_vip, u.last_active_at,
            cm.relationship_label, cm.role
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1
      ORDER BY u.is_senior_vip DESC, u.xp DESC, u.display_name ASC`,
    [circleId]
  );

  const c = circleRes.rows[0];
  return NextResponse.json({
    circle: {
      id: String(c.id),
      name: String(c.name),
      circleType: String(c.circle_type),
      inviteToken: String(c.invite_token),
      streakWeeks: Number(c.streak_weeks || 0),
      streakShields: Number(c.streak_shields || 0),
      lastActiveWeek: c.last_active_week ? String(c.last_active_week) : null,
      createdAt: new Date(String(c.created_at)).toISOString(),
    },
    members: membersRes.rows.map((m) => {
      const lastActive = new Date(String(m.last_active_at));
      return {
        userId: String(m.user_id),
        displayName: String(m.display_name),
        email: String(m.email),
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        cityLabel: m.city_label ? String(m.city_label) : null,
        lat: m.lat !== null && m.lat !== undefined ? Number(m.lat) : null,
        lng: m.lng !== null && m.lng !== undefined ? Number(m.lng) : null,
        xp: Number(m.xp || 0),
        activeTitle: String(m.active_title || "Family Explorer"),
        isSeniorVip: Boolean(m.is_senior_vip),
        relationshipLabel: String(m.relationship_label),
        role: String(m.role),
        lastActiveAt: lastActive.toISOString(),
        isRecentlyActive: Date.now() - lastActive.getTime() < 48 * 3600 * 1000,
      };
    }),
  });
}
