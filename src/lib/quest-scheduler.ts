import { withTransaction } from "./db";
import { QUEST_TEMPLATE_SEEDS } from "@/db/seed-prompts";

const MAIN_IDS = QUEST_TEMPLATE_SEEDS.filter((t) => t.quest_type === "main").map((t) => t.id);
const BOUNTY_IDS = QUEST_TEMPLATE_SEEDS.filter((t) => t.quest_type === "bounty").map((t) => t.id);
const SIDE_IDS = QUEST_TEMPLATE_SEEDS.filter((t) => t.quest_type === "side").map((t) => t.id);

function pickNextTemplateId(pool: string[], usedIds: string[]): string | null {
  if (pool.length === 0) return null;
  const usedSet = new Set(usedIds);
  const unused = pool.filter((id) => !usedSet.has(id));
  if (unused.length > 0) return unused[0];
  // Recycle least-recently-used template when the entire bank has been played
  for (const id of pool) {
    if (!usedIds.slice(0, Math.max(1, pool.length - 1)).includes(id)) {
      return id;
    }
  }
  return pool[0];
}

/**
 * Psychology-backed automatic quest scheduler for a Circle:
 * - 1 Main Quest per week (7-day reflective ritual)
 * - 1 VIP Spotlight Bounty per week (cross-generational anchor)
 * - 1 fresh light Side Quest every other day (48h, max 2 active)
 * Uses a transaction-scoped PostgreSQL advisory lock to avoid race duplicates.
 */
export async function ensureScheduledQuests(circleId: string): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`quest-sched:${circleId}`]);

    // 1. Archive expired active quests cleanly
    await client.query(
      `UPDATE quests
          SET status = 'completed'
        WHERE circle_id = $1
          AND status = 'active'
          AND expires_at IS NOT NULL
          AND expires_at < now()`,
      [circleId]
    );

    // 2. Inspect current active quests and recent template history
    const activeRes = await client.query<{
      quest_type: string;
      template_id: string | null;
      created_at: string;
    }>(
      `SELECT quest_type, template_id, created_at
         FROM quests
        WHERE circle_id = $1 AND status = 'active'
        ORDER BY created_at DESC`,
      [circleId]
    );

    const historyRes = await client.query<{ template_id: string }>(
      `SELECT template_id
         FROM quests
        WHERE circle_id = $1 AND template_id IS NOT NULL
        ORDER BY created_at DESC`,
      [circleId]
    );
    const usedIds = historyRes.rows.map((r) => String(r.template_id));

    const activeMain = activeRes.rows.filter((r) => r.quest_type === "main");
    const activeBounty = activeRes.rows.filter((r) => r.quest_type === "bounty");
    const activeSide = activeRes.rows.filter((r) => r.quest_type === "side");

    const toInsert: Array<{ templateId: string; durationHours: number }> = [];

    if (activeMain.length === 0) {
      const nextMain = pickNextTemplateId(MAIN_IDS, usedIds);
      if (nextMain) {
        toInsert.push({ templateId: nextMain, durationHours: 168 });
        usedIds.unshift(nextMain);
      }
    }

    if (activeBounty.length === 0) {
      const nextBounty = pickNextTemplateId(BOUNTY_IDS, usedIds);
      if (nextBounty) {
        toInsert.push({ templateId: nextBounty, durationHours: 168 });
        usedIds.unshift(nextBounty);
      }
    }

    const sideCreatedRecently = activeSide.some((r) => {
      const ageMs = Date.now() - new Date(String(r.created_at)).getTime();
      return ageMs < 48 * 3600 * 1000;
    });

    if (activeSide.length === 0 || (activeSide.length < 2 && !sideCreatedRecently)) {
      const nextSide = pickNextTemplateId(SIDE_IDS, usedIds);
      if (nextSide) {
        toInsert.push({ templateId: nextSide, durationHours: 48 });
      }
    }

    for (const item of toInsert) {
      const tplRes = await client.query(
        `SELECT id, quest_type, game_type, title, prompt_text, xp_reward
           FROM quest_templates
          WHERE id = $1
          LIMIT 1`,
        [item.templateId]
      );
      const t = tplRes.rows[0];
      if (!t) continue;
      const expiresAt = new Date(Date.now() + item.durationHours * 3600 * 1000);
      await client.query(
        `INSERT INTO quests (
           circle_id, template_id, quest_type, game_type, title, prompt_text,
           xp_reward, metadata, expires_at, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, '{}'::jsonb, $8, 'active')`,
        [
          circleId,
          String(t.id),
          String(t.quest_type),
          String(t.game_type),
          String(t.title),
          String(t.prompt_text),
          Number(t.xp_reward || 50),
          expiresAt,
        ]
      );
    }
  });
}
