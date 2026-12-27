import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleHost, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { sendPushToUsers } from "@/lib/push";

const patchMemberSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(["approve", "deny", "remove", "rename"]),
  displayName: z.string().trim().min(1).max(80).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  if (!(await assertCircleHost(user.id, circleId))) {
    return NextResponse.json({ error: "Host permission required." }, { status: 403 });
  }

  const parsed = patchMemberSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid member action." }, { status: 400 });
  }

  const { userId: targetId, action, displayName } = parsed.data;
  if (action === "approve") {
    await query(
      "UPDATE circle_memberships SET status = 'approved' WHERE circle_id = $1 AND user_id = $2",
      [circleId, targetId]
    );
    await sendPushToUsers({
      userIds: [targetId],
      excludeUserId: user.id,
      buildPayload: () => ({
        title: "🎉 You're approved for Family Quest Hub!",
        body: "Welcome to the family Circle! Tap to explore the 3D map.",
        url: "/",
        tag: `fqh-approved-${circleId}`,
      }),
    });
    return NextResponse.json({ ok: true, status: "approved" });
  }

  if (action === "rename") {
    if (!displayName) {
      return NextResponse.json({ error: "Please enter a name." }, { status: 400 });
    }
    const memberCheck = await query(
      "SELECT 1 FROM circle_memberships WHERE circle_id = $1 AND user_id = $2 LIMIT 1",
      [circleId, targetId]
    );
    if (!memberCheck.rows[0]) {
      return NextResponse.json({ error: "Member not found in this Circle." }, { status: 404 });
    }
    await query("UPDATE users SET display_name = $2 WHERE id = $1", [targetId, displayName]);
    return NextResponse.json({ ok: true, displayName });
  }

  if (targetId === user.id) {
    return NextResponse.json({ error: "You cannot remove yourself as host." }, { status: 400 });
  }

  await query("DELETE FROM circle_memberships WHERE circle_id = $1 AND user_id = $2", [
    circleId,
    targetId,
  ]);
  return NextResponse.json({ ok: true, status: "removed" });
}
