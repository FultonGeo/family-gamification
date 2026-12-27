/**
 * Offline-first city geocoder with OpenStreetMap Nominatim fallback.
 * Returns approximate city-center coordinates (caller applies fuzzCoordinates).
 */

interface Coords {
  lat: number;
  lng: number;
}

const CITY_COORDS: Record<string, Coords> = {
  // Ohio & Pennsylvania & Midwest
  "columbus, oh": { lat: 39.9612, lng: -82.9988 },
  "cleveland, oh": { lat: 41.4993, lng: -81.6944 },
  "cincinnati, oh": { lat: 39.1031, lng: -84.512 },
  "toledo, oh": { lat: 41.6528, lng: -83.5379 },
  "akron, oh": { lat: 41.0814, lng: -81.519 },
  "dayton, oh": { lat: 39.7589, lng: -84.1916 },
  "youngstown, oh": { lat: 41.0998, lng: -80.6495 },
  "canton, oh": { lat: 40.7989, lng: -81.3784 },
  "dublin, oh": { lat: 40.0992, lng: -83.1141 },
  "westerville, oh": { lat: 40.1262, lng: -82.9291 },
  "pittsburgh, pa": { lat: 40.4406, lng: -79.9959 },
  "philadelphia, pa": { lat: 39.9526, lng: -75.1652 },
  "erie, pa": { lat: 42.1292, lng: -80.0851 },
  "harrisburg, pa": { lat: 40.2732, lng: -76.8867 },
  "allentown, pa": { lat: 40.6084, lng: -75.4902 },
  "scranton, pa": { lat: 41.409, lng: -75.6624 },
  "state college, pa": { lat: 40.7934, lng: -77.86 },
  "lancaster, pa": { lat: 40.0379, lng: -76.3055 },
  "chicago, il": { lat: 41.8781, lng: -87.6298 },
  "detroit, mi": { lat: 42.3314, lng: -83.0458 },
  "ann arbor, mi": { lat: 42.2808, lng: -83.743 },
  "grand rapids, mi": { lat: 42.9634, lng: -85.6681 },
  "indianapolis, in": { lat: 39.7684, lng: -86.1581 },
  "fort wayne, in": { lat: 41.0793, lng: -85.1394 },
  "milwaukee, wi": { lat: 43.0389, lng: -87.9065 },
  "madison, wi": { lat: 43.0731, lng: -89.4012 },
  "minneapolis, mn": { lat: 44.9778, lng: -93.265 },
  "st. paul, mn": { lat: 44.9537, lng: -93.09 },
  "saint paul, mn": { lat: 44.9537, lng: -93.09 },
  "st. louis, mo": { lat: 38.627, lng: -90.1994 },
  "saint louis, mo": { lat: 38.627, lng: -90.1994 },
  "kansas city, mo": { lat: 39.0997, lng: -94.5786 },
  "des moines, ia": { lat: 41.5868, lng: -93.625 },
  "omaha, ne": { lat: 41.2565, lng: -95.9345 },
  "wichita, ks": { lat: 37.6872, lng: -97.3301 },
  "louisville, ky": { lat: 38.2527, lng: -85.7585 },
  "lexington, ky": { lat: 38.0406, lng: -84.5037 },
  // Northeast
  "new york, ny": { lat: 40.7128, lng: -74.006 },
  "new york city, ny": { lat: 40.7128, lng: -74.006 },
  "nyc, ny": { lat: 40.7128, lng: -74.006 },
  "brooklyn, ny": { lat: 40.6782, lng: -73.9442 },
  "buffalo, ny": { lat: 42.8864, lng: -78.8784 },
  "rochester, ny": { lat: 43.1566, lng: -77.6088 },
  "syracuse, ny": { lat: 43.0481, lng: -76.1474 },
  "albany, ny": { lat: 42.6526, lng: -73.7562 },
  "boston, ma": { lat: 42.3601, lng: -71.0589 },
  "cambridge, ma": { lat: 42.3736, lng: -71.1097 },
  "worcester, ma": { lat: 42.2626, lng: -71.8023 },
  "providence, ri": { lat: 41.824, lng: -71.4128 },
  "hartford, ct": { lat: 41.7658, lng: -72.6734 },
  "new haven, ct": { lat: 41.3083, lng: -72.9279 },
  "newark, nj": { lat: 40.7357, lng: -74.1724 },
  "jersey city, nj": { lat: 40.7178, lng: -74.0431 },
  "baltimore, md": { lat: 39.2904, lng: -76.6122 },
  "washington, dc": { lat: 38.9072, lng: -77.0369 },
  "washington, d.c.": { lat: 38.9072, lng: -77.0369 },
  "arlington, va": { lat: 38.8816, lng: -77.091 },
  "richmond, va": { lat: 37.5407, lng: -77.436 },
  "virginia beach, va": { lat: 36.8529, lng: -75.978 },
  "morgantown, wv": { lat: 39.6295, lng: -79.9559 },
  "charleston, wv": { lat: 38.3498, lng: -81.6326 },
  "burlington, vt": { lat: 44.4759, lng: -73.2121 },
  "portland, me": { lat: 43.6591, lng: -70.2568 },
  "manchester, nh": { lat: 42.9956, lng: -71.4548 },
  "wilmington, de": { lat: 39.7447, lng: -75.5484 },
  // South & Southeast
  "atlanta, ga": { lat: 33.749, lng: -84.388 },
  "savannah, ga": { lat: 32.0809, lng: -81.0912 },
  "charlotte, nc": { lat: 35.2271, lng: -80.8431 },
  "raleigh, nc": { lat: 35.7796, lng: -78.6382 },
  "durham, nc": { lat: 35.994, lng: -78.8986 },
  "asheville, nc": { lat: 35.5951, lng: -82.5515 },
  "charleston, sc": { lat: 32.7765, lng: -79.9311 },
  "columbia, sc": { lat: 34.0007, lng: -81.0348 },
  "nashville, tn": { lat: 36.1627, lng: -86.7816 },
  "memphis, tn": { lat: 35.1495, lng: -90.049 },
  "knoxville, tn": { lat: 35.9606, lng: -83.9207 },
  "chattanooga, tn": { lat: 35.0456, lng: -85.3097 },
  "miami, fl": { lat: 25.7617, lng: -80.1918 },
  "orlando, fl": { lat: 28.5383, lng: -81.3792 },
  "tampa, fl": { lat: 27.9506, lng: -82.4572 },
  "jacksonville, fl": { lat: 30.3322, lng: -81.6557 },
  "st. petersburg, fl": { lat: 27.7676, lng: -82.6403 },
  "naples, fl": { lat: 26.142, lng: -81.7948 },
  "sarasota, fl": { lat: 27.3364, lng: -82.5307 },
  "fort lauderdale, fl": { lat: 26.1224, lng: -80.1373 },
  "birmingham, al": { lat: 33.5186, lng: -86.8104 },
  "huntsville, al": { lat: 34.7304, lng: -86.5861 },
  "new orleans, la": { lat: 29.9511, lng: -90.0715 },
  "baton rouge, la": { lat: 30.4515, lng: -91.1871 },
  "jackson, ms": { lat: 32.2988, lng: -90.1848 },
  "little rock, ar": { lat: 34.7465, lng: -92.2896 },
  // Texas & Southwest
  "austin, tx": { lat: 30.2672, lng: -97.7431 },
  "dallas, tx": { lat: 32.7767, lng: -96.797 },
  "fort worth, tx": { lat: 32.7555, lng: -97.3308 },
  "houston, tx": { lat: 29.7604, lng: -95.3698 },
  "san antonio, tx": { lat: 29.4241, lng: -98.4936 },
  "el paso, tx": { lat: 31.7619, lng: -106.485 },
  "plano, tx": { lat: 33.0198, lng: -96.6989 },
  "oklahoma city, ok": { lat: 35.4676, lng: -97.5164 },
  "tulsa, ok": { lat: 36.154, lng: -95.9928 },
  "phoenix, az": { lat: 33.4484, lng: -112.074 },
  "tucson, az": { lat: 32.2226, lng: -110.9747 },
  "scottsdale, az": { lat: 33.4942, lng: -111.9261 },
  "mesa, az": { lat: 33.4152, lng: -111.8315 },
  "albuquerque, nm": { lat: 35.0844, lng: -106.6504 },
  "santa fe, nm": { lat: 35.687, lng: -105.9378 },
  "las vegas, nv": { lat: 36.1699, lng: -115.1398 },
  "reno, nv": { lat: 39.5296, lng: -119.8138 },
  // Mountain & West
  "denver, co": { lat: 39.7392, lng: -104.9903 },
  "boulder, co": { lat: 40.015, lng: -105.2705 },
  "colorado springs, co": { lat: 38.8339, lng: -104.8214 },
  "salt lake city, ut": { lat: 40.7608, lng: -111.891 },
  "boise, id": { lat: 43.615, lng: -116.2023 },
  "bozeman, mt": { lat: 45.677, lng: -111.0429 },
  "cheyenne, wy": { lat: 41.14, lng: -104.8202 },
  "sioux falls, sd": { lat: 43.546, lng: -96.7313 },
  "fargo, nd": { lat: 46.8772, lng: -96.7898 },
  "seattle, wa": { lat: 47.6062, lng: -122.3321 },
  "tacoma, wa": { lat: 47.2529, lng: -122.4443 },
  "spokane, wa": { lat: 47.6588, lng: -117.426 },
  "portland, or": { lat: 45.5152, lng: -122.6784 },
  "eugene, or": { lat: 44.0521, lng: -123.0868 },
  "los angeles, ca": { lat: 34.0522, lng: -118.2437 },
  "san diego, ca": { lat: 32.7157, lng: -117.1611 },
  "san francisco, ca": { lat: 37.7749, lng: -122.4194 },
  "san jose, ca": { lat: 37.3382, lng: -121.8863 },
  "sacramento, ca": { lat: 38.5816, lng: -121.4944 },
  "oakland, ca": { lat: 37.8044, lng: -122.2712 },
  "fresno, ca": { lat: 36.7378, lng: -119.7871 },
  "santa barbara, ca": { lat: 34.4208, lng: -119.6982 },
  "irvine, ca": { lat: 33.6846, lng: -117.8265 },
  "pasadena, ca": { lat: 34.1478, lng: -118.1445 },
  "honolulu, hi": { lat: 21.3069, lng: -157.8583 },
  "anchorage, ak": { lat: 61.2181, lng: -149.9003 },
  // International
  "toronto, on": { lat: 43.6532, lng: -79.3832 },
  "toronto": { lat: 43.6532, lng: -79.3832 },
  "vancouver, bc": { lat: 49.2827, lng: -123.1207 },
  "vancouver": { lat: 49.2827, lng: -123.1207 },
  "montreal, qc": { lat: 45.5017, lng: -73.5673 },
  "mexico city": { lat: 19.4326, lng: -99.1332 },
  "london": { lat: 51.5072, lng: -0.1276 },
  "paris": { lat: 48.8566, lng: 2.3522 },
  "rome": { lat: 41.9028, lng: 12.4964 },
  "dublin": { lat: 53.3498, lng: -6.2603 },
  "madrid": { lat: 40.4168, lng: -3.7038 },
  "berlin": { lat: 52.52, lng: 13.405 },
  "tokyo": { lat: 35.6762, lng: 139.6503 },
  "sydney": { lat: -33.8688, lng: 151.2093 },
};

