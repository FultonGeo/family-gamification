import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  createInitialGameState,
  GAME_LABELS,
  sanitizeGameStateForViewer,
  type AsyncGameType,
} from "@/lib/async-games";
import { applyViewerName, loadViewerRelationshipMap } from "@/lib/relationships-server";
import { sendPushToCircle, sendPushToUsers } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const circleId = req.nextUrl.searchParams.get("circleId");
  if (!circleId) return NextResponse.json({ error: "circleId required" }, { status: 400 });

  const membership = await assertCircleMember(user.id, circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const relMap = await loadViewerRelationshipMap(circleId, user.id);

  const res = await query(
    `SELECT g.*,
            cu.display_name AS creator_name, cu.avatar_url AS creator_avatar_url, cu.avatar_config AS creator_avatar_config,
            ou.display_name AS opponent_name, ou.avatar_url AS opponent_avatar_url, ou.avatar_config AS opponent_avatar_config
       FROM async_games g
       JOIN users cu ON cu.id = g.created_by
       LEFT JOIN users ou ON ou.id = g.opponent_id
      WHERE g.circle_id = $1
      ORDER BY
        CASE g.status WHEN 'active' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END,
        g.last_move_at DESC
      LIMIT 60`,
    [circleId]
  );

  const games = res.rows.map((r) => {
    const gameType = String(r.game_type) as AsyncGameType;
    const creatorId = String(r.created_by);
    const opponentId = r.opponent_id ? String(r.opponent_id) : null;
    const isBot = Boolean(r.is_bot);
    const status = String(r.status);
    const rawState = (r.state || {}) as Record<string, unknown>;

    const creatorDisplayName = applyViewerName(relMap, creatorId, String(r.creator_name)).displayName;
    const oppDisplayName = isBot
      ? "Practice Bot"
      : opponentId && r.opponent_name
      ? applyViewerName(relMap, opponentId, String(r.opponent_name)).displayName
      : null;
    const winnerId = r.winner_user_id ? String(r.winner_user_id) : null;
    const resolvedWinnerLabel =
      winnerId && r.winner_label
        ? applyViewerName(relMap, winnerId, String(r.winner_label)).displayName
        : r.winner_label
        ? String(r.winner_label)
        : null;

    return {
      id: String(r.id),
      circleId: String(r.circle_id),
      gameType,
      title: String(r.title),
      status,
      createdBy: creatorId,
      creatorName: creatorDisplayName,
      creatorAvatarUrl: r.creator_avatar_url ? String(r.creator_avatar_url) : null,
      creatorAvatarConfig: (r.creator_avatar_config as Record<string, string> | null) || null,
      opponentId,
      opponentName: oppDisplayName,
      opponentAvatarUrl: r.opponent_avatar_url ? String(r.opponent_avatar_url) : null,
      opponentAvatarConfig: (r.opponent_avatar_config as Record<string, string> | null) || null,
      isBot,
      currentTurnUserId: r.current_turn_user_id ? String(r.current_turn_user_id) : null,
      winnerUserId: winnerId,
      winnerLabel: resolvedWinnerLabel,
      state: sanitizeGameStateForViewer(gameType, rawState, user.id, creatorId, status, isBot),
      lastMoveAt: new Date(String(r.last_move_at)).toISOString(),
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  });

  return NextResponse.json({ games });
}

const createSchema = z.object({
  circleId: z.string().uuid(),
  gameType: z.enum(["connect4", "tictactoe", "hangman", "trivia_duel", "checkers", "emoji_charades"]),
  opponentId: z.string().uuid().nullable().optional(),
  isBot: z.boolean().optional(),
  category: z.string().max(40).optional(),
  secretWord: z.string().max(24).optional(),
  clue: z.string().max(120).optional(),
  emojis: z.string().max(24).optional(),
  answer: z.string().max(40).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid game setup." }, { status: 400 });
  }
  const d = parsed.data;
  const membership = await assertCircleMember(user.id, d.circleId);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const isBot = Boolean(d.isBot);
  let opponentId: string | null = null;
  if (!isBot && d.opponentId && d.opponentId !== user.id) {
    const oppMember = await assertCircleMember(d.opponentId, d.circleId);
    if (!oppMember) {
      return NextResponse.json({ error: "Opponent is not in this Circle." }, { status: 400 });
    }
    opponentId = d.opponentId;
  }

  const initialState = createInitialGameState(d.gameType, {
    secretWord: d.secretWord,
    clue: d.clue,
    category: d.category,
    emojis: d.emojis,
    answer: d.answer,
  });

  // Who moves first?
  // - Connect4 / TicTacToe / Checkers: creator moves first
  // - Hangman / Emoji Charades: against Practice Bot, creator guesses right away; against human, opponent guesses!
  // - Trivia Duel: both can submit anytime (set current_turn_user_id = creator first)
  let status = isBot || opponentId ? "active" : "waiting";
  let currentTurnUserId: string | null = user.id;

  if (d.gameType === "hangman" || d.gameType === "emoji_charades") {
    if (isBot) {
      status = "active";
      currentTurnUserId = user.id;
    } else if (opponentId) {
      status = "active";
      currentTurnUserId = opponentId;
    } else {
      status = "waiting";
      currentTurnUserId = null;
    }
  } else if (d.gameType === "trivia_duel") {
    status = isBot || opponentId ? "active" : "waiting";
    currentTurnUserId = user.id;
  }

  const title =
    d.gameType === "trivia_duel"
      ? `${String(initialState.categoryLabel || "Trivia")} Showdown`
      : GAME_LABELS[d.gameType];

  const ins = await query<{ id: string }>(
    `INSERT INTO async_games (
       circle_id, game_type, title, status, created_by, opponent_id, is_bot,
       current_turn_user_id, state
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
     RETURNING id`,
    [
      d.circleId,
      d.gameType,
      title,
      status,
      user.id,
      opponentId,
      isBot,
      currentTurnUserId,
      JSON.stringify(initialState),
    ]
  );

  const gameId = ins.rows[0].id;
  if (!isBot) {
    if (opponentId) {
      await sendPushToUsers({
        userIds: [opponentId],
        excludeUserId: user.id,
        circleId: d.circleId,
        actorUserId: user.id,
        actorBaseName: user.displayName,
        buildPayload: (name) => ({
          title: `🎮 ${name} challenged you to ${title}!`,
          body: "Tap to jump in and play your turn.",
          url: "/games",
          tag: `fqh-game-${gameId}`,
        }),
      });
    } else {
      await sendPushToCircle({
        circleId: d.circleId,
        excludeUserId: user.id,
        actorUserId: user.id,
        actorBaseName: user.displayName,
        buildPayload: (name) => ({
          title: `🎮 ${name} started an open ${title} match!`,
          body: "Tap Games to accept the challenge.",
          url: "/games",
          tag: `fqh-game-${gameId}`,
        }),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    gameId,
  });
}
