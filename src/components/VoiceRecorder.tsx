"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, RotateCcw, Upload, CheckCircle2, AlertCircle } from "lucide-react";

/**
 * Picks WebKit/iOS Safari's preferred `audio/mp4` (AAC) first, then Chromium `audio/webm;codecs=opus`.
 */
function pickSupportedMime(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/mp4",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function VoiceRecorder({
  circleId,
  onUploaded,
  label = "Record a Voice Note",
}: {
  circleId: string;
  onUploaded: (url: string) => void;
  label?: string;
}) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [attachedUrl, setAttachedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const startRecording = async () => {
    setError(null);
    setAttachedUrl(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording isn't available in this browser — you can type or dictate instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickSupportedMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || "audio/mp4";
        const blob = new Blob(chunksRef.current, { type: finalType });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    } catch {
      setError(
        "Microphone permission was declined. You can allow mic access in Safari Settings or use your keyboard's dictation mic."
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedBlob(null);
    setAttachedUrl(null);
    setElapsed(0);
    setError(null);
  };

  const uploadAudio = async () => {
    if (!recordedBlob) return;
    setUploading(true);
    setError(null);
    try {
      const ext = recordedBlob.type.includes("webm") ? "webm" : "m4a";
      const file = new File([recordedBlob], `voice-note.${ext}`, {
        type: recordedBlob.type || "audio/mp4",
      });
      const form = new FormData();
      form.append("circleId", circleId);
      form.append("file", file);
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setAttachedUrl(data.url);
      onUploaded(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload recording.");
    } finally {
      setUploading(false);
    }
  };

  const mins = Math.floor(elapsed / 60);
  const secs = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="rounded-2xl bg-[#F5EFE6] border border-[#E4D8C8] p-3.5 space-y-3">
      {!previewUrl && !attachedUrl && (
        <div className="flex flex-wrap items-center gap-3">
          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="tap-target flex-1 min-w-[200px] min-h-[56px] rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-lg px-5 flex items-center justify-center gap-2.5 shadow-sm transition"
            >
              <Mic className="w-6 h-6" />
              {label}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="tap-target flex-1 min-w-[200px] min-h-[56px] rounded-2xl bg-[#0B1221] text-amber-300 font-bold text-lg px-5 flex items-center justify-center gap-2.5 animate-pulse"
            >
              <Square className="w-5 h-5 fill-red-500 text-red-500" />
              Stop Recording ({mins}:{secs})
            </button>
          )}
        </div>
      )}

      {previewUrl && !attachedUrl && (
        <div className="space-y-3">
          <audio controls src={previewUrl} className="w-full" />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={uploadAudio}
              className="tap-target flex-1 rounded-2xl bg-[#047857] text-white font-bold px-4 py-2.5 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Upload className="w-5 h-5" />
              {uploading ? "Saving voice..." : "Attach Voice Note"}
            </button>
            <button
              type="button"
              onClick={reset}
              className="tap-target rounded-2xl bg-white border border-[#E4D8C8] text-[#1C1917] font-semibold px-4 py-2.5 flex items-center gap-1.5"
            >
              <RotateCcw className="w-5 h-5" />
              Re-record
            </button>
          </div>
        </div>
      )}

      {attachedUrl && (
        <div className="flex items-center justify-between gap-3 text-[#047857] font-bold">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6" />
            Voice note attached!
          </span>
          <button
            type="button"
            onClick={reset}
            className="text-sm underline text-[#57534E] tap-target px-2"
          >
            Replace
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 text-sm text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl p-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
