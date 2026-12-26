import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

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

  const membersRes = await query(
    `SELECT u.id AS user_id, u.display_name, u.city_label, u.active_title, u.is_senior_vip,
            u.last_active_at, ST_Y(u.home_point) AS lat, ST_X(u.home_point) AS lng,
            cm.relationship_label, cm.role
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1`,
    [circleId]
  );

  const landmarksRes = await query(
    `SELECT p.id, p.title, p.content_text, p.audio_url, p.media_urls,
            ST_Y(p.location_point) AS lat, ST_X(p.location_point) AS lng,
            p.location_label, p.landmark_year, p.created_at,
            u.id AS author_id, u.display_name AS author_name, u.is_senior_vip,
            COALESCE(cm.relationship_label, 'Family') AS author_relationship
       FROM posts_and_stories p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN circle_memberships cm
         ON cm.circle_id = p.circle_id AND cm.user_id = p.author_id
      WHERE p.circle_id = $1
        AND p.location_point IS NOT NULL
      ORDER BY p.is_pinned_landmark DESC, p.created_at DESC`,
    [circleId]
  );

  const members = membersRes.rows.map((m) => {
    const lastActive = new Date(String(m.last_active_at));
    return {
      userId: String(m.user_id),
      displayName: String(m.display_name),
      cityLabel: m.city_label ? String(m.city_label) : null,
      activeTitle: String(m.active_title || "Family Explorer"),
      isSeniorVip: Boolean(m.is_senior_vip),
      relationshipLabel: String(m.relationship_label),
      role: String(m.role),
      lat: m.lat !== null && m.lat !== undefined ? Number(m.lat) : null,
      lng: m.lng !== null && m.lng !== undefined ? Number(m.lng) : null,
      lastActiveAt: lastActive.toISOString(),
      isRecentlyActive: Date.now() - lastActive.getTime() < 48 * 3600 * 1000,
    };
  });

  const landmarks = landmarksRes.rows.map((l) => ({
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
    authorName: String(l.author_name),
    authorRelationship: String(l.author_relationship),
    isSeniorVip: Boolean(l.is_senior_vip),
    createdAt: new Date(String(l.created_at)).toISOString(),
  }));

  // Cooperative "Light Up the Map" unique lit cities calculation
  const litCities = new Set<string>();
  for (const m of members) {
    if (m.cityLabel) litCities.add(m.cityLabel.toLowerCase().trim());
  }
  for (const l of landmarks) {
    if (l.locationLabel) litCities.add(l.locationLabel.toLowerCase().trim());
  }

  return NextResponse.json({
    members,
    landmarks,
    litCitiesCount: litCities.size,
  });
}
