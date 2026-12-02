import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  CalendarDays,
  ArrowUpRight,
} from 'lucide-react';
import {
  calcEntryBest1RM,
  calcEntryVolume,
  exportWorkoutsToCSV,
  formatReadableDate,
  toDateKey,
} from '../utils/workoutMath';

export default function HistoryTab({ logsByDate, onJumpToDate }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [focusedDate, setFocusedDate] = useState(toDateKey(now));

  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const focusedEntries = logsByDate[focusedDate] || [];

  return (
    <div className="p-4 space-y-4 pb-24 max-w-2xl mx-auto">
      {/* Header + CSV Export */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-emerald-400" />
          <h2 className="text-base font-bold text-white">Workout History</h2>
        </div>
        <button
          type="button"
          onClick={() => exportWorkoutsToCSV(logsByDate)}
          className="flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#151A23] border border-slate-800 hover:border-emerald-500/40 text-xs font-semibold text-emerald-400 active:scale-95"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Monthly Calendar */}
      <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            onClick={prevMonth}
            className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h3 className="text-sm font-bold text-white">
            {new Date(year, month).toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
          <button
            type="button"
            onClick={nextMonth}
            className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500 mb-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: startOffset }).map((_, i) => (
            <div key={`e-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const key = toDateKey(new Date(year, month, day));
            const entries = logsByDate[key] || [];
            const hasWorkout = entries.length > 0;
            const isSelected = key === focusedDate;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setFocusedDate(key)}
                className={`h-11 rounded-xl flex flex-col items-center justify-center text-xs font-bold tabular-nums transition-all ${
                  isSelected
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : hasWorkout
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      : 'bg-[#0B0E14]/70 text-slate-400 border border-slate-800/60'
                }`}
              >
                <span>{day}</span>
                {hasWorkout && !isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Summary */}
      <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">
              {formatReadableDate(focusedDate)}
            </h3>
            <p className="text-xs text-slate-400">
              {focusedEntries.length} exercise{focusedEntries.length === 1 ? '' : 's'} logged
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToDate(focusedDate)}
            className="flex items-center gap-1 px-3 h-9 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-95"
          >
            Open in Log
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {focusedEntries.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No exercises recorded on this date.
          </p>
        ) : (
          <div className="space-y-2">
            {focusedEntries.map((e) => {
              const vol = calcEntryVolume(e);
              const best1rm = calcEntryBest1RM(e);
              return (
                <div
                  key={e.id}
                  className="p-3 rounded-xl bg-[#0B0E14] border border-slate-800/80 flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {e.exerciseName}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {e.sets?.length || 0} sets •{' '}
                      {e.trackingType === 'weight_reps'
                        ? `Vol ${Math.round(vol)} kg • Est 1RM ${best1rm} kg`
                        : e.muscleGroup}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400 px-2 py-1 rounded-lg bg-emerald-500/10">
                    {e.muscleGroup}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
