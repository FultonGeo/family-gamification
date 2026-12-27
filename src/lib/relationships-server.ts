import { query } from "./db";
import { resolveViewerPersonName, type ResolvedPersonName } from "./relationships";

export interface ViewerRelEntry {
  relationshipType: string;
  customName: string | null;
}

/**
 * Loads the current viewer's personal relationship & nickname overrides
 * inside a Circle. Fails gracefully if the table has not been migrated yet.
 */
export async function loadViewerRelationshipMap(
  circleId: string,
  viewerUserId: string
): Promise<Map<string, ViewerRelEntry>> {
  const map = new Map<string, ViewerRelEntry>();
  try {
    const res = await query<{
      target_user_id: string;
      relationship_type: string;
      custom_name: string | null;
    }>(
      `SELECT target_user_id, relationship_type, custom_name
         FROM user_relationships
        WHERE circle_id = $1 AND viewer_user_id = $2`,
      [circleId, viewerUserId]
    );
    for (const row of res.rows) {
      map.set(String(row.target_user_id), {
        relationshipType: String(row.relationship_type || ""),
        customName: row.custom_name ? String(row.custom_name) : null,
      });
    }
  } catch {
    // Table not migrated yet — return empty map cleanly.
  }
  return map;
}

export function applyViewerName(
  relMap: Map<string, ViewerRelEntry>,
  targetUserId: string,
  baseName: string,
  fallbackRelationship = "Family Member"
): ResolvedPersonName {
  const entry = relMap.get(targetUserId);
  return resolveViewerPersonName({
    baseName,
    fallbackRelationship,
    viewerRelationship: entry?.relationshipType || null,
    viewerCustomName: entry?.customName || null,
  });
}
