"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Mail, Sparkles, ArrowRight, Copy } from "lucide-react";
import { useApp } from "@/components/AppContext";

function LoginForm() {
  const params = useSearchParams();
  const inviteToken = params.get("invite") || undefined;
  const errParam = params.get("error");
  const { showToast } = useApp();

  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(
    errParam === "expired_link"
      ? "That sign-in link has expired. Enter your email to get a fresh one!"
      : errParam
      ? "Something went wrong signing you in. Please try again."
      : null
  );

  const requestMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setPreviewUrl(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, inviteToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send link");
      setMessage(data.message);
      if (data.previewUrl) setPreviewUrl(data.previewUrl);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to create sign-in link");
    } finally {
      setSending(false);
    }
  };

  const copyPreviewLink = async () => {
    if (!previewUrl) return;
    await navigator.clipboard.writeText(previewUrl);
    showToast("Sign-in link copied!");
  };

  return (
    <div className="min-h-dvh bg-[#F5EFE6] text-[#1C1917] flex flex-col justify-center px-5 py-10 safe-pt safe-pb">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="text-center space-y-3">
          <div className="w-20 h-20 rounded-3xl bg-[#0B1221] text-amber-400 flex items-center justify-center mx-auto shadow-xl border-2 border-amber-400/50">
            <Sparkles className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Family Quest Hub</h1>
          <p className="text-base text-[#57534E]">
            A private, calm place for family stories, voice notes, landmarks, and weekly games.
          </p>
        </div>

        <form onSubmit={requestMagicLink} className="fqh-card p-6 space-y-4">
          <div className="space-y-1">
            <label htmlFor="email" className="block text-base font-bold">
              Sign in with Email (No Password!)
            </label>
            <p className="text-sm text-[#57534E]">
              We&apos;ll send a one-tap Magic Link straight to your inbox.
            </p>
          </div>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-2xl border-2 border-[#E4D8C8] bg-white px-4 py-3 min-h-[52px]"
          />
          <button
            type="submit"
            disabled={sending}
            className="tap-target w-full min-h-[54px] rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold text-lg flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Mail className="w-5 h-5" />
            {sending ? "Creating link..." : "Send My Magic Link"}
          </button>

          {message && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-sm font-medium space-y-2.5">
              <p>{message}</p>
              {previewUrl && (
                <div className="space-y-2">
                  <a
                    href={previewUrl}
                    className="tap-target w-full rounded-xl bg-[#0B1221] text-amber-300 font-bold px-4 py-2.5 flex items-center justify-center gap-2"
                  >
                    Open One-Tap Sign-In Link
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={copyPreviewLink}
                    className="tap-target w-full rounded-xl bg-white border border-amber-400 text-[#1C1917] font-bold px-4 py-2.5 flex items-center justify-center gap-2"
                  >
                    <Copy className="w-4 h-4" />
                    Copy Sign-In Link
                  </button>
                  <p className="text-xs text-[#57534E]">
                    Tip: Add <code>RESEND_API_KEY</code> or Gmail <code>SMTP_*</code> environment variables on Cloud Run to email Magic Links automatically.
                  </p>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#F5EFE6]">
          <p className="font-bold">Loading sign-in...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
