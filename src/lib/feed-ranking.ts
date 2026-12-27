import type { VaultPost } from "./types";

/**
 * Smart "Family Pulse" Feed Ranker
 * --------------------------------
 * Unlike outrage-driven social algorithms, Family Pulse optimizes for
 * warmth, visibility for quieter posts, active family banter, and novelty.
 *
 * Score formula:
 *   pulseScore = recencyDecay
 *              + replyBump
 *              + unseenBoost
 *              + mediaWarmthBoost
 *              + vipLift
 *              + needsLoveBoost
 *              + newlyUnlockedCapsuleBoost
 *
 * Family members can always switch between `For You` (Smart Pulse) and
 * `Latest` (strict chronological) right at the top of The Vault.
 */
export function rankVaultPosts(
  posts: VaultPost[],
  viewerId: string,
  viewedPostIds: Set<string>,
  nowMs: number = Date.now()
): VaultPost[] {
  const scored = posts.map((post) => {
    const createdMs = new Date(post.createdAt).getTime();
    const ageHours = Math.max(0, (nowMs - createdMs) / 3600000);

    // 1. Gentle recency decay (fresh stories naturally start high)
    let score = 100 / (1 + ageHours / 18);
    let reason: string | null = null;
    let highestBonus = 0;

    const noteReason = (bonus: number, label: string) => {
      if (bonus > highestBonus) {
        highestBonus = bonus;
        reason = label;
      }
    };

    // 2. Active Conversation Bump (replies revive older posts!)
    const comments = post.reactions.filter(
      (r) => r.reactionType === "comment" || r.commentText || r.audioReplyUrl
    );
    if (comments.length > 0) {
      const latestReplyMs = Math.max(...comments.map((c) => new Date(c.createdAt).getTime()));
      const replyAgeHours = Math.max(0, (nowMs - latestReplyMs) / 3600000);
      const replyBump = 35 / (1 + replyAgeHours / 12);
      score += replyBump;
      if (replyAgeHours < 48) {
        noteReason(replyBump, "✨ Active Conversation");
      }
    }

    // 3. Unseen Boost (ensure posts YOU haven't seen yet float up)
    const isUnseen = !viewedPostIds.has(post.id) && post.authorId !== viewerId;
    if (isUnseen) {
      score += 28;
      noteReason(28, "🆕 Unseen Memory");
    }

    // 4. Media & Story Warmth Signals
    const isBabyProtected = Boolean(post.extraData?.babySafeWatermark);
    if (post.postKind === "capsule" && !post.isSealed && post.unlockAt) {
      const unlockMs = new Date(post.unlockAt).getTime();
      const sinceUnlockHrs = Math.max(0, (nowMs - unlockMs) / 3600000);
      if (sinceUnlockHrs < 168) {
        score += 42;
        noteReason(42, "🔓 Newly Unlocked Capsule");
      }
    } else if (post.postKind === "capsule" && post.isSealed) {
      // Gently keep sealed capsules visible if recently sealed
      if (ageHours < 48) {
        score += 12;
        noteReason(12, "⏳ Sealed Time Capsule");
      }
    }

    if (post.audioUrl) {
      score += 20;
      noteReason(20, "🎙️ Voice Memory");
    } else if (isBabyProtected) {
      score += 19;
      noteReason(19, "👶 Private Moment");
    } else if (post.postKind === "recipe") {
      score += 18;
      noteReason(18, "🍲 Family Recipe");
    } else if (post.postKind === "quote") {
      score += 14;
      noteReason(14, "💬 Quote Wall");
    } else if (post.mediaUrls.length > 0) {
      score += 16;
      noteReason(16, "📸 Photo Moment");
    }

    // 5. Senior / VIP Spotlight Lift
    if (post.isSeniorVip) {
      score += 14;
      noteReason(14, "🌟 VIP Spotlight");
    }

    // 6. "Needs Family Love" Fairness Boost (prevents any relative feeling ignored!)
    if (post.reactions.length === 0 && ageHours < 72 && post.authorId !== viewerId && !post.isSealed) {
      score += 18;
      noteReason(18, "💛 Needs Family Love");
    }

    return {
      post: { ...post, pulseReason: reason },
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.post);
}

/**
 * Surfaces 1 cherished older memory (> 7 days old or pinned landmark) as a
 * gentle "Memory Rewind" card on top of the feed.
 */
export function pickThrowbackPost(posts: VaultPost[], nowMs: number = Date.now()): VaultPost | null {
  const candidates = posts.filter((p) => {
    if (p.isSealed) return false;
    const ageDays = (nowMs - new Date(p.createdAt).getTime()) / 86400000;
    return ageDays >= 7 || p.isPinnedLandmark;
  });
  if (candidates.length === 0) return null;

  // Deterministic per UTC day so the throwback stays steady all day
  const daySeed = Math.floor(nowMs / 86400000);
  const idx = daySeed % candidates.length;
  return candidates[idx];
}
