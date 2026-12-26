import nodemailer from "nodemailer";

export interface MagicLinkEmailResult {
  sentVia: "resend" | "smtp" | "preview";
  message: string;
}

export async function sendMagicLinkEmail(opts: {
  to: string;
  verifyUrl: string;
  subject?: string;
  heading?: string;
  bodyText?: string;
  buttonText?: string;
  expiresNote?: string;
}): Promise<MagicLinkEmailResult> {
  const subject = opts.subject || "Your Family Quest Hub Sign-In Link";
  const heading = opts.heading || "Family Quest Hub";
  const bodyText =
    opts.bodyText ||
    "Tap the button below to jump straight into your family's map, voice vault, and quests. No password needed!";
  const buttonText = opts.buttonText || "Open Family Quest Hub";
  const expiresNote =
    opts.expiresNote || "This link expires soon and can only be used once.";

  const plainBody = bodyText.replace(/<[^>]+>/g, "");
  const text = `${heading}\n\n${plainBody}\n\n${buttonText}: ${opts.verifyUrl}\n\n${expiresNote}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #F5EFE6; color: #1C1917; border-radius: 16px;">
      <h1 style="font-size: 24px; margin-bottom: 12px;">${heading}</h1>
      <p style="font-size: 18px; line-height: 1.5;">${bodyText}</p>
      <p style="margin: 28px 0;">
        <a href="${opts.verifyUrl}" style="background: #D97706; color: #ffffff; padding: 14px 24px; border-radius: 12px; font-size: 18px; font-weight: 700; text-decoration: none; display: inline-block;">${buttonText}</a>
      </p>
      <p style="font-size: 14px; color: #57534E;">${expiresNote}</p>
    </div>
  `;

  // Priority 1: Resend API
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const from =
      process.env.EMAIL_FROM ||
      "Family Quest Hub <contact@getagenticschema.com>";
    const sendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [opts.to], subject, html, text }),
    });
    if (!sendRes.ok) {
      const errText = await sendRes.text();
      console.error("Resend email failed:", errText);
      throw new Error("Could not send sign-in email via Resend.");
    }
    return {
      sentVia: "resend",
      message: `Check ${opts.to} for your one-tap sign-in link.`,
    };
  }

  // Priority 2: SMTP / Gmail App Password via nodemailer
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const from = process.env.EMAIL_FROM || `Family Quest Hub <${smtpUser}>`;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure: port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({ from, to: opts.to, subject, html, text });
    return {
      sentVia: "smtp",
      message: `Check ${opts.to} for your one-tap sign-in link.`,
    };
  }

  // Priority 3: Graceful preview fallback
  return {
    sentVia: "preview",
    message:
      "Email delivery isn't connected yet. Tap or copy your one-time sign-in link below — or add Resend / Gmail SMTP env vars to email links automatically.",
  };
}
