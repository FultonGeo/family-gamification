import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { sendPushToCircle, sendPushToCircleHosts } from "@/lib/push";

const joinSchema = z.object({
  inviteToken: z.string().min(3).max(120),
  displayName: z.string().trim().min(1).max(80).optional(),
  relationshipLabel: z.string().min(1).max(80).default("Family Member"),
  invitedByUserId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = joinSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite code." }, { status: 400 });
  }

  if (parsed.data.displayName) {
    await query("UPDATE users SET display_name = $2 WHERE id = $1", [
      user.id,
      parsed.data.displayName.trim(),
    ]);
  }

  const circleRes = await query<{
    id: string;
    name: string;
    require_approval: boolean;
  }>(
    "SELECT id, name, COALESCE(require_approval, true) AS require_approval FROM circles WHERE invite_token = $1 LIMIT 1",
    [parsed.data.inviteToken.trim()]
  );
  if (!circleRes.rows[0]) {
    return NextResponse.json({ error: "Invite link not found or expired." }, { status: 404 });
  }

  const circle = circleRes.rows[0];

  // If already approved, just update relationship label and let them right in!
  const existingRes = await query<{ status: string }>(
    "SELECT COALESCE(status, 'approved') AS status FROM circle_memberships WHERE circle_id = $1 AND user_id = $2",
    [circle.id, user.id]
  );

  if (existingRes.rows[0]?.status === "approved") {
    await query(
      "UPDATE circle_memberships SET relationship_label = $3 WHERE circle_id = $1 AND user_id = $2",
      [circle.id, user.id, parsed.data.relationshipLabel.trim()]
    );
    return NextResponse.json({
      ok: true,
      pending: false,
      circleId: circle.id,
      circleName: circle.name,
    });
  }

  const targetStatus = circle.require_approval ? "pending" : "approved";
  await query(
    `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role, status)
     VALUES ($1, $2, $3, 'member', $4)
     ON CONFLICT (circle_id, user_id) DO UPDATE SET
       relationship_label = EXCLUDED.relationship_label,
       status = CASE
         WHEN circle_memberships.status = 'approved' THEN 'approved'
         ELSE EXCLUDED.status
       END`,
    [
      circle.id,
      user.id,
      parsed.data.relationshipLabel.trim(),
      targetStatus,
    ]
  );

  // Auto-populate the inviter's personal relationship label for the newcomer
  const inviterId = parsed.data.invitedByUserId;
  const relLabel = parsed.data.relationshipLabel.trim();
  if (inviterId && inviterId !== user.id && relLabel && relLabel !== "Family Member") {
    try {
      const inviterCheck = await query<{ id: string }>(
        `SELECT user_id AS id
           FROM circle_memberships
          WHERE circle_id = $1 AND user_id = $2 AND COALESCE(status, 'approved') = 'approved'
          LIMIT 1`,
        [circle.id, inviterId]
      );
      if (inviterCheck.rows[0]) {
        await query(
          `INSERT INTO user_relationships (circle_id, viewer_user_id, target_user_id, relationship_type)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (circle_id, viewer_user_id, target_user_id) DO NOTHING`,
          [circle.id, inviterId, user.id, relLabel]
        );
      }
    } catch {
      // Optional enhancement — ignore if table unavailable
    }
  }

  const joinerName = parsed.data.displayName?.trim() || user.displayName;
  if (targetStatus === "pending") {
    await sendPushToCircleHosts({
      circleId: circle.id,
      excludeUserId: user.id,
      actorUserId: user.id,
      actorBaseName: joinerName,
      buildPayload: (name) => ({
        title: `🛡️ ${name} asked to join ${circle.name}`,
        body: "Tap Circles to approve their request.",
        url: "/circles",
        tag: `fqh-join-${circle.id}`,
      }),
    });
  } else {
    await sendPushToCircle({
      circleId: circle.id,
      excludeUserId: user.id,
      actorUserId: user.id,
      actorBaseName: joinerName,
      buildPayload: (name) => ({
        title: `🎉 ${name} joined ${circle.name}!`,
        body: "Tap to welcome them and pick who they are to you.",
        url: "/circles",
        tag: `fqh-join-${circle.id}`,
      }),
    });
  }

  return NextResponse.json({
    ok: true,
    pending: targetStatus === "pending",
    circleId: circle.id,
    circleName: circle.name,
  });
}
