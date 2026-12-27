import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { geocodeAddress } from "@/lib/geocode";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import {
  buildFamilyLandmarkDrop,
  DROP_CATEGORIES,
  fetchNearbyRealPlacesFromOSM,
  GEO_RADAR_TARGETS,
  getCompassDirection,
  getDailyGeoTargets,
  getHeatFeedback,
  haversineMiles,
  selectNearestRealPlaces,
  type RadarPackId,
  type RealPlaceDrop,
} from "@/lib/world-games";

export const dynamic = "force-dynamic";

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

interface RadarLookupTarget {
  id: string;
  name: string;
  city: string;
  region: string;
  clue: string;
  lat: number;
  lng: number;
  funFact: string;
  category: string;
  difficulty: string;
  isCustom: boolean;
}

async function resolveRadarTarget(
  circleId: string,
  targetId: string
): Promise<RadarLookupTarget | null> {
  const builtin = GEO_RADAR_TARGETS.find((t) => t.id === targetId);
  if (builtin) {
    return {
      ...builtin,
      isCustom: false,
    };
  }

  if (targetId.startsWith("custom-")) {
    const rawId = targetId.slice("custom-".length);
    try {
      const res = await query(
        `SELECT id, name, city, region, clue, fun_fact, lat, lng
           FROM custom_radar_clues
          WHERE id = $1 AND circle_id = $2
          LIMIT 1`,
        [rawId, circleId]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: `custom-${r.id}`,
        name: String(r.name),
        city: String(r.city),
        region: String(r.region),
        clue: String(r.clue),
        lat: Number(r.lat),
        lng: Number(r.lng),
        funFact: r.fun_fact ? String(r.fun_fact) : "A custom clue hidden by your family!",
        category: "family",
        difficulty: "medium",
        isCustom: true,
      };
    } catch {
      return null;
    }
  }

  if (targetId.startsWith("lm-")) {
    const rawId = targetId.slice("lm-".length);
    const res = await query(
      `SELECT id, title, location_label, landmark_year, content_text,
              ST_Y(location_point) AS lat, ST_X(location_point) AS lng
         FROM posts_and_stories
        WHERE id = $1 AND circle_id = $2 AND location_point IS NOT NULL
        LIMIT 1`,
      [rawId, circleId]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: `lm-${r.id}`,
      name: String(r.title || "Family Landmark"),
      city: r.location_label ? String(r.location_label) : "Family Memory Spot",
      region: r.location_label ? String(r.location_label) : "Somewhere special in our family",
      clue: r.content_text
        ? `Find this pinned family spot: "${String(r.content_text).slice(0, 100)}"`
        : `Find our family's pinned Gold Star landmark${r.landmark_year ? ` from ${r.landmark_year}` : ""}!`,
      lat: Number(r.lat),
      lng: Number(r.lng),
      funFact: r.content_text
        ? String(r.content_text).slice(0, 180)
        : "One of your Circle's permanent Gold Star memories!",
      category: "family",
      difficulty: "medium",
      isCustom: true,
    };
  }

  return null;
}

