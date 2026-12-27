export interface TriviaQuestionItem {
  id: string;
  category: string;
  categoryLabel: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface TriviaCategoryMeta {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  emoji: string;
}

export const TRIVIA_CATEGORIES: TriviaCategoryMeta[] = [
  {
    id: "family_vault",
    label: "Family Vault Edition",
    shortLabel: "Family Vault",
    description: "Built straight from your Circle's shared stories, years, and landmarks.",
    emoji: "🏠",
  },
  {
    id: "throwbacks",
    label: "70s, 80s & 90s Throwbacks",
    shortLabel: "Throwbacks",
    description: "Cassette tapes, classic toys, arcade legends, and retro pop culture.",
    emoji: "📼",
  },
  {
    id: "geography",
    label: "World & Road Trips",
    shortLabel: "Geography",
    description: "US landmarks, state capitals, national parks, and global wonders.",
    emoji: "🗺️",
  },
  {
    id: "movies_music",
    label: "Movies, TV & Music",
    shortLabel: "Movies & Music",
    description: "Iconic soundtracks, sitcoms, blockbuster quotes, and timeless hits.",
    emoji: "🎬",
  },
  {
    id: "food_kitchen",
    label: "Food & Kitchen Classics",
    shortLabel: "Food",
    description: "Comfort dishes, spices, regional specialties, and baking trivia.",
    emoji: "🍳",
  },
  {
    id: "history_inventions",
    label: "History & Inventions",
    shortLabel: "History",
    description: "Everyday breakthroughs, space exploration, and memorable milestones.",
    emoji: "💡",
  },
  {
    id: "nature_science",
    label: "Nature & Animals",
    shortLabel: "Nature",
    description: "Wildlife superpowers, oceans, weather, and backyard science.",
    emoji: "🦉",
  },
  {
    id: "kids_animation",
    label: "Kids & Animated Classics",
    shortLabel: "Kids & Animation",
    description: "Beloved animated movies, picture books, and Saturday morning legends.",
    emoji: "🧸",
  },
  {
    id: "sports_classics",
    label: "Sports & Backyard Games",
    shortLabel: "Sports",
    description: "Olympics, baseball lore, classic records, and backyard favorites.",
    emoji: "⚾",
  },
  {
    id: "riddles_wordplay",
    label: "Riddles & Wordplay",
    shortLabel: "Riddles",
    description: "Playful family-friendly brainteasers for every age at the table.",
    emoji: "🧩",
  },
  {
    id: "holidays_traditions",
    label: "Holidays & Traditions",
    shortLabel: "Holidays",
    description: "Seasonal customs, celebrations, and festive fun facts worldwide.",
    emoji: "🎉",
  },
];

const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  TRIVIA_CATEGORIES.map((c) => [c.id, c.shortLabel])
);

type RawQ = [string, string[], string, string];

function makeCategory(category: string, rows: RawQ[]): TriviaQuestionItem[] {
  const categoryLabel = CATEGORY_LABEL_MAP[category] || category;
  return rows.map(([prompt, options, correctAnswer, explanation], idx) => ({
    id: `${category}-${idx + 1}`,
    category,
    categoryLabel,
    prompt,
    options,
    correctAnswer,
    explanation,
  }));
}

