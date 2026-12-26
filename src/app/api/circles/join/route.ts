import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

const joinSchema = z.object({
  inviteToken: z.string().min(3).max(120),
  relationshipLabel: z.string().min(1).max(80).default("Family Member"),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = joinSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite code." }, { status: 400 });
  }

  const circleRes = await query<{ id: string; name: string }>(
    "SELECT id, name FROM circles WHERE invite_token = $1 LIMIT 1",
    [parsed.data.inviteToken.trim()]
  );
  if (!circleRes.rows[0]) {
    return NextResponse.json({ error: "Invite link not found or expired." }, { status: 404 });
  }

  const circle = circleRes.rows[0];
  await query(
    `INSERT INTO circle_memberships (circle_id, user_id, relationship_label, role)
     VALUES ($1, $2, $3, 'member')
     ON CONFLICT (circle_id, user_id) DO UPDATE SET relationship_label = EXCLUDED.relationship_label`,
    [circle.id, user.id, parsed.data.relationshipLabel.trim()]
  );

  return NextResponse.json({ ok: true, circleId: circle.id, circleName: circle.name });
}
