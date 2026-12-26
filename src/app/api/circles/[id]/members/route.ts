import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

const patchSchema = z.object({
  targetUserId: z.string().uuid(),
  relationshipLabel: z.string().min(1).max(80).optional(),
  role: z.enum(["owner", "vip", "member"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid member update." }, { status: 400 });
  }

  // Only owners can change other members' roles
  const canEditRole = membership.role === "owner" || parsed.data.targetUserId === user.id;
  if (parsed.data.role && !canEditRole) {
    return NextResponse.json({ error: "Only Circle hosts can change roles." }, { status: 403 });
  }

  await query(
    `UPDATE circle_memberships
        SET relationship_label = COALESCE($3, relationship_label),
            role = COALESCE($4, role)
      WHERE circle_id = $1 AND user_id = $2`,
    [
      circleId,
      parsed.data.targetUserId,
      parsed.data.relationshipLabel ?? null,
      parsed.data.role ?? null,
    ]
  );

  return NextResponse.json({ ok: true });
}
