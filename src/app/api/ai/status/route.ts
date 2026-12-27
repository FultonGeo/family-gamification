import { NextRequest, NextResponse } from "next/server";
import { getAiBudgetStatus, isAiOwnerEmail } from "@/lib/ai-guard";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiOwnerEmail(user.email)) {
    return NextResponse.json(
      { error: "AI Studio is restricted to the app owner." },
      { status: 403 }
    );
  }

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [budget, readinessRes, artifactsRes, voiceRes, recipesRes, membersRes] =
    await Promise.all([
      getAiBudgetStatus(user.id),
      query(
        `SELECT
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1) AS memories,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND audio_url IS NOT NULL) AS voice_posts,
          (SELECT count(*)::int FROM quest_submissions qs JOIN quests q ON q.id = qs.quest_id WHERE q.circle_id = $1 AND qs.payload->>'audioUrl' IS NOT NULL) AS voice_quests,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND post_kind = 'recipe') AS recipes,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND post_kind = 'quote') AS quotes,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND is_pinned_landmark = true) AS landmarks,
          (SELECT count(*)::int FROM circle_memberships WHERE circle_id = $1) AS members,
          (SELECT count(*)::int FROM quests WHERE circle_id = $1) AS quests`,
        [circleId]
      ),
      query(
        `SELECT id, artifact_type, title, summary, payload, is_published, created_at
           FROM ai_artifacts
          WHERE circle_id = $1
          ORDER BY created_at DESC
          LIMIT 30`,
        [circleId]
      ),
      query(
        `SELECT p.id, p.title, p.content_text, p.audio_url, p.created_at, u.display_name AS author_name
           FROM posts_and_stories p
           JOIN users u ON u.id = p.author_id
          WHERE p.circle_id = $1 AND p.audio_url IS NOT NULL AND (p.unlock_at IS NULL OR p.unlock_at <= now())
          ORDER BY p.created_at DESC
          LIMIT 25`,
        [circleId]
      ),
      query(
        `SELECT p.id, p.title, p.extra_data, p.content_text, u.display_name AS author_name
           FROM posts_and_stories p
           JOIN users u ON u.id = p.author_id
          WHERE p.circle_id = $1 AND p.post_kind = 'recipe'
          ORDER BY p.created_at DESC
          LIMIT 25`,
        [circleId]
      ),
      query(
        `SELECT u.id, u.display_name, u.is_senior_vip, cm.relationship_label
           FROM circle_memberships cm
           JOIN users u ON u.id = cm.user_id
          WHERE cm.circle_id = $1
          ORDER BY u.display_name ASC`,
        [circleId]
      ),
    ]);

  const r = readinessRes.rows[0] || {};
  const memories = Number(r.memories || 0);
  const voiceNotes = Number(r.voice_posts || 0) + Number(r.voice_quests || 0);
  const totalRichness = memories + voiceNotes * 2 + Number(r.recipes || 0) * 2 + Number(r.quotes || 0);
  const tier =
    totalRichness >= 25
      ? "Deep Archive"
      : totalRichness >= 8
      ? "Growing Rich"
      : "Getting Started";

  return NextResponse.json({
    budget,
    readiness: {
      memories,
      voiceNotes,
      recipes: Number(r.recipes || 0),
      quotes: Number(r.quotes || 0),
      landmarks: Number(r.landmarks || 0),
      members: Number(r.members || 0),
      quests: Number(r.quests || 0),
      tier,
    },
    artifacts: artifactsRes.rows.map((a) => ({
      id: String(a.id),
      artifactType: String(a.artifact_type),
      title: String(a.title),
      summary: a.summary ? String(a.summary) : null,
      payload: (a.payload as Record<string, unknown>) || {},
      isPublished: Boolean(a.is_published),
      createdAt: new Date(String(a.created_at)).toISOString(),
    })),
    voiceNotes: voiceRes.rows.map((v) => ({
      id: String(v.id),
      title: String(v.title || "Voice Memory"),
      authorName: String(v.author_name),
      audioUrl: String(v.audio_url),
      createdAt: new Date(String(v.created_at)).toISOString(),
    })),
    recipes: recipesRes.rows.map((rec) => {
      const ed = (rec.extra_data as { ingredients?: string[]; servings?: string; prepTime?: string; steps?: string[] } | null) || {};
      return {
        id: String(rec.id),
        title: String(rec.title || "Family Recipe"),
        authorName: String(rec.author_name),
        servings: ed.servings || "",
        prepTime: ed.prepTime || "",
        ingredients: Array.isArray(ed.ingredients) ? ed.ingredients : [],
        steps: Array.isArray(ed.steps) ? ed.steps : [],
      };
    }),
    members: membersRes.rows.map((m) => ({
      userId: String(m.id),
      displayName: String(m.display_name),
      relationshipLabel: String(m.relationship_label || "Family"),
      isSeniorVip: Boolean(m.is_senior_vip),
    })),
  });
}
