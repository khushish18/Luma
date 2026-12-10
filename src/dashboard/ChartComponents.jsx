import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import { computeWeeklyActivity } from '../engine/childProgress';
import { hasMeaningfulReactionTime } from '../engine/caregiverAnalytics';
import { useAccessibility } from '../context/AccessibilityContext';
import { useTheme } from '../context/ThemeContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export function getChartThemeColors(highContrast = false, isPeachRose = false) {
  if (highContrast) {
    return {
      axisTextColor: '#161933',
      legendTextColor: '#111322',
      gridColor: 'rgba(32, 35, 68, 0.35)',
      linePrimaryColor: '#16382C',
      lineSecondaryColor: '#17548A',
      fillPrimaryColor: 'rgba(216, 235, 215, 0.55)',
      fillSecondaryColor: 'rgba(220, 239, 253, 0.65)',
      weeklyPrimaryBg: '#285A47',
      weeklySecondaryBg: '#FFD84D',
      stepLineColor: '#202344',
      stepFillColor: 'rgba(233, 223, 255, 0.55)'
    };
  }
  if (isPeachRose) {
    return {
      axisTextColor: '#795F64',
      legendTextColor: '#49363C',
      gridColor: 'rgba(232, 209, 204, 0.85)',
      linePrimaryColor: '#A65D62',
      lineSecondaryColor: '#C77F83',
      fillPrimaryColor: 'rgba(251, 228, 220, 0.7)',
      fillSecondaryColor: 'rgba(244, 221, 215, 0.72)',
      weeklyPrimaryBg: '#C77F83',
      weeklySecondaryBg: '#DDA5A0',
      stepLineColor: '#49363C',
      stepFillColor: 'rgba(244, 221, 215, 0.68)'
    };
  }
  return {
    axisTextColor: '#51587A',
    legendTextColor: '#434966',
    gridColor: 'rgba(237, 228, 211, 0.85)',
    linePrimaryColor: '#285A47',
    lineSecondaryColor: '#2C8FD8',
    fillPrimaryColor: 'rgba(216, 235, 215, 0.55)',
    fillSecondaryColor: 'rgba(220, 239, 253, 0.65)',
    weeklyPrimaryBg: '#285A47',
    weeklySecondaryBg: '#FFD84D',
    stepLineColor: '#202344',
    stepFillColor: 'rgba(233, 223, 255, 0.55)'
  };
}

export function AccuracyTrendChart({ sessions = [] }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  if (sessions.length < 2) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft text-center px-4">
        Complete at least 2 sessions to view an accuracy trend over time.
      </div>
    );
  }

  const labels = sessions.map((s, idx) => {
    const d = new Date(s.timestamp);
    return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) || `#${idx + 1}`;
  });
  const values = sessions.map((s) => s.accuracy || 0);
  const avgAccuracy = Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  const latestAccuracy = Math.round(values[values.length - 1] || 0);

  const data = {
    labels,
    datasets: [
      {
        label: 'Session Accuracy (%)',
        data: values,
        borderColor: colors.linePrimaryColor,
        backgroundColor: colors.fillPrimaryColor,
        tension: 0.35,
        fill: true,
        pointBackgroundColor: colors.linePrimaryColor,
        pointRadius: 4,
        pointHoverRadius: 6
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 0,
        max: 100,
        ticks: { stepSize: 20, color: colors.axisTextColor },
        grid: { color: colors.gridColor }
      },
      x: {
        ticks: { color: colors.axisTextColor, maxRotation: 45 },
        grid: { display: false }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` Accuracy: ${context.parsed.y}%`
        }
      }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Line
        data={data}
        options={options}
        role="img"
        aria-label="Accuracy trend over time chart"
      />
      <p className="sr-only">
        {`Line chart showing session accuracy across ${sessions.length} sessions, averaging ${avgAccuracy}% with latest accuracy at ${latestAccuracy}%.`}
      </p>
    </div>
  );
}

