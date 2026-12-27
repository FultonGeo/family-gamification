import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAiOwnerEmail } from "@/lib/ai-guard";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Zero-AI-cost read endpoint for saved AI artifacts:
 * - Regular family members ONLY see artifacts the app owner has explicitly published (`is_published = true`).
 * - The app owner sees all artifacts (draft + published).
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const typeFilter = req.nextUrl.searchParams.get("type");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const isOwner = isAiOwnerEmail(user.email);
  const conditions = ["circle_id = $1"];
  const params: unknown[] = [circleId];

  if (!isOwner) {
    conditions.push("is_published = true");
  }
  if (typeFilter) {
    params.push(typeFilter);
    conditions.push(`artifact_type = $${params.length}`);
  }

  const res = await query(
    `SELECT id, artifact_type, title, summary, payload, is_published, created_at
       FROM ai_artifacts
      WHERE ${conditions.join(" AND ")}
      ORDER BY created_at DESC
      LIMIT 25`,
    params
  );

  return NextResponse.json({
    artifacts: res.rows.map((a) => ({
      id: String(a.id),
      artifactType: String(a.artifact_type),
      title: String(a.title),
      summary: a.summary ? String(a.summary) : null,
      payload: (a.payload as Record<string, unknown>) || {},
      isPublished: Boolean(a.is_published),
      createdAt: new Date(String(a.created_at)).toISOString(),
    })),
  });
}

const patchSchema = z.object({
  id: z.string().uuid(),
  isPublished: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiOwnerEmail(user.email)) {
    return NextResponse.json({ error: "Owner only." }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const res = await query(
    "UPDATE ai_artifacts SET is_published = $2 WHERE id = $1 RETURNING id, is_published",
    [parsed.data.id, parsed.data.isPublished]
  );
  if (!res.rows[0]) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({ ok: true, id: res.rows[0].id, isPublished: Boolean(res.rows[0].is_published) });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiOwnerEmail(user.email)) {
    return NextResponse.json({ error: "Owner only." }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await query("DELETE FROM ai_artifacts WHERE id = $1", [id]);
  return NextResponse.json({ ok: true });
}
