import { getAiLimits } from "./ai-guard";

const MAX_PROMPT_CHARS = 14000;
const MAX_OUTPUT_TOKENS = 1800;

export interface AudioInlinePart {
  mimeType: string;
  base64Data: string;
}

export interface RunGeminiResult<T> {
  data: T;
  mode: "gemini" | "local";
  model: string;
  promptTokens: number;
  outputTokens: number;
  note?: string;
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }
  return trimmed;
}

/**
 * Privacy-first, budget-capped Gemini JSON caller.
 * - NEVER accepts or sends image URLs or photo buffers (baby photos stay private!).
 * - Caps prompt length (14k chars) and output tokens (1,800) to avoid runaway cost.
 * - Falls back cleanly to a deterministic $0 local engine if GEMINI_API_KEY isn't set yet
 *   or if a transient API error occurs, so every AI Studio tool works right away!
 */
export async function runGeminiJson<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  audioPart?: AudioInlinePart | null;
  maxOutputTokens?: number;
  temperature?: number;
  allowGemini?: boolean;
  fallbackFn: () => T;
}): Promise<RunGeminiResult<T>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const { modelName } = getAiLimits();

  if (!apiKey || params.allowGemini === false) {
    return {
      data: params.fallbackFn(),
      mode: "local",
      model: "local-smart-engine",
      promptTokens: 0,
      outputTokens: 0,
      note: !apiKey
        ? "Running in Free Local Preview mode ($0.00). Add GEMINI_API_KEY in .env.local to unlock live Gemini Flash."
        : undefined,
    };
  }

  const clampedPrompt = params.userPrompt.slice(0, MAX_PROMPT_CHARS);
  const clampedOutTokens = Math.min(
    MAX_OUTPUT_TOKENS,
    Math.max(128, Math.round(params.maxOutputTokens || 1200))
  );

  const parts: Array<Record<string, unknown>> = [{ text: clampedPrompt }];
  if (params.audioPart && params.audioPart.base64Data) {
    // Only allow audio MIME types — never images!
    const cleanMime = params.audioPart.mimeType.split(";")[0].trim().toLowerCase();
    if (cleanMime.startsWith("audio/")) {
      parts.push({
        inline_data: {
          mime_type: cleanMime,
          data: params.audioPart.base64Data,
        },
      });
    }
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          maxOutputTokens: clampedOutTokens,
          temperature: params.temperature ?? 0.5,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn(`Gemini API status ${res.status}:`, errBody.slice(0, 300));
      return {
        data: params.fallbackFn(),
        mode: "local",
        model: "local-smart-engine",
        promptTokens: 0,
        outputTokens: 0,
        note: `Gemini API returned ${res.status} — showed instant free local draft instead.`,
      };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };

    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(stripMarkdownFences(rawText)) as T;
    return {
      data: parsed,
      mode: "gemini",
      model: modelName,
      promptTokens: Number(json.usageMetadata?.promptTokenCount || 0),
      outputTokens: Number(json.usageMetadata?.candidatesTokenCount || 0),
    };
  } catch (err) {
    console.warn("Gemini call failed, using local fallback:", err);
    return {
      data: params.fallbackFn(),
      mode: "local",
      model: "local-smart-engine",
      promptTokens: 0,
      outputTokens: 0,
      note: "Gemini was temporarily unreachable — showed free local draft instead.",
    };
  }
}

function formatQuantity(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  const niceFracs: Array<[number, string]> = [
    [0.125, "1/8"],
    [0.25, "1/4"],
    [0.33, "1/3"],
    [0.5, "1/2"],
    [0.67, "2/3"],
    [0.75, "3/4"],
  ];
  for (const [val, sym] of niceFracs) {
    if (Math.abs(frac - val) < 0.04) {
      return whole > 0 ? `${whole} ${sym}` : sym;
    }
  }
  if (Math.abs(frac) < 0.03) return String(whole);
  return String(Math.round(rounded * 10) / 10);
}

/**
 * Instant, $0.00 deterministic recipe ingredient scaler.
 * Handles mixed numbers ("1 1/2 cups"), fractions ("3/4 tsp"), decimals ("2.5 oz"),
 * and ranges ("2-3 cloves").
 */
export function scaleRecipeIngredientsLocally(
  ingredients: string[],
  factor: number
): string[] {
  const mixedRe = /^(\s*)(\d+)\s+(\d+)\/(\d+)(.*)$/;
  const fracRe = /^(\s*)(\d+)\/(\d+)(.*)$/;
  const rangeRe = /^(\s*)(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)(.*)$/;
  const numRe = /^(\s*)(\d+(?:\.\d+)?)(.*)$/;

  return ingredients.map((line) => {
    const m = mixedRe.exec(line);
    if (m) {
      const val = Number(m[2]) + Number(m[3]) / Number(m[4]);
      return `${m[1]}${formatQuantity(val * factor)}${m[5]}`;
    }
    const f = fracRe.exec(line);
    if (f) {
      const val = Number(f[2]) / Number(f[3]);
      return `${f[1]}${formatQuantity(val * factor)}${f[4]}`;
    }
    const r = rangeRe.exec(line);
    if (r) {
      const a = Number(r[2]) * factor;
      const b = Number(r[3]) * factor;
      return `${r[1]}${formatQuantity(a)}-${formatQuantity(b)}${r[4]}`;
    }
    const n = numRe.exec(line);
    if (n) {
      const val = Number(n[2]) * factor;
      return `${n[1]}${formatQuantity(val)}${n[3]}`;
    }
    return line;
  });
}
