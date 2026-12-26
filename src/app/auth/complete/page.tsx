"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { saveRefreshToken, useApp } from "@/components/AppContext";

function CompleteInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { refreshSession, setActiveCircleId } = useApp();

  useEffect(() => {
    const rt = params.get("rt");
    const circle = params.get("circle");
    (async () => {
      if (rt) {
        await saveRefreshToken(rt);
      }
      if (circle) {
        setActiveCircleId(circle);
      }
      await refreshSession();
      router.replace("/");
    })();
  }, [params, refreshSession, setActiveCircleId, router]);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#F5EFE6] p-6">
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-2xl bg-[#0B1221] text-amber-400 flex items-center justify-center mx-auto">
          <Sparkles className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold">Signing you in securely...</h1>
      </div>
    </div>
  );
}

export default function AuthCompletePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F5EFE6]" />}>
      <CompleteInner />
    </Suspense>
  );
}
