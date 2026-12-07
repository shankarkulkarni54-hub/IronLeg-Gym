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
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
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
    <div className="pb-28 max-w-xl mx-auto">
      {/* Open Calendar Stage */}
      <div className="bg-[#090A0D] border-b border-white/[0.06] px-4 py-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#949BA8]" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-[#F5F5F7]">
              Training logbook
            </h2>
          </div>
          <button
            type="button"
            onClick={() => exportWorkoutsToCSV(logsByDate)}
            className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#12141A] border border-white/[0.08] hover:bg-[#181B23] text-xs font-medium text-[#F5F5F7] cursor-pointer active:scale-95 transition-colors"
          >
            <Download className="w-4 h-4 text-[#949BA8]" strokeWidth={1.75} />
            Export CSV
          </button>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={prevMonth}
            className="w-9 h-9 rounded-lg bg-[#12141A] border border-white/[0.08] flex items-center justify-center text-[#949BA8] hover:text-[#F5F5F7] cursor-pointer active:scale-95 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <h3 className="text-base font-semibold text-[#F5F5F7]">
            {new Date(year, month).toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
          <button
            type="button"
            onClick={nextMonth}
            className="w-9 h-9 rounded-lg bg-[#12141A] border border-white/[0.08] flex items-center justify-center text-[#949BA8] hover:text-[#F5F5F7] cursor-pointer active:scale-95 transition-colors"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-[#949BA8]">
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
                className={`h-11 rounded-xl flex flex-col items-center justify-center text-xs font-bold font-mono-nums cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#F97316] text-[#090A0D]'
                    : hasWorkout
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      : 'text-[#949BA8] hover:bg-white/[0.04]'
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

      {/* Selected Day Session Drawer */}
      <section className="px-4 py-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F5F5F7]">
              {formatReadableDate(focusedDate)}
            </h3>
            <p className="text-xs text-[#949BA8] font-mono-nums">
              {focusedEntries.length} exercise{focusedEntries.length === 1 ? '' : 's'} logged
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToDate(focusedDate)}
            className="flex items-center gap-1 px-4 h-9 rounded-full bg-[#F97316] text-[#090A0D] text-xs font-extrabold uppercase tracking-wider cursor-pointer active:scale-95"
          >
            Open Log
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {focusedEntries.length === 0 ? (
          <p className="text-xs text-[#949BA8] py-6 text-center border-t border-white/[0.06]">
            No exercises recorded on this date.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
            {focusedEntries.map((e) => {
              const vol = calcEntryVolume(e);
              const best1rm = calcEntryBest1RM(e);
              return (
                <div
                  key={e.id}
                  className="py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#F5F5F7] truncate">
                      {e.exerciseName}
                    </div>
                    <div className="text-[11px] text-[#949BA8] mt-0.5 font-mono-nums">
                      {e.sets?.length || 0} sets •{' '}
                      {e.trackingType === 'weight_reps'
                        ? `Vol ${Math.round(vol)} kg • 1RM ${best1rm} kg`
                        : e.muscleGroup}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-300 px-2.5 py-1 rounded-full bg-orange-500/12 border border-orange-500/25 shrink-0">
                    {e.muscleGroup}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
