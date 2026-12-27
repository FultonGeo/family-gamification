"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Users, ShieldCheck, Mail, ArrowRight, Copy, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/AppContext";
import {
  ALL_RELATIONSHIPS,
  looksLikeEmailName,
  RELATIONSHIP_GROUPS,
} from "@/lib/relationships";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function JoinCircleInner() {
  const params = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, refreshSession, setActiveCircleId, showToast } = useApp();

  const token = String(params.token || "");
  const invitedRel = (searchParams.get("rel") || "").trim();
  const invitedName = (searchParams.get("name") || "").trim();
  const invitedByRaw = (searchParams.get("by") || "").trim();
  const invitedByUserId = UUID_RE.test(invitedByRaw) ? invitedByRaw : undefined;

  const [displayName, setDisplayName] = useState(invitedName);
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState(invitedRel || "Family Member");
  const [circleName, setCircleName] = useState<string | null>(null);
  const [requireApproval, setRequireApproval] = useState(true);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const relIsCustom = Boolean(invitedRel) && !ALL_RELATIONSHIPS.includes(invitedRel);

  useEffect(() => {
    if (user?.displayName && !displayName) {
      setDisplayName(
        invitedName || (looksLikeEmailName(user.displayName, user.email) ? "" : user.displayName)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/circles/invite-info?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          setInviteError(d.error || "Invite link not found or expired.");
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d) {
          setCircleName(d.circleName);
          setRequireApproval(Boolean(d.requireApproval));
        }
      })
      .catch(() => {});
  }, [token]);

  const handleJoinSignedIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken: token,
          displayName: displayName.trim() || undefined,
          relationshipLabel: relationship,
          invitedByUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join Circle");
      await refreshSession();
      if (data.pending) {
        showToast("Request sent! Waiting for your family host to approve.");
      } else {
        setActiveCircleId(data.circleId);
        showToast(`Joined ${data.circleName}!`);
      }
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join Circle");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !email.trim()) return;
    setSubmitting(true);
    setError(null);
    setSentMessage(null);
    setPreviewUrl(null);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          displayName: displayName.trim(),
          inviteToken: token,
          relationshipLabel: relationship,
          invitedByUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send sign-in link");
      setSentMessage(data.message);
      if (data.previewUrl) setPreviewUrl(data.previewUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send sign-in link");
    } finally {
      setSubmitting(false);
    }
  };

  const copyPreviewLink = async () => {
    if (!previewUrl) return;
    await navigator.clipboard.writeText(previewUrl);
    showToast("Sign-in link copied!");
  };

  const loginFallbackParams = new URLSearchParams({ invite: token });
  if (invitedRel) loginFallbackParams.set("rel", invitedRel);
  if (invitedName) loginFallbackParams.set("name", invitedName);
  if (invitedByUserId) loginFallbackParams.set("by", invitedByUserId);

  return (
    <div className="min-h-dvh bg-[#FBF9F5] text-[#231F1D] flex items-center justify-center p-5 safe-pt safe-pb">
      <div className="fqh-card w-full max-w-md p-6 space-y-5 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#C2410C] text-white flex items-center justify-center mx-auto shadow">
          <Users className="w-8 h-8" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold">
            {circleName ? `Join ${circleName}` : "You're Invited to a Family Circle!"}
          </h1>
          <p className="text-xs text-[#5C5550]">
            Enter your info below — no password needed.
          </p>
        </div>

        {inviteError ? (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-semibold text-[#9A3412]">
            {inviteError}
          </div>
        ) : (
          <>
            {requireApproval && (
              <p className="text-xs font-semibold text-[#14532D] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-2.5 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#1E6B52] shrink-0" />
                Host-verified Circle — the host approves every newcomer for family privacy.
              </p>
            )}

            {user ? (
              <form onSubmit={handleJoinSignedIn} className="space-y-3.5 text-left">
                <div>
                  <label className="block text-sm font-bold mb-1">
                    Your Name (what family members see)
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Jordan Miller"
                    className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3"
                  />
                  {looksLikeEmailName(user.displayName, user.email) && (
                    <p className="mt-1 text-xs font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-2.5 py-1.5">
                      Right now your profile looks like an email — add your real name above so everyone knows it&apos;s you!
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1">
                    Who are you to the family?
                  </label>
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
                  >
                    {relIsCustom && <option value={invitedRel}>{invitedRel}</option>}
                    {RELATIONSHIP_GROUPS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {invitedRel && (
                    <p className="mt-1 text-[11px] font-semibold text-[#1E6B52] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Pre-filled by your invite — you can change this anytime.
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-lg py-3 disabled:opacity-60"
                >
                  {submitting
                    ? "Submitting..."
                    : requireApproval
                    ? "Request Host Approval"
                    : "Join Family Circle"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRequestMagicLink} className="space-y-3.5 text-left">
                <div>
                  <label htmlFor="join-name" className="block text-sm font-bold mb-1">
                    Your Name
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Jordan Miller"
                    className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
                  />
                </div>
                <div>
                  <label htmlFor="join-email" className="block text-sm font-bold mb-1">
                    Your Email Address
                  </label>
                  <input
                    id="join-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
                  />
                </div>
                <div>
                  <label htmlFor="join-rel" className="block text-sm font-bold mb-1">
                    Who are you to the family?
                  </label>
                  <select
                    id="join-rel"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
                  >
                    {relIsCustom && <option value={invitedRel}>{invitedRel}</option>}
                    {RELATIONSHIP_GROUPS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {invitedRel && (
                    <p className="mt-1 text-[11px] font-semibold text-[#1E6B52] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Pre-filled by your invite — you can change this anytime.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !displayName.trim() || !email.trim()}
                  className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-base py-3 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Mail className="w-5 h-5" />
                  {submitting
                    ? "Sending Link..."
                    : requireApproval
                    ? "Send Sign-In Link & Request Access"
                    : "Send Sign-In Link & Join"}
                </button>

                {sentMessage && (
                  <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 text-sm font-medium space-y-2.5 text-[#231F1D]">
                    <p>{sentMessage}</p>
                    {previewUrl && (
                      <div className="space-y-2">
                        <a
                          href={previewUrl}
                          className="tap-target w-full rounded-xl bg-[#231F1D] text-white font-extrabold px-4 py-2.5 flex items-center justify-center gap-2"
                        >
                          Open Sign-In Link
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

                <p className="text-center text-xs text-[#5C5550] pt-1">
                  Already have an account?{" "}
                  <Link
                    href={`/login?${loginFallbackParams.toString()}`}
                    className="font-bold text-[#C2410C] underline"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            )}
          </>
        )}

        {error && <p className="text-sm font-bold text-[#9A3412]">{error}</p>}
      </div>
    </div>
  );
}

export default function JoinCirclePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#FBF9F5]">
          <p className="font-bold text-[#231F1D]">Loading invite...</p>
        </div>
      }
    >
      <JoinCircleInner />
    </Suspense>
  );
}
