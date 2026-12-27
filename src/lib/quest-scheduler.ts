import { withTransaction } from "./db";
import { normalizeCircleSettings } from "./circle-settings";
import { ensureCircleSettingsSchema } from "./circle-settings-server";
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
 * Configurable automatic quest scheduler for a Circle:
 * Defaults (customizable per Circle in Admin Settings):
 * - 1 Main Quest active (7-day default)
 * - 1 VIP Spotlight Bounty active (7-day default)
 * - Up to 2 Side Quests active (7-day default, new one every 2 days)
 * Uses a transaction-scoped PostgreSQL advisory lock to avoid race duplicates.
 */
export async function ensureScheduledQuests(circleId: string): Promise<void> {
  await ensureCircleSettingsSchema();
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

    const cfgRes = await client.query<{ settings: unknown }>(
      "SELECT settings FROM circles WHERE id = $1 LIMIT 1",
      [circleId]
    );
    const settings = normalizeCircleSettings(cfgRes.rows[0]?.settings);
    if (!settings.autoScheduleQuests) {
      return;
    }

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
        toInsert.push({ templateId: nextMain, durationHours: settings.mainQuestDurationDays * 24 });
        usedIds.unshift(nextMain);
      }
    }

    if (activeBounty.length === 0) {
      const nextBounty = pickNextTemplateId(BOUNTY_IDS, usedIds);
      if (nextBounty) {
        toInsert.push({ templateId: nextBounty, durationHours: settings.bountyDurationDays * 24 });
        usedIds.unshift(nextBounty);
      }
    }

    const sideCreatedRecently = activeSide.some((r) => {
      const ageMs = Date.now() - new Date(String(r.created_at)).getTime();
      return ageMs < settings.sideQuestCadenceDays * 24 * 3600 * 1000;
    });

    if (activeSide.length === 0 || (activeSide.length < settings.maxActiveSideQuests && !sideCreatedRecently)) {
      const nextSide = pickNextTemplateId(SIDE_IDS, usedIds);
      if (nextSide) {
        toInsert.push({ templateId: nextSide, durationHours: settings.sideQuestDurationDays * 24 });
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
