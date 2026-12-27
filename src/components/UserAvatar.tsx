"use client";

import React, { useMemo } from "react";
import type { AvatarConfig } from "@/lib/types";
import { renderAvatarSvgString } from "@/lib/avatar";

const SIZE_CLASSES: Record<"xs" | "sm" | "md" | "lg" | "xl", string> = {
  xs: "w-7 h-7 text-[11px]",
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-16 h-16 text-lg",
  xl: "w-28 h-28 text-2xl",
};

export function UserAvatar({
  displayName,
  avatarUrl,
  avatarConfig,
  size = "md",
  isSeniorVip = false,
  className = "",
}: {
  displayName: string;
  avatarUrl?: string | null;
  avatarConfig?: AvatarConfig | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  isSeniorVip?: boolean;
  className?: string;
}) {
  const svgHtml = useMemo(() => {
    if (!avatarConfig) return null;
    return renderAvatarSvgString(avatarConfig);
  }, [avatarConfig]);

  const initials = (displayName || "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const ringClass = isSeniorVip
    ? "ring-2 ring-amber-400"
    : "ring-2 ring-amber-400/40";

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 font-extrabold select-none bg-[#131F36] text-amber-200 ${SIZE_CLASSES[size]} ${ringClass} ${className}`}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={displayName}
          className="w-full h-full object-cover"
        />
      ) : svgHtml ? (
        <span
          className="w-full h-full block [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
          dangerouslySetInnerHTML={{ __html: svgHtml }}
        />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
}
