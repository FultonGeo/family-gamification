import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest, mapUserRow } from "@/lib/auth";
import { query } from "@/lib/db";
import { fuzzCoordinates } from "@/lib/gamification";

const patchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  cityLabel: z.string().max(120).optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
  activeTitle: z.string().max(80).optional(),
  isSeniorVip: z.boolean().optional(),
  accessibilityPrefs: z
    .object({
      largeText: z.boolean().optional(),
      audioHints: z.boolean().optional(),
      highContrast: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  try {
    const json = await req.json();
    const parsed = patchSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid profile updates." }, { status: 400 });
    }

    const d = parsed.data;
    const nextPrefs = {
      ...user.accessibilityPrefs,
      ...(d.accessibilityPrefs || {}),
    };

    const nextTitle =
      d.activeTitle && user.unlockedTitles.includes(d.activeTitle)
        ? d.activeTitle
        : user.activeTitle;

    if (d.lat !== undefined && d.lng !== undefined) {
      const fuzzed = fuzzCoordinates(d.lat, d.lng, user.email);
      await query(
        `UPDATE users
            SET display_name = COALESCE($2, display_name),
                city_label = COALESCE($3, city_label),
                home_point = ST_SetSRID(ST_MakePoint($4, $5), 4326),
                active_title = $6,
                is_senior_vip = COALESCE($7, is_senior_vip),
                accessibility_prefs = $8::jsonb,
                last_active_at = now()
          WHERE id = $1`,
        [
          user.id,
          d.displayName ?? null,
          d.cityLabel ?? null,
          fuzzed.lng,
          fuzzed.lat,
          nextTitle,
          d.isSeniorVip ?? null,
          JSON.stringify(nextPrefs),
        ]
      );
    } else {
      await query(
        `UPDATE users
            SET display_name = COALESCE($2, display_name),
                city_label = COALESCE($3, city_label),
                active_title = $4,
                is_senior_vip = COALESCE($5, is_senior_vip),
                accessibility_prefs = $6::jsonb,
                last_active_at = now()
          WHERE id = $1`,
        [
          user.id,
          d.displayName ?? null,
          d.cityLabel ?? null,
          nextTitle,
          d.isSeniorVip ?? null,
          JSON.stringify(nextPrefs),
        ]
      );
    }

    const updated = await query(
      `SELECT id, display_name, email, phone, avatar_url, city_label,
              ST_Y(home_point) AS lat, ST_X(home_point) AS lng,
              xp, active_title, unlocked_titles, is_senior_vip,
              accessibility_prefs, last_active_at
         FROM users WHERE id = $1`,
      [user.id]
    );

    return NextResponse.json({ ok: true, user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    console.error("profile patch error:", err);
    return NextResponse.json({ error: "Failed to save profile." }, { status: 500 });
  }
}
