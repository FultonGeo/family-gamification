import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { generateOpaqueToken, getOriginFromRequest, hashToken } from "@/lib/auth";
import { sendMagicLinkEmail } from "@/lib/email";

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

    const emailResult = await sendMagicLinkEmail({
      to: email,
      verifyUrl,
      expiresNote: "This link expires in 15 minutes and can only be used once.",
    });

    if (emailResult.sentVia === "preview") {
      return NextResponse.json({
        ok: true,
        sentVia: "preview",
        previewUrl: verifyUrl,
        message: emailResult.message,
      });
    }

    return NextResponse.json({
      ok: true,
      sentVia: emailResult.sentVia,
      message: emailResult.message,
    });
  } catch (err) {
    console.error("magic-link error:", err);
    return NextResponse.json({ error: "Failed to create or send sign-in link." }, { status: 500 });
  }
}
