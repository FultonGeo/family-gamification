"use client";

import React from "react";
import { Lock } from "lucide-react";

interface ProtectedPhotoProps {
  src: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  showWatermark?: boolean;
  viewerName?: string;
  circleName?: string;
  onClick?: () => void;
}

/**
 * View-Only Baby-Safe Photo Renderer
 * - Blocks right-click context menu & drag-to-save
 * - Blocks iOS Safari long-press "Save to Photos" with a transparent shield overlay
 * - Optional subtle translucent watermark showing viewer name & private status
 */
export function ProtectedPhoto({
  src,
  alt,
  className = "w-full h-full object-cover",
  wrapperClassName = "",
  showWatermark = false,
  viewerName,
  circleName,
  onClick,
}: ProtectedPhotoProps) {
  const prevent = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className={`relative overflow-hidden select-none fqh-photo-protected ${wrapperClassName}`}
      onContextMenu={prevent}
      onDragStart={prevent}
      onClick={onClick}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        onContextMenu={prevent}
        onDragStart={prevent}
        className={`pointer-events-none select-none fqh-photo-protected ${className}`}
      />
      {/* Transparent shield blocks iOS Safari long-press "Save to Photos" */}
      <div
        aria-hidden="true"
        onContextMenu={prevent}
        onDragStart={prevent}
        className="absolute inset-0 z-10 fqh-photo-protected"
        style={{ background: "transparent" }}
      />
      {showWatermark && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.16]"
          >
            <span className="rotate-[-24deg] text-white font-extrabold text-sm sm:text-base tracking-widest uppercase whitespace-nowrap drop-shadow">
              PRIVATE • {viewerName || "FAMILY"} {circleName ? `• ${circleName}` : ""}
            </span>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 rounded-full bg-[#231F1D]/75 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
            <Lock className="w-3 h-3" />
            View Only
          </div>
        </>
      )}
    </div>
  );
}
