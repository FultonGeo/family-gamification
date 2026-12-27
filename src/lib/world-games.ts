export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function getCompassDirection(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): string {
  const dLng = ((toLng - fromLng) * Math.PI) / 180;
  const lat1 = (fromLat * Math.PI) / 180;
  const lat2 = (toLat * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"];
  return dirs[Math.round(deg / 45) % 8];
}

export function getHeatFeedback(miles: number): { emoji: string; label: string; color: string } {
  if (miles <= 40) return { emoji: "🔥", label: "Boiling Hot!", color: "#EF4444" };
  if (miles <= 150) return { emoji: "♨️", label: "Very Hot!", color: "#F97316" };
  if (miles <= 400) return { emoji: "☀️", label: "Warm", color: "#F59E0B" };
  if (miles <= 900) return { emoji: "🌤️", label: "Cool", color: "#38BDF8" };
  return { emoji: "❄️", label: "Freezing Cold", color: "#60A5FA" };
}

export type RadarPackId =
  | "daily"
  | "us_icons"
  | "parks_nature"
  | "us_history"
  | "sports_culture"
  | "family";

export const RADAR_PACKS: Array<{
  id: RadarPackId;
  emoji: string;
  label: string;
  desc: string;
}> = [
  { id: "daily", emoji: "🌟", label: "Daily 5", desc: "5 fresh US landmarks every day" },
  { id: "us_icons", emoji: "🇺🇸", label: "US Icons", desc: "Famous American monuments" },
  { id: "parks_nature", emoji: "🏞️", label: "US Nature", desc: "US National Parks & natural wonders" },
  { id: "us_history", emoji: "🏛️", label: "Historic USA", desc: "Historic American sites & cities" },
  { id: "sports_culture", emoji: "🎭", label: "Pop Culture", desc: "US music, movies & stadiums" },
  { id: "family", emoji: "🏠", label: "Family Hunt", desc: "Your Circle's hidden clues!" },
];

export interface GeoRadarTarget {
  id: string;
  name: string;
  city: string;
  region: string;
  category: Exclude<RadarPackId, "daily" | "family">;
  difficulty: "easy" | "medium" | "hard";
  clue: string;
  lat: number;
  lng: number;
  funFact: string;
}

export const GEO_RADAR_TARGETS: GeoRadarTarget[] = [
  // --- US ICONS (12) ---
  { id: "us-sol", name: "Statue of Liberty", city: "New York, NY", region: "Northeast USA — New York", category: "us_icons", difficulty: "easy", clue: "Copper lady welcoming ships in a famous East Coast harbor.", lat: 40.6892, lng: -74.0445, funFact: "Gifted by France in 1886, Lady Liberty stands 305 feet tall with her pedestal." },
  { id: "us-ggb", name: "Golden Gate Bridge", city: "San Francisco, CA", region: "West Coast USA — California", category: "us_icons", difficulty: "easy", clue: "International Orange suspension bridge over a foggy Pacific strait.", lat: 37.8199, lng: -122.4783, funFact: "Its iconic color was picked to help ships spot it easily through Bay fog." },
  { id: "us-arch", name: "Gateway Arch", city: "St. Louis, MO", region: "Midwest USA — Missouri", category: "us_icons", difficulty: "easy", clue: "630-foot stainless steel curve symbolizing the Gateway to the West.", lat: 38.6247, lng: -90.1848, funFact: "It's the tallest man-made monument in the United States!" },
  { id: "us-need", name: "Space Needle", city: "Seattle, WA", region: "Pacific Northwest — Washington", category: "us_icons", difficulty: "easy", clue: "Flying-saucer observation tower built for the 1962 World's Fair.", lat: 47.6205, lng: -122.3493, funFact: "Its designers sketched the first idea on a coffee shop placemat." },
  { id: "us-bean", name: "Cloud Gate ('The Bean')", city: "Chicago, IL", region: "Midwest USA — Illinois", category: "us_icons", difficulty: "easy", clue: "Mirror-smooth silver sculpture reflecting a windy Midwest skyline.", lat: 41.8827, lng: -87.6233, funFact: "Made of 168 stainless steel plates polished with zero visible seams." },
  { id: "us-rush", name: "Mount Rushmore", city: "Keystone, SD", region: "Great Plains USA — South Dakota", category: "us_icons", difficulty: "easy", clue: "Four presidential faces carved high into Black Hills granite.", lat: 43.8791, lng: -103.4591, funFact: "Each face is 60 feet tall — roughly the height of a 6-story building!" },
  { id: "us-lin", name: "Lincoln Memorial", city: "Washington, DC", region: "Mid-Atlantic USA — Washington, DC", category: "us_icons", difficulty: "easy", clue: "Marble temple anchored at the west end of the Reflecting Pool.", lat: 38.8893, lng: -77.0502, funFact: "Its 36 tall columns represent each US state at the time of Lincoln's death." },
  { id: "us-bell", name: "Liberty Bell", city: "Philadelphia, PA", region: "Northeast USA — Pennsylvania", category: "us_icons", difficulty: "medium", clue: "Famous cracked bronze bell displayed across from Independence Hall.", lat: 39.9496, lng: -75.1503, funFact: "It weighs over 2,000 pounds and rang to summon citizens in the 1700s." },
  { id: "us-alamo", name: "The Alamo", city: "San Antonio, TX", region: "South USA — Texas", category: "us_icons", difficulty: "medium", clue: "Historic limestone mission beside a winding downtown River Walk.", lat: 29.426, lng: -98.4861, funFact: "Built in the 1700s, it sits right in the heart of modern San Antonio." },
  { id: "us-pitt", name: "Point State Park", city: "Pittsburgh, PA", region: "Mid-Atlantic USA — Pennsylvania", category: "us_icons", difficulty: "medium", clue: "Giant fountain where three rivers meet beneath steel bridges.", lat: 40.4417, lng: -80.0119, funFact: "Pittsburgh actually has 446 bridges — more than Venice, Italy!" },
  { id: "us-hoover", name: "Hoover Dam", city: "Boulder City, NV / AZ", region: "Southwest USA — Nevada/Arizona Border", category: "us_icons", difficulty: "medium", clue: "Massive concrete arch dam holding back Lake Mead in Black Canyon.", lat: 36.016, lng: -114.7377, funFact: "Enough concrete was poured to pave a highway from San Francisco to New York." },
  { id: "us-kitty", name: "Wright Brothers Memorial", city: "Kill Devil Hills, NC", region: "Southeast USA — North Carolina", category: "us_icons", difficulty: "hard", clue: "Windy Outer Banks dunes where the first powered flight took off in 1903.", lat: 36.0175, lng: -75.67, funFact: "Orville's first flight lasted just 12 seconds and covered 120 feet!" },

  // --- PARKS & NATURE (12) ---
  { id: "nat-gc", name: "Grand Canyon", city: "Arizona", region: "Southwest USA — Arizona", category: "parks_nature", difficulty: "easy", clue: "Mile-deep striped desert canyon sculpted by the Colorado River.", lat: 36.1069, lng: -112.1129, funFact: "The rock layers at the bottom are nearly 2 billion years old." },
  { id: "nat-niag", name: "Niagara Falls", city: "Niagara Falls, NY", region: "Northeast USA — New York", category: "parks_nature", difficulty: "easy", clue: "Thundering waterfalls at America's oldest state park along the Niagara River.", lat: 43.0828, lng: -79.0742, funFact: "Over 6 million cubic feet of water rush over the crest every minute." },
  { id: "nat-ys", name: "Old Faithful (Yellowstone)", city: "Wyoming", region: "Mountain West USA — Wyoming", category: "parks_nature", difficulty: "easy", clue: "Famous geyser shooting boiling water skyward inside America's first national park.", lat: 44.4605, lng: -110.8281, funFact: "Yellowstone was established in 1872 — the world's first national park!" },
  { id: "nat-yos", name: "El Capitan (Yosemite)", city: "California", region: "West Coast USA — Sierra Nevada, CA", category: "parks_nature", difficulty: "medium", clue: "3,000-foot sheer granite cliff towering above pine valleys and waterfalls.", lat: 37.734, lng: -119.6377, funFact: "Climbers from around the world spend days sleeping on its vertical wall." },
  { id: "nat-smoky", name: "Great Smoky Mountains", city: "Gatlinburg, TN / NC", region: "Appalachia — Tennessee/NC Border", category: "parks_nature", difficulty: "medium", clue: "Misty blue mountain ridges — the most visited US national park.", lat: 35.6118, lng: -83.4895, funFact: "Its blue mist comes from plants releasing tiny natural vapor particles." },
  { id: "nat-zion", name: "Zion Canyon", city: "Springdale, UT", region: "Southwest USA — Utah", category: "parks_nature", difficulty: "medium", clue: "Towering red sandstone walls flanking the winding Virgin River Narrows.", lat: 37.2982, lng: -113.0263, funFact: "Hikers literally wade through the river between 1,000-foot rock walls!" },
  { id: "nat-acad", name: "Acadia (Cadillac Mountain)", city: "Bar Harbor, ME", region: "New England USA — Maine", category: "parks_nature", difficulty: "hard", clue: "Rocky Atlantic summit where you can catch America's earliest sunrise.", lat: 44.3526, lng: -68.2252, funFact: "From October to March, it's the first place in the US to see daylight." },
  { id: "nat-ever", name: "Everglades National Park", city: "Homestead, FL", region: "Southeast USA — South Florida", category: "parks_nature", difficulty: "medium", clue: "Subtropical 'River of Grass' home to alligators and airboats.", lat: 25.2866, lng: -80.8987, funFact: "It's the only place on Earth where both alligators and crocodiles live together!" },
  { id: "nat-arches", name: "Delicate Arch (Arches NP)", city: "Moab, UT", region: "Southwest USA — Utah", category: "parks_nature", difficulty: "medium", clue: "Iconic 52-foot freestanding red sandstone arch featured on Utah license plates.", lat: 38.7436, lng: -109.4993, funFact: "Wind and water carved over 2,000 natural stone arches inside Arches National Park!" },
  { id: "nat-rain", name: "Mount Rainier", city: "Washington", region: "Pacific Northwest — Washington", category: "parks_nature", difficulty: "medium", clue: "14,411-foot snow-capped volcano looming dramatically southeast of Puget Sound.", lat: 46.8523, lng: -121.7603, funFact: "It carries more glacial ice than any other peak in the lower 48 states." },
  { id: "nat-mamm", name: "Mammoth Cave", city: "Kentucky", region: "Midwest/South USA — Kentucky", category: "parks_nature", difficulty: "hard", clue: "World's longest known underground cave system with over 400 mapped miles.", lat: 37.1869, lng: -86.1005, funFact: "New passages are still being discovered by explorers every year!" },
  { id: "nat-volc", name: "Kīlauea Volcano", city: "Big Island, HI", region: "Pacific Islands — Hawaii", category: "parks_nature", difficulty: "hard", clue: "One of Earth's most active shield volcanoes on a tropical island.", lat: 19.4194, lng: -155.2878, funFact: "Its name means 'spewing' or 'much spreading' in Hawaiian." },

  // --- HISTORIC USA (12) ---
  { id: "his-gett", name: "Gettysburg National Military Park", city: "Gettysburg, PA", region: "Northeast USA — Pennsylvania", category: "us_history", difficulty: "easy", clue: "Rolling Pennsylvania hills where Abraham Lincoln delivered his most famous 272-word speech.", lat: 39.8147, lng: -77.2266, funFact: "Lincoln's Gettysburg Address lasted only about two minutes!" },
  { id: "his-bost", name: "Faneuil Hall & Freedom Trail", city: "Boston, MA", region: "New England USA — Massachusetts", category: "us_history", difficulty: "easy", clue: "Historic red-brick meeting hall nicknamed the 'Cradle of Liberty' on a 2.5-mile trail.", lat: 42.3601, lng: -71.0562, funFact: "A famous golden grasshopper weathervane has topped Faneuil Hall since 1742." },
  { id: "his-mtv", name: "George Washington's Mount Vernon", city: "Mount Vernon, VA", region: "Mid-Atlantic USA — Virginia", category: "us_history", difficulty: "easy", clue: "First US President's riverside estate overlooking the Potomac just south of Washington, DC.", lat: 38.7079, lng: -77.0861, funFact: "Its wooden siding was painted and dusted with sand to look like fancy stone!" },
  { id: "his-will", name: "Colonial Williamsburg", city: "Williamsburg, VA", region: "Mid-Atlantic USA — Virginia", category: "us_history", difficulty: "medium", clue: "Living-history 1700s capital where costumed blacksmiths and colonists greet visitors.", lat: 37.2707, lng: -76.7075, funFact: "Spanning 301 acres, it's the largest living-history museum in the country." },
  { id: "his-sumt", name: "Fort Sumter", city: "Charleston, SC", region: "Southeast USA — South Carolina", category: "us_history", difficulty: "medium", clue: "Brick island fort guarding Charleston Harbor where the Civil War's first shots echoed.", lat: 32.7525, lng: -79.8747, funFact: "Visitors can only reach this historic sea fort by ferry across the harbor." },
  { id: "his-alca", name: "Alcatraz Island", city: "San Francisco, CA", region: "West Coast USA — California", category: "us_history", difficulty: "easy", clue: "Rocky bay island known as 'The Rock', once home to America's most notorious prison.", lat: 37.827, lng: -122.423, funFact: "Before becoming a federal prison, it held the West Coast's very first lighthouse!" },
  { id: "his-stau", name: "Castillo de San Marcos", city: "St. Augustine, FL", region: "Southeast USA — Florida", category: "us_history", difficulty: "medium", clue: "Star-shaped coquina fortress in the oldest continuously inhabited city in the US.", lat: 29.8978, lng: -81.3115, funFact: "Its soft shell-stone walls actually absorbed cannonballs instead of shattering!" },
  { id: "his-ph", name: "Pearl Harbor National Memorial", city: "Honolulu, HI", region: "Pacific Islands — Hawaii", category: "us_history", difficulty: "easy", clue: "Serene white pavilion spanning a historic naval harbor on the island of Oahu.", lat: 21.3649, lng: -157.95, funFact: "More than 1.8 million visitors pay respects here each year." },
  { id: "his-elli", name: "Ellis Island", city: "New York Harbor, NY", region: "Northeast USA — New York", category: "us_history", difficulty: "easy", clue: "Red-brick gateway where over 12 million immigrants first arrived in America.", lat: 40.6995, lng: -74.0396, funFact: "Roughly 40% of Americans can trace at least one ancestor through its Great Hall!" },
  { id: "his-mch", name: "Fort McHenry", city: "Baltimore, MD", region: "Mid-Atlantic USA — Maryland", category: "us_history", difficulty: "medium", clue: "Harbor star fort whose giant flag inspired Francis Scott Key to write the national anthem.", lat: 39.2633, lng: -76.5797, funFact: "The original 1814 storm flag was a huge 30 by 42 feet!" },
  { id: "his-mesa", name: "Mesa Verde Cliff Dwellings", city: "Cortez, CO", region: "Mountain West USA — Colorado", category: "us_history", difficulty: "hard", clue: "Ancient sandstone villages tucked directly under towering canyon alcoves in southwest Colorado.", lat: 37.1838, lng: -108.4887, funFact: "Cliff Palace holds 150 rooms carved into the rock over 700 years ago." },
  { id: "his-tomb", name: "O.K. Corral", city: "Tombstone, AZ", region: "Southwest USA — Arizona", category: "us_history", difficulty: "hard", clue: "Old West silver-mining town famous for Wyatt Earp's legendary 30-second showdown.", lat: 31.7135, lng: -110.068, funFact: "Tombstone earned its nickname 'The Town Too Tough to Die' in the 1880s!" },

  // --- SPORTS, MUSIC & POP CULTURE (12) ---
  { id: "pop-holl", name: "Hollywood Sign", city: "Los Angeles, CA", region: "West Coast USA — California", category: "sports_culture", difficulty: "easy", clue: "Giant white hillside letters overlooking movie studios and palm trees.", lat: 34.1341, lng: -118.3215, funFact: "Originally built in 1923 as a temporary billboard saying 'HOLLYWOODLAND'." },
  { id: "pop-miami", name: "South Beach Art Deco", city: "Miami Beach, FL", region: "Southeast USA — Florida", category: "sports_culture", difficulty: "easy", clue: "Pastel neon oceanfront avenue straight out of a Vice City sunset!", lat: 25.7825, lng: -80.1301, funFact: "Home to the world's largest collection of historic 1930s Art Deco buildings." },
  { id: "pop-fq", name: "French Quarter", city: "New Orleans, LA", region: "Gulf South USA — Louisiana", category: "sports_culture", difficulty: "easy", clue: "Historic jazz-filled district famous for wrought-iron balconies and beignets.", lat: 29.9584, lng: -90.0644, funFact: "Founded in 1718 along a sweeping crescent bend of the Mississippi River." },
  { id: "pop-oh", name: "Rock & Roll Hall of Fame", city: "Cleveland, OH", region: "Midwest USA — Ohio", category: "sports_culture", difficulty: "easy", clue: "Glass pyramid standing on the shore of Lake Erie celebrating music legends.", lat: 41.5085, lng: -81.6954, funFact: "Cleveland DJ Alan Freed helped coin the phrase 'rock and roll' in 1951." },
  { id: "pop-grac", name: "Graceland", city: "Memphis, TN", region: "South USA — Tennessee", category: "sports_culture", difficulty: "medium", clue: "Famous musical mansion and Jungle Room once owned by the King of Rock.", lat: 35.0477, lng: -90.026, funFact: "It's the second-most visited private home in America after the White House!" },
  { id: "pop-fen", name: "Fenway Park", city: "Boston, MA", region: "New England USA — Massachusetts", category: "sports_culture", difficulty: "medium", clue: "Oldest Major League Baseball stadium, home to the 37-foot 'Green Monster'.", lat: 42.3467, lng: -71.0972, funFact: "Opened in 1912 — the very same week the Titanic sank!" },
  { id: "pop-lamb", name: "Lambeau Field", city: "Green Bay, WI", region: "Midwest USA — Wisconsin", category: "sports_culture", difficulty: "medium", clue: "Legendary football stadium known as the 'Frozen Tundra' with Cheesehead fans.", lat: 44.5013, lng: -88.0622, funFact: "The Green Bay Packers are the only community-owned team in the NFL." },
  { id: "pop-nash", name: "Grand Ole Opry", city: "Nashville, TN", region: "South USA — Tennessee", category: "sports_culture", difficulty: "medium", clue: "Historic country music stage with a famous oak circle cut from the old Ryman floor.", lat: 36.2067, lng: -86.6921, funFact: "It's the longest-running live radio broadcast in US history — since 1925!" },
  { id: "pop-indy", name: "Indianapolis Motor Speedway", city: "Speedway, IN", region: "Midwest USA — Indiana", category: "sports_culture", difficulty: "medium", clue: "Brickyard oval where drivers kiss a strip of bricks and drink milk after 500 miles.", lat: 39.795, lng: -86.2347, funFact: "You could fit the Vatican, Colosseum, Rose Bowl, and Wimbledon inside its oval!" },
  { id: "pop-vegas", name: "Welcome to Las Vegas Sign", city: "Las Vegas, NV", region: "Southwest USA — Nevada", category: "sports_culture", difficulty: "easy", clue: "Retro neon diamond sign greeting travelers arriving on the desert Strip.", lat: 36.082, lng: -115.1728, funFact: "Designed in 1959 — and it's never been copyrighted, so anyone can draw it!" },
  { id: "pop-kenn", name: "Kennedy Space Center", city: "Merritt Island, FL", region: "Southeast USA — Space Coast, FL", category: "sports_culture", difficulty: "medium", clue: "Atlantic launchpads where Apollo moon rockets and shuttles blasted into orbit.", lat: 28.5729, lng: -80.649, funFact: "Its Vehicle Assembly Building is so tall it can form indoor rain clouds!" },
  { id: "pop-shoe", name: "Ohio Stadium ('The Horseshoe')", city: "Columbus, OH", region: "Midwest USA — Ohio", category: "sports_culture", difficulty: "medium", clue: "Iconic horseshoe-shaped college football stadium beside the Olentangy River.", lat: 40.0017, lng: -83.0197, funFact: "It opened in 1922 and holds over 102,000 roaring fans on Saturdays!" },
];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyGeoTargets(
  dateStr: string,
  count = 5,
  pack: RadarPackId = "daily"
): GeoRadarTarget[] {
  const pool =
    pack === "daily" || pack === "family"
      ? GEO_RADAR_TARGETS
      : GEO_RADAR_TARGETS.filter((t) => t.category === pack);
  if (pool.length === 0) return [];
  const take = Math.min(count, pool.length);
  const start = hashSeed(`georadar:${pack}:${dateStr}`) % pool.length;
  const step = pool.length > 7 ? 7 : 3;
  const out: GeoRadarTarget[] = [];
  const used = new Set<string>();
  let idx = start;
  let guard = 0;
  while (out.length < take && guard < pool.length * 3) {
    const candidate = pool[idx % pool.length];
    if (!used.has(candidate.id)) {
      used.add(candidate.id);
      out.push(candidate);
    }
    idx += step;
    guard += 1;
  }
  return out;
}

// =========================================================================
// REAL-PLACE DROPS (No more fake random crates!)
// =========================================================================

export interface RealPlaceDrop {
  id: string;
  source: "local_osm" | "curated" | "community" | "family_landmark";
  placeName: string;
  category: string;
  relicName: string;
  relicEmoji: string;
  title: string;
  cityLabel: string;
  lat: number;
  lng: number;
  funFact: string;
  question: string;
  options: string[];
  correctAnswer: string;
  xpReward: number;
}

export const DROP_CATEGORIES = [
  { id: "park", label: "Park / Trail", emoji: "🌳" },
  { id: "museum", label: "Museum", emoji: "🏛️" },
  { id: "historic", label: "Historic Spot", emoji: "📜" },
  { id: "diner", label: "Food / Diner", emoji: "🍔" },
  { id: "stadium", label: "Sports Venue", emoji: "🏟️" },
  { id: "landmark", label: "Local Landmark", emoji: "📍" },
] as const;

export const CURATED_REAL_PLACES: Array<Omit<RealPlaceDrop, "id" | "source" | "title" | "relicName">> = [
  { placeName: "Rock & Roll Hall of Fame", category: "museum", relicEmoji: "🎸", cityLabel: "Cleveland, OH", lat: 41.5085, lng: -81.6954, funFact: "Designed by I.M. Pei on Lake Erie, it opened in 1995 to celebrate music pioneers.", question: "Which Great Lake sits right behind the Rock & Roll Hall of Fame?", options: ["Lake Erie", "Lake Tahoe", "Lake Huron", "Lake Superior"], correctAnswer: "Lake Erie", xpReward: 50 },
  { placeName: "Scioto Mile Fountain", category: "park", relicEmoji: "⛲", cityLabel: "Columbus, OH", lat: 39.9592, lng: -83.0054, funFact: "Its interactive water jets span 15,000 square feet right beside downtown Columbus.", question: "Which river winds alongside the Scioto Mile park?", options: ["Scioto River", "Hudson River", "Colorado River", "Charles River"], correctAnswer: "Scioto River", xpReward: 50 },
  { placeName: "COSI Science Center", category: "museum", relicEmoji: "🔬", cityLabel: "Columbus, OH", lat: 39.9602, lng: -83.007, funFact: "Over 300 hands-on exhibits make it a favorite Midwest stop for kids and grandparents.", question: "What does the 'S' stand for in Columbus's COSI museum?", options: ["Science", "Sports", "Ships", "Stars"], correctAnswer: "Science", xpReward: 50 },
  { placeName: "Franklin Park Conservatory", category: "park", relicEmoji: "🌺", cityLabel: "Columbus, OH", lat: 39.9657, lng: -82.9522, funFact: "Built in 1895, its glass palm house is modeled after Chicago's historic World's Fair!", question: "In which decade was Franklin Park Conservatory originally built?", options: ["1890s", "1950s", "1980s", "1920s"], correctAnswer: "1890s", xpReward: 50 },
  { placeName: "Hocking Hills Old Man's Cave", category: "park", relicEmoji: "🥾", cityLabel: "Logan, OH", lat: 39.4357, lng: -82.5403, funFact: "Carved by waterfalls into Black Hand sandstone over millions of years.", question: "What natural rock makes Hocking Hills' famous cliffs and caves?", options: ["Sandstone", "Marble", "Coral", "Lava rock"], correctAnswer: "Sandstone", xpReward: 50 },
  { placeName: "Point State Park", category: "park", relicEmoji: "🌊", cityLabel: "Pittsburgh, PA", lat: 40.4417, lng: -80.0119, funFact: "Where the Allegheny and Monongahela rivers join to form the Ohio River.", question: "How many rivers meet at Pittsburgh's iconic Point State Park?", options: ["Three rivers", "Two rivers", "Five rivers", "One river"], correctAnswer: "Three rivers", xpReward: 50 },
  { placeName: "National Museum of the US Air Force", category: "museum", relicEmoji: "✈️", cityLabel: "Dayton, OH", lat: 39.7812, lng: -84.1095, funFact: "It's the oldest and largest military aviation museum in the entire world!", question: "Which aviation-famous city hosts the National Museum of the US Air Force?", options: ["Dayton, OH", "Miami, FL", "Denver, CO", "Austin, TX"], correctAnswer: "Dayton, OH", xpReward: 50 },
  { placeName: "Cincinnati Zoo & Botanical Garden", category: "landmark", relicEmoji: "🦛", cityLabel: "Cincinnati, OH", lat: 39.1444, lng: -84.5086, funFact: "Home to Fiona the famous Nile hippo and founded way back in 1875!", question: "Which beloved baby hippo put the Cincinnati Zoo in headlines worldwide?", options: ["Fiona", "Luna", "Milo", "Daisy"], correctAnswer: "Fiona", xpReward: 50 },
  { placeName: "Art Institute of Chicago", category: "museum", relicEmoji: "🦁", cityLabel: "Chicago, IL", lat: 41.8796, lng: -87.6237, funFact: "Two bronze lions have guarded its Michigan Avenue entrance since 1894.", question: "What animal statues famously guard the front steps of the Art Institute of Chicago?", options: ["Lions", "Eagles", "Bears", "Horses"], correctAnswer: "Lions", xpReward: 50 },
  { placeName: "Millennium Park", category: "park", relicEmoji: "🪞", cityLabel: "Chicago, IL", lat: 41.8827, lng: -87.6233, funFact: "Its stainless-steel 'Bean' sculpture weighs about 110 tons!", question: "What is the official name of Chicago's shiny 'Bean' sculpture?", options: ["Cloud Gate", "Sky Mirror", "Silver Egg", "Lake Drop"], correctAnswer: "Cloud Gate", xpReward: 50 },
  { placeName: "Statue of Liberty", category: "historic", relicEmoji: "🗽", cityLabel: "New York, NY", lat: 40.6892, lng: -74.0445, funFact: "Her crown has 7 spikes representing the seven seas and seven continents.", question: "How many spikes shine around the Statue of Liberty's crown?", options: ["7", "5", "12", "13"], correctAnswer: "7", xpReward: 50 },
  { placeName: "Central Park", category: "park", relicEmoji: "🌳", cityLabel: "New York, NY", lat: 40.7829, lng: -73.9654, funFact: "Covering 843 acres, it attracts over 40 million visitors every single year.", question: "Roughly how many acres big is New York's Central Park?", options: ["843 acres", "80 acres", "5,000 acres", "12 acres"], correctAnswer: "843 acres", xpReward: 50 },
  { placeName: "Smithsonian Air & Space Museum", category: "museum", relicEmoji: "🚀", cityLabel: "Washington, DC", lat: 38.8882, lng: -77.0199, funFact: "You can stand right next to the 1903 Wright Flyer and the Apollo 11 Command Module!", question: "Which historic 1903 plane is displayed at the Smithsonian Air & Space Museum?", options: ["Wright Flyer", "Concorde", "Spirit of St. Louis II", "Spitfire"], correctAnswer: "Wright Flyer", xpReward: 50 },
  { placeName: "Liberty Bell Center", category: "historic", relicEmoji: "🔔", cityLabel: "Philadelphia, PA", lat: 39.9496, lng: -75.1503, funFact: "Its famous crack formed during a repair ring test back in 1846.", question: "Which city is home to the Liberty Bell?", options: ["Philadelphia", "Boston", "Baltimore", "Richmond"], correctAnswer: "Philadelphia", xpReward: 50 },
  { placeName: "Freedom Trail (Faneuil Hall)", category: "historic", relicEmoji: "🧱", cityLabel: "Boston, MA", lat: 42.3601, lng: -71.0562, funFact: "A 2.5-mile red brick line winds past 16 historic Revolutionary War stops.", question: "What color line guides walkers along Boston's Freedom Trail?", options: ["Red brick", "Blue paint", "Yellow chalk", "Green tape"], correctAnswer: "Red brick", xpReward: 50 },
  { placeName: "Georgia Aquarium", category: "landmark", relicEmoji: "🐋", cityLabel: "Atlanta, GA", lat: 33.7634, lng: -84.3951, funFact: "Its Ocean Voyager tank holds 6.3 million gallons — home to gentle whale sharks!", question: "What giant striped fish swims inside the Georgia Aquarium's biggest tank?", options: ["Whale shark", "Blue whale", "Great white", "Sailfish"], correctAnswer: "Whale shark", xpReward: 50 },
  { placeName: "Churchill Downs", category: "stadium", relicEmoji: "🏇", cityLabel: "Louisville, KY", lat: 38.2029, lng: -85.7702, funFact: "The Kentucky Derby is known as the 'Most Exciting Two Minutes in Sports'.", question: "What flower garland is draped over the Kentucky Derby winner?", options: ["Roses", "Sunflowers", "Tulips", "Daisies"], correctAnswer: "Roses", xpReward: 50 },
  { placeName: "Ryman Auditorium", category: "historic", relicEmoji: "🎻", cityLabel: "Nashville, TN", lat: 36.1613, lng: -86.7785, funFact: "Built in 1892, this former tabernacle has legendary acoustics loved by musicians.", question: "What nickname did the Ryman Auditorium earn in music history?", options: ["Mother Church of Country Music", "Electric Barn", "Bluegrass Hall", "Jazz Attic"], correctAnswer: "Mother Church of Country Music", xpReward: 50 },
  { placeName: "Jackson Square", category: "historic", relicEmoji: "🎺", cityLabel: "New Orleans, LA", lat: 29.9574, lng: -90.063, funFact: "Local painters line the iron fence right across from historic Café du Monde!", question: "What famous powdered-sugar pastry is served beside Jackson Square?", options: ["Beignets", "Churros", "Cannoli", "Pretzels"], correctAnswer: "Beignets", xpReward: 50 },
  { placeName: "Space Center Houston", category: "museum", relicEmoji: "🛰️", cityLabel: "Houston, TX", lat: 29.5518, lng: -95.098, funFact: "Home to one of only three real Saturn V moon rockets left on display!", question: "What iconic radio line did Apollo crews use to call Houston?", options: ["Houston, we have a problem", "Houston, pass the coffee", "Hello from Mars", "Houston, turn left"], correctAnswer: "Houston, we have a problem", xpReward: 50 },
  { placeName: "The Alamo", category: "historic", relicEmoji: "⭐", cityLabel: "San Antonio, TX", lat: 29.426, lng: -98.4861, funFact: "One of five historic Spanish missions along the San Antonio River.", question: "What river winds through downtown San Antonio near the Alamo?", options: ["San Antonio River", "Rio Grande", "Snake River", "Ohio River"], correctAnswer: "San Antonio River", xpReward: 50 },
  { placeName: "Vizcaya Museum & Gardens", category: "museum", relicEmoji: "🌴", cityLabel: "Miami, FL", lat: 25.7444, lng: -80.2104, funFact: "A bayside villa with European-style gardens looking right across Biscayne Bay.", question: "Which body of water sparkles right beside Miami's Vizcaya Gardens?", options: ["Biscayne Bay", "Chesapeake Bay", "Puget Sound", "Lake Michigan"], correctAnswer: "Biscayne Bay", xpReward: 50 },
  { placeName: "Gateway Arch Park", category: "landmark", relicEmoji: "🌉", cityLabel: "St. Louis, MO", lat: 38.6247, lng: -90.1848, funFact: "A tiny tram carries riders up inside the curving legs to the top observation room!", question: "How tall is the St. Louis Gateway Arch?", options: ["630 feet", "210 feet", "1,250 feet", "90 feet"], correctAnswer: 630 > 0 ? "630 feet" : "630 feet", xpReward: 50 },
  { placeName: "Griffith Observatory", category: "museum", relicEmoji: "🔭", cityLabel: "Los Angeles, CA", lat: 34.1184, lng: -118.3004, funFact: "It offers free public telescope viewing and a front-row view of the Hollywood Sign.", question: "What famous hillside landmark is visible from Griffith Observatory?", options: ["Hollywood Sign", "Space Needle", "Gateway Arch", "Eiffel Tower"], correctAnswer: "Hollywood Sign", xpReward: 50 },
  { placeName: "Pike Place Market", category: "diner", relicEmoji: "🐟", cityLabel: "Seattle, WA", lat: 47.6097, lng: -122.3425, funFact: "Opened in 1907, it's one of the oldest continuously running farmers' markets in the US.", question: "What are the Pike Place fishmongers famous for doing?", options: ["Throwing giant fish", "Juggling apples", "Singing opera", "Baking bread"], correctAnswer: "Throwing giant fish", xpReward: 50 },
  { placeName: "Golden Gate Park", category: "park", relicEmoji: "🌲", cityLabel: "San Francisco, CA", lat: 37.7694, lng: -122.4862, funFact: "It's even larger than New York's Central Park and even has a bison paddock!", question: "Which wild prairie animal actually lives in a paddock inside Golden Gate Park?", options: ["Bison", "Giraffes", "Penguins", "Camels"], correctAnswer: "Bison", xpReward: 50 },
  { placeName: "Henry Doorly Zoo", category: "landmark", relicEmoji: "🏜️", cityLabel: "Omaha, NE", lat: 41.2256, lng: -95.9288, funFact: "Houses the world's largest indoor desert dome right in the heart of Nebraska.", question: "What record-breaking glass dome sits inside Omaha's Henry Doorly Zoo?", options: ["Indoor Desert Dome", "Ice Volcano", "Wave Pool", "Corn Maze"], correctAnswer: "Indoor Desert Dome", xpReward: 50 },
  { placeName: "Mall of America", category: "landmark", relicEmoji: "🎢", cityLabel: "Bloomington, MN", lat: 44.8549, lng: -93.2422, funFact: "Large enough to fit 7 Yankee Stadiums — complete with an indoor roller coaster park!", question: "What surprising attraction sits right in the middle of the Mall of America?", options: ["An amusement park", "A ski mountain", "A submarine base", "A lighthouse"], correctAnswer: "An amusement park", xpReward: 50 },
  { placeName: "Red Rocks Amphitheatre", category: "stadium", relicEmoji: "🎶", cityLabel: "Morrison, CO", lat: 39.6654, lng: -105.2057, funFact: "Two 300-foot sandstone monoliths create natural concert acoustics near Denver.", question: "Which mountain state is home to Red Rocks Amphitheatre?", options: ["Colorado", "Florida", "Ohio", "Maine"], correctAnswer: "Colorado", xpReward: 50 },
  { placeName: "Eiffel Tower", category: "landmark", relicEmoji: "🗼", cityLabel: "Paris, France", lat: 48.8584, lng: 2.2945, funFact: "Every evening, 20,000 sparkling bulbs twinkle on the tower for 5 minutes each hour.", question: "Which river flows beside the Eiffel Tower in Paris?", options: ["The Seine", "The Thames", "The Danube", "The Tiber"], correctAnswer: "The Seine", xpReward: 50 },
];

export function selectNearestRealPlaces(
  anchors: Array<{ lat: number; lng: number }>,
  dateStr: string,
  count = 3
): RealPlaceDrop[] {
  const safeAnchors =
    anchors.length > 0 ? anchors : [{ lat: 39.9612, lng: -82.9988 }];
  const seed = hashSeed(`real-drops:${dateStr}`);

  // Sort curated real places by closest distance to any family home
  const ranked = CURATED_REAL_PLACES.map((p) => {
    const minDist = Math.min(
      ...safeAnchors.map((a) => haversineMiles(a.lat, a.lng, p.lat, p.lng))
    );
    return { p, minDist };
  }).sort((a, b) => a.minDist - b.minDist);

  // Rotate slightly among the nearest 8 so each day reveals fresh nearby spots!
  const windowSize = Math.min(8, ranked.length);
  const start = seed % windowSize;
  const picked: RealPlaceDrop[] = [];
  for (let i = 0; i < Math.min(count, windowSize); i++) {
    const item = ranked[(start + i) % windowSize].p;
    picked.push({
      ...item,
      id: `curated-${dateStr}-${i + 1}-${item.placeName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10)}`,
      source: "curated",
      relicName: item.placeName,
      title: item.placeName,
    });
  }
  return picked;
}

function categoryMetaForOsm(tags: Record<string, string | undefined>): {
  category: string;
  label: string;
  emoji: string;
} {
  if (tags.tourism === "museum") return { category: "museum", label: "Museum", emoji: "🏛️" };
  if (tags.historic) return { category: "historic", label: "Historic Spot", emoji: "📜" };
  if (tags.amenity === "library") return { category: "landmark", label: "Library", emoji: "📚" };
  if (tags.leisure === "park") return { category: "park", label: "Park / Green Space", emoji: "🌳" };
  return { category: "landmark", label: "Local Attraction", emoji: "📍" };
}

/**
 * Fetches REAL local named places (parks, museums, libraries, historic spots)
 * within 10km of a family's home using OpenStreetMap Overpass API.
 * Gracefully returns [] if offline or rate-limited.
 */
export async function fetchNearbyRealPlacesFromOSM(
  lat: number,
  lng: number,
  cityFallback = "your area"
): Promise<Array<Omit<RealPlaceDrop, "id" | "source" | "title" | "relicName">>> {
  try {
    const q = `[out:json][timeout:4];(
      node["leisure"="park"]["name"](around:9000,${lat},${lng});
      way["leisure"="park"]["name"](around:9000,${lat},${lng});
      node["tourism"~"museum|attraction"]["name"](around:10000,${lat},${lng});
      node["historic"~"monument|memorial"]["name"](around:10000,${lat},${lng});
      node["amenity"="library"]["name"](around:8000,${lat},${lng});
    );out center 18;`;

    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "FamilyQuestHub/1.0 (family-quest-hub)",
      },
      body: `data=${encodeURIComponent(q)}`,
      signal: AbortSignal.timeout(3800),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      elements?: Array<{
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const seen = new Set<string>();
    const results: Array<Omit<RealPlaceDrop, "id" | "source" | "title" | "relicName">> = [];
    for (const el of data.elements || []) {
      const tags = el.tags || {};
      const name = (tags.name || "").trim();
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      if (!name || name.length < 4 || name.length > 60 || !pLat || !pLng) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const meta = categoryMetaForOsm(tags);
      const allCats = ["Park / Green Space", "Museum", "Historic Spot", "Library"];
      const distractors = allCats.filter((c) => c !== meta.label).slice(0, 3);
      const options = [meta.label, ...distractors].sort((a, b) => a.localeCompare(b));
      const distMi = haversineMiles(lat, lng, pLat, pLng);

      results.push({
        placeName: name,
        category: meta.category,
        relicEmoji: meta.emoji,
        cityLabel: tags["addr:city"] || cityFallback,
        lat: Number(pLat.toFixed(5)),
        lng: Number(pLng.toFixed(5)),
        funFact: `A real local ${meta.label.toLowerCase()} about ${distMi} mile${distMi === 1 ? "" : "s"} from home!`,
        question: `What kind of real local place is "${name}"?`,
        options,
        correctAnswer: meta.label,
        xpReward: 50,
      });

      if (results.length >= 3) break;
    }
    return results;
  } catch {
    return [];
  }
}

export function buildFamilyLandmarkDrop(lm: {
  id: string;
  title: string;
  locationLabel: string | null;
  landmarkYear: string | null;
  authorName: string;
  lat: number;
  lng: number;
}): RealPlaceDrop {
  const yearNum = lm.landmarkYear ? Number(lm.landmarkYear) : NaN;
  if (Number.isFinite(yearNum) && yearNum > 1900 && yearNum <= 2100) {
    const opts = [
      String(yearNum),
      String(yearNum - 4),
      String(yearNum + 3),
      String(yearNum - 9),
    ].sort();
    return {
      id: `fam-lm-${lm.id}`,
      source: "family_landmark",
      placeName: lm.title,
      category: "landmark",
      relicName: lm.title,
      relicEmoji: "⭐",
      title: `Family Spot: ${lm.title}`,
      cityLabel: lm.locationLabel || "Family Landmark",
      lat: lm.lat,
      lng: lm.lng,
      funFact: `${lm.authorName} pinned this real family memory from ${yearNum}!`,
      question: `Which year is our family landmark "${lm.title}" from?`,
      options: opts,
      correctAnswer: String(yearNum),
      xpReward: 60,
    };
  }

  return {
    id: `fam-lm-${lm.id}`,
    source: "family_landmark",
    placeName: lm.title,
    category: "landmark",
    relicName: lm.title,
    relicEmoji: "⭐",
    title: `Family Spot: ${lm.title}`,
    cityLabel: lm.locationLabel || "Family Landmark",
    lat: lm.lat,
    lng: lm.lng,
    funFact: `Pinned on our map by ${lm.authorName}!`,
    question: `Which real memory is marked here on our family map?`,
    options: [lm.title, "Eiffel Tower", "Grand Canyon", "Big Ben"].sort(),
    correctAnswer: lm.title,
    xpReward: 55,
  };
}
