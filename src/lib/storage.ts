import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Storage } from "@google-cloud/storage";

const LOCAL_MEDIA_ROOT = path.join(process.cwd(), ".local-media");

let gcsClient: Storage | null = null;
function getGcsClient(): Storage {
  if (!gcsClient) {
    gcsClient = new Storage();
  }
  return gcsClient;
}

export function getStorageMode(): "gcs" | "local" {
  if (process.env.GCS_BUCKET && process.env.NODE_ENV === "production") {
    return "gcs";
  }
  if (process.env.GCS_BUCKET && process.env.FORCE_GCS === "true") {
    return "gcs";
  }
  // Allow GCS locally if credentials are present, otherwise safely fall back to .local-media
  if (process.env.GCS_BUCKET && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return "gcs";
  }
  return "local";
}

const MIME_TO_EXT: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME: Record<string, string> = {
  m4a: "audio/mp4",
  aac: "audio/aac",
  webm: "audio/webm",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function resolveContentType(mimeOrExt: string): string {
  const clean = mimeOrExt.split(";")[0].trim().toLowerCase();
  if (clean.includes("/")) return clean;
  return EXT_TO_MIME[clean] || "application/octet-stream";
}

export function pickExtension(mimeType: string): string | null {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  return MIME_TO_EXT[base] || null;
}

async function persistBuffer(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<{ key: string; url: string }> {
  const normalizedMime = contentType.split(";")[0].trim().toLowerCase();

  if (getStorageMode() === "gcs" && process.env.GCS_BUCKET) {
    try {
      const bucket = getGcsClient().bucket(process.env.GCS_BUCKET);
      const file = bucket.file(key);
      await file.save(buffer, {
        contentType: normalizedMime,
        resumable: false,
        metadata: {
          cacheControl: "private, max-age=86400",
        },
      });
      return { key, url: `/api/media/${key}` };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
      // Graceful local fallback when ADC isn't configured in dev
      console.warn("GCS upload failed in dev, falling back to .local-media:", err);
    }
  }

  const fullPath = path.join(LOCAL_MEDIA_ROOT, key);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return { key, url: `/api/media/${key}` };
}

export async function saveMediaObject(
  circleId: string,
  buffer: Buffer,
  contentType: string
): Promise<{ key: string; url: string }> {
  const ext = pickExtension(contentType);
  if (!ext) {
    throw new Error(`Unsupported media type: ${contentType}`);
  }
  const key = `circles/${circleId}/${crypto.randomUUID()}.${ext}`;
  return persistBuffer(key, buffer, contentType);
}

export async function saveAvatarObject(
  userId: string,
  buffer: Buffer,
  contentType: string
): Promise<{ key: string; url: string }> {
  const ext = pickExtension(contentType);
  if (!ext) {
    throw new Error(`Unsupported avatar type: ${contentType}`);
  }
  const key = `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
  return persistBuffer(key, buffer, contentType);
}

export interface MediaReadResult {
  buffer: Buffer;
  contentType: string;
  size: number;
}

export async function readMediaObject(key: string): Promise<MediaReadResult | null> {
  // Prevent path traversal
  if (
    !key ||
    key.includes("..") ||
    key.startsWith("/") ||
    (!key.startsWith("circles/") && !key.startsWith("avatars/"))
  ) {
    return null;
  }
  const ext = path.extname(key).slice(1).toLowerCase();
  const fallbackMime = resolveContentType(ext);

  if (getStorageMode() === "gcs" && process.env.GCS_BUCKET) {
    try {
      const file = getGcsClient().bucket(process.env.GCS_BUCKET).file(key);
      const [exists] = await file.exists();
      if (!exists) return null;
      const [metadata] = await file.getMetadata();
      const [buffer] = await file.download();
      return {
        buffer,
        contentType: (metadata.contentType as string) || fallbackMime,
        size: buffer.length,
      };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
    }
  }

  const fullPath = path.join(LOCAL_MEDIA_ROOT, key);
  if (!fs.existsSync(fullPath)) return null;
  const buffer = fs.readFileSync(fullPath);
  return {
    buffer,
    contentType: fallbackMime,
    size: buffer.length,
  };
}
