import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';
import { HeroSection } from '../src/components/home/HeroSection';
import { GameSelector } from '../src/games/GameSelector';
import { GamesLibrary, GAME_CATALOG } from '../src/games/GamesLibrary';
import { SessionSummaryModal } from '../src/components/SessionSummaryModal';
import { QuickTap } from '../src/games/QuickTap';
import { GoNoGo } from '../src/games/GoNoGo';
import { PatternSequence } from '../src/games/PatternSequence';
import { MemoryMatch } from '../src/games/MemoryMatch';
import { FocusTimer } from '../src/games/FocusTimer';
import { TrailTracker } from '../src/games/TrailTracker';
import { RuleSwitch } from '../src/games/RuleSwitch';
import { CalmMaze } from '../src/games/CalmMaze';
import { ChildView } from '../src/dashboard/ChildView';
import { SessionService } from '../src/firebase/sessions';
import { calculateNextLevelV2 } from '../src/engine/adaptiveEngine';
import { generateSessionSummary } from '../src/engine/summary';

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

function collectElements(node, predicate, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, predicate, acc);
    return acc;
  }
  if (React.isValidElement(node)) {
    if (predicate(node)) acc.push(node);
    if (node.props && node.props.children) {
      collectElements(node.props.children, predicate, acc);
    }
  }
  return acc;
}

function renderWithProviders(element) {
  return renderToStaticMarkup(
    React.createElement(
      AccessibilityProvider,
      null,
      React.createElement(AudioProvider, null, React.createElement(AuthProvider, null, element))
    )
  );
}

describe('Game Launching, All 8 Game Renders & Lifecycle Regression', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('renders every one of the 8 playable games with GameShell entry controls', () => {
    const games = [
      { id: 'quickTap', title: 'Quick Tap', startLabel: 'Start Quick Tap', Component: QuickTap },
      { id: 'goNoGo', title: 'Go / No-Go', startLabel: 'Start Go / No-Go', Component: GoNoGo },
      {
        id: 'patternSequence',
        title: 'Pattern Sequence',
        startLabel: 'Start Pattern Sequence',
        Component: PatternSequence
      },
      { id: 'memoryMatch', title: 'Memory Match', startLabel: 'Start Memory Match', Component: MemoryMatch },
      { id: 'focusTimer', title: 'Focus Timer', startLabel: 'Begin Focus Timer', Component: FocusTimer },
      { id: 'trailTracker', title: 'Trail Tracker', startLabel: 'Start Trail Tracker', Component: TrailTracker },
      { id: 'ruleSwitch', title: 'Rule Switch', startLabel: 'Start Rule Switch', Component: RuleSwitch },
      { id: 'calmMaze', title: 'Calm Maze', startLabel: 'Start Calm Maze', Component: CalmMaze }
    ];

    for (const { title, startLabel, Component } of games) {
      const html = renderWithProviders(
        React.createElement(Component, {
          level: 1,
          onComplete: () => {},
          onExit: () => {}
        })
      );
      expect(html).toContain(title);
      expect(html).toContain('Exit');
      expect(html).toContain(startLabel);
    }
  });

  it('renders GamesLibrary with full-card clickable buttons for all 8 games and invokes onSelectGame', () => {
    const onSelectGame = vi.fn();
    const tree = GamesLibrary({
      onSelectGame,
      getGameLevel: () => 1,
      progress: { playedGameIds: [], recentSessions: [] },
      selectedCategory: 'all',
      onSelectCategory: () => {}
    });

    const cardButtons = collectElements(
      tree,
      (el) => el.type === 'button' && typeof el.props['aria-label'] === 'string' && el.props['aria-label'].startsWith('Play ')
    );

    expect(cardButtons).toHaveLength(8);
    cardButtons.forEach((btn) => btn.props.onClick());
    expect(onSelectGame).toHaveBeenCalledTimes(8);
    expect(onSelectGame.mock.calls.map((c) => c[0])).toEqual(GAME_CATALOG.map((g) => g.id));
  });

  it('renders HeroSection launch controls (Start Today\'s Mission, Explore My World, and Next Up! card)', () => {
    const html = renderWithProviders(
      React.createElement(HeroSection, {
        recommendedGame: GAME_CATALOG[0],
        recommendedLevel: 2,
        onStartMission: () => {},
        onExploreWorld: () => {}
      })
    );

    expect(html).toContain("Start Today&#x27;s Mission");
    expect(html).toContain('Explore My World');
    expect(html).toContain('Next Up!');
    expect(html).toContain(`Play ${GAME_CATALOG[0].title}`);
    expect(html).toContain('Level 2');
  });

  it('renders ChildView and GameSelector cleanly and launches recommended game via GameSelector', () => {
    const childHtml = renderWithProviders(
      React.createElement(ChildView, {
        activeSection: 'home',
        navNonce: 0,
        onChangeSection: () => {},
        onTodayStatsChange: () => {}
      })
    );
    expect(childHtml).toContain('Activity Library');
    expect(childHtml).toContain("Start Today&#x27;s Mission");

    const onSelectGame = vi.fn();
    const onNavigateSection = vi.fn();
    const selectorTree = GameSelector({
      uid: 'child_1',
      onSelectGame,
      getGameLevel: () => 1,
      progress: {
        todayGamesCompleted: 0,
        dailyGoalTarget: 3,
        starsEarned: 0,
        currentStreakDays: 0,
        playedGameIds: [],
        recentSessions: []
      },
      onNavigateSection,
      selectedCategory: 'all',
      onSelectCategory: () => {}
    });

    const hero = collectElements(selectorTree, (el) => el.type === HeroSection)[0];
    hero.props.onStartMission();
    expect(onSelectGame).toHaveBeenCalledWith(GAME_CATALOG[0].id);

    hero.props.onExploreWorld();
    expect(onNavigateSection).toHaveBeenCalledWith('games');
  });

  it('persists session results, updates adaptive level, and renders SessionSummaryModal for all 8 games', async () => {
    const uid = 'qa_child_1';
    for (const game of GAME_CATALOG) {
      const prior = await SessionService.getUserSessions(uid, game.id);
      const currentLevel = SessionService.getUserGameLevel(uid, game.id);
      const adaptive = calculateNextLevelV2(
        currentLevel,
        95,
        prior.map((s) => s.accuracy || 0)
      );
      SessionService.setUserGameLevel(uid, game.id, adaptive.nextLevel);

      const saved = await SessionService.saveSession(uid, {
        gameId: game.id,
        gameTitle: game.title,
        level: currentLevel,
        accuracy: 95,
        avgReactionTimeMs: 410,
        durationSeconds: 30,
        correct: 9,
        incorrect: 1
      });
      const summary = generateSessionSummary(saved, prior);

      const modalHtml = renderWithProviders(
        React.createElement(SessionSummaryModal, {
          isOpen: true,
          summary,
          levelChange: adaptive.change,
          onPlayAgain: () => {},
          onReturnHome: () => {}
        })
      );

      expect(modalHtml).toContain(game.title);
      expect(modalHtml).toContain('95%');
      expect(modalHtml).toContain('Play Again');
      expect(modalHtml).toContain('Home');
    }

    const allSaved = await SessionService.getUserSessions(uid);
    expect(allSaved).toHaveLength(8);
  });
});
