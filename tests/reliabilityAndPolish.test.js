import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { buildCaregiverReportData, exportCaregiverReportPdf } from '../src/dashboard/WeeklyReportPdf';
import { ChildProgressPage } from '../src/dashboard/ChildProgressPage';
import { ChildRewardsPage } from '../src/dashboard/ChildRewardsPage';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { computeChildProgress, computeGameProgressList } from '../src/engine/childProgress';
import { GAME_CATALOG } from '../src/games/GamesLibrary';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

function setupBrowserGlobals() {
  globalThis.localStorage = createMemoryStorage();
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.document = {
    documentElement: {
      classList: {
        add: () => {},
        remove: () => {}
      }
    },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

function renderWithProviders(element) {
  return renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(AudioProvider, null, element)
      )
    )
  );
}

describe('Milestone 7 — PDF Filter Alignment & Error Resilience', () => {
  it('aligns PDF report data with both dateRange and selected gameFilter', () => {
    const ref = new Date('2026-12-05T15:00:00.000Z');
    const sessions = [
      {
        sessionId: 'p1',
        gameId: 'quickTap',
        score: 900,
        accuracy: 92,
        averageReactionTime: 380,
        duration: 45,
        level: 2,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'p2',
        gameId: 'goNoGo',
        score: 700,
        accuracy: 85,
        averageReactionTime: 440,
        duration: 50,
        level: 1,
        completedAt: '2026-12-04T10:00:00.000Z'
      }
    ];

    const filteredReport = buildCaregiverReportData({ displayName: 'Alex' }, sessions, {
      dateRange: '7d',
      gameFilter: 'goNoGo',
      referenceDate: ref
    });

    expect(filteredReport.activityScope).toBe('Go / No-Go');
    expect(filteredReport.kpis.totalSessions).toBe(1);
    expect(filteredReport.kpis.averageAccuracy).toBe(85);
    expect(filteredReport.gameAnalytics).toHaveLength(1);
    expect(filteredReport.gameAnalytics[0].id).toBe('goNoGo');
    expect(filteredReport.recentSessions).toHaveLength(1);
    expect(filteredReport.recentSessions[0].sessionId).toBe('p2');
  });

  it('caps large PDF datasets safely and returns structured error if jsPDF save fails in non-browser environment', () => {
    const ref = new Date('2026-12-05T15:00:00.000Z');
    const manySessions = Array.from({ length: 30 }).map((_, idx) => ({
      sessionId: `big_${idx}`,
      gameId: 'quickTap',
      score: 800,
      accuracy: 90,
      averageReactionTime: 390,
      duration: 30,
      level: 1,
      completedAt: '2026-12-05T10:00:00.000Z'
    }));

    const data = buildCaregiverReportData({ displayName: 'Alex' }, manySessions, {
      dateRange: 'all',
      referenceDate: ref
    });
    expect(data.recentSessions).toHaveLength(20);

    const saveSpy = vi.fn();
    const mockDoc = {
      setFillColor: vi.fn(),
      rect: vi.fn(),
      setTextColor: vi.fn(),
      setFont: vi.fn(),
      setFontSize: vi.fn(),
      text: vi.fn(),
      setDrawColor: vi.fn(),
      roundedRect: vi.fn(),
      line: vi.fn(),
      addPage: vi.fn(),
      save: saveSpy
    };

    const res = exportCaregiverReportPdf({ displayName: 'Alex' }, manySessions, {
      dateRange: 'all',
      referenceDate: ref,
      doc: mockDoc
    });
    expect(res.ok).toBe(true);
    expect(saveSpy).toHaveBeenCalledWith('Luma_Caregiver_Report_Alex.pdf');

    saveSpy.mockImplementationOnce(() => {
      throw new Error('Disk write blocked');
    });
    const errRes = exportCaregiverReportPdf({ displayName: 'Alex' }, manySessions, {
      dateRange: 'all',
      referenceDate: ref,
      doc: mockDoc
    });
    expect(errRes.ok).toBe(false);
    expect(errRes.message).toContain('Could not generate');
  });
});

describe('Milestone 7 — Loading, Error & Empty States + ErrorBoundary', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('distinguishes loading, failed-load retry, and honest empty states in ChildProgressPage & ChildRewardsPage', () => {
    const emptyProgress = computeChildProgress([]);
    const emptyGames = computeGameProgressList([], GAME_CATALOG, () => 1);

    const loadingHtml = renderWithProviders(
      React.createElement(ChildProgressPage, {
        progress: emptyProgress,
        sessions: [],
        loading: true,
        error: '',
        gameProgressList: emptyGames,
        onNavigateSection: () => {},
        getGameTitle: (id) => id
      })
    );
    expect(loadingHtml).toContain('Loading your progress...');
    expect(loadingHtml).not.toContain('Your Adventure Awaits!');

    const errorHtml = renderWithProviders(
      React.createElement(ChildProgressPage, {
        progress: emptyProgress,
        sessions: [],
        loading: false,
        error: 'Cloud storage is currently unreachable.',
        onRetry: () => {},
        gameProgressList: emptyGames,
        onNavigateSection: () => {},
        getGameTitle: (id) => id
      })
    );
    expect(errorHtml).toContain('Could Not Load Progress');
    expect(errorHtml).toContain('Cloud storage is currently unreachable.');
    expect(errorHtml).toContain('Try Again');

    const rewardsErrorHtml = renderWithProviders(
      React.createElement(ChildRewardsPage, {
        progress: emptyProgress,
        loading: false,
        error: 'Unable to load saved sessions right now.',
        onRetry: () => {},
        onNavigateSection: () => {}
      })
    );
    expect(rewardsErrorHtml).toContain('Could Not Load Rewards');
    expect(rewardsErrorHtml).toContain('Try Again');
  });

  it('renders ErrorBoundary calm fallback UI when state hasError is true without leaking stack traces', () => {
    const boundary = new ErrorBoundary({});
    boundary.state = { hasError: true };
    const html = renderToStaticMarkup(boundary.render());
    expect(html).toContain('Something paused unexpectedly');
    expect(html).toContain('Reload Luma');
    expect(html).not.toContain('Error:');
  });
});