const STATE_FALLBACKS: Record<string, Coords> = {
  al: { lat: 32.8067, lng: -86.7911 }, alabama: { lat: 32.8067, lng: -86.7911 },
  ak: { lat: 61.3707, lng: -152.4044 }, alaska: { lat: 61.3707, lng: -152.4044 },
  az: { lat: 33.7298, lng: -111.4312 }, arizona: { lat: 33.7298, lng: -111.4312 },
  ar: { lat: 34.9697, lng: -92.3731 }, arkansas: { lat: 34.9697, lng: -92.3731 },
  ca: { lat: 36.1162, lng: -119.6816 }, california: { lat: 36.1162, lng: -119.6816 },
  co: { lat: 39.0598, lng: -105.3111 }, colorado: { lat: 39.0598, lng: -105.3111 },
  ct: { lat: 41.5978, lng: -72.7554 }, connecticut: { lat: 41.5978, lng: -72.7554 },
  de: { lat: 39.3185, lng: -75.5071 }, delaware: { lat: 39.3185, lng: -75.5071 },
  fl: { lat: 27.7663, lng: -81.6868 }, florida: { lat: 27.7663, lng: -81.6868 },
  ga: { lat: 33.0406, lng: -83.6431 }, georgia: { lat: 33.0406, lng: -83.6431 },
  hi: { lat: 21.0943, lng: -157.4983 }, hawaii: { lat: 21.0943, lng: -157.4983 },
  id: { lat: 44.2405, lng: -114.4788 }, idaho: { lat: 44.2405, lng: -114.4788 },
  il: { lat: 40.3495, lng: -88.9861 }, illinois: { lat: 40.3495, lng: -88.9861 },
  in: { lat: 39.8494, lng: -86.2583 }, indiana: { lat: 39.8494, lng: -86.2583 },
  ia: { lat: 42.0115, lng: -93.2105 }, iowa: { lat: 42.0115, lng: -93.2105 },
  ks: { lat: 38.5266, lng: -96.7265 }, kansas: { lat: 38.5266, lng: -96.7265 },
  ky: { lat: 37.6681, lng: -84.6701 }, kentucky: { lat: 37.6681, lng: -84.6701 },
  la: { lat: 31.1695, lng: -91.8678 }, louisiana: { lat: 31.1695, lng: -91.8678 },
  me: { lat: 44.6939, lng: -69.3819 }, maine: { lat: 44.6939, lng: -69.3819 },
  md: { lat: 39.0639, lng: -76.8021 }, maryland: { lat: 39.0639, lng: -76.8021 },
  ma: { lat: 42.2302, lng: -71.5301 }, massachusetts: { lat: 42.2302, lng: -71.5301 },
  mi: { lat: 43.3266, lng: -84.5361 }, michigan: { lat: 43.3266, lng: -84.5361 },
  mn: { lat: 45.6945, lng: -93.9002 }, minnesota: { lat: 45.6945, lng: -93.9002 },
  ms: { lat: 32.7416, lng: -89.6787 }, mississippi: { lat: 32.7416, lng: -89.6787 },
  mo: { lat: 38.4561, lng: -92.2884 }, missouri: { lat: 38.4561, lng: -92.2884 },
  mt: { lat: 46.9219, lng: -110.4544 }, montana: { lat: 46.9219, lng: -110.4544 },
  ne: { lat: 41.1254, lng: -98.2681 }, nebraska: { lat: 41.1254, lng: -98.2681 },
  nv: { lat: 38.3135, lng: -117.0554 }, nevada: { lat: 38.3135, lng: -117.0554 },
  nh: { lat: 43.4525, lng: -71.5639 }, "new hampshire": { lat: 43.4525, lng: -71.5639 },
  nj: { lat: 40.2989, lng: -74.521 }, "new jersey": { lat: 40.2989, lng: -74.521 },
  nm: { lat: 34.8405, lng: -106.2485 }, "new mexico": { lat: 34.8405, lng: -106.2485 },
  ny: { lat: 42.1657, lng: -74.9481 }, "new york": { lat: 42.1657, lng: -74.9481 },
  nc: { lat: 35.6301, lng: -79.8064 }, "north carolina": { lat: 35.6301, lng: -79.8064 },
  nd: { lat: 47.5289, lng: -99.784 }, "north dakota": { lat: 47.5289, lng: -99.784 },
  oh: { lat: 40.3888, lng: -82.7649 }, ohio: { lat: 40.3888, lng: -82.7649 },
  ok: { lat: 35.5653, lng: -96.9289 }, oklahoma: { lat: 35.5653, lng: -96.9289 },
  or: { lat: 44.572, lng: -122.0709 }, oregon: { lat: 44.572, lng: -122.0709 },
  pa: { lat: 40.5908, lng: -77.2098 }, pennsylvania: { lat: 40.5908, lng: -77.2098 },
  ri: { lat: 41.6809, lng: -71.5118 }, "rhode island": { lat: 41.6809, lng: -71.5118 },
  sc: { lat: 33.8569, lng: -80.945 }, "south carolina": { lat: 33.8569, lng: -80.945 },
  sd: { lat: 44.2998, lng: -99.4388 }, "south dakota": { lat: 44.2998, lng: -99.4388 },
  tn: { lat: 35.7478, lng: -86.6923 }, tennessee: { lat: 35.7478, lng: -86.6923 },
  tx: { lat: 31.0545, lng: -97.5635 }, texas: { lat: 31.0545, lng: -97.5635 },
  ut: { lat: 40.15, lng: -111.8624 }, utah: { lat: 40.15, lng: -111.8624 },
  vt: { lat: 44.0459, lng: -72.7107 }, vermont: { lat: 44.0459, lng: -72.7107 },
  va: { lat: 37.7693, lng: -78.17 }, virginia: { lat: 37.7693, lng: -78.17 },
  wa: { lat: 47.4009, lng: -121.4905 }, washington: { lat: 47.4009, lng: -121.4905 },
  wv: { lat: 38.4912, lng: -80.9545 }, "west virginia": { lat: 38.4912, lng: -80.9545 },
  wi: { lat: 44.2685, lng: -89.6165 }, wisconsin: { lat: 44.2685, lng: -89.6165 },
  wy: { lat: 42.756, lng: -107.3025 }, wyoming: { lat: 42.756, lng: -107.3025 },
  dc: { lat: 38.9072, lng: -77.0369 },
};

