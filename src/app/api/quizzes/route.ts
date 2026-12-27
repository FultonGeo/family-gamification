import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const res = await query(
    `SELECT fq.*, u.display_name AS creator_name, u.avatar_url AS creator_avatar_url, u.avatar_config AS creator_avatar_config,
            (SELECT count(*)::int FROM family_quiz_attempts a WHERE a.quiz_id = fq.id) AS attempt_count,
            ma.score AS my_score, ma.total AS my_total
       FROM family_quizzes fq
       JOIN users u ON u.id = fq.creator_id
       LEFT JOIN family_quiz_attempts ma ON ma.quiz_id = fq.id AND ma.user_id = $2
      WHERE fq.circle_id = $1
      ORDER BY fq.created_at DESC
      LIMIT 40`,
    [circleId, user.id]
  );

  const quizzes = res.rows.map((r) => {
    const isCreator = String(r.creator_id) === user.id;
    const hasAttempted = r.my_score !== null && r.my_score !== undefined;
    const rawQs = Array.isArray(r.questions)
      ? (r.questions as Array<{ id: string; prompt: string; options: string[]; correctIndex: number }>)
      : [];

    return {
      id: String(r.id),
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      creatorId: String(r.creator_id),
      creatorName: String(r.creator_name),
      creatorAvatarUrl: r.creator_avatar_url ? String(r.creator_avatar_url) : null,
      creatorAvatarConfig: (r.creator_avatar_config as Record<string, string> | null) || null,
      questionCount: rawQs.length,
      attemptCount: Number(r.attempt_count || 0),
      myScore: hasAttempted ? Number(r.my_score) : null,
      myTotal: hasAttempted ? Number(r.my_total) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
      questions: rawQs.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        ...(isCreator || hasAttempted ? { correctIndex: q.correctIndex } : {}),
      })),
    };
  });

  return NextResponse.json({ quizzes });
}

const createQuizSchema = z.object({
  circleId: z.string().uuid(),
  title: z.string().min(2).max(100),
  description: z.string().max(240).optional(),
  questions: z
    .array(
      z.object({
        prompt: z.string().min(3).max(200),
        options: z.array(z.string().min(1).max(80)).min(2).max(4),
        correctIndex: z.number().int().min(0).max(3),
      })
    )
    .min(2)
    .max(10),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createQuizSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Please complete all quiz questions and options." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const normalizedQs = d.questions.map((q, idx) => ({
    id: `q-${idx + 1}`,
    prompt: q.prompt.trim(),
    options: q.options.map((o) => o.trim()),
    correctIndex: Math.min(q.correctIndex, q.options.length - 1),
  }));

  const ins = await query<{ id: string }>(
    `INSERT INTO family_quizzes (circle_id, creator_id, title, description, questions)
     VALUES ($1,$2,$3,$4,$5::jsonb)
     RETURNING id`,
    [d.circleId, user.id, d.title.trim(), d.description?.trim() || null, JSON.stringify(normalizedQs)]
  );

  const xp = await awardXp(user.id, d.circleId, 40, `Created family quiz "${d.title.trim()}"`);
  await touchCircleStreak(d.circleId);

  return NextResponse.json({ ok: true, quizId: ins.rows[0].id, xp });
}
