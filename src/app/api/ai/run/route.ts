import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertAiOwnerAndBudget,
  getAiBudgetStatus,
  recordAiUsage,
} from "@/lib/ai-guard";
import {
  runGeminiJson,
  scaleRecipeIngredientsLocally,
  type AudioInlinePart,
} from "@/lib/ai-client";
import { assertCircleMember } from "@/lib/auth";
import { query } from "@/lib/db";
import { readMediaObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES_FOR_AI = 4 * 1024 * 1024; // 4 MB safety cap

async function loadCircleAudioInline(
  circleId: string,
  audioUrl: string | undefined | null
): Promise<AudioInlinePart | null> {
  if (!audioUrl || !audioUrl.startsWith(`/api/media/circles/${circleId}/`)) {
    return null;
  }
  const key = audioUrl.replace("/api/media/", "");
  try {
    const obj = await readMediaObject(key);
    if (!obj || !obj.contentType.startsWith("audio/") || obj.size > MAX_AUDIO_BYTES_FOR_AI) {
      return null;
    }
    return {
      mimeType: obj.contentType,
      base64Data: obj.buffer.toString("base64"),
    };
  } catch {
    return null;
  }
}

const runSchema = z.discriminatedUnion("tool", [
  z.object({
    tool: z.literal("heirloom_book"),
    circleId: z.string().uuid(),
    bookTitle: z.string().max(100).optional(),
    focusName: z.string().max(60).optional(),
  }),
  z.object({
    tool: z.literal("family_radio"),
    circleId: z.string().uuid(),
    episodeTitle: z.string().max(100).optional(),
  }),
  z.object({
    tool: z.literal("voice_copilot"),
    circleId: z.string().uuid(),
    transcriptText: z.string().max(4000).optional(),
    audioUrl: z.string().max(400).optional().nullable(),
  }),
  z.object({
    tool: z.literal("family_game_gen"),
    circleId: z.string().uuid(),
  }),
  z.object({
    tool: z.literal("gazette_editorial"),
    circleId: z.string().uuid(),
    editorNote: z.string().max(300).optional(),
  }),
  z.object({
    tool: z.literal("vault_assistant"),
    circleId: z.string().uuid(),
    subMode: z.enum(["scale_recipe", "ask_vault"]),
    recipePostId: z.string().uuid().optional(),
    multiplier: z.number().min(0.25).max(6).optional(),
    question: z.string().max(300).optional(),
  }),
  z.object({
    tool: z.literal("capsule_interviewer"),
    circleId: z.string().uuid(),
    occasion: z.string().min(2).max(100),
    unlockDate: z.string().max(20).optional(),
    memberIds: z.array(z.string().uuid()).max(20).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const guard = await assertAiOwnerAndBudget(req);
  if (!guard.ok) return guard.response;
  const { user } = guard;

  const parsed = runSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid AI Studio request." }, { status: 400 });
  }
  const body = parsed.data;
  const membership = await assertCircleMember(user.id, body.circleId);
  if (!membership) {
    return NextResponse.json({ error: "Not a member of this Circle." }, { status: 403 });
  }

  const circleRes = await query<{ name: string }>("SELECT name FROM circles WHERE id = $1", [
    body.circleId,
  ]);
  const circleName = circleRes.rows[0]?.name || "Our Family";

  // Helper: fetch unlocked text-only memories (NEVER photos!)
  const loadTextArchive = async () => {
    const res = await query(
      `SELECT p.id, p.post_kind, p.title, p.content_text, p.landmark_year, p.location_label,
              p.extra_data, p.created_at, u.display_name AS author_name, u.is_senior_vip
         FROM posts_and_stories p
         JOIN users u ON u.id = p.author_id
        WHERE p.circle_id = $1
          AND (p.unlock_at IS NULL OR p.unlock_at <= now())
          AND (p.content_text IS NOT NULL OR p.title IS NOT NULL)
        ORDER BY p.created_at DESC
        LIMIT 40`,
      [body.circleId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      kind: String(r.post_kind || "memory"),
      title: String(r.title || ""),
      text: String(r.content_text || "").slice(0, 400),
      year: r.landmark_year ? String(r.landmark_year) : null,
      location: r.location_label ? String(r.location_label) : null,
      authorName: String(r.author_name),
      isVip: Boolean(r.is_senior_vip),
      extraData: (r.extra_data as Record<string, unknown>) || {},
      date: new Date(String(r.created_at)).toISOString().slice(0, 10),
    }));
  };

  // ---------------- 1. VOICE-TO-HEIRLOOM BOOK ----------------
  if (body.tool === "heirloom_book") {
    const archive = await loadTextArchive();
    const filtered = body.focusName?.trim()
      ? archive.filter((a) =>
          a.authorName.toLowerCase().includes(body.focusName!.trim().toLowerCase())
        )
      : archive;
    const sourceRows = (filtered.length > 0 ? filtered : archive).slice(0, 28);
    const defaultTitle =
      body.bookTitle?.trim() ||
      (body.focusName?.trim()
        ? `The Stories of ${body.focusName.trim()}`
        : `The ${circleName} Heirloom Book`);

    const aiRes = await runGeminiJson<{
      bookTitle: string;
      dedication: string;
      chapters: Array<{
        title: string;
        subtitle: string;
        narrative: string;
        pullQuote: string;
        contributors: string[];
      }>;
    }>({
      systemPrompt:
        "You are a warm, gifted family biographer compiling a printable heirloom keepsake book. Use ONLY the provided family posts. Never invent dates, events, or people. Return valid JSON with keys: bookTitle, dedication, chapters (array of 2-4 chapters with title, subtitle, narrative, pullQuote, contributors array).",
      userPrompt: JSON.stringify({
        bookTitle: defaultTitle,
        circleName,
        entries: sourceRows.map((e) => ({
          author: e.authorName,
          kind: e.kind,
          year: e.year,
          location: e.location,
          title: e.title,
          text: e.text,
          date: e.date,
        })),
      }),
      maxOutputTokens: 1600,
      fallbackFn: () => {
        const grouped: Record<string, typeof sourceRows> = {};
        for (const row of sourceRows) {
          const bucket =
            row.kind === "recipe"
              ? "From the Family Kitchen"
              : row.kind === "quote"
              ? "Words We Never Want to Forget"
              : row.location
              ? "Places on Our Map"
              : "Moments & Memories";
          if (!grouped[bucket]) grouped[bucket] = [];
          grouped[bucket].push(row);
        }
        const chapters = Object.entries(grouped).map(([title, rows]) => ({
          title,
          subtitle: `${rows.length} cherished ${rows.length === 1 ? "entry" : "entries"}`,
          narrative: rows
            .map((r) => `${r.authorName} (${r.year || r.date}): ${r.title ? `${r.title} — ` : ""}${r.text}`)
            .join("\n\n"),
          pullQuote: rows[0]?.text.slice(0, 140) || "Every small story becomes a family treasure.",
          contributors: Array.from(new Set(rows.map((r) => r.authorName))),
        }));
        return {
          bookTitle: defaultTitle,
          dedication: `Lovingly gathered from ${circleName}'s private Vault — to be shared across generations.`,
          chapters:
            chapters.length > 0
              ? chapters
              : [
                  {
                    title: "Chapter 1: Our Story Begins",
                    subtitle: "Ready for your first family memories",
                    narrative:
                      "Post a few stories, quotes, voice notes, or recipes in The Vault and re-run this tool anytime to watch this keepsake book grow!",
                    pullQuote: "The best time to save a family story is today.",
                    contributors: [user.displayName],
                  },
                ],
        };
      },
    });

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "heirloom_book",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    const ins = await query<{ id: string }>(
      `INSERT INTO ai_artifacts (circle_id, created_by, artifact_type, title, summary, payload)
       VALUES ($1,$2,'heirloom_book',$3,$4,$5::jsonb)
       RETURNING id`,
      [
        body.circleId,
        user.id,
        aiRes.data.bookTitle || defaultTitle,
        `${aiRes.data.chapters?.length || 1} chapters • ${sourceRows.length} source memories (${aiRes.mode})`,
        JSON.stringify({ ...aiRes.data, mode: aiRes.mode, note: aiRes.note }),
      ]
    );

    return NextResponse.json({
      ok: true,
      artifactId: ins.rows[0].id,
      mode: aiRes.mode,
      note: aiRes.note,
      data: aiRes.data,
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 2. MAGIC "FAMILY RADIO" EPISODE ----------------
  if (body.tool === "family_radio") {
    const [postClips, questClips] = await Promise.all([
      query(
        `SELECT p.id, p.title, p.content_text, p.audio_url, p.created_at, u.display_name AS author_name
           FROM posts_and_stories p JOIN users u ON u.id = p.author_id
          WHERE p.circle_id = $1 AND p.audio_url IS NOT NULL AND (p.unlock_at IS NULL OR p.unlock_at <= now())
          ORDER BY p.created_at DESC LIMIT 8`,
        [body.circleId]
      ),
      query(
        `SELECT qs.id, q.title, qs.payload->>'text' AS content_text, qs.payload->>'audioUrl' AS audio_url,
                qs.created_at, u.display_name AS author_name
           FROM quest_submissions qs
           JOIN quests q ON q.id = qs.quest_id
           JOIN users u ON u.id = qs.user_id
          WHERE q.circle_id = $1 AND qs.payload->>'audioUrl' IS NOT NULL
          ORDER BY qs.created_at DESC LIMIT 6`,
        [body.circleId]
      ),
    ]);

    const clips = [...postClips.rows, ...questClips.rows]
      .filter((c) => Boolean(c.audio_url))
      .slice(0, 10)
      .map((c) => ({
        id: String(c.id),
        title: String(c.title || "Family Voice Clip"),
        authorName: String(c.author_name),
        caption: String(c.content_text || "").slice(0, 160),
        audioUrl: String(c.audio_url),
        date: new Date(String(c.created_at)).toISOString().slice(0, 10),
      }));

    const epTitle = body.episodeTitle?.trim() || `${circleName} Radio — Highlights`;

    const aiRes = await runGeminiJson<{
      episodeTitle: string;
      introScript: string;
      outroScript: string;
      segues: Array<{ id: string; hostLine: string }>;
    }>({
      systemPrompt:
        "You are a warm, upbeat NPR-style family radio host introducing a short private playlist of family voice recordings. Write a short introScript, a cozy 1-sentence hostLine for each clip id, and an outroScript. Return JSON: { episodeTitle, introScript, outroScript, segues: [{ id, hostLine }] }.",
      userPrompt: JSON.stringify({ episodeTitle: epTitle, circleName, clips }),
      maxOutputTokens: 900,
      fallbackFn: () => ({
        episodeTitle: epTitle,
        introScript:
          clips.length > 0
            ? `Welcome back to ${circleName} Radio! Grab your coffee — we've stitched together ${clips.length} favorite voice notes straight from your private family Vault.`
            : `Welcome to ${circleName} Radio! Record a few voice notes in The Vault or on Quests, then re-run this generator to assemble your first car-ride episode.`,
        outroScript: `That's a wrap on this edition of ${circleName} Radio! Send a wave or drop a fresh voice clip to star in the next episode.`,
        segues: clips.map((c, idx) => ({
          id: c.id,
          hostLine:
            idx === 0
              ? `Kicking us off today is ${c.authorName} sharing "${c.title}".`
              : `Next up, let's hear from ${c.authorName} with "${c.title}".`,
        })),
      }),
    });

    const segueMap = new Map((aiRes.data.segues || []).map((s) => [s.id, s.hostLine]));
    const fullEpisode = {
      episodeTitle: aiRes.data.episodeTitle || epTitle,
      introScript: aiRes.data.introScript,
      outroScript: aiRes.data.outroScript,
      segments: clips.map((c) => ({
        ...c,
        hostLine: segueMap.get(c.id) || `Here's ${c.authorName} with "${c.title}".`,
      })),
      mode: aiRes.mode,
      note: aiRes.note,
    };

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "family_radio",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    const ins = await query<{ id: string }>(
      `INSERT INTO ai_artifacts (circle_id, created_by, artifact_type, title, summary, payload)
       VALUES ($1,$2,'family_radio',$3,$4,$5::jsonb)
       RETURNING id`,
      [
        body.circleId,
        user.id,
        fullEpisode.episodeTitle,
        `${clips.length} voice clips bundled (${aiRes.mode})`,
        JSON.stringify(fullEpisode),
      ]
    );

    return NextResponse.json({
      ok: true,
      artifactId: ins.rows[0].id,
      mode: aiRes.mode,
      note: aiRes.note,
      data: fullEpisode,
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 3. GRANDPARENT ZERO-TYPING VOICE CO-PILOT ----------------
  if (body.tool === "voice_copilot") {
    const rawText = (body.transcriptText || "").trim();
    const audioPart = await loadCircleAudioInline(body.circleId, body.audioUrl);
    if (!rawText && !audioPart) {
      return NextResponse.json(
        { error: "Record a short voice clip or type rough notes first!" },
        { status: 400 }
      );
    }

    const aiRes = await runGeminiJson<{
      postKind: "memory" | "quote" | "recipe";
      title: string;
      contentText: string;
      extraData: {
        prepTime?: string;
        servings?: string;
        ingredients?: string[];
        steps?: string[];
        speaker?: string;
        year?: string;
      };
      summaryNote: string;
    }>({
      systemPrompt:
        "You are a gentle family assistant turning a spoken audio clip or rough dictated notes into a cleanly formatted Vault post. Classify as 'recipe' (if ingredients/cooking instructions), 'quote' (if a funny/memorable quote), or 'memory' (story/update). Return JSON: { postKind, title, contentText, extraData: { prepTime, servings, ingredients, steps, speaker, year }, summaryNote }.",
      userPrompt: rawText
        ? `Organize these family notes into a clean Vault post:\n${rawText}`
        : "Listen to this family voice recording, transcribe it faithfully, and organize it into a clean Vault post (memory, quote, or recipe).",
      audioPart,
      maxOutputTokens: 900,
      fallbackFn: () => {
        const lower = rawText.toLowerCase();
        const looksRecipe =
          /(cup|cups|tbsp|tsp|oven|bake|stir|flour|sugar|ingredients|degrees|simmer)/.test(lower);
        const looksQuote =
          lower.length < 220 && /(said|"|“|funny|told me)/.test(lower);

        if (looksRecipe) {
          const lines = rawText
            .split(/[\r\n.]+/)
            .map((l) => l.trim())
            .filter(Boolean);
          const ingredients = lines.filter((l) =>
            /\d|cup|tsp|tbsp|egg|flour|sugar|butter|salt|milk|oil|oz/i.test(l)
          );
          const steps = lines.filter((l) => !ingredients.includes(l));
          return {
            postKind: "recipe" as const,
            title: lines[0]?.slice(0, 60) || "Family Kitchen Recipe",
            contentText: "Organized from voice/quick notes.",
            extraData: {
              ingredients: ingredients.length ? ingredients : lines,
              steps: steps.length ? steps : ["Mix ingredients gently and enjoy!"],
            },
            summaryNote: "Detected a Recipe from your notes! Review & edit before saving.",
          };
        }
        if (looksQuote) {
          return {
            postKind: "quote" as const,
            title: "Family Quote",
            contentText: rawText.replace(/^["“]|["”]$/g, ""),
            extraData: { speaker: user.displayName },
            summaryNote: "Detected a Quote Wall gem!",
          };
        }
        return {
          postKind: "memory" as const,
          title: rawText ? rawText.split(/[.!?]/)[0].slice(0, 56) : "Voice Memory Draft",
          contentText:
            rawText || "Add GEMINI_API_KEY in .env.local to auto-transcribe uploaded voice audio!",
          extraData: {},
          summaryNote: audioPart
            ? "Voice note ready! Live auto-transcription turns on once GEMINI_API_KEY is added."
            : "Cleaned up into a Vault Memory draft.",
        };
      },
    });

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "voice_copilot",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    return NextResponse.json({
      ok: true,
      mode: aiRes.mode,
      note: aiRes.note,
      draft: { ...aiRes.data, audioUrl: body.audioUrl || null },
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 4. REAL-MEMORY TRIVIA & CONNECTIONS GENERATOR ----------------
  if (body.tool === "family_game_gen") {
    const archive = await loadTextArchive();
    const isSparse = archive.length < 4;

    const aiRes = await runGeminiJson<{
      title: string;
      grounded: boolean;
      connections: Array<{
        theme: string;
        difficulty: 1 | 2 | 3 | 4;
        words: string[];
      }>;
      trivia: Array<{
        prompt: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>({
      systemPrompt:
        "You create custom family game packs grounded ONLY in the real Vault entries supplied (do NOT invent fake family facts). Produce JSON: { title, grounded, connections: 4 groups (each with theme, difficulty 1-4, words array of exactly 4 short uppercase words/names), trivia: 5 multiple choice questions (prompt, options[4], correctAnswer matching one option, explanation) }. If archive is sparse, mark grounded: false and use warm universal family-life clues alongside any real items available.",
      userPrompt: JSON.stringify({ circleName, entries: archive.slice(0, 28) }),
      maxOutputTokens: 1400,
      fallbackFn: () => {
        const authors = Array.from(new Set(archive.map((a) => a.authorName.split(" ")[0].toUpperCase())));
        const titles = archive
          .map((a) => a.title)
          .filter(Boolean)
          .slice(0, 4);
        const trivia = archive.slice(0, 5).map((a) => {
          const distractors = authors.length >= 2
            ? authors.filter((n) => n !== a.authorName.split(" ")[0].toUpperCase()).slice(0, 3)
            : ["Grandma", "Aunt", "Cousin"];
          const opts = [a.authorName, ...distractors.map((d) => d.charAt(0) + d.slice(1).toLowerCase())].slice(0, 4);
          while (opts.length < 4) opts.push(`Family Guest ${opts.length}`);
          return {
            prompt: `Who shared "${a.title || a.text.slice(0, 60)}" in ${circleName}?`,
            options: opts,
            correctAnswer: a.authorName,
            explanation: `${a.authorName} posted this on ${a.date}.`,
          };
        });
        while (trivia.length < 5) {
          trivia.push({
            prompt: `Which tab holds ${circleName}'s private photo archive?`,
            options: ["The Vault", "Map", "Games", "Circles"],
            correctAnswer: "The Vault",
            explanation: "The Vault keeps every memory, quote, recipe & capsule safely stored!",
          });
        }
        return {
          title: `${circleName} Edition Pack`,
          grounded: !isSparse,
          connections: [
            {
              theme: "Our Family Storytellers",
              difficulty: 1,
              words: [...authors, "HOME", "HEART", "FAMILY", "SMILE"].slice(0, 4),
            },
            {
              theme: "Memory Moments",
              difficulty: 2,
              words: [
                ...(titles.map((t) => t.split(" ")[0].toUpperCase().slice(0, 10))),
                "LAUGH", "PHOTO", "VOICE", "STORY",
              ].slice(0, 4),
            },
            {
              theme: "Sunday Table",
              difficulty: 3,
              words: ["RECIPE", "PANCAKE", "COFFEE", "PIE"],
            },
            {
              theme: "Family Quest Tabs",
              difficulty: 4,
              words: ["MAP", "QUESTS", "GAMES", "VAULT"],
            },
          ],
          trivia,
        };
      },
    });

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "family_game_gen",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    const ins = await query<{ id: string }>(
      `INSERT INTO ai_artifacts (circle_id, created_by, artifact_type, title, summary, payload)
       VALUES ($1,$2,'family_game',$3,$4,$5::jsonb)
       RETURNING id`,
      [
        body.circleId,
        user.id,
        aiRes.data.title || `${circleName} Custom Game Pack`,
        `${aiRes.data.trivia?.length || 5} trivia Qs + 4×4 Connections (${aiRes.mode})`,
        JSON.stringify({ ...aiRes.data, mode: aiRes.mode, note: aiRes.note }),
      ]
    );

    return NextResponse.json({
      ok: true,
      artifactId: ins.rows[0].id,
      mode: aiRes.mode,
      note: aiRes.note,
      data: aiRes.data,
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 5. AUTO-WRITTEN FAMILY GAZETTE EDITORIAL ----------------
  if (body.tool === "gazette_editorial") {
    const now = new Date();
    const monthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [statsRes, archive] = await Promise.all([
      query(
        `SELECT
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2) AS memories,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND cardinality(media_urls) > 0) AS photos,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND audio_url IS NOT NULL) AS voice_notes,
          (SELECT count(*)::int FROM posts_and_stories WHERE circle_id = $1 AND created_at >= $2 AND post_kind = 'recipe') AS recipes,
          (SELECT count(*)::int FROM family_waves WHERE circle_id = $1 AND created_at >= $2) AS waves,
          COALESCE((SELECT sum(amount)::int FROM xp_events WHERE circle_id = $1 AND created_at >= $2), 0) AS month_xp`,
        [body.circleId, monthStart]
      ),
      loadTextArchive(),
    ]);
    const st = statsRes.rows[0] || {};
    const recentHighlights = archive.slice(0, 12);

    const aiRes = await runGeminiJson<{
      headline: string;
      subhead: string;
      leadParagraph: string;
      bodyParagraphs: string[];
      closingToast: string;
    }>({
      systemPrompt:
        "You are the affectionate, witty editor of a private small-town family newspaper ('The Family Gazette'). Use ONLY the stats and highlights given. Return JSON: { headline, subhead, leadParagraph, bodyParagraphs (2-3 short lively paragraphs), closingToast }.",
      userPrompt: JSON.stringify({
        circleName,
        monthLabel,
        editorNote: body.editorNote || "",
        stats: st,
        highlights: recentHighlights.map((h) => ({
          author: h.authorName,
          kind: h.kind,
          title: h.title,
          text: h.text.slice(0, 140),
        })),
      }),
      maxOutputTokens: 1000,
      fallbackFn: () => ({
        headline: `${circleName} Keeps the Warmth Going in ${monthLabel}!`,
        subhead: `${Number(st.memories || 0)} memories, ${Number(st.photos || 0)} photos, and ${Number(st.month_xp || 0)} XP earned together`,
        leadParagraph: `Extra, extra! It's been another joyful chapter in ${circleName}. Between family waves (${Number(st.waves || 0)} sent!), shared stories, and quick daily puzzles, everyone pitched in to keep the family hearth glowing bright.`,
        bodyParagraphs: [
          recentHighlights.length > 0
            ? `Highlights from the Vault this month included contributions from ${Array.from(new Set(recentHighlights.map((h) => h.authorName.split(" ")[0]))).join(", ")} — with ${Number(st.voice_notes || 0)} voice note(s) and ${Number(st.recipes || 0)} recipe(s) saved for posterity.`
            : `This issue is just warming up! Drop a favorite photo, funny quote, or recipe into The Vault and re-print anytime.`,
          body.editorNote?.trim()
            ? `Editor's Note: ${body.editorNote.trim()}`
            : `Next month's challenge: try adding one 20-second voice memory and sealing a Time Capsule for next year!`,
        ],
        closingToast: `Here's to the stories we tell, the games we play, and the family we love. 💛`,
      }),
    });

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "gazette_editorial",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    const ins = await query<{ id: string }>(
      `INSERT INTO ai_artifacts (circle_id, created_by, artifact_type, title, summary, payload)
       VALUES ($1,$2,'gazette_editorial',$3,$4,$5::jsonb)
       RETURNING id`,
      [
        body.circleId,
        user.id,
        `${monthLabel} — ${aiRes.data.headline}`,
        aiRes.data.subhead,
        JSON.stringify({ ...aiRes.data, monthLabel, mode: aiRes.mode, note: aiRes.note }),
      ]
    );

    return NextResponse.json({
      ok: true,
      artifactId: ins.rows[0].id,
      mode: aiRes.mode,
      note: aiRes.note,
      data: { ...aiRes.data, monthLabel },
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 6. SMART RECIPE SCALER & ASK YOUR VAULT ----------------
  if (body.tool === "vault_assistant") {
    if (body.subMode === "scale_recipe") {
      if (!body.recipePostId) {
        return NextResponse.json({ error: "Select a recipe first." }, { status: 400 });
      }
      const rRes = await query(
        "SELECT title, extra_data FROM posts_and_stories WHERE id = $1 AND circle_id = $2 LIMIT 1",
        [body.recipePostId, body.circleId]
      );
      const rec = rRes.rows[0];
      if (!rec) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });

      const factor = body.multiplier || 2;
      const ed = (rec.extra_data as { ingredients?: string[]; servings?: string; prepTime?: string } | null) || {};
      const ingredients = Array.isArray(ed.ingredients) ? ed.ingredients : [];
      const scaledIngredients = scaleRecipeIngredientsLocally(ingredients, factor);

      const tips: string[] = [];
      if (factor > 1.5) {
        tips.push("Use a slightly larger pan or split across two pans so heat circulates evenly.");
        tips.push("Seasoning tip: start salt/garlic/cayenne at ~75% of the multiplied amount and taste!");
      } else if (factor < 1) {
        tips.push("Check baked dishes 5–10 minutes early since smaller batches cook faster.");
      }

      await recordAiUsage({
        userId: user.id,
        circleId: body.circleId,
        feature: "recipe_scaler",
        model: "local-math-engine",
        mode: "local",
        promptTokens: 0,
        outputTokens: 0,
      });

      return NextResponse.json({
        ok: true,
        mode: "local",
        subMode: "scale_recipe",
        title: String(rec.title || "Family Recipe"),
        multiplier: factor,
        originalServings: ed.servings || null,
        scaledIngredients,
        tips,
        budget: await getAiBudgetStatus(user.id),
      });
    }

    // ask_vault
    const question = (body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "Ask a question about your Vault first!" }, { status: 400 });
    }
    const archive = await loadTextArchive();
    const keywords = question
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !["what", "that", "with", "from", "this", "have", "about", "when", "were", "does"].includes(w));

    const matched = archive
      .map((item) => {
        const hay = `${item.title} ${item.text} ${item.authorName} ${item.location || ""} ${JSON.stringify(item.extraData)}`.toLowerCase();
        const hits = keywords.filter((k) => hay.includes(k)).length;
        return { item, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 6)
      .map((x) => x.item);

    const contextRows = matched.length > 0 ? matched : archive.slice(0, 6);

    const aiRes = await runGeminiJson<{
      answer: string;
      citations: Array<{ postId: string; title: string; authorName: string; snippet: string; date: string }>;
    }>({
      systemPrompt:
        "You answer questions strictly using the supplied private family Vault records. If the answer isn't there, say so warmly and suggest posting it! Return JSON: { answer, citations: [{ postId, title, authorName, snippet, date }] }.",
      userPrompt: JSON.stringify({ question, records: contextRows }),
      maxOutputTokens: 700,
      fallbackFn: () => ({
        answer:
          matched.length > 0
            ? `I found ${matched.length} matching ${matched.length === 1 ? "memory" : "memories"} in ${circleName}: "${matched[0].title || matched[0].text.slice(0, 80)}" shared by ${matched[0].authorName} on ${matched[0].date}.`
            : `I couldn't find an exact match for "${question}" in your unlocked Vault yet — try asking with a different keyword or add that story!`,
        citations: matched.map((m) => ({
          postId: m.id,
          title: m.title || "Vault Entry",
          authorName: m.authorName,
          snippet: m.text.slice(0, 120),
          date: m.date,
        })),
      }),
    });

    await recordAiUsage({
      userId: user.id,
      circleId: body.circleId,
      feature: "ask_vault",
      model: aiRes.model,
      mode: aiRes.mode,
      promptTokens: aiRes.promptTokens,
      outputTokens: aiRes.outputTokens,
    });

    return NextResponse.json({
      ok: true,
      mode: aiRes.mode,
      note: aiRes.note,
      subMode: "ask_vault",
      data: aiRes.data,
      budget: await getAiBudgetStatus(user.id),
    });
  }

  // ---------------- 7. TIME-CAPSULE INTERVIEWER ----------------
  const membersRes = await query(
    `SELECT u.id, u.display_name, u.is_senior_vip, cm.relationship_label,
            (SELECT string_agg(COALESCE(p.title, left(p.content_text, 40)), ' | ')
               FROM (SELECT title, content_text FROM posts_and_stories WHERE circle_id = $1 AND author_id = u.id ORDER BY created_at DESC LIMIT 4) p
            ) AS recent_topics
       FROM circle_memberships cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.circle_id = $1
      ORDER BY u.display_name ASC`,
    [body.circleId]
  );

  const selectedMembers =
    body.memberIds && body.memberIds.length > 0
      ? membersRes.rows.filter((m) => body.memberIds!.includes(String(m.id)))
      : membersRes.rows;

  const fallbackAngles = [
    "Tell a 30-second story about the funniest moment from this year.",
    "What is one tiny everyday thing you hope they never stop loving?",
    "Share one piece of honest, warm life advice in two sentences.",
    "Describe a favorite family tradition you want carried into the future.",
    "Record a quick audio cheer or song lyric just for them to hear someday!",
    "What surprised you most or made you proudest this season?",
  ];

  const aiRes = await runGeminiJson<{
    occasion: string;
    prompts: Array<{
      userId: string;
      displayName: string;
      title: string;
      question: string;
      whyThisPerson: string;
    }>;
  }>({
    systemPrompt:
      "You are designing a rich, non-overlapping family Time Capsule interview. For each family member, create 1 unique, heartfelt question tailored to their relationship and recent topics so no two relatives repeat the same answer. Return JSON: { occasion, prompts: [{ userId, displayName, title, question, whyThisPerson }] }.",
    userPrompt: JSON.stringify({
      occasion: body.occasion,
      unlockDate: body.unlockDate || null,
      members: selectedMembers.map((m) => ({
        userId: String(m.id),
        displayName: String(m.display_name),
        relationship: String(m.relationship_label),
        isVip: Boolean(m.is_senior_vip),
        recentTopics: m.recent_topics ? String(m.recent_topics) : "none yet",
      })),
    }),
    maxOutputTokens: 1100,
    fallbackFn: () => ({
      occasion: body.occasion,
      prompts: selectedMembers.map((m, idx) => ({
        userId: String(m.id),
        displayName: String(m.display_name),
        title: `${body.occasion} — ${String(m.display_name).split(" ")[0]}'s Question`,
        question: fallbackAngles[idx % fallbackAngles.length],
        whyThisPerson: Boolean(m.is_senior_vip)
          ? "VIP wisdom angle so younger generations treasure their voice."
          : `Tailored for ${String(m.relationship_label)} so every capsule entry feels unique.`,
      })),
    }),
  });

  await recordAiUsage({
    userId: user.id,
    circleId: body.circleId,
    feature: "capsule_interviewer",
    model: aiRes.model,
    mode: aiRes.mode,
    promptTokens: aiRes.promptTokens,
    outputTokens: aiRes.outputTokens,
  });

  const ins = await query<{ id: string }>(
    `INSERT INTO ai_artifacts (circle_id, created_by, artifact_type, title, summary, payload)
     VALUES ($1,$2,'capsule_interviews',$3,$4,$5::jsonb)
     RETURNING id`,
    [
      body.circleId,
      user.id,
      `Interview Pack: ${body.occasion}`,
      `${aiRes.data.prompts?.length || 0} unique member questions (${aiRes.mode})`,
      JSON.stringify({ ...aiRes.data, unlockDate: body.unlockDate || null, mode: aiRes.mode, note: aiRes.note }),
    ]
  );

  return NextResponse.json({
    ok: true,
    artifactId: ins.rows[0].id,
    mode: aiRes.mode,
    note: aiRes.note,
    data: aiRes.data,
    budget: await getAiBudgetStatus(user.id),
  });
}
