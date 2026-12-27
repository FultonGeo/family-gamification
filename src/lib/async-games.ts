import { pickTriviaQuestions, TRIVIA_CATEGORIES } from "./trivia-bank";

export type AsyncGameType =
  | "connect4"
  | "tictactoe"
  | "hangman"
  | "trivia_duel"
  | "checkers"
  | "emoji_charades";

export const GAME_LABELS: Record<AsyncGameType, string> = {
  connect4: "Connect Four",
  tictactoe: "Tic-Tac-Toe",
  hangman: "Word Guess",
  trivia_duel: "Trivia Showdown",
  checkers: "Async Checkers",
  emoji_charades: "Emoji Charades",
};

export interface CheckersState {
  board: number[]; // length 64 (8x8): 0 empty, 1 p1, 2 p2, 3 p1 king, 4 p2 king
  lastFrom: number | null;
  lastTo: number | null;
  moveCount: number;
}

export interface EmojiCharadesState {
  emojis: string;
  answer: string;
  category: string;
  guesses: string[];
  maxGuesses: number;
}

export interface Connect4State {
  board: number[][]; // 6 rows x 7 cols; 0 empty, 1 creator, 2 opponent/bot
  lastMove: { row: number; col: number } | null;
  moveCount: number;
}

export interface TicTacToeState {
  board: number[]; // length 9; 0 empty, 1 creator, 2 opponent/bot
  lastMove: number | null;
  moveCount: number;
}

export interface HangmanState {
  secretWord: string;
  clue: string;
  guessedLetters: string[];
  maxWrong: number;
  wrongCount: number;
}

export interface TriviaDuelQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  categoryLabel: string;
}

export interface TriviaDuelState {
  category: string;
  categoryLabel: string;
  questions: TriviaDuelQuestion[];
  challengerAnswers: Record<string, string> | null;
  opponentAnswers: Record<string, string> | null;
  challengerScore: number | null;
  opponentScore: number | null;
}

const HANGMAN_WORDS: Array<{ word: string; clue: string }> = [
  { word: "PANCAKE", clue: "Classic Sunday morning breakfast stack" },
  { word: "ROADTRIP", clue: "Long family drive with snacks and music" },
  { word: "FIREFLY", clue: "Glowing summer backyard bug" },
  { word: "POPCORN", clue: "Movie night crunchy favorite" },
  { word: "CAMPFIRE", clue: "Where s'mores and tall tales happen" },
  { word: "SUNFLOWER", clue: "Tall yellow garden giant" },
  { word: "BICYCLE", clue: "Two-wheeled childhood freedom" },
  { word: "PICNIC", clue: "Lunch on a blanket at the park" },
  { word: "SNOWMAN", clue: "Winter friend with a carrot nose" },
  { word: "GUITAR", clue: "Six-string porch sing-along instrument" },
  { word: "SANDWICH", clue: "Between two slices of bread" },
  { word: "BLUEBERRY", clue: "Sweet little pie and muffin fruit" },
  { word: "COMPASS", clue: "Always points north on a hike" },
  { word: "VACATION", clue: "Time away from the daily routine" },
  { word: "BALLOON", clue: "Floats at every birthday party" },
  { word: "LIBRARY", clue: "Quiet building filled with adventures" },
  { word: "CHOCOLATE", clue: "Rich cocoa dessert favorite" },
  { word: "THUNDER", clue: "Boom that follows a lightning flash" },
  { word: "HAMMOCK", clue: "Lazy afternoon swing between two trees" },
  { word: "COOKBOOK", clue: "Kitchen treasure full of family recipes" },
  { word: "LIGHTHOUSE", clue: "Coastal tower guiding ships home" },
  { word: "FIREWORKS", clue: "Colorful Fourth of July night sky" },
  { word: "CINNAMON", clue: "Warm spice in apple pie and rolls" },
  { word: "BACKYARD", clue: "Home base for games and grilling" },
  { word: "BASEBALL", clue: "America's classic summer pastime" },
  { word: "NOTEBOOK", clue: "Lined pages for doodles and stories" },
  { word: "SEASHELL", clue: "Beach souvenir washed up by waves" },
  { word: "UMBRELLA", clue: "Handy friend on a rainy afternoon" },
  { word: "TREASURE", clue: "Hidden gold at the X on the map" },
  { word: "STARLIGHT", clue: "Gentle sparkle on a clear night" },
  { word: "PANTRY", clue: "Cupboard stocked with family snacks" },
  { word: "LAUGHTER", clue: "Best sound around the dinner table" },
  { word: "TREEHOUSE", clue: "Secret wooden fort up high" },
  { word: "CAROUSEL", clue: "Spinning fairground ride with music" },
  { word: "PUMPKIN", clue: "Autumn porch carving staple" },
  { word: "SAILBOAT", clue: "Moves smoothly on the breeze" },
  { word: "SCRABBLE", clue: "Classic wooden-tile word board game" },
  { word: "LEMONADE", clue: "Tart yellow summer porch drink" },
  { word: "POSTCARD", clue: "Quick hello mailed from vacation" },
  { word: "BUTTERFLY", clue: "Colorful winged garden visitor" },
];

