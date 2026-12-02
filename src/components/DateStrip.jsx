import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import {
  addDays,
  formatReadableDate,
  getWeekStrip,
  parseDateKey,
  toDateKey,
} from '../utils/workoutMath';

export default function DateStrip({ selectedDate, onSelectDate, logsByDate }) {
  const [showCalendar, setShowCalendar] = useState(false);
  const weekDays = getWeekStrip(selectedDate);
  const todayKey = toDateKey();

  const selectedObj = parseDateKey(selectedDate);
  const [calYear, setCalYear] = useState(selectedObj.getFullYear());
  const [calMonth, setCalMonth] = useState(selectedObj.getMonth());

  const firstOfMonth = new Date(calYear, calMonth, 1);
  const startDay = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  return (
    <div className="bg-[#151A23] border-b border-slate-800/80 px-3 py-2.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -7))}
            className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-white">
            {formatReadableDate(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, 7))}
            className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate !== todayKey && (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-semibold"
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCalendar((s) => !s)}
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
              showCalendar
                ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                : 'bg-[#0B0E14] border-slate-800 text-slate-300'
            }`}
            aria-label="Toggle full calendar"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 7-day strip */}
      <div className="grid grid-cols-7 gap-1.5">
        {weekDays.map((d) => {
          const isSelected = d.dateStr === selectedDate;
          const isToday = d.dateStr === todayKey;
          const hasWorkout = (logsByDate[d.dateStr] || []).length > 0;
          return (
            <button
              key={d.dateStr}
              type="button"
              onClick={() => onSelectDate(d.dateStr)}
              className={`py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                isSelected
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                  : isToday
                    ? 'bg-[#0B0E14] border border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0B0E14]/70 border border-slate-800/70 text-slate-300'
              }`}
            >
              <span
                className={`text-[10px] uppercase ${
                  isSelected ? 'text-slate-900 font-bold' : 'text-slate-500'
                }`}
              >
                {d.dayShort}
              </span>
              <span className="text-sm font-bold tabular-nums">{d.dayNum}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  hasWorkout
                    ? isSelected
                      ? 'bg-slate-950'
                      : 'bg-emerald-400'
                    : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Full Calendar Picker Dropdown */}
      {showCalendar && (
        <div className="mt-3 p-3 rounded-2xl bg-[#0B0E14] border border-slate-800">
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              className="w-8 h-8 rounded-lg bg-[#151A23] flex items-center justify-center text-slate-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-white uppercase tracking-wider">
              {new Date(calYear, calMonth).toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="w-8 h-8 rounded-lg bg-[#151A23] flex items-center justify-center text-slate-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500 mb-1">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((lbl, idx) => (
              <div key={idx}>{lbl}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startDay }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const key = toDateKey(new Date(calYear, calMonth, dayNum));
              const isSelected = key === selectedDate;
              const hasWorkout = (logsByDate[key] || []).length > 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onSelectDate(key);
                    setShowCalendar(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-semibold tabular-nums flex flex-col items-center justify-center relative ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : hasWorkout
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-300 hover:bg-[#151A23]'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