export function ReactionTimeChart({ sessions = [] }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  const validSessions = sessions.filter((s) => {
    if (!s || !hasMeaningfulReactionTime(s.gameId)) return false;
    const rt = s.averageReactionTime ?? s.avgReactionTimeMs;
    return rt !== null && rt !== undefined && Number(rt) > 0;
  });
  if (validSessions.length < 2) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft text-center px-4">
        Complete at least 2 timed activities to plot reaction-time trends.
      </div>
    );
  }

  const labels = validSessions.map((s, idx) => {
    const d = new Date(s.completedAt || s.timestamp);
    return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) || `#${idx + 1}`;
  });
  const rtValues = validSessions.map((s) => Number(s.averageReactionTime ?? s.avgReactionTimeMs));
  const avgRt = Math.round(rtValues.reduce((sum, v) => sum + v, 0) / rtValues.length);
  const latestRt = Math.round(rtValues[rtValues.length - 1] || 0);

  const data = {
    labels,
    datasets: [
      {
        label: 'Mean Reaction Time (ms)',
        data: rtValues,
        borderColor: colors.lineSecondaryColor,
        backgroundColor: colors.fillSecondaryColor,
        tension: 0.35,
        fill: true,
        pointBackgroundColor: colors.stepLineColor,
        pointRadius: 4,
        pointHoverRadius: 6
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        ticks: { color: colors.axisTextColor },
        grid: { color: colors.gridColor }
      },
      x: {
        ticks: { color: colors.axisTextColor },
        grid: { display: false }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` Mean RT: ${context.parsed.y} ms`
        }
      }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Line
        data={data}
        options={options}
        role="img"
        aria-label="Reaction time over time chart"
      />
      <p className="sr-only">
        {`Line chart showing mean reaction time across ${validSessions.length} timed sessions, averaging ${avgRt} milliseconds with latest at ${latestRt} milliseconds.`}
      </p>
    </div>
  );
}

export function WeeklyPatternChart({ sessions = [], weeklyData = null }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  const validSessions = sessions.filter((s) => s && s.completionStatus !== 'incomplete');
  const buckets = Array.isArray(weeklyData) && weeklyData.length > 0
    ? weeklyData
    : computeWeeklyActivity(validSessions);

  const hasAny = buckets.some((b) => b.sessionsCount > 0) || validSessions.length > 0;
  if (!hasAny) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft text-center px-4">
        Complete your first activity to unlock your 7-day sessions and practice time chart.
      </div>
    );
  }

  const totalSessions = buckets.reduce((sum, b) => sum + (b.sessionsCount || 0), 0);
  const totalMinutes = buckets.reduce((sum, b) => sum + (b.durationMinutes || 0), 0);
  const daySummary = buckets
    .map((b) => `${b.dayLabel}: ${b.sessionsCount || 0} sessions (${b.durationMinutes || 0} min)`)
    .join('; ');

  const data = {
    labels: buckets.map((b) => b.dayLabel),
    datasets: [
      {
        label: 'Completed Sessions',
        data: buckets.map((b) => b.sessionsCount),
        backgroundColor: colors.weeklyPrimaryBg,
        borderRadius: 8
      },
      {
        label: 'Practice Time (min)',
        data: buckets.map((b) => b.durationMinutes),
        backgroundColor: colors.weeklySecondaryBg,
        borderRadius: 8
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: { grid: { display: false }, ticks: { color: colors.axisTextColor } },
      y: {
        beginAtZero: true,
        ticks: { stepSize: 1, precision: 0, color: colors.axisTextColor },
        grid: { color: colors.gridColor }
      }
    },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        labels: { boxWidth: 10, color: colors.legendTextColor, font: { size: 11 } }
      }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Bar
        data={data}
        options={options}
        role="img"
        aria-label="Weekly practice sessions and duration chart"
      />
      <p className="sr-only">
        {`Bar chart summarizing the past 7 days: ${totalSessions} total sessions and ${totalMinutes} total practice minutes. ${daySummary}.`}
      </p>
    </div>
  );
}

