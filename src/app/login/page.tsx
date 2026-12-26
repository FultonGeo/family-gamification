"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, Sparkles, ArrowRight, HeartHandshake } from "lucide-react";
import { saveRefreshToken, useApp } from "@/components/AppContext";

const DEMO_PERSONAS = [
  {
    email: "nick@familyquest.demo",
    name: "Nick",
    role: "Circle Host • Columbus, OH",
    accent: "bg-[#0B1221] text-amber-300",
  },
  {
    email: "dad@familyquest.demo",
    name: "Dad (George)",
    role: "VIP Senior Mode (Large Text + Audio Hints)",
    accent: "bg-amber-500 text-[#0B1221]",
  },
  {
    email: "elena@familyquest.demo",
    name: "Elena",
    role: "Sister • Austin, TX",
    accent: "bg-[#047857] text-white",
  },
  {
    email: "sam@familyquest.demo",
    name: "Sam",
    role: "Grandson • Seattle, WA",
    accent: "bg-[#C2410C] text-white",
  },
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const inviteToken = params.get("invite") || undefined;
  const errParam = params.get("error");
  const { refreshSession, demoEnabled, showToast } = useApp();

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

  const enterDemo = async (demoEmail: string, name: string) => {
    setSending(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Demo login failed");
      if (data.refreshToken) {
        await saveRefreshToken(data.refreshToken);
      }
      await refreshSession();
      showToast(`Welcome home, ${name}!`);
      router.replace("/");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not enter demo");
    } finally {
      setSending(false);
    }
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
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-sm font-medium space-y-2">
              <p>{message}</p>
              {previewUrl && (
                <a
                  href={previewUrl}
                  className="tap-target w-full rounded-xl bg-[#0B1221] text-amber-300 font-bold px-4 py-2.5 flex items-center justify-center gap-2"
                >
                  Open One-Tap Sign-In Link
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}
            </div>
          )}
        </form>

        {(demoEnabled || true) && (
          <div className="fqh-card p-5 space-y-3">
            <div className="flex items-center gap-2 font-extrabold text-base">
              <HeartHandshake className="w-5 h-5 text-amber-700" />
              Try the Seeded Fulton Family Demo
            </div>
            <p className="text-sm text-[#57534E]">
              Jump right in as any generation — try <strong>Dad (George)</strong> to preview Large Text &amp; Audio Hints!
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.email}
                  type="button"
                  disabled={sending}
                  onClick={() => enterDemo(p.email, p.name)}
                  className={`tap-target w-full rounded-2xl px-4 py-3 text-left flex items-center justify-between transition shadow-sm ${p.accent} disabled:opacity-60`}
                >
                  <div>
                    <div className="font-extrabold text-base leading-tight">{p.name}</div>
                    <div className="text-xs opacity-90">{p.role}</div>
                  </div>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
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
