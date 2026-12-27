"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Home, Check, X } from "lucide-react";
import { useApp } from "./AppContext";

interface IncomingInvite {
  id: string;
  circleId: string;
  circleName: string;
  fromUserId: string;
  fromName: string;
  houseLabel: string | null;
  createdAt: string;
}

export function HouseholdInviteBanner() {
  const { user, circles, refreshSession, showToast } = useApp();
  const [invites, setInvites] = useState<IncomingInvite[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    if (!user || circles.length === 0) {
      setInvites([]);
      return;
    }
    try {
      const res = await fetch("/api/homes/share-invite", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setInvites(Array.isArray(data.incoming) ? data.incoming : []);
    } catch {
      // ignore network hiccup
    }
  }, [user, circles.length]);

  useEffect(() => {
    loadInvites();
    const onChanged = () => loadInvites();
    window.addEventListener("fqh:house-invites-changed", onChanged);
    return () => window.removeEventListener("fqh:house-invites-changed", onChanged);
  }, [loadInvites]);

  if (!user || invites.length === 0) return null;

  const respond = async (inv: IncomingInvite, action: "accept" | "decline") => {
    setBusyId(inv.id);
    try {
      const res = await fetch("/api/homes/share-invite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId: inv.id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not respond to invite.");

      if (action === "accept") {
        setInvites([]);
        await refreshSession();
        window.dispatchEvent(new Event("fqh:map-refresh"));
        showToast(`You now share a house with ${inv.fromName}!`);
      } else {
        setInvites((prev) => prev.filter((x) => x.id !== inv.id));
        showToast("Declined house share invite.");
      }
      window.dispatchEvent(new Event("fqh:house-invites-changed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update invite.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-[#FFF7ED] border-b border-[#FDBA74] px-3 py-2.5 z-30 space-y-2">
      {invites.map((inv) => {
        const busy = busyId === inv.id;
        return (
          <div
            key={inv.id}
            className="max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="flex items-start gap-2 min-w-0">
              <span className="mt-0.5 w-7 h-7 rounded-xl bg-[#C2410C] text-white flex items-center justify-center shrink-0">
                <Home className="w-4 h-4" />
              </span>
              <p className="text-xs font-semibold text-[#7C2D12] leading-snug">
                <strong className="font-extrabold">{inv.fromName}</strong> invited you to
                share their house{inv.houseLabel ? ` (${inv.houseLabel})` : ""} on the 3D
                map so you both appear under one home!
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 pl-9 sm:pl-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => respond(inv, "accept")}
                className="min-h-[36px] px-3 rounded-xl bg-[#1E6B52] hover:bg-[#16523F] text-white text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {busy ? "Updating..." : "Accept & Share"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => respond(inv, "decline")}
                className="min-h-[36px] px-2.5 rounded-xl bg-white border border-[#FDBA74] text-[#9A3412] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
              >
                <X className="w-3.5 h-3.5" />
                Decline
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