export function ErrorBreakdownChart({ sessions = [] }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  if (sessions.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft">
        No error data logged yet.
      </div>
    );
  }

  const recent = sessions.slice(-8);
  const labels = recent.map((s, idx) => {
    const d = new Date(s.timestamp);
    return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) || `#${idx + 1}`;
  });
  const totalCommission = recent.reduce((sum, s) => sum + (s.commissionErrors || 0), 0);
  const totalOmission = recent.reduce((sum, s) => sum + (s.omissionErrors || 0), 0);

  const data = {
    labels,
    datasets: [
      {
        label: 'Commission (Impulsive / Wrong)',
        data: recent.map((s) => s.commissionErrors || 0),
        backgroundColor: '#FF5C7A',
        borderRadius: 6
      },
      {
        label: 'Omission (Missed Targets)',
        data: recent.map((s) => s.omissionErrors || 0),
        backgroundColor: '#FFD84D',
        borderRadius: 6
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: { stacked: true, grid: { display: false }, ticks: { color: colors.axisTextColor } },
      y: {
        stacked: true,
        beginAtZero: true,
        ticks: { stepSize: 1, precision: 0, color: colors.axisTextColor },
        grid: { color: colors.gridColor }
      }
    },
    plugins: {
      legend: { position: 'top', labels: { boxWidth: 10, color: colors.legendTextColor, font: { size: 11 } } }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Bar
        data={data}
        options={options}
        role="img"
        aria-label="Error breakdown chart"
      />
      <p className="sr-only">
        {`Stacked bar chart across ${recent.length} recent sessions showing ${totalCommission} commission errors and ${totalOmission} omission errors.`}
      </p>
    </div>
  );
}

export function GameDistributionChart({ sessions = [] }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  const counts = {
    quickTap: 0,
    goNoGo: 0,
    patternSequence: 0,
    memoryMatch: 0,
    focusTimer: 0,
    trailTracker: 0,
    ruleSwitch: 0,
    calmMaze: 0
  };
  sessions.forEach((s) => {
    if (counts[s.gameId] !== undefined) {
      counts[s.gameId] += 1;
    }
  });

  const entries = [
    { label: 'Quick Tap', count: counts.quickTap, color: '#285A47' },
    { label: 'Go / No-Go', count: counts.goNoGo, color: '#FF5C7A' },
    { label: 'Pattern', count: counts.patternSequence, color: '#E9DFFF' },
    { label: 'Memory', count: counts.memoryMatch, color: '#DCEFFD' },
    { label: 'Focus Timer', count: counts.focusTimer, color: '#FFD84D' },
    { label: 'Trail Tracker', count: counts.trailTracker, color: '#D8EBD7' },
    { label: 'Rule Switch', count: counts.ruleSwitch, color: '#FFE6D2' },
    { label: 'Calm Maze', count: counts.calmMaze, color: '#202344' }
  ].filter((e) => e.count > 0);

  if (entries.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft">
        No activity distribution yet.
      </div>
    );
  }

  const breakdown = entries.map((e) => `${e.label}: ${e.count}`).join(', ');

  const data = {
    labels: entries.map((e) => e.label),
    datasets: [
      {
        data: entries.map((e) => e.count),
        backgroundColor: entries.map((e) => e.color),
        borderWidth: 2,
        borderColor: '#FFFFFF'
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 10, color: colors.legendTextColor, font: { size: 11 } } }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Doughnut
        data={data}
        options={options}
        role="img"
        aria-label="Game distribution chart"
      />
      <p className="sr-only">
        {`Doughnut chart showing activity counts across ${entries.length} games: ${breakdown}.`}
      </p>
    </div>
  );
}

export function DifficultyProgressionChart({ sessions = [] }) {
  const a11y = useAccessibility();
  const { isPeachRose } = useTheme();
  const colors = getChartThemeColors(Boolean(a11y?.highContrast), isPeachRose);

  const completed = sessions.filter((s) => s && s.completionStatus !== 'incomplete');
  if (completed.length < 2) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-luma-navy-soft text-center px-4">
        Complete at least 2 sessions to view adaptive level progression over time.
      </div>
    );
  }

  const labels = completed.map((s, idx) => {
    const d = new Date(s.completedAt || s.timestamp);
    return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) || `#${idx + 1}`;
  });
  const levels = completed.map((s) => s.difficultyLevel ?? s.level ?? 1);

  const data = {
    labels,
    datasets: [
      {
        label: 'Difficulty Level (1–5)',
        data: levels,
        borderColor: colors.stepLineColor,
        backgroundColor: colors.stepFillColor,
        stepped: true,
        fill: true,
        pointBackgroundColor: colors.linePrimaryColor,
        pointRadius: 4
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 1,
        max: 5,
        ticks: { stepSize: 1, precision: 0, color: colors.axisTextColor },
        grid: { color: colors.gridColor }
      },
      x: {
        ticks: { color: colors.axisTextColor, maxRotation: 45 },
        grid: { display: false }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` Level ${context.parsed.y}`
        }
      }
    }
  };

  return (
    <div className="h-full w-full relative">
      <Line
        data={data}
        options={options}
        role="img"
        aria-label="Adaptive difficulty progression chart"
      />
      <p className="sr-only">
        {`Stepped line chart showing adaptive difficulty levels across ${completed.length} sessions from level ${levels[0]} to level ${levels[levels.length - 1]}.`}
      </p>
    </div>
  );
}
