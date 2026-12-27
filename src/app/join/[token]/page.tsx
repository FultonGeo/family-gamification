"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Users, Sparkles, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { looksLikeEmailName, RELATIONSHIP_GROUPS } from "@/lib/relationships";

export default function JoinCirclePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { user, refreshSession, setActiveCircleId, showToast } = useApp();
  const [displayName, setDisplayName] = useState("");
  const [relationship, setRelationship] = useState("Family Member");
  const [joinAnswer, setJoinAnswer] = useState("");
  const [circleName, setCircleName] = useState<string | null>(null);
  const [requireApproval, setRequireApproval] = useState(true);
  const [securityQuestion, setSecurityQuestion] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const token = String(params.token || "");

  useEffect(() => {
    if (user?.displayName && !displayName) {
      setDisplayName(looksLikeEmailName(user.displayName, user.email) ? "" : user.displayName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/circles/invite-info?token=${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setCircleName(d.circleName);
          setRequireApproval(Boolean(d.requireApproval));
          setSecurityQuestion(d.securityQuestion || null);
        }
      })
      .catch(() => {});
  }, [token]);

  const handleJoin = async () => {
    setJoining(true);
    setError(null);
    try {
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken: token,
          displayName: displayName.trim() || undefined,
          relationshipLabel: relationship,
          joinAnswer: joinAnswer.trim() || undefined,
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
      setJoining(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FBF9F5] text-[#231F1D] flex items-center justify-center p-5 safe-pt safe-pb">
      <div className="fqh-card w-full max-w-md p-6 space-y-5 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#C2410C] text-white flex items-center justify-center mx-auto shadow">
          <Users className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold">
          {circleName ? `Join ${circleName}` : "You're Invited to a Family Circle!"}
        </h1>
        {requireApproval && (
          <p className="text-xs font-semibold text-[#14532D] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-2.5 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#1E6B52] shrink-0" />
            Host-verified Circle — the host approves every newcomer for family privacy.
          </p>
        )}

        {user ? (
          <div className="space-y-3.5 text-left">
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
                Who are you to the Circle host?
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3 min-h-[48px]"
              >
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
            </div>
            {securityQuestion && (
              <div>
                <label className="block text-sm font-bold mb-1 text-[#9A3412]">
                  Family Verification Question:
                </label>
                <p className="text-xs font-semibold text-[#5C5550] mb-1">{securityQuestion}</p>
                <input
                  type="text"
                  value={joinAnswer}
                  onChange={(e) => setJoinAnswer(e.target.value)}
                  placeholder="Your answer for the host..."
                  className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FBF9F5] p-3"
                />
              </div>
            )}
            <button
              onClick={handleJoin}
              disabled={joining}
              className="tap-target w-full rounded-2xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-lg py-3"
            >
              {joining
                ? "Submitting..."
                : requireApproval
                ? "Request Host Approval"
                : "Join Family Circle"}
            </button>
          </div>
        ) : (
          <button
            onClick={() => router.push(`/login?invite=${encodeURIComponent(token)}`)}
            className="tap-target w-full rounded-2xl bg-[#231F1D] text-white font-extrabold text-lg py-3 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-5 h-5 text-[#FCD34D]" />
            Sign In to Request Invite
          </button>
        )}

        {error && <p className="text-sm font-bold text-[#9A3412]">{error}</p>}
      </div>
    </div>
  );
}
