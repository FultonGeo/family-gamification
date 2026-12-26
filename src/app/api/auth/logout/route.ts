import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, hashToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(req: NextRequest) {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await query("DELETE FROM user_sessions WHERE session_token_hash = $1", [
      hashToken(rawToken),
    ]).catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, req);
  return res;
}
