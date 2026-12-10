import React from 'react';
import {
  AccuracyTrendChart,
  ReactionTimeChart,
  WeeklyPatternChart
} from './ChartComponents';

export function ChildProgressCharts({ completedSessions = [], weeklyActivity = [] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="bg-white rounded-3xl border border-luma-border p-5 shadow-luma-sm flex flex-col justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-luma-navy">Weekly Activity</h2>
          <p className="text-xs text-luma-navy-soft mb-3">
            Completed sessions &amp; practice duration (min) across the last 7 days
          </p>
        </div>
        <div className="h-52">
          <WeeklyPatternChart sessions={completedSessions} weeklyData={weeklyActivity} />
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-luma-border p-5 shadow-luma-sm flex flex-col justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-luma-navy">Accuracy Trend</h2>
          <p className="text-xs text-luma-navy-soft mb-3">Session accuracy progression</p>
        </div>
        <div className="h-52">
          <AccuracyTrendChart sessions={completedSessions} />
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-luma-border p-5 shadow-luma-sm flex flex-col justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-luma-navy">Response Speed</h2>
          <p className="text-xs text-luma-navy-soft mb-3">Average reaction time (ms)</p>
        </div>
        <div className="h-52">
          <ReactionTimeChart sessions={completedSessions} />
        </div>
      </div>
    </div>
  );
}
