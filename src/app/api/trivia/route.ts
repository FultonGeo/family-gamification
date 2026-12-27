import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { pickTriviaQuestions, TRIVIA_CATEGORIES } from "@/lib/trivia-bank";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Trivia API:
 * - Zero fake member names ever!
 * - `family_vault`: builds year/location questions from Vault posts, and "Who shared this?"
 *   ONLY when there are >= 2 real members in the Circle. Seamlessly pads any shortfall
 *   with curated questions from trivia-bank.ts.
 * - Any themed category (`throwbacks`, `geography`, `movies_music`, `food_kitchen`,
 *   `history_inventions`, `nature_science`, `mixed`) serves from the 96-question bank.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const category = req.nextUrl.searchParams.get("category") || "family_vault";
  const countParam = Number(req.nextUrl.searchParams.get("count") || (category === "family_vault" ? 5 : 5));
  const count = Number.isFinite(countParam) ? Math.min(15, Math.max(3, Math.round(countParam))) : 5;

  const questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    categoryLabel: string;
  }> = [];

  let vaultNote: string | null = null;

  if (category === "family_vault") {
    const membersRes = await query<{ id: string; display_name: string }>(
      `SELECT u.id, u.display_name
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1`,
      [circleId]
    );
    const memberNames = Array.from(new Set(membersRes.rows.map((m) => String(m.display_name))));

    const postsRes = await query(
      `SELECT p.id, p.title, p.content_text, p.landmark_year, p.location_label, u.display_name AS author_name
         FROM posts_and_stories p
         JOIN users u ON u.id = p.author_id
        WHERE p.circle_id = $1
          AND p.content_text IS NOT NULL
        ORDER BY p.created_at DESC
        LIMIT 12`,
      [circleId]
    );

    if (memberNames.length < 2) {
      vaultNote =
        'Invite at least 1 more family member to unlock "Who shared this?" questions! Filling in with bonus family trivia below.';
    }

    for (const row of postsRes.rows) {
      if (questions.length >= count) break;
      const text = String(row.content_text || "").slice(0, 120);
      const author = String(row.author_name);
      const title = row.title ? String(row.title) : null;
      const year = row.landmark_year ? String(row.landmark_year) : null;

      if (year) {
        const yNum = Number(year);
        if (Number.isFinite(yNum) && yNum > 1920) {
          const opts = shuffle([
            String(yNum),
            String(yNum - 4),
            String(yNum + 5),
            String(yNum - 9),
          ]);
          questions.push({
            id: `trivia-yr-${row.id}`,
            prompt: `What year does "${title || "this family memory"}" take place?`,
            options: opts,
            correctAnswer: String(yNum),
            explanation: `${author} pinned this memory from ${yNum}${row.location_label ? ` in ${row.location_label}` : ""}.`,
            categoryLabel: "Family Vault",
          });
          continue;
        }
      }

      // Only ask "Who shared this?" when there are real fellow family members — zero fake names!
      if (memberNames.length >= 2) {
        const distractors = shuffle(memberNames.filter((n) => n !== author)).slice(0, 3);
        const opts = shuffle([author, ...distractors]);
        questions.push({
          id: `trivia-auth-${row.id}`,
          prompt: `Who shared this in The Vault: "${text}${String(row.content_text).length > 120 ? "..." : ""}"`,
          options: opts,
          correctAnswer: author,
          explanation: `${author} shared "${title || "this Vault story"}".`,
          categoryLabel: "Family Vault",
        });
      }
    }

    // Pad gracefully with real curated trivia if Circle has few memories or only 1 member
    if (questions.length < count) {
      const filler = pickTriviaQuestions("mixed", count - questions.length);
      for (const fq of filler) {
        questions.push({
          id: fq.id,
          prompt: fq.prompt,
          options: fq.options,
          correctAnswer: fq.correctAnswer,
          explanation: fq.explanation,
          categoryLabel: fq.categoryLabel,
        });
      }
    }
  } else {
    const picked = pickTriviaQuestions(category, count);
    for (const q of picked) {
      questions.push({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        categoryLabel: q.categoryLabel,
      });
    }
  }

  const scoresRes = await query(
    `SELECT ts.id, ts.user_id, ts.category, ts.score, ts.total, ts.created_at,
            u.display_name, u.avatar_url, u.avatar_config
       FROM trivia_scores ts
       JOIN users u ON u.id = ts.user_id
      WHERE ts.circle_id = $1
      ORDER BY ts.created_at DESC
      LIMIT 10`,
    [circleId]
  );

  const catMeta = TRIVIA_CATEGORIES.find((c) => c.id === category);

  return NextResponse.json({
    circleId,
    category,
    title: catMeta?.label || "Family Trivia Edition",
    vaultNote,
    categories: TRIVIA_CATEGORIES,
    questions,
    recentScores: scoresRes.rows.map((r) => ({
      id: String(r.id),
      displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      avatarConfig: (r.avatar_config as Record<string, string> | null) || null,
      category: String(r.category),
      score: Number(r.score),
      total: Number(r.total),
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
  });
}
