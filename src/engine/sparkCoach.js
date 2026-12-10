/**
 * Deterministic, Rule-Based (Non-AI) Caregiver Insights & Q&A Engine for Firebase Spark ($0).
 * Computes structured summaries and answers strictly from actual saved session aggregates
 * via caregiverAnalytics.js — never calls OpenAI, fabricates sessions, or pretends to be AI.
 */

import {
  CAREGIVER_GAMES_META,
  DATE_RANGE_OPTIONS,
  filterSessionsByDateRange,
  computeCaregiverKpis,
  computeWeeklyComparison,
  computeCaregiverGameAnalytics,
  generateCaregiverInsights
} from './caregiverAnalytics';
import { getValidCompletedSessions } from './rewards';
import { DEFAULT_COACH_QUESTIONS } from './coachClient';

const SPARK_LIMITATION_NOTE =
  'Rule-Based (Non-AI): Calculated locally from your actual saved Firestore sessions on Firebase Spark ($0). Live generative AI is inactive without a secure server backend.';

function getRangeLabel(dateRange) {
  return DATE_RANGE_OPTIONS.find((opt) => opt.id === dateRange)?.label || 'Selected period';
}

function getGameSpecificSessions(completedSessions, gameId) {
  return [...completedSessions]
    .filter((s) => s.gameId === gameId)
    .sort((a, b) => new Date(a.completedAt || a.timestamp) - new Date(b.completedAt || b.timestamp));
}

function buildGameImprovementSummary(game, gameSessions) {
  if (gameSessions.length < 2) return null;
  const first = gameSessions[0];
  const latest = gameSessions[gameSessions.length - 1];
  const firstAcc = Math.round(Number(first.accuracy ?? 0));
  const latestAcc = Math.round(Number(latest.accuracy ?? 0));
  const delta = latestAcc - firstAcc;

  return {
    id: game.id,
    title: game.title,
    completedSessions: gameSessions.length,
    firstAcc,
    latestAcc,
    delta,
    levelChangeSummary: game.levelChangeSummary
  };
}

