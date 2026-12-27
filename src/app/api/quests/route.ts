import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { ensureScheduledQuests } from "@/lib/quest-scheduler";
import { loadCircleSettings } from "@/lib/circle-settings-server";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToCircle } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const includeTemplates = req.nextUrl.searchParams.get("includeTemplates") === "true";

  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  // Automatically archive expired quests & keep fresh quests scheduled per Circle settings
  await ensureScheduledQuests(circleId).catch((err) =>
    console.warn("quest scheduler warning:", err)
  );
  const circleSettings = await loadCircleSettings(circleId);

  const qRes = await query(
    `SELECT q.id, q.circle_id, q.template_id, q.quest_type, q.game_type, q.title,
            q.prompt_text, q.xp_reward, q.target_user_id, q.metadata, q.expires_at,
            q.status, q.created_at,
            tu.display_name AS target_user_name,
            (SELECT count(*)::int FROM quest_submissions s WHERE s.quest_id = q.id) AS submission_count,
            EXISTS(
              SELECT 1 FROM quest_submissions s2
               WHERE s2.quest_id = q.id AND s2.user_id = $2
            ) AS has_submitted
       FROM quests q
       LEFT JOIN users tu ON tu.id = q.target_user_id
      WHERE q.circle_id = $1
        AND (
          q.status = 'active'
          OR $3::int = 0
          OR COALESCE(q.expires_at, q.created_at) >= now() - make_interval(days => $3::int)
        )
      ORDER BY CASE WHEN q.status = 'active' THEN 0 ELSE 1 END,
               CASE q.quest_type WHEN 'bounty' THEN 0 WHEN 'main' THEN 1 ELSE 2 END,
               q.created_at DESC`,
    [circleId, user.id, circleSettings.completedQuestRetentionDays]
  );

  // Strip secret game fields from list view too so Curiosity-Gap holds
  const quests = qRes.rows.map((r) => {
    const rawMeta = (r.metadata || {}) as Record<string, unknown>;
    const safeMeta: Record<string, unknown> = {};
    if (rawMeta.chainOrder) safeMeta.chainOrder = rawMeta.chainOrder;
    if (rawMeta.spotlightName) safeMeta.spotlightName = rawMeta.spotlightName;
    if (rawMeta.authorName) safeMeta.authorName = rawMeta.authorName;
    if (rawMeta.clueText) safeMeta.clueText = rawMeta.clueText;
    if (rawMeta.referencePhotoUrl) safeMeta.referencePhotoUrl = rawMeta.referencePhotoUrl;

    return {
      id: String(r.id),
      circleId: String(r.circle_id),
      templateId: r.template_id ? String(r.template_id) : null,
      questType: String(r.quest_type),
      gameType: String(r.game_type),
      title: String(r.title),
      promptText: String(r.prompt_text),
      xpReward: Number(r.xp_reward || 50),
      targetUserId: r.target_user_id ? String(r.target_user_id) : null,
      targetUserName:
        r.target_user_id && r.target_user_name
          ? applyViewerName(relMap, String(r.target_user_id), String(r.target_user_name)).displayName
          : null,
      metadata: safeMeta,
      expiresAt: r.expires_at ? new Date(String(r.expires_at)).toISOString() : null,
      status: String(r.status),
      createdAt: new Date(String(r.created_at)).toISOString(),
      submissionCount: Number(r.submission_count || 0),
      hasSubmitted: Boolean(r.has_submitted),
    };
  });

  let templates: unknown[] = [];
  if (includeTemplates) {
    const tRes = await query(
      "SELECT id, quest_type, game_type, title, prompt_text, xp_reward, duration_hours, target_role FROM quest_templates ORDER BY id ASC"
    );
    templates = tRes.rows.map((t) => ({
      id: String(t.id),
      questType: String(t.quest_type),
      gameType: String(t.game_type),
      title: String(t.title),
      promptText: String(t.prompt_text),
      xpReward: Number(t.xp_reward),
      durationHours: Number(t.duration_hours),
      targetRole: t.target_role ? String(t.target_role) : null,
    }));
  }

  return NextResponse.json({ quests, templates, circleSettings });
}

const createQuestSchema = z.object({
  circleId: z.string().uuid(),
  templateId: z.string().max(24).optional(),
  questType: z.enum(["main", "side", "bounty"]).optional(),
  gameType: z
    .enum([
      "pass_the_story",
      "then_vs_now",
      "who_said_it",
      "light_up_map",
      "two_truths",
      "geo_guess",
      "mystery_sound",
      "family_trivia",
    ])
    .optional(),
  title: z.string().min(2).max(120).optional(),
  promptText: z.string().min(4).max(1000).optional(),
  xpReward: z.number().int().min(10).max(500).optional(),
  durationHours: z.number().int().min(12).max(720).optional(),
  targetUserId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createQuestSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quest data." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const circleSettings = await loadCircleSettings(d.circleId);
  const isHost = membership.role === "owner" || membership.role === "admin";
  if (!circleSettings.allowMembersToCreateQuests && !isHost) {
    return NextResponse.json(
      { error: "Only the Circle host can create new quests in this Circle." },
      { status: 403 }
    );
  }

  let questType = d.questType || "side";
  let gameType = d.gameType || "pass_the_story";
  let title = d.title || "";
  let promptText = d.promptText || "";
  let xpReward = d.xpReward || 75;
  let durationHours = d.durationHours;

  if (d.templateId) {
    const tRes = await query("SELECT * FROM quest_templates WHERE id = $1 LIMIT 1", [d.templateId]);
    const t = tRes.rows[0];
    if (!t) return NextResponse.json({ error: "Quest template not found." }, { status: 404 });
    questType = d.questType || (String(t.quest_type) as "main" | "side" | "bounty");
    gameType = d.gameType || (String(t.game_type) as typeof gameType);
    title = d.title || String(t.title);
    promptText = d.promptText || String(t.prompt_text);
    xpReward = d.xpReward || Number(t.xp_reward);
  }

  if (!durationHours) {
    durationHours =
      (questType === "main"
        ? circleSettings.mainQuestDurationDays
        : questType === "bounty"
        ? circleSettings.bountyDurationDays
        : circleSettings.sideQuestDurationDays) * 24;
  }

  if (!title.trim() || !promptText.trim()) {
    return NextResponse.json({ error: "Title and prompt text are required." }, { status: 400 });
  }

  const expiresAt = new Date(Date.now() + durationHours * 3600 * 1000);
  const res = await query<{ id: string }>(
    `INSERT INTO quests (
       circle_id, template_id, quest_type, game_type, title, prompt_text,
       xp_reward, target_user_id, created_by, metadata, expires_at, status
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,'active')
     RETURNING id`,
    [
      d.circleId,
      d.templateId || null,
      questType,
      gameType,
      title.trim(),
      promptText.trim(),
      xpReward,
      d.targetUserId || null,
      user.id,
      JSON.stringify(d.metadata || {}),
      expiresAt,
    ]
  );

  await sendPushToCircle({
    circleId: d.circleId,
    excludeUserId: user.id,
    actorUserId: user.id,
    actorBaseName: user.displayName,
    buildPayload: (name) => ({
      title: `🎯 ${name} dropped a new family mission!`,
      body: title.trim(),
      url: "/",
      tag: `fqh-new-quest-${res.rows[0].id}`,
    }),
  });

  return NextResponse.json({ ok: true, questId: res.rows[0].id });
}
