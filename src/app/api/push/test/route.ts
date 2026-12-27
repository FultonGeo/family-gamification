import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { isPushConfigured, sendPushToUsers } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "Push alerts are not configured on the server yet." },
      { status: 503 }
    );
  }

  const result = await sendPushToUsers({
    userIds: [user.id],
    ignoreMute: true,
    buildPayload: () => ({
      title: "🔔 Family Quest Hub Alerts Work!",
      body: "You'll get instant pings when family waves, posts a memory, or takes a game turn.",
      url: "/",
      tag: "fqh-test",
    }),
  });

  return NextResponse.json({ ok: true, ...result });
}
