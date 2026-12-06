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
  const startDay = (firstOfMonth.getDay() + 6) % 7;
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
    <div className="bg-[#0F211F] border-b border-white/[0.08] px-3.5 py-2.5">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -7))}
              className="w-8 h-8 rounded-lg bg-[#091514] border border-white/10 flex items-center justify-center text-[#86A89E] hover:text-[#F2FBF7] cursor-pointer active:scale-95 transition-[transform,color] duration-150 ease-athletic"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F2FBF7] px-1">
              {formatReadableDate(selectedDate)}
            </span>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 7))}
              className="w-8 h-8 rounded-lg bg-[#091514] border border-white/10 flex items-center justify-center text-[#86A89E] hover:text-[#F2FBF7] cursor-pointer active:scale-95 transition-[transform,color] duration-150 ease-athletic"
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
                className="px-2.5 h-8 rounded-lg bg-orange-500/15 text-orange-300 border border-orange-500/35 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCalendar((s) => !s)}
              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                showCalendar
                  ? 'bg-[#F97316] text-[#091514] border-[#F97316]'
                  : 'bg-[#091514] border-white/10 text-[#86A89E] hover:text-[#F2FBF7]'
              }`}
              aria-label="Toggle full calendar"
            >
              <Calendar className="w-4 h-4" />
            </button>
          </div>
        </div>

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
                className={`py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all duration-150 ease-athletic active:scale-95 ${
                  isSelected
                    ? 'bg-[#F97316] text-[#091514] font-extrabold'
                    : isToday
                      ? 'bg-[#152C29] border border-orange-500/45 text-orange-300'
                      : 'bg-[#091514]/80 border border-white/[0.07] text-[#86A89E] hover:text-[#F2FBF7]'
                }`}
              >
                <span
                  className={`text-[10px] uppercase tracking-wider ${
                    isSelected ? 'text-[#091514] font-extrabold' : 'text-[#86A89E]'
                  }`}
                >
                  {d.dayShort}
                </span>
                <span className="text-sm font-bold font-mono-nums">{d.dayNum}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasWorkout
                      ? isSelected
                        ? 'bg-[#091514]'
                        : 'bg-emerald-400'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {showCalendar && (
          <div className="mt-3 p-3 rounded-2xl bg-[#091514] border border-white/10">
            <div className="flex items-center justify-between mb-2.5">
              <button
                type="button"
                onClick={prevMonth}
                className="w-8 h-8 rounded-lg bg-[#152C29] border border-white/10 flex items-center justify-center text-[#F2FBF7] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-display text-base font-bold text-[#F2FBF7] uppercase tracking-wider">
                {new Date(calYear, calMonth).toLocaleDateString('en-US', {
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                className="w-8 h-8 rounded-lg bg-[#152C29] border border-white/10 flex items-center justify-center text-[#F2FBF7] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#86A89E] mb-1">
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
                    className={`h-9 rounded-lg text-xs font-bold font-mono-nums flex flex-col items-center justify-center cursor-pointer ${
                      isSelected
                        ? 'bg-[#F97316] text-[#091514]'
                        : hasWorkout
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'text-[#86A89E] hover:bg-[#152C29]'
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
    </div>
  );
}