export const TRIVIA_BANK: TriviaQuestionItem[] = [
  // ---- 70s, 80s & 90s Throwbacks (16) ----
  ...makeCategory("throwbacks", [
    ["In what year did Sony introduce the original Walkman portable cassette player?", ["1975", "1979", "1983", "1986"], "1979", "The blue-and-silver TPS-L2 Walkman launched in Japan in July 1979."],
    ["Which household pencil-like tool famously saved tangled cassette tape ribbons?", ["Paperclip", "No. 2 pencil", "Cotton swab", "Butter knife"], "No. 2 pencil", "A standard hexagonal pencil fit the cassette reel spokes just right to wind tape back in."],
    ["What was the very first music video played on MTV when it launched in 1981?", ["Thriller", "Video Killed the Radio Star", "Take On Me", "Billie Jean"], "Video Killed the Radio Star", "The Buggles' hit kicked off MTV's broadcast on August 1, 1981."],
    ["Which puzzle cube became a worldwide craze in 1980 after being invented by a Hungarian professor?", ["Boggle", "Rubik's Cube", "Mastermind", "Simon"], "Rubik's Cube", "Ernő Rubik originally created it in 1974 as a teaching model for 3D geometry."],
    ["What electronic pocket pet from Japan needed constant feeding and cleaning in the late 1990s?", ["Furby", "Tamagotchi", "Game Boy", "Giga Pet"], "Tamagotchi", "Bandai released Tamagotchi in 1996, sparking a global digital pet craze."],
    ["Which arcade game released in 1980 was originally named 'Puck Man' in Japan?", ["Galaga", "Frogger", "Pac-Man", "Donkey Kong"], "Pac-Man", "The name was changed to Pac-Man for North America to avoid mischievous marquee edits."],
    ["What color was the classic 1980s Trapper Keeper Velcro flap typically known for?", ["Bright neon graphics", "Plain burlap", "Velvet lace", "Chalkboard black"], "Bright neon graphics", "Trapper Keepers became school hallway icons with bold lasers, geometric shapes, and sports art."],
    ["Which home video format beat Betamax in the famous 1980s videotape format war?", ["LaserDisc", "VHS", "MiniDV", "Super 8"], "VHS", "VHS offered longer recording times and lower machine prices, winning the rental market."],
    ["In what year was the first Nintendo Entertainment System (NES) widely released in North America?", ["1981", "1985", "1989", "1992"], "1985", "Nintendo tested the NES in New York in late 1985 before rolling it out nationwide in 1986."],
    ["Which soft-drink relaunch in 1985 prompted so many letters that the company brought back 'Classic'?", ["Crystal Pepsi", "New Coke", "Surge", "Tab Clear"], "New Coke", "Coca-Cola returned to the original formula just 79 days after introducing New Coke."],
    ["What iconic 1970s mood-tracking ring changed color based on skin temperature?", ["Mood ring", "Glow band", "Friendship cuff", "Slap bracelet"], "Mood ring", "Liquid crystals inside the ring shifted hues as blood flow changed finger temperature."],
    ["Which handheld toy from 1978 tested players' memory with four glowing colored buttons?", ["Lite-Brite", "Simon", "Speak & Spell", "Merlin"], "Simon", "Simon was invented by Ralph Baer and became a classic family living-room challenge."],
    ["What 1990s toy came with springy steel strips that curled tightly around your wrist?", ["Slap bracelet", "Beanie Baby", "Silly Bandz", "Pogs"], "Slap bracelet", "A Wisconsin teacher invented slap bracelets in 1983 before they exploded in 1990."],
    ["Which classic portable music player replaced the cassette Walkman for CDs in 1984?", ["Zune", "Discman", "Boombox", "MiniDisc"], "Discman", "Sony's D-50 Discman brought CD audio on the go—just try not to jog with it!"],
    ["What colorful stackable plastic cap game swept schoolyards in the mid-1990s?", ["Marbles", "Pogs", "Jacks", "Tiddlywinks"], "Pogs", "Named after Passionfruit-Orange-Guava juice caps from Hawaii, Pogs peaked in 1994–95."],
    ["Which 1970s-era board game asked players to guess a mystery suspect, weapon, and room?", ["Risk", "Clue", "Sorry!", "Life"], "Clue", "Known as Cluedo in the UK, Clue remained a rainy-Sunday staple all through the 70s and 80s."],
  ]),

  // ---- World & Road Trips (16) ----
  ...makeCategory("geography", [
    ["Which US state has the most shoreline miles when counting tidal bays and islands?", ["Florida", "California", "Alaska", "Michigan"], "Alaska", "Alaska has over 6,600 miles of coastline—more than all other US states combined."],
    ["What is the capital city of Canada?", ["Toronto", "Montreal", "Ottawa", "Vancouver"], "Ottawa", "Queen Victoria chose Ottawa in 1857 for its location between Ontario and Quebec."],
    ["Which famous highway stretched from Chicago to Santa Monica and was nicknamed 'The Mother Road'?", ["Route 66", "US-1", "Pacific Coast Hwy", "I-80"], "Route 66", "Commissioned in 1926, Route 66 defined mid-century American family road trips."],
    ["Which Great Lake is the largest by surface area?", ["Lake Michigan", "Lake Huron", "Lake Superior", "Lake Erie"], "Lake Superior", "Lake Superior holds about 10% of the world's surface fresh water."],
    ["Which US National Park is famous for the geyser called Old Faithful?", ["Yosemite", "Yellowstone", "Glacier", "Zion"], "Yellowstone", "Established in 1872, Yellowstone was the very first national park in the world."],
    ["What is the longest river flowing through the United States?", ["Colorado River", "Mississippi River", "Missouri River", "Rio Grande"], "Missouri River", "At roughly 2,341 miles, the Missouri edges out the Mississippi by about 1 mile."],
    ["Which European city is home to the iconic Colosseum?", ["Athens", "Rome", "Milan", "Naples"], "Rome", "Built around 70–80 AD, the Colosseum could seat over 50,000 spectators."],
    ["Which US state is nicknamed 'The Buckeye State'?", ["Indiana", "Ohio", "Kentucky", "Pennsylvania"], "Ohio", "Ohio earned the nickname from the Ohio buckeye trees that thrived across the region."],
    ["Which mountain range forms a natural border along the spine of western South America?", ["Rockies", "Alps", "Andes", "Himalayas"], "Andes", "Stretching over 4,300 miles, the Andes is the longest continental mountain range on Earth."],
    ["What body of water separates southern Florida from Cuba?", ["Gulf of St. Lawrence", "Straits of Florida", "Hudson Bay", "Chesapeake Bay"], "Straits of Florida", "At its narrowest point, Key West is only about 90 miles from Cuba."],
    ["Which state capital sits at roughly 5,280 feet above sea level?", ["Salt Lake City", "Denver", "Santa Fe", "Boise"], "Denver", "A brass marker on the Colorado State Capitol steps marks exactly one mile high."],
    ["Which iconic Australian landmark is a giant sandstone monolith in the Outback?", ["Uluru", "Great Barrier Reef", "Blue Mountains", "Bondi Cliff"], "Uluru", "Uluru rises over 1,100 feet above the surrounding desert plain and glows red at sunset."],
    ["What is the smallest US state by land area?", ["Delaware", "Connecticut", "Rhode Island", "Hawaii"], "Rhode Island", "Rhode Island covers about 1,034 square miles of land—you can cross it in under an hour."],
    ["Which river runs straight through the heart of the Grand Canyon?", ["Columbia River", "Colorado River", "Snake River", "Arkansas River"], "Colorado River", "Over millions of years, the Colorado River carved a canyon up to a mile deep."],
    ["Which country has the most natural lakes in the world?", ["United States", "Finland", "Canada", "Norway"], "Canada", "Canada has more lakes than all other countries combined—over 879,000 large lakes."],
    ["Which US bridge connects San Francisco to Marin County with its famous 'International Orange' towers?", ["Brooklyn Bridge", "Golden Gate Bridge", "Bay Bridge", "Mackinac Bridge"], "Golden Gate Bridge", "Opened in 1937, the Golden Gate's color was chosen to stand out clearly in fog."],
  ]),

  // ---- Movies, TV & Music (16) ----
  ...makeCategory("movies_music", [
    ["In 'The Wizard of Oz', what color were Dorothy's slippers in the 1939 movie?", ["Silver", "Ruby red", "Emerald green", "Gold"], "Ruby red", "They were silver in the original book, but filmmakers chose ruby red to show off Technicolor."],
    ["Which classic sitcom featured a friendly neighborhood bar where 'everybody knows your name'?", ["Seinfeld", "Cheers", "Friends", "Frasier"], "Cheers", "Set in Boston, Cheers ran for 11 seasons from 1982 to 1993."],
    ["Who sang the 1971 timeless piano ballad 'Imagine'?", ["Paul McCartney", "Elton John", "John Lennon", "Billy Joel"], "John Lennon", "Recorded in England in 1971, 'Imagine' became Lennon's best-selling solo single."],
    ["In 'Back to the Future', what speed must the DeLorean reach to travel through time?", ["55 mph", "65 mph", "88 mph", "100 mph"], "88 mph", "Once it hits 88 miles per hour, the flux capacitor kicks in with serious fireworks."],
    ["Which Pixar movie was the very first feature-length film created entirely with computer animation?", ["A Bug's Life", "Toy Story", "Finding Nemo", "Monsters, Inc."], "Toy Story", "Released in 1995, Toy Story introduced Woody and Buzz Lightyear to families everywhere."],
    ["Which instrument has 88 keys on a standard modern concert model?", ["Accordion", "Grand piano", "Harpsichord", "Pipe organ"], "Grand piano", "A standard piano features 52 white keys and 36 black keys."],
    ["What is the name of the coffee shop where the cast hangs out in 'Friends'?", ["Monk's Cafe", "Central Perk", "Luke's Diner", "Java Joe's"], "Central Perk", "The famous orange couch inside Central Perk was rescued from a studio prop basement."],
    ["Who composed the thrilling theme music for 'Star Wars', 'Jaws', and 'Jurassic Park'?", ["Hans Zimmer", "John Williams", "Danny Elfman", "Ennio Morricone"], "John Williams", "John Williams has earned over 50 Academy Award nominations across six decades."],
    ["Which 1993 film features a baseball team of neighborhood kids trying to retrieve a signed Babe Ruth ball?", ["Field of Dreams", "The Sandlot", "Rookie of the Year", "A League of Their Own"], "The Sandlot", "Benny, Smalls, and 'The Beast' turned 'You're killing me, Smalls!' into a forever quote."],
    ["Which artist released the bestselling album of all time, 'Thriller', in 1982?", ["Prince", "Michael Jackson", "Whitney Houston", "Stevie Wonder"], "Michael Jackson", "'Thriller' spawned seven top-10 singles and transformed music videos forever."],
    ["In 'The Sound of Music', which song teaches the children the musical scale?", ["Edelweiss", "My Favorite Things", "Do-Re-Mi", "Climb Ev'ry Mountain"], "Do-Re-Mi", "Maria compares each note to everyday ideas like 'doe, a deer, a female deer.'"],
    ["Which beloved TV host wore hand-knit cardigans made by his mother on 'Neighborhood'?", ["Bob Ross", "Mr. Rogers", "Johnny Carson", "Captain Kangaroo"], "Mr. Rogers", "Fred Rogers kept his signature sweaters hanging neatly in his studio closet."],
    ["What classic 1987 movie features the line 'Inconceivable!'?", ["The Goonies", "The Princess Bride", "Ferris Bueller", "Ghostbusters"], "The Princess Bride", "Inigo Montoya famously replied: 'I do not think it means what you think it means.'"],
    ["Which Motown vocal group sang 'My Girl' in 1964?", ["The Four Tops", "The Temptations", "The Supremes", "The Miracles"], "The Temptations", "Co-written by Smokey Robinson, 'My Girl' was the group's first #1 hit."],
    ["Which animated Disney classic features the song 'Hakuna Matata'?", ["Aladdin", "The Lion King", "Tarzan", "The Jungle Book"], "The Lion King", "Timon and Pumbaa's carefree Swahili phrase translates to 'no worries.'"],
    ["Which iconic TV game show has contestants phrase every answer in the form of a question?", ["Wheel of Fortune", "Jeopardy!", "Family Feud", "The Price Is Right"], "Jeopardy!", "Merv Griffin created Jeopardy! in 1964 with the twist of giving clues first."],
  ]),

  // ---- Food & Kitchen Classics (16) ----
  ...makeCategory("food_kitchen", [
    ["Which spice gives traditional yellow mustard and many curries their bright golden color?", ["Cumin", "Turmeric", "Paprika", "Saffron"], "Turmeric", "Turmeric is a vibrant root related to ginger that has been used in kitchens for thousands of years."],
    ["Which nuts are traditionally blended with basil, garlic, and olive oil to make Genovese pesto?", ["Walnuts", "Pine nuts", "Almonds", "Cashews"], "Pine nuts", "Pine nuts give classic pesto its buttery richness and smooth texture."],
    ["What common leavening agent makes pancake batter puff up quickly without yeast?", ["Cornstarch", "Baking powder", "Gelatin", "Cream of tartar"], "Baking powder", "Double-acting baking powder releases bubbles both when mixed and when heated."],
    ["Which Italian dish translates roughly to 'little worms' because of its short, thin shape?", ["Lasagna", "Vermicelli", "Ravioli", "Gnocchi"], "Vermicelli", "Traditional pasta names often playfully describe shapes, ribbons, or shells."],
    ["Which fruit is the main ingredient in classic guacamole?", ["Tomatillo", "Avocado", "Kiwi", "Lime"], "Avocado", "Avocados are botanically a large berry containing a single big seed."],
    ["What temperature in Fahrenheit does pure water boil at sea level?", ["180°F", "200°F", "212°F", "225°F"], "212°F", "At higher elevations like Denver, water actually boils closer to 202°F."],
    ["Which breakfast cereal mascot famously followed his nose because 'it always knows'?", ["Tony the Tiger", "Toucan Sam", "Lucky", "Snap, Crackle & Pop"], "Toucan Sam", "Toucan Sam first debuted on Froot Loops boxes in 1963."],
    ["What is the primary grain used to make traditional risotto?", ["Basmati rice", "Arborio rice", "Wild rice", "Quinoa"], "Arborio rice", "Short-grain Arborio releases creamy starch as you stir warm broth in slowly."],
    ["Which chocolate-and-peanut-butter treat was invented in Hershey, Pennsylvania in 1928?", ["Snickers", "Reese's Peanut Butter Cup", "Butterfinger", "Baby Ruth"], "Reese's Peanut Butter Cup", "H.B. Reese created the cups in his basement while working as a shipping foreman."],
    ["What makes sourdough bread taste pleasantly tangy compared to regular sandwich bread?", ["Lemon juice", "Natural fermentation", "Vinegar wash", "Added buttermilk"], "Natural fermentation", "Wild yeast and lactic-acid bacteria work together slowly to build flavor and texture."],
    ["Which herb is paired with mozzarella and fresh tomatoes in a classic Caprese salad?", ["Rosemary", "Sweet basil", "Thyme", "Dill"], "Sweet basil", "The red, white, and green colors mirror the Italian flag."],
    ["What was the original use of chocolate chip cookies' creator Ruth Wakefield's Toll House Inn?", ["Roadside diner", "Historic inn & restaurant", "General store", "Train depot"], "Historic inn & restaurant", "Ruth baked the first Toll House Crunch Cookies in Massachusetts around 1938."],
    ["Which vegetable is the classic base of a smooth, creamy French vichyssoise soup?", ["Carrot", "Leek & potato", "Broccoli", "Sweet pea"], "Leek & potato", "Vichyssoise is traditionally served chilled with a sprinkle of fresh chives."],
    ["What is the only type of food commonly cited that practically never spoils if stored sealed?", ["Dry oats", "Pure honey", "Maple syrup", "Olive oil"], "Pure honey", "Its low moisture and natural acidity keep archaeologists finding edible honey thousands of years old."],
    ["Which US state grows the vast majority of commercially sold sweet Vidalia onions?", ["Texas", "Georgia", "Washington", "Idaho"], "Georgia", "Georgia's low-sulfur soil makes Vidalias remarkably mild and sweet."],
    ["In baking, what does the French phrase 'mise en place' mean?", ["Bake until golden", "Everything in its place", "Whip to stiff peaks", "Serve warm"], "Everything in its place", "Measuring and prepping ingredients before cooking keeps the kitchen calm and fun."],
  ]),

  // ---- History & Inventions (16) ----
  ...makeCategory("history_inventions", [
    ["In what year did Apollo 11 land the first humans on the Moon?", ["1965", "1969", "1972", "1975"], "1969", "Neil Armstrong and Buzz Aldrin stepped onto the Moon on July 20, 1969."],
    ["Who patented the first practical incandescent light bulb system in the US in 1879?", ["Nikola Tesla", "Thomas Edison", "Benjamin Franklin", "Alexander Graham Bell"], "Thomas Edison", "Edison's team at Menlo Park tested thousands of filament materials before settling on carbonized bamboo."],
    ["Which brothers achieved the first powered, controlled airplane flight at Kitty Hawk in 1903?", ["Warner Brothers", "Wright Brothers", "Dodge Brothers", "Lumière Brothers"], "Wright Brothers", "Orville and Wilbur Wright flew 120 feet for 12 seconds on December 17, 1903."],
    ["Which everyday sticky note invention started as a failed 'super-strong' glue experiment in 1968?", ["Duct tape", "Post-it Note", "Velcro", "Super Glue"], "Post-it Note", "Spencer Silver's gentle adhesive found its genius use when Art Fry needed bookmarks for choir hymns."],
    ["What gift from France was dedicated in New York Harbor in 1886?", ["Brooklyn Bridge", "Statue of Liberty", "Ellis Island Hall", "Liberty Bell"], "Statue of Liberty", "Sculptor Frédéric Auguste Bartholdi designed Lady Liberty as a symbol of friendship and freedom."],
    ["Which ancient wonder is the only one still standing mostly intact today?", ["Hanging Gardens", "Great Pyramid of Giza", "Colossus of Rhodes", "Lighthouse of Alexandria"], "Great Pyramid of Giza", "Completed around 2560 BC, it stood as Earth's tallest man-made structure for 3,800 years."],
    ["Who invented the movable-type printing press in Europe around 1440?", ["Leonardo da Vinci", "Johannes Gutenberg", "Galileo Galilei", "Isaac Newton"], "Johannes Gutenberg", "Gutenberg's press made books affordable and sparked a massive wave of literacy."],
    ["Which fast-fastening fabric was inspired by burrs stuck to a Swiss engineer's dog after a hike?", ["Zipper", "Velcro", "Snap button", "Neoprene"], "Velcro", "George de Mestral studied the tiny hooks on burdock burrs under a microscope in 1941."],
    ["Which appliance was invented by accident when an engineer noticed a chocolate bar melted in his pocket?", ["Toaster", "Microwave oven", "Air fryer", "Espresso machine"], "Microwave oven", "Percy Spencer spotted the melted bar while working near radar equipment in 1945."],
    ["In what year was the very first iPhone unveiled to the public?", ["2004", "2007", "2009", "2011"], "2007", "Steve Jobs revealed the original iPhone in January 2007, combining phone, iPod, and browser."],
    ["What famous canal opened in 1914 to connect the Atlantic and Pacific Oceans?", ["Suez Canal", "Panama Canal", "Erie Canal", "Grand Canal"], "Panama Canal", "The Panama Canal cut thousands of miles off sea voyages around South America."],
    ["Who was the first woman to fly solo nonstop across the Atlantic Ocean?", ["Bessie Coleman", "Amelia Earhart", "Sally Ride", "Valentina Tereshkova"], "Amelia Earhart", "Earhart completed the historic solo crossing in 1932, landing in Northern Ireland."],
    ["Which landmark US law established the Interstate Highway System in 1956?", ["Clean Air Act", "Federal-Aid Highway Act", "Homestead Act", "Railroad Act"], "Federal-Aid Highway Act", "President Eisenhower championed the system after witnessing the speed of cross-country highways."],
    ["What writing tool was patented in 1938 by Hungarian journalist László Bíró?", ["Fountain pen", "Ballpoint pen", "Highlighter", "Mechanical pencil"], "Ballpoint pen", "Quick-drying newspaper ink inside the tiny rolling ball stopped smudges."],
    ["Which monumental wall in Germany was torn down in November 1989?", ["Hadrian's Wall", "Berlin Wall", "Western Wall", "Great Wall"], "Berlin Wall", "Families celebrated reuniting after 28 years of division."],
    ["What classic kitchen tool did Nancy Johnson patent in 1843 to make summer desserts easier?", ["Electric mixer", "Hand-cranked ice cream maker", "Pressure cooker", "Blender"], "Hand-cranked ice cream maker", "Her basic wooden-tub-and-salt design is still used at family picnics today!"],
  ]),

  // ---- Nature & Animals (16) ----
  ...makeCategory("nature_science", [
    ["How many hearts does an octopus have?", ["One", "Two", "Three", "Four"], "Three", "Two hearts pump blood through the gills while a third circulates it to the rest of the body."],
    ["Which bird is famous for being the only one that can comfortably fly backward?", ["Kingfisher", "Hummingbird", "Swallow", "Owl"], "Hummingbird", "Hummingbirds beat their wings in a figure-eight pattern up to 50+ times per second."],
    ["What is a group of flamingos wonderfully called?", ["A flock", "A flamboyance", "A kaleidoscope", "A parade"], "A flamboyance", "Yes, a vibrant pink gathering of flamingos really is called a flamboyance!"],
    ["Which planet in our solar system is known for its bright, sweeping icy ring system?", ["Jupiter", "Mars", "Saturn", "Venus"], "Saturn", "Saturn's rings are mostly water-ice chunks ranging from dust specks to house-sized boulders."],
    ["What is the fastest land animal on Earth?", ["Lion", "Pronghorn", "Cheetah", "Greyhound"], "Cheetah", "A cheetah can accelerate from 0 to 60 mph in around three seconds in short bursts."],
    ["Which giant sea mammal is the largest animal known to have ever lived on Earth?", ["Whale shark", "Blue whale", "Sperm whale", "Orca"], "Blue whale", "Blue whales can grow close to 100 feet long and weigh as much as 30 elephants."],
    ["Roughly how long does it take sunlight to travel from the Sun to Earth?", ["8 seconds", "8 minutes", "80 minutes", "8 hours"], "8 minutes", "Traveling at 186,000 miles per second, sunlight takes about 8 minutes and 20 seconds."],
    ["Which tree produces acorns?", ["Maple", "Birch", "Oak", "Pine"], "Oak", "A single mature oak tree can drop thousands of acorns each autumn."],
    ["What gives a flamingo its signature pink feathers?", ["Sunlight", "Its diet", "Cold water", "Genetics alone"], "Its diet", "Pigments called carotenoids in algae and brine shrimp tint their feathers pink."],
    ["Which gas makes up roughly 78% of the air we breathe on Earth?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Argon"], "Nitrogen", "Oxygen makes up about 21%, while nitrogen makes up the lion's share at 78%."],
    ["Which continent is home to wild penguins, like the Emperor penguin?", ["Arctic North", "Antarctica", "Europe", "Asia"], "Antarctica", "Almost all wild penguins live in the Southern Hemisphere, never near polar bears."],
    ["What do you call an animal that sleeps through the winter in a deep, energy-saving state?", ["Migrator", "Hibernator", "Nocturnal", "Omnivore"], "Hibernator", "Chipmunks, woodchucks, and bats all slow their heart rates way down to survive winter."],
    ["Which organ in the human body uses about 20% of all our resting energy?", ["Heart", "Brain", "Lungs", "Stomach"], "Brain", "Even while you relax, your brain is busy powering memories, thoughts, and movement."],
    ["What weather instrument measures atmospheric air pressure?", ["Thermometer", "Anemometer", "Barometer", "Hygrometer"], "Barometer", "A falling barometer often signals a storm or rainy front moving in."],
    ["Which tiny insect is known for carrying objects up to 50 times its own body weight?", ["Ladybug", "Ant", "Dragonfly", "Cricket"], "Ant", "Their small size gives ants extraordinary relative muscle strength for teamwork."],
    ["What type of cloud is puffy, flat-bottomed, and looks like floating cotton balls?", ["Stratus", "Cirrus", "Cumulus", "Nimbo"], "Cumulus", "Cumulus clouds usually mean pleasant fair-weather skies—great for cloud-spotting."],
    ["Which mammal is capable of true sustained flight?", ["Flying squirrel", "Bat", "Sugar glider", "Colugo"], "Bat", "Bats are the only mammals whose wings let them fly continuously instead of just glide."],
    ["How many legs does a butterfly have as an adult insect?", ["Four", "Six", "Eight", "Ten"], "Six", "Like all insects, butterflies have six legs — even though some tuck their front pair in."],
    ["What is the hardest naturally occurring mineral found on Earth?", ["Quartz", "Topaz", "Diamond", "Granite"], "Diamond", "Diamonds score a 10 on the Mohs hardness scale."],
  ]),

  // ---- Kids & Animated Classics (20) ----
  ...makeCategory("kids_animation", [
    ["In Toy Story, what is the name of the cowboy doll?", ["Buzz", "Woody", "Jessie", "Rex"], "Woody", "Woody has been Andy's loyal pull-string cowboy since the very first film in 1995."],
    ["Which Disney princess loses a glass slipper at midnight?", ["Belle", "Cinderella", "Aurora", "Ariel"], "Cinderella", "Her Fairy Godmother's magic ends on the twelfth chime of midnight."],
    ["What kind of fish is Nemo in Finding Nemo?", ["Goldfish", "Clownfish", "Angelfish", "Betta"], "Clownfish", "Nemo and his dad Marlin live in a sea anemone on the Great Barrier Reef."],
    ["In Winnie the Pooh, what is Pooh's absolute favorite food?", ["Jam", "Honey", "Cookies", "Apples"], "Honey", "Winnie the Pooh is always searching for a 'little smackerel' of honey!"],
    ["What is the name of the snowman who loves warm hugs in Frozen?", ["Sven", "Olaf", "Kristoff", "Hans"], "Olaf", "Elsa magically created Olaf, who dreams of experiencing summer."],
    ["Who wrote the beloved children's book Green Eggs and Ham?", ["Roald Dahl", "Dr. Seuss", "Eric Carle", "Shel Silverstein"], "Dr. Seuss", "Dr. Seuss famously wrote it using only 50 unique words!"],
    ["Which cartoon dog solves mysteries with Shaggy and the Mystery Inc. gang?", ["Snoopy", "Scooby-Doo", "Clifford", "Pluto"], "Scooby-Doo", "Scooby-Doo's favorite reward is always a box of Scooby Snacks."],
    ["In The Lion King, what phrase does 'Hakuna Matata' mean?", ["Good morning", "No worries", "Be brave", "Best friends"], "No worries", "Timon and Pumbaa teach Simba their carefree motto in the jungle."],
    ["What color is Clifford the Big Red Dog's collar usually?", ["Blue", "Black", "Green", "Yellow"], "Black", "Clifford's bright red fur stands out right against his simple black collar."],
    ["Which Pixar movie takes place inside a young girl's mind with Joy and Sadness?", ["Up", "Inside Out", "Soul", "Brave"], "Inside Out", "Inside Out celebrates how every feeling plays an important role in growing up."],
    ["In Up, what carries Carl Fredricksen's house into the sky?", ["Giant kites", "Thousands of balloons", "Jet engines", "A cloud"], "Thousands of balloons", "Carl ties colorful helium balloons to his house to fulfill a lifelong promise."],
    ["Which classic Peanuts character carries a blue security blanket everywhere?", ["Charlie Brown", "Linus", "Schroeder", "Pig-Pen"], "Linus", "Linus Van Pelt is the gentle philosopher of the Peanuts gang."],
    ["What is the name of the friendly spider in Charlotte's Web?", ["Rosie", "Charlotte", "Wilbur", "Fern"], "Charlotte", "Charlotte weaves encouraging messages like 'SOME PIG' to save Wilbur."],
    ["In Shrek, what vegetable does Shrek compare ogres to?", ["Potatoes", "Onions", "Carrots", "Turnips"], "Onions", "Ogres have layers — just like onions!"],
    ["Which bear from Peru loves marmalade sandwiches?", ["Paddington", "Baloo", "Yogi", "Corduroy"], "Paddington", "Paddington always keeps a spare marmalade sandwich tucked under his red hat."],
    ["In Monsters, Inc., what is the name of the tall blue furry scarer?", ["Mike", "Sulley", "Randall", "Boo"], "Sulley", "James P. Sullivan ('Sulley') learns that laughter is far stronger than scares."],
    ["Which storybook caterpillar eats through fruit every day before becoming a butterfly?", ["Busy Bee", "Very Hungry Caterpillar", "Inchworm", "Cricket"], "Very Hungry Caterpillar", "Eric Carle's colorful classic teaches counting, days of the week, and growth."],
    ["In Ratatouille, what animal dreams of becoming a famous chef in Paris?", ["Frog", "Rat", "Cat", "Pigeon"], "Rat", "Remy proves that 'anyone can cook' with curiosity and heart."],
    ["Who is Mickey Mouse's cheerful dog companion?", ["Goofy", "Pluto", "Donald", "Chip"], "Pluto", "Unlike Goofy, Pluto acts like a classic playful pet pup."],
    ["In Paddington and Pooh, which book series features a boy wizard named Harry?", ["Narnia", "Harry Potter", "Percy Jackson", "Matilda"], "Harry Potter", "Harry receives his Hogwarts letter on his eleventh birthday!"],
  ]),

  // ---- Sports & Backyard Games (20) ----
  ...makeCategory("sports_classics", [
    ["How many players from one team are on a baseball diamond on defense at once?", ["7", "8", "9", "10"], "9", "Pitcher, catcher, four infielders, and three outfielders make nine."],
    ["In bowling, what is it called when you knock down all 10 pins on your very first roll?", ["Spare", "Strike", "Split", "Turkey"], "Strike", "Three strikes in a row is delightfully known as a 'turkey'!"],
    ["How many points is a regular touchdown worth in American football before the extra kick?", ["3", "6", "7", "8"], "6", "A touchdown gives 6 points, followed by a chance for a 1-point kick or 2-point play."],
    ["Which sport uses a shuttlecock hit over a high net?", ["Squash", "Badminton", "Pickleball", "Tennis"], "Badminton", "A feathered shuttlecock can fly fast at first, then gently slow down in mid-air."],
    ["How often are the Summer Olympic Games traditionally held?", ["Every 2 years", "Every 4 years", "Every 5 years", "Every 6 years"], "Every 4 years", "The Olympics alternate every two years between Summer and Winter editions."],
    ["In basketball, how high is a standard regulation hoop from the floor?", ["8 feet", "9 feet", "10 feet", "12 feet"], "10 feet", "Dr. James Naismith originally nailed peach baskets 10 feet high on a gym balcony."],
    ["What color are the five interlocking Olympic rings?", ["Red, Blue, Yellow, Green, Black", "Purple, Red, Blue, Green, Orange", "Gold, Silver, Bronze, Red, Blue", "Only Blue and Gold"], "Red, Blue, Yellow, Green, Black", "At least one of those five colors appears on every nation's flag."],
    ["In golf, what is a score of one stroke under par on a hole called?", ["Eagle", "Birdie", "Bogey", "Albatross"], "Birdie", "One under is a birdie, two under is an eagle, and one over is a bogey."],
    ["Which US city is home to the famous baseball park Wrigley Field?", ["Boston", "Chicago", "New York", "St. Louis"], "Chicago", "Wrigley Field's ivy-covered brick outfield wall has welcomed fans since 1914."],
    ["In soccer, which player is allowed to touch the ball with their hands inside the penalty box?", ["Striker", "Captain", "Goalkeeper", "Sweeper"], "Goalkeeper", "Goalkeepers wear brightly colored jerseys and gloves to stand out."],
    ["What popular backyard paddle game combines elements of tennis, badminton, and ping-pong?", ["Croquet", "Pickleball", "Bocce", "Horseshoes"], "Pickleball", "Invented on Bainbridge Island in 1965, pickleball is huge across all ages!"],
    ["How many innings are in a standard Major League Baseball game?", ["7", "8", "9", "10"], "9", "Unless the game is tied after nine, in which case extra innings decide the winner."],
    ["In tennis, what quirky word represents a score of zero?", ["Nil", "Zero", "Love", "Ace"], "Love", "The term is widely believed to come from the French 'l'oeuf' (egg) for a zero shape."],
    ["Which famous annual horse race is run at Churchill Downs in Louisville, Kentucky?", ["Preakness Stakes", "Kentucky Derby", "Belmont Stakes", "Grand National"], "Kentucky Derby", "Known as 'the most exciting two minutes in sports,' every first Saturday in May."],
    ["In volleyball, how many times may a team hit the ball before sending it over the net?", ["Two", "Three", "Four", "Five"], "Three", "Teams usually aim for bump, set, spike!"],
    ["What is the circular scoring zone worth 20 points at the top of a dartboard called?", ["Bullseye", "Double 20", "Twenty", "Apex"], "Twenty", "Aiming for the tiny triple-20 ring gives a whopping 60 points in a single dart."],
    ["In hockey, what frozen rubber disc do players slide across the ice?", ["Ball", "Puck", "Quoit", "Ring"], "Puck", "Freezing pucks before games keeps them from bouncing wildly on the ice."],
    ["Which swimming stroke is traditionally known as the fastest?", ["Breaststroke", "Backstroke", "Freestyle (Front Crawl)", "Butterfly"], "Freestyle (Front Crawl)", "That's why nearly every Olympic freestyle swimmer picks the front crawl."],
    ["How many holes are on a standard full golf course?", ["9", "12", "18", "21"], "18", "Casual outings often play a quick 'front nine' while full rounds cover 18."],
    ["In cornhole, how many points is tossing a bag cleanly straight through the hole?", ["1", "2", "3", "5"], "3", "Landing on the board counts for 1 point; sinking it in the hole scores 3!"],
  ]),

  // ---- Riddles & Wordplay (18) ----
  ...makeCategory("riddles_wordplay", [
    ["What has hands, a face, and numbers, yet can never clap?", ["A statue", "A clock", "A glove", "A compass"], "A clock", "A classic riddle—its hour and minute hands move around its face all day."],
    ["What gets wetter and wetter the more it dries?", ["A puddle", "A towel", "A cloud", "A sponge"], "A towel", "The harder a towel works to dry you off, the damper it gets!"],
    ["I have keys that open no locks and space without room. What am I?", ["A piano", "A keyboard", "A treasure chest", "A map"], "A keyboard", "You can press Enter and Escape on a computer keyboard too!"],
    ["What has many teeth, yet can never bite anything?", ["A comb", "A puppy", "A whale", "A cloud"], "A comb", "A comb only untangles hair—never takes a nibble."],
    ["What belongs to you, yet everyone else uses it far more than you do?", ["Your coat", "Your name", "Your car", "Your shoes"], "Your name", "Friends and family call your name all day long!"],
    ["What can travel all the way around the world while staying in one corner?", ["A globe", "A postage stamp", "A compass", "A postcard"], "A postage stamp", "Tucked snugly in the top-right corner of an envelope!"],
    ["What has one eye but cannot see a single thing?", ["A storm", "A needle", "A mirror", "A camera"], "A needle", "You thread yarn or cotton right through the eye of a sewing needle."],
    ["What goes up every single year and never ever comes back down?", ["A balloon", "Your age", "A bird", "A kite"], "Your age", "A happy reminder to celebrate every birthday!"],
    ["The more of this there is, the less you are able to see. What is it?", ["Fog", "Darkness", "Snow", "Sunlight"], "Darkness", "Even a tiny nightlight chases darkness away."],
    ["What has a neck, no head, and wears a cap on top?", ["A shirt", "A bottle", "A guitar", "A turtle"], "A bottle", "A bottle of soda, juice, or ketchup!"],
    ["What word becomes shorter when you add two letters to it?", ["Little", "Short", "Tiny", "Small"], "Short", "Add '-er' to 'short' and it literally becomes 'shorter'!"],
    ["Which month of the year has 28 days?", ["Only February", "All twelve months", "November", "April"], "All twelve months", "Trick riddle—every single month has at least 28 days!"],
    ["What has lots of rings on the inside, yet no fingers?", ["A phone", "A tree trunk", "A crown", "A necklace"], "A tree trunk", "Counting a tree's growth rings tells you how old it is."],
    ["What breaks the moment you say its name?", ["Glass", "Silence", "A promise", "Ice"], "Silence", "Shhh—even whispering breaks silence!"],
    ["What kind of coat is always best put on wet?", ["A raincoat", "A coat of paint", "A winter coat", "A lab coat"], "A coat of paint", "You definitely wouldn't want to put on a dry coat of paint!"],
    ["What has legs and a back, yet never walks around?", ["A horse", "A chair", "A frog", "A backpack"], "A chair", "Right there waiting patiently around the family dinner table."],
    ["What building in town has the most stories?", ["City Hall", "The Library", "A skyscraper", "A school"], "The Library", "Thousands of adventures packed onto every shelf!"],
    ["I am full of holes, yet I can still hold plenty of water. What am I?", ["A bucket", "A sponge", "A net", "A cup"], "A sponge", "Kitchen sponges soak up spills right inside their tiny pockets."],
  ]),

  // ---- Holidays & Traditions (18) ----
  ...makeCategory("holidays_traditions", [
    ["Which vegetable were Jack-o'-lanterns originally carved from in Ireland before pumpkins?", ["Beets", "Turnips", "Potatoes", "Cabbage"], "Turnips", "When Irish immigrants reached North America, big orange pumpkins were way easier to carve!"],
    ["On what holiday do people sing 'Auld Lang Syne' right after midnight?", ["Thanksgiving", "New Year's Eve", "St. Patrick's Day", "Easter"], "New Year's Eve", "The Scottish poem means 'times long past'—a toast to old friends and new beginnings."],
    ["Which US city is famous for dropping a giant sparkling crystal ball on New Year's Eve?", ["Chicago", "Boston", "New York City", "Miami"], "New York City", "The very first Times Square ball drop lit up the sky back in 1907."],
    ["In what month is Thanksgiving celebrated in Canada?", ["September", "October", "November", "December"], "October", "Canadian Thanksgiving falls on the second Monday of October, right with the harvest."],
    ["Which flower is traditionally gifted most on Mother's Day?", ["Tulips", "Carnations", "Daisies", "Sunflowers"], "Carnations", "Anna Jarvis chose white carnations as the original symbol for the holiday in 1908."],
    ["What sweet, sticky treat did candy canes start out as in Europe?", ["Soft pretzels", "Plain white sugar sticks", "Licorice twists", "Honey drops"], "Plain white sugar sticks", "Choir directors bent them like shepherd's crooks to keep kids quietly entertained!"],
    ["How many days does Hanukkah, the Festival of Lights, last?", ["Five", "Seven", "Eight", "Twelve"], "Eight", "Each evening, one more candle on the hanukkiah menorah is joyfully lit."],
    ["What groundhog in Pennsylvania predicts whether winter lasts six more weeks?", ["Barnaby Bill", "Punxsutawney Phil", "Chester Pete", "Sunny Sam"], "Punxsutawney Phil", "Legend says if Phil sees his shadow on February 2, winter sticks around."],
    ["Which holiday celebrates friendship, love, and paper cards on February 14?", ["Sweetest Day", "Valentine's Day", "May Day", "Mardi Gras"], "Valentine's Day", "Over a billion Valentine's cards are exchanged around the world each year."],
    ["What traditional song wishes 'we won't go until we get some' figgy pudding?", ["Jingle Bells", "We Wish You a Merry Christmas", "Deck the Halls", "Silent Night"], "We Wish You a Merry Christmas", "Figgy pudding was a warm, spiced English holiday dessert."],
    ["Which holiday in India and worldwide is known as the Festival of Lights with clay lamps?", ["Holi", "Diwali", "Eid", "Tet"], "Diwali", "Families decorate doorways with glowing diyas and colorful rangoli patterns."],
    ["On July 4th, what historic document from 1776 do Americans celebrate signing?", ["The Constitution", "Declaration of Independence", "Bill of Rights", "Articles of Union"], "Declaration of Independence", "John Hancock famously wrote his signature large enough to spot without glasses!"],
    ["Which traditional Irish color is worn on March 17 to avoid getting playfully pinched?", ["Blue", "Green", "Gold", "Purple"], "Green", "St. Patrick's Day parades light up cities from Dublin to Chicago (which dyes its river green!)."],
    ["What festive hollow figure filled with candy is broken open at birthday parties?", ["Top hat", "Piñata", "Lantern", "Drum"], "Piñata", "A joyful tradition with roots spanning Europe, Asia, and Mexico."],
    ["What do many families hang above the fireplace mantle on Christmas Eve?", ["Wreaths", "Stockings", "Mittens", "Ribbons"], "Stockings", "Hung with care in hopes that little treats and oranges tuck inside by morning."],
    ["In Japan, what springtime blossom brings families together for outdoor picnics?", ["Lotus", "Cherry blossoms (Sakura)", "Peony", "Orchid"], "Cherry blossoms (Sakura)", "This beloved tradition is called 'hanami'—literally 'flower viewing.'"],
    ["Which animal pulls Santa's sleigh with a bright red glowing nose?", ["Dasher", "Rudolph", "Comet", "Blitzen"], "Rudolph", "Rudolph began as a storybook written in 1939 for Montgomery Ward department store kids."],
    ["What sweet pastry with a hidden tiny baby trinket is shared during Mardi Gras?", ["Cannoli", "King Cake", "Strudel", "Churro"], "King Cake", "Whoever gets the slice with the trinket gets to bring next year's cake!"],
  ]),
];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickTriviaQuestions(
  category: string,
  count: number,
  excludeIds: Set<string> = new Set()
): TriviaQuestionItem[] {
  const pool =
    category === "mixed" || category === "family_vault"
      ? TRIVIA_BANK.filter((q) => !excludeIds.has(q.id))
      : TRIVIA_BANK.filter((q) => q.category === category && !excludeIds.has(q.id));

  const chosen = shuffleArray(pool).slice(0, count);
  return chosen.map((q) => ({
    ...q,
    options: shuffleArray(q.options),
  }));
}

export function getTriviaQuestionsByIds(ids: string[]): TriviaQuestionItem[] {
  const byId = new Map(TRIVIA_BANK.map((q) => [q.id, q]));
  return ids.map((id) => byId.get(id)).filter((x): x is TriviaQuestionItem => Boolean(x));
}
