import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { generateOpaqueToken, getOriginFromRequest, hashToken } from "@/lib/auth";

const bodySchema = z.object({
  email: z.string().email().max(200),
  inviteToken: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const inviteToken = parsed.data.inviteToken?.trim() || null;
    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await query(
      `INSERT INTO auth_magic_links (email, token_hash, invite_token, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [email, tokenHash, inviteToken, expiresAt]
    );

    const origin = getOriginFromRequest(req);
    const verifyUrl = `${origin}/api/auth/verify?token=${encodeURIComponent(rawToken)}`;

    // Send real email via Resend when configured
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const from = process.env.EMAIL_FROM || "Family Quest Hub <onboarding@resend.dev>";
      const sendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: "Your Family Quest Hub Sign-In Link",
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #F5EFE6; color: #1C1917; border-radius: 16px;">
              <h1 style="font-size: 24px; margin-bottom: 12px;">Family Quest Hub</h1>
              <p style="font-size: 18px; line-height: 1.5;">Tap the button below to jump straight into your family's map, voice vault, and quests. No password needed!</p>
              <p style="margin: 28px 0;">
                <a href="${verifyUrl}" style="background: #D97706; color: #ffffff; padding: 14px 24px; border-radius: 12px; font-size: 18px; font-weight: 700; text-decoration: none; display: inline-block;">Open Family Quest Hub</a>
              </p>
              <p style="font-size: 14px; color: #57534E;">This link expires in 15 minutes and can only be used once.</p>
            </div>
          `,
        }),
      });
      if (!sendRes.ok) {
        const errText = await sendRes.text();
        console.error("Resend email failed:", errText);
        return NextResponse.json(
          { error: "Could not send sign-in email right now. Please try again." },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        sentVia: "email",
        message: `Check ${email} for your one-tap sign-in link.`,
      });
    }

    // Immediate testing preview when RESEND_API_KEY is not configured yet
    return NextResponse.json({
      ok: true,
      sentVia: "preview",
      previewUrl: verifyUrl,
      message: "Magic link created! Email sending isn't configured yet, so use the one-tap preview link below.",
    });
  } catch (err) {
    console.error("magic-link error:", err);
    return NextResponse.json({ error: "Failed to create sign-in link." }, { status: 500 });
  }
}
