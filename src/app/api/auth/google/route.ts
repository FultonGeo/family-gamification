import { NextResponse } from "next/server";

export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      {
        configured: false,
        message:
          "Optional Google Sign-In isn't configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable it, or use passwordless Magic Links right now.",
      },
      { status: 501 }
    );
  }
  return NextResponse.json({
    configured: true,
    message: "Google OAuth credentials detected. Connect callback URI /api/auth/google/callback in Google Cloud Console.",
  });
}
