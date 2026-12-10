import React from 'react';
import { HeroSection } from '../components/home/HeroSection';
import { DailyProgressStrip } from '../components/home/DailyProgressStrip';
import { GamesLibrary, GAME_CATALOG } from './GamesLibrary';

export function GameSelector({
  uid = 'guest',
  onSelectGame,
  getGameLevel,
  progress,
  onNavigateSection,
  selectedCategory = 'all',
  onSelectCategory,
  levelsLoading = false,
  levelsDisabled = false
}) {
  const todayDone = progress?.todayGamesCompleted || 0;
  const dailyGoal = progress?.dailyGoalTarget || 3;
  const starsEarned = progress?.starsEarned || 0;
  const streakDays = progress?.currentStreakDays || 0;

  const playedIds = new Set(progress?.playedGameIds || []);
  const lastPlayedId = progress?.recentSessions?.[0]?.gameId;
  const recommendedGame =
    GAME_CATALOG.find((g) => !playedIds.has(g.id)) ||
    GAME_CATALOG.find((g) => g.id !== lastPlayedId) ||
    GAME_CATALOG[0];

  const handleExploreWorld = () => {
    const el = typeof document !== 'undefined' ? document.getElementById('activity-library') : null;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (onNavigateSection) {
      onNavigateSection('games');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* 1. TWO-COLUMN HERO */}
      <HeroSection
        recommendedGame={recommendedGame}
        recommendedLevel={getGameLevel(recommendedGame.id)}
        onStartMission={() => onSelectGame(recommendedGame.id)}
        onExploreWorld={handleExploreWorld}
        levelsLoading={levelsLoading}
        levelsDisabled={levelsDisabled}
      />

      {/* 2. 4-CARD DAILY PROGRESS STRIP */}
      <DailyProgressStrip
        uid={uid}
        todayDone={todayDone}
        dailyGoal={dailyGoal}
        starsEarned={starsEarned}
        streakDays={streakDays}
        onOpenProgress={() => onNavigateSection && onNavigateSection('progress')}
        onOpenRewards={() => onNavigateSection && onNavigateSection('rewards')}
      />

      {/* 3. ACTIVITY LIBRARY DIRECTLY BELOW PROGRESS STRIP */}
      <GamesLibrary
        onSelectGame={onSelectGame}
        getGameLevel={getGameLevel}
        progress={progress}
        selectedCategory={selectedCategory}
        onSelectCategory={onSelectCategory}
        levelsLoading={levelsLoading}
        levelsDisabled={levelsDisabled}
      />
    </div>
  );
}
