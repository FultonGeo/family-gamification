import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { loadCircleSettings } from "@/lib/circle-settings-server";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

function deterministicShuffle<T>(items: T[], seed: string): T[] {
  return [...items]
    .map((item, idx) => ({
      item,
      sort: crypto.createHash("sha256").update(`${seed}:${idx}`).digest("hex"),
    }))
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map((x) => x.item);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: questId } = await context.params;
  const qRes = await query(
    `SELECT q.*, tu.display_name AS target_user_name
       FROM quests q
       LEFT JOIN users tu ON tu.id = q.target_user_id
      WHERE q.id = $1
      LIMIT 1`,
    [questId]
  );
  const q = qRes.rows[0];
  if (!q) return NextResponse.json({ error: "Quest not found" }, { status: 404 });

  const circleId = String(q.circle_id);
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [relMap, circleSettings] = await Promise.all([
    loadViewerRelationshipMap(circleId, user.id),
    loadCircleSettings(circleId),
  ]);

  const subsRes = await query(
    `SELECT s.id, s.user_id, s.submission_kind, s.payload, s.is_revealed, s.created_at,
            u.display_name, u.avatar_url, u.avatar_config, u.is_senior_vip,
            COALESCE(cm.relationship_label, 'Family') AS relationship_label
       FROM quest_submissions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN circle_memberships cm
         ON cm.circle_id = $2 AND cm.user_id = s.user_id
      WHERE s.quest_id = $1
      ORDER BY s.created_at ASC`,
    [questId, circleId]
  );

  const membersRes = await query(
    `SELECT u.id AS user_id, u.display_name
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1
      ORDER BY u.display_name ASC`,
    [circleId]
  );

  const gameType = String(q.game_type);
  const status = String(q.status);
  const rawMeta = (q.metadata || {}) as Record<string, unknown>;

  const mySubs = subsRes.rows.filter((s) => String(s.user_id) === user.id);
  const hasMyEntry = mySubs.some((s) => s.submission_kind === "entry");
  const hasMyVote = mySubs.some((s) => s.submission_kind === "vote" || s.submission_kind === "guess");
  const userHasContributed = mySubs.length > 0;
  const isQuestClosed = status !== "active";

  // Server-side Curiosity-Gap enforcement!
  const canRevealSecrets = isQuestClosed || userHasContributed;

  const safeMetadata: Record<string, unknown> = {};
  if (rawMeta.chainOrder) safeMetadata.chainOrder = rawMeta.chainOrder;
  if (rawMeta.spotlightName) safeMetadata.spotlightName = rawMeta.spotlightName;
  if (rawMeta.authorName) safeMetadata.authorName = rawMeta.authorName;
  if (rawMeta.statements) safeMetadata.statements = rawMeta.statements;
  if (rawMeta.clueText) safeMetadata.clueText = rawMeta.clueText;
  if (rawMeta.referencePhotoUrl) safeMetadata.referencePhotoUrl = rawMeta.referencePhotoUrl;

  if (gameType === "two_truths") {
    // NEVER send lieIndex before the user votes or the quest closes
    if (canRevealSecrets || String(q.target_user_id || "") === user.id) {
      safeMetadata.lieIndex = rawMeta.lieIndex;
    }
  } else if (gameType === "geo_guess") {
    // NEVER send secret coords before the user submits a pin guess
    if (canRevealSecrets) {
      safeMetadata.secretLat = rawMeta.secretLat;
      safeMetadata.secretLng = rawMeta.secretLng;
      safeMetadata.secretLabel = rawMeta.secretLabel;
      safeMetadata.revealStory = rawMeta.revealStory;
    }
  }

  let anonymizedCards: Array<{ submissionId: string; answer: string; authorId?: string; authorName?: string }> | null = null;
  if (gameType === "who_said_it") {
    const entries = subsRes.rows.filter((s) => s.submission_kind === "entry");
    const shuffled = deterministicShuffle(entries, questId);
    anonymizedCards = shuffled.map((e) => {
      const p = (e.payload || {}) as Record<string, unknown>;
      return {
        submissionId: String(e.id),
        answer: String(p.answer || p.text || ""),
        ...(canRevealSecrets && (hasMyVote || isQuestClosed || entries.length < 2)
          ? {
              authorId: String(e.user_id),
              authorName: applyViewerName(relMap, String(e.user_id), String(e.display_name)).displayName,
            }
          : {}),
      };
    });
  }

  const submissions = subsRes.rows.map((s) => {
    const isMine = String(s.user_id) === user.id;
    const shouldMask =
      !isMine &&
      !isQuestClosed &&
      !userHasContributed &&
      (gameType === "who_said_it" ||
        gameType === "two_truths" ||
        gameType === "geo_guess" ||
        gameType === "mystery_sound");

    const resolvedSub = applyViewerName(
      relMap,
      String(s.user_id),
      String(s.display_name),
      String(s.relationship_label)
    );
    return {
      id: String(s.id),
      userId: String(s.user_id),
      displayName: resolvedSub.displayName,
      avatarUrl: s.avatar_url ? String(s.avatar_url) : null,
      avatarConfig: (s.avatar_config as Record<string, string> | null) || null,
      relationshipLabel: resolvedSub.relationshipLabel,
      isSeniorVip: Boolean(s.is_senior_vip),
      submissionKind: String(s.submission_kind),
      masked: shouldMask,
      payload: shouldMask ? null : (s.payload as Record<string, unknown>),
      isRevealed: Boolean(s.is_revealed) || canRevealSecrets,
      createdAt: new Date(String(s.created_at)).toISOString(),
    };
  });

  return NextResponse.json({
    quest: {
      id: String(q.id),
      circleId,
      templateId: q.template_id ? String(q.template_id) : null,
      questType: String(q.quest_type),
      gameType,
      title: String(q.title),
      promptText: String(q.prompt_text),
      xpReward: Number(q.xp_reward || 50),
      targetUserId: q.target_user_id ? String(q.target_user_id) : null,
      targetUserName:
        q.target_user_id && q.target_user_name
          ? applyViewerName(relMap, String(q.target_user_id), String(q.target_user_name)).displayName
          : null,
      metadata: safeMetadata,
      expiresAt: q.expires_at ? new Date(String(q.expires_at)).toISOString() : null,
      status,
      createdAt: new Date(String(q.created_at)).toISOString(),
    },
    submissions,
    anonymizedCards,
    members: membersRes.rows.map((m) => ({
      userId: String(m.user_id),
      displayName: applyViewerName(relMap, String(m.user_id), String(m.display_name)).displayName,
    })),
    myState: {
      hasMyEntry,
      hasMyVote,
      canRevealSecrets,
    },
    allowLateSubmissions: circleSettings.allowLateQuestSubmissions,
  });
}
