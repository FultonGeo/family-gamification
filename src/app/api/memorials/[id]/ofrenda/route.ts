import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

const itemSchema = z.object({
  objectType: z.string().min(1).max(30),
  tier: z.number().int().min(1).max(3).default(2),
  label: z.string().max(60).optional(),
  note: z.string().max(400).optional(),
  audioUrl: z.string().max(400).optional().nullable(),
});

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

  const parsed = itemSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid offering." }, { status: 400 });

  const countRes = await query<{ cnt: number }>(
    "SELECT count(*)::int AS cnt FROM ofrenda_items WHERE memorial_id = $1 AND tier = $2",
    [memorialId, parsed.data.tier]
  );
  const slotIndex = Number(countRes.rows[0]?.cnt || 0);

  const ins = await query<{ id: string }>(
    `INSERT INTO ofrenda_items (memorial_id, placed_by, tier, slot_index, object_type, label, note, audio_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id`,
    [
      memorialId,
      user.id,
      parsed.data.tier,
      slotIndex,
      parsed.data.objectType,
      parsed.data.label?.trim() || null,
      parsed.data.note?.trim() || null,
      parsed.data.audioUrl || null,
    ]
  );

  const xp = await awardXp(user.id, mem.circle_id, 30, "Placed an offering on a family Ofrenda");
  await touchCircleStreak(mem.circle_id);

  return NextResponse.json({ ok: true, id: ins.rows[0].id, xp });
}
