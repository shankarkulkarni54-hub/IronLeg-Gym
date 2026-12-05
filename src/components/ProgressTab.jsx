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
import { Flame, TrendingUp, Dumbbell, Trophy } from 'lucide-react';
import {
  addDays,
  calcEntryBest1RM,
  calcEntryMaxWeight,
  calcEntryVolume,
  toDateKey,
} from '../utils/workoutMath';

const METRICS = [
  { id: 'maxWeight', label: 'Max kg' },
  { id: 'est1RM', label: 'Est. 1RM' },
  { id: 'volume', label: 'Volume' },
];

export default function ProgressTab({ logsByDate }) {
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
    () => heatmapWeeks.flat().filter((cell) => cell.count > 0).length,
    [heatmapWeeks]
  );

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

  const activeExId = loggedExercises.some((e) => e.id === selectedExId)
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
        date: date.slice(5),
        fullDate: date,
        maxWeight,
        est1RM,
        volume: Math.round(volume),
      });
    }
    return points;
  }, [logsByDate, activeExId]);

  const peak1RM = useMemo(
    () => chartData.reduce((m, p) => Math.max(m, p.est1RM || 0), 0),
    [chartData]
  );
  const peakVol = useMemo(
    () => chartData.reduce((m, p) => Math.max(m, p.volume || 0), 0),
    [chartData]
  );

  const getHeatColor = (sets) => {
    if (sets === 0) return 'bg-[#141720] border-white/[0.06]';
    if (sets <= 4) return 'bg-orange-950/90 border-orange-800/60';
    if (sets <= 10) return 'bg-orange-600/85 border-orange-500/70';
    return 'bg-[#F97316] border-orange-300';
  };

  return (
    <div className="pb-28 max-w-xl mx-auto">
      {/* Open Editorial KPI Strip on Gradient Stage */}
      <div className="bg-gradient-to-b from-[#161922] to-[#090A0D] border-b border-white/[0.06] px-4 py-5">
        <div className="grid grid-cols-3 divide-x divide-white/[0.08]">
          <div className="pr-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#8A94A6] flex items-center gap-1">
              <Flame className="w-3 h-3 text-[#F97316]" />
              12W Days
            </div>
            <div className="font-display text-4xl font-extrabold text-[#F5F5F7] mt-1 leading-none tabular-nums">
              {totalWorkouts12W}
            </div>
          </div>
          <div className="px-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#8A94A6] flex items-center gap-1">
              <Trophy className="w-3 h-3 text-[#F97316]" />
              Peak 1RM
            </div>
            <div className="font-display text-4xl font-extrabold text-[#F97316] mt-1 leading-none tabular-nums">
              {peak1RM}
              <span className="font-mono-nums text-xs text-[#8A94A6] ml-0.5">kg</span>
            </div>
          </div>
          <div className="pl-3">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#8A94A6]">
              Best Vol
            </div>
            <div className="font-display text-4xl font-extrabold text-[#F5F5F7] mt-1 leading-none tabular-nums">
              {peakVol.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-6">
        {/* 12-Week Consistency Heatmap (Open Section) */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F5F5F7]">
              12-Week Consistency
            </h2>
            <span className="font-mono-nums text-[11px] font-bold text-[#F97316]">
              84 Days
            </span>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            {heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {week.map((cell) => (
                  <div
                    key={cell.dateKey}
                    title={`${cell.dateKey}: ${cell.totalSets} sets`}
                    className={`aspect-square rounded-sm border ${getHeatColor(cell.totalSets)}`}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-1.5 mt-2.5 text-[10px] text-[#8A94A6]">
            <span>Rest</span>
            <span className="w-2.5 h-2.5 rounded-xs bg-[#141720] border border-white/10" />
            <span className="w-2.5 h-2.5 rounded-xs bg-orange-950/90" />
            <span className="w-2.5 h-2.5 rounded-xs bg-orange-600/85" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#F97316]" />
            <span>Peak</span>
          </div>
        </section>

        <div className="h-px bg-white/[0.07]" />

        {/* Per-Exercise Charts */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#F97316]" />
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F5F5F7]">
              Strength Progression
            </h2>
          </div>

          {loggedExercises.length === 0 ? (
            <div className="py-10 text-center">
              <Dumbbell className="w-9 h-9 text-[#8A94A6] mx-auto mb-2" />
              <p className="text-xs text-[#8A94A6]">
                Log at least one workout to view strength progression charts.
              </p>
            </div>
          ) : (
            <>
              <select
                value={activeExId}
                onChange={(e) => setSelectedExId(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#12141A] border border-white/10 text-sm font-semibold text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
              >
                {loggedExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.muscleGroup})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-1.5 bg-[#12141A] p-1 rounded-full border border-white/10">
                {METRICS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetric(m.id)}
                    className={`h-8 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                      metric === m.id
                        ? 'bg-[#F97316] text-[#090A0D]'
                        : 'text-[#8A94A6] hover:text-[#F5F5F7]'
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
                      <linearGradient id="orangeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F97316" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#F97316" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#8A94A6"
                      tick={{ fontSize: 11, fill: '#8A94A6' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#8A94A6"
                      tick={{ fontSize: 11, fill: '#8A94A6' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#12141A',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F5F5F7',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey={metric}
                      stroke="#F97316"
                      strokeWidth={2.5}
                      fill="url(#orangeGrad)"
                      dot={{ r: 3.5, fill: '#F97316', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#FB923C' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
