import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Public-safe invite preview — exposes ONLY Circle name, whether Host approval
 * is required, and the optional family security question. Zero member data!
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });

  const res = await query<{
    name: string;
    require_approval: boolean;
    security_question: string | null;
  }>(
    `SELECT name, COALESCE(require_approval, true) AS require_approval, security_question
       FROM circles
      WHERE invite_token = $1
      LIMIT 1`,
    [token]
  );

  if (!res.rows[0]) {
    return NextResponse.json({ error: "Invite link not found or expired." }, { status: 404 });
  }

  return NextResponse.json({
    circleName: String(res.rows[0].name),
    requireApproval: Boolean(res.rows[0].require_approval),
    securityQuestion: res.rows[0].security_question
      ? String(res.rows[0].security_question)
      : null,
  });
}
