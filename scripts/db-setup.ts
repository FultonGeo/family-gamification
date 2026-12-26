import fs from "node:fs";
import path from "node:path";
import { query, getPgPool } from "../src/lib/db";
import { QUEST_TEMPLATE_SEEDS } from "../src/db/seed-prompts";
import { fuzzCoordinates } from "../src/lib/gamification";

// Load .env.local if present when run via tsx CLI
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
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

  // Seed multi-generational demo family circle idempotently
  const demoUsers = [
    {
      email: "nick@familyquest.demo",
      displayName: "Nick",
      city: "Columbus, OH",
      lat: 39.9612,
      lng: -82.9988,
      xp: 620,
      title: "Memory Keeper",
      unlocked: ["Family Explorer", "Story Spark", "Memory Keeper"],
      isSeniorVip: false,
      prefs: { largeText: false, audioHints: false, highContrast: false },
      rel: "Circle Host",
      role: "owner",
    },
    {
      email: "dad@familyquest.demo",
      displayName: "Dad (George)",
      city: "Pittsburgh, PA",
      lat: 40.4406,
      lng: -79.9959,
      xp: 1240,
      title: "Master Storyteller",
      unlocked: ["Family Explorer", "Story Spark", "Memory Keeper", "Master Storyteller"],
      isSeniorVip: true,
      prefs: { largeText: true, audioHints: true, highContrast: false },
      rel: "Nick's Dad • Family Patriarch",
      role: "vip",
    },
    {
      email: "elena@familyquest.demo",
      displayName: "Elena",
      city: "Austin, TX",
      lat: 30.2672,
      lng: -97.7431,
      xp: 410,
      title: "Story Spark",
      unlocked: ["Family Explorer", "Story Spark"],
      isSeniorVip: false,
      prefs: { largeText: false, audioHints: false, highContrast: false },
      rel: "Sister • Aunt",
      role: "member",
    },
    {
      email: "sam@familyquest.demo",
      displayName: "Sam",
      city: "Seattle, WA",
      lat: 47.6062,
      lng: -122.3321,
      xp: 280,
      title: "Story Spark",
      unlocked: ["Family Explorer", "Story Spark"],
      isSeniorVip: false,
      prefs: { largeText: false, audioHints: false, highContrast: false },
      rel: "Elena's Son • Grandson",
      role: "member",
    },
  ];

  const userIds: Record<string, string> = {};
  for (const u of demoUsers) {
    const fuzzed = fuzzCoordinates(u.lat, u.lng, u.email);
    const res = await query<{ id: string }>(
      `INSERT INTO users (
         display_name, email, city_label, home_point, xp, active_title,
         unlocked_titles, is_senior_vip, accessibility_prefs, last_active_at
       )
       VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326), $6, $7, $8, $9, $10::jsonb, now())
       ON CONFLICT (email) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         city_label = EXCLUDED.city_label,
         home_point = EXCLUDED.home_point,
         is_senior_vip = EXCLUDED.is_senior_vip
       RETURNING id`,
      [
        u.displayName,
        u.email,
        u.city,
        fuzzed.lng,
        fuzzed.lat,
        u.xp,
        u.title,
        u.unlocked,
        u.isSeniorVip,
        JSON.stringify(u.prefs),
      ]
    );
    userIds[u.email] = res.rows[0].id;
  }

  const circleRes = await query<{ id: string }>(
    `INSERT INTO circles (name, circle_type, invite_token, streak_weeks, streak_shields, created_by)
     VALUES ('Fulton Family Hub', 'siblings_and_dad', 'fulton-family-welcome', 4, 2, $1)
     ON CONFLICT (invite_token) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [userIds["nick@familyquest.demo"]]
  );
  const circleId = circleRes.rows[0].id;

  // Also seed a second circle to verify circle switching and isolation
  const houseCircleRes = await query<{ id: string }>(
    `INSERT INTO circles (name, circle_type, invite_token, streak_weeks, streak_shields, created_by)
     VALUES ('Columbus Household', 'primary_household', 'columbus-house-circle', 2, 2, $1)
     ON CONFLICT (invite_token) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [userIds["nick@familyquest.demo"]]
  );
  const houseCircleId = houseCircleRes.rows[0].id;

  await query(
    `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role)
     VALUES ($1, $2, 'Host', 'owner')
     ON CONFLICT (circle_id, user_id) DO NOTHING`,
    [houseCircleId, userIds["nick@familyquest.demo"]]
  );

  for (const u of demoUsers) {
    await query(
      `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (circle_id, user_id) DO NOTHING`,
      [circleId, userIds[u.email], u.rel, u.role]
    );
  }

  // Only seed sample quests/posts if the circle currently has none
  const existingQuests = await query<{ count: string }>(
    "SELECT count(*) FROM quests WHERE circle_id = $1",
    [circleId]
  );

  if (Number(existingQuests.rows[0]?.count || 0) === 0) {
    console.log("Seeding sample active quests across game modes...");

    // 1. Main Quest: Pass the Story (MQ-01)
    const qMain = await query<{ id: string }>(
      `INSERT INTO quests (circle_id, template_id, quest_type, game_type, title, prompt_text, xp_reward, created_by, metadata, expires_at, status)
       VALUES ($1, 'MQ-01', 'main', 'pass_the_story',
         'The Family Time Capsule: Wheels & Rides',
         'Share a photo or quick memory of the very first car you owned, learned to drive in, or loved riding in.',
         250, $2,
         $3::jsonb,
         now() + interval '6 days', 'active')
       RETURNING id`,
      [
        circleId,
        userIds["nick@familyquest.demo"],
        JSON.stringify({ chainOrder: ["Dad (George)", "Elena", "Nick", "Sam"] }),
      ]
    );
    await query(
      `INSERT INTO quest_submissions (quest_id, user_id, submission_kind, payload, is_revealed)
       VALUES ($1, $2, 'entry', $3::jsonb, true)`,
      [
        qMain.rows[0].id,
        userIds["dad@familyquest.demo"],
        JSON.stringify({
          text: "A faded sky-blue 1958 Chevy Bel Air I bought for $225 after two summers working the hardware counter. You could practically park a second car inside the trunk.",
        }),
      ]
    );

    // 2. Dad Spotlight Bounty (BQ-01)
    await query(
      `INSERT INTO quests (circle_id, template_id, quest_type, game_type, title, prompt_text, xp_reward, target_user_id, created_by, metadata, expires_at, status)
       VALUES ($1, 'BQ-01', 'bounty', 'pass_the_story',
         'The First Job Bounty',
         'What was the very first job you ever had, what did it pay, and what''s the funniest thing that happened there?',
         150, $2, $3,
         $4::jsonb,
         now() + interval '7 days', 'active')`,
      [
        circleId,
        userIds["dad@familyquest.demo"],
        userIds["nick@familyquest.demo"],
        JSON.stringify({ spotlightName: "Dad (George)" }),
      ]
    );

    // 3. Two Truths & A Tall Tale (BQ-02) with Dad's 3 statements ready for secret voting
    const qTwoTruths = await query<{ id: string }>(
      `INSERT INTO quests (circle_id, template_id, quest_type, game_type, title, prompt_text, xp_reward, target_user_id, created_by, metadata, expires_at, status)
       VALUES ($1, 'BQ-02', 'bounty', 'two_truths',
         'The Unbelievable True Story',
         'Give us two wild true stories from before 1990 and one totally made-up tall tale. Let''s see who can spot the bluff!',
         150, $2, $2,
         $3::jsonb,
         now() + interval '48 hours', 'active')
       RETURNING id`,
      [
        circleId,
        userIds["dad@familyquest.demo"],
        JSON.stringify({
          statements: [
            "In 1966 I accidentally locked the Pittsburgh Steelers equipment manager out of the alley behind the hardware shop.",
            "I once drove from Pittsburgh to Chicago without the heater working in January because I didn't want to miss a jazz show.",
            "I won a chili cook-off at the county fair by sneaking a spoonful of cinnamon into the pot.",
          ],
          lieIndex: 2,
          authorName: "Dad (George)",
        }),
      ]
    );
    await query(
      `INSERT INTO quest_submissions (quest_id, user_id, submission_kind, payload, is_revealed)
       VALUES ($1, $2, 'vote', $3::jsonb, false)`,
      [
        qTwoTruths.rows[0].id,
        userIds["elena@familyquest.demo"],
        JSON.stringify({ guessIndex: 1 }),
      ]
    );

    // 4. Who Said It? (WS-01) with blind anonymized answers ready to unlock
    const qWho = await query<{ id: string }>(
      `INSERT INTO quests (circle_id, template_id, quest_type, game_type, title, prompt_text, xp_reward, created_by, metadata, expires_at, status)
       VALUES ($1, 'WS-01', 'side', 'who_said_it',
         'Who Said It: Worst Haircut',
         'What''s the worst haircut you ever had?',
         50, $2, '{}'::jsonb, now() + interval '24 hours', 'active')
       RETURNING id`,
      [circleId, userIds["elena@familyquest.demo"]]
    );
    await query(
      `INSERT INTO quest_submissions (quest_id, user_id, submission_kind, payload, is_revealed)
       VALUES ($1, $2, 'entry', $3::jsonb, false),
              ($1, $4, 'entry', $5::jsonb, false)`,
      [
        qWho.rows[0].id,
        userIds["dad@familyquest.demo"],
        JSON.stringify({
          answer: "The 1954 crew cut my uncle gave me using kitchen shears before school picture day. Looked like a bumpy tennis ball.",
        }),
        userIds["sam@familyquest.demo"],
        JSON.stringify({
          answer: "Tried giving myself a fade during lockdown using a bathroom hand mirror. Wore a beanie for six straight weeks.",
        }),
      ]
    );

    // 5. Geo-Guess the Memory (GG-03) with secret PostGIS landmark coordinate
    await query(
      `INSERT INTO quests (circle_id, template_id, quest_type, game_type, title, prompt_text, xp_reward, created_by, metadata, expires_at, status)
       VALUES ($1, 'GG-03', 'side', 'geo_guess',
         'Geo-Guess: Summer Road Trip Classic',
         'A memorable vacation stop! Clue: Wooden boardwalk, giant salt-water taffy sign, and Dad nearly losing his hat in the Atlantic breeze (1987).',
         75, $2,
         $3::jsonb,
         now() + interval '48 hours', 'active')`,
      [
        circleId,
        userIds["dad@familyquest.demo"],
        JSON.stringify({
          clueText: "Wooden boardwalk, giant salt-water taffy sign, and a lost baseball cap in the Atlantic breeze (1987).",
          secretLat: 39.2776,
          secretLng: -74.5746,
          secretLabel: "Ocean City, NJ Boardwalk",
          revealStory: "We drove straight through from Pittsburgh in the station wagon, arrived at sunrise, and ate warm funnel cake before the gulls woke up.",
        }),
      ]
    );
  }

  const existingPosts = await query<{ count: string }>(
    "SELECT count(*) FROM posts_and_stories WHERE circle_id = $1",
    [circleId]
  );

  if (Number(existingPosts.rows[0]?.count || 0) === 0) {
    console.log("Seeding sample Vault stories & Gold Star Landmarks...");

    const p1 = await query<{ id: string }>(
      `INSERT INTO posts_and_stories (
         circle_id, author_id, title, content_text, location_point, location_label,
         is_pinned_landmark, landmark_year, created_at
       )
       VALUES (
         $1, $2,
         'Dad''s First Job — 1962',
         'Sweeping sawdust and counting brass screws at Miller''s Hardware on Liberty Ave for 85 cents an hour. Mr. Miller gave every kid a cherry soda on Fridays.',
         ST_SetSRID(ST_MakePoint(-79.9619, 40.4608), 4326),
         'Bloomfield, Pittsburgh, PA',
         true, '1962', now() - interval '14 days'
       ) RETURNING id`,
      [circleId, userIds["dad@familyquest.demo"]]
    );

    const p2 = await query<{ id: string }>(
      `INSERT INTO posts_and_stories (
         circle_id, author_id, title, content_text, location_point, location_label,
         is_pinned_landmark, landmark_year, created_at
       )
       VALUES (
         $1, $2,
         'Old Family Cabin — 1984',
         'No cell service, one creaky porch swing, and Grandpa''s unbeatable Sunday blueberry pancakes after morning fishing on the lake.',
         ST_SetSRID(ST_MakePoint(-78.5108, 41.3626), 4326),
         'Cook Forest, PA',
         true, '1984', now() - interval '9 days'
       ) RETURNING id`,
      [circleId, userIds["elena@familyquest.demo"]]
    );

    await query(
      `INSERT INTO posts_and_stories (
         circle_id, author_id, title, content_text, location_point, location_label,
         is_pinned_landmark, landmark_year, created_at
       )
       VALUES (
         $1, $2,
         'Cross-Country Station Wagon Stop',
         'We stopped at this overlook in the Rockies right as the clouds parted. First time Sam ever saw snow in July!',
         ST_SetSRID(ST_MakePoint(-105.6836, 40.3428), 4326),
         'Rocky Mountain Park, CO',
         true, '1991', now() - interval '3 days'
       )`,
      [circleId, userIds["nick@familyquest.demo"]]
    );

    await query(
      `INSERT INTO posts_and_stories (
         circle_id, author_id, title, content_text, is_pinned_landmark, created_at
       )
       VALUES (
         $1, $2,
         'Sunday Coffee Check-In',
         'Just tried Dad''s trick of adding a tiny pinch of salt to the coffee grounds before brewing. Hate to admit it—it really works!',
         false, now() - interval '6 hours'
       )`,
      [circleId, userIds["sam@familyquest.demo"]]
    );

    await query(
      `INSERT INTO reactions (post_id, user_id, reaction_type, comment_text)
       VALUES
         ($1, $3, 'heart', 'I remember that cherry soda story! Best one ever.'),
         ($1, $4, 'laugh', '85 cents an hour sounds like another planet!'),
         ($2, $5, 'hug', 'Those blueberry pancakes still set the bar.')`,
      [
        p1.rows[0].id,
        p2.rows[0].id,
        userIds["nick@familyquest.demo"],
        userIds["sam@familyquest.demo"],
        userIds["dad@familyquest.demo"],
      ]
    );
  }

  console.log("Database setup & seed complete!");
  await getPgPool().end();
}

run().catch((err) => {
  console.error("db-setup failed:", err);
  process.exit(1);
});