export function pickRandomHangmanWord(): { word: string; clue: string } {
  return HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
}

export const EMOJI_CHARADES_BANK: Array<{ emojis: string; answer: string; category: string }> = [
  { emojis: "🦁👑🌅", answer: "THE LION KING", category: "Movie" },
  { emojis: "🍕🎉🏠", answer: "PIZZA PARTY", category: "Event" },
  { emojis: "🍦🏖️☀️", answer: "SUMMER VACATION", category: "Season" },
  { emojis: "🥞🍁☕", answer: "SUNDAY BREAKFAST", category: "Food" },
  { emojis: "🚢🧊❤️", answer: "TITANIC", category: "Movie" },
  { emojis: "🕷️🧑🏙️", answer: "SPIDER MAN", category: "Movie" },
  { emojis: "❄️👸⛄", answer: "FROZEN", category: "Movie" },
  { emojis: "🎈🏠👴", answer: "UP", category: "Movie" },
  { emojis: "🐠🔍🌊", answer: "FINDING NEMO", category: "Movie" },
  { emojis: "🚗🛣️🎵", answer: "ROAD TRIP", category: "Activity" },
  { emojis: "⛺🔥🍫", answer: "CAMPING TRIP", category: "Activity" },
  { emojis: "🎂🕯️🎁", answer: "BIRTHDAY PARTY", category: "Event" },
  { emojis: "🎃👻🍬", answer: "HALLOWEEN", category: "Holiday" },
  { emojis: "🦃🥧🏈", answer: "THANKSGIVING", category: "Holiday" },
  { emojis: "🎬🍿🥤", answer: "MOVIE NIGHT", category: "Activity" },
  { emojis: "🍪🥛🎄", answer: "SANTA CLAUS", category: "Holiday" },
  { emojis: "⚾🌭🏟️", answer: "BASEBALL GAME", category: "Sports" },
  { emojis: "🌧️🌈☀️", answer: "RAINBOW", category: "Nature" },
  { emojis: "🐶🦴🌳", answer: "WALK THE DOG", category: "Activity" },
  { emojis: "🎸🎶🔥", answer: "CAMPFIRE SONG", category: "Music" },
  { emojis: "🧑‍🍳🍝🍷", answer: "SPAGHETTI DINNER", category: "Food" },
  { emojis: "👶🍼🌙", answer: "BEDTIME STORY", category: "Family" },
  { emojis: "📸🖼️❤️", answer: "FAMILY PHOTO", category: "Family" },
  { emojis: "☕📚🛋️", answer: "COZY AFTERNOON", category: "Vibe" },
];

export function createInitialCheckersBoard(): number[] {
  const board = Array(64).fill(0);
  // Player 2 (top, rows 0-2) moves downward (+row)
  // Player 1 (bottom, rows 5-7) moves upward (-row)
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) board[r * 8 + c] = 2;
        else if (r > 4) board[r * 8 + c] = 1;
      }
    }
  }
  return board;
}

export interface CheckersMove {
  from: number;
  to: number;
  captured?: number;
}

export function getValidCheckersMoves(board: number[], playerNum: 1 | 2): CheckersMove[] {
  const captures: CheckersMove[] = [];
  const simples: CheckersMove[] = [];
  const myMan = playerNum;
  const myKing = playerNum === 1 ? 3 : 4;
  const enemySet = playerNum === 1 ? new Set([2, 4]) : new Set([1, 3]);

  for (let idx = 0; idx < 64; idx++) {
    const piece = board[idx];
    if (piece !== myMan && piece !== myKing) continue;
    const isKing = piece === myKing;
    const r = Math.floor(idx / 8);
    const c = idx % 8;

    const rowDirs = isKing ? [-1, 1] : playerNum === 1 ? [-1] : [1];
    for (const dr of rowDirs) {
      for (const dc of [-1, 1]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
        const nIdx = nr * 8 + nc;
        if (board[nIdx] === 0) {
          simples.push({ from: idx, to: nIdx });
        } else if (enemySet.has(board[nIdx])) {
          const jr = r + dr * 2;
          const jc = c + dc * 2;
          if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8) {
            const jIdx = jr * 8 + jc;
            if (board[jIdx] === 0) {
              captures.push({ from: idx, to: jIdx, captured: nIdx });
            }
          }
        }
      }
    }
  }
  // Friendly rules: captures are allowed alongside simple moves (or prioritize captures for bot)
  return [...captures, ...simples];
}

