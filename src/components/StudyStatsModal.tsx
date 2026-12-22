import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Clock, Target, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  formatStudyClock,
  formatStudyDuration,
  getPreviousDayMinutes,
  isoDaysAgo,
  loadHourlyStudy,
  todayIso,
  type StudyStats,
} from '../db/cloudSync';
import type { FolioDocument } from '../types/folio';
import { getAllPagesForDoc } from '../db/storage';

interface StudyStatsModalProps {
  open: boolean;
  onClose: () => void;
  stats: StudyStats;
  sessionSeconds?: number;
  extraMinuteSeconds?: number;
  onChangeGoal: (mins: number) => void;
  doc: FolioDocument;
  bookmarksCount: number;
  flashcardsCount: number;
}

const GOAL_OPTIONS = [
  { label: '1h', mins: 60 },
  { label: '2h', mins: 120 },
  { label: '4h', mins: 240 },
  { label: '8h', mins: 480 },
  { label: '12h', mins: 720 },
  { label: '24h', mins: 1440 },
];

export const StudyStatsModal: React.FC<StudyStatsModalProps> = ({
  open,
  onClose,
  stats,
  sessionSeconds = 0,
  extraMinuteSeconds = 0,
  onChangeGoal,
  doc,
  bookmarksCount,
  flashcardsCount,
}) => {
  const [docSummary, setDocSummary] = useState({ strokes: 0, words: 0, stickies: 0, pagesUsed: 0 });
  const [chartWindow, setChartWindow] = useState<7 | 14>(14);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [goalHoursDraft, setGoalHoursDraft] = useState(String(Math.floor(stats.dailyGoalMinutes / 60)));
  const [goalMinsDraft, setGoalMinsDraft] = useState(String(stats.dailyGoalMinutes % 60));

  useEffect(() => {
    setGoalHoursDraft(String(Math.floor(stats.dailyGoalMinutes / 60)));
    setGoalMinsDraft(String(stats.dailyGoalMinutes % 60));
  }, [stats.dailyGoalMinutes]);

  useEffect(() => {
    if (!open) return;
    getAllPagesForDoc(doc.id).then((pages) => {
      let strokes = 0;
      let words = 0;
      let stickies = 0;
      let pagesUsed = 0;
      for (const p of pages) {
        if (p.strokes.length || p.texts.length || (p.stickyNotes?.length || 0)) pagesUsed++;
        strokes += p.strokes.length;
        stickies += p.stickyNotes?.length || 0;
        for (const t of p.texts) {
          words += (t.text || '').trim().split(/\s+/).filter(Boolean).length;
        }
        for (const s of p.stickyNotes || []) {
          words += (s.text || '').trim().split(/\s+/).filter(Boolean).length;
        }
      }
      setDocSummary({ strokes, words, stickies, pagesUsed });
    });
  }, [open, doc.id]);

  const series = useMemo(() => {
    const out: Array<{ iso: string; short: string; label: string; mins: number; isToday: boolean }> = [];
    const today = todayIso();
    const hist = stats.weeklyHistory || {};
    for (let i = chartWindow - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = isoDaysAgo(i);
      const mins = iso === today ? stats.todayMinutes : Math.max(0, Number(hist[iso]) || 0);
      out.push({
        iso,
        short:
          chartWindow === 7
            ? d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3)
            : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).replace(' ', ' '),
        label: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        mins,
        isToday: iso === today,
      });
    }
    return out;
  }, [chartWindow, stats.todayMinutes, stats.weeklyHistory]);

  const heatmapDays = useMemo(() => {
    const out: Array<{ iso: string; label: string; mins: number; isToday: boolean }> = [];
    const today = todayIso();
    const hist = stats.weeklyHistory || {};
    for (let i = 34; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = isoDaysAgo(i);
      const mins = iso === today ? stats.todayMinutes : Math.max(0, Number(hist[iso]) || 0);
      out.push({
        iso,
        label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        mins,
        isToday: iso === today,
      });
    }
    return out;
  }, [stats.todayMinutes, stats.weeklyHistory]);

  const hourlyData = useMemo(() => {
    if (!open) return new Array(24).fill(0) as number[];
    const all = loadHourlyStudy();
    const today = todayIso();
    const totals = new Array(24).fill(0) as number[];
    // Aggregate today first, or recent 7 days if today is empty
    const todayArr = all[today];
    if (todayArr && todayArr.some((v) => v > 0)) {
      return todayArr;
    }
    for (let i = 0; i < 7; i++) {
      const arr = all[isoDaysAgo(i)];
      if (!arr) continue;
      for (let h = 0; h < 24; h++) totals[h] += Number(arr[h]) || 0;
    }
    return totals;
  }, [open, stats.todayMinutes]);

  if (!open) return null;

  const todaySec = stats.todayMinutes * 60 + extraMinuteSeconds;
  const yesterdayMins = getPreviousDayMinutes(stats);
  const deltaYesterday = stats.todayMinutes - yesterdayMins;
  const prevSeries = series.slice(0, -1);
  const prevPeriodAvg =
    prevSeries.length > 0 ? Math.round(prevSeries.reduce((s, d) => s + d.mins, 0) / prevSeries.length) : 0;
  const periodTotal = series.reduce((s, d) => s + d.mins, 0);
  const goalMins = Math.max(5, Math.min(1440, stats.dailyGoalMinutes));
  const goalPct = Math.min(100, Math.round((todaySec / (goalMins * 60)) * 1000) / 10);
  const remainingMins = Math.max(0, goalMins - stats.todayMinutes);

  const activeDays35 = heatmapDays.filter((d) => d.mins > 0).length;
  const bestDay35 = Math.max(0, ...heatmapDays.map((d) => d.mins));
  const avgDaily35 = Math.round(heatmapDays.reduce((s, d) => s + d.mins, 0) / 35);

  // Peak hour
  let peakHour = -1;
  let peakHourMins = 0;
  hourlyData.forEach((v, idx) => {
    if (v > peakHourMins) {
      peakHourMins = v;
      peakHour = idx;
    }
  });
  const hourlyMax = Math.max(10, ...hourlyData);
  const formatHourLabel = (h: number) => {
    const suffix = h < 12 ? 'a' : 'p';
    const hr = h % 12 === 0 ? 12 : h % 12;
    return `${hr}${suffix}`;
  };

  // Time left today before midnight
  const now = new Date();
  const minsLeftInDay = Math.max(1, (23 - now.getHours()) * 60 + (60 - now.getMinutes()));

  // Honest data-driven study insights
  const insights: string[] = [];
  if (stats.todayMinutes >= goalMins) {
    insights.push(`Target reached: you logged ${formatStudyDuration(stats.todayMinutes)} against your ${formatStudyDuration(goalMins)} goal.`);
  } else if (remainingMins > minsLeftInDay) {
    insights.push(
      `Your remaining target (${formatStudyDuration(remainingMins)}) exceeds the ${formatStudyDuration(minsLeftInDay)} left today — consider adjusting your target or splitting it across tomorrow.`
    );
  } else if (stats.todayMinutes > 0) {
    insights.push(
      `${formatStudyDuration(remainingMins)} left to reach your ${formatStudyDuration(goalMins)} goal with ${formatStudyDuration(minsLeftInDay)} remaining today.`
    );
  } else {
    insights.push(`Start writing in any notebook to trigger the auto-timer and begin filling today's ${formatStudyDuration(goalMins)} goal bar.`);
  }

  if (yesterdayMins > 0) {
    insights.push(
      deltaYesterday >= 0
        ? `You are ${formatStudyDuration(deltaYesterday)} ahead of yesterday (${formatStudyDuration(yesterdayMins)}).`
        : `${formatStudyDuration(Math.abs(deltaYesterday))} behind yesterday (${formatStudyDuration(yesterdayMins)}) so far.`
    );
  } else if (prevPeriodAvg > 0) {
    insights.push(`Your previous ${chartWindow - 1}-day average is ${formatStudyDuration(prevPeriodAvg)} per day.`);
  }

  if (peakHour >= 0) {
    insights.push(`Your strongest logged focus window is around ${formatHourLabel(peakHour)}–${formatHourLabel((peakHour + 1) % 24)} (${peakHourMins}m).`);
  }

  // SVG chart dimensions
  const chartW = 560;
  const chartH = 190;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const maxVal = Math.max(goalMins, prevPeriodAvg, ...series.map((s) => s.mins), 60);
  const yFor = (m: number) => padT + innerH - Math.min(1, Math.max(0, m / maxVal)) * innerH;
  const slotW = innerW / Math.max(1, series.length);
  const barW = Math.min(34, Math.max(10, slotW * 0.56));
  const yGoal = yFor(goalMins);
  const yAvg = yFor(prevPeriodAvg);
  const yTicks = [0, Math.round(maxVal / 2), maxVal];
  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;

  const applyCustomGoal = () => {
    const h = Math.max(0, Math.min(24, Number.parseInt(goalHoursDraft, 10) || 0));
    const m = Math.max(0, Math.min(59, Number.parseInt(goalMinsDraft, 10) || 0));
    onChangeGoal(Math.max(5, Math.min(1440, h * 60 + (h === 24 ? 0 : m))));
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/55 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col text-xs"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Study Analytics &amp; Comparison
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close analytics"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto studio-scroll space-y-5">
          {/* Primary Comparison KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1 pb-2 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 sm:pr-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Studied today</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatStudyClock(todaySec)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {goalPct}% of goal
              </div>
            </div>

            <div className="space-y-1 pb-2 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 sm:pr-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Yesterday</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatStudyDuration(yesterdayMins)}
              </div>
              <div
                className={`text-[11px] font-mono tabular-nums flex items-center gap-1 ${
                  deltaYesterday >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {deltaYesterday >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {deltaYesterday >= 0 ? '+' : '−'}
                {formatStudyDuration(Math.abs(deltaYesterday))} vs prev
              </div>
            </div>

            <div className="space-y-1 sm:border-r border-slate-200 dark:border-slate-800 sm:pr-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">New target goal</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {formatStudyDuration(goalMins)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {remainingMins === 0 ? 'Target met' : `${formatStudyDuration(remainingMins)} left`}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">This session</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatStudyClock(sessionSeconds)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {stats.streakDays}d streak
              </div>
            </div>
          </div>

          {/* Interactive SVG Multi-Series Comparison Chart */}
          <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Actual vs. Previous Average vs. New Target
                </h3>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2 rounded-[2px] bg-blue-600 inline-block" />
                    Today / Actual
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 border-t-2 border-dashed border-amber-500 inline-block" />
                    Prev avg ({formatStudyDuration(prevPeriodAvg)})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 border-t-2 border-emerald-600 inline-block" />
                    New goal ({formatStudyDuration(goalMins)})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {([7, 14] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setChartWindow(w);
                      setHoveredIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      chartWindow === w
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {w} days
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full min-w-[320px] h-48 select-none"
                role="img"
                aria-label="Study time comparison chart showing actual studied time, previous period average, and new goal"
              >
                {/* Y-axis gridlines */}
                {yTicks.map((t, i) => {
                  const y = yFor(t);
                  return (
                    <g key={i}>
                      <line
                        x1={padL}
                        x2={chartW - padR}
                        y1={y}
                        y2={y}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeWidth={1}
                      />
                      <text
                        x={padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[9px] font-mono tabular-nums"
                      >
                        {t >= 60 ? `${Math.round((t / 60) * 10) / 10}h` : `${t}m`}
                      </text>
                    </g>
                  );
                })}

                {/* Bars */}
                {series.map((pt, i) => {
                  const cx = padL + i * slotW + slotW / 2;
                  const x = cx - barW / 2;
                  const barTop = yFor(pt.mins);
                  const barH = Math.max(pt.mins > 0 ? 4 : 2, padT + innerH - barTop);
                  const isHovered = hoveredIdx === i;
                  const metGoal = pt.mins >= goalMins;
                  return (
                    <g
                      key={pt.iso}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(i)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={padL + i * slotW}
                        y={padT}
                        width={slotW}
                        height={innerH}
                        fill="transparent"
                      />
                      <rect
                        x={x}
                        y={padT + innerH - barH}
                        width={barW}
                        height={barH}
                        rx={3}
                        className={
                          pt.isToday
                            ? 'fill-blue-600 dark:fill-blue-500'
                            : metGoal
                            ? 'fill-emerald-500'
                            : pt.mins > 0
                            ? 'fill-slate-400 dark:fill-slate-600'
                            : 'fill-slate-200 dark:fill-slate-800'
                        }
                        opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                      />
                      {(chartWindow === 7 || i % 2 === 0 || pt.isToday) && (
                        <text
                          x={cx}
                          y={chartH - 9}
                          textAnchor="middle"
                          className={`text-[9px] font-mono ${
                            pt.isToday
                              ? 'fill-blue-600 dark:fill-blue-400 font-semibold'
                              : 'fill-slate-400'
                          }`}
                        >
                          {pt.isToday ? 'Today' : pt.short.split(' ')[1] || pt.short}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Previous Period Average Reference Line */}
                {prevPeriodAvg > 0 && (
                  <line
                    x1={padL}
                    x2={chartW - padR}
                    y1={yAvg}
                    y2={yAvg}
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                )}

                {/* New Daily Goal Reference Line */}
                <line
                  x1={padL}
                  x2={chartW - padR}
                  y1={yGoal}
                  y2={yGoal}
                  stroke="#059669"
                  strokeWidth={1.5}
                />
              </svg>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums min-h-[18px]">
              {activePoint ? (
                <span>
                  {activePoint.label}: <strong>{formatStudyDuration(activePoint.mins)}</strong> ·{' '}
                  {Math.round((activePoint.mins / goalMins) * 100)}% of new goal
                </span>
              ) : (
                <span className="text-slate-500">
                  Hover or tap a bar for exact day comparison · {chartWindow}-day total: {formatStudyDuration(periodTotal)}
                </span>
              )}
            </div>
          </section>

          {/* Today vs Previous vs Best vs New Target Horizontal Bars */}
          <section className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Goal &amp; Benchmark Breakdown</h3>
            <div className="space-y-2">
              {[
                { label: 'Studied today', mins: stats.todayMinutes, barCls: 'bg-blue-600' },
                { label: 'Previous day (yesterday)', mins: yesterdayMins, barCls: 'bg-amber-500' },
                { label: 'Best day (last 35 days)', mins: bestDay35, barCls: 'bg-emerald-600' },
                { label: 'New daily target', mins: goalMins, barCls: 'bg-slate-800 dark:bg-slate-200' },
              ].map((row) => {
                const denom = Math.max(goalMins, bestDay35, yesterdayMins, stats.todayMinutes, 60);
                const w = Math.min(100, Math.round((row.mins / denom) * 100));
                return (
                  <div key={row.label} className="grid grid-cols-[140px_1fr_64px] sm:grid-cols-[170px_1fr_72px] items-center gap-3 text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300 truncate">{row.label}</span>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${row.barCls}`} style={{ width: `${row.mins > 0 ? Math.max(2, w) : 0}%` }} />
                    </div>
                    <span className="font-mono tabular-nums text-right text-slate-800 dark:text-slate-100">
                      {formatStudyDuration(row.mins)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Smart Study Insights */}
          <section className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Study Insights</h3>
            <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {insights.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-slate-400 select-none">–</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Custom Daily Goal Editor (5m – 24h) */}
          <section className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Set New Study Target (up to 24h)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={goalHoursDraft}
                  onChange={(e) => setGoalHoursDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && applyCustomGoal()}
                  className="w-14 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center tabular-nums"
                  aria-label="Target hours"
                />
                <span className="text-slate-500">h</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={goalMinsDraft}
                  onChange={(e) => setGoalMinsDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && applyCustomGoal()}
                  className="w-14 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center tabular-nums"
                  aria-label="Target minutes"
                />
                <span className="text-slate-500">m</span>
                <button
                  type="button"
                  onClick={applyCustomGoal}
                  className="px-3 py-1 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                >
                  Apply
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {GOAL_OPTIONS.map((opt) => (
                <button
                  key={opt.mins}
                  type="button"
                  onClick={() => onChangeGoal(opt.mins)}
                  className={`py-1.5 rounded-md border font-mono text-[11px] font-medium transition-colors ${
                    goalMins === opt.mins
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Hourly Focus Rhythm */}
          <section className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px]">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Hourly Focus Distribution</h3>
              <span className="text-slate-500 font-mono tabular-nums">
                {peakHour >= 0 ? `Peak: ${formatHourLabel(peakHour)} (${peakHourMins}m)` : 'Builds as you study'}
              </span>
            </div>
            <div className="grid grid-cols-24 gap-1 items-end h-14">
              {hourlyData.map((m, h) => {
                const hPct = m > 0 ? Math.max(12, Math.round((m / hourlyMax) * 100)) : 6;
                return (
                  <div
                    key={h}
                    title={`${formatHourLabel(h)}: ${m}m`}
                    className={`rounded-t-[2px] transition-colors ${
                      m === 0
                        ? 'bg-slate-100 dark:bg-slate-800'
                        : h === peakHour
                        ? 'bg-blue-600 dark:bg-blue-500'
                        : 'bg-sky-400 dark:bg-sky-600'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
            <div className="flex justify-between text-[9px] font-mono text-slate-400">
              <span>12a</span>
              <span>6a</span>
              <span>12p</span>
              <span>6p</span>
              <span>11p</span>
            </div>
          </section>

          {/* 35-Day Study Habit Consistency Heatmap */}
          <section className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px]">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">35-Day Consistency</h3>
              <span className="text-slate-500 font-mono tabular-nums">
                {activeDays35} active · best {formatStudyDuration(bestDay35)} · avg {avgDaily35}m/d
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {heatmapDays.map((d) => {
                const level =
                  d.mins === 0 ? 0 : d.mins < goalMins * 0.35 ? 1 : d.mins < goalMins * 0.8 ? 2 : 3;
                const cls =
                  level === 0
                    ? 'bg-slate-200 dark:bg-slate-800'
                    : level === 1
                    ? 'bg-emerald-200 dark:bg-emerald-900/80'
                    : level === 2
                    ? 'bg-emerald-400 dark:bg-emerald-600'
                    : 'bg-emerald-600 dark:bg-emerald-400';
                return (
                  <div
                    key={d.iso}
                    title={`${d.label}: ${formatStudyDuration(d.mins)}`}
                    className={`h-4 rounded-[3px] ${cls} ${d.isToday ? 'ring-1 ring-blue-600 dark:ring-blue-400' : ''}`}
                  />
                );
              })}
            </div>
          </section>

          {/* Current Document Summary */}
          <section className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>Pages used: <strong className="text-slate-900 dark:text-slate-100">{docSummary.pagesUsed}/{doc.pageCount}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Ink strokes: <strong className="text-slate-900 dark:text-slate-100">{docSummary.strokes}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Words typed: <strong className="text-slate-900 dark:text-slate-100">{docSummary.words}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Bookmarks: <strong className="text-slate-900 dark:text-slate-100">{bookmarksCount}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Flashcards: <strong className="text-slate-900 dark:text-slate-100">{flashcardsCount}</strong></span>
          </section>
        </div>
      </div>
    </div>
  );
};
