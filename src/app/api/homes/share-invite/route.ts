import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { sendPushToUsers } from "@/lib/push";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [inRes, outRes] = await Promise.all([
      query(
        `SELECT hi.id, hi.circle_id, hi.from_user_id, hi.created_at,
                c.name AS circle_name,
                u.display_name AS from_name,
                u.home_address, u.city_label, u.home_customization
           FROM household_invites hi
           JOIN circles c ON c.id = hi.circle_id
           JOIN users u ON u.id = hi.from_user_id
          WHERE hi.to_user_id = $1 AND hi.status = 'pending'
          ORDER BY hi.created_at DESC`,
        [user.id]
      ),
      query(
        `SELECT hi.id, hi.circle_id, hi.to_user_id, hi.created_at,
                u.display_name AS to_name
           FROM household_invites hi
           JOIN users u ON u.id = hi.to_user_id
          WHERE hi.from_user_id = $1 AND hi.status = 'pending'
          ORDER BY hi.created_at DESC`,
        [user.id]
      ),
    ]);

    const circleIds = Array.from(
      new Set([
        ...inRes.rows.map((r) => String(r.circle_id)),
        ...outRes.rows.map((r) => String(r.circle_id)),
      ])
    );
    const relMaps = new Map<
      string,
      Awaited<ReturnType<typeof loadViewerRelationshipMap>>
    >();
    await Promise.all(
      circleIds.map(async (cid) => {
        relMaps.set(cid, await loadViewerRelationshipMap(cid, user.id));
      })
    );

    const incoming = inRes.rows.map((r) => {
      const cid = String(r.circle_id);
      const relMap = relMaps.get(cid) || new Map();
      const fromName = applyViewerName(
        relMap,
        String(r.from_user_id),
        String(r.from_name)
      ).displayName;
      const cust = (r.home_customization as { nickname?: string } | null) || null;
      const houseLabel =
        (cust?.nickname && cust.nickname.trim()) ||
        (r.home_address ? String(r.home_address) : null) ||
        (r.city_label ? String(r.city_label) : null);

      return {
        id: String(r.id),
        circleId: cid,
        circleName: String(r.circle_name),
        fromUserId: String(r.from_user_id),
        fromName,
        houseLabel,
        createdAt: new Date(String(r.created_at)).toISOString(),
      };
    });

    const outgoing = outRes.rows.map((r) => {
      const cid = String(r.circle_id);
      const relMap = relMaps.get(cid) || new Map();
      const toName = applyViewerName(
        relMap,
        String(r.to_user_id),
        String(r.to_name)
      ).displayName;
      return {
        id: String(r.id),
        circleId: cid,
        toUserId: String(r.to_user_id),
        toName,
        createdAt: new Date(String(r.created_at)).toISOString(),
      };
    });

    return NextResponse.json({ incoming, outgoing });
  } catch (err) {
    console.error("share-invite GET error:", err);
    return NextResponse.json({ incoming: [], outgoing: [] });
  }
}

