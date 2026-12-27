import { NextRequest, NextResponse } from "next/server";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { findPotentialDuplicateMemorials } from "@/lib/memorial-match";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  const fullName = req.nextUrl.searchParams.get("fullName") || "";
  const maidenName = req.nextUrl.searchParams.get("maidenName") || "";
  const nicknamesRaw = req.nextUrl.searchParams.get("nicknames") || "";
  const relationshipSummary = req.nextUrl.searchParams.get("relationship") || "";
  const birthYearRaw = req.nextUrl.searchParams.get("birthYear");
  const passingYearRaw = req.nextUrl.searchParams.get("passingYear");

  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (!fullName.trim() && !maidenName.trim() && !relationshipSummary.trim()) {
    return NextResponse.json({ matches: [] });
  }

  const existingRes = await query(
    `SELECT m.id, m.full_name, m.maiden_name, m.nicknames, m.relationship_summary,
            m.birth_year, m.passing_year, u.display_name AS created_by_name
       FROM memorials m JOIN users u ON u.id = m.created_by
      WHERE m.circle_id = $1`,
    [circleId]
  );

  const matches = findPotentialDuplicateMemorials(
    {
      fullName,
      maidenName,
      nicknames: nicknamesRaw.split(",").map((s) => s.trim()).filter(Boolean),
      relationshipSummary,
      birthYear: birthYearRaw ? Number(birthYearRaw) || null : null,
      passingYear: passingYearRaw ? Number(passingYearRaw) || null : null,
    },
    existingRes.rows.map((r) => ({
      id: String(r.id),
      fullName: String(r.full_name),
      maidenName: r.maiden_name ? String(r.maiden_name) : null,
      nicknames: Array.isArray(r.nicknames) ? r.nicknames.map(String) : [],
      relationshipSummary: r.relationship_summary ? String(r.relationship_summary) : null,
      birthYear: r.birth_year !== null ? Number(r.birth_year) : null,
      passingYear: r.passing_year !== null ? Number(r.passing_year) : null,
      createdByName: String(r.created_by_name),
    }))
  );

  return NextResponse.json({ matches });
}