export function applyCheckersMove(board: number[], move: CheckersMove, playerNum: 1 | 2): void {
  const piece = board[move.from];
  board[move.from] = 0;
  if (move.captured !== undefined) {
    board[move.captured] = 0;
  }
  const destRow = Math.floor(move.to / 8);
  let nextPiece = piece;
  if (playerNum === 1 && destRow === 0) nextPiece = 3;
  if (playerNum === 2 && destRow === 7) nextPiece = 4;
  board[move.to] = nextPiece;
}

export function checkCheckersWinner(board: number[]): number {
  const p1Moves = getValidCheckersMoves(board, 1);
  const p2Moves = getValidCheckersMoves(board, 2);
  const p1Pieces = board.filter((v) => v === 1 || v === 3).length;
  const p2Pieces = board.filter((v) => v === 2 || v === 4).length;
  if (p2Pieces === 0 || p2Moves.length === 0) return 1;
  if (p1Pieces === 0 || p1Moves.length === 0) return 2;
  return 0;
}

export function chooseBotCheckersMove(board: number[]): CheckersMove | null {
  const moves = getValidCheckersMoves(board, 2);
  if (moves.length === 0) return null;
  const caps = moves.filter((m) => m.captured !== undefined);
  if (caps.length > 0) return caps[Math.floor(Math.random() * caps.length)];
  return moves[Math.floor(Math.random() * moves.length)];
}

export function createInitialGameState(
  gameType: AsyncGameType,
  opts?: {
    secretWord?: string;
    clue?: string;
    category?: string;
    emojis?: string;
    answer?: string;
  }
): Record<string, unknown> {
  if (gameType === "checkers") {
    return {
      board: createInitialCheckersBoard(),
      lastFrom: null,
      lastTo: null,
      moveCount: 0,
    } satisfies CheckersState;
  }
  if (gameType === "emoji_charades") {
    const cleanAns = (opts?.answer || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
    if (opts?.emojis?.trim() && cleanAns.length >= 2) {
      return {
        emojis: opts.emojis.trim().slice(0, 24),
        answer: cleanAns.slice(0, 40),
        category: (opts.category || "Family Choice").trim().slice(0, 30),
        guesses: [],
        maxGuesses: 4,
      } satisfies EmojiCharadesState;
    }
    const picked = EMOJI_CHARADES_BANK[Math.floor(Math.random() * EMOJI_CHARADES_BANK.length)];
    return {
      emojis: picked.emojis,
      answer: picked.answer,
      category: picked.category,
      guesses: [],
      maxGuesses: 4,
    } satisfies EmojiCharadesState;
  }
  if (gameType === "connect4") {
    return {
      board: Array.from({ length: 6 }, () => Array(7).fill(0)),
      lastMove: null,
      moveCount: 0,
    } satisfies Connect4State;
  }
  if (gameType === "tictactoe") {
    return {
      board: Array(9).fill(0),
      lastMove: null,
      moveCount: 0,
    } satisfies TicTacToeState;
  }
  if (gameType === "hangman") {
    const cleanWord = (opts?.secretWord || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (cleanWord.length >= 3 && cleanWord.length <= 16) {
      return {
        secretWord: cleanWord,
        clue: (opts?.clue || "Family word challenge").trim().slice(0, 100),
        guessedLetters: [],
        maxWrong: 6,
        wrongCount: 0,
      } satisfies HangmanState;
    }
    const chosen = pickRandomHangmanWord();
    return {
      secretWord: chosen.word,
      clue: chosen.clue,
      guessedLetters: [],
      maxWrong: 6,
      wrongCount: 0,
    } satisfies HangmanState;
  }
  const cat = opts?.category && opts.category !== "family_vault" ? opts.category : "mixed";
  const catMeta = TRIVIA_CATEGORIES.find((c) => c.id === cat);
  const qs = pickTriviaQuestions(cat, 5);
  return {
    category: cat,
    categoryLabel: catMeta?.label || "Quick Mix Trivia",
    questions: qs.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      categoryLabel: q.categoryLabel,
    })),
    challengerAnswers: null,
    opponentAnswers: null,
    challengerScore: null,
    opponentScore: null,
  } satisfies TriviaDuelState;
}

export function checkConnect4Winner(board: number[][]): number {
  const rows = 6;
  const cols = 7;
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = board[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        let count = 1;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || board[nr][nc] !== p) break;
          count++;
        }
        if (count === 4) return p;
      }
    }
  }
  return 0;
}