const STATE_NAME_TO_ABBR: Record<string, string> = {
  alabama: "al", alaska: "ak", arizona: "az", arkansas: "ar", california: "ca",
  colorado: "co", connecticut: "ct", delaware: "de", florida: "fl", georgia: "ga",
  hawaii: "hi", idaho: "id", illinois: "il", indiana: "in", iowa: "ia", kansas: "ks",
  kentucky: "ky", louisiana: "la", maine: "me", maryland: "md", massachusetts: "ma",
  michigan: "mi", minnesota: "mn", mississippi: "ms", missouri: "mo", montana: "mt",
  nebraska: "ne", nevada: "nv", "new hampshire": "nh", "new jersey": "nj",
  "new mexico": "nm", "new york": "ny", "north carolina": "nc", "north dakota": "nd",
  ohio: "oh", oklahoma: "ok", oregon: "or", pennsylvania: "pa", "rhode island": "ri",
  "south carolina": "sc", "south dakota": "sd", tennessee: "tn", texas: "tx",
  utah: "ut", vermont: "vt", virginia: "va", washington: "wa", "west virginia": "wv",
  wisconsin: "wi", wyoming: "wy",
};

function normalizeCityKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, " ").trim().replace(/,\s*usa?$/, "");
}

function tryDictionaryLookup(raw: string): Coords | null {
  const norm = normalizeCityKey(raw);
  if (!norm) return null;

  if (CITY_COORDS[norm]) return CITY_COORDS[norm];

  // Try converting full state name e.g. "Columbus, Ohio" -> "columbus, oh"
  const parts = norm.split(",").map((p) => p.trim());
  if (parts.length >= 2) {
    const stateAbbr = STATE_NAME_TO_ABBR[parts[1]] || parts[1];
    const normalizedPair = `${parts[0]}, ${stateAbbr}`;
    if (CITY_COORDS[normalizedPair]) return CITY_COORDS[normalizedPair];
  }

  // Try city name only without state if unique match
  const cityOnly = parts[0];
  const prefixMatches = Object.entries(CITY_COORDS).filter(
    ([k]) => k === cityOnly || k.startsWith(`${cityOnly},`)
  );
  if (prefixMatches.length === 1) {
    return prefixMatches[0][1];
  }

  return null;
}

