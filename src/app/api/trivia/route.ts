import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Family Trivia Edition — compiles up to 3 multiple-choice questions dynamically
 * from recent Circle Vault memories & revealed quest submissions.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const membersRes = await query<{ id: string; display_name: string }>(
    `SELECT u.id, u.display_name
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1`,
    [circleId]
  );
  const memberNames = membersRes.rows.map((m) => m.display_name);

  const postsRes = await query(
    `SELECT p.id, p.title, p.content_text, p.landmark_year, p.location_label, u.display_name AS author_name
       FROM posts_and_stories p
       JOIN users u ON u.id = p.author_id
      WHERE p.circle_id = $1
        AND p.content_text IS NOT NULL
      ORDER BY p.created_at DESC
      LIMIT 10`,
    [circleId]
  );

  const questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
  }> = [];

  for (const row of postsRes.rows) {
    if (questions.length >= 3) break;
    const text = String(row.content_text || "").slice(0, 120);
    const author = String(row.author_name);
    const title = row.title ? String(row.title) : null;
    const year = row.landmark_year ? String(row.landmark_year) : null;

    if (year && questions.length === 1) {
      const yNum = Number(year);
      if (Number.isFinite(yNum) && yNum > 1920) {
        const opts = [String(yNum), String(yNum - 4), String(yNum + 5), String(yNum - 9)].sort();
        questions.push({
          id: `trivia-yr-${row.id}`,
          prompt: `What year does "${title || "this family memory"}" take place?`,
          options: opts,
          correctAnswer: String(yNum),
          explanation: `${author} pinned this memory from ${yNum}${row.location_label ? ` in ${row.location_label}` : ""}.`,
        });
        continue;
      }
    }

    const distractors = memberNames.filter((n) => n !== author).slice(0, 3);
    while (distractors.length < 3) {
      distractors.push(["Cousin Alex", "Aunt Linda", "Grandpa Joe"][distractors.length]);
    }
    const opts = [author, ...distractors].sort();
    questions.push({
      id: `trivia-auth-${row.id}`,
      prompt: `Who shared this in The Vault: "${text}${String(row.content_text).length > 120 ? "..." : ""}"`,
      options: opts,
      correctAnswer: author,
      explanation: `${author} shared "${title || "this Vault story"}".`,
    });
  }

  return NextResponse.json({
    circleId,
    title: "Family Trivia Edition",
    questions,
  });
}
