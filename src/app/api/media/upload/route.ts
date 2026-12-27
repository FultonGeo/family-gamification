import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { pickExtension, saveAvatarObject, saveMediaObject } from "@/lib/storage";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const scope = String(formData.get("scope") || "").trim();
    const circleId = String(formData.get("circleId") || "").trim();
    const file = formData.get("file");

    if (scope !== "avatar") {
      if (!circleId) {
        return NextResponse.json({ error: "circleId is required." }, { status: 400 });
      }
      const membership = await assertCircleMember(user.id, circleId);
      if (!membership) {
        return NextResponse.json({ error: "Not a member of this Circle." }, { status: 403 });
      }
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file attached." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "File must be between 1 byte and 15 MB." },
        { status: 400 }
      );
    }

    const mimeType = file.type || "application/octet-stream";
    if (!pickExtension(mimeType)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${mimeType}. Use audio (m4a/webm/mp3/ogg/aac) or image (jpg/png/webp).` },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const saved =
      scope === "avatar"
        ? await saveAvatarObject(user.id, Buffer.from(arrayBuf), mimeType)
        : await saveMediaObject(circleId, Buffer.from(arrayBuf), mimeType);
    return NextResponse.json({
      ok: true,
      key: saved.key,
      url: saved.url,
      contentType: mimeType.split(";")[0],
      size: file.size,
    });
  } catch (err) {
    console.error("media upload error:", err);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
