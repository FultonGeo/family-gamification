import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  DEFAULT_HOME_CUSTOMIZATION,
  isValidHexColor,
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
  YARD_ITEMS,
  type HomeCustomization,
  type HouseStyle,
} from "@/lib/home-customizer";
import { readMediaObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  circleId: z.string().uuid().optional(),
  photoUrl: z.string().max(400).optional(),
  imageBase64: z.string().max(6_000_000).optional(),
  mimeType: z.string().max(40).optional(),
  useStreetView: z.boolean().optional(),
  lat: z.number().min(-85).max(85).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const ALLOWED_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

function stripCodeFences(raw: string): string {
  const t = raw.trim();
  if (t.startsWith("```")) {
    return t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  return t;
}

const VALID_STYLES = new Set([
  "craftsman",
  "cottage",
  "villa",
  "cabin",
  "townhouse",
  "bungalow",
  "treehouse",
]);
const VALID_VEHICLES = new Set(["suv", "sports", "pickup", "convertible", "van", "none"]);
const VALID_YARD = new Set(YARD_ITEMS.map((y) => y.id));

const ANALYZE_PROMPT = `You are an architectural analyzer for a family 3D map app.
Examine this exterior house photo or Street View image and extract the closest stylized 3D house blueprint.
Return ONLY valid JSON with these exact keys:
{
  "houseStyle": "craftsman" | "cottage" | "villa" | "cabin" | "townhouse" | "bungalow" | "treehouse",
  "wallColor": "#RRGGBB hex matching the dominant exterior wall/siding/brick color",
  "roofColor": "#RRGGBB hex matching the roof shingles/metal/tile",
  "doorColor": "#RRGGBB hex matching the front door (or tasteful complementary color if hidden)",
  "trimColor": "#RRGGBB hex matching window/fascia trim",
  "shutterColor": "#RRGGBB hex matching shutters if visible (else #1F2937)",
  "stories": 1 | 2 | 3,
  "roofStyle": "gable" | "hip" | "flat" | "gambrel" | "aframe",
  "wallMaterial": "siding" | "brick" | "stone" | "stucco" | "wood",
  "doorPosition": "left" | "center" | "right",
  "hasGarage": boolean,
  "garageSide": "none" | "left" | "right",
  "garageDoors": 1 | 2,
  "hasPorch": boolean,
  "hasChimney": boolean,
  "hasShutters": boolean,
  "windowCount": integer between 2 and 6,
  "vehicle": "suv" | "sports" | "pickup" | "convertible" | "van" | "none",
  "yardItems": array of up to 4 ids from ["palm","pine","firepit","hoop","doghouse","swing","lights","stroller","flag","gnome"],
  "aiSummary": "1 concise friendly sentence describing the matched house (max 150 chars)"
}
Keep hex colors realistic and bright enough to read clearly on a dark purple night map.`;

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const d = parsed.data;

  let imgBuffer: Buffer | null = null;
  let mimeType = "image/jpeg";
  let detectedBearingDeg: number | null = null;

  // Mode A: Auto Google Street View (when GOOGLE_MAPS_API_KEY is configured)
  if (d.useStreetView) {
    const lat = d.lat ?? user.lat;
    const lng = d.lng ?? user.lng;
    if (lat === null || lat === undefined || lng === null || lng === undefined) {
      return NextResponse.json(
        { error: "Save your street address in the Address tab first!" },
        { status: 400 }
      );
    }
    const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
    const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!mapsKey) {
      return NextResponse.json({
        ok: false,
        needsPhotoUpload: true,
        streetViewUrl,
        message:
          "Auto Street View fetch needs a Google Maps API key — tap Open Street View to snap a quick screenshot or upload any exterior photo of your house!",
      });
    }
    try {
      const svRes = await fetch(
        `https://maps.googleapis.com/maps/api/streetview?size=640x480&location=${encodeURIComponent(
          `${lat},${lng}`
        )}&fov=80&pitch=5&key=${encodeURIComponent(mapsKey)}`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!svRes.ok) {
        return NextResponse.json({
          ok: false,
          needsPhotoUpload: true,
          streetViewUrl,
          message:
            "Street View image couldn't be fetched for this spot. Upload a photo or Street View screenshot instead!",
        });
      }
      imgBuffer = Buffer.from(await svRes.arrayBuffer());
      mimeType = "image/jpeg";

      // Auto-detect compass direction from house toward the Street View camera!
      try {
        const metaRes = await fetch(
          `https://maps.googleapis.com/maps/api/streetview/metadata?location=${encodeURIComponent(
            `${lat},${lng}`
          )}&key=${encodeURIComponent(mapsKey)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as {
            status?: string;
            location?: { lat?: number; lng?: number };
          };
          const svLat = meta.location?.lat;
          const svLng = meta.location?.lng;
          if (
            meta.status === "OK" &&
            typeof svLat === "number" &&
            typeof svLng === "number" &&
            (Math.abs(svLat - lat) > 0.00001 || Math.abs(svLng - lng) > 0.00001)
          ) {
            const toRad = (deg: number) => (deg * Math.PI) / 180;
            const dLng = toRad(svLng - lng);
            const phi1 = toRad(lat);
            const phi2 = toRad(svLat);
            const y = Math.sin(dLng) * Math.cos(phi2);
            const x =
              Math.cos(phi1) * Math.sin(phi2) -
              Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng);
            detectedBearingDeg = ((Math.round((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360;
          }
        }
      } catch {
        // Optional hint — ignore metadata failure
      }
    } catch {
      return NextResponse.json({
        ok: false,
        needsPhotoUpload: true,
        streetViewUrl,
        message:
          "Timed out fetching Street View. Upload a photo or Street View screenshot instead!",
      });
    }
  }
  // Mode B: Direct base64 photo/screenshot from browser
  else if (d.imageBase64) {
    const cleanMime = (d.mimeType || "image/jpeg").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_MIMES.has(cleanMime)) {
      return NextResponse.json(
        { error: "Please upload a JPEG, PNG, or WebP house photo." },
        { status: 400 }
      );
    }
    const rawB64 = d.imageBase64.includes(",")
      ? d.imageBase64.split(",").pop() || ""
      : d.imageBase64;
    const buf = Buffer.from(rawB64, "base64");
    if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Photo must be under 4 MB." },
        { status: 400 }
      );
    }
    imgBuffer = buf;
    mimeType = cleanMime === "image/jpg" ? "image/jpeg" : cleanMime;
  }
  // Mode C: Existing uploaded private housePhotoUrl inside the user's Circle
  else if (d.photoUrl && d.photoUrl.startsWith("/api/media/")) {
    const key = d.photoUrl.slice("/api/media/".length);
    const parts = key.split("/");
    if (parts[0] === "circles" && parts[1]) {
      const mem = await assertCircleMember(user.id, parts[1]);
      if (!mem) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    } else {
      return NextResponse.json({ error: "Invalid house photo URL." }, { status: 400 });
    }
    const media = await readMediaObject(key);
    if (!media || !media.contentType.startsWith("image/")) {
      return NextResponse.json({ error: "House photo not found." }, { status: 404 });
    }
    imgBuffer = media.buffer;
    mimeType = media.contentType.split(";")[0].trim().toLowerCase();
  } else {
    return NextResponse.json(
      { error: "Upload a house photo, Street View screenshot, or choose Auto Street View." },
      { status: 400 }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = process.env.AI_MODEL?.trim() || "gemini-2.5-flash";

  if (!geminiKey || !imgBuffer) {
    const fallbackCust = normalizeHomeCustomization(DEFAULT_HOME_CUSTOMIZATION);
    return NextResponse.json({
      ok: true,
      mode: "fallback",
      summary: "Applied a starter Craftsman 3D house (add GEMINI_API_KEY to enable live photo scanning).",
      customization: fallbackCust,
    });
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const gRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: ANALYZE_PROMPT },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: imgBuffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          maxOutputTokens: 700,
          temperature: 0.25,
        },
      }),
    });

    if (!gRes.ok) {
      const errTxt = await gRes.text().catch(() => "");
      console.warn(`House photo Gemini status ${gRes.status}:`, errTxt.slice(0, 300));
      return NextResponse.json(
        { error: `AI vision returned status ${gRes.status}. Please try another photo.` },
        { status: 502 }
      );
    }

    const gJson = (await gRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const rawText = gJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const aiData = JSON.parse(stripCodeFences(rawText)) as Record<string, unknown>;

    const houseStyle: HouseStyle = VALID_STYLES.has(String(aiData.houseStyle))
      ? (String(aiData.houseStyle) as HouseStyle)
      : "craftsman";

    const blueprint = normalizeHouseBlueprint(
      detectedBearingDeg !== null ? { ...aiData, rotationDeg: detectedBearingDeg } : aiData,
      houseStyle
    );
    const yardItems = Array.isArray(aiData.yardItems)
      ? aiData.yardItems
          .map(String)
          .filter((id) => VALID_YARD.has(id))
          .slice(0, 4)
      : ["pine"];

    const patch: Partial<HomeCustomization> = {
      houseStyle,
      wallColor: isValidHexColor(aiData.wallColor)
        ? aiData.wallColor.trim()
        : DEFAULT_HOME_CUSTOMIZATION.wallColor,
      roofColor: isValidHexColor(aiData.roofColor)
        ? aiData.roofColor.trim()
        : DEFAULT_HOME_CUSTOMIZATION.roofColor,
      doorColor: isValidHexColor(aiData.doorColor)
        ? aiData.doorColor.trim()
        : DEFAULT_HOME_CUSTOMIZATION.doorColor,
      vehicle: VALID_VEHICLES.has(String(aiData.vehicle))
        ? (String(aiData.vehicle) as HomeCustomization["vehicle"])
        : "suv",
      yardItems,
      blueprint,
    };

    // Non-blocking usage audit log
    const pTokens = Number(gJson.usageMetadata?.promptTokenCount || 0);
    const oTokens = Number(gJson.usageMetadata?.candidatesTokenCount || 0);
    const estCost = pTokens * 0.0000003 + oTokens * 0.0000025;
    query(
      `INSERT INTO ai_usage_log (user_id, circle_id, feature, model, mode, prompt_tokens, output_tokens, estimated_cost_usd)
       VALUES ($1,$2,'house_photo_3d',$3,'gemini',$4,$5,$6)`,
      [user.id, d.circleId || null, modelName, pTokens, oTokens, estCost]
    ).catch(() => {});

    return NextResponse.json({
      ok: true,
      mode: "gemini",
      summary: blueprint.aiSummary || `Matched a ${blueprint.stories}-story ${blueprint.wallMaterial} ${houseStyle} home!`,
      customization: patch,
    });
  } catch (err) {
    console.error("analyze-photo error:", err);
    return NextResponse.json(
      { error: "Could not analyze that photo right now. Try a clearer front view of the house!" },
      { status: 500 }
    );
  }
}
