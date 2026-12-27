"use client";

import React, { useMemo, useRef, useState } from "react";
import { Shuffle, Camera, Check, Sparkles } from "lucide-react";
import type { AvatarConfig } from "@/lib/types";
import {
  AVATAR_OPTIONS,
  defaultAvatarConfig,
  randomAvatarConfig,
  renderAvatarSvgString,
} from "@/lib/avatar";
import { useApp } from "./AppContext";

async function compressAvatar(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 512;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx?.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.86);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function AvatarBuilder({ onSaved }: { onSaved?: () => void }) {
  const { user, refreshSession, showToast } = useApp();
  const [mode, setMode] = useState<"custom" | "photo">(
    user?.avatarUrl ? "photo" : "custom"
  );
  const [config, setConfig] = useState<AvatarConfig>(
    user?.avatarConfig || defaultAvatarConfig(user?.displayName || "Family")
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(user?.avatarUrl || null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewSvg = useMemo(() => renderAvatarSvgString(config), [config]);

  const setField = <K extends keyof AvatarConfig>(key: K, val: AvatarConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: val }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const compressed = await compressAvatar(file);
      const form = new FormData();
      form.append("scope", "avatar");
      form.append("file", new File([compressed], "avatar.jpg", { type: "image/jpeg" }));
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not upload avatar photo.");
      setPhotoUrl(data.url);
      setMode("photo");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const saveAvatar = async () => {
    setSaving(true);
    setError(null);
    try {
      const body =
        mode === "photo" && photoUrl
          ? { avatarUrl: photoUrl, avatarConfig: config }
          : { avatarUrl: null, avatarConfig: config };
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save avatar.");
      await refreshSession();
      showToast("Avatar saved!");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save avatar.");
    } finally {
      setSaving(false);
    }
  };

  const ColorRow = ({
    label,
    options,
    value,
    onSelect,
  }: {
    label: string;
    options: string[];
    value: string;
    onSelect: (hex: string) => void;
  }) => (
    <div className="space-y-1.5">
      <p className="text-xs font-extrabold uppercase tracking-wide text-[#57534E]">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onSelect(hex)}
            aria-label={`${label} ${hex}`}
            style={{ backgroundColor: hex }}
            className={`w-9 h-9 rounded-full border-2 transition ${
              value === hex
                ? "border-amber-500 scale-110 ring-2 ring-amber-300"
                : "border-[#E4D8C8] hover:scale-105"
            }`}
          />
        ))}
      </div>
    </div>
  );

  const ChipRow = ({
    label,
    options,
    value,
    onSelect,
  }: {
    label: string;
    options: Array<{ id: string; label: string }>;
    value: string;
    onSelect: (id: string) => void;
  }) => (
    <div className="space-y-1.5">
      <p className="text-xs font-extrabold uppercase tracking-wide text-[#57534E]">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border transition ${
              value === opt.id
                ? "bg-[#0B1221] text-amber-300 border-amber-400"
                : "bg-white text-[#1C1917] border-[#E4D8C8] hover:border-amber-400"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Live Circular Preview */}
      <div className="flex flex-col items-center gap-3 py-2">
        <div className="w-28 h-28 rounded-full overflow-hidden ring-4 ring-amber-400 shadow-lg bg-[#0B1221] flex items-center justify-center">
          {mode === "photo" && photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="Avatar preview" className="w-full h-full object-cover" />
          ) : (
            <span
              className="w-full h-full block [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
          )}
        </div>

        <div className="inline-flex rounded-2xl bg-[#F5EFE6] p-1 border border-[#E4D8C8]">
          <button
            type="button"
            onClick={() => setMode("custom")}
            className={`min-h-[40px] px-4 rounded-xl text-sm font-bold flex items-center gap-1.5 transition ${
              mode === "custom" ? "bg-[#0B1221] text-amber-300" : "text-[#57534E]"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Custom Avatar
          </button>
          <button
            type="button"
            onClick={() => setMode("photo")}
            className={`min-h-[40px] px-4 rounded-xl text-sm font-bold flex items-center gap-1.5 transition ${
              mode === "photo" ? "bg-[#0B1221] text-amber-300" : "text-[#57534E]"
            }`}
          >
            <Camera className="w-4 h-4" />
            Upload Photo
          </button>
        </div>
      </div>

      {mode === "photo" ? (
        <div className="space-y-3 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-4 text-center">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <p className="text-sm text-[#57534E]">
            Upload a smiling selfie or favorite photo — it crops neatly into a circle for the map, Vault, and games.
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="tap-target w-full rounded-2xl bg-white border-2 border-dashed border-amber-500 font-bold text-[#1C1917] py-3 flex items-center justify-center gap-2 hover:bg-amber-50 disabled:opacity-60"
          >
            <Camera className="w-5 h-5 text-amber-600" />
            {uploading ? "Uploading..." : photoUrl ? "Choose Different Photo" : "Choose Profile Photo"}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5 rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfig(randomAvatarConfig())}
              className="min-h-[38px] px-3 rounded-xl bg-white border border-[#E4D8C8] text-xs font-extrabold text-[#1C1917] flex items-center gap-1.5 hover:border-amber-400"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-700" />
              Randomize
            </button>
          </div>
          <ColorRow
            label="Background"
            options={AVATAR_OPTIONS.bg}
            value={config.bg}
            onSelect={(v) => setField("bg", v)}
          />
          <ColorRow
            label="Skin Tone"
            options={AVATAR_OPTIONS.skin}
            value={config.skin}
            onSelect={(v) => setField("skin", v)}
          />
          <ChipRow
            label="Hair Style"
            options={AVATAR_OPTIONS.hairStyle}
            value={config.hairStyle}
            onSelect={(v) => setField("hairStyle", v)}
          />
          <ColorRow
            label="Hair Color"
            options={AVATAR_OPTIONS.hairColor}
            value={config.hairColor}
            onSelect={(v) => setField("hairColor", v)}
          />
          <ChipRow
            label="Eyes"
            options={AVATAR_OPTIONS.eyes}
            value={config.eyes}
            onSelect={(v) => setField("eyes", v)}
          />
          <ChipRow
            label="Expression"
            options={AVATAR_OPTIONS.mouth}
            value={config.mouth}
            onSelect={(v) => setField("mouth", v)}
          />
          <ChipRow
            label="Glasses & Hats"
            options={AVATAR_OPTIONS.accessory}
            value={config.accessory}
            onSelect={(v) => setField("accessory", v)}
          />
          <ChipRow
            label="Facial Hair"
            options={AVATAR_OPTIONS.facialHair}
            value={config.facialHair}
            onSelect={(v) => setField("facialHair", v)}
          />
          <ColorRow
            label="Shirt Color"
            options={AVATAR_OPTIONS.shirtColor}
            value={config.shirtColor}
            onSelect={(v) => setField("shirtColor", v)}
          />
        </div>
      )}

      {error && (
        <p className="text-sm font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl p-2.5">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={saving || (mode === "photo" && !photoUrl)}
        onClick={saveAvatar}
        className="tap-target w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-base py-3 flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <Check className="w-5 h-5" />
        {saving ? "Saving Avatar..." : "Save Avatar"}
      </button>
    </div>
  );
}
