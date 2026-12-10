import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { requestAiCoach } from '../firebase/aiCoach';
import { DEFAULT_COACH_QUESTIONS } from '../engine/coachClient';
import { executeCoachInteraction } from '../engine/sparkCoach';
import {
  Sparkles,
  MessageCircle,
  Send,
  Compass,
  CheckCircle2,
  Lightbulb,
  Info,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';

export function AiCoachSection({
  currentUser,
  isDemoMode = true,
  hasCompletedSessions = false,
  sessions = [],
  getLevelFn = () => 1,
  sessionsSignature = '0',
  dateRange = '7d',
  deterministicInsights = [],
  isCoachBackendConfigured = import.meta.env.VITE_AI_COACH_ENABLED === 'true'
}) {
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [coachData, setCoachData] = useState(null);
  const [question, setQuestion] = useState('');
  const [activePrompt, setActivePrompt] = useState('');
  const responseCacheRef = useRef(new Map());

  const isBackendUnavailable = isDemoMode || Boolean(currentUser?.isDemo);

  // Clear temporary in-memory coach responses when switching accounts or signing out
  useEffect(() => {
    responseCacheRef.current.clear();
    setCoachData(null);
    setErrorState(null);
    setQuestion('');
    setActivePrompt('');
  }, [currentUser?.uid]);

  // Clear stale error/prompt when changing dateRange
  useEffect(() => {
    setErrorState(null);
    const cacheKey = `${currentUser?.uid || ''}:insights:${dateRange}:${sessionsSignature}`;
    const cached = responseCacheRef.current.get(cacheKey);
    if (cached) {
      setCoachData(cached);
      setActivePrompt('');
    }
  }, [dateRange, sessionsSignature, currentUser?.uid]);

  const runCoachRequest = async (mode, queryText = '', { bypassCache = false } = {}) => {
    const cacheKey = `${currentUser?.uid || ''}:${mode}:${dateRange}:${sessionsSignature}:${
      mode === 'ask' ? queryText.trim().toLowerCase() : ''
    }`;

    if (!bypassCache && responseCacheRef.current.has(cacheKey)) {
      setErrorState(null);
      setActivePrompt(mode === 'ask' ? queryText : '');
      setCoachData(responseCacheRef.current.get(cacheKey));
      return;
    }

    setLoading(true);
    setErrorState(null);
    if (mode === 'ask') {
      setActivePrompt(queryText);
    } else {
      setActivePrompt('');
    }

    // In Firebase Spark / non-backend mode, answer strictly from local saved session aggregates
    try {
      const res = await executeCoachInteraction({
        mode,
        question: queryText,
        sessions,
        dateRange,
        getLevelFn,
        isCoachBackendConfigured,
        currentUser,
        remoteRequester: requestAiCoach
      });
      responseCacheRef.current.set(cacheKey, res);
      setCoachData(res);
    } catch (err) {
      setErrorState({
        code: err?.code || 'error',
        message:
          err?.message ||
          'Unable to reach Luma AI Coach right now. Existing analytics remain available.'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    const cleaned = question.trim();
    if (cleaned.length < 3 || loading) return;
    runCoachRequest('ask', cleaned);
  };

  const suggestedChips =
    coachData?.suggestedQuestions?.length > 0
      ? coachData.suggestedQuestions
      : DEFAULT_COACH_QUESTIONS;

  return (
    <section
      aria-label="Luma AI Coach"
      className="space-y-6"
    >
      {/* Coach Intro Card */}
      <div className="bg-luma-lavender-soft/65 rounded-3xl border border-luma-lavender p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-luma-sm">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-luma-green">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Luma AI Coach · Advisory MVP</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-luma-navy">
            Supportive Practice Reflections &amp; Recommendations
          </h2>
          <p className="text-xs sm:text-sm text-luma-navy-muted leading-relaxed">
            Ask plain-language questions or generate a summary grounded strictly in your saved session metrics. Suggestions are advisory only and never alter adaptive levels or diagnose clinical conditions.
          </p>
        </div>

        {!isBackendUnavailable && hasCompletedSessions && (
          <Button
            type="button"
            variant="primary"
            size="md"
            icon={coachData ? RefreshCw : Sparkles}
            disabled={loading}
            onClick={() => runCoachRequest('insights', '', { bypassCache: Boolean(coachData) })}
          >
            {loading && !activePrompt ? 'Analyzing...' : 'Generate Coach Insights'}
          </Button>
        )}
      </div>

      {/* Honest Demo Mode / Unavailable State */}
      {isBackendUnavailable && (
        <div
          role="status"
          className="bg-white rounded-3xl border border-luma-border p-6 sm:p-8 space-y-3 shadow-luma-sm"
        >
          <div className="flex items-center gap-2.5 text-luma-navy">
            <span className="w-9 h-9 rounded-2xl bg-luma-peach-soft text-luma-coral flex items-center justify-center flex-shrink-0">
              <Info className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-lg font-bold text-luma-navy">
                AI Coach Unavailable in Local Demo Mode
              </h3>
              <p className="text-xs text-luma-navy-soft">
                Requires Firebase Authentication, Cloud Functions, and a server-side OpenAI API key
              </p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-luma-navy-muted leading-relaxed">
            To protect API credentials and user privacy, Luma never runs AI API calls directly from the browser or invents fake AI summaries offline. Natural-language <strong>Ask Luma Q&amp;A</strong> and <strong>AI-generated narrative reflections</strong> are disabled without a secure backend. All 8 practice games, adaptive levels, rule-based Practice Insights, charts, and PDF exports remain fully active in the Overview tab.
          </p>
        </div>
      )}

      {/* Honest Spark / Unconfigured Server Backend Notice */}
      {!isBackendUnavailable && !isCoachBackendConfigured && (
        <div
          role="status"
          className="bg-luma-cream-warm rounded-3xl border border-luma-border p-5 sm:p-6 space-y-2 shadow-luma-sm"
        >
          <div className="flex items-center gap-2.5 text-luma-navy">
            <span className="w-8 h-8 rounded-2xl bg-luma-peach-soft text-luma-coral flex items-center justify-center flex-shrink-0">
              <Info className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-luma-navy">
                Generative AI Unavailable on Firebase Spark (Rule-Based Mode Active)
              </h3>
              <p className="text-xs text-luma-navy-soft">
                Live OpenAI summaries &amp; free-form AI chat require a secure server backend; Rule-Based (Non-AI) insights run locally at $0
              </p>
            </div>
          </div>
          <p className="text-xs text-luma-navy-muted leading-relaxed">
            On Firebase Spark without a deployed server endpoint, live generative AI remains disabled so API secrets are never exposed in browser code. <strong>Generate Coach Insights</strong> and <strong>Ask Luma</strong> below compute transparent <strong>Rule-Based (Non-AI)</strong> answers directly from your actual saved Firestore session metrics.
          </p>
        </div>
      )}

      {/* Deterministic Rule-Based Summary (Explicitly Non-AI) */}
      {deterministicInsights.length > 0 && (
        <div className="bg-white rounded-3xl border border-luma-border p-6 shadow-luma-sm space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-luma-navy">
                Rule-Based Practice Summary (Non-AI)
              </h3>
              <p className="text-xs text-luma-navy-soft">
                Deterministic calculations directly from your actual saved sessions—no AI model or mock data
              </p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-luma-sage-soft text-luma-green">
              100% Local &amp; Free
            </span>
          </div>
          <ul className="space-y-2">
            {deterministicInsights.map((line, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs sm:text-sm text-luma-navy bg-luma-cream rounded-2xl px-3.5 py-2 border border-luma-border/70"
              >
                <CheckCircle2 className="w-4 h-4 text-luma-green flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Honest Empty Sessions State */}
      {!isBackendUnavailable && !hasCompletedSessions && (
        <div className="bg-white rounded-3xl border border-luma-border p-8 text-center space-y-2.5 shadow-luma-sm">
          <h3 className="font-display text-xl font-bold text-luma-navy">
            Complete an Activity to Unlock AI Coach
          </h3>
          <p className="text-xs sm:text-sm text-luma-navy-muted max-w-lg mx-auto leading-relaxed">
            There are no saved completed sessions yet. Play at least one game in Child Mode so Luma AI Coach can reflect on real practice data without fabricating insights.
          </p>
        </div>
      )}

      {/* Error Banner */}
      {errorState && (
        <div
          role="alert"
          className="rounded-2xl bg-luma-peach-soft border border-luma-peach px-4 py-3 text-xs sm:text-sm font-semibold text-luma-navy"
        >
          {errorState.message}
        </div>
      )}

      {/* Ask Luma Q&A + Structured Insights (when Firebase AI backend is active & sessions exist) */}
      {!isBackendUnavailable && hasCompletedSessions && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Ask Luma Conversational Card */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-luma-border p-6 shadow-luma-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-luma-sage-soft text-luma-green flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold text-luma-navy">Ask Luma</h3>
                  <p className="text-xs text-luma-navy-soft">
                    {isCoachBackendConfigured
                      ? 'Grounded in anonymized session totals only'
                      : 'Rule-Based (Non-AI) answers from saved sessions'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-luma-navy-soft">
                  Suggested Questions
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setQuestion(chip);
                        runCoachRequest('ask', chip);
                      }}
                      className="text-left text-xs font-semibold px-3 py-1.5 rounded-2xl bg-luma-cream hover:bg-luma-sage-soft text-luma-navy border border-luma-border transition-colors disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleAskSubmit} className="space-y-2.5 pt-2">
              <label htmlFor="ai-coach-question" className="sr-only">
                Ask Luma AI Coach a question
              </label>
              <textarea
                id="ai-coach-question"
                rows={3}
                maxLength={400}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about recent consistency, strengths, or what to practise next..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-luma-cream border border-luma-border text-xs sm:text-sm text-luma-navy focus:outline-none focus:ring-2 focus:ring-luma-green resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-luma-navy-soft">
                  Not saved to chat history · {question.length}/400
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={Send}
                  disabled={loading || question.trim().length < 3}
                >
                  {loading && activePrompt ? 'Thinking...' : 'Ask Luma'}
                </Button>
              </div>
            </form>
          </div>

          {/* Right: Structured AI Output Card */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-luma-border p-6 shadow-luma-sm space-y-5">
            {!coachData && !loading && (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center space-y-3 px-4">
                <span className="w-12 h-12 rounded-2xl bg-luma-lavender-soft text-luma-navy flex items-center justify-center">
                  <Sparkles className="w-6 h-6" aria-hidden="true" />
                </span>
                <div className="space-y-1 max-w-md">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    {isCoachBackendConfigured
                      ? 'Ready to Review Recent Practice'
                      : 'Ready for Rule-Based Practice Review'}
                  </h3>
                  <p className="text-xs sm:text-sm text-luma-navy-muted">
                    {isCoachBackendConfigured ? (
                      <>
                        Click <strong>Generate Coach Insights</strong> or pick a question on the left. Only anonymized accuracy, timing, and difficulty trends are shared—never names, emails, or camera data.
                      </>
                    ) : (
                      <>
                        Click <strong>Generate Coach Insights</strong> or ask a question on the left for an instant <strong>Rule-Based (Non-AI)</strong> summary from your saved Firestore sessions. Live generative AI stays inactive on Spark.
                      </>
                    )}
                  </p>
                </div>
              </div>
            )}

            {loading && (
              <div
                role="status"
                aria-live="polite"
                className="h-full min-h-[240px] flex flex-col items-center justify-center text-center space-y-3"
              >
                <div className="w-9 h-9 border-4 border-luma-green border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-semibold text-luma-navy-muted">
                  Reviewing anonymized practice patterns...
                </p>
              </div>
            )}

            {coachData && !loading && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activePrompt ? (
                    <div className="text-xs font-bold text-luma-green bg-luma-sage-soft px-3.5 py-2 rounded-2xl">
                      Question: {activePrompt}
                    </div>
                  ) : (
                    <span />
                  )}
                  {(coachData.isRuleBased || !isCoachBackendConfigured) && (
                    <span className="inline-flex items-center text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-luma-sage-soft text-luma-green border border-luma-sage">
                      Rule-Based (Non-AI)
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    {coachData.unsupportedQuestion
                      ? 'Question Outside Saved Session Metrics'
                      : coachData.isRuleBased || !isCoachBackendConfigured
                      ? 'Rule-Based Practice Summary & Explanation'
                      : 'Weekly Summary & Explanation'}
                  </h3>
                  <p className="text-xs sm:text-sm text-luma-navy leading-relaxed">
                    {coachData.explanation}
                  </p>
                  {coachData.weeklySummary !== coachData.explanation && (
                    <p className="text-xs text-luma-navy-muted leading-relaxed">
                      {coachData.weeklySummary}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {coachData.strengths.length > 0 && (
                    <div className="bg-luma-sage-soft/75 rounded-2xl p-4 border border-luma-sage space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-luma-green">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Strengths</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-luma-navy">
                        {coachData.strengths.map((s, idx) => (
                          <li key={idx}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {coachData.practiceOpportunities.length > 0 && (
                    <div className="bg-luma-cream-warm rounded-2xl p-4 border border-luma-border space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-luma-navy-muted">
                        <Lightbulb className="w-4 h-4 text-luma-coral" aria-hidden="true" />
                        <span>Gentle Next Steps</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-luma-navy">
                        {coachData.practiceOpportunities.map((op, idx) => (
                          <li key={idx}>• {op}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {coachData.recommendedGames.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-luma-navy-soft inline-flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-luma-green" aria-hidden="true" />
                        <span>Recommended Activities (Advisory Only)</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {coachData.recommendedGames.map((rec) => (
                        <div
                          key={rec.gameId}
                          className="rounded-2xl bg-luma-blue-soft/65 border border-luma-blue p-3.5 space-y-1"
                        >
                          <p className="text-xs font-bold text-luma-navy">{rec.gameName}</p>
                          <p className="text-[11px] text-luma-navy-muted leading-snug">
                            {rec.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-luma-border flex items-start gap-2 text-[11px] text-luma-navy-soft">
                  <ShieldCheck className="w-4 h-4 text-luma-green flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{coachData.confidenceOrDataLimitations}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
