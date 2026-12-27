import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  evaluateWordleGuess,
  getDailyConnections,
  getDailyMemorySet,
  getDailyPoll,
  getDailyWordleWord,
  getTodayUtcDate,
} from "@/lib/daily-puzzles";
import { awardXp, touchCircleStreak } from "@/lib/gamification";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";

export const dynamic = "force-dynamic";

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    const j = (seed >>> 0) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const today = getTodayUtcDate();
  const connPuzzle = getDailyConnections(today);
  const poll = getDailyPoll(today);
  const memorySet = getDailyMemorySet(today);

  const playsRes = await query(
    `SELECT dp.*, u.display_name, u.avatar_url, u.avatar_config
       FROM daily_puzzle_plays dp
       JOIN users u ON u.id = dp.user_id
      WHERE dp.circle_id = $1 AND dp.puzzle_date = $2
      ORDER BY dp.created_at ASC`,
    [circleId, today]
  );

  const myWordle = playsRes.rows.find(
    (r) => String(r.user_id) === user.id && String(r.puzzle_type) === "wordle"
  );
  const myConn = playsRes.rows.find(
    (r) => String(r.user_id) === user.id && String(r.puzzle_type) === "connections"
  );
  const myMem = playsRes.rows.find(
    (r) => String(r.user_id) === user.id && String(r.puzzle_type) === "memory"
  );
  const myPoll = playsRes.rows.find(
    (r) => String(r.user_id) === user.id && String(r.puzzle_type) === "poll"
  );

  const wordlePayload = (myWordle?.payload as { guesses?: Array<{ word: string; evals: string[] }>; finished?: boolean } | undefined) || {};
  const wordleFinished = Boolean(wordlePayload.finished) || Boolean(myWordle?.solved);

  const allConnWords = deterministicShuffle(
    connPuzzle.groups.flatMap((g) => g.words),
    `${today}-conn-shuffle`
  );
  const connPayload = (myConn?.payload as { solvedThemes?: string[]; mistakes?: number; finished?: boolean } | undefined) || {};
  const connFinished = Boolean(connPayload.finished) || Boolean(myConn?.solved);

  // Build Daily Poll breakdown
  const pollRows = playsRes.rows.filter((r) => String(r.puzzle_type) === "poll");
  const pollVotes: Record<string, Array<{ userId: string; displayName: string }>> = {};
  for (const opt of poll.options) pollVotes[opt.id] = [];
  for (const row of pollRows) {
    const choice = String((row.payload as { optionId?: string } | null)?.optionId || "");
    if (choice && pollVotes[choice]) {
      pollVotes[choice].push({
        userId: String(row.user_id),
        displayName: applyViewerName(relMap, String(row.user_id), String(row.display_name)).displayName,
      });
    }
  }

  return NextResponse.json({
    date: today,
    wordle: {
      length: 5,
      maxAttempts: 6,
      guesses: wordlePayload.guesses || [],
      solved: Boolean(myWordle?.solved),
      finished: wordleFinished,
      // Only reveal answer after user finishes today's Wordle!
      answer: wordleFinished ? getDailyWordleWord(today) : null,
      solvers: playsRes.rows
        .filter((r) => String(r.puzzle_type) === "wordle" && (r.solved || Boolean((r.payload as { finished?: boolean } | null)?.finished)))
        .map((r) => ({
          displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
          solved: Boolean(r.solved),
          attempts: Number(r.attempts || 0),
        })),
    },
    connections: {
      id: connPuzzle.id,
      title: connPuzzle.title,
      words: allConnWords,
      solvedGroups: connPuzzle.groups.filter((g) =>
        (connPayload.solvedThemes || []).includes(g.theme)
      ),
      allGroups: connFinished ? connPuzzle.groups : null,
      mistakes: Number(connPayload.mistakes || 0),
      maxMistakes: 4,
      solved: Boolean(myConn?.solved),
      finished: connFinished,
      solvers: playsRes.rows
        .filter((r) => String(r.puzzle_type) === "connections" && (r.solved || Boolean((r.payload as { finished?: boolean } | null)?.finished)))
        .map((r) => ({
          displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
          solved: Boolean(r.solved),
          attempts: Number(r.attempts || 0),
        })),
    },
    memory: {
      theme: memorySet.theme,
      pairs: memorySet.pairs,
      solved: Boolean(myMem?.solved),
      bestMoves: myMem ? Number(myMem.attempts || 0) : null,
      solvers: playsRes.rows
        .filter((r) => String(r.puzzle_type) === "memory" && r.solved)
        .map((r) => ({
          displayName: applyViewerName(relMap, String(r.user_id), String(r.display_name)).displayName,
          moves: Number(r.attempts || 0),
        })),
    },
    poll: {
      id: poll.id,
      question: poll.question,
      options: poll.options,
      myOptionId: myPoll ? String((myPoll.payload as { optionId?: string } | null)?.optionId || "") : null,
      totalVotes: pollRows.length,
      votes: pollVotes,
    },
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("wordle_guess"),
    circleId: z.string().uuid(),
    word: z.string().length(5),
  }),
  z.object({
    action: z.literal("connections_guess"),
    circleId: z.string().uuid(),
    words: z.array(z.string()).length(4),
  }),
  z.object({
    action: z.literal("memory_complete"),
    circleId: z.string().uuid(),
    moves: z.number().int().min(8).max(200),
  }),
  z.object({
    action: z.literal("poll_vote"),
    circleId: z.string().uuid(),
    optionId: z.string().min(1).max(12),
  }),
]);

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = actionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid puzzle action." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const today = getTodayUtcDate();

  if (d.action === "wordle_guess") {
    const guess = d.word.toUpperCase().replace(/[^A-Z]/g, "");
    if (guess.length !== 5) {
      return NextResponse.json({ error: "Please enter 5 letters." }, { status: 400 });
    }
    const answer = getDailyWordleWord(today);
    const existingRes = await query(
      `SELECT * FROM daily_puzzle_plays
        WHERE circle_id = $1 AND user_id = $2 AND puzzle_date = $3 AND puzzle_type = 'wordle'`,
      [d.circleId, user.id, today]
    );
    const existing = existingRes.rows[0];
    const prevPayload = (existing?.payload as { guesses?: Array<{ word: string; evals: string[] }>; finished?: boolean } | undefined) || {};
    if (prevPayload.finished || existing?.solved) {
      return NextResponse.json({ error: "You already finished today's Wordle!" }, { status: 409 });
    }

    const evals = evaluateWordleGuess(guess, answer);
    const guesses = [...(prevPayload.guesses || []), { word: guess, evals }];
    const solved = guess === answer;
    const finished = solved || guesses.length >= 6;
    const score = solved ? Math.max(1, 7 - guesses.length) : 0;

    await query(
      `INSERT INTO daily_puzzle_plays (circle_id, user_id, puzzle_date, puzzle_type, solved, attempts, score, payload)
       VALUES ($1,$2,$3,'wordle',$4,$5,$6,$7::jsonb)
       ON CONFLICT (circle_id, user_id, puzzle_date, puzzle_type)
       DO UPDATE SET solved = EXCLUDED.solved, attempts = EXCLUDED.attempts, score = EXCLUDED.score, payload = EXCLUDED.payload`,
      [d.circleId, user.id, today, solved, guesses.length, score, JSON.stringify({ guesses, finished })]
    );

    let xp = null;
    if (finished) {
      xp = await awardXp(
        user.id,
        d.circleId,
        solved ? 45 : 15,
        solved ? "Solved Daily Family Wordle" : "Played Daily Family Wordle"
      );
      await touchCircleStreak(d.circleId);
    }

    return NextResponse.json({
      ok: true,
      guesses,
      solved,
      finished,
      answer: finished ? answer : null,
      xp,
    });
  }

  if (d.action === "connections_guess") {
    const puzzle = getDailyConnections(today);
    const existingRes = await query(
      `SELECT * FROM daily_puzzle_plays
        WHERE circle_id = $1 AND user_id = $2 AND puzzle_date = $3 AND puzzle_type = 'connections'`,
      [d.circleId, user.id, today]
    );
    const existing = existingRes.rows[0];
    const prevPayload = (existing?.payload as { solvedThemes?: string[]; mistakes?: number; finished?: boolean } | undefined) || {};
    if (prevPayload.finished || existing?.solved) {
      return NextResponse.json({ error: "You already finished today's Connections!" }, { status: 409 });
    }

    const pickedSet = new Set(d.words.map((w) => w.toUpperCase()));
    const solvedThemes = [...(prevPayload.solvedThemes || [])];
    let mistakes = Number(prevPayload.mistakes || 0);
    let matchedGroup = null;
    let oneAway = false;

    for (const g of puzzle.groups) {
      if (solvedThemes.includes(g.theme)) continue;
      const hitCount = g.words.filter((w) => pickedSet.has(w.toUpperCase())).length;
      if (hitCount === 4) {
        matchedGroup = g;
        solvedThemes.push(g.theme);
        break;
      }
      if (hitCount === 3) oneAway = true;
    }

    if (!matchedGroup) {
      mistakes += 1;
    }

    const solved = solvedThemes.length === 4;
    const finished = solved || mistakes >= 4;

    await query(
      `INSERT INTO daily_puzzle_plays (circle_id, user_id, puzzle_date, puzzle_type, solved, attempts, score, payload)
       VALUES ($1,$2,$3,'connections',$4,$5,$6,$7::jsonb)
       ON CONFLICT (circle_id, user_id, puzzle_date, puzzle_type)
       DO UPDATE SET solved = EXCLUDED.solved, attempts = EXCLUDED.attempts, score = EXCLUDED.score, payload = EXCLUDED.payload`,
      [d.circleId, user.id, today, solved, mistakes, solved ? Math.max(1, 4 - mistakes) : 0, JSON.stringify({ solvedThemes, mistakes, finished })]
    );

    let xp = null;
    if (finished) {
      xp = await awardXp(
        user.id,
        d.circleId,
        solved ? 50 : 15,
        solved ? "Solved Daily Connections" : "Played Daily Connections"
      );
      await touchCircleStreak(d.circleId);
    }

    return NextResponse.json({
      ok: true,
      matchedGroup,
      oneAway,
      solvedThemes,
      mistakes,
      solved,
      finished,
      allGroups: finished ? puzzle.groups : null,
      xp,
    });
  }

  if (d.action === "memory_complete") {
    const existingRes = await query(
      `SELECT * FROM daily_puzzle_plays
        WHERE circle_id = $1 AND user_id = $2 AND puzzle_date = $3 AND puzzle_type = 'memory'`,
      [d.circleId, user.id, today]
    );
    const already = Boolean(existingRes.rows[0]?.solved);

    await query(
      `INSERT INTO daily_puzzle_plays (circle_id, user_id, puzzle_date, puzzle_type, solved, attempts, score, payload)
       VALUES ($1,$2,$3,'memory',true,$4,$5,'{}'::jsonb)
       ON CONFLICT (circle_id, user_id, puzzle_date, puzzle_type)
       DO UPDATE SET solved = true, attempts = LEAST(daily_puzzle_plays.attempts, EXCLUDED.attempts)`,
      [d.circleId, user.id, today, d.moves, Math.max(10, 40 - d.moves)]
    );

    let xp = null;
    if (!already) {
      xp = await awardXp(user.id, d.circleId, 35, "Finished Daily Memory Match");
      await touchCircleStreak(d.circleId);
    }
    return NextResponse.json({ ok: true, alreadyCompleted: already, xp });
  }

  // poll_vote
  const poll = getDailyPoll(today);
  if (!poll.options.some((o) => o.id === d.optionId)) {
    return NextResponse.json({ error: "Invalid poll option." }, { status: 400 });
  }
  const existingPoll = await query(
    `SELECT id FROM daily_puzzle_plays
      WHERE circle_id = $1 AND user_id = $2 AND puzzle_date = $3 AND puzzle_type = 'poll'`,
    [d.circleId, user.id, today]
  );
  const alreadyVoted = Boolean(existingPoll.rows[0]);

  await query(
    `INSERT INTO daily_puzzle_plays (circle_id, user_id, puzzle_date, puzzle_type, solved, attempts, score, payload)
     VALUES ($1,$2,$3,'poll',true,1,1,$4::jsonb)
     ON CONFLICT (circle_id, user_id, puzzle_date, puzzle_type)
     DO UPDATE SET payload = EXCLUDED.payload`,
    [d.circleId, user.id, today, JSON.stringify({ optionId: d.optionId })]
  );

  let xp = null;
  if (!alreadyVoted) {
    xp = await awardXp(user.id, d.circleId, 15, "Voted in Daily Family Poll");
    await touchCircleStreak(d.circleId);
  }
  return NextResponse.json({ ok: true, alreadyVoted, xp });
}
