import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

const attemptSchema = z.object({
  answers: z.record(z.string(), z.number().int().min(0).max(3)),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: quizId } = await context.params;
  const parsed = attemptSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid answers." }, { status: 400 });
  }

  const qRes = await query("SELECT * FROM family_quizzes WHERE id = $1 LIMIT 1", [quizId]);
  const quiz = qRes.rows[0];
  if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

  const circleId = String(quiz.circle_id);
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const existing = await query(
    "SELECT id FROM family_quiz_attempts WHERE quiz_id = $1 AND user_id = $2",
    [quizId, user.id]
  );
  if (existing.rows[0]) {
    return NextResponse.json({ error: "You already took this quiz!" }, { status: 409 });
  }

  const questions = (quiz.questions as Array<{ id: string; correctIndex: number }>) || [];
  let score = 0;
  for (const q of questions) {
    if (parsed.data.answers[q.id] === q.correctIndex) score += 1;
  }

  await query(
    `INSERT INTO family_quiz_attempts (quiz_id, user_id, score, total, answers)
     VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [quizId, user.id, score, questions.length, JSON.stringify(parsed.data.answers)]
  );

  const xpAmount = 30 + score * 5;
  const xp = await awardXp(user.id, circleId, xpAmount, `Completed "${String(quiz.title)}" quiz`);
  await touchCircleStreak(circleId);

  return NextResponse.json({
    ok: true,
    score,
    total: questions.length,
    correctMap: Object.fromEntries(questions.map((q) => [q.id, q.correctIndex])),
    xp,
  });
}
