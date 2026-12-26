import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp } from "@/lib/gamification";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: questId } = await context.params;
  const qRes = await query("SELECT * FROM quests WHERE id = $1 LIMIT 1", [questId]);
  const q = qRes.rows[0];
  if (!q) return NextResponse.json({ error: "Quest not found" }, { status: 404 });

  const circleId = String(q.circle_id);
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const subsRes = await query(
    `SELECT u.display_name, s.payload
       FROM quest_submissions s
       JOIN users u ON u.id = s.user_id
      WHERE s.quest_id = $1 AND s.submission_kind = 'entry'
      ORDER BY s.created_at ASC`,
    [questId]
  );

  const lines = subsRes.rows.map((s) => {
    const p = (s.payload || {}) as Record<string, unknown>;
    const body = String(p.text || p.answer || "Shared a memory");
    return `• ${String(s.display_name)}: ${body}`;
  });

  const compiledText =
    lines.length > 0
      ? `Memory Book Edition\n\n${lines.join("\n\n")}`
      : `Memory Book Edition for "${String(q.title)}".`;

  const postRes = await query<{ id: string }>(
    `INSERT INTO posts_and_stories (circle_id, author_id, quest_id, title, content_text)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [circleId, user.id, questId, `Memory Book: ${String(q.title)}`, compiledText]
  );

  await query("UPDATE quests SET status = 'completed' WHERE id = $1", [questId]);
  const xp = await awardXp(user.id, circleId, 60, "Published a Family Memory Book Card");

  return NextResponse.json({ ok: true, postId: postRes.rows[0].id, xp });
}
