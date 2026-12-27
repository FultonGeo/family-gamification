import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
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
  if (!Array.isArray(keyParts) || keyParts.length < 3) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
  }

  if (keyParts[0] === "circles") {
    // Strict Circle boundary isolation
    const circleId = keyParts[1];
    const membership = await assertCircleMember(user.id, circleId);
    if (!membership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (keyParts[0] === "avatars" && keyParts.length === 3) {
    const ownerId = keyParts[1];
    if (ownerId !== user.id) {
      const sharedRes = await query(
        `SELECT 1
           FROM circle_memberships cm1
           JOIN circle_memberships cm2 ON cm1.circle_id = cm2.circle_id
          WHERE cm1.user_id = $1 AND cm2.user_id = $2
          LIMIT 1`,
        [user.id, ownerId]
      );
      if (!sharedRes.rows[0]) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }
  } else {
    return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
  }

  const objectKey = keyParts.join("/");
  try {
    const obj = await readMediaObject(objectKey);
    if (!obj) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const total = obj.size;
    const isImage = obj.contentType.startsWith("image/");
    const securityHeaders: Record<string, string> = isImage
      ? {
          "Cache-Control": "private, no-store, max-age=0",
          "Content-Disposition": "inline",
          "X-Robots-Tag": "noindex, nofollow, noimageindex",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        }
      : {
          "Cache-Control": "private, max-age=86400",
          "X-Robots-Tag": "noindex, nofollow",
          "X-Content-Type-Options": "nosniff",
        };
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
              ...securityHeaders,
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
        ...securityHeaders,
      },
    });
  } catch (err) {
    console.error("media read error:", err);
    return NextResponse.json({ error: "Could not load media" }, { status: 500 });
  }
}
