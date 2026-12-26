"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Users, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppContext";

export default function JoinCirclePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { user, refreshSession, setActiveCircleId, showToast } = useApp();
  const [relationship, setRelationship] = useState("Family Member");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const token = String(params.token || "");

  const handleJoin = async () => {
    setJoining(true);
    setError(null);
    try {
      const res = await fetch("/api/circles/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteToken: token, relationshipLabel: relationship }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join Circle");
      await refreshSession();
      setActiveCircleId(data.circleId);
      showToast(`Joined ${data.circleName}!`);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join Circle");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F5EFE6] flex items-center justify-center p-5 safe-pt safe-pb">
      <div className="fqh-card w-full max-w-md p-6 space-y-5 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#0B1221] text-amber-400 flex items-center justify-center mx-auto">
          <Users className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold">You&apos;re Invited to a Family Circle!</h1>
        <p className="text-base text-[#57534E]">
          Invite code: <code className="font-bold text-[#1C1917]">{token}</code>
        </p>

        {user ? (
          <div className="space-y-4 text-left">
            <div>
              <label className="block text-sm font-bold mb-1">
                How are you related? (e.g., &ldquo;Nick&apos;s Dad&rdquo;, &ldquo;Cousin Maya&rdquo;)
              </label>
              <input
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-2xl border-2 border-[#E4D8C8] bg-white p-3"
              />
            </div>
            <button
              onClick={handleJoin}
              disabled={joining}
              className="tap-target w-full rounded-2xl bg-[#D97706] text-white font-extrabold text-lg py-3"
            >
              {joining ? "Joining Circle..." : "Join Family Circle"}
            </button>
          </div>
        ) : (
          <button
            onClick={() => router.push(`/login?invite=${encodeURIComponent(token)}`)}
            className="tap-target w-full rounded-2xl bg-[#0B1221] text-amber-300 font-extrabold text-lg py-3 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-5 h-5" />
            Sign In to Accept Invite
          </button>
        )}

        {error && <p className="text-sm font-bold text-[#9A3412]">{error}</p>}
      </div>
    </div>
  );
}
