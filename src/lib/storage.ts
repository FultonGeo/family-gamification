import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { Storage } from "@google-cloud/storage";

export type StorageMode = "local" | "s3" | "azure" | "gcs";

const CACHE_CONTROL = "private, max-age=86400";

function getLocalMediaRoot(): string {
  return process.env.LOCAL_MEDIA_DIR
    ? path.resolve(process.env.LOCAL_MEDIA_DIR)
    : path.join(process.cwd(), ".local-media");
}

let gcsClient: Storage | null = null;
function getGcsClient(): Storage {
  if (!gcsClient) {
    gcsClient = new Storage();
  }
  return gcsClient;
}

let s3Client: S3Client | null = null;
function getS3Client(): S3Client {
  if (!s3Client) {
    const endpoint = process.env.S3_ENDPOINT?.trim() || undefined;
    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    const forcePathStyle =
      process.env.S3_FORCE_PATH_STYLE === "true" || Boolean(endpoint);

    s3Client = new S3Client({
      region: process.env.S3_REGION?.trim() || "auto",
      endpoint,
      forcePathStyle,
      credentials:
        accessKeyId && secretAccessKey
          ? { accessKeyId, secretAccessKey }
          : undefined,
    });
  }
  return s3Client;
}

let azureBlobServiceClient: BlobServiceClient | null = null;
function getAzureContainerClient() {
  const containerName = process.env.AZURE_STORAGE_CONTAINER?.trim();
  if (!containerName) {
    throw new Error("AZURE_STORAGE_CONTAINER is not set");
  }
  if (!azureBlobServiceClient) {
    const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING?.trim();
    if (connectionString) {
      azureBlobServiceClient =
        BlobServiceClient.fromConnectionString(connectionString);
    } else {
      const account = process.env.AZURE_STORAGE_ACCOUNT?.trim();
      const key = process.env.AZURE_STORAGE_KEY?.trim();
      if (!account || !key) {
        throw new Error(
          "Set AZURE_STORAGE_CONNECTION_STRING or both AZURE_STORAGE_ACCOUNT and AZURE_STORAGE_KEY"
        );
      }
      azureBlobServiceClient = new BlobServiceClient(
        `https://${account}.blob.core.windows.net`,
        new StorageSharedKeyCredential(account, key)
      );
    }
  }
  return azureBlobServiceClient.getContainerClient(containerName);
}

/**
 * Resolves the active private media storage backend.
 *
 * Explicit override: `STORAGE_PROVIDER=local|s3|azure|gcs`
 * Auto-detect order:
 *   1. `s3`    — `S3_BUCKET` set (AWS S3, Cloudflare R2, MinIO, Backblaze B2, Spaces)
 *   2. `azure` — `AZURE_STORAGE_CONTAINER` + connection string or account/key set
 *   3. `gcs`   — `GCS_BUCKET` set in production, `FORCE_GCS=true`, or `GOOGLE_APPLICATION_CREDENTIALS` set
 *   4. `local` — Local disk / Docker volume (`LOCAL_MEDIA_DIR` or `./.local-media`)
 */
export function getStorageMode(): StorageMode {
  const explicit = process.env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (
    explicit === "local" ||
    explicit === "s3" ||
    explicit === "azure" ||
    explicit === "gcs"
  ) {
    return explicit;
  }

  if (process.env.S3_BUCKET?.trim()) {
    return "s3";
  }

  if (
    process.env.AZURE_STORAGE_CONTAINER?.trim() &&
    (process.env.AZURE_STORAGE_CONNECTION_STRING?.trim() ||
      (process.env.AZURE_STORAGE_ACCOUNT?.trim() &&
        process.env.AZURE_STORAGE_KEY?.trim()))
  ) {
    return "azure";
  }

  if (
    process.env.GCS_BUCKET?.trim() &&
    (process.env.NODE_ENV === "production" ||
      process.env.FORCE_GCS === "true" ||
      Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()))
  ) {
    return "gcs";
  }

  return "local";
}

