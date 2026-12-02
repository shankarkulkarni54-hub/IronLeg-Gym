import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Flame, TrendingUp, Dumbbell } from 'lucide-react';
import {
  addDays,
  calcEntryBest1RM,
  calcEntryMaxWeight,
  calcEntryVolume,
  toDateKey,
} from '../utils/workoutMath';

const METRICS = [
  { id: 'maxWeight', label: 'Max Weight (kg)' },
  { id: 'est1RM', label: 'Est. 1RM (kg)' },
  { id: 'volume', label: 'Volume (kg)' },
];

export default function ProgressTab({ logsByDate }) {
  // Build 12-week (84-day) heatmap grid
  const heatmapWeeks = useMemo(() => {
    const today = toDateKey();
    const totalDays = 12 * 7;
    const startDate = addDays(today, -(totalDays - 1));
    const weeks = [];

    for (let w = 0; w < 12; w++) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const dateKey = addDays(startDate, w * 7 + d);
        const entries = logsByDate[dateKey] || [];
        const totalSets = entries.reduce((s, e) => s + (e.sets?.length || 0), 0);
        col.push({ dateKey, totalSets, count: entries.length });
      }
      weeks.push(col);
    }
    return weeks;
  }, [logsByDate]);

  const totalWorkouts12W = useMemo(
    () =>
      heatmapWeeks.flat().filter((cell) => cell.count > 0).length,
    [heatmapWeeks]
  );

  // Logged exercises list for per-exercise analytics
  const loggedExercises = useMemo(() => {
    const map = new Map();
    for (const entries of Object.values(logsByDate)) {
      for (const e of entries) {
        if (!map.has(e.exerciseId)) {
          map.set(e.exerciseId, {
            id: e.exerciseId,
            name: e.exerciseName,
            muscleGroup: e.muscleGroup,
            count: 0,
          });
        }
        map.get(e.exerciseId).count += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [logsByDate]);

  const [selectedExId, setSelectedExId] = useState(
    () => loggedExercises[0]?.id || ''
  );
  const [metric, setMetric] = useState('est1RM');

  const activeExId =
    loggedExercises.some((e) => e.id === selectedExId)
      ? selectedExId
      : loggedExercises[0]?.id || '';

  const chartData = useMemo(() => {
    if (!activeExId) return [];
    const points = [];
    const sortedDates = Object.keys(logsByDate).sort();
    for (const date of sortedDates) {
      const matching = (logsByDate[date] || []).filter(
        (e) => e.exerciseId === activeExId
      );
      if (matching.length === 0) continue;

      let maxWeight = 0;
      let est1RM = 0;
      let volume = 0;
      for (const m of matching) {
        maxWeight = Math.max(maxWeight, calcEntryMaxWeight(m));
        est1RM = Math.max(est1RM, calcEntryBest1RM(m));
        volume += calcEntryVolume(m);
      }

      points.push({
        date: date.slice(5), // MM-DD
        fullDate: date,
        maxWeight,
        est1RM,
        volume: Math.round(volume),
      });
    }
    return points;
  }, [logsByDate, activeExId]);

  const getHeatColor = (sets) => {
    if (sets === 0) return 'bg-[#0B0E14] border-slate-800/80';
    if (sets <= 4) return 'bg-emerald-900/70 border-emerald-700/50';
    if (sets <= 10) return 'bg-emerald-600/80 border-emerald-500/60';
    return 'bg-emerald-400 border-emerald-300';
  };

  return (
    <div className="p-4 space-y-4 pb-24 max-w-2xl mx-auto">
      {/* 12-Week Consistency Heatmap */}
      <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">12-Week Consistency</h2>
          </div>
          <span className="text-xs font-semibold text-emerald-400 tabular-nums">
            {totalWorkouts12W} session{totalWorkouts12W === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-12 gap-1.5">
          {heatmapWeeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1.5">
              {week.map((cell) => (
                <div
                  key={cell.dateKey}
                  title={`${cell.dateKey}: ${cell.totalSets} sets`}
                  className={`aspect-square rounded-sm border ${getHeatColor(
                    cell.totalSets
                  )}`}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-1.5 mt-3 text-[10px] text-slate-500">
          <span>Less</span>
          <span className="w-2.5 h-2.5 rounded-xs bg-[#0B0E14] border border-slate-800" />
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-900/70" />
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600/80" />
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400" />
          <span>More</span>
        </div>
      </div>

      {/* Per-Exercise Charts */}
      <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Strength Analytics</h2>
          </div>
        </div>

        {loggedExercises.length === 0 ? (
          <div className="py-10 text-center">
            <Dumbbell className="w-9 h-9 text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-400">
              Log at least one workout to view strength progression charts.
            </p>
          </div>
        ) : (
          <>
            <select
              value={activeExId}
              onChange={(e) => setSelectedExId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#0B0E14] border border-slate-800 text-sm font-semibold text-white focus:outline-none focus:border-emerald-500"
            >
              {loggedExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.muscleGroup})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-3 gap-1.5">
              {METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetric(m.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition-colors ${
                    metric === m.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#0B0E14] text-slate-400 border border-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="h-56 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#64748B"
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#64748B"
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0E14',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={metric}
                    stroke="#10B981"
                    strokeWidth={2.5}
                    fill="url(#emeraldGrad)"
                    dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: '#34D399' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
