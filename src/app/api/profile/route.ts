import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest, mapUserRow } from "@/lib/auth";
import { query } from "@/lib/db";
import { fuzzCoordinates } from "@/lib/gamification";
import { geocodeAddress, geocodeCity } from "@/lib/geocode";
import { isTrustedAppleHost } from "@/lib/home-customizer";

const avatarConfigSchema = z.object({
  bg: z.string().max(20),
  skin: z.string().max(20),
  hairStyle: z.string().max(32),
  hairColor: z.string().max(20),
  eyes: z.string().max(32),
  mouth: z.string().max(32),
  accessory: z.string().max(32),
  facialHair: z.string().max(32),
  shirtColor: z.string().max(20),
});

const houseBlueprintSchema = z.object({
  stories: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  roofStyle: z.enum(["gable", "hip", "flat", "gambrel", "aframe"]).optional(),
  wallMaterial: z.enum(["siding", "brick", "stone", "stucco", "wood"]).optional(),
  trimColor: z.string().max(24).optional(),
  doorPosition: z.enum(["left", "center", "right"]).optional(),
  hasGarage: z.boolean().optional(),
  garageSide: z.enum(["none", "left", "right"]).optional(),
  garageDoors: z.union([z.literal(1), z.literal(2)]).optional(),
  hasPorch: z.boolean().optional(),
  hasChimney: z.boolean().optional(),
  hasShutters: z.boolean().optional(),
  shutterColor: z.string().max(24).optional(),
  windowCount: z.number().int().min(2).max(6).optional(),
  rotationDeg: z.number().min(0).max(360).optional(),
  aiSummary: z.string().max(180).optional(),
});

const anthemTrackSchema = z.object({
  trackId: z.number().int().positive().optional(),
  title: z.string().min(1).max(90),
  artist: z.string().min(1).max(80),
  artworkUrl: z.string().url().max(400).nullable().optional(),
  previewUrl: z
    .string()
    .url()
    .max(600)
    .refine((u) => isTrustedAppleHost(u), {
      message: "Audio preview must be from a trusted Apple Music/iTunes host.",
    }),
  trackUrl: z.string().url().max(400).nullable().optional(),
});

const homeCustomizationSchema = z.object({
  houseStyle: z.enum(["craftsman", "cottage", "villa", "cabin", "townhouse", "bungalow", "treehouse"]).optional(),
  wallColor: z.string().max(24).optional(),
  roofColor: z.string().max(24).optional(),
  doorColor: z.string().max(24).optional(),
  skyMood: z.enum(["sunset", "daylight", "midnight", "snow"]).optional(),
  vehicle: z.enum(["pickup", "sports", "suv", "van", "convertible", "none"]).optional(),
  yardItems: z.array(z.string().max(24)).max(4).optional(),
  nickname: z.string().max(50).optional(),
  statusBanner: z.string().max(100).optional(),
  anthem: z.string().max(90).optional(),
  anthemTrack: anthemTrackSchema.nullable().optional(),
  bio: z.string().max(260).optional(),
  cardTheme: z.enum(["hearth", "vice", "arcade", "forest", "midnight"]).optional(),
  housePhotoUrl: z.string().max(400).nullable().optional(),
  blueprint: houseBlueprintSchema.optional(),
});

const patchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  cityLabel: z.string().max(120).optional(),
  homeAddress: z.string().max(220).nullable().optional(),
  useExactPin: z.boolean().optional(),
  sharedHomeHostId: z.string().uuid().nullable().optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
  avatarUrl: z.string().max(400).nullable().optional(),
  avatarConfig: avatarConfigSchema.nullable().optional(),
  homeCustomization: homeCustomizationSchema.optional(),
  activeTitle: z.string().max(80).optional(),
  isSeniorVip: z.boolean().optional(),
  accessibilityPrefs: z
    .object({
      largeText: z.boolean().optional(),
      audioHints: z.boolean().optional(),
      highContrast: z.boolean().optional(),
      pushMuted: z.boolean().optional(),
      pushSnoozedUntil: z.string().max(40).nullable().optional(),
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

    const effectiveExact =
      d.useExactPin !== undefined ? d.useExactPin : user.useExactPin ?? true;

    let resolvedCoords: { lat: number; lng: number } | null = null;
    let derivedCityLabel: string | null = null;
    let addressMatchType: "exact" | "city" | "none" = "none";

    if (d.lat !== undefined && d.lng !== undefined) {
      resolvedCoords = effectiveExact
        ? { lat: d.lat, lng: d.lng }
        : fuzzCoordinates(d.lat, d.lng, user.email);
      addressMatchType = effectiveExact ? "exact" : "city";
    } else if (d.homeAddress !== undefined && d.homeAddress && d.homeAddress.trim().length > 0) {
      const geo = await geocodeAddress(d.homeAddress.trim());
      if (geo) {
        resolvedCoords = effectiveExact
          ? { lat: geo.lat, lng: geo.lng }
          : fuzzCoordinates(geo.lat, geo.lng, user.email);
        derivedCityLabel = geo.cityLabel;
        addressMatchType = geo.exactMatch && effectiveExact ? "exact" : "city";
      }
    } else if (d.cityLabel !== undefined && d.cityLabel.trim().length > 0) {
      const geo = await geocodeCity(d.cityLabel.trim());
      if (geo) {
        resolvedCoords = fuzzCoordinates(geo.lat, geo.lng, user.email);
        addressMatchType = "city";
      }
    }

    const updateAvatarUrl = d.avatarUrl !== undefined;
    const updateAvatarConfig = d.avatarConfig !== undefined;
    const updateHomeAddress = d.homeAddress !== undefined;
    const updateHomeCust = d.homeCustomization !== undefined;
    const updateSharedHost = d.sharedHomeHostId !== undefined;

    // Validate shared household link (must share an approved Circle, resolve transitive links to root host)
    let nextSharedHostId: string | null = user.sharedHomeHostId ?? null;
    if (updateSharedHost) {
      if (d.sharedHomeHostId === null) {
        nextSharedHostId = null;
      } else {
        if (d.sharedHomeHostId === user.id) {
          return NextResponse.json({ error: "Cannot link a house to yourself." }, { status: 400 });
        }
        const sharedCheck = await query<{ shared_home_host_id: string | null }>(
          `SELECT tu.shared_home_host_id
             FROM users tu
             JOIN circle_memberships cm_t ON cm_t.user_id = tu.id AND COALESCE(cm_t.status, 'approved') = 'approved'
             JOIN circle_memberships cm_u ON cm_u.circle_id = cm_t.circle_id AND cm_u.user_id = $1 AND COALESCE(cm_u.status, 'approved') = 'approved'
            WHERE tu.id = $2
            LIMIT 1`,
          [user.id, d.sharedHomeHostId]
        );
        if (!sharedCheck.rows[0]) {
          return NextResponse.json(
            { error: "That person must be in your family Circle to share a house." },
            { status: 403 }
          );
        }
        const rootHost = sharedCheck.rows[0].shared_home_host_id
          ? String(sharedCheck.rows[0].shared_home_host_id)
          : d.sharedHomeHostId ?? null;
        nextSharedHostId = rootHost === user.id ? null : rootHost;
      }
    }

    // Co-editing: if this user lives in a shared house and didn't just detach, edits apply to the host's house!
    const homeOwnerId = nextSharedHostId || user.id;
    let baseHomeCust = user.homeCustomization || {};
    if (homeOwnerId !== user.id && updateHomeCust) {
      const hostRes = await query<{ home_customization: Record<string, unknown> | null }>(
        "SELECT home_customization FROM users WHERE id = $1 LIMIT 1",
        [homeOwnerId]
      );
      baseHomeCust = (hostRes.rows[0]?.home_customization as typeof baseHomeCust) || {};
    }

    const mergedHomeCust = updateHomeCust
      ? {
          ...baseHomeCust,
          ...d.homeCustomization,
          ...(d.homeCustomization?.blueprint
            ? {
                blueprint: {
                  ...((baseHomeCust as { blueprint?: Record<string, unknown> }).blueprint || {}),
                  ...d.homeCustomization.blueprint,
                },
              }
            : {}),
        }
      : null;

    const finalCityLabel =
      d.cityLabel !== undefined
        ? d.cityLabel.trim() || derivedCityLabel || null
        : derivedCityLabel || null;

    // Update personal user fields (name, title, accessibility, avatar, shared link)
    await query(
      `UPDATE users
          SET display_name = COALESCE($2, display_name),
              active_title = $3,
              is_senior_vip = COALESCE($4, is_senior_vip),
              accessibility_prefs = $5::jsonb,
              avatar_url = CASE WHEN $6::boolean THEN $7 ELSE avatar_url END,
              avatar_config = CASE WHEN $8::boolean THEN $9::jsonb ELSE avatar_config END,
              shared_home_host_id = CASE WHEN $10::boolean THEN $11::uuid ELSE shared_home_host_id END,
              last_active_at = now()
        WHERE id = $1`,
      [
        user.id,
        d.displayName?.trim() ?? null,
        nextTitle,
        d.isSeniorVip ?? null,
        JSON.stringify(nextPrefs),
        updateAvatarUrl,
        d.avatarUrl ?? null,
        updateAvatarConfig,
        d.avatarConfig ? JSON.stringify(d.avatarConfig) : null,
        updateSharedHost,
        nextSharedHostId,
      ]
    );

    // Update home location/customization on the effective home owner (self OR shared household host!)
    const hasHomeFieldUpdate =
      resolvedCoords !== null ||
      finalCityLabel !== null ||
      updateHomeAddress ||
      d.useExactPin !== undefined ||
      updateHomeCust;

    if (hasHomeFieldUpdate) {
      await query(
        `UPDATE users
            SET city_label = COALESCE($2, city_label),
                home_point = CASE
                  WHEN $3::double precision IS NOT NULL AND $4::double precision IS NOT NULL
                  THEN ST_SetSRID(ST_MakePoint($3, $4), 4326)
                  ELSE home_point
                END,
                home_address = CASE WHEN $5::boolean THEN $6 ELSE home_address END,
                use_exact_pin = COALESCE($7::boolean, use_exact_pin),
                home_customization = CASE WHEN $8::boolean THEN $9::jsonb ELSE home_customization END
          WHERE id = $1`,
        [
          homeOwnerId,
          finalCityLabel,
          resolvedCoords?.lng ?? null,
          resolvedCoords?.lat ?? null,
          updateHomeAddress,
          d.homeAddress ? d.homeAddress.trim() : null,
          d.useExactPin ?? null,
          updateHomeCust,
          mergedHomeCust ? JSON.stringify(mergedHomeCust) : null,
        ]
      );
    }

    const updated = await query(
      `SELECT id, display_name, email, phone, avatar_url, avatar_config, city_label,
              home_address, use_exact_pin, shared_home_host_id, home_customization,
              ST_Y(home_point) AS lat, ST_X(home_point) AS lng,
              xp, daily_streak, active_title, unlocked_titles, is_senior_vip,
              accessibility_prefs, last_active_at
         FROM users WHERE id = $1`,
      [user.id]
    );

    return NextResponse.json({
      ok: true,
      addressMatchType,
      user: mapUserRow(updated.rows[0]),
    });
  } catch (err) {
    console.error("profile patch error:", err);
    return NextResponse.json({ error: "Failed to save profile." }, { status: 500 });
  }
}
