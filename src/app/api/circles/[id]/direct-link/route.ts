import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertCircleMember,
  generateOpaqueToken,
  getCurrentUserFromRequest,
  getOriginFromRequest,
  hashToken,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { sendMagicLinkEmail } from "@/lib/email";

const bodySchema = z.object({
  email: z.string().email().max(200),
  displayName: z.string().min(1).max(80),
  relationshipLabel: z.string().min(1).max(80).default("Family Member"),
  isSeniorVip: z.boolean().default(false),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid name and email address." },
      { status: 400 }
    );
  }

  try {
    const circleRes = await query<{ name: string; invite_token: string }>(
      "SELECT name, invite_token FROM circles WHERE id = $1 LIMIT 1",
      [circleId]
    );
    const circle = circleRes.rows[0];
    if (!circle) {
      return NextResponse.json({ error: "Circle not found." }, { status: 404 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const displayName = parsed.data.displayName.trim();
    const relationshipLabel = parsed.data.relationshipLabel.trim();
    const isSeniorVip = parsed.data.isSeniorVip;

    const prefs = isSeniorVip
      ? { largeText: true, audioHints: true, highContrast: false }
      : { largeText: false, audioHints: false, highContrast: false };

    // Upsert user with pre-configured name & optional Senior VIP accessibility prefs
    const upsertedUser = await query<{ id: string }>(
      `INSERT INTO users (display_name, email, is_senior_vip, accessibility_prefs)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (email) DO UPDATE SET
         display_name = COALESCE(NULLIF($1, ''), users.display_name),
         is_senior_vip = CASE WHEN $3 THEN true ELSE users.is_senior_vip END,
         accessibility_prefs = CASE
           WHEN $3 THEN jsonb_build_object(
             'largeText', true,
             'audioHints', true,
             'highContrast', COALESCE((users.accessibility_prefs->>'highContrast')::boolean, false)
           )
           ELSE users.accessibility_prefs
         END
       RETURNING id`,
      [displayName, email, isSeniorVip, JSON.stringify(prefs)]
    );

    const invitedUserId = upsertedUser.rows[0].id;
    await query(
      `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role, status)
       VALUES ($1, $2, $3, $4, 'approved')
       ON CONFLICT (circle_id, user_id) DO UPDATE SET
         relationship_label = EXCLUDED.relationship_label,
         status = 'approved',
         role = CASE WHEN $4 = 'vip' THEN 'vip' ELSE circle_memberships.role END`,
      [circleId, invitedUserId, relationshipLabel, isSeniorVip ? "vip" : "member"]
    );

    // 24-hour single-use direct sign-in & join link
    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await query(
      `INSERT INTO auth_magic_links (email, token_hash, invite_token, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [email, tokenHash, circle.invite_token, expiresAt]
    );

    const origin = getOriginFromRequest(req);
    const directSignInUrl = `${origin}/api/auth/verify?token=${encodeURIComponent(rawToken)}`;

    const emailResult = await sendMagicLinkEmail({
      to: email,
      verifyUrl: directSignInUrl,
      subject: `${user.displayName} invited you to ${circle.name} on Family Quest Hub`,
      heading: `Welcome, ${displayName}!`,
      bodyText: `${user.displayName} invited you to join <strong>${circle.name}</strong> — our private family map, voice vault, and weekly games. Tap the button below to jump straight in (no password needed).`,
      buttonText: `Open ${circle.name}`,
      expiresNote: "This personal one-tap link works once and expires in 24 hours.",
    });

    return NextResponse.json({
      ok: true,
      directSignInUrl,
      sentVia: emailResult.sentVia,
      message:
        emailResult.sentVia === "preview"
          ? `One-tap link ready for ${displayName}! Send it by text/iMessage or copy it below.`
          : `Link emailed to ${email}! You can also text the direct link below.`,
    });
  } catch (err) {
    console.error("direct-link error:", err);
    return NextResponse.json({ error: "Could not create direct sign-in link." }, { status: 500 });
  }
}
