import { setVapidDetails, sendNotification } from "web-push";
import { query } from "./db";
import { resolveViewerPersonName } from "./relationships";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  pruned: number;
}

let vapidInitialized = false;

export function getVapidPublicKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

function getVapidPrivateKey(): string | null {
  const key = process.env.VAPID_PRIVATE_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

function getVapidSubject(): string {
  const subj = process.env.VAPID_SUBJECT?.trim();
  return subj || "mailto:family@example.com";
}

export function isPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey());
}

function ensureVapidDetails(): boolean {
  if (!isPushConfigured()) return false;
  if (!vapidInitialized) {
    setVapidDetails(
      getVapidSubject(),
      getVapidPublicKey()!,
      getVapidPrivateKey()!
    );
    vapidInitialized = true;
  }
  return true;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function sendPushToUsers(opts: {
  userIds: string[];
  excludeUserId?: string;
  circleId?: string;
  actorUserId?: string;
  actorBaseName?: string;
  ignoreMute?: boolean;
  buildPayload: (actorNameForRecipient: string) => PushPayload;
}): Promise<PushSendResult> {
  const result: PushSendResult = { sent: 0, failed: 0, pruned: 0 };
  try {
    if (!ensureVapidDetails()) return result;

    const recipients = Array.from(
      new Set(
        opts.userIds.filter((id) => Boolean(id) && id !== opts.excludeUserId)
      )
    );
    if (recipients.length === 0) return result;

    const subsRes = opts.ignoreMute
      ? await query<SubRow>(
          `SELECT id, user_id, endpoint, p256dh, auth
             FROM push_subscriptions
            WHERE user_id = ANY($1::uuid[])`,
          [recipients]
        )
      : await query<SubRow>(
          `SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth
             FROM push_subscriptions ps
             JOIN users u ON u.id = ps.user_id
            WHERE ps.user_id = ANY($1::uuid[])
              AND COALESCE((u.accessibility_prefs->>'pushMuted')::boolean, false) = false
              AND (
                u.accessibility_prefs->>'pushSnoozedUntil' IS NULL
                OR u.accessibility_prefs->>'pushSnoozedUntil' = ''
                OR (u.accessibility_prefs->>'pushSnoozedUntil')::timestamptz <= now()
              )`,
          [recipients]
        );
    if (subsRes.rows.length === 0) return result;

    const actorFallback = opts.actorBaseName || "Family";
    const resolvedNameByViewer = new Map<string, string>();

    if (opts.circleId && opts.actorUserId && opts.actorBaseName) {
      const subUserIds = Array.from(
        new Set(subsRes.rows.map((r) => String(r.user_id)))
      );
      try {
        const relRes = await query<{
          viewer_user_id: string;
          relationship_type: string;
          custom_name: string | null;
        }>(
          `SELECT viewer_user_id, relationship_type, custom_name
             FROM user_relationships
            WHERE circle_id = $1
              AND target_user_id = $2
              AND viewer_user_id = ANY($3::uuid[])`,
          [opts.circleId, opts.actorUserId, subUserIds]
        );
        for (const row of relRes.rows) {
          const resolved = resolveViewerPersonName({
            baseName: opts.actorBaseName,
            fallbackRelationship: "Family Member",
            viewerRelationship: row.relationship_type || null,
            viewerCustomName: row.custom_name || null,
          });
          resolvedNameByViewer.set(
            String(row.viewer_user_id),
            resolved.displayName
          );
        }
      } catch {
        // user_relationships table missing or query failed — fall back to base name
      }
    }

    const sendTasks = subsRes.rows.map(async (sub) => {
      const viewerId = String(sub.user_id);
      const actorName = resolvedNameByViewer.get(viewerId) || actorFallback;
      const payload = opts.buildPayload(actorName);
      const bodyStr = JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url || "/",
        tag: payload.tag || "fqh-alert",
      });
      await sendNotification(
        {
          endpoint: String(sub.endpoint),
          keys: {
            p256dh: String(sub.p256dh),
            auth: String(sub.auth),
          },
        },
        bodyStr,
        { TTL: 86400, timeout: 5000 }
      );
      return sub.id;
    });

    const settled = await Promise.allSettled(sendTasks);
    const staleIds: string[] = [];

    settled.forEach((outcome, idx) => {
      if (outcome.status === "fulfilled") {
        result.sent += 1;
      } else {
        const err = outcome.reason as { statusCode?: number } | undefined;
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          staleIds.push(String(subsRes.rows[idx].id));
          result.pruned += 1;
        } else {
          result.failed += 1;
        }
      }
    });

    if (staleIds.length > 0) {
      await query(
        "DELETE FROM push_subscriptions WHERE id = ANY($1::uuid[])",
        [staleIds]
      ).catch(() => {});
    }
  } catch (err) {
    console.error("sendPushToUsers error:", err instanceof Error ? err.message : err);
  }
  return result;
}

