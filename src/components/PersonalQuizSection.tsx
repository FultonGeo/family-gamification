"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, X, Trophy, Sparkles } from "lucide-react";
import { useApp } from "./AppContext";
import { UserAvatar } from "./UserAvatar";
import { InfoTip } from "./InfoTip";
import type { AvatarConfig } from "@/lib/types";

interface FamilyQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex?: number;
}

interface FamilyQuiz {
  id: string;
  title: string;
  description: string | null;
  creatorId: string;
  creatorName: string;
  creatorAvatarUrl: string | null;
  creatorAvatarConfig: AvatarConfig | null;
  questionCount: number;
  attemptCount: number;
  myScore: number | null;
  myTotal: number | null;
  questions: FamilyQuizQuestion[];
}

export function PersonalQuizSection({ circleId }: { circleId: string }) {
  const { user, showToast, refreshSession } = useApp();
  const [quizzes, setQuizzes] = useState<FamilyQuiz[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [draftQs, setDraftQs] = useState([
    { prompt: "", options: ["", "", ""], correctIndex: 0 },
    { prompt: "", options: ["", "", ""], correctIndex: 0 },
    { prompt: "", options: ["", "", ""], correctIndex: 0 },
  ]);
  const [saving, setSaving] = useState(false);

  // Player state
  const [activeQuiz, setActiveQuiz] = useState<FamilyQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  const loadQuizzes = useCallback(async () => {
    const res = await fetch(`/api/quizzes?circleId=${encodeURIComponent(circleId)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setQuizzes(data.quizzes || []);
    }
  }, [circleId]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const createQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftQs
      .map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: q.correctIndex,
      }))
      .filter((q) => q.prompt.length >= 3 && q.options.length >= 2);
    if (!title.trim() || cleaned.length < 2) {
      showToast("Add a title and at least 2 complete questions!");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circleId, title: title.trim(), questions: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create quiz");
      showToast(`Quiz published! +${data.xp?.awarded || 40} XP`);
      setBuilderOpen(false);
      setTitle("");
      setDraftQs([
        { prompt: "", options: ["", "", ""], correctIndex: 0 },
        { prompt: "", options: ["", "", ""], correctIndex: 0 },
        { prompt: "", options: ["", "", ""], correctIndex: 0 },
      ]);
      await loadQuizzes();
      await refreshSession();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create quiz");
    } finally {
      setSaving(false);
    }
  };

  const submitQuiz = async () => {
    if (!activeQuiz) return;
    const res = await fetch(`/api/quizzes/${activeQuiz.id}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not score quiz");
      return;
    }
    setResult({ score: data.score, total: data.total });
    showToast(`Scored ${data.score}/${data.total}! +${data.xp?.awarded || 30} XP`);
    await loadQuizzes();
    await refreshSession();
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[#231F1D] flex items-center gap-1.5">
            <Sparkles className="w-5 h-5 text-[#C2410C]" />
            &ldquo;How Well Do You Know Me?&rdquo;
            <InfoTip
              title="How Family Quizzes Work"
              summary="Create a fun 3-question quiz about yourself (favorite food, childhood pet, dream trip) and see which family member knows you best!"
            />
          </h2>
          <p className="text-xs text-[#5C5550]">
            Build a custom quiz about yourself for the family to guess!
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen(true)}
          className="min-h-[42px] px-3.5 rounded-xl bg-[#C2410C] text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Build Quiz
        </button>
      </div>

      {quizzes.length === 0 ? (
        <div className="fqh-card p-4 text-sm text-[#5C5550] text-center">
          Be the first to build a quick 3-question quiz about yourself — earn +40 XP!
        </div>
      ) : (
        <div className="space-y-2.5">
          {quizzes.map((qz) => (
            <button
              key={qz.id}
              type="button"
              onClick={() => {
                setActiveQuiz(qz);
                setAnswers({});
                setResult(null);
              }}
              className="w-full text-left fqh-card p-4 flex items-center justify-between gap-3 hover:border-[#C2410C] transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  displayName={qz.creatorName}
                  avatarUrl={qz.creatorAvatarUrl}
                  avatarConfig={qz.creatorAvatarConfig}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="font-extrabold text-sm text-[#231F1D] truncate">{qz.title}</p>
                  <p className="text-xs text-[#5C5550]">
                    By {qz.creatorName.split(" ")[0]} • {qz.questionCount} Qs • {qz.attemptCount}{" "}
                    {qz.attemptCount === 1 ? "play" : "plays"}
                  </p>
                </div>
              </div>
              <span className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-[#FFFBEB] text-[#78350F] border border-[#F59E0B]/40 shrink-0">
                {qz.myScore !== null ? `${qz.myScore}/${qz.myTotal}` : "Play →"}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Quiz Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-[130] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={createQuiz}
            className="bg-white text-[#231F1D] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border-2 border-[#E6DDD0] safe-pb"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold">Build a Family Quiz</h3>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g., How well do you know ${user?.displayName.split(" ")[0] || "me"}?`}
              className="w-full rounded-xl border border-[#E6DDD0] bg-[#FBF9F5] p-3"
            />
            {draftQs.map((q, qi) => (
              <div key={qi} className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-2">
                <p className="text-xs font-extrabold uppercase text-[#9A3412]">Question {qi + 1}</p>
                <input
                  type="text"
                  value={q.prompt}
                  onChange={(e) => {
                    const next = [...draftQs];
                    next[qi] = { ...next[qi], prompt: e.target.value };
                    setDraftQs(next);
                  }}
                  placeholder="e.g., What is my go-to ice cream flavor?"
                  className="w-full rounded-xl border border-[#E6DDD0] bg-white p-2.5 text-sm"
                />
                {q.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${qi}`}
                      checked={q.correctIndex === oi}
                      onChange={() => {
                        const next = [...draftQs];
                        next[qi] = { ...next[qi], correctIndex: oi };
                        setDraftQs(next);
                      }}
                      className="w-4 h-4 accent-[#1E6B52]"
                      aria-label={`Mark option ${oi + 1} as correct`}
                    />
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...draftQs];
                        const opts = [...next[qi].options];
                        opts[oi] = e.target.value;
                        next[qi] = { ...next[qi], options: opts };
                        setDraftQs(next);
                      }}
                      placeholder={`Option ${oi + 1} ${q.correctIndex === oi ? "(Correct ✓)" : ""}`}
                      className="flex-1 rounded-xl border border-[#E6DDD0] bg-white p-2 text-sm"
                    />
                  </div>
                ))}
              </div>
            ))}
            <button
              type="submit"
              disabled={saving}
              className="tap-target w-full rounded-2xl bg-[#C2410C] text-white font-extrabold py-3 disabled:opacity-50"
            >
              {saving ? "Publishing..." : "Publish Family Quiz (+40 XP)"}
            </button>
          </form>
        </div>
      )}

      {/* Quiz Player Modal */}
      {activeQuiz && (
        <div className="fixed inset-0 z-[130] bg-[#231F1D]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-[#231F1D] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border-2 border-[#E6DDD0] safe-pb">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-extrabold truncate">{activeQuiz.title}</h3>
              <button
                type="button"
                onClick={() => setActiveQuiz(null)}
                className="w-9 h-9 rounded-full bg-[#F3EDE2] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {result ? (
              <div className="rounded-2xl bg-[#231F1D] text-white p-6 text-center space-y-2">
                <Trophy className="w-10 h-10 text-[#FCD34D] mx-auto" />
                <h4 className="text-2xl font-extrabold">
                  {result.score} / {result.total}
                </h4>
                <p className="text-sm text-[#D6CEC8]">
                  Thanks for playing {activeQuiz.creatorName.split(" ")[0]}&apos;s quiz!
                </p>
              </div>
            ) : (
              <>
                {activeQuiz.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-2xl bg-[#FBF9F5] border border-[#E6DDD0] p-3.5 space-y-2">
                    <p className="font-bold text-sm">
                      Q{idx + 1}: {q.prompt}
                    </p>
                    <div className="grid gap-1.5">
                      {q.options.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          disabled={activeQuiz.myScore !== null}
                          onClick={() => setAnswers((p) => ({ ...p, [q.id]: oi }))}
                          className={`min-h-[42px] rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold ${
                            answers[q.id] === oi
                              ? "bg-[#231F1D] text-white border-[#231F1D]"
                              : "bg-white border-[#E6DDD0] text-[#231F1D]"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {activeQuiz.myScore === null && activeQuiz.creatorId !== user?.id && (
                  <button
                    type="button"
                    disabled={Object.keys(answers).length < activeQuiz.questions.length}
                    onClick={submitQuiz}
                    className="tap-target w-full rounded-2xl bg-[#1E6B52] text-white font-extrabold py-3 disabled:opacity-50"
                  >
                    Submit Answers
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