export function findDropRow(board: number[][], col: number): number {
  if (col < 0 || col >= 7) return -1;
  for (let r = 5; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

export function chooseBotConnect4Col(board: number[][]): number {
  const validCols = [0, 1, 2, 3, 4, 5, 6].filter((c) => findDropRow(board, c) !== -1);
  if (validCols.length === 0) return -1;

  // 1. Take winning move if available
  for (const c of validCols) {
    const r = findDropRow(board, c);
    board[r][c] = 2;
    const wins = checkConnect4Winner(board) === 2;
    board[r][c] = 0;
    if (wins) return c;
  }
  // 2. Block player winning move
  for (const c of validCols) {
    const r = findDropRow(board, c);
    board[r][c] = 1;
    const blocks = checkConnect4Winner(board) === 1;
    board[r][c] = 0;
    if (blocks) return c;
  }
  // 3. Prefer center columns for solid friendly play
  const preference = [3, 2, 4, 1, 5, 0, 6].filter((c) => validCols.includes(c));
  const topChoices = preference.slice(0, Math.min(3, preference.length));
  return topChoices[Math.floor(Math.random() * topChoices.length)];
}

const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function checkTicTacToeWinner(board: number[]): number {
  for (const [a, b, c] of TTT_LINES) {
    if (board[a] !== 0 && board[a] === board[b] && board[b] === board[c]) {
      return board[a];
    }
  }
  return 0;
}

export function chooseBotTicTacToeCell(board: number[]): number {
  const empty = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  for (const i of empty) {
    board[i] = 2;
    const win = checkTicTacToeWinner(board) === 2;
    board[i] = 0;
    if (win) return i;
  }
  for (const i of empty) {
    board[i] = 1;
    const block = checkTicTacToeWinner(board) === 1;
    board[i] = 0;
    if (block) return i;
  }
  if (board[4] === 0) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === 0);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

export function maskHangmanWord(secretWord: string, guessedLetters: string[]): string {
  const set = new Set(guessedLetters.map((l) => l.toUpperCase()));
  return secretWord
    .split("")
    .map((ch) => (set.has(ch) ? ch : "_"))
    .join(" ");
}

export function sanitizeGameStateForViewer(
  gameType: AsyncGameType,
  rawState: Record<string, unknown>,
  viewerId: string,
  creatorId: string,
  status: string,
  isBot: boolean
): Record<string, unknown> {
  if (gameType === "hangman") {
    const st = rawState as unknown as HangmanState;
    const isFinished = status === "finished";
    const isCreatorNonBot = !isBot && viewerId === creatorId;
    const maskedWord = maskHangmanWord(st.secretWord || "", st.guessedLetters || []);
    return {
      clue: st.clue || "Family word challenge",
      wordLength: (st.secretWord || "").length,
      maskedWord,
      guessedLetters: st.guessedLetters || [],
      maxWrong: st.maxWrong || 6,
      wrongCount: st.wrongCount || 0,
      ...(isFinished || isCreatorNonBot ? { secretWord: st.secretWord } : {}),
    };
  }

  if (gameType === "trivia_duel") {
    const st = rawState as unknown as TriviaDuelState;
    const isChallenger = viewerId === creatorId;
    const viewerSubmitted = isChallenger
      ? Boolean(st.challengerAnswers)
      : Boolean(st.opponentAnswers);
    const revealAnswers = status === "finished" || viewerSubmitted;
    return {
      category: st.category,
      categoryLabel: st.categoryLabel,
      challengerSubmitted: Boolean(st.challengerAnswers),
      opponentSubmitted: Boolean(st.opponentAnswers),
      challengerScore: revealAnswers ? st.challengerScore : null,
      opponentScore: revealAnswers ? st.opponentScore : null,
      viewerAnswers: isChallenger ? st.challengerAnswers : st.opponentAnswers,
      questions: (st.questions || []).map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        categoryLabel: q.categoryLabel,
        ...(revealAnswers
          ? { correctAnswer: q.correctAnswer, explanation: q.explanation }
          : {}),
      })),
    };
  }

  if (gameType === "emoji_charades") {
    const st = rawState as unknown as EmojiCharadesState;
    const isFinished = status === "finished";
    const isCreatorNonBot = !isBot && viewerId === creatorId;
    const maskedAnswer = (st.answer || "")
      .split("")
      .map((ch, idx) => {
        if (ch === " ") return " ";
        // Reveal first letter after 2 wrong guesses as a friendly hint
        if ((st.guesses || []).length >= 2 && idx === 0) return ch;
        return "_";
      })
      .join("");
    return {
      emojis: st.emojis || "❓",
      category: st.category || "Family",
      maskedAnswer,
      wordPattern: (st.answer || "")
        .split(" ")
        .map((w) => w.length),
      guesses: st.guesses || [],
      maxGuesses: st.maxGuesses || 4,
      ...(isFinished || isCreatorNonBot ? { answer: st.answer } : {}),
    };
  }

  return rawState;
}
