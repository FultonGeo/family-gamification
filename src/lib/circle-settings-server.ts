import { query } from "./db";
import {
  DEFAULT_CIRCLE_SETTINGS,
  normalizeCircleSettings,
  type CircleSettings,
} from "./circle-settings";

let schemaPromise: Promise<void> | null = null;

/**
 * Ensures the open-source Circle settings and invite pre-fill columns exist
 * even if the database hasn't been manually re-seeded yet.
 */
export async function ensureCircleSettingsSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        await query(
          "ALTER TABLE circles ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb"
        );
      } catch {
        // Ignore if schema migration lacks privileges or already exists
      }
      try {
        await query(
          "ALTER TABLE auth_magic_links ADD COLUMN IF NOT EXISTS relationship_label text"
        );
      } catch {
        // Ignore gracefully
      }
      try {
        await query(
          "ALTER TABLE auth_magic_links ADD COLUMN IF NOT EXISTS invited_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL"
        );
      } catch {
        // Ignore gracefully
      }
    })();
  }
  return schemaPromise;
}

export async function loadCircleSettings(circleId: string): Promise<CircleSettings> {
  await ensureCircleSettingsSchema();
  try {
    const res = await query<{ settings: unknown }>(
      "SELECT settings FROM circles WHERE id = $1 LIMIT 1",
      [circleId]
    );
    return normalizeCircleSettings(res.rows[0]?.settings);
  } catch {
    return { ...DEFAULT_CIRCLE_SETTINGS };
  }
}
