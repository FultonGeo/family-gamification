import {
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
} from "./home-customizer";
import type { CircleMember } from "./types";

export interface HouseholdPlacementOverride {
  userId: string;
  lat: number;
  lng: number;
  rotationDeg: number;
}

export interface HouseholdGroup {
  key: string;
  host: CircleMember;
  residents: CircleMember[];
  lat: number;
  lng: number;
  label: string;
}

/**
 * Groups pinned Circle members who share the same house (either explicitly via
 * `sharedHomeHostId` OR sitting within ~30m of each other) so the 3D Vice map
 * renders ONE clean Three.js 3D house & combined nameplate per household.
 */
export function groupMembersIntoHouseholds(
  members: CircleMember[],
  placementOverride?: HouseholdPlacementOverride | null
): HouseholdGroup[] {
  const pinned = members.filter((m) => m.lat !== null && m.lng !== null);
  const buckets: CircleMember[][] = [];

  const getRootHostId = (m: CircleMember) => m.sharedHomeHostId || m.userId;

  for (const m of pinned) {
    const rootId = getRootHostId(m);
    let found = buckets.find((bucket) => {
      return bucket.some((existing) => {
        if (getRootHostId(existing) === rootId) return true;
        if (
          existing.lat !== null &&
          existing.lng !== null &&
          m.lat !== null &&
          m.lng !== null &&
          Math.abs(existing.lat - m.lat) < 0.00028 &&
          Math.abs(existing.lng - m.lng) < 0.00035
        ) {
          return true;
        }
        return false;
      });
    });

    if (!found) {
      found = [];
      buckets.push(found);
    }
    found.push(m);
  }

  return buckets.map((residents) => {
    // Prefer the resident who owns the household (no sharedHomeHostId), or has a customization/address
    const hostBase =
      residents.find((r) => !r.sharedHomeHostId && r.homeAddress) ||
      residents.find((r) => !r.sharedHomeHostId) ||
      residents.find((r) => r.homeCustomization) ||
      residents[0];

    const overrideApplies =
      placementOverride &&
      residents.some((r) => r.userId === placementOverride.userId);

    let host = hostBase;
    let lat = hostBase.lat!;
    let lng = hostBase.lng!;

    if (overrideApplies && placementOverride) {
      const baseCust = normalizeHomeCustomization(hostBase.homeCustomization);
      const baseBp = normalizeHouseBlueprint(baseCust.blueprint, baseCust.houseStyle);
      lat = placementOverride.lat;
      lng = placementOverride.lng;
      host = {
        ...hostBase,
        lat,
        lng,
        homeCustomization: {
          ...baseCust,
          blueprint: { ...baseBp, rotationDeg: placementOverride.rotationDeg },
        },
      };
    }

    let label = host.displayName.trim() || "Family";
    if (residents.length === 2) {
      label = `${residents[0].displayName} & ${residents[1].displayName}`;
    } else if (residents.length >= 3) {
      label = `${residents[0].displayName}, ${residents[1].displayName} +${residents.length - 2}`;
    }

    return {
      key: hostBase.userId,
      host,
      residents,
      lat,
      lng,
      label,
    };
  });
}
