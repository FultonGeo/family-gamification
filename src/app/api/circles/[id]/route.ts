import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertCircleHost,
  assertCircleMember,
  generateOpaqueToken,
  getCurrentUserFromRequest,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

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

  const isHost = membership.role === "owner" || membership.role === "admin";
  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const circleRes = await query(
    `SELECT id, name, circle_type, invite_token, streak_weeks, streak_shields,
            last_active_week, COALESCE(require_approval, true) AS require_approval,
            security_question, created_at
       FROM circles WHERE id = $1`,
    [circleId]
  );
  if (!circleRes.rows[0]) {
    return NextResponse.json({ error: "Circle not found" }, { status: 404 });
  }

  const membersRes = await query(
    `SELECT u.id AS user_id, u.display_name, u.email, u.avatar_url, u.avatar_config, u.city_label,
            ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng,
            u.xp, u.active_title, u.is_senior_vip, u.last_active_at,
            cm.relationship_label, cm.role
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1 AND COALESCE(cm.status, 'approved') = 'approved'
      ORDER BY u.is_senior_vip DESC, u.xp DESC, u.display_name ASC`,
    [circleId]
  );

  let pendingMembers: Array<{
    userId: string;
    displayName: string;
    email: string;
    relationshipLabel: string;
    joinAnswer: string | null;
    joinedAt: string;
  }> = [];

  if (isHost) {
    const pRes = await query(
      `SELECT u.id AS user_id, u.display_name, u.email, cm.relationship_label, cm.join_answer, cm.joined_at
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1 AND cm.status = 'pending'
        ORDER BY cm.joined_at DESC`,
      [circleId]
    );
    pendingMembers = pRes.rows.map((p) => ({
      userId: String(p.user_id),
      displayName: String(p.display_name),
      email: String(p.email),
      relationshipLabel: String(p.relationship_label || "Family Member"),
      joinAnswer: p.join_answer ? String(p.join_answer) : null,
      joinedAt: new Date(String(p.joined_at)).toISOString(),
    }));
  }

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
      requireApproval: Boolean(c.require_approval),
      securityQuestion: c.security_question ? String(c.security_question) : null,
      createdAt: new Date(String(c.created_at)).toISOString(),
    },
    isHost,
    members: membersRes.rows.map((m) => {
      const lastActive = new Date(String(m.last_active_at));
      const resolved = applyViewerName(
        relMap,
        String(m.user_id),
        String(m.display_name),
        String(m.relationship_label)
      );
      return {
        userId: String(m.user_id),
        displayName: resolved.displayName,
        realDisplayName: resolved.realDisplayName,
        myRelationship: resolved.myRelationship,
        myCustomName: resolved.myCustomName,
        email: String(m.email),
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        avatarConfig: (m.avatar_config as Record<string, string> | null) || null,
        cityLabel: m.city_label ? String(m.city_label) : null,
        lat: m.lat !== null && m.lat !== undefined ? Number(m.lat) : null,
        lng: m.lng !== null && m.lng !== undefined ? Number(m.lng) : null,
        xp: Number(m.xp || 0),
        activeTitle: String(m.active_title || "Family Explorer"),
        isSeniorVip: Boolean(m.is_senior_vip),
        relationshipLabel: resolved.relationshipLabel,
        role: String(m.role),
        lastActiveAt: lastActive.toISOString(),
        isRecentlyActive: Date.now() - lastActive.getTime() < 48 * 3600 * 1000,
      };
    }),
    pendingMembers,
  });
}

const patchSchema = z.object({
  requireApproval: z.boolean().optional(),
  securityQuestion: z.string().max(200).nullable().optional(),
  rotateInviteToken: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  if (!(await assertCircleHost(user.id, circleId))) {
    return NextResponse.json({ error: "Only the Circle host can change security settings." }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid security update." }, { status: 400 });
  }

  const d = parsed.data;
  const newToken = d.rotateInviteToken ? generateOpaqueToken(8) : null;

  const res = await query(
    `UPDATE circles
        SET require_approval = COALESCE($2, require_approval),
            security_question = CASE WHEN $3::boolean THEN $4 ELSE security_question END,
            invite_token = COALESCE($5, invite_token)
      WHERE id = $1
      RETURNING invite_token, require_approval, security_question`,
    [
      circleId,
      d.requireApproval ?? null,
      d.securityQuestion !== undefined,
      d.securityQuestion ? d.securityQuestion.trim() : null,
      newToken,
    ]
  );

  return NextResponse.json({
    ok: true,
    inviteToken: String(res.rows[0].invite_token),
    requireApproval: Boolean(res.rows[0].require_approval),
    securityQuestion: res.rows[0].security_question ? String(res.rows[0].security_question) : null,
  });
}