function buildInsightsPayload({ allCompleted, filtered, kpis, weeklyComp, perGame, insightsList, rangeLabel }) {
  if (allCompleted.length === 0) {
    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: true,
      weeklySummary: 'No completed practice sessions have been recorded yet.',
      explanation:
        'Rule-Based (Non-AI) Summary: There are 0 completed sessions saved for this account, so no metrics or trends are generated yet.',
      strengths: [],
      practiceOpportunities: ['Play any of the 8 activities in Child Mode to record your first real session.'],
      recommendedGames: CAREGIVER_GAMES_META.slice(0, 2).map((g) => ({
        gameId: g.id,
        gameName: g.title,
        reason: 'Not tried yet (Level 1).'
      })),
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  if (filtered.length === 0) {
    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: true,
      weeklySummary: `No completed sessions found in "${rangeLabel}".`,
      explanation: `Rule-Based (Non-AI) Summary: There are ${allCompleted.length} completed session(s) overall, but 0 sessions fall inside "${rangeLabel}". Try switching the date filter to "Last 30 days" or "All time".`,
      strengths: [],
      practiceOpportunities: [`Switch date range to All time to review all ${allCompleted.length} saved session(s).`],
      recommendedGames: [],
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  const timeText =
    kpis.totalActiveSeconds < 60 && kpis.totalActiveSeconds > 0
      ? `${kpis.totalActiveSeconds}s`
      : `${kpis.totalActiveMinutes} min`;
  const rtPart =
    kpis.averageReactionTime !== null
      ? ` Average reaction time across timed games is ${kpis.averageReactionTime}ms.`
      : '';

  const explanation =
    `Rule-Based (Non-AI) Summary (${rangeLabel}): ${kpis.totalSessions} completed ${
      kpis.totalSessions === 1 ? 'session' : 'sessions'
    } across ${kpis.gamesExplored} of ${kpis.totalAvailableGames} activities, totaling ${timeText} of active practice with ${kpis.averageAccuracy}% average accuracy.${rtPart}`;

  const weeklySummary = weeklyComp.hasPreviousWeekData
    ? `This week: ${weeklyComp.currentWeekSessions} run(s) (${weeklyComp.currentWeekMinutes} min across ${weeklyComp.currentWeekDaysActive} active day(s)) vs. ${weeklyComp.previousWeekSessions} run(s) (${weeklyComp.previousWeekMinutes} min) in the prior 7 days.`
    : `Current 7-day window: ${weeklyComp.currentWeekSessions} run(s) (${weeklyComp.currentWeekMinutes} min across ${weeklyComp.currentWeekDaysActive} active day(s)). No prior-week baseline is recorded yet.`;

  const playedGames = perGame.filter((g) => g.completedSessions > 0);
  const unplayedGames = perGame.filter((g) => g.completedSessions === 0);

  const strengths = [];
  const sortedByAccuracy = [...playedGames].sort((a, b) => (b.averageAccuracy ?? 0) - (a.averageAccuracy ?? 0));
  if (sortedByAccuracy[0] && sortedByAccuracy[0].averageAccuracy !== null) {
    strengths.push(
      `Highest accuracy in range: ${sortedByAccuracy[0].title} (${sortedByAccuracy[0].averageAccuracy}% across ${sortedByAccuracy[0].completedSessions} ${
        sortedByAccuracy[0].completedSessions === 1 ? 'run' : 'runs'
      }, Level ${sortedByAccuracy[0].currentLevel}).`
    );
  }
  if (kpis.currentStreakDays > 0) {
    strengths.push(
      `Active practice streak: ${kpis.currentStreakDays} ${kpis.currentStreakDays === 1 ? 'day' : 'days'} (best: ${kpis.bestStreakDays}d).`
    );
  }
  for (const line of insightsList) {
    if (strengths.length < 4 && !line.includes('not enough recent data')) {
      strengths.push(line);
    }
  }

  const practiceOpportunities = [];
  if (unplayedGames.length > 0) {
    practiceOpportunities.push(
      `${unplayedGames.length} ${unplayedGames.length === 1 ? 'activity has' : 'activities have'} not been played in ${rangeLabel}: ${unplayedGames
        .slice(0, 4)
        .map((g) => g.title)
        .join(', ')}.`
    );
  }
  const lowerAcc = [...playedGames]
    .filter((g) => g.averageAccuracy !== null && g.averageAccuracy < 85)
    .sort((a, b) => a.averageAccuracy - b.averageAccuracy);
  if (lowerAcc[0]) {
    practiceOpportunities.push(
      `${lowerAcc[0].title} currently averages ${lowerAcc[0].averageAccuracy}% accuracy (Level ${lowerAcc[0].currentLevel}), offering room for calm repetition.`
    );
  }
  if (practiceOpportunities.length === 0) {
    practiceOpportunities.push(
      'Steady accuracy across practiced games—continue at a comfortable pace or explore a new skill category.'
    );
  }

  const recommendedGames = [];
  for (const g of unplayedGames) {
    if (recommendedGames.length >= 2) break;
    recommendedGames.push({
      gameId: g.id,
      gameName: g.title,
      reason: `Not yet practiced in ${rangeLabel} (${g.category}, Level ${g.currentLevel}).`
    });
  }
  for (const g of [...playedGames].sort((a, b) => a.completedSessions - b.completedSessions)) {
    if (recommendedGames.length >= 3) break;
    if (recommendedGames.some((r) => r.gameId === g.id)) continue;
    recommendedGames.push({
      gameId: g.id,
      gameName: g.title,
      reason: `${g.completedSessions} completed ${g.completedSessions === 1 ? 'run' : 'runs'} at ${
        g.averageAccuracy !== null ? `${g.averageAccuracy}% avg accuracy` : 'recorded pace'
      } (Level ${g.currentLevel}).`
    });
  }

  return {
    isRuleBased: true,
    unsupportedQuestion: false,
    insufficientData: false,
    weeklySummary,
    explanation,
    strengths: strengths.slice(0, 4),
    practiceOpportunities: practiceOpportunities.slice(0, 4),
    recommendedGames,
    confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
    suggestedQuestions: DEFAULT_COACH_QUESTIONS
  };
}

function classifyQuestionIntent(questionText) {
  const q = String(questionText || '').trim().toLowerCase();
  if (!q) return 'unsupported';

  // Explicitly block diagnostic / medical / unrelated personal prompts
  if (/\b(adhd|autism|dyslexia|diagnos|medication|medicine|doctor|therap|clinic|disorder|iq|weather|recipe|homework|school grade)\b/i.test(q)) {
    return 'clinical_or_out_of_scope';
  }
  if (/(not been played|haven't played|havent played|unplayed|not played|missed|skipped|least played)/i.test(q)) {
    return 'unplayed';
  }
  if (/(next|recommend|suggest|should we|try next|practice next|practise next|focus on|what to play)/i.test(q)) {
    return 'next';
  }
  if (/(improv|progress|better|accuracy|reaction|speed|score|level|trend|performance)/i.test(q)) {
    return 'improvement';
  }
  if (/(consisten|streak|week|often|how many|duration|minute|time|active|daily|frequency)/i.test(q)) {
    return 'consistency';
  }
  if (/(strong|strength|best|top|favorite|most played|good at)/i.test(q)) {
    return 'strengths';
  }
  return 'unsupported';
}

function buildAskPayload({ question, allCompleted, filtered, kpis, weeklyComp, perGame, rangeLabel }) {
  const intent = classifyQuestionIntent(question);

  if (intent === 'clinical_or_out_of_scope' || intent === 'unsupported') {
    return {
      isRuleBased: true,
      unsupportedQuestion: true,
      insufficientData: true,
      weeklySummary:
        'This question cannot be answered from your saved session metrics in Rule-Based (Non-AI) mode.',
      explanation:
        intent === 'clinical_or_out_of_scope'
          ? 'Luma is a non-diagnostic focus practice tool and never provides clinical, medical, or external personal assessments. Free-form generative AI Q&A is also unavailable on Firebase Spark without a secure server backend.'
          : 'This question goes beyond the deterministic rules available without a live AI backend. Ask about what to practice next, activity improvement, weekly consistency, unplayed games, or strongest activities.',
      strengths: [],
      practiceOpportunities: [
        'Supported rule-based topics: next recommended game, improvement/accuracy trends, weekly consistency & streaks, and unplayed activities.'
      ],
      recommendedGames: [],
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  if (allCompleted.length === 0) {
    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: true,
      weeklySummary: 'No completed sessions are saved yet.',
      explanation:
        'Rule-Based (Non-AI) Answer: There are 0 completed sessions saved in Firestore for this account yet, so Luma cannot calculate activity comparisons or recommendations without inventing data. Complete at least 1 game first.',
      strengths: [],
      practiceOpportunities: ['Play one activity in Child Mode and return here to see real metrics.'],
      recommendedGames: [],
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  const playedGames = perGame.filter((g) => g.completedSessions > 0);
  const unplayedGames = perGame.filter((g) => g.completedSessions === 0);

  if (intent === 'next') {
    const recs = [];
    for (const g of unplayedGames) {
      if (recs.length >= 2) break;
      recs.push({
        gameId: g.id,
        gameName: g.title,
        reason: `0 runs recorded in ${rangeLabel} (${g.category}, currently Level ${g.currentLevel}).`
      });
    }
    const practicedSorted = [...playedGames].sort((a, b) => {
      const accDiff = (a.averageAccuracy ?? 100) - (b.averageAccuracy ?? 100);
      return accDiff !== 0 ? accDiff : a.completedSessions - b.completedSessions;
    });
    for (const g of practicedSorted) {
      if (recs.length >= 3) break;
      if (recs.some((r) => r.gameId === g.id)) continue;
      recs.push({
        gameId: g.id,
        gameName: g.title,
        reason: `${g.completedSessions} run(s) recorded at ${g.averageAccuracy ?? '--'}% avg accuracy (Level ${g.currentLevel}).`
      });
    }

    const lead = recs[0];
    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: false,
      weeklySummary: `${playedGames.length} of ${perGame.length} activities practiced in ${rangeLabel}.`,
      explanation: lead
        ? `Rule-Based (Non-AI) Answer: Based on your saved ${rangeLabel} records, ${lead.gameName} is a clear next pick—${lead.reason}`
        : `Rule-Based (Non-AI) Answer: All 8 activities have been practiced in ${rangeLabel}.`,
      strengths:
        playedGames.length > 0
          ? playedGames.slice(0, 3).map((g) => `${g.title}: ${g.completedSessions} run(s), Level ${g.currentLevel}, ${g.averageAccuracy ?? '--'}% avg accuracy.`)
          : [],
      practiceOpportunities:
        unplayedGames.length > 0
          ? [`${unplayedGames.map((g) => g.title).join(', ')} remain unplayed in ${rangeLabel}.`]
          : ['Continue rotating across all 8 activities at a comfortable pace.'],
      recommendedGames: recs,
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  if (intent === 'improvement') {
    const multiRunSummaries = perGame
      .map((g) => buildGameImprovementSummary(g, getGameSpecificSessions(filtered, g.id)))
      .filter(Boolean);

    const improved = multiRunSummaries.filter((s) => s.delta > 0);
    const steadyOrChanged = multiRunSummaries.map(
      (s) =>
        `${s.title}: ${s.firstAcc}% → ${s.latestAcc}% across ${s.completedSessions} runs (${s.delta >= 0 ? `+${s.delta}%` : `${s.delta}%`}, ${s.levelChangeSummary}).`
    );

    const explanation =
      multiRunSummaries.length === 0
        ? `Rule-Based (Non-AI) Answer: No single activity has 2 or more completed runs in ${rangeLabel} yet, so session-to-session improvement cannot be computed without more runs.`
        : improved.length > 0
        ? `Rule-Based (Non-AI) Answer: ${improved.map((g) => `${g.title} (+${g.delta}% accuracy, ${g.firstAcc}% → ${g.latestAcc}%)`).join('; ')} improved from first to latest run in ${rangeLabel}.`
        : `Rule-Based (Non-AI) Answer: ${multiRunSummaries.length} activity/activities have multiple runs in ${rangeLabel}, with stable or varied accuracy (${steadyOrChanged[0]}).`;

    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: multiRunSummaries.length === 0,
      weeklySummary: `Overall avg accuracy in ${rangeLabel}: ${kpis.averageAccuracy !== null ? `${kpis.averageAccuracy}%` : '--'}.`,
      explanation,
      strengths: steadyOrChanged.slice(0, 4),
      practiceOpportunities:
        multiRunSummaries.length === 0
          ? ['Play a second completed run in any activity to unlock multi-session trend comparisons.']
          : [],
      recommendedGames: [],
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  if (intent === 'consistency') {
    const compSentence = weeklyComp.hasPreviousWeekData
      ? `${weeklyComp.sessionDelta >= 0 ? '+' : ''}${weeklyComp.sessionDelta} session(s) (${weeklyComp.sessionDeltaPct >= 0 ? '+' : ''}${weeklyComp.sessionDeltaPct}%) vs. the prior 7-day window (${weeklyComp.previousWeekSessions} runs, ${weeklyComp.previousWeekMinutes} min).`
      : 'There are 0 saved sessions from the prior 7-day window, so no week-over-week percentage change is calculated.';

    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: false,
      weeklySummary: `Streak: ${kpis.currentStreakDays} day(s) current · ${kpis.bestStreakDays} day(s) best.`,
      explanation: `Rule-Based (Non-AI) Answer: In the last 7 days, ${weeklyComp.currentWeekSessions} session(s) were completed totaling ${weeklyComp.currentWeekMinutes} min across ${weeklyComp.currentWeekDaysActive} active day(s). ${compSentence}`,
      strengths: [
        `Last 7 days: ${weeklyComp.currentWeekSessions} completed run(s), ${weeklyComp.currentWeekDaysActive}/7 active days.`,
        `Current streak: ${kpis.currentStreakDays} day(s) (best: ${kpis.bestStreakDays} day(s)).`
      ],
      practiceOpportunities:
        weeklyComp.currentWeekDaysActive < 3
          ? ['Short, calm 1–2 minute sessions a few days a week help build a consistent routine.']
          : [],
      recommendedGames: [],
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  if (intent === 'unplayed') {
    const explanation =
      unplayedGames.length > 0
        ? `Rule-Based (Non-AI) Answer: ${unplayedGames.length} of ${perGame.length} activities have 0 completed runs in ${rangeLabel}: ${unplayedGames.map((g) => g.title).join(', ')}.`
        : `Rule-Based (Non-AI) Answer: All 8 activities have been played at least once in ${rangeLabel}.`;

    return {
      isRuleBased: true,
      unsupportedQuestion: false,
      insufficientData: false,
      weeklySummary: `${playedGames.length} of ${perGame.length} activities played in ${rangeLabel}.`,
      explanation,
      strengths:
        playedGames.length > 0
          ? [`Played in ${rangeLabel}: ${playedGames.map((g) => `${g.title} (${g.completedSessions})`).join(', ')}.`]
          : [],
      practiceOpportunities:
        unplayedGames.length > 0
          ? [`Unplayed in ${rangeLabel}: ${unplayedGames.map((g) => g.title).join(', ')}.`]
          : [],
      recommendedGames: unplayedGames.slice(0, 3).map((g) => ({
        gameId: g.id,
        gameName: g.title,
        reason: `Not played yet in ${rangeLabel} (${g.category}).`
      })),
      confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
      suggestedQuestions: DEFAULT_COACH_QUESTIONS
    };
  }

  // intent === 'strengths'
  const sortedByAcc = [...playedGames].sort((a, b) => (b.averageAccuracy ?? 0) - (a.averageAccuracy ?? 0));
  const sortedByCount = [...playedGames].sort((a, b) => b.completedSessions - a.completedSessions);
  const topAcc = sortedByAcc[0];
  const topCount = sortedByCount[0];

  return {
    isRuleBased: true,
    unsupportedQuestion: false,
    insufficientData: playedGames.length === 0,
    weeklySummary: `${kpis.totalSessions} completed run(s) in ${rangeLabel}.`,
    explanation: topAcc
      ? `Rule-Based (Non-AI) Answer: Highest average accuracy in ${rangeLabel} is in ${topAcc.title} (${topAcc.averageAccuracy}% across ${topAcc.completedSessions} run(s), Level ${topAcc.currentLevel}). Most practiced activity is ${topCount.title} (${topCount.completedSessions} run(s)).`
      : `Rule-Based (Non-AI) Answer: No completed runs found in ${rangeLabel}.`,
    strengths: sortedByAcc.slice(0, 3).map((g) => `${g.title}: ${g.averageAccuracy ?? '--'}% avg accuracy (Level ${g.currentLevel}).`),
    practiceOpportunities: [],
    recommendedGames: [],
    confidenceOrDataLimitations: SPARK_LIMITATION_NOTE,
    suggestedQuestions: DEFAULT_COACH_QUESTIONS
  };
}

export function buildSparkRuleBasedCoachResponse({
  mode = 'insights',
  question = '',
  sessions = [],
  dateRange = '7d',
  getLevelFn = () => 1,
  referenceDate = new Date()
}) {
  const allCompleted = getValidCompletedSessions(sessions);
  const filtered = filterSessionsByDateRange(allCompleted, dateRange, referenceDate);
  const kpis = computeCaregiverKpis(allCompleted, filtered, referenceDate);
  const weeklyComp = computeWeeklyComparison(allCompleted, referenceDate);
  const perGame = computeCaregiverGameAnalytics(filtered, getLevelFn);
  const insightsList = generateCaregiverInsights(allCompleted, referenceDate);
  const rangeLabel = getRangeLabel(dateRange);

  if (mode === 'ask') {
    return buildAskPayload({
      question,
      allCompleted,
      filtered,
      kpis,
      weeklyComp,
      perGame,
      rangeLabel
    });
  }

  return buildInsightsPayload({
    allCompleted,
    filtered,
    kpis,
    weeklyComp,
    perGame,
    insightsList,
    rangeLabel
  });
}

/**
 * Shared dispatcher used by AiCoachSection for both "Generate Coach Insights" and "Ask Luma".
 * Guarantees Spark mode stays 100% local/deterministic ($0) without calling remote Cloud Functions.
 */
export async function executeCoachInteraction({
  mode = 'insights',
  question = '',
  sessions = [],
  dateRange = '7d',
  getLevelFn = () => 1,
  isCoachBackendConfigured = false,
  currentUser = null,
  remoteRequester = null
}) {
  if (!isCoachBackendConfigured) {
    return buildSparkRuleBasedCoachResponse({
      mode,
      question,
      sessions,
      dateRange,
      getLevelFn
    });
  }

  if (typeof remoteRequester !== 'function') {
    throw new Error('Coach backend requester is unavailable.');
  }

  return remoteRequester({
    mode,
    question,
    dateRange,
    currentUser
  });
}
