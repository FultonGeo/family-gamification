"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Mail, Sparkles, ArrowRight, Copy, Lock } from "lucide-react";
import { useApp } from "@/components/AppContext";

function LoginForm() {
  const params = useSearchParams();
  const inviteToken = params.get("invite") || undefined;
  const invitedRel = params.get("rel") || undefined;
  const invitedName = params.get("name") || "";
  const invitedBy = params.get("by") || undefined;
  const errParam = params.get("error");
  const { showToast } = useApp();

  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState(invitedName);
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
        body: JSON.stringify({
          email,
          displayName: displayName.trim() || undefined,
          inviteToken,
          relationshipLabel: invitedRel || undefined,
          invitedByUserId:
            invitedBy &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invitedBy)
              ? invitedBy
              : undefined,
        }),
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
    <div className="min-h-dvh bg-[#FBF9F5] text-[#231F1D] flex flex-col justify-center px-5 py-10 safe-pt safe-pb">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="text-center space-y-3">
          <div className="w-20 h-20 rounded-3xl bg-[#C2410C] text-white flex items-center justify-center mx-auto shadow-lg">
            <Sparkles className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Family Quest Hub</h1>
          <p className="text-base text-[#5C5550]">
            A private, cozy home for family stories, baby-safe photos, voice notes, landmarks, and daily games.
          </p>
        </div>

        <form onSubmit={requestMagicLink} className="fqh-card p-6 space-y-4">
          <div className="space-y-1">
            <label htmlFor="email" className="block text-base font-extrabold">
              {inviteToken ? "You're Invited — Join With Your Email!" : "Returning Family Member?"}
            </label>
            <p className="text-sm text-[#5C5550]">
              {inviteToken
                ? "Enter your name and email once — we'll remember your email and keep you signed in (no passwords!)."
                : "Family Quest Hub is invite-only (no passwords!). If you were signed out or cleared cookies, enter the email you joined with to get a fresh one-tap link and stay logged in again. Need an invite? Ask your family host!"}
            </p>
          </div>
          {inviteToken && (
            <div className="space-y-1">
              <label htmlFor="displayName" className="block text-sm font-extrabold">
                Your Name (Required so family sees your real name!)
              </label>
              <input
                id="displayName"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Jordan Miller"
                className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] px-4 py-3 min-h-[48px]"
              />
              <p className="text-xs font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-3 py-1.5">
                So your family sees your real name instead of your email address!
              </p>
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="email" className="block text-sm font-extrabold">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] px-4 py-3 min-h-[52px]"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="tap-target w-full min-h-[54px] rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-lg flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Mail className="w-5 h-5" />
            {sending ? "Creating link..." : "Send My Magic Link"}
          </button>

          {message && (
            <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 text-sm font-medium space-y-2.5 text-[#231F1D]">
              <p>{message}</p>
              {previewUrl && (
                <div className="space-y-2">
                  <a
                    href={previewUrl}
                    className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold px-4 py-2.5 flex items-center justify-center gap-2"
                  >
                    Open One-Tap Sign-In Link
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={copyPreviewLink}
                    className="tap-target w-full rounded-xl bg-white border border-[#E6DDD0] text-[#231F1D] font-bold px-4 py-2.5 flex items-center justify-center gap-2"
                  >
                    <Copy className="w-4 h-4" />
                    Copy Sign-In Link
                  </button>
                </div>
              )}
            </div>
          )}
        </form>

        <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 text-xs font-semibold text-[#14532D] flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-[#1E6B52] shrink-0" />
          <span>
            Invite-only &amp; hidden from search engines. Photos stay inside your private Google Cloud Storage vault — never public, never downloadable.
          </span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#FBF9F5]">
          <p className="font-bold text-[#231F1D]">Loading sign-in...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