const postSchema = z.object({
  circleId: z.string().uuid(),
  targetUserId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = postSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid house share invite." }, { status: 400 });
  }
  const { circleId, targetUserId } = parsed.data;
  if (targetUserId === user.id) {
    return NextResponse.json({ error: "You cannot invite yourself." }, { status: 400 });
  }

  const [meMember, targetMember] = await Promise.all([
    assertCircleMember(user.id, circleId),
    assertCircleMember(targetUserId, circleId),
  ]);
  if (!meMember || !targetMember) {
    return NextResponse.json(
      { error: "Both people must be approved members of this Circle." },
      { status: 403 }
    );
  }

  const rootsRes = await query<{ id: string; root_id: string }>(
    `SELECT id, COALESCE(shared_home_host_id, id) AS root_id
       FROM users
      WHERE id = ANY($1::uuid[])`,
    [[user.id, targetUserId]]
  );
  const myRoot = rootsRes.rows.find((r) => String(r.id) === user.id)?.root_id || user.id;
  const targetRoot =
    rootsRes.rows.find((r) => String(r.id) === targetUserId)?.root_id || targetUserId;
  if (myRoot === targetRoot) {
    return NextResponse.json({ error: "You already share a house!" }, { status: 400 });
  }

  const existingRes = await query<{ id: string }>(
    `SELECT id
       FROM household_invites
      WHERE circle_id = $1 AND from_user_id = $2 AND to_user_id = $3 AND status = 'pending'
      LIMIT 1`,
    [circleId, user.id, targetUserId]
  );
  if (existingRes.rows[0]) {
    return NextResponse.json({
      ok: true,
      id: String(existingRes.rows[0].id),
      alreadyPending: true,
    });
  }

  const ins = await query<{ id: string }>(
    `INSERT INTO household_invites (circle_id, from_user_id, to_user_id, status)
     VALUES ($1, $2, $3, 'pending')
     RETURNING id`,
    [circleId, user.id, targetUserId]
  );

  await sendPushToUsers({
    userIds: [targetUserId],
    excludeUserId: user.id,
    circleId,
    actorUserId: user.id,
    actorBaseName: user.displayName,
    buildPayload: (name) => ({
      title: `🏠 ${name} invited you to share a house!`,
      body: "Tap to accept so you both share one 3D house on the family map.",
      url: "/",
      tag: `fqh-house-invite-${user.id}`,
    }),
  });

  return NextResponse.json({
    ok: true,
    id: String(ins.rows[0].id),
    alreadyPending: false,
  });
}

const patchSchema = z.object({
  inviteId: z.string().uuid(),
  action: z.enum(["accept", "decline", "cancel"]),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite action." }, { status: 400 });
  }
  const { inviteId, action } = parsed.data;

  const invRes = await query<{
    id: string;
    circle_id: string;
    from_user_id: string;
    to_user_id: string;
    status: string;
  }>(
    `SELECT id, circle_id, from_user_id, to_user_id, status
       FROM household_invites
      WHERE id = $1
      LIMIT 1`,
    [inviteId]
  );
  const inv = invRes.rows[0];
  if (!inv || inv.status !== "pending") {
    return NextResponse.json({ error: "Invite not found or already answered." }, { status: 404 });
  }

  if (action === "cancel") {
    if (String(inv.from_user_id) !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await query(
      "UPDATE household_invites SET status = 'cancelled', responded_at = now() WHERE id = $1",
      [inviteId]
    );
    return NextResponse.json({ ok: true, status: "cancelled" });
  }

  if (String(inv.to_user_id) !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (action === "decline") {
    await query(
      "UPDATE household_invites SET status = 'declined', responded_at = now() WHERE id = $1",
      [inviteId]
    );
    return NextResponse.json({ ok: true, status: "declined" });
  }

  // Accept: link recipient (and anyone previously linked to them) to the sender's root house
  const rootRes = await query<{ root_id: string }>(
    "SELECT COALESCE(shared_home_host_id, id) AS root_id FROM users WHERE id = $1 LIMIT 1",
    [String(inv.from_user_id)]
  );
  const rootId = rootRes.rows[0]?.root_id
    ? String(rootRes.rows[0].root_id)
    : String(inv.from_user_id);

  if (rootId !== user.id) {
    await query("UPDATE users SET shared_home_host_id = $2 WHERE id = $1", [
      user.id,
      rootId,
    ]);
    await query(
      "UPDATE users SET shared_home_host_id = $2 WHERE shared_home_host_id = $1 AND id <> $2",
      [user.id, rootId]
    );
  }

  await query(
    "UPDATE household_invites SET status = 'accepted', responded_at = now() WHERE id = $1",
    [inviteId]
  );
  await query(
    "UPDATE household_invites SET status = 'declined', responded_at = now() WHERE to_user_id = $1 AND status = 'pending' AND id <> $2",
    [user.id, inviteId]
  );

  await sendPushToUsers({
    userIds: [String(inv.from_user_id)],
    excludeUserId: user.id,
    circleId: String(inv.circle_id),
    actorUserId: user.id,
    actorBaseName: user.displayName,
    buildPayload: (name) => ({
      title: `🏠 ${name} accepted your house invite!`,
      body: "You now share one 3D house together on the family map.",
      url: "/",
      tag: `fqh-house-accepted-${user.id}`,
    }),
  });

  return NextResponse.json({
    ok: true,
    status: "accepted",
    sharedHomeHostId: rootId,
  });
}
