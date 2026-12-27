import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: memorialId } = await context.params;
  const mRes = await query<{ circle_id: string }>(
    "SELECT circle_id FROM memorials WHERE id = $1 LIMIT 1",
    [memorialId]
  );
  const mem = mRes.rows[0];
  if (!mem) return NextResponse.json({ error: "Memorial not found." }, { status: 404 });

  const membership = await assertCircleMember(user.id, mem.circle_id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await query(
    `UPDATE memorials
        SET co_keeper_ids = (
          SELECT ARRAY(SELECT DISTINCT unnest(co_keeper_ids || ARRAY[$2]::uuid[]))
        )
      WHERE id = $1`,
    [memorialId, user.id]
  );

  return NextResponse.json({ ok: true });
}
