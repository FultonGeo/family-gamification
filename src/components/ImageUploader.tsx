"use client";

import React, { useRef, useState } from "react";
import { Camera, CheckCircle2, AlertCircle } from "lucide-react";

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
      canvas.toBlob(
        (blob) => resolve(blob || file),
        "image/jpeg",
        0.82
      );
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
}: {
  circleId: string;
  onUploaded: (url: string) => void;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [doneUrl, setDoneUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const compressed = await compressImage(file);
      const form = new FormData();
      form.append("circleId", circleId);
      form.append("file", new File([compressed], "photo.jpg", { type: "image/jpeg" }));
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Photo upload failed");
      setDoneUrl(data.url);
      onUploaded(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload photo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="tap-target w-full rounded-2xl bg-white border-2 border-dashed border-amber-500/60 text-[#1C1917] font-bold px-4 py-3 flex items-center justify-center gap-2 hover:bg-amber-50 transition disabled:opacity-60"
      >
        <Camera className="w-5 h-5 text-amber-600" />
        {uploading ? "Compressing & saving..." : doneUrl ? "Change Photo" : label}
      </button>
      {doneUrl && (
        <div className="flex items-center gap-2 text-sm text-[#047857] font-bold">
          <CheckCircle2 className="w-5 h-5" />
          Photo attached!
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
