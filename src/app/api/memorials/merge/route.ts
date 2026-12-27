import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleHost, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

const mergeSchema = z.object({
  circleId: z.string().uuid(),
  sourceId: z.string().uuid(),
  targetId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = mergeSchema.safeParse(await req.json());
  if (!parsed.success || parsed.data.sourceId === parsed.data.targetId) {
    return NextResponse.json({ error: "Select two distinct memorials to merge." }, { status: 400 });
  }
  const { circleId, sourceId, targetId } = parsed.data;
  if (!(await assertCircleHost(user.id, circleId))) {
    return NextResponse.json({ error: "Only the Circle host can merge memorials." }, { status: 403 });
  }

  const srcRes = await query("SELECT * FROM memorials WHERE id = $1 AND circle_id = $2", [
    sourceId,
    circleId,
  ]);
  const src = srcRes.rows[0];
  if (!src) return NextResponse.json({ error: "Source memorial not found." }, { status: 404 });

  // Move all ofrenda offerings from source to target
  await query("UPDATE ofrenda_items SET memorial_id = $1 WHERE memorial_id = $2", [
    targetId,
    sourceId,
  ]);

  // Merge nicknames & co-keepers
  const srcNames = [String(src.full_name), ...(Array.isArray(src.nicknames) ? src.nicknames.map(String) : [])];
  const srcKeepers = Array.isArray(src.co_keeper_ids) ? src.co_keeper_ids.map(String) : [];

  await query(
    `UPDATE memorials
        SET nicknames = (SELECT ARRAY(SELECT DISTINCT unnest(nicknames || $2::text[]))),
            co_keeper_ids = (SELECT ARRAY(SELECT DISTINCT unnest(co_keeper_ids || $3::uuid[])))
      WHERE id = $1 AND circle_id = $4`,
    [targetId, srcNames, srcKeepers, circleId]
  );

  await query("DELETE FROM memorials WHERE id = $1 AND circle_id = $2", [sourceId, circleId]);
  return NextResponse.json({ ok: true });
}
