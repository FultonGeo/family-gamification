import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAiOwnerEmail } from "@/lib/ai-guard";
import { ensureCircleSettingsSchema } from "@/lib/circle-settings-server";
import { query } from "@/lib/db";
import { generateOpaqueToken, getOriginFromRequest, hashToken } from "@/lib/auth";
import { sendMagicLinkEmail } from "@/lib/email";

const bodySchema = z.object({
  email: z.string().email().max(200),
  displayName: z.string().trim().max(80).optional(),
  inviteToken: z.string().max(120).optional(),
  relationshipLabel: z.string().trim().max(80).optional(),
  invitedByUserId: z.string().uuid().optional(),
});

/**
 * Closed Front Door:
 * Strangers cannot request Magic Links! Email must already belong to an existing
 * family account, an owner email, OR arrive with a valid Circle invite token.
 */
export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    await ensureCircleSettingsSchema();

    const email = parsed.data.email.trim().toLowerCase();
    const displayName = parsed.data.displayName?.trim() || null;
    const inviteToken = parsed.data.inviteToken?.trim() || null;
    const relationshipLabel = parsed.data.relationshipLabel?.trim() || null;
    const invitedByUserId = parsed.data.invitedByUserId || null;

    let allowed = isAiOwnerEmail(email);
    if (!allowed) {
      const existingUser = await query<{ id: string }>(
        "SELECT id FROM users WHERE lower(email) = $1 LIMIT 1",
        [email]
      );
      if (existingUser.rows[0]) allowed = true;
    }
    if (!allowed && inviteToken) {
      const validCircle = await query<{ id: string }>(
        "SELECT id FROM circles WHERE invite_token = $1 LIMIT 1",
        [inviteToken]
      );
      if (validCircle.rows[0]) allowed = true;
    }

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Family Quest Hub is private & invite-only. Ask your family host for a personal invite link to join!",
        },
        { status: 403 }
      );
    }

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await query(
      `INSERT INTO auth_magic_links (
         email, display_name, token_hash, invite_token, relationship_label, invited_by_user_id, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [email, displayName, tokenHash, inviteToken, relationshipLabel, invitedByUserId, expiresAt]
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
