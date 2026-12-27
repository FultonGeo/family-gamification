export interface ConnectionsGroup {
  theme: string;
  difficulty: 1 | 2 | 3 | 4; // 1=Amber, 2=Sage, 3=Sky, 4=Plum
  words: string[];
}

export interface ConnectionsPuzzle {
  id: string;
  title: string;
  groups: ConnectionsGroup[];
}

export interface DailyPollDef {
  id: string;
  question: string;
  options: Array<{ id: string; label: string; emoji: string }>;
}

export interface MemoryCardPair {
  id: string;
  emoji: string;
  label: string;
}

function hashDateStr(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 120 warm, familiar 5-letter words for Daily Family Wordle
export const DAILY_WORDLE_WORDS: string[] = [
  "SMILE", "HEART", "HOMES", "PORCH", "QUILT", "BREAD", "SUGAR", "MAPLE",
  "APPLE", "PEACH", "BERRY", "HONEY", "SPICE", "LEMON", "MELON", "CREAM",
  "FEAST", "TOAST", "BACON", "PASTA", "PIZZA", "TACOS", "SALAD", "BROTH",
  "SUNNY", "CLOUD", "RAINY", "FROST", "BLOOM", "TULIP", "DAISY", "CEDAR",
  "BIRCH", "RIVER", "BROOK", "BEACH", "SHELL", "CORAL", "TRAIL", "CABIN",
  "LODGE", "TENTS", "FLAME", "SPARK", "EMBER", "LIGHT", "GLOWS", "STARS",
  "COMET", "ORBIT", "MUSIC", "PIANO", "FLUTE", "CHORD", "WALTZ", "DANCE",
  "LAUGH", "HAPPY", "JOLLY", "MERRY", "PEACE", "GRACE", "TRUST", "BRAVE",
  "SWEET", "EARTH", "BLANK", "SHEET", "CHAIR", "TABLE", "SPOON", "PLATE",
  "KNIFE", "GLASS", "CLOCK", "FRAME", "PHOTO", "ALBUM", "STORY", "NOVEL",
  "WORDS", "GUESS", "BOARD", "CHESS", "CARDS", "TIMER", "PRIZE", "AWARD",
  "BADGE", "CROWN", "JEWEL", "PEARL", "QUACK", "BUNNY", "PUPPY", "KITTY",
  "HORSE", "SHEEP", "ROBIN", "EAGLE", "OTTER", "WHALE", "SHARK", "ZEBRA",
  "PANDA", "KOALA", "TIGER", "TRAIN", "PLANE", "WHEEL", "DRIVE", "GLOBE",
  "WORLD", "DREAM", "MAGIC", "FAIRY", "CANDY", "JELLY", "FUDGE", "DONUT",
].filter((w) => w.length === 5 && /^[A-Z]{5}$/.test(w));

// Deduplicate just in case
const CLEAN_WORDLE_WORDS = Array.from(new Set(DAILY_WORDLE_WORDS));

export function getDailyWordleWord(dateStr: string): string {
  const idx = hashDateStr(`wordle:${dateStr}`) % CLEAN_WORDLE_WORDS.length;
  return CLEAN_WORDLE_WORDS[idx];
}

export function evaluateWordleGuess(
  guess: string,
  answer: string
): Array<"correct" | "present" | "absent"> {
  const g = guess.toUpperCase().split("");
  const a = answer.toUpperCase().split("");
  const result: Array<"correct" | "present" | "absent"> = Array(5).fill("absent");
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (g[i] === a[i]) {
      result[i] = "correct";
    } else {
      remaining[a[i]] = (remaining[a[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (result[i] !== "correct" && (remaining[g[i]] || 0) > 0) {
      result[i] = "present";
      remaining[g[i]] -= 1;
    }
  }
  return result;
}

// 18 rich family-friendly 4x4 Connections puzzles
export const DAILY_CONNECTIONS_PUZZLES: ConnectionsPuzzle[] = [
  {
    id: "conn-1",
    title: "Sunday Morning",
    groups: [
      { theme: "Breakfast Staples", difficulty: 1, words: ["PANCAKE", "WAFFLE", "OMELET", "TOAST"] },
      { theme: "Hot Beverages", difficulty: 2, words: ["COFFEE", "COCOA", "CHAI", "LATTE"] },
      { theme: "Living Room Comfort", difficulty: 3, words: ["QUILT", "SLIPPERS", "MUG", "SOFA"] },
      { theme: "Things With Pages", difficulty: 4, words: ["PAPER", "ALBUM", "COMIC", "NOVEL"] },
    ],
  },
  {
    id: "conn-2",
    title: "Road Trip Time",
    groups: [
      { theme: "Car Ride Snacks", difficulty: 1, words: ["PRETZELS", "TRAIL MIX", "CHIPS", "JERKY"] },
      { theme: "Classic Highway Signs", difficulty: 2, words: ["EXIT", "MERGE", "DETOUR", "YIELD"] },
      { theme: "Backseat Games", difficulty: 3, words: ["I SPY", "TRIVIA", "BINGO", "20 Qs"] },
      { theme: "Found in a Glovebox", difficulty: 4, words: ["NAPKINS", "MAP", "PEN", "SUNGLASSES"] },
    ],
  },
  {
    id: "conn-3",
    title: "Backyard Summer",
    groups: [
      { theme: "Cookout Favorites", difficulty: 1, words: ["BURGER", "HOT DOG", "CORN", "MELON"] },
      { theme: "Evening Bugs", difficulty: 2, words: ["FIREFLY", "CRICKET", "MOTH", "MOSQUITO"] },
      { theme: "Lawn Games", difficulty: 3, words: ["CORNHOLE", "BOCCE", "TAG", "CROQUET"] },
      { theme: "Ice Cream Toppings", difficulty: 4, words: ["FUDGE", "CHERRY", "SPRINKLES", "NUTS"] },
    ],
  },
  {
    id: "conn-4",
    title: "Baby & Nursery",
    groups: [
      { theme: "Sleep Time", difficulty: 1, words: ["CRIB", "LULLABY", "PACIFIER", "BLANKET"] },
      { theme: "First Milestones", difficulty: 2, words: ["SMILE", "GIGGLE", "CRAWL", "WAVE"] },
      { theme: "Nursery Toys", difficulty: 3, words: ["RATTLE", "BLOCKS", "MOBILE", "PLUSH"] },
      { theme: "Soft Textures", difficulty: 4, words: ["COTTON", "FLEECE", "VELVET", "DOWN"] },
    ],
  },
  {
    id: "conn-5",
    title: "Kitchen Secrets",
    groups: [
      { theme: "Baking Essentials", difficulty: 1, words: ["FLOUR", "SUGAR", "BUTTER", "EGGS"] },
      { theme: "Warm Spices", difficulty: 2, words: ["CINNAMON", "NUTMEG", "CLOVE", "GINGER"] },
      { theme: "Cookware", difficulty: 3, words: ["SKILLET", "WHISK", "COLANDER", "LADLE"] },
      { theme: "Ways to Cook Eggs", difficulty: 4, words: ["SCRAMBLE", "POACH", "BOIL", "FRY"] },
    ],
  },
  {
    id: "conn-6",
    title: "Game Night Classics",
    groups: [
      { theme: "Board Games", difficulty: 1, words: ["MONOPOLY", "SORRY", "CLUE", "LIFE"] },
      { theme: "Playing Card Suits", difficulty: 2, words: ["HEARTS", "SPADES", "CLUBS", "DIAMONDS"] },
      { theme: "Movie Night Munchies", difficulty: 3, words: ["POPCORN", "NACHOS", "M&Ms", "SODA"] },
      { theme: "Words Before 'BOARD'", difficulty: 4, words: ["SCORE", "CHECKER", "CUP", "KEY"] },
    ],
  },
  {
    id: "conn-7",
    title: "Cozy Autumn",
    groups: [
      { theme: "Fall Colors", difficulty: 1, words: ["AMBER", "RUSSET", "GOLD", "CRIMSON"] },
      { theme: "Orchard Treats", difficulty: 2, words: ["CIDER", "DONUT", "PIE", "CARAMEL"] },
      { theme: "Cool Weather Wear", difficulty: 3, words: ["SCARF", "SWEATER", "BOOTS", "FLANNEL"] },
      { theme: "Spooky Symbols", difficulty: 4, words: ["PUMPKIN", "BAT", "OWL", "GHOST"] },
    ],
  },
  {
    id: "conn-8",
    title: "Around the World",
    groups: [
      { theme: "Famous Landmarks", difficulty: 1, words: ["EIFFEL", "PYRAMID", "COLOSSEUM", "TAJ MAHAL"] },
      { theme: "Oceans", difficulty: 2, words: ["PACIFIC", "ATLANTIC", "INDIAN", "ARCTIC"] },
      { theme: "Compass Directions", difficulty: 3, words: ["NORTH", "SOUTH", "EAST", "WEST"] },
      { theme: "Travel Documents", difficulty: 4, words: ["PASSPORT", "TICKET", "VISA", "BOARDING"] },
    ],
  },
  {
    id: "conn-9",
    title: "Music & Nostalgia",
    groups: [
      { theme: "Retro Formats", difficulty: 1, words: ["VINYL", "CASSETTE", "CD", "8-TRACK"] },
      { theme: "String Instruments", difficulty: 2, words: ["GUITAR", "VIOLIN", "BANJO", "CELLO"] },
      { theme: "Song Parts", difficulty: 3, words: ["CHORUS", "VERSE", "BRIDGE", "OUTRO"] },
      { theme: "Dance Styles", difficulty: 4, words: ["WALTZ", "SWING", "SALSA", "TANGO"] },
    ],
  },
  {
    id: "conn-10",
    title: "In the Garden",
    groups: [
      { theme: "Popular Flowers", difficulty: 1, words: ["ROSE", "TULIP", "DAISY", "LILY"] },
      { theme: "Garden Tools", difficulty: 2, words: ["TROWEL", "RAKE", "HOSE", "SHEARS"] },
      { theme: "Backyard Birds", difficulty: 3, words: ["ROBIN", "BLUE JAY", "CARDINAL", "FINCH"] },
      { theme: "Herb Patch", difficulty: 4, words: ["BASIL", "MINT", "THYME", "SAGE"] },
    ],
  },
  {
    id: "conn-11",
    title: "School Days",
    groups: [
      { theme: "Backpack Supplies", difficulty: 1, words: ["PENCIL", "ERASER", "RULER", "FOLDER"] },
      { theme: "Recess Classics", difficulty: 2, words: ["SWING", "SLIDE", "SEESAW", "HOPSCOTCH"] },
      { theme: "School Subjects", difficulty: 3, words: ["MATH", "HISTORY", "ART", "SCIENCE"] },
      { theme: "Cafeteria Tray", difficulty: 4, words: ["MILK", "PIZZA", "APPLE", "NAPKIN"] },
    ],
  },
  {
    id: "conn-12",
    title: "Beach Vacation",
    groups: [
      { theme: "Beach Bag Essentials", difficulty: 1, words: ["TOWEL", "SUNSCREEN", "HAT", "FLIP-FLOPS"] },
      { theme: "Tidepool Finds", difficulty: 2, words: ["STARFISH", "CRAB", "SHELL", "KELP"] },
      { theme: "Water Activities", difficulty: 3, words: ["SWIM", "SNORKEL", "KAYAK", "SURF"] },
      { theme: "Things Made of Sand", difficulty: 4, words: ["CASTLE", "DUNE", "HOURGLASS", "MOAT"] },
    ],
  },
];

export function getDailyConnections(dateStr: string): ConnectionsPuzzle {
  const idx = hashDateStr(`conn:${dateStr}`) % DAILY_CONNECTIONS_PUZZLES.length;
  return DAILY_CONNECTIONS_PUZZLES[idx];
}

// 30 intergenerational "This or That" Daily Family Polls
export const DAILY_POLLS: DailyPollDef[] = [
  { id: "p-1", question: "Ultimate Sunday breakfast?", options: [{ id: "a", label: "Pancakes", emoji: "🥞" }, { id: "b", label: "Waffles", emoji: "🧇" }, { id: "c", label: "Bacon & Eggs", emoji: "🍳" }] },
  { id: "p-2", question: "Dream family vacation?", options: [{ id: "a", label: "Beach Trip", emoji: "🏖️" }, { id: "b", label: "Mountain Cabin", emoji: "🏔️" }, { id: "c", label: "Big City", emoji: "🏙️" }] },
  { id: "p-3", question: "Best season of the year?", options: [{ id: "a", label: "Spring", emoji: "🌸" }, { id: "b", label: "Summer", emoji: "☀️" }, { id: "c", label: "Fall", emoji: "🍂" }, { id: "d", label: "Winter", emoji: "❄️" }] },
  { id: "p-4", question: "Movie night popcorn style?", options: [{ id: "a", label: "Extra Butter", emoji: "🧈" }, { id: "b", label: "Kettle Sweet", emoji: "🍿" }, { id: "c", label: "Caramel Corn", emoji: "🍯" }] },
  { id: "p-5", question: "Early bird or night owl?", options: [{ id: "a", label: "Early Bird", emoji: "🌅" }, { id: "b", label: "Night Owl", emoji: "🦉" }, { id: "c", label: "Afternoon Napper", emoji: "😴" }] },
  { id: "p-6", question: "Favorite ice cream vessel?", options: [{ id: "a", label: "Waffle Cone", emoji: "🍦" }, { id: "b", label: "Cup / Bowl", emoji: "🍨" }, { id: "c", label: "Root Beer Float", emoji: "🥤" }] },
  { id: "p-7", question: "Pizza crust verdict?", options: [{ id: "a", label: "Thin & Crispy", emoji: "🍕" }, { id: "b", label: "Deep Dish", emoji: "🧀" }, { id: "c", label: "Classic Hand-Tossed", emoji: "👌" }] },
  { id: "p-8", question: "Morning drink champion?", options: [{ id: "a", label: "Coffee", emoji: "☕" }, { id: "b", label: "Tea", emoji: "🍵" }, { id: "c", label: "Orange Juice", emoji: "🍊" }] },
  { id: "p-9", question: "Pineapple on pizza?", options: [{ id: "a", label: "Yes, love it!", emoji: "🍍" }, { id: "b", label: "Never ever!", emoji: "🚫" }, { id: "c", label: "Maybe a bite", emoji: "🤔" }] },
  { id: "p-10", question: "Dogs or cats (or both)?", options: [{ id: "a", label: "Team Dog", emoji: "🐶" }, { id: "b", label: "Team Cat", emoji: "🐱" }, { id: "c", label: "Love Both!", emoji: "🐾" }] },
  { id: "p-11", question: "How do you read books?", options: [{ id: "a", label: "Paper Pages", emoji: "📖" }, { id: "b", label: "Audiobooks", emoji: "🎧" }, { id: "c", label: "E-Reader", emoji: "📱" }] },
  { id: "p-12", question: "Best road trip seat?", options: [{ id: "a", label: "Driver", emoji: "🚗" }, { id: "b", label: "DJ / Navigator", emoji: "🗺️" }, { id: "c", label: "Backseat Snack Boss", emoji: "🥨" }] },
  { id: "p-13", question: "Pie champion at holidays?", options: [{ id: "a", label: "Apple Pie", emoji: "🍎" }, { id: "b", label: "Pumpkin Pie", emoji: "🎃" }, { id: "c", label: "Pecan Pie", emoji: "🥧" }, { id: "d", label: "Chocolate / Silk", emoji: "🍫" }] },
  { id: "p-14", question: "Best weekend activity?", options: [{ id: "a", label: "Board Games", emoji: "🎲" }, { id: "b", label: "Nature Walk", emoji: "🌲" }, { id: "c", label: "Cooking Together", emoji: "🍲" }] },
  { id: "p-15", question: "Favorite classic candy?", options: [{ id: "a", label: "Chocolate Bar", emoji: "🍫" }, { id: "b", label: "Gummy Bears", emoji: "🐻" }, { id: "c", label: "Peanut Butter Cups", emoji: "🥜" }] },
  { id: "p-16", question: "Campfire s'more marshmallow?", options: [{ id: "a", label: "Light Golden", emoji: "✨" }, { id: "b", label: "Toasty Brown", emoji: "🔥" }, { id: "c", label: "Extra Crispy Burnt!", emoji: "🖤" }] },
  { id: "p-17", question: "Rainy afternoon vibe?", options: [{ id: "a", label: "Cozy Movie", emoji: "🎬" }, { id: "b", label: "Hot Soup & Book", emoji: "🥣" }, { id: "c", label: "Puzzle on Table", emoji: "🧩" }] },
  { id: "p-18", question: "Window or aisle seat?", options: [{ id: "a", label: "Window View", emoji: "🪟" }, { id: "b", label: "Aisle Legroom", emoji: "🚶" }] },
  { id: "p-19", question: "Favorite potato style?", options: [{ id: "a", label: "French Fries", emoji: "🍟" }, { id: "b", label: "Mashed & Gravy", emoji: "🥔" }, { id: "c", label: "Baked & Loaded", emoji: "🧈" }] },
  { id: "p-20", question: "Gift wrapping personality?", options: [{ id: "a", label: "Crisp Origami", emoji: "🎁" }, { id: "b", label: "Gift Bag + Tissue", emoji: "🛍️" }, { id: "c", label: "Lots of Tape!", emoji: "😂" }] },
];

export function getDailyPoll(dateStr: string): DailyPollDef {
  const idx = hashDateStr(`poll:${dateStr}`) % DAILY_POLLS.length;
  return DAILY_POLLS[idx];
}

// 6 rotating 8-pair sets for Memory Card Match
export const MEMORY_CARD_SETS: Array<{ theme: string; pairs: MemoryCardPair[] }> = [
  {
    theme: "Family Kitchen",
    pairs: [
      { id: "k1", emoji: "🥞", label: "Pancakes" },
      { id: "k2", emoji: "🍕", label: "Pizza" },
      { id: "k3", emoji: "🍪", label: "Cookies" },
      { id: "k4", emoji: "🍲", label: "Soup" },
      { id: "k5", emoji: "🍎", label: "Apple" },
      { id: "k6", emoji: "☕", label: "Coffee" },
      { id: "k7", emoji: "🧁", label: "Cupcake" },
      { id: "k8", emoji: "🍦", label: "Ice Cream" },
    ],
  },
  {
    theme: "Road Trip",
    pairs: [
      { id: "r1", emoji: "🚗", label: "Road Trip" },
      { id: "r2", emoji: "🗺️", label: "Map" },
      { id: "r3", emoji: "⛰️", label: "Mountains" },
      { id: "r4", emoji: "🏖️", label: "Beach" },
      { id: "r5", emoji: "⛺", label: "Camp" },
      { id: "r6", emoji: "📸", label: "Camera" },
      { id: "r7", emoji: "🧭", label: "Compass" },
      { id: "r8", emoji: "🌅", label: "Sunset" },
    ],
  },
  {
    theme: "Woodland Friends",
    pairs: [
      { id: "w1", emoji: "🦉", label: "Owl" },
      { id: "w2", emoji: "🦊", label: "Fox" },
      { id: "w3", emoji: "🐻", label: "Bear" },
      { id: "w4", emoji: "🐢", label: "Turtle" },
      { id: "w5", emoji: "🦋", label: "Butterfly" },
      { id: "w6", emoji: "🐿️", label: "Squirrel" },
      { id: "w7", emoji: "🐝", label: "Honeybee" },
      { id: "w8", emoji: "🐸", label: "Frog" },
    ],
  },
  {
    theme: "Cozy Nursery",
    pairs: [
      { id: "n1", emoji: "🍼", label: "Bottle" },
      { id: "n2", emoji: "🧸", label: "Teddy" },
      { id: "n3", emoji: "🌙", label: "Moon" },
      { id: "n4", emoji: "⭐", label: "Star" },
      { id: "n5", emoji: "🦆", label: "Duckie" },
      { id: "n6", emoji: "🎈", label: "Balloon" },
      { id: "n7", emoji: "🌈", label: "Rainbow" },
      { id: "n8", emoji: "🚂", label: "Train" },
    ],
  },
];

export function getDailyMemorySet(dateStr: string): { theme: string; pairs: MemoryCardPair[] } {
  const idx = hashDateStr(`memory:${dateStr}`) % MEMORY_CARD_SETS.length;
  return MEMORY_CARD_SETS[idx];
}

export function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}