export function isStorageConfigured(): boolean {
  const mode = getStorageMode();
  if (mode === "s3") return Boolean(process.env.S3_BUCKET?.trim());
  if (mode === "azure") {
    return Boolean(
      process.env.AZURE_STORAGE_CONTAINER?.trim() &&
        (process.env.AZURE_STORAGE_CONNECTION_STRING?.trim() ||
          (process.env.AZURE_STORAGE_ACCOUNT?.trim() &&
            process.env.AZURE_STORAGE_KEY?.trim()))
    );
  }
  if (mode === "gcs") return Boolean(process.env.GCS_BUCKET?.trim());
  return true;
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

function isS3NotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.Code === "NoSuchKey" ||
    e.$metadata?.httpStatusCode === 404
  );
}

async function persistBuffer(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<{ key: string; url: string }> {
  const normalizedMime = contentType.split(";")[0].trim().toLowerCase();
  const mode = getStorageMode();

  if (mode === "s3" && process.env.S3_BUCKET?.trim()) {
    try {
      await getS3Client().send(
        new PutObjectCommand({
          Bucket: process.env.S3_BUCKET.trim(),
          Key: key,
          Body: buffer,
          ContentType: normalizedMime,
          CacheControl: CACHE_CONTROL,
        })
      );
      return { key, url: `/api/media/${key}` };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
      console.warn(
        "S3 upload failed in dev, falling back to local media directory:",
        err
      );
    }
  }

  if (mode === "azure" && process.env.AZURE_STORAGE_CONTAINER?.trim()) {
    try {
      const blob = getAzureContainerClient().getBlockBlobClient(key);
      await blob.uploadData(buffer, {
        blobHTTPHeaders: {
          blobContentType: normalizedMime,
          blobCacheControl: CACHE_CONTROL,
        },
      });
      return { key, url: `/api/media/${key}` };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
      console.warn(
        "Azure Blob upload failed in dev, falling back to local media directory:",
        err
      );
    }
  }

  if (mode === "gcs" && process.env.GCS_BUCKET?.trim()) {
    try {
      const bucket = getGcsClient().bucket(process.env.GCS_BUCKET.trim());
      const file = bucket.file(key);
      await file.save(buffer, {
        contentType: normalizedMime,
        resumable: false,
        metadata: {
          cacheControl: CACHE_CONTROL,
        },
      });
      return { key, url: `/api/media/${key}` };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
      console.warn(
        "GCS upload failed in dev, falling back to local media directory:",
        err
      );
    }
  }

  const fullPath = path.join(getLocalMediaRoot(), key);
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

export async function readMediaObject(
  key: string
): Promise<MediaReadResult | null> {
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
  const mode = getStorageMode();

  if (mode === "s3" && process.env.S3_BUCKET?.trim()) {
    try {
      const res = await getS3Client().send(
        new GetObjectCommand({
          Bucket: process.env.S3_BUCKET.trim(),
          Key: key,
        })
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      const buffer = Buffer.from(bytes);
      return {
        buffer,
        contentType: res.ContentType || fallbackMime,
        size: buffer.length,
      };
    } catch (err) {
      if (isS3NotFoundError(err)) return null;
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
    }
  }

  if (mode === "azure" && process.env.AZURE_STORAGE_CONTAINER?.trim()) {
    try {
      const blob = getAzureContainerClient().getBlockBlobClient(key);
      const exists = await blob.exists();
      if (!exists) return null;
      const props = await blob.getProperties();
      const buffer = await blob.downloadToBuffer();
      return {
        buffer,
        contentType: props.contentType || fallbackMime,
        size: buffer.length,
      };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
    }
  }

  if (mode === "gcs" && process.env.GCS_BUCKET?.trim()) {
    try {
      const file = getGcsClient().bucket(process.env.GCS_BUCKET.trim()).file(key);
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

  const fullPath = path.join(getLocalMediaRoot(), key);
  if (!fs.existsSync(fullPath)) return null;
  const buffer = fs.readFileSync(fullPath);
  return {
    buffer,
    contentType: fallbackMime,
    size: buffer.length,
  };
}
