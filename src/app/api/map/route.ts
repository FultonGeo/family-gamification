import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { geocodeAddress, geocodeCity } from "@/lib/geocode";
import { fuzzCoordinates } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { loadCircleSettings } from "@/lib/circle-settings-server";
import { ensureScheduledQuests } from "@/lib/quest-scheduler";
import {
  computeDeterministicQuestCoords,
  type MapQuestMarker,
} from "@/lib/map-quests";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) {
    return NextResponse.json({ error: "circleId is required" }, { status: 400 });
  }

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [relMap, circleSettings] = await Promise.all([
    loadViewerRelationshipMap(circleId, user.id),
    loadCircleSettings(circleId),
  ]);

  // Keep fresh weekly & every-other-day missions active on the map
  await ensureScheduledQuests(circleId).catch(() => {});

  const [membersRes, landmarksRes, questsRes] = await Promise.all([
    query(
      `SELECT u.id AS user_id, u.display_name, u.email, u.avatar_url, u.avatar_config,
              u.city_label, u.home_address, u.use_exact_pin, u.shared_home_host_id, u.home_customization,
              u.active_title, u.is_senior_vip, u.xp,
              u.last_active_at, ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng,
              cm.relationship_label, cm.role
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1`,
      [circleId]
    ),
    query(
      `SELECT p.id, p.title, p.content_text, p.audio_url, p.media_urls,
              ST_Y(p.location_point) AS lat, ST_X(p.location_point) AS lng,
              p.location_label, p.landmark_year, p.created_at,
              u.id AS author_id, u.display_name AS author_name,
              u.avatar_url AS author_avatar_url, u.avatar_config AS author_avatar_config,
              u.is_senior_vip,
              COALESCE(cm.relationship_label, 'Family') AS author_relationship
         FROM posts_and_stories p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN circle_memberships cm
           ON cm.circle_id = p.circle_id AND cm.user_id = p.author_id
        WHERE p.circle_id = $1
          AND p.location_point IS NOT NULL
        ORDER BY p.is_pinned_landmark DESC, p.created_at DESC`,
      [circleId]
    ),
    query(
      `SELECT q.id, q.quest_type, q.game_type, q.title, q.prompt_text,
              q.xp_reward, q.target_user_id, q.metadata,
              tu.display_name AS target_user_name,
              (SELECT count(*)::int FROM quest_submissions s WHERE s.quest_id = q.id) AS submission_count,
              EXISTS(
                SELECT 1 FROM quest_submissions s2
                 WHERE s2.quest_id = q.id AND s2.user_id = $2
              ) AS has_submitted
         FROM quests q
         LEFT JOIN users tu ON tu.id = q.target_user_id
        WHERE q.circle_id = $1 AND q.status = 'active'
        ORDER BY CASE q.quest_type WHEN 'bounty' THEN 0 WHEN 'main' THEN 1 ELSE 2 END,
                 q.created_at DESC
        LIMIT 12`,
      [circleId, user.id]
    ),
  ]);

  // Auto-backfill missing home_point coordinates for members who already saved a cityLabel
  const rawMembers = await Promise.all(
    membersRes.rows.map(async (m) => {
      const lastActive = new Date(String(m.last_active_at));
      const cityLabel = m.city_label ? String(m.city_label) : null;
      const homeAddress = m.home_address ? String(m.home_address) : null;
      const useExactPin = circleSettings.allowExactHomePins
        ? m.use_exact_pin !== undefined
          ? Boolean(m.use_exact_pin)
          : true
        : false;
      const sharedHomeHostId = m.shared_home_host_id ? String(m.shared_home_host_id) : null;
      let lat = m.lat !== null && m.lat !== undefined ? Number(m.lat) : null;
      let lng = m.lng !== null && m.lng !== undefined ? Number(m.lng) : null;

      if (!circleSettings.allowExactHomePins && lat !== null && lng !== null) {
        const fuzzed = fuzzCoordinates(lat, lng, String(m.email || m.user_id));
        lat = fuzzed.lat;
        lng = fuzzed.lng;
      }

      if (!sharedHomeHostId && (lat === null || lng === null) && homeAddress) {
        const geo = await geocodeAddress(homeAddress);
        if (geo) {
          const finalPt = useExactPin
            ? { lat: geo.lat, lng: geo.lng }
            : fuzzCoordinates(geo.lat, geo.lng, String(m.email || m.user_id));
          lat = finalPt.lat;
          lng = finalPt.lng;
          await query(
            "UPDATE users SET home_point = ST_SetSRID(ST_MakePoint($2, $3), 4326) WHERE id = $1 AND home_point IS NULL",
            [String(m.user_id), finalPt.lng, finalPt.lat]
          ).catch(() => {});
        }
      } else if (!sharedHomeHostId && (lat === null || lng === null) && cityLabel) {
        const geo = await geocodeCity(cityLabel);
        if (geo) {
          const fuzzed = fuzzCoordinates(geo.lat, geo.lng, String(m.email || m.user_id));
          lat = fuzzed.lat;
          lng = fuzzed.lng;
          await query(
            "UPDATE users SET home_point = ST_SetSRID(ST_MakePoint($2, $3), 4326) WHERE id = $1 AND home_point IS NULL",
            [String(m.user_id), fuzzed.lng, fuzzed.lat]
          ).catch(() => {});
        }
      }

      const resolved = applyViewerName(
        relMap,
        String(m.user_id),
        String(m.display_name),
        String(m.relationship_label)
      );

      return {
        userId: String(m.user_id),
        displayName: resolved.displayName,
        realDisplayName: resolved.realDisplayName,
        myRelationship: resolved.myRelationship,
        myCustomName: resolved.myCustomName,
        email: String(m.email || ""),
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        avatarConfig: (m.avatar_config as Record<string, string> | null) || null,
        cityLabel,
        homeAddress: circleSettings.allowExactHomePins ? homeAddress : null,
        useExactPin,
        sharedHomeHostId,
        homeCustomization: (m.home_customization as Record<string, unknown> | null) || null,
        xp: Number(m.xp || 0),
        activeTitle: String(m.active_title || "Family Explorer"),
        isSeniorVip: Boolean(m.is_senior_vip),
        relationshipLabel: resolved.relationshipLabel,
        role: String(m.role),
        lat,
        lng,
        lastActiveAt: lastActive.toISOString(),
        isRecentlyActive: Date.now() - lastActive.getTime() < 48 * 3600 * 1000,
      };
    })
  );

  // Inherit shared household host's home address, coordinates & 3D customization
  const byId = new Map(rawMembers.map((m) => [m.userId, m]));
  const members = rawMembers.map((m) => {
    if (!m.sharedHomeHostId) return m;
    const host = byId.get(m.sharedHomeHostId);
    if (!host) return m;
    return {
      ...m,
      lat: host.lat,
      lng: host.lng,
      homeAddress: host.homeAddress,
      cityLabel: host.cityLabel || m.cityLabel,
      useExactPin: host.useExactPin,
      homeCustomization: host.homeCustomization,
    };
  });

  const landmarks = landmarksRes.rows.map((l) => {
    const resolvedAuthor = applyViewerName(
      relMap,
      String(l.author_id),
      String(l.author_name),
      String(l.author_relationship)
    );
    return {
      id: String(l.id),
      title: String(l.title || "Family Memory Pin"),
      contentText: l.content_text ? String(l.content_text) : null,
      audioUrl: l.audio_url ? String(l.audio_url) : null,
      mediaUrls: Array.isArray(l.media_urls) ? l.media_urls.map(String) : [],
      lat: Number(l.lat),
      lng: Number(l.lng),
      locationLabel: l.location_label ? String(l.location_label) : null,
      landmarkYear: l.landmark_year ? String(l.landmark_year) : null,
      authorId: String(l.author_id),
      authorName: resolvedAuthor.displayName,
      authorAvatarUrl: l.author_avatar_url ? String(l.author_avatar_url) : null,
      authorAvatarConfig: (l.author_avatar_config as Record<string, string> | null) || null,
      authorRelationship: resolvedAuthor.relationshipLabel,
      isSeniorVip: Boolean(l.is_senior_vip),
      createdAt: new Date(String(l.created_at)).toISOString(),
    };
  });

  // Cooperative "Light Up the Map" unique lit cities — only count members with actual coordinates!
  const litCities = new Set<string>();
  let pinnedMembersCount = 0;
  for (const m of members) {
    if (m.lat !== null && m.lng !== null) {
      pinnedMembersCount += 1;
      if (m.cityLabel) litCities.add(m.cityLabel.toLowerCase().trim());
      else litCities.add(`${m.lat.toFixed(1)},${m.lng.toFixed(1)}`);
    }
  }
  for (const l of landmarks) {
    if (l.locationLabel) litCities.add(l.locationLabel.toLowerCase().trim());
    else litCities.add(`${l.lat.toFixed(1)},${l.lng.toFixed(1)}`);
  }

  const pinnedAnchors = members
    .filter((m) => m.lat !== null && m.lng !== null)
    .map((m) => ({ userId: m.userId, lat: m.lat!, lng: m.lng! }));

  const mapQuests: MapQuestMarker[] = circleSettings.enableMapMissions
    ? questsRes.rows.map((q, idx) => {
        const meta = (q.metadata || {}) as Record<string, unknown>;
        const rawLat = Number(meta.mapLat);
        const rawLng = Number(meta.mapLng);
        const targetUserId = q.target_user_id ? String(q.target_user_id) : null;
        const coords =
          Number.isFinite(rawLat) &&
          Number.isFinite(rawLng) &&
          rawLat >= -85 &&
          rawLat <= 85 &&
          rawLng >= -180 &&
          rawLng <= 180
            ? { lat: rawLat, lng: rawLng }
            : computeDeterministicQuestCoords(
                String(q.id),
                idx,
                pinnedAnchors,
                targetUserId
              );

        const targetUserName =
          targetUserId && q.target_user_name
            ? applyViewerName(relMap, targetUserId, String(q.target_user_name))
                .displayName
            : null;

        return {
          id: String(q.id),
          questType: String(q.quest_type || "side"),
          gameType: String(q.game_type || "pass_the_story"),
          title: String(q.title || "Family Mission"),
          promptText: String(q.prompt_text || ""),
          xpReward: Number(q.xp_reward || 50),
          targetUserName,
          submissionCount: Number(q.submission_count || 0),
          hasSubmitted: Boolean(q.has_submitted),
          lat: coords.lat,
          lng: coords.lng,
          locationLabel:
            typeof meta.locationLabel === "string" && meta.locationLabel.trim()
              ? meta.locationLabel.trim()
              : null,
        };
      })
    : [];

  return NextResponse.json({
    members,
    landmarks,
    mapQuests,
    litCitiesCount: litCities.size,
    pinnedMembersCount,
  });
}
