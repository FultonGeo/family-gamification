import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getStorageMode, isStorageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pg = await query<{ postgis: string; templates: string }>(
      "SELECT PostGIS_Version() AS postgis, (SELECT count(*)::text FROM quest_templates) AS templates"
    );
    return NextResponse.json({
      ok: true,
      postgis: pg.rows[0]?.postgis ?? "unknown",
      questTemplates: Number(pg.rows[0]?.templates ?? 0),
      storageMode: getStorageMode(),
      storageConfigured: isStorageConfigured(),
      gcsBucketConfigured: Boolean(process.env.GCS_BUCKET),
    });
  } catch (err) {
    console.error("Healthcheck failed:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Database unavailable" },
      { status: 500 }
    );
  }
}
