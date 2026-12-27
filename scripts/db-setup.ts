import fs from "node:fs";
import path from "node:path";
import { query, getPgPool } from "../src/lib/db";
import { QUEST_TEMPLATE_SEEDS } from "../src/db/seed-prompts";

// Load .env.local (preferred) and .env if present when run via tsx CLI
function loadEnvLocal() {
  for (const filename of [".env.local", ".env"]) {
    const envPath = path.join(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function run() {
  loadEnvLocal();
  console.log("Applying schema.sql...");
  const schemaPath = path.join(process.cwd(), "src", "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  await query(schemaSql);

  const postgisRes = await query<{ version: string }>("SELECT PostGIS_Version() AS version");
  console.log("PostGIS active:", postgisRes.rows[0]?.version);

  console.log(`Seeding ${QUEST_TEMPLATE_SEEDS.length} quest templates...`);
  for (const tpl of QUEST_TEMPLATE_SEEDS) {
    await query(
      `INSERT INTO quest_templates (id, quest_type, game_type, title, prompt_text, xp_reward, duration_hours, target_role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         quest_type = EXCLUDED.quest_type,
         game_type = EXCLUDED.game_type,
         title = EXCLUDED.title,
         prompt_text = EXCLUDED.prompt_text,
         xp_reward = EXCLUDED.xp_reward,
         duration_hours = EXCLUDED.duration_hours,
         target_role = EXCLUDED.target_role`,
      [
        tpl.id,
        tpl.quest_type,
        tpl.game_type,
        tpl.title,
        tpl.prompt_text,
        tpl.xp_reward,
        tpl.duration_hours,
        tpl.target_role,
      ]
    );
  }

  const tplCountRes = await query<{ count: string }>("SELECT count(*) FROM quest_templates");
  console.log("quest_templates count:", tplCountRes.rows[0]?.count);
  console.log("Database setup complete (no demo accounts seeded).");
  await getPgPool().end();
}

run().catch((err) => {
  console.error("db-setup failed:", err);
  process.exit(1);
});
