import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

const scoreSchema = z.object({
  circleId: z.string().uuid(),
  category: z.string().min(1).max(60),
  score: z.number().int().min(0).max(30),
  total: z.number().int().min(1).max(30),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = scoreSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid trivia score payload." }, { status: 400 });
  }

  const d = parsed.data;
  if (d.score > d.total) {
    return NextResponse.json({ error: "Score cannot exceed total." }, { status: 400 });
  }

  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await query(
    `INSERT INTO trivia_scores (circle_id, user_id, category, score, total)
     VALUES ($1, $2, $3, $4, $5)`,
    [d.circleId, user.id, d.category, d.score, d.total]
  );

  const xpAmount = Math.min(100, Math.max(15, d.score * 15));
  const xp = await awardXp(
    user.id,
    d.circleId,
    xpAmount,
    `Played Family Trivia (${d.score}/${d.total})`
  );
  const streak = await touchCircleStreak(d.circleId);

  return NextResponse.json({ ok: true, xp, streak });
}
