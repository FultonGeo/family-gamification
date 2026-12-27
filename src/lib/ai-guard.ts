import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserFromRequest } from "./auth";
import { query } from "./db";
import type { UserProfile } from "./types";

// Conservative Gemini 2.5 Flash pricing (USD per token)
const INPUT_COST_PER_TOKEN = 0.0000003;
const OUTPUT_COST_PER_TOKEN = 0.0000025;

export function getAiOwnerEmails(): string[] {
  const raw = process.env.AI_OWNER_EMAILS || "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAiOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAiOwnerEmails().includes(email.trim().toLowerCase());
}

export function getAiLimits() {
  const maxDailyRuns = Math.max(1, Number(process.env.AI_MAX_DAILY_RUNS || 15));
  const maxMonthlyRuns = Math.max(1, Number(process.env.AI_MAX_MONTHLY_RUNS || 120));
  const monthlyBudgetUsd = Math.max(0.05, Number(process.env.AI_MONTHLY_BUDGET_USD || 2.0));
  const modelName = (process.env.AI_MODEL || "gemini-3.5-flash-lite").trim();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  return { maxDailyRuns, maxMonthlyRuns, monthlyBudgetUsd, modelName, geminiConfigured };
}

export interface AiBudgetStatus {
  dailyRuns: number;
  monthlyRuns: number;
  monthlySpendUsd: number;
  maxDailyRuns: number;
  maxMonthlyRuns: number;
  monthlyBudgetUsd: number;
  modelName: string;
  geminiConfigured: boolean;
  canRunGemini: boolean;
  blockedReason: string | null;
}

export async function getAiBudgetStatus(userId: string): Promise<AiBudgetStatus> {
  const limits = getAiLimits();
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  let dailyRuns = 0;
  let monthlyRuns = 0;
  let monthlySpendUsd = 0;

  try {
    const res = await query<{
      daily_runs: number;
      monthly_runs: number;
      monthly_spend: string;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE mode = 'gemini' AND created_at >= $2)::int AS daily_runs,
        COUNT(*) FILTER (WHERE mode = 'gemini' AND created_at >= $3)::int AS monthly_runs,
        COALESCE(SUM(estimated_cost_usd) FILTER (WHERE mode = 'gemini' AND created_at >= $3), 0)::text AS monthly_spend
       FROM ai_usage_log
       WHERE user_id = $1`,
      [userId, dayStart, monthStart]
    );
    dailyRuns = Number(res.rows[0]?.daily_runs || 0);
    monthlyRuns = Number(res.rows[0]?.monthly_runs || 0);
    monthlySpendUsd = Number(res.rows[0]?.monthly_spend || 0);
  } catch {
    // Table may not exist yet before db:setup
  }

  let blockedReason: string | null = null;
  if (limits.geminiConfigured) {
    if (dailyRuns >= limits.maxDailyRuns) {
      blockedReason = `Daily AI limit reached (${dailyRuns}/${limits.maxDailyRuns}). Resets at midnight UTC.`;
    } else if (monthlyRuns >= limits.maxMonthlyRuns) {
      blockedReason = `Monthly AI run limit reached (${monthlyRuns}/${limits.maxMonthlyRuns}).`;
    } else if (monthlySpendUsd >= limits.monthlyBudgetUsd) {
      blockedReason = `Monthly AI spend cap reached ($${monthlySpendUsd.toFixed(4)} / $${limits.monthlyBudgetUsd.toFixed(2)}).`;
    }
  }

  return {
    dailyRuns,
    monthlyRuns,
    monthlySpendUsd,
    ...limits,
    canRunGemini: limits.geminiConfigured && !blockedReason,
    blockedReason,
  };
}

export function estimateGeminiCostUsd(promptTokens: number, outputTokens: number): number {
  return Number(
    (
      Math.max(0, promptTokens) * INPUT_COST_PER_TOKEN +
      Math.max(0, outputTokens) * OUTPUT_COST_PER_TOKEN
    ).toFixed(6)
  );
}

export async function recordAiUsage(params: {
  userId: string;
  circleId: string | null;
  feature: string;
  model: string;
  mode: "gemini" | "local";
  promptTokens: number;
  outputTokens: number;
}): Promise<number> {
  const estimatedCostUsd =
    params.mode === "gemini"
      ? estimateGeminiCostUsd(params.promptTokens, params.outputTokens)
      : 0;
  try {
    await query(
      `INSERT INTO ai_usage_log (
         user_id, circle_id, feature, model, mode, prompt_tokens, output_tokens, estimated_cost_usd
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        params.userId,
        params.circleId,
        params.feature,
        params.model,
        params.mode,
        Math.max(0, Math.round(params.promptTokens)),
        Math.max(0, Math.round(params.outputTokens)),
        estimatedCostUsd,
      ]
    );
  } catch (err) {
    console.warn("recordAiUsage warning:", err);
  }
  return estimatedCostUsd;
}

export async function assertAiOwnerAndBudget(
  req: NextRequest
): Promise<
  | { ok: true; user: UserProfile; budget: AiBudgetStatus }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Please sign in first." }, { status: 401 }),
    };
  }
  if (!isAiOwnerEmail(user.email)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "AI Studio is restricted to the app owner." },
        { status: 403 }
      ),
    };
  }
  const budget = await getAiBudgetStatus(user.id);
  if (budget.geminiConfigured && budget.blockedReason) {
    return {
      ok: false,
      response: NextResponse.json({ error: budget.blockedReason, budget }, { status: 429 }),
    };
  }
  return { ok: true, user, budget };
}
