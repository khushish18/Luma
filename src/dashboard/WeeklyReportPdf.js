import { jsPDF } from 'jspdf';
import {
  computeCaregiverKpis,
  computeCaregiverGameAnalytics,
  generateCaregiverInsights,
  filterSessionsByDateRange,
  hasMeaningfulReactionTime,
  CAREGIVER_GAMES_META
} from '../engine/caregiverAnalytics';

export function buildCaregiverReportData(user, sessions = [], options = {}) {
  const {
    dateRange = '7d',
    gameFilter = 'all',
    getLevelFn = () => 1,
    referenceDate = new Date()
  } = options;

  const childName = user?.displayName || 'Young Learner';
  const dateFiltered = filterSessionsByDateRange(sessions, dateRange, referenceDate);
  const filtered =
    gameFilter && gameFilter !== 'all'
      ? dateFiltered.filter((s) => s.gameId === gameFilter)
      : dateFiltered;

  const kpis = computeCaregiverKpis(sessions, filtered, referenceDate);
  const allGameAnalytics = computeCaregiverGameAnalytics(dateFiltered, getLevelFn);
  const gameAnalytics =
    gameFilter && gameFilter !== 'all'
      ? allGameAnalytics.filter((g) => g.id === gameFilter)
      : allGameAnalytics;

  const insights = generateCaregiverInsights(
    gameFilter && gameFilter !== 'all'
      ? sessions.filter((s) => s.gameId === gameFilter)
      : sessions,
    referenceDate
  );

  const rangeLabel =
    dateRange === '7d'
      ? 'Last 7 Days'
      : dateRange === '30d'
      ? 'Last 30 Days'
      : 'All Time';

  const endStr = referenceDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  let reportingPeriod = `${rangeLabel} (through ${endStr})`;
  if (dateRange === '7d' || dateRange === '30d') {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - (dateRange === '7d' ? 6 : 29));
    const startStr = start.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
    reportingPeriod = `${rangeLabel}: ${startStr} – ${endStr}`;
  }

  const activityScope =
    gameFilter && gameFilter !== 'all'
      ? CAREGIVER_GAMES_META.find((g) => g.id === gameFilter)?.label || gameFilter
      : 'All 8 Activities';

  const recentSessions = [...filtered]
    .sort(
      (a, b) =>
        new Date(b.completedAt || b.timestamp) - new Date(a.completedAt || a.timestamp)
    )
    .slice(0, 20);

  return {
    childName,
    generatedDate: referenceDate.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }),
    reportingPeriod,
    activityScope,
    gameFilter,
    dateRange,
    kpis,
    gameAnalytics,
    insights,
    recentSessions
  };
}

/**
 * Generates an accessible, non-diagnostic Caregiver Progress Report PDF from genuine sessions.
 * Returns { ok: true, fileName, report } on success or { ok: false, message } on failure.
 */
