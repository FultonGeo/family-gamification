"use client";

import React, { useEffect, useRef, useState } from "react";
import { Music, Pause, Play, Volume2, VolumeX } from "lucide-react";
import type { AnthemTrack } from "@/lib/home-customizer";

const MUTE_KEY = "fqh_porch_music_muted";

export function PorchMusicPlayer({
  track,
  fallbackAnthem,
  isOwnHouse = false,
  pausedExternal = false,
  houseOwnerName,
  floating = false,
}: {
  track: AnthemTrack | null | undefined;
  fallbackAnthem?: string;
  isOwnHouse?: boolean;
  pausedExternal?: boolean;
  houseOwnerName?: string;
  floating?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    try {
      setMuted(window.localStorage.getItem(MUTE_KEY) === "1");
    } catch {
      // ignore storage issues
    }
  }, []);

  // Auto-play on house open (when not muted & not paused by Drone View / Customizer)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track?.previewUrl) return;

    audio.volume = 0.65;

    if (pausedExternal || muted) {
      audio.pause();
      return;
    }

    let cancelled = false;
    let initialMuted = false;
    try {
      initialMuted = window.localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      initialMuted = false;
    }
    if (initialMuted) {
      audio.pause();
      return;
    }

    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          if (!cancelled) {
            setPlaying(true);
            setAutoplayBlocked(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPlaying(false);
            setAutoplayBlocked(true);
          }
        });
    }

    return () => {
      cancelled = true;
      audio.pause();
    };
  }, [track?.previewUrl, pausedExternal, muted]);

  if (!track) {
    if (!fallbackAnthem) return null;
    return (
      <div className="rounded-2xl bg-black/15 border border-white/15 px-3 py-2 text-xs space-y-0.5">
        <p className="font-bold flex items-center gap-1.5">
          <Music className="w-3.5 h-3.5 shrink-0" />
          <span>Anthem: {fallbackAnthem}</span>
        </p>
        {isOwnHouse && (
          <p className="text-[10px] opacity-80">
            Tap Customize → Porch to attach a playable 30s song clip!
          </p>
        )}
      </div>
    );
  }

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    if (muted) {
      setMuted(false);
      try {
        window.localStorage.setItem(MUTE_KEY, "0");
      } catch {
        // ignore
      }
    }
    setAutoplayBlocked(false);
    audio.volume = 0.65;
    audio.play().catch(() => setAutoplayBlocked(true));
  };

  const toggleMutePref = () => {
    const next = !muted;
    setMuted(next);
    try {
      window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    if (next && audioRef.current) {
      audioRef.current.pause();
    }
  };

  return (
    <div
      className={
        floating
          ? "rounded-2xl bg-[#1A1430]/94 backdrop-blur-md text-white border-2 border-[#F472B6]/60 shadow-2xl p-2.5 space-y-2"
          : "rounded-2xl bg-black/20 border border-white/15 p-2.5 space-y-2"
      }
    >
      <audio
        ref={audioRef}
        src={track.previewUrl}
        preload="auto"
        onPlay={() => {
          setPlaying(true);
          setAutoplayBlocked(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(100);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 30;
          setProgress(Math.min(100, (el.currentTime / dur) * 100));
        }}
      />

      <div className="flex items-center gap-2.5">
        {track.artworkUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={track.artworkUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/20 shadow"
          />
        ) : (
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-lg shrink-0">
            🎵
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {playing && (
              <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                <span className="w-[3px] h-2 bg-[#FCD34D] rounded-full animate-pulse" />
                <span className="w-[3px] h-3 bg-[#F472B6] rounded-full animate-pulse [animation-delay:150ms]" />
                <span className="w-[3px] h-1.5 bg-[#34D399] rounded-full animate-pulse [animation-delay:300ms]" />
              </span>
            )}
            <p className="text-xs font-extrabold truncate">{track.title}</p>
          </div>
          <p className="text-[11px] opacity-85 truncate">
            {track.artist || "House Anthem"}
            {houseOwnerName ? ` • ${houseOwnerName}'s House` : ""} •{" "}
            {autoplayBlocked
              ? "Tap ▶ to listen"
              : muted
              ? "Auto-play muted"
              : "30s preview"}
          </p>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause house song" : "Play house song"}
          className="w-9 h-9 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#1A1430] flex items-center justify-center shrink-0 shadow"
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={toggleMutePref}
          aria-label={muted ? "Unmute porch auto-play" : "Mute porch auto-play"}
          title={muted ? "Auto-play muted — tap to enable" : "Mute auto-play when visiting houses"}
          className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#F472B6] to-[#FCD34D] transition-all duration-200"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
