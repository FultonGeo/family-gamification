import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  attachSessionCookie,
  createSession,
  isDemoLoginEnabled,
  mapUserRow,
} from "@/lib/auth";

const bodySchema = z.object({
  email: z.enum([
    "nick@familyquest.demo",
    "dad@familyquest.demo",
    "elena@familyquest.demo",
    "sam@familyquest.demo",
  ]),
});

export async function POST(req: NextRequest) {
  if (!isDemoLoginEnabled()) {
    return NextResponse.json({ error: "Demo login is disabled." }, { status: 403 });
  }

  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo persona." }, { status: 400 });
    }

    const userRes = await query(
      `SELECT id, display_name, email, phone, avatar_url, city_label,
              ST_Y(home_point) AS lat, ST_X(home_point) AS lng,
              xp, active_title, unlocked_titles, is_senior_vip,
              accessibility_prefs, last_active_at
         FROM users
        WHERE email = $1
        LIMIT 1`,
      [parsed.data.email]
    );

    if (!userRes.rows[0]) {
      return NextResponse.json(
        { error: "Demo family has not been seeded yet. Run npm run db:setup." },
        { status: 404 }
      );
    }

    const user = mapUserRow(userRes.rows[0]);
    const { sessionToken, refreshToken, expiresAt } = await createSession(user.id);

    const res = NextResponse.json({ ok: true, user, refreshToken });
    attachSessionCookie(res, sessionToken, expiresAt, req);
    return res;
  } catch (err) {
    console.error("demo login error:", err);
    return NextResponse.json({ error: "Could not start demo session." }, { status: 500 });
  }
}