function tryStateFallback(raw: string): Coords | null {
  const norm = normalizeCityKey(raw);
  const parts = norm.split(",").map((p) => p.trim());
  const tail = parts[parts.length - 1];
  if (STATE_FALLBACKS[tail]) return STATE_FALLBACKS[tail];
  if (STATE_FALLBACKS[norm]) return STATE_FALLBACKS[norm];
  return null;
}

export async function geocodeCity(cityLabel: string): Promise<Coords | null> {
  const trimmed = cityLabel.trim();
  if (!trimmed) return null;

  const dictHit = tryDictionaryLookup(trimmed);
  if (dictHit) return dictHit;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "FamilyQuestHub/1.0 (family-quest-hub)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const results = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      if (Array.isArray(results) && results[0]?.lat && results[0]?.lon) {
        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng };
        }
      }
    }
  } catch {
    // Graceful fallback to state center if offline or timed out
  }

  return tryStateFallback(trimmed);
}

export interface AddressGeocodeResult {
  lat: number;
  lng: number;
  cityLabel: string | null;
  exactMatch: boolean;
}

/**
 * Geocodes a full street address to exact house coordinates via OpenStreetMap Nominatim.
 * Falls back cleanly to city-level lookup if street number isn't resolved.
 */
export async function geocodeAddress(fullAddress: string): Promise<AddressGeocodeResult | null> {
  const trimmed = fullAddress.trim();
  if (!trimmed) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "FamilyQuestHub/1.0 (family-quest-hub)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const results = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          hamlet?: string;
          state?: string;
        };
      }>;
      if (Array.isArray(results) && results[0]?.lat && results[0]?.lon) {
        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const addr = results[0].address || {};
          const place = addr.city || addr.town || addr.village || addr.hamlet || null;
          const cityLabel =
            place && addr.state ? `${place}, ${addr.state}` : place || addr.state || null;
          return {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            cityLabel,
            exactMatch: true,
          };
        }
      }
    }
  } catch {
    // Fall back to city-level lookup below
  }

  const fallback = await geocodeCity(trimmed);
  if (!fallback) return null;
  return {
    lat: fallback.lat,
    lng: fallback.lng,
    cityLabel: null,
    exactMatch: false,
  };
}
