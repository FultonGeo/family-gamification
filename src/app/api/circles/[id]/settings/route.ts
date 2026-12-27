import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertCircleHost,
  assertCircleMember,
  generateOpaqueToken,
  getCurrentUserFromRequest,
} from "@/lib/auth";
import { query } from "@/lib/db";
import {
  circleSettingsPatchSchema,
  DEFAULT_CIRCLE_SETTINGS,
  normalizeCircleSettings,
} from "@/lib/circle-settings";
import { ensureCircleSettingsSchema } from "@/lib/circle-settings-server";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await ensureCircleSettingsSchema();
  const isHost = membership.role === "owner" || membership.role === "admin";

  const res = await query<{
    id: string;
    name: string;
    circle_type: string;
    invite_token: string;
    require_approval: boolean;
    settings: unknown;
  }>(
    `SELECT id, name, circle_type, invite_token,
            COALESCE(require_approval, true) AS require_approval,
            settings
       FROM circles
      WHERE id = $1
      LIMIT 1`,
    [circleId]
  );

  const c = res.rows[0];
  if (!c) return NextResponse.json({ error: "Circle not found" }, { status: 404 });

  return NextResponse.json({
    isHost,
    circle: {
      id: String(c.id),
      name: String(c.name),
      circleType: String(c.circle_type),
      inviteToken: String(c.invite_token),
      requireApproval: Boolean(c.require_approval),
    },
    settings: normalizeCircleSettings(c.settings),
  });
}

const patchBodySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  circleType: z
    .enum([
      "primary_household",
      "siblings_and_dad",
      "extended_cousins",
      "close_friends",
      "all_hands_milestone",
    ])
    .optional(),
  requireApproval: z.boolean().optional(),
  rotateInviteToken: z.boolean().optional(),
  resetDefaults: z.boolean().optional(),
  settings: circleSettingsPatchSchema.optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: circleId } = await context.params;
  if (!(await assertCircleHost(user.id, circleId))) {
    return NextResponse.json(
      { error: "Only the Circle host can update Circle settings." },
      { status: 403 }
    );
  }

  await ensureCircleSettingsSchema();

  const parsed = patchBodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid settings values provided." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const existingRes = await query<{ settings: unknown }>(
    "SELECT settings FROM circles WHERE id = $1 LIMIT 1",
    [circleId]
  );
  if (!existingRes.rows[0]) {
    return NextResponse.json({ error: "Circle not found" }, { status: 404 });
  }

  const currentSettings = normalizeCircleSettings(existingRes.rows[0].settings);
  const nextSettings = d.resetDefaults
    ? { ...DEFAULT_CIRCLE_SETTINGS }
    : normalizeCircleSettings({ ...currentSettings, ...(d.settings || {}) });

  const newToken = d.rotateInviteToken ? generateOpaqueToken(8) : null;

  const updatedRes = await query<{
    id: string;
    name: string;
    circle_type: string;
    invite_token: string;
    require_approval: boolean;
    settings: unknown;
  }>(
    `UPDATE circles
        SET name = COALESCE($2, name),
            circle_type = COALESCE($3, circle_type),
            require_approval = COALESCE($4, require_approval),
            invite_token = COALESCE($5, invite_token),
            settings = $6::jsonb
      WHERE id = $1
      RETURNING id, name, circle_type, invite_token,
                COALESCE(require_approval, true) AS require_approval,
                settings`,
    [
      circleId,
      d.name ?? null,
      d.circleType ?? null,
      d.requireApproval ?? null,
      newToken,
      JSON.stringify(nextSettings),
    ]
  );

  const c = updatedRes.rows[0];
  return NextResponse.json({
    ok: true,
    circle: {
      id: String(c.id),
      name: String(c.name),
      circleType: String(c.circle_type),
      inviteToken: String(c.invite_token),
      requireApproval: Boolean(c.require_approval),
    },
    settings: normalizeCircleSettings(c.settings),
  });
}