export function exportCaregiverReportPdf(user, sessions = [], options = {}) {
  try {
    const doc =
      options.doc ||
      new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

    const report = buildCaregiverReportData(user, sessions, options);
    const {
      childName,
      generatedDate,
      reportingPeriod,
      activityScope,
      kpis,
      gameAnalytics,
      recentSessions
    } = report;

    // Header Banner
    doc.setFillColor(40, 90, 71);
    doc.rect(0, 0, 210, 36, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Luma — Caregiver Progress Report', 14, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Learner: ${childName} | Generated: ${generatedDate}`, 14, 23);
    doc.text(`Reporting Period: ${reportingPeriod} | Scope: ${activityScope}`, 14, 30);

    // Section 1: Summary KPIs
    doc.setTextColor(32, 35, 68);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('1. Practice Overview', 14, 46);

    doc.setDrawColor(220, 230, 220);
    doc.setFillColor(250, 246, 238);
    doc.roundedRect(14, 50, 182, 32, 3, 3, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`• Completed Sessions: ${kpis.totalSessions}`, 20, 59);
    doc.text(`• Active Practice Time: ${kpis.totalActiveMinutes} min`, 20, 66);
    doc.text(`• Current Streak: ${kpis.currentStreakDays} day(s)`, 20, 73);
    doc.text(
      `• Average Accuracy: ${kpis.averageAccuracy !== null ? `${kpis.averageAccuracy}%` : '--'}`,
      108,
      59
    );
    doc.text(
      `• Timed Avg Reaction: ${
        kpis.averageReactionTime !== null ? `${kpis.averageReactionTime}ms` : '--'
      }`,
      108,
      66
    );
    doc.text(`• Games Explored: ${kpis.gamesExplored} / ${kpis.totalAvailableGames}`, 108, 73);

    // Section 2: Game-Wise Summary & Adaptive Levels
    let y = 93;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('2. Game-Wise Summary & Adaptive Level History', 14, y);
    y += 6;

    doc.setFillColor(216, 235, 215);
    doc.rect(14, y, 182, 7.5, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 90, 71);
    doc.text('Activity', 17, y + 5);
    doc.text('Sessions', 64, y + 5);
    doc.text('Level', 84, y + 5);
    doc.text('Avg Acc', 102, y + 5);
    doc.text('Best Score', 124, y + 5);
    doc.text('Adaptive History', 150, y + 5);
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(32, 35, 68);
    gameAnalytics.forEach((g) => {
      doc.text(g.title, 17, y + 4.5);
      doc.text(String(g.completedSessions), 68, y + 4.5);
      doc.text(`L${g.currentLevel}`, 85, y + 4.5);
      doc.text(g.averageAccuracy !== null ? `${g.averageAccuracy}%` : '--', 104, y + 4.5);
      doc.text(g.bestScore !== null ? String(g.bestScore) : '--', 127, y + 4.5);
      doc.text(String(g.levelChangeSummary).substring(0, 28), 150, y + 4.5);
      doc.setDrawColor(238, 233, 224);
      doc.line(14, y + 6.5, 196, y + 6.5);
      y += 6.5;
    });

    // Section 3: Recent Completed Sessions (with clean pagination guard)
    y += 8;
    if (y > 240) {
      doc.addPage();
      y = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('3. Recent Completed Sessions', 14, y);
    y += 6;

    doc.setFillColor(238, 247, 254);
    doc.rect(14, y, 182, 7.5, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(32, 35, 68);
    doc.text('Date', 17, y + 5);
    doc.text('Activity', 46, y + 5);
    doc.text('Level', 96, y + 5);
    doc.text('Score', 114, y + 5);
    doc.text('Accuracy', 134, y + 5);
    doc.text('Avg RT', 156, y + 5);
    doc.text('Duration', 178, y + 5);
    y += 8;

    doc.setFont('helvetica', 'normal');
    if (recentSessions.length === 0) {
      doc.text('No completed practice sessions recorded in this period.', 17, y + 5);
    } else {
      recentSessions.forEach((s) => {
        if (y > 264) {
          doc.addPage();
          y = 20;
        }
        const dateStr = new Date(s.completedAt || s.timestamp).toLocaleDateString([], {
          month: 'numeric',
          day: 'numeric'
        });
        const rtVal =
          hasMeaningfulReactionTime(s.gameId) && (s.averageReactionTime ?? s.avgReactionTimeMs) > 0
            ? `${s.averageReactionTime ?? s.avgReactionTimeMs}ms`
            : '--';
        doc.text(dateStr, 17, y + 4.5);
        doc.text(String(s.gameName || s.gameTitle || s.gameId).substring(0, 22), 46, y + 4.5);
        doc.text(`L${s.difficultyLevel ?? s.level ?? 1}`, 97, y + 4.5);
        doc.text(String(s.score ?? 0), 115, y + 4.5);
        doc.text(`${s.accuracy ?? 0}%`, 136, y + 4.5);
        doc.text(rtVal, 157, y + 4.5);
        doc.text(`${s.duration ?? s.durationSeconds ?? 0}s`, 180, y + 4.5);
        doc.setDrawColor(238, 233, 224);
        doc.line(14, y + 6.5, 196, y + 6.5);
        y += 6.5;
      });
    }

    // Disclaimer Footer on last page
    doc.setFontSize(8);
    doc.setTextColor(124, 131, 158);
    doc.text(
      'Note: Luma is a supportive educational practice tool. Adaptive levels and accuracy metrics reflect task pacing only',
      14,
      279
    );
    doc.text(
      'and do not diagnose, measure intelligence, or indicate clinical severity.',
      14,
      284
    );

    const fileName = `Luma_Caregiver_Report_${childName.replace(/\s+/g, '_')}.pdf`;
    doc.save(fileName);
    return { ok: true, fileName, report };
  } catch (err) {
    console.warn('PDF export failed:', err?.message);
    return {
      ok: false,
      message: 'Could not generate the PDF report right now. Please try again.'
    };
  }
}
