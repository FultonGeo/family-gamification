"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Camera, CheckCircle2, AlertCircle, X, Plus, Lock } from "lucide-react";

async function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 1400;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height / width) * maxDim);
          width = maxDim;
        } else {
          width = Math.round((width / height) * maxDim);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function ImageUploader({
  circleId,
  onUploaded,
  label = "Add a Photo",
  multiple = false,
  maxFiles = 6,
  urls,
  onChangeUrls,
  showPrivacyNote = true,
}: {
  circleId: string;
  onUploaded?: (url: string) => void;
  label?: string;
  multiple?: boolean;
  maxFiles?: number;
  urls?: string[];
  onChangeUrls?: (urls: string[]) => void;
  showPrivacyNote?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progressLabel, setProgressLabel] = useState("");
  const [internalUrls, setInternalUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const currentUrls = urls !== undefined ? urls : internalUrls;

  const setUrls = (next: string[]) => {
    setInternalUrls(next);
    onChangeUrls?.(next);
  };

  const uploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;

    const remaining = multiple ? Math.max(0, maxFiles - currentUrls.length) : 1;
    const toUpload = files.slice(0, remaining);
    if (toUpload.length === 0) {
      setError(`You can attach up to ${maxFiles} photos per post.`);
      return;
    }

    setUploading(true);
    setError(null);
    const added: string[] = [];

    try {
      for (let i = 0; i < toUpload.length; i++) {
        setProgressLabel(
          toUpload.length > 1
            ? `Uploading photo ${i + 1} of ${toUpload.length}...`
            : "Stripping GPS & saving privately..."
        );
        const compressed = await compressImage(toUpload[i]);
        const form = new FormData();
        form.append("circleId", circleId);
        form.append("file", new File([compressed], "photo.jpg", { type: "image/jpeg" }));
        const res = await fetch("/api/media/upload", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Photo upload failed");
        added.push(data.url);
        onUploaded?.(data.url);
      }

      if (multiple) {
        setUrls([...currentUrls, ...added].slice(0, maxFiles));
      } else if (added[0]) {
        setUrls([added[0]]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload photo.");
    } finally {
      setUploading(false);
      setProgressLabel("");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeUrl = (idx: number) => {
    const next = currentUrls.filter((_, i) => i !== idx);
    setUrls(next);
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={(e) => e.target.files && uploadFiles(e.target.files)}
        className="hidden"
      />

      {/* Thumbnail Previews */}
      {currentUrls.length > 0 && (
        <div className={`grid gap-2 ${multiple ? "grid-cols-3" : "grid-cols-1"}`}>
          {currentUrls.map((u, idx) => (
            <div
              key={`${u}-${idx}`}
              className="relative rounded-2xl overflow-hidden border border-[#E6DDD0] bg-[#F3EDE2] aspect-square max-h-48 w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={u}
                alt={`Upload preview ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeUrl(idx)}
                aria-label={`Remove photo ${idx + 1}`}
                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#231F1D]/85 text-white flex items-center justify-center shadow"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {multiple && currentUrls.length < maxFiles && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="aspect-square rounded-2xl border-2 border-dashed border-[#C2410C]/45 bg-white flex flex-col items-center justify-center gap-1 text-xs font-bold text-[#9A3412] hover:bg-[#FFF7ED] transition"
            >
              <Plus className="w-6 h-6" />
              Add More
            </button>
          )}
        </div>
      )}

      {/* Dropzone Button */}
      {(!multiple || currentUrls.length === 0) && (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
          }}
          className={`tap-target w-full rounded-2xl border-2 border-dashed px-4 py-3 flex items-center justify-center gap-2 font-bold transition disabled:opacity-60 ${
            dragging
              ? "bg-[#FFF7ED] border-[#C2410C] text-[#9A3412]"
              : "bg-white border-[#C2410C]/45 text-[#231F1D] hover:bg-[#FFF7ED]"
          }`}
        >
          <Camera className="w-5 h-5 text-[#C2410C]" />
          {uploading
            ? progressLabel || "Uploading..."
            : currentUrls.length > 0
            ? "Change Photo"
            : label}
        </button>
      )}

      {showPrivacyNote && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-[11px] font-semibold text-[#14532D]">
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#1E6B52] shrink-0" />
            Private Google Storage • GPS stripped • View-only
          </span>
          <Link href="/help#privacy" className="font-extrabold underline shrink-0">
            Learn more
          </Link>
        </div>
      )}

      {uploading && multiple && currentUrls.length > 0 && (
        <p className="text-xs font-bold text-[#9A3412]">{progressLabel || "Uploading..."}</p>
      )}

      {currentUrls.length > 0 && !uploading && (
        <div className="flex items-center gap-2 text-sm text-[#1E6B52] font-bold">
          <CheckCircle2 className="w-5 h-5" />
          {currentUrls.length === 1
            ? "Photo attached privately!"
            : `${currentUrls.length} photos attached privately!`}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 text-sm text-[#9A3412]">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}
    </div>
  );
}
