import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { geocodeAddress } from "@/lib/geocode";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { findPotentialDuplicateMemorials, getRemembranceGlow } from "@/lib/memorial-match";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const mRes = await query(
    `SELECT m.*, u.display_name AS created_by_name
       FROM memorials m
       JOIN users u ON u.id = m.created_by
      WHERE m.circle_id = $1
      ORDER BY m.created_at ASC`,
    [circleId]
  );

  const ids = mRes.rows.map((r) => String(r.id));
  const itemsByMemorial = new Map<string, unknown[]>();

  if (ids.length > 0) {
    const iRes = await query(
      `SELECT oi.*, u.display_name AS placed_by_name
         FROM ofrenda_items oi
         JOIN users u ON u.id = oi.placed_by
        WHERE oi.memorial_id = ANY($1::uuid[])
        ORDER BY oi.created_at ASC`,
      [ids]
    );
    for (const r of iRes.rows) {
      const mid = String(r.memorial_id);
      if (!itemsByMemorial.has(mid)) itemsByMemorial.set(mid, []);
      itemsByMemorial.get(mid)!.push({
        id: String(r.id),
        tier: Number(r.tier || 2),
        slotIndex: Number(r.slot_index || 0),
        objectType: String(r.object_type),
        label: r.label ? String(r.label) : null,
        note: r.note ? String(r.note) : null,
        audioUrl: r.audio_url ? String(r.audio_url) : null,
        placedById: String(r.placed_by),
        placedByName: String(r.placed_by_name),
        createdAt: new Date(String(r.created_at)).toISOString(),
      });
    }
  }

  return NextResponse.json({
    memorials: mRes.rows.map((m) => ({
      id: String(m.id),
      fullName: String(m.full_name),
      maidenName: m.maiden_name ? String(m.maiden_name) : null,
      nicknames: Array.isArray(m.nicknames) ? m.nicknames.map(String) : [],
      relationshipSummary: m.relationship_summary ? String(m.relationship_summary) : null,
      birthDate: m.birth_date ? String(m.birth_date) : null,
      passingDate: m.passing_date ? String(m.passing_date) : null,
      birthYear: m.birth_year !== null ? Number(m.birth_year) : null,
      passingYear: m.passing_year !== null ? Number(m.passing_year) : null,
      bio: m.bio ? String(m.bio) : null,
      favoriteSaying: m.favorite_saying ? String(m.favorite_saying) : null,
      favoriteSong: m.favorite_song ? String(m.favorite_song) : null,
      favoriteDish: m.favorite_dish ? String(m.favorite_dish) : null,
      portraitUrl: m.portrait_url ? String(m.portrait_url) : null,
      homeAddress: m.home_address ? String(m.home_address) : null,
      lat: m.lat !== null ? Number(m.lat) : null,
      lng: m.lng !== null ? Number(m.lng) : null,
      homeCustomization: (m.home_customization as Record<string, unknown> | null) || null,
      createdBy: String(m.created_by),
      createdByName: String(m.created_by_name),
      coKeeperIds: Array.isArray(m.co_keeper_ids) ? m.co_keeper_ids.map(String) : [],
      remembranceGlow: getRemembranceGlow(
        m.birth_date ? String(m.birth_date) : null,
        m.passing_date ? String(m.passing_date) : null
      ),
      items: itemsByMemorial.get(String(m.id)) || [],
    })),
  });
}

const createSchema = z.object({
  circleId: z.string().uuid(),
  fullName: z.string().min(2).max(100),
  maidenName: z.string().max(100).optional(),
  nicknames: z.array(z.string().max(40)).max(8).optional(),
  relationshipSummary: z.string().max(100).optional(),
  birthDate: z.string().max(20).optional(),
  passingDate: z.string().max(20).optional(),
  birthYear: z.number().int().min(1800).max(2030).nullable().optional(),
  passingYear: z.number().int().min(1800).max(2030).nullable().optional(),
  bio: z.string().max(800).optional(),
  favoriteSaying: z.string().max(200).optional(),
  favoriteSong: z.string().max(120).optional(),
  favoriteDish: z.string().max(120).optional(),
  portraitUrl: z.string().max(400).nullable().optional(),
  homeAddress: z.string().max(200).optional(),
  homeCustomization: z.record(z.string(), z.unknown()).optional(),
  confirmNotDuplicate: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter at least their name." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Server-side anti-duplicate safeguard!
  if (!d.confirmNotDuplicate) {
    const existingRes = await query(
      `SELECT m.id, m.full_name, m.maiden_name, m.nicknames, m.relationship_summary,
              m.birth_year, m.passing_year, u.display_name AS created_by_name
         FROM memorials m JOIN users u ON u.id = m.created_by
        WHERE m.circle_id = $1`,
      [d.circleId]
    );
    const matches = findPotentialDuplicateMemorials(
      {
        fullName: d.fullName,
        maidenName: d.maidenName,
        nicknames: d.nicknames,
        relationshipSummary: d.relationshipSummary,
        birthYear: d.birthYear,
        passingYear: d.passingYear,
      },
      existingRes.rows.map((r) => ({
        id: String(r.id),
        fullName: String(r.full_name),
        maidenName: r.maiden_name ? String(r.maiden_name) : null,
        nicknames: Array.isArray(r.nicknames) ? r.nicknames.map(String) : [],
        relationshipSummary: r.relationship_summary ? String(r.relationship_summary) : null,
        birthYear: r.birth_year !== null ? Number(r.birth_year) : null,
        passingYear: r.passing_year !== null ? Number(r.passing_year) : null,
        createdByName: String(r.created_by_name),
      }))
    );
    if (matches.length > 0) {
      return NextResponse.json(
        {
          error: "We found a very similar loved one already in your Circle!",
          duplicates: matches,
        },
        { status: 409 }
      );
    }
  }

  let lat: number | null = null;
  let lng: number | null = null;
  if (d.homeAddress?.trim()) {
    const geo = await geocodeAddress(d.homeAddress.trim());
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }

  const ins = await query<{ id: string }>(
    `INSERT INTO memorials (
       circle_id, created_by, full_name, maiden_name, nicknames, relationship_summary,
       birth_date, passing_date, birth_year, passing_year, bio,
       favorite_saying, favorite_song, favorite_dish, portrait_url,
       home_address, lat, lng, home_customization, co_keeper_ids
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,ARRAY[$2]::uuid[])
     RETURNING id`,
    [
      d.circleId,
      user.id,
      d.fullName.trim(),
      d.maidenName?.trim() || null,
      d.nicknames?.map((n) => n.trim()).filter(Boolean) || [],
      d.relationshipSummary?.trim() || null,
      d.birthDate?.trim() || null,
      d.passingDate?.trim() || null,
      d.birthYear ?? null,
      d.passingYear ?? null,
      d.bio?.trim() || null,
      d.favoriteSaying?.trim() || null,
      d.favoriteSong?.trim() || null,
      d.favoriteDish?.trim() || null,
      d.portraitUrl || null,
      d.homeAddress?.trim() || null,
      lat,
      lng,
      JSON.stringify(d.homeCustomization || {}),
    ]
  );

  const xp = await awardXp(user.id, d.circleId, 75, `Created Memorial & Ofrenda for ${d.fullName.trim()}`);
  await touchCircleStreak(d.circleId);

  return NextResponse.json({ ok: true, id: ins.rows[0].id, xp });
}
