import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

const subSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const deleteSchema = z.object({
  endpoint: z.string().url().max(2000).optional(),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const res = await query<{ endpoint: string }>(
    "SELECT endpoint FROM push_subscriptions WHERE user_id = $1",
    [user.id]
  );

  const endpoints = res.rows.map((r) => String(r.endpoint));
  return NextResponse.json({
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
    subscribedCount: endpoints.length,
    endpoints,
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = subSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
  }

  await query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [user.id, parsed.data.endpoint, parsed.data.keys.p256dh, parsed.data.keys.auth]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let endpoint: string | undefined;
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const parsed = deleteSchema.safeParse(JSON.parse(raw));
      if (parsed.success) endpoint = parsed.data.endpoint;
    }
  } catch {
    // Allow empty body to remove all user subscriptions
  }

  if (endpoint) {
    await query(
      "DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2",
      [user.id, endpoint]
    );
  } else {
    await query("DELETE FROM push_subscriptions WHERE user_id = $1", [user.id]);
  }

  return NextResponse.json({ ok: true });
}