async function loadCircleDrops(
  circleId: string,
  date: string,
  anchors: Array<{ lat: number; lng: number; cityLabel: string | null }>,
  relMap: Awaited<ReturnType<typeof loadViewerRelationshipMap>>
): Promise<RealPlaceDrop[]> {
  const combined: RealPlaceDrop[] = [];

  // 1. Family-planted Community Map Drops (persistent) + today's cached local OSM drops
  let cachedDailyCount = 0;
  try {
    const dbRes = await query(
      `SELECT *
         FROM community_map_drops
        WHERE circle_id = $1
          AND (is_daily_cache = false OR cache_date = $2)
        ORDER BY is_daily_cache ASC, created_at DESC
        LIMIT 18`,
      [circleId, date]
    );
    for (const r of dbRes.rows) {
      const isCache = Boolean(r.is_daily_cache);
      if (isCache) cachedDailyCount += 1;
      combined.push({
        id: `dbdrop-${r.id}`,
        source: isCache ? "local_osm" : "community",
        placeName: String(r.place_name),
        category: String(r.category || "landmark"),
        relicName: String(r.place_name),
        relicEmoji: String(r.emoji || "📍"),
        title: String(r.place_name),
        cityLabel: r.city_label ? String(r.city_label) : "Local Spot",
        lat: Number(r.lat),
        lng: Number(r.lng),
        funFact: r.fun_fact ? String(r.fun_fact) : "A real spot on the map!",
        question: String(r.question),
        options: Array.isArray(r.options) ? r.options.map(String) : [],
        correctAnswer: String(r.correct_answer),
        xpReward: Number(r.xp_reward || 50),
      });
    }

    // Fetch & cache real local OSM places once per day if none cached yet
    if (cachedDailyCount === 0 && anchors.length > 0) {
      const first = anchors[0];
      const osmSpots = await fetchNearbyRealPlacesFromOSM(
        first.lat,
        first.lng,
        first.cityLabel || "Near Home"
      );
      for (const spot of osmSpots) {
        const ins = await query<{ id: string }>(
          `INSERT INTO community_map_drops (
             circle_id, place_name, category, emoji, city_label, lat, lng,
             fun_fact, question, options, correct_answer, xp_reward, is_daily_cache, cache_date
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,true,$13)
           RETURNING id`,
          [
            circleId,
            spot.placeName,
            spot.category,
            spot.relicEmoji,
            spot.cityLabel,
            spot.lat,
            spot.lng,
            spot.funFact,
            spot.question,
            JSON.stringify(spot.options),
            spot.correctAnswer,
            spot.xpReward,
            date,
          ]
        );
        cachedDailyCount += 1;
        combined.push({
          ...spot,
          id: `dbdrop-${ins.rows[0].id}`,
          source: "local_osm",
          relicName: spot.placeName,
          title: spot.placeName,
        });
      }
    }
  } catch {
    // Table not migrated yet — gracefully fall back to curated real places below
  }

  // 2. Circle's own pinned Gold Star Landmarks become real Family Memory Drops!
  const lmRes = await query(
    `SELECT p.id, p.title, p.location_label, p.landmark_year,
            ST_Y(p.location_point) AS lat, ST_X(p.location_point) AS lng,
            u.id AS author_id, u.display_name AS author_name
       FROM posts_and_stories p
       JOIN users u ON u.id = p.author_id
      WHERE p.circle_id = $1 AND p.location_point IS NOT NULL AND p.is_pinned_landmark = true
      ORDER BY p.created_at DESC
      LIMIT 3`,
    [circleId]
  );
  for (const lm of lmRes.rows) {
    const authorDisplay = applyViewerName(
      relMap,
      String(lm.author_id),
      String(lm.author_name)
    ).displayName;
    combined.push(
      buildFamilyLandmarkDrop({
        id: String(lm.id),
        title: String(lm.title || "Family Landmark"),
        locationLabel: lm.location_label ? String(lm.location_label) : null,
        landmarkYear: lm.landmark_year ? String(lm.landmark_year) : null,
        authorName: authorDisplay,
        lat: Number(lm.lat),
        lng: Number(lm.lng),
      })
    );
  }

  // 3. Ensure at least 3 real-place drops exist using our curated nearest real landmarks
  if (combined.length < 3) {
    const curated = selectNearestRealPlaces(anchors, date, 3 - combined.length);
    for (const c of curated) {
      if (!combined.some((x) => x.placeName.toLowerCase() === c.placeName.toLowerCase())) {
        combined.push(c);
      }
    }
  }

  return combined;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const packParam = (req.nextUrl.searchParams.get("pack") || "daily") as RadarPackId;
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const date = todayUtc();
  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const [anchorsRes, claimsRes, scoresRes, radarBoardRes] = await Promise.all([
    query<{ lat: number; lng: number; city_label: string | null }>(
      `SELECT ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng, u.city_label
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1 AND u.home_point IS NOT NULL`,
      [circleId]
    ),
    query(
      `SELECT dc.drop_id, dc.relic_name, dc.user_id, u.display_name
         FROM world_drop_claims dc
         JOIN users u ON u.id = dc.user_id
        WHERE dc.circle_id = $1 AND dc.drop_date = $2`,
      [circleId, date]
    ),
    query(
      `SELECT ws.id, ws.user_id, ws.game_mode, ws.score, ws.distance_miles, ws.created_at, u.display_name
         FROM world_game_scores ws
         JOIN users u ON u.id = ws.user_id
        WHERE ws.circle_id = $1
        ORDER BY ws.created_at DESC
        LIMIT 12`,
      [circleId]
    ),
    query(
      `SELECT ws.user_id, u.display_name,
              SUM(ws.score)::int AS total_score,
              COUNT(*)::int AS rounds
         FROM world_game_scores ws
         JOIN users u ON u.id = ws.user_id
        WHERE ws.circle_id = $1 AND ws.game_mode = 'geo_radar'
          AND ws.created_at >= date_trunc('day', now())
        GROUP BY ws.user_id, u.display_name
        ORDER BY total_score DESC
        LIMIT 10`,
      [circleId]
    ),
  ]);

  const anchors = anchorsRes.rows.map((r) => ({
    lat: Number(r.lat),
    lng: Number(r.lng),
    cityLabel: r.city_label ? String(r.city_label) : null,
  }));

  const rawDrops = await loadCircleDrops(circleId, date, anchors, relMap);
  const drops = rawDrops.map((d) => {
    const claimers = claimsRes.rows.filter((c) => String(c.drop_id) === d.id);
    const claimedByMe = claimers.some((c) => String(c.user_id) === user.id);
    return {
      ...d,
      correctAnswer: claimedByMe ? d.correctAnswer : undefined,
      claimedByMe,
      claimedByNames: claimers.map(
        (c) => applyViewerName(relMap, String(c.user_id), String(c.display_name)).displayName
      ),
    };
  });

  // Build Geo-Radar target list for selected pack
  let radarTargets: Array<{
    id: string;
    clue: string;
    category: string;
    difficulty: string;
    isCustom?: boolean;
  }> = [];

  if (packParam === "family") {
    try {
      const customRes = await query(
        `SELECT id, clue FROM custom_radar_clues WHERE circle_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [circleId]
      );
      radarTargets.push(
        ...customRes.rows.map((r) => ({
          id: `custom-${r.id}`,
          clue: String(r.clue),
          category: "family",
          difficulty: "medium",
          isCustom: true,
        }))
      );
    } catch {
      // table not yet created
    }
    const lmRes = await query(
      `SELECT id, title, landmark_year, content_text
         FROM posts_and_stories
        WHERE circle_id = $1 AND location_point IS NOT NULL
        ORDER BY created_at DESC LIMIT 6`,
      [circleId]
    );
    for (const r of lmRes.rows) {
      radarTargets.push({
        id: `lm-${r.id}`,
        clue: r.content_text
          ? `Find this pinned family spot: "${String(r.content_text).slice(0, 100)}"`
          : `Find our family's pinned Gold Star landmark${r.landmark_year ? ` from ${r.landmark_year}` : ""}!`,
        category: "family",
        difficulty: "medium",
        isCustom: true,
      });
    }
  } else {
    const validPack: RadarPackId = [
      "daily",
      "us_icons",
      "parks_nature",
      "us_history",
      "sports_culture",
    ].includes(packParam)
      ? packParam
      : "daily";
    radarTargets = getDailyGeoTargets(date, 5, validPack).map((t) => ({
      id: t.id,
      clue: t.clue,
      category: t.category,
      difficulty: t.difficulty,
    }));
  }

  return NextResponse.json({
    date,
    pack: packParam,
    drops,
    radarTargets,
    radarLeaderboard: radarBoardRes.rows.map((r) => ({
      userId: String(r.user_id),
      displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
      totalScore: Number(r.total_score || 0),
      rounds: Number(r.rounds || 0),
    })),
    recentScores: scoresRes.rows.map((r) => ({
      id: String(r.id),
      gameMode: String(r.game_mode),
      score: Number(r.score || 0),
      distanceMiles: r.distance_miles !== null ? Number(r.distance_miles) : null,
      displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
      createdAt: new Date(String(r.created_at)).toISOString(),
    })),
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("claim_drop"),
    circleId: z.string().uuid(),
    dropId: z.string().max(120),
    answer: z.string().max(120),
  }),
  z.object({
    action: z.literal("create_community_drop"),
    circleId: z.string().uuid(),
    placeName: z.string().trim().min(2).max(80),
    category: z.enum(["park", "museum", "historic", "diner", "stadium", "landmark"]).default("landmark"),
    cityLabel: z.string().trim().max(80).optional(),
    address: z.string().trim().max(180).optional(),
    lat: z.number().min(-85).max(85).optional(),
    lng: z.number().min(-180).max(180).optional(),
    funFact: z.string().trim().max(240).optional(),
    question: z.string().trim().min(5).max(180),
    options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
    correctAnswer: z.string().trim().min(1).max(80),
  }),
  z.object({
    action: z.literal("geo_radar_ping"),
    circleId: z.string().uuid(),
    targetId: z.string().max(80),
    guessLat: z.number().min(-85).max(85),
    guessLng: z.number().min(-180).max(180),
  }),
  z.object({
    action: z.literal("geo_radar_hint"),
    circleId: z.string().uuid(),
    targetId: z.string().max(80),
  }),
  z.object({
    action: z.literal("geo_radar_guess"),
    circleId: z.string().uuid(),
    targetId: z.string().max(80),
    guessLat: z.number().min(-85).max(85),
    guessLng: z.number().min(-180).max(180),
    pingsUsed: z.number().int().min(0).max(5).optional(),
    usedRegionHint: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("create_radar_clue"),
    circleId: z.string().uuid(),
    name: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(80),
    region: z.string().trim().min(2).max(80),
    clue: z.string().trim().min(6).max(200),
    funFact: z.string().trim().max(220).optional(),
    lat: z.number().min(-85).max(85),
    lng: z.number().min(-180).max(180),
  }),
]);

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = actionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid world game request." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const date = todayUtc();

  if (d.action === "claim_drop") {
    const relMap = await loadViewerRelationshipMap(d.circleId, user.id);
    const anchorsRes = await query<{ lat: number; lng: number; city_label: string | null }>(
      `SELECT ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng, u.city_label
         FROM circle_memberships cm JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1 AND u.home_point IS NOT NULL`,
      [d.circleId]
    );
    const drops = await loadCircleDrops(
      d.circleId,
      date,
      anchorsRes.rows.map((r) => ({
        lat: Number(r.lat),
        lng: Number(r.lng),
        cityLabel: r.city_label ? String(r.city_label) : null,
      })),
      relMap
    );
    const drop = drops.find((x) => x.id === d.dropId);
    if (!drop) return NextResponse.json({ error: "Place drop no longer available." }, { status: 404 });

    const correct = d.answer.trim().toLowerCase() === drop.correctAnswer.trim().toLowerCase();
    if (!correct) {
      return NextResponse.json({ ok: true, correct: false, message: "Not quite — give it another shot!" });
    }

    const ins = await query(
      `INSERT INTO world_drop_claims (circle_id, user_id, drop_date, drop_id, relic_name, xp_awarded)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (circle_id, user_id, drop_date, drop_id) DO NOTHING
       RETURNING id`,
      [d.circleId, user.id, date, drop.id, drop.placeName, drop.xpReward]
    );

    let xp = null;
    if (ins.rows[0]) {
      xp = await awardXp(user.id, d.circleId, drop.xpReward, `Discovered ${drop.placeName}`);
      await touchCircleStreak(d.circleId);
    }

    return NextResponse.json({
      ok: true,
      correct: true,
      relicName: drop.placeName,
      placeName: drop.placeName,
      relicEmoji: drop.relicEmoji,
      funFact: drop.funFact,
      alreadyClaimed: !ins.rows[0],
      xp,
    });
  }

  if (d.action === "create_community_drop") {
    let lat = d.lat;
    let lng = d.lng;
    let cityLabel = d.cityLabel || "";
    if ((lat === undefined || lng === undefined) && d.address) {
      const geo = await geocodeAddress(d.address);
      if (geo) {
        lat = geo.lat;
        lng = geo.lng;
        if (!cityLabel && geo.cityLabel) cityLabel = geo.cityLabel;
      }
    }
    if (lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Tap a spot on the map or enter a real street address." },
        { status: 400 }
      );
    }
    const catMeta = DROP_CATEGORIES.find((c) => c.id === d.category) || DROP_CATEGORIES[5];
    const cleanOpts = Array.from(new Set([d.correctAnswer, ...d.options])).slice(0, 4);
    const ins = await query<{ id: string }>(
      `INSERT INTO community_map_drops (
         circle_id, created_by, place_name, category, emoji, city_label, lat, lng,
         fun_fact, question, options, correct_answer, xp_reward, is_daily_cache
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,50,false)
       RETURNING id`,
      [
        d.circleId,
        user.id,
        d.placeName,
        d.category,
        catMeta.emoji,
        cityLabel || null,
        lat,
        lng,
        d.funFact || null,
        d.question,
        JSON.stringify(cleanOpts),
        d.correctAnswer,
      ]
    );
    const xp = await awardXp(user.id, d.circleId, 35, `Planted real-place drop: ${d.placeName}`);
    await touchCircleStreak(d.circleId);
    return NextResponse.json({ ok: true, id: `dbdrop-${ins.rows[0].id}`, xp });
  }

  if (d.action === "geo_radar_ping") {
    const target = await resolveRadarTarget(d.circleId, d.targetId);
    if (!target) return NextResponse.json({ error: "Target not found." }, { status: 404 });
    const distanceMiles = haversineMiles(d.guessLat, d.guessLng, target.lat, target.lng);
    const direction = getCompassDirection(d.guessLat, d.guessLng, target.lat, target.lng);
    const heat = getHeatFeedback(distanceMiles);
    return NextResponse.json({
      ok: true,
      distanceMiles,
      direction,
      heat,
    });
  }

  if (d.action === "geo_radar_hint") {
    const target = await resolveRadarTarget(d.circleId, d.targetId);
    if (!target) return NextResponse.json({ error: "Target not found." }, { status: 404 });
    return NextResponse.json({ ok: true, region: target.region });
  }

  if (d.action === "geo_radar_guess") {
    const target = await resolveRadarTarget(d.circleId, d.targetId);
    if (!target) return NextResponse.json({ error: "Target not found." }, { status: 404 });

    const distanceMiles = haversineMiles(d.guessLat, d.guessLng, target.lat, target.lng);
    const rawScore =
      distanceMiles <= 25
        ? 1000
        : Math.max(50, Math.round(1000 * Math.exp(-distanceMiles / 900)));
    const hintPenalty = (d.usedRegionHint ? 120 : 0) + Math.min(2, d.pingsUsed || 0) * 60;
    const score = Math.max(50, rawScore - hintPenalty);
    const xpReward = distanceMiles <= 50 ? 75 : distanceMiles <= 250 ? 55 : 35;

    await query(
      `INSERT INTO world_game_scores (circle_id, user_id, game_mode, score, distance_miles, details)
       VALUES ($1,$2,'geo_radar',$3,$4,$5::jsonb)`,
      [
        d.circleId,
        user.id,
        score,
        distanceMiles,
        JSON.stringify({ targetId: target.id, targetName: target.name, pingsUsed: d.pingsUsed || 0 }),
      ]
    );

    const xp = await awardXp(user.id, d.circleId, xpReward, `Played Geo-Radar (${target.name})`);
    await touchCircleStreak(d.circleId);

    return NextResponse.json({
      ok: true,
      distanceMiles,
      score,
      target: {
        name: target.name,
        city: target.city,
        region: target.region,
        lat: target.lat,
        lng: target.lng,
        funFact: target.funFact,
      },
      xp,
    });
  }

  if (d.action === "create_radar_clue") {
    const ins = await query<{ id: string }>(
      `INSERT INTO custom_radar_clues (circle_id, created_by, name, city, region, clue, fun_fact, lat, lng)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [d.circleId, user.id, d.name, d.city, d.region, d.clue, d.funFact || null, d.lat, d.lng]
    );
    const xp = await awardXp(user.id, d.circleId, 40, `Hid a Geo-Radar clue: ${d.name}`);
    await touchCircleStreak(d.circleId);
    return NextResponse.json({ ok: true, id: `custom-${ins.rows[0].id}`, xp });
  }

  return NextResponse.json({ error: "Unsupported world game action." }, { status: 400 });
}
