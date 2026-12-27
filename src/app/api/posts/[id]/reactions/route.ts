import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertCircleMember, getCurrentUserFromRequest } from "@/lib/auth";
import { query } from "@/lib/db";
import { awardXp } from "@/lib/gamification";
import { sendPushToUsers } from "@/lib/push";

const reactSchema = z.object({
  reactionType: z.enum(["heart", "laugh", "hug", "comment"]),
  commentText: z.string().max(500).optional(),
  audioReplyUrl: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: postId } = await context.params;
  const parsed = reactSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
  }

  const postRes = await query<{ circle_id: string; author_id: string }>(
    "SELECT circle_id, author_id FROM posts_and_stories WHERE id = $1 LIMIT 1",
    [postId]
  );
  const post = postRes.rows[0];
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });

  const membership = await assertCircleMember(user.id, post.circle_id);
  if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { reactionType, commentText, audioReplyUrl } = parsed.data;

  // Toggle simple reactions; always insert comments/audio replies
  if (reactionType !== "comment" && !commentText && !audioReplyUrl) {
    const existing = await query<{ id: string }>(
      `SELECT id FROM reactions
        WHERE post_id = $1 AND user_id = $2 AND reaction_type = $3
          AND comment_text IS NULL AND audio_reply_url IS NULL
        LIMIT 1`,
      [postId, user.id, reactionType]
    );
    if (existing.rows[0]) {
      await query("DELETE FROM reactions WHERE id = $1", [existing.rows[0].id]);
      return NextResponse.json({ ok: true, toggled: "removed" });
    }
  }

  await query(
    `INSERT INTO reactions (post_id, user_id, reaction_type, comment_text, audio_reply_url)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      postId,
      user.id,
      reactionType,
      commentText?.trim() || null,
      audioReplyUrl || null,
    ]
  );

  // Award XP with automatic 1.5x Cross-Generational Bonus when replying to Senior/VIP!
  const baseXp = audioReplyUrl ? 45 : commentText ? 25 : 15;
  const xp = await awardXp(
    user.id,
    post.circle_id,
    baseXp,
    audioReplyUrl ? "Sent a voice reply" : commentText ? "Left a memory reply" : "Sent warmth",
    post.author_id
  );

  if (post.author_id !== user.id) {
    const reactEmoji =
      reactionType === "laugh" ? "😂" : reactionType === "hug" ? "🤗" : "❤️";
    await sendPushToUsers({
      userIds: [post.author_id],
      excludeUserId: user.id,
      circleId: post.circle_id,
      actorUserId: user.id,
      actorBaseName: user.displayName,
      buildPayload: (name) => ({
        title: audioReplyUrl
          ? `🎙️ ${name} sent you a voice reply`
          : commentText
          ? `💬 ${name} commented on your memory`
          : `${reactEmoji} ${name} reacted to your memory`,
        body: commentText?.trim().slice(0, 110) || "Tap to see it in the Vault.",
        url: "/vault",
        tag: `fqh-react-${postId}`,
      }),
    });
  }

  return NextResponse.json({ ok: true, toggled: "added", xp });
}
