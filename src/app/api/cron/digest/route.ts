import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureScheduledQuests } from "@/lib/quest-scheduler";

/**
 * Automated fallback digest endpoint for inactive members (>48 hours).
 * Sends batch email digests via Resend when RESEND_API_KEY is configured.
 * Protected by optional CRON_SECRET bearer header.
 */
export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const inactiveRes = await query<{
    id: string;
    display_name: string;
    email: string;
    last_active_at: string;
  }>(
    `SELECT u.id, u.display_name, u.email, u.last_active_at
       FROM users u
      WHERE u.last_active_at < now() - interval '48 hours'
        AND NOT EXISTS (
          SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = u.id
        )`
  );

  const sent: string[] = [];
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const from = process.env.EMAIL_FROM || "Family Quest Hub <onboarding@resend.dev>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://family-quest-hub.local";
    for (const member of inactiveRes.rows) {
      if (member.email.endsWith(".demo")) continue;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [member.email],
          subject: "Your family shared new memories in Family Quest Hub",
          html: `<p>Hi ${member.display_name},</p><p>It's been a couple of days — stop by <a href="${appUrl}">Family Quest Hub</a> to hear new stories and play this week's quest.</p>`,
        }),
      });
      if (res.ok) sent.push(member.email);
    }
  }

  const circlesRes = await query<{ id: string }>("SELECT id FROM circles");
  let scheduledCircles = 0;
  for (const c of circlesRes.rows) {
    try {
      await ensureScheduledQuests(String(c.id));
      scheduledCircles += 1;
    } catch {
      // continue scheduling other circles
    }
  }

  return NextResponse.json({
    ok: true,
    scheduledCircles,
    eligibleInactiveMembers: inactiveRes.rows.length,
    emailsSent: sent.length,
    resendConfigured: Boolean(resendKey),
  });
}
