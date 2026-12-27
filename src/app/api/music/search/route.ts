import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import type { AnthemTrack } from "@/lib/home-customizer";

export const dynamic = "force-dynamic";

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 1 || q.length > 100) {
    return NextResponse.json({ tracks: [] });
  }

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      q
    )}&media=music&entity=song&country=US&limit=8`;
    const res = await fetch(url, {
      headers: { "User-Agent": "FamilyQuestHub/1.0" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({
        tracks: [],
        error: "Music search is temporarily unavailable. Try again in a moment.",
      });
    }

    const data = (await res.json()) as { results?: ItunesResult[] };
    const tracks: AnthemTrack[] = (data.results || [])
      .filter(
        (r) =>
          typeof r.previewUrl === "string" &&
          r.previewUrl.startsWith("https://") &&
          typeof r.trackName === "string" &&
          r.trackName.trim().length > 0
      )
      .map((r) => ({
        trackId: Number(r.trackId) || undefined,
        title: String(r.trackName || "").trim().slice(0, 90),
        artist: String(r.artistName || "").trim().slice(0, 80),
        artworkUrl:
          typeof r.artworkUrl100 === "string" && r.artworkUrl100.startsWith("https://")
            ? r.artworkUrl100.replace("100x100bb", "200x200bb")
            : null,
        previewUrl: String(r.previewUrl),
        trackUrl:
          typeof r.trackViewUrl === "string" && r.trackViewUrl.startsWith("https://")
            ? r.trackViewUrl
            : null,
      }));

    return NextResponse.json({ tracks });
  } catch {
    return NextResponse.json({
      tracks: [],
      error: "Music search is temporarily unavailable. Try again in a moment.",
    });
  }
}
