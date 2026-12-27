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

  const gRes = await query(
    `SELECT g.id, g.name, g.emoji,
            COALESCE(array_agg(gm.user_id) FILTER (WHERE gm.user_id IS NOT NULL), ARRAY[]::uuid[]) AS member_ids
       FROM circle_groups g
       LEFT JOIN circle_group_members gm ON gm.group_id = g.id
      WHERE g.circle_id = $1
      GROUP BY g.id, g.name, g.emoji, g.created_at
      ORDER BY g.created_at ASC`,
    [circleId]
  );

  return NextResponse.json({
    groups: gRes.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      emoji: String(r.emoji || "👥"),
      memberIds: Array.isArray(r.member_ids) ? r.member_ids.map(String) : [],
    })),
  });
}

const createGroupSchema = z.object({
  name: z.string().min(2).max(60),
  emoji: z.string().max(8).optional(),
  memberIds: z.array(z.string().uuid()).min(1).max(40),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = createGroupSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Name and at least 1 member required." }, { status: 400 });
  }

  const ins = await query<{ id: string }>(
    "INSERT INTO circle_groups (circle_id, name, emoji, created_by) VALUES ($1,$2,$3,$4) RETURNING id",
    [circleId, parsed.data.name.trim(), parsed.data.emoji || "👥", user.id]
  );
  const groupId = ins.rows[0].id;
  const uniqueMembers = Array.from(new Set([user.id, ...parsed.data.memberIds]));
  for (const uid of uniqueMembers) {
    await query(
      "INSERT INTO circle_group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [groupId, uid]
    );
  }

  return NextResponse.json({ ok: true, groupId });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const groupId = req.nextUrl.searchParams.get("groupId");
  if (!groupId) return NextResponse.json({ error: "groupId required" }, { status: 400 });

  await query("DELETE FROM circle_groups WHERE id = $1 AND circle_id = $2", [groupId, circleId]);
  return NextResponse.json({ ok: true });
}
