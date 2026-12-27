import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleHost, assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { geocodeAddress } from "@/lib/geocode";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const res = await query(
    `SELECT cs.*, u.display_name AS creator_name,
            (SELECT count(*)::int FROM care_wishes cw WHERE cw.spot_id = cs.id) AS wish_count,
            (SELECT count(*)::int FROM care_wishes cw WHERE cw.spot_id = cs.id AND cw.audio_url IS NOT NULL) AS voice_wish_count
       FROM care_spots cs
       JOIN users u ON u.id = cs.created_by
      WHERE cs.circle_id = $1
        AND cs.is_closed = false
        AND cs.expires_at > now()
        AND (
          cs.created_by = $2
          OR cs.visibility_scope = 'circle'
          OR (cs.visibility_scope = 'people' AND $2 = ANY(cs.target_user_ids))
          OR (cs.visibility_scope = 'group' AND EXISTS (
                SELECT 1 FROM circle_group_members gm
                 WHERE gm.group_id = cs.target_group_id AND gm.user_id = $2
             ))
        )
      ORDER BY cs.created_at DESC`,
    [circleId, user.id]
  );

  return NextResponse.json({
    spots: res.rows.map((r) => ({
      id: String(r.id),
      honoreeName: String(r.honoree_name),
      spotKind: String(r.spot_kind),
      title: String(r.title),
      placeLabel: r.place_label ? String(r.place_label) : null,
      privateNote: r.private_note ? String(r.private_note) : null,
      lat: Number(r.lat),
      lng: Number(r.lng),
      visibilityScope: String(r.visibility_scope || "circle"),
      targetGroupId: r.target_group_id ? String(r.target_group_id) : null,
      targetUserIds: Array.isArray(r.target_user_ids) ? r.target_user_ids.map(String) : [],
      expiresAt: new Date(String(r.expires_at)).toISOString(),
      isClosed: Boolean(r.is_closed),
      createdBy: String(r.created_by),
      creatorName: applyViewerName(relMap, String(r.created_by), String(r.creator_name)).displayName,
      wishCount: Number(r.wish_count || 0),
      voiceWishCount: Number(r.voice_wish_count || 0),
    })),
  });
}

const createSchema = z.object({
  circleId: z.string().uuid(),
  honoreeName: z.string().min(1).max(80),
  spotKind: z.enum(["hospital", "recovery", "vacation", "milestone", "reunion"]).default("hospital"),
  title: z.string().min(2).max(100),
  placeLabel: z.string().max(120).optional(),
  privateNote: z.string().max(300).optional(),
  address: z.string().max(200).optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
  expiresInDays: z.number().int().min(1).max(60).default(7),
  visibilityScope: z.enum(["circle", "group", "people"]).default("circle"),
  targetGroupId: z.string().uuid().nullable().optional(),
  targetUserIds: z.array(z.string().uuid()).max(40).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Please complete the Care Spot details." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let lat = d.lat;
  let lng = d.lng;
  if ((lat === undefined || lng === undefined) && d.address?.trim()) {
    const geo = await geocodeAddress(d.address.trim());
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }
  if (lat === undefined || lng === undefined) {
    return NextResponse.json(
      { error: "Enter a hospital/place address OR tap the map to place the pin." },
      { status: 400 }
    );
  }

  const expiresAt = new Date(Date.now() + d.expiresInDays * 86400000);
  const tUsers = d.visibilityScope === "people" ? Array.from(new Set(d.targetUserIds || [])) : [];

  const ins = await query<{ id: string }>(
    `INSERT INTO care_spots (
       circle_id, created_by, honoree_name, spot_kind, title, place_label, private_note,
       lat, lng, visibility_scope, target_group_id, target_user_ids, expires_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid[],$13)
     RETURNING id`,
    [
      d.circleId,
      user.id,
      d.honoreeName.trim(),
      d.spotKind,
      d.title.trim(),
      d.placeLabel?.trim() || d.address?.trim() || null,
      d.privateNote?.trim() || null,
      lat,
      lng,
      d.visibilityScope,
      d.visibilityScope === "group" ? d.targetGroupId || null : null,
      tUsers,
      expiresAt,
    ]
  );

  const xp = await awardXp(user.id, d.circleId, 40, `Added Care Spot for ${d.honoreeName.trim()}`);
  await touchCircleStreak(d.circleId);

  return NextResponse.json({ ok: true, id: ins.rows[0].id, xp });
}

const patchSchema = z.object({
  id: z.string().uuid(),
  isClosed: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const spotRes = await query<{ circle_id: string; created_by: string }>(
    "SELECT circle_id, created_by FROM care_spots WHERE id = $1 LIMIT 1",
    [parsed.data.id]
  );
  const spot = spotRes.rows[0];
  if (!spot) return NextResponse.json({ error: "Spot not found." }, { status: 404 });

  const isHost = await assertCircleHost(user.id, spot.circle_id);
  if (spot.created_by !== user.id && !isHost) {
    return NextResponse.json({ error: "Only the creator or host can close this spot." }, { status: 403 });
  }

  await query("UPDATE care_spots SET is_closed = $2 WHERE id = $1", [
    parsed.data.id,
    parsed.data.isClosed,
  ]);
  return NextResponse.json({ ok: true });
}
