/**
 * Client-safe relationship catalog and per-viewer name resolution helpers.
 */

export interface RelationshipGroup {
  group: string;
  options: string[];
}

export const RELATIONSHIP_GROUPS: RelationshipGroup[] = [
  {
    group: "Immediate Family",
    options: [
      "Mom",
      "Dad",
      "Wife",
      "Husband",
      "Partner / Spouse",
      "Daughter",
      "Son",
      "Sister",
      "Brother",
      "Twin",
      "Child",
    ],
  },
  {
    group: "Grandparents & Grandkids",
    options: [
      "Grandma",
      "Grandpa",
      "Nana",
      "Papaw",
      "Gigi",
      "Papa",
      "Oma",
      "Opa",
      "Abuela",
      "Abuelo",
      "Great-Grandma",
      "Great-Grandpa",
      "Granddaughter",
      "Grandson",
    ],
  },
  {
    group: "Extended Family",
    options: [
      "Aunt",
      "Uncle",
      "Great-Aunt",
      "Great-Uncle",
      "Cousin",
      "Niece",
      "Nephew",
    ],
  },
  {
    group: "In-Laws & Bonus Family",
    options: [
      "Mother-in-Law",
      "Father-in-Law",
      "Sister-in-Law",
      "Brother-in-Law",
      "Daughter-in-Law",
      "Son-in-Law",
      "Stepmom",
      "Stepdad",
      "Stepsister",
      "Stepbrother",
      "Stepdaughter",
      "Stepson",
      "Half-Sister",
      "Half-Brother",
      "Bonus Mom",
      "Bonus Dad",
      "Fiancé / Fiancée",
    ],
  },
  {
    group: "Chosen Family & Close Circle",
    options: [
      "Godmother",
      "Godfather",
      "Goddaughter",
      "Godson",
      "Best Friend",
      "Close Friend",
      "Family Friend",
      "Neighbor",
      "Caregiver",
      "Family Member",
    ],
  },
];

export const ALL_RELATIONSHIPS: string[] = RELATIONSHIP_GROUPS.flatMap((g) => g.options);

export const CALL_TITLE_RELATIONSHIPS = new Set<string>([
  "Mom",
  "Dad",
  "Grandma",
  "Grandpa",
  "Nana",
  "Papaw",
  "Gigi",
  "Papa",
  "Oma",
  "Opa",
  "Abuela",
  "Abuelo",
  "Great-Grandma",
  "Great-Grandpa",
]);

/**
 * Returns true if the display name looks like an email address or an
 * auto-derived email prefix (e.g. "Dfulton1955" from "dfulton1955@gmail.com").
 */
export function looksLikeEmailName(displayName: string, email?: string | null): boolean {
  const trimmed = (displayName || "").trim();
  if (!trimmed) return true;
  if (trimmed.includes("@")) return true;
  if (email) {
    const local = email.split("@")[0] || "";
    const normName = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
    const normLocal = local.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normLocal.length >= 4 && normName === normLocal) {
      return true;
    }
  }
  return false;
}

/**
 * Ensures we never render a raw email address directly as a person's name.
 */
export function formatSafeDisplayName(rawName: string): string {
  const trimmed = (rawName || "").trim();
  if (!trimmed) return "Family Member";
  if (!trimmed.includes("@")) return trimmed;
  const local = trimmed.split("@")[0] || "Family Member";
  const cleaned = local
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return cleaned || "Family Member";
}

export interface ResolvedPersonName {
  displayName: string;
  realDisplayName: string;
  relationshipLabel: string;
  myRelationship: string | null;
  myCustomName: string | null;
}

export function resolveViewerPersonName(params: {
  baseName: string;
  fallbackRelationship: string;
  viewerRelationship?: string | null;
  viewerCustomName?: string | null;
}): ResolvedPersonName {
  const safeBase = formatSafeDisplayName(params.baseName);
  const custom = params.viewerCustomName?.trim() || null;
  const rel = params.viewerRelationship?.trim() || null;

  let displayName = safeBase;
  if (custom) {
    displayName = custom;
  } else if (rel && CALL_TITLE_RELATIONSHIPS.has(rel)) {
    displayName = rel;
  }

  const relationshipLabel = rel || params.fallbackRelationship || "Family Member";
  return {
    displayName,
    realDisplayName: safeBase,
    relationshipLabel,
    myRelationship: rel,
    myCustomName: custom,
  };
}