export async function sendPushToCircle(opts: {
  circleId: string;
  actorUserId?: string;
  actorBaseName?: string;
  excludeUserId?: string;
  visibilityScope?: "circle" | "group" | "people";
  targetGroupId?: string | null;
  targetUserIds?: string[];
  buildPayload: (actorNameForRecipient: string) => PushPayload;
}): Promise<PushSendResult> {
  try {
    if (!isPushConfigured()) return { sent: 0, failed: 0, pruned: 0 };

    let userIds: string[] = [];
    if (
      opts.visibilityScope === "people" &&
      opts.targetUserIds &&
      opts.targetUserIds.length > 0
    ) {
      const res = await query<{ user_id: string }>(
        `SELECT user_id
           FROM circle_memberships
          WHERE circle_id = $1
            AND COALESCE(status, 'approved') = 'approved'
            AND user_id = ANY($2::uuid[])`,
        [opts.circleId, opts.targetUserIds]
      );
      userIds = res.rows.map((r) => String(r.user_id));
    } else if (opts.visibilityScope === "group" && opts.targetGroupId) {
      const res = await query<{ user_id: string }>(
        `SELECT cm.user_id
           FROM circle_group_members cgm
           JOIN circle_memberships cm
             ON cm.circle_id = $1 AND cm.user_id = cgm.user_id
          WHERE cgm.group_id = $2
            AND COALESCE(cm.status, 'approved') = 'approved'`,
        [opts.circleId, opts.targetGroupId]
      );
      userIds = res.rows.map((r) => String(r.user_id));
    } else {
      const res = await query<{ user_id: string }>(
        `SELECT user_id
           FROM circle_memberships
          WHERE circle_id = $1
            AND COALESCE(status, 'approved') = 'approved'`,
        [opts.circleId]
      );
      userIds = res.rows.map((r) => String(r.user_id));
    }

    return await sendPushToUsers({
      userIds,
      excludeUserId: opts.excludeUserId,
      circleId: opts.circleId,
      actorUserId: opts.actorUserId,
      actorBaseName: opts.actorBaseName,
      buildPayload: opts.buildPayload,
    });
  } catch (err) {
    console.error("sendPushToCircle error:", err instanceof Error ? err.message : err);
    return { sent: 0, failed: 0, pruned: 0 };
  }
}

export async function sendPushToCircleHosts(opts: {
  circleId: string;
  excludeUserId?: string;
  actorUserId?: string;
  actorBaseName?: string;
  buildPayload: (actorNameForRecipient: string) => PushPayload;
}): Promise<PushSendResult> {
  try {
    if (!isPushConfigured()) return { sent: 0, failed: 0, pruned: 0 };

    const res = await query<{ user_id: string }>(
      `SELECT user_id
         FROM circle_memberships
        WHERE circle_id = $1
          AND role = 'host'
          AND COALESCE(status, 'approved') = 'approved'`,
      [opts.circleId]
    );
    return await sendPushToUsers({
      userIds: res.rows.map((r) => String(r.user_id)),
      excludeUserId: opts.excludeUserId,
      circleId: opts.circleId,
      actorUserId: opts.actorUserId,
      actorBaseName: opts.actorBaseName,
      buildPayload: opts.buildPayload,
    });
  } catch (err) {
    console.error("sendPushToCircleHosts error:", err instanceof Error ? err.message : err);
    return { sent: 0, failed: 0, pruned: 0 };
  }
}

export async function sendPushToHousehold(opts: {
  circleId: string;
  hostUserId: string;
  excludeUserId?: string;
  actorUserId?: string;
  actorBaseName?: string;
  buildPayload: (actorNameForRecipient: string) => PushPayload;
}): Promise<PushSendResult> {
  try {
    if (!isPushConfigured()) return { sent: 0, failed: 0, pruned: 0 };

    const rootRes = await query<{ root_id: string }>(
      "SELECT COALESCE(shared_home_host_id, id) AS root_id FROM users WHERE id = $1 LIMIT 1",
      [opts.hostUserId]
    );
    const rootId = rootRes.rows[0]?.root_id || opts.hostUserId;

    const residentsRes = await query<{ user_id: string }>(
      `SELECT cm.user_id
         FROM circle_memberships cm
         JOIN users u ON u.id = cm.user_id
        WHERE cm.circle_id = $1
          AND COALESCE(cm.status, 'approved') = 'approved'
          AND (u.id = $2 OR u.shared_home_host_id = $2)`,
      [opts.circleId, rootId]
    );

    return await sendPushToUsers({
      userIds: residentsRes.rows.map((r) => String(r.user_id)),
      excludeUserId: opts.excludeUserId,
      circleId: opts.circleId,
      actorUserId: opts.actorUserId,
      actorBaseName: opts.actorBaseName,
      buildPayload: opts.buildPayload,
    });
  } catch (err) {
    console.error("sendPushToHousehold error:", err instanceof Error ? err.message : err);
    return { sent: 0, failed: 0, pruned: 0 };
  }
}
