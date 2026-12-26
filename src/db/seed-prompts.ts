export interface QuestTemplateSeed {
  id: string;
  quest_type: "main" | "side" | "bounty";
  game_type:
    | "pass_the_story"
    | "then_vs_now"
    | "who_said_it"
    | "light_up_map"
    | "two_truths"
    | "geo_guess"
    | "mystery_sound"
    | "family_trivia";
  title: string;
  prompt_text: string;
  xp_reward: number;
  duration_hours: number;
  target_role: string | null;
}

// All 37 Starter Prompts verbatim from "Family Quest Hub — Starter Prompt Library & Quest Seeds"
export const QUEST_TEMPLATE_SEEDS: QuestTemplateSeed[] = [
  // --- 6 Main Quests ---
  {
    id: "MQ-01",
    quest_type: "main",
    game_type: "pass_the_story",
    title: "The Family Time Capsule: Wheels & Rides",
    prompt_text:
      "Share a photo or quick memory of the very first car you owned, learned to drive in, or loved riding in.",
    xp_reward: 250,
    duration_hours: 168,
    target_role: null,
  },
  {
    id: "MQ-02",
    quest_type: "main",
    game_type: "pass_the_story",
    title: "The Great Comfort Meal Hunt",
    prompt_text:
      "What's one dish, recipe, or snack that instantly reminds you of home growing up? Drop a photo, recipe, or 20-second voice story.",
    xp_reward: 250,
    duration_hours: 168,
    target_role: null,
  },
  {
    id: "MQ-03",
    quest_type: "main",
    game_type: "then_vs_now",
    title: "Then vs. Now: The Recreation Challenge",
    prompt_text:
      "Pick an old photo from the Family Vault and recreate the pose, outfit, or setting today.",
    xp_reward: 300,
    duration_hours: 336,
    target_role: null,
  },
  {
    id: "MQ-04",
    quest_type: "main",
    game_type: "who_said_it",
    title: "Soundtrack of Our Lives",
    prompt_text:
      "Name one song that instantly takes you back to high school or your early 20s, and tell us why in one sentence.",
    xp_reward: 200,
    duration_hours: 168,
    target_role: null,
  },
  {
    id: "MQ-05",
    quest_type: "main",
    game_type: "light_up_map",
    title: "Hometown Landmarks Atlas",
    prompt_text:
      "Drop a permanent Gold Star pin on a spot you used to hang out at, work at, or visit often—anywhere in the world—and tell us one memory from there.",
    xp_reward: 300,
    duration_hours: 336,
    target_role: null,
  },
  {
    id: "MQ-06",
    quest_type: "main",
    game_type: "pass_the_story",
    title: "Holidays Through the Decades",
    prompt_text:
      "Share one holiday tradition, disaster, or funny gift story from any decade.",
    xp_reward: 250,
    duration_hours: 168,
    target_role: null,
  },

  // --- 10 Side Quests ---
  {
    id: "SQ-01",
    quest_type: "side",
    game_type: "pass_the_story",
    title: "Pocket / Countertop Check",
    prompt_text: "Snap a photo of whatever is within arm's reach of you right now.",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-02",
    quest_type: "side",
    game_type: "pass_the_story",
    title: "Color Hunt: Something Green",
    prompt_text: "Snap a quick photo of something green in your house or yard today.",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-03",
    quest_type: "side",
    game_type: "mystery_sound",
    title: "15-Second Wisdom",
    prompt_text:
      "Record a 15-second voice note giving one piece of advice to your 20-year-old self.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "SQ-04",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Childhood Food Nemesis",
    prompt_text: "What's one food you absolutely refused to eat as a kid?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-05",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Morning Ritual",
    prompt_text:
      "Coffee, tea, or straight into the day? Show or tell us your go-to morning setup.",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-06",
    quest_type: "side",
    game_type: "mystery_sound",
    title: "Mystery Kitchen / Garage Sound",
    prompt_text:
      "Record a 5-second sound from somewhere in your house or neighborhood. Everyone guesses what it is!",
    xp_reward: 75,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-07",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Favorite Sitcom Character",
    prompt_text: "Which classic TV sitcom character are you most like, and why?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-08",
    quest_type: "side",
    game_type: "pass_the_story",
    title: "One-Line Joke",
    prompt_text: "Drop your best dad joke or worst pun. Voice or text.",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-09",
    quest_type: "side",
    game_type: "light_up_map",
    title: "Weather Report From Your Window",
    prompt_text: "Tap your city pin and post a quick photo of the sky right now.",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "SQ-10",
    quest_type: "side",
    game_type: "pass_the_story",
    title: "Check In on an Older Pin",
    prompt_text:
      "Leave a heart or a quick comment on any Gold Star story pin older than 7 days.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },

  // --- 6 Dad & VIP Spotlight Bounties ---
  {
    id: "BQ-01",
    quest_type: "bounty",
    game_type: "pass_the_story",
    title: "The First Job Bounty",
    prompt_text:
      "What was the very first job you ever had, what did it pay, and what's the funniest thing that happened there?",
    xp_reward: 150,
    duration_hours: 168,
    target_role: "Dad / VIP Spotlight",
  },
  {
    id: "BQ-02",
    quest_type: "bounty",
    game_type: "two_truths",
    title: "The Unbelievable True Story",
    prompt_text:
      "Give us two wild true stories from before 1990 and one totally made-up tall tale. Let's see who can spot the bluff!",
    xp_reward: 150,
    duration_hours: 72,
    target_role: "Dad / VIP Spotlight",
  },
  {
    id: "BQ-03",
    quest_type: "bounty",
    game_type: "pass_the_story",
    title: "Back in My Day: Tech Edition",
    prompt_text:
      "What's one piece of technology from your youth that younger folks today would have zero idea how to use?",
    xp_reward: 150,
    duration_hours: 168,
    target_role: "Dad / VIP Spotlight",
  },
  {
    id: "BQ-04",
    quest_type: "bounty",
    game_type: "light_up_map",
    title: "The Road Trip Pin",
    prompt_text:
      "Name a city or town you visited decades ago that surprised you. Drop a pin on the map and tell us the story.",
    xp_reward: 150,
    duration_hours: 168,
    target_role: "Dad / VIP Spotlight",
  },
  {
    id: "BQ-05",
    quest_type: "bounty",
    game_type: "pass_the_story",
    title: "Ask the VIP Anything",
    prompt_text:
      "Everyone in the Circle drops one question they've always wanted to ask Dad. He picks his favorite to answer by voice note.",
    xp_reward: 200,
    duration_hours: 168,
    target_role: "Entire Circle / VIP",
  },
  {
    id: "BQ-06",
    quest_type: "bounty",
    game_type: "pass_the_story",
    title: "Favorite Era Soundtrack",
    prompt_text:
      "Hum, sing, or tell us about the one song that always gets you tapping your foot.",
    xp_reward: 150,
    duration_hours: 168,
    target_role: "Dad / VIP Spotlight",
  },

  // --- 5 Two Truths & A Tall Tale Bank Prompts ---
  {
    id: "TT-01",
    quest_type: "side",
    game_type: "two_truths",
    title: "Two Truths: Weirdest Job",
    prompt_text: "The worst job or weirdest boss you ever had.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "TT-02",
    quest_type: "side",
    game_type: "two_truths",
    title: "Two Truths: Teenage Trouble",
    prompt_text: "The biggest trouble you got into as a teenager.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "TT-03",
    quest_type: "side",
    game_type: "two_truths",
    title: "Two Truths: Wild Coincidence",
    prompt_text: "A celebrity brush, weird coincidence, or crazy travel story.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "TT-04",
    quest_type: "side",
    game_type: "two_truths",
    title: "Two Truths: Hidden Skill",
    prompt_text: "Something surprisingly cool you used to be able to do (or tried to learn).",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "TT-05",
    quest_type: "side",
    game_type: "two_truths",
    title: "Two Truths: Kitchen Disaster",
    prompt_text: "A kitchen disaster or cooking experiment gone horribly wrong.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },

  // --- 5 Who Said It? Bank Prompts ---
  {
    id: "WS-01",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Who Said It: Worst Haircut",
    prompt_text: "What's the worst haircut you ever had?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "WS-02",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Who Said It: Forever Fast Food",
    prompt_text: "If you had to eat one fast-food meal for the rest of your life, what is it?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "WS-03",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Who Said It: Movie by Heart",
    prompt_text: "What's a movie you can quote from start to finish?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "WS-04",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Who Said It: Odd Collection",
    prompt_text: "What's the strangest thing you've ever collected or hoarded?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },
  {
    id: "WS-05",
    quest_type: "side",
    game_type: "who_said_it",
    title: "Who Said It: First Live Event",
    prompt_text: "What's the first concert or live event you ever went to?",
    xp_reward: 50,
    duration_hours: 24,
    target_role: null,
  },

  // --- 5 Geo-Guess the Memory Bank Prompts ---
  {
    id: "GG-01",
    quest_type: "side",
    game_type: "geo_guess",
    title: "Geo-Guess: Childhood Hangout",
    prompt_text: "Zoomed-in photo or clue of a favorite childhood hangout.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "GG-02",
    quest_type: "side",
    game_type: "geo_guess",
    title: "Geo-Guess: First Year On Your Own",
    prompt_text: "The street or city where someone lived their very first year on their own.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "GG-03",
    quest_type: "side",
    game_type: "geo_guess",
    title: "Geo-Guess: Road Trip Landmark",
    prompt_text: "A memorable vacation stop or family road trip landmark.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "GG-04",
    quest_type: "side",
    game_type: "geo_guess",
    title: "Geo-Guess: Legendary Meal",
    prompt_text: "The spot where someone had a legendary meal or restaurant moment.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
  {
    id: "GG-05",
    quest_type: "side",
    game_type: "geo_guess",
    title: "Geo-Guess: Lost Landmark",
    prompt_text: "An old school, ballpark, or arcade that might not even exist anymore.",
    xp_reward: 75,
    duration_hours: 48,
    target_role: null,
  },
];
