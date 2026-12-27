import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { sendPushToUsers } from "@/lib/push";
import {
  applyCheckersMove,
  checkCheckersWinner,
  checkConnect4Winner,
  checkTicTacToeWinner,
  chooseBotCheckersMove,
  chooseBotConnect4Col,
  chooseBotTicTacToeCell,
  findDropRow,
  getValidCheckersMoves,
  sanitizeGameStateForViewer,
  type AsyncGameType,
  type CheckersState,
  type Connect4State,
  type EmojiCharadesState,
  type HangmanState,
  type TicTacToeState,
  type TriviaDuelState,
} from "@/lib/async-games";

const moveSchema = z.object({
  col: z.number().int().min(0).max(6).optional(),
  cell: z.number().int().min(0).max(8).optional(),
  letter: z.string().length(1).optional(),
  answers: z.record(z.string(), z.string()).optional(),
  from: z.number().int().min(0).max(63).optional(),
  to: z.number().int().min(0).max(63).optional(),
  guess: z.string().min(1).max(60).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: gameId } = await context.params;
  const parsed = moveSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid move payload." }, { status: 400 });
  }

  const gRes = await query("SELECT * FROM async_games WHERE id = $1 LIMIT 1", [gameId]);
  const g = gRes.rows[0];
  if (!g) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  const circleId = String(g.circle_id);
  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (String(g.status) === "finished") {
    return NextResponse.json({ error: "This game is already finished." }, { status: 400 });
  }

  const gameType = String(g.game_type) as AsyncGameType;
  const creatorId = String(g.created_by);
  let opponentId = g.opponent_id ? String(g.opponent_id) : null;
  const isBot = Boolean(g.is_bot);
  let currentTurnUserId = g.current_turn_user_id ? String(g.current_turn_user_id) : null;
  let status = String(g.status);
  let winnerUserId: string | null = null;
  let winnerLabel: string | null = null;

  // Claim open challenge automatically if another Circle member makes a move
  if (!opponentId && !isBot && user.id !== creatorId) {
    opponentId = user.id;
    status = "active";
  }

  if (!isBot && user.id !== creatorId && user.id !== opponentId) {
    return NextResponse.json({ error: "This match is between two other players." }, { status: 403 });
  }

  const rawState = JSON.parse(JSON.stringify(g.state || {})) as Record<string, unknown>;
  let xpAwarded = 0;

  if (gameType === "connect4") {
    if (currentTurnUserId && currentTurnUserId !== user.id) {
      return NextResponse.json({ error: "Waiting on the other player's turn." }, { status: 409 });
    }
    const col = parsed.data.col;
    if (col === undefined) {
      return NextResponse.json({ error: "Column is required." }, { status: 400 });
    }
    const st = rawState as unknown as Connect4State;
    const row = findDropRow(st.board, col);
    if (row === -1) {
      return NextResponse.json({ error: "That column is full." }, { status: 400 });
    }
    const playerNum = user.id === creatorId ? 1 : 2;
    st.board[row][col] = playerNum;
    st.lastMove = { row, col };
    st.moveCount = (st.moveCount || 0) + 1;

    const w = checkConnect4Winner(st.board);
    if (w === playerNum) {
      status = "finished";
      winnerUserId = user.id;
      winnerLabel = user.displayName;
      currentTurnUserId = null;
    } else if (st.moveCount >= 42) {
      status = "finished";
      winnerLabel = "Tie Game";
      currentTurnUserId = null;
    } else if (isBot) {
      const botCol = chooseBotConnect4Col(st.board);
      if (botCol !== -1) {
        const botRow = findDropRow(st.board, botCol);
        st.board[botRow][botCol] = 2;
        st.lastMove = { row: botRow, col: botCol };
        st.moveCount += 1;
        if (checkConnect4Winner(st.board) === 2) {
          status = "finished";
          winnerLabel = "Practice Bot";
          currentTurnUserId = null;
        } else if (st.moveCount >= 42) {
          status = "finished";
          winnerLabel = "Tie Game";
          currentTurnUserId = null;
        } else {
          currentTurnUserId = creatorId;
        }
      }
    } else {
      currentTurnUserId = user.id === creatorId ? opponentId : creatorId;
    }
  } else if (gameType === "tictactoe") {
    if (currentTurnUserId && currentTurnUserId !== user.id) {
      return NextResponse.json({ error: "Waiting on the other player's turn." }, { status: 409 });
    }
    const cell = parsed.data.cell;
    if (cell === undefined) {
      return NextResponse.json({ error: "Cell index is required." }, { status: 400 });
    }
    const st = rawState as unknown as TicTacToeState;
    if (st.board[cell] !== 0) {
      return NextResponse.json({ error: "That square is already taken." }, { status: 400 });
    }
    const playerNum = user.id === creatorId ? 1 : 2;
    st.board[cell] = playerNum;
    st.lastMove = cell;
    st.moveCount = (st.moveCount || 0) + 1;

    const w = checkTicTacToeWinner(st.board);
    if (w === playerNum) {
      status = "finished";
      winnerUserId = user.id;
      winnerLabel = user.displayName;
      currentTurnUserId = null;
    } else if (st.moveCount >= 9) {
      status = "finished";
      winnerLabel = "Tie Game";
      currentTurnUserId = null;
    } else if (isBot) {
      const botCell = chooseBotTicTacToeCell(st.board);
      if (botCell !== -1) {
        st.board[botCell] = 2;
        st.lastMove = botCell;
        st.moveCount += 1;
        if (checkTicTacToeWinner(st.board) === 2) {
          status = "finished";
          winnerLabel = "Practice Bot";
          currentTurnUserId = null;
        } else if (st.moveCount >= 9) {
          status = "finished";
          winnerLabel = "Tie Game";
          currentTurnUserId = null;
        } else {
          currentTurnUserId = creatorId;
        }
      }
    } else {
      currentTurnUserId = user.id === creatorId ? opponentId : creatorId;
    }
  } else if (gameType === "hangman") {
    const rawLetter = (parsed.data.letter || "").toUpperCase();
    if (!/^[A-Z]$/.test(rawLetter)) {
      return NextResponse.json({ error: "Please pick a single letter A–Z." }, { status: 400 });
    }
    if (!isBot && user.id === creatorId) {
      return NextResponse.json({ error: "You picked the secret word — wait for your opponent to guess!" }, { status: 403 });
    }
    const st = rawState as unknown as HangmanState;
    if (!st.guessedLetters.includes(rawLetter)) {
      st.guessedLetters.push(rawLetter);
      if (!st.secretWord.includes(rawLetter)) {
        st.wrongCount = (st.wrongCount || 0) + 1;
      }
    }
    const allFound = st.secretWord
      .split("")
      .every((ch) => st.guessedLetters.includes(ch));
    if (allFound) {
      status = "finished";
      winnerUserId = user.id;
      winnerLabel = user.displayName;
      currentTurnUserId = null;
    } else if (st.wrongCount >= (st.maxWrong || 6)) {
      status = "finished";
      winnerUserId = isBot ? null : creatorId;
      winnerLabel = isBot ? "Practice Bot" : "Word Setter";
      currentTurnUserId = null;
    } else {
      currentTurnUserId = user.id;
    }
  } else if (gameType === "trivia_duel") {
    const answers = parsed.data.answers;
    if (!answers) {
      return NextResponse.json({ error: "Answers are required." }, { status: 400 });
    }
    const st = rawState as unknown as TriviaDuelState;
    const isChallenger = user.id === creatorId;
    let score = 0;
    for (const q of st.questions || []) {
      if (answers[q.id] === q.correctAnswer) score += 1;
    }

    if (isChallenger) {
      if (st.challengerAnswers) {
        return NextResponse.json({ error: "You already played this showdown." }, { status: 409 });
      }
      st.challengerAnswers = answers;
      st.challengerScore = score;
    } else {
      if (st.opponentAnswers) {
        return NextResponse.json({ error: "You already played this showdown." }, { status: 409 });
      }
      st.opponentAnswers = answers;
      st.opponentScore = score;
    }

    if (isBot && !st.opponentAnswers) {
      const botScore = Math.min(
        st.questions.length,
        Math.max(1, Math.floor(Math.random() * st.questions.length) + 1)
      );
      st.opponentAnswers = { bot: "done" };
      st.opponentScore = botScore;
    }

    if (st.challengerAnswers && st.opponentAnswers) {
      status = "finished";
      currentTurnUserId = null;
      const cScore = st.challengerScore ?? 0;
      const oScore = st.opponentScore ?? 0;
      if (cScore > oScore) {
        winnerUserId = creatorId;
        const cRes = await query<{ display_name: string }>("SELECT display_name FROM users WHERE id = $1", [creatorId]);
        winnerLabel = cRes.rows[0]?.display_name || "Challenger";
      } else if (oScore > cScore) {
        winnerUserId = isBot ? null : opponentId;
        if (isBot) {
          winnerLabel = "Practice Bot";
        } else if (opponentId) {
          const oRes = await query<{ display_name: string }>("SELECT display_name FROM users WHERE id = $1", [opponentId]);
          winnerLabel = oRes.rows[0]?.display_name || "Opponent";
        }
      } else {
        winnerLabel = "Tie Game";
      }
    } else {
      currentTurnUserId = isChallenger ? opponentId : creatorId;
    }
  } else if (gameType === "checkers") {
    if (currentTurnUserId && currentTurnUserId !== user.id) {
      return NextResponse.json({ error: "Waiting on the other player's turn." }, { status: 409 });
    }
    const { from, to } = parsed.data;
    if (from === undefined || to === undefined) {
      return NextResponse.json({ error: "Select a piece and destination square." }, { status: 400 });
    }
    const st = rawState as unknown as CheckersState;
    const playerNum: 1 | 2 = user.id === creatorId ? 1 : 2;
    const validMoves = getValidCheckersMoves(st.board, playerNum);
    const chosen = validMoves.find((m) => m.from === from && m.to === to);
    if (!chosen) {
      return NextResponse.json({ error: "That isn't a valid checkers move." }, { status: 400 });
    }
    applyCheckersMove(st.board, chosen, playerNum);
    st.lastFrom = from;
    st.lastTo = to;
    st.moveCount = (st.moveCount || 0) + 1;

    const w = checkCheckersWinner(st.board);
    if (w === playerNum) {
      status = "finished";
      winnerUserId = user.id;
      winnerLabel = user.displayName;
      currentTurnUserId = null;
    } else if (isBot) {
      const botMove = chooseBotCheckersMove(st.board);
      if (botMove) {
        applyCheckersMove(st.board, botMove, 2);
        st.lastFrom = botMove.from;
        st.lastTo = botMove.to;
        st.moveCount += 1;
        if (checkCheckersWinner(st.board) === 2) {
          status = "finished";
          winnerLabel = "Practice Bot";
          currentTurnUserId = null;
        } else {
          currentTurnUserId = creatorId;
        }
      } else {
        status = "finished";
        winnerUserId = creatorId;
        winnerLabel = user.displayName;
        currentTurnUserId = null;
      }
    } else {
      currentTurnUserId = user.id === creatorId ? opponentId : creatorId;
    }
  } else if (gameType === "emoji_charades") {
    if (!isBot && user.id === creatorId) {
      return NextResponse.json({ error: "You set this emoji puzzle — wait for family to guess!" }, { status: 403 });
    }
    const rawGuess = (parsed.data.guess || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
    if (!rawGuess) {
      return NextResponse.json({ error: "Type your guess first!" }, { status: 400 });
    }
    const st = rawState as unknown as EmojiCharadesState;
    const normAns = st.answer.toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
    st.guesses = [...(st.guesses || []), rawGuess];
    if (rawGuess === normAns) {
      status = "finished";
      winnerUserId = user.id;
      winnerLabel = user.displayName;
      currentTurnUserId = null;
    } else if (st.guesses.length >= (st.maxGuesses || 4)) {
      status = "finished";
      winnerUserId = isBot ? null : creatorId;
      winnerLabel = isBot ? "Practice Bot" : "Puzzle Setter";
      currentTurnUserId = null;
    } else {
      currentTurnUserId = user.id;
    }
  }

  await query(
    `UPDATE async_games
        SET status = $2,
            opponent_id = $3,
            current_turn_user_id = $4,
            winner_user_id = $5,
            winner_label = $6,
            state = $7::jsonb,
            last_move_at = now()
      WHERE id = $1`,
    [
      gameId,
      status,
      opponentId,
      currentTurnUserId,
      winnerUserId,
      winnerLabel,
      JSON.stringify(rawState),
    ]
  );

  // Award XP when a game finishes
  if (status === "finished") {
    const isTie = winnerLabel === "Tie Game";
    const reward = winnerUserId === user.id ? 60 : isTie ? 40 : 35;
    const xpRes = await awardXp(user.id, circleId, reward, `Finished ${String(g.title)}`);
    xpAwarded = xpRes.awarded;

    // Also reward human opponent for participating/winning
    const otherPlayerId = user.id === creatorId ? opponentId : creatorId;
    if (!isBot && otherPlayerId) {
      const otherReward = winnerUserId === otherPlayerId ? 60 : isTie ? 40 : 35;
      await awardXp(otherPlayerId, circleId, otherReward, `Finished ${String(g.title)}`).catch(() => {});
    }
    await touchCircleStreak(circleId);
  }

  if (!isBot) {
    const otherPlayerId = user.id === creatorId ? opponentId : creatorId;
    if (status === "finished" && otherPlayerId) {
      await sendPushToUsers({
        userIds: [otherPlayerId],
        excludeUserId: user.id,
        circleId,
        actorUserId: user.id,
        actorBaseName: user.displayName,
        buildPayload: (name) => ({
          title: `🏆 ${String(g.title)} finished!`,
          body:
            winnerUserId === otherPlayerId
              ? "You won the match! Tap to celebrate."
              : winnerLabel === "Tie Game"
              ? `Tie game with ${name}!`
              : `${name} won the match — ready for a rematch?`,
          url: "/games",
          tag: `fqh-game-${gameId}`,
        }),
      });
    } else if (currentTurnUserId && currentTurnUserId !== user.id) {
      await sendPushToUsers({
        userIds: [currentTurnUserId],
        excludeUserId: user.id,
        circleId,
        actorUserId: user.id,
        actorBaseName: user.displayName,
        buildPayload: (name) => ({
          title: `🎲 Your turn in ${String(g.title)}!`,
          body: `${name} just made a move. Tap to play.`,
          url: "/games",
          tag: `fqh-game-${gameId}`,
        }),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    status,
    winnerUserId,
    winnerLabel,
    currentTurnUserId,
    xpAwarded,
    state: sanitizeGameStateForViewer(gameType, rawState, user.id, creatorId, status, isBot),
  });
}
