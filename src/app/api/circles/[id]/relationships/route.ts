import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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

  const res = await query<{
    target_user_id: string;
    relationship_type: string;
    custom_name: string | null;
  }>(
    `SELECT target_user_id, relationship_type, custom_name
       FROM user_relationships
      WHERE circle_id = $1 AND viewer_user_id = $2`,
    [circleId, user.id]
  );

  const relationships: Record<string, { relationshipType: string; customName: string | null }> = {};
  for (const row of res.rows) {
    relationships[String(row.target_user_id)] = {
      relationshipType: String(row.relationship_type || ""),
      customName: row.custom_name ? String(row.custom_name) : null,
    };
  }

  return NextResponse.json({ relationships });
}

const putSchema = z.object({
  targetUserId: z.string().uuid(),
  relationshipType: z.string().max(60).default(""),
  customName: z.string().max(60).nullable().optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = putSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid relationship update." }, { status: 400 });
  }

  const { targetUserId } = parsed.data;
  if (targetUserId === user.id) {
    return NextResponse.json(
      { error: "You can edit your own name in Profile Settings." },
      { status: 400 }
    );
  }

  const targetMember = await assertCircleMember(targetUserId, circleId);
  if (!targetMember) {
    return NextResponse.json({ error: "That person is not in this Circle." }, { status: 404 });
  }

  const relType = parsed.data.relationshipType.trim();
  const customName = parsed.data.customName?.trim() || null;

  if (!relType && !customName) {
    await query(
      `DELETE FROM user_relationships
        WHERE circle_id = $1 AND viewer_user_id = $2 AND target_user_id = $3`,
      [circleId, user.id, targetUserId]
    );
    return NextResponse.json({ ok: true, relationshipType: "", customName: null });
  }

  await query(
    `INSERT INTO user_relationships (circle_id, viewer_user_id, target_user_id, relationship_type, custom_name, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (circle_id, viewer_user_id, target_user_id) DO UPDATE SET
       relationship_type = EXCLUDED.relationship_type,
       custom_name = EXCLUDED.custom_name,
       updated_at = now()`,
    [circleId, user.id, targetUserId, relType || "Family Member", customName]
  );

  return NextResponse.json({
    ok: true,
    relationshipType: relType || "Family Member",
    customName,
  });
}
