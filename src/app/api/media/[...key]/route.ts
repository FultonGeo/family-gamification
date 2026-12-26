import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { readMediaObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { key: keyParts } = await context.params;
  if (!Array.isArray(keyParts) || keyParts.length < 3 || keyParts[0] !== "circles") {
    return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
  }

  // Strict Circle boundary isolation
  const circleId = keyParts[1];
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const objectKey = keyParts.join("/");
  try {
    const obj = await readMediaObject(objectKey);
    if (!obj) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const total = obj.size;
    const rangeHeader = req.headers.get("range");

    // Full HTTP Range / 206 Partial Content support required by iOS Safari <audio>
    if (rangeHeader) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= 0 && start <= end && start < total) {
          const chunk = obj.buffer.subarray(start, end + 1);
          return new NextResponse(new Uint8Array(chunk), {
            status: 206,
            headers: {
              "Content-Type": obj.contentType,
              "Content-Range": `bytes ${start}-${end}/${total}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunk.length),
              "Cache-Control": "private, max-age=86400",
            },
          });
        }
      }
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${total}` },
      });
    }

    return new NextResponse(new Uint8Array(obj.buffer), {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Content-Length": String(total),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    console.error("media read error:", err);
    return NextResponse.json({ error: "Could not load media" }, { status: 500 });
  }
}
