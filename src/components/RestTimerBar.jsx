import React, { useEffect, useState } from 'react';
import { Timer, Play, Pause, RotateCcw, X, Volume2 } from 'lucide-react';
import { playTimerBeep } from '../utils/workoutMath';

const PRESETS = [60, 90, 120];

export default function RestTimerBar({
  timerSeconds,
  isRunning,
  defaultDuration,
  onSelectPreset,
  onStart,
  onPause,
  onReset,
  onClose,
  onTick,
}) {
  const [finishedFlash, setFinishedFlash] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    if (timerSeconds <= 0) {
      playTimerBeep();
      setFinishedFlash(true);
      onPause();
      const t = setTimeout(() => setFinishedFlash(false), 3000);
      return () => clearTimeout(t);
    }
    const interval = setInterval(() => {
      onTick();
    }, 1000);
    return () => clearInterval(interval);
  }, [isRunning, timerSeconds, onTick, onPause]);

  const mins = Math.floor(timerSeconds / 60);
  const secs = timerSeconds % 60;
  const formatted = `${mins}:${String(secs).padStart(2, '0')}`;
  const progressPct = defaultDuration > 0 ? Math.min(100, (timerSeconds / defaultDuration) * 100) : 0;

  return (
    <div
      className={`fixed bottom-[76px] left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-40 rounded-2xl border p-3 shadow-2xl transition-colors ${
        finishedFlash
          ? 'bg-emerald-950/95 border-emerald-400'
          : 'bg-[#151A23]/95 backdrop-blur-md border-slate-700/80'
      }`}
    >
      {/* Progress bar */}
      <div className="h-1 w-full bg-[#0B0E14] rounded-full overflow-hidden mb-2.5">
        <div
          className="h-full bg-emerald-500 transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            {finishedFlash ? (
              <Volume2 className="w-5 h-5 text-emerald-400 animate-pulse" />
            ) : (
              <Timer className="w-5 h-5 text-emerald-400" />
            )}
          </div>
          <div>
            <div className="text-xl font-extrabold tabular-nums text-white leading-none">
              {formatted}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {finishedFlash ? 'Rest complete!' : 'Rest Timer'}
            </div>
          </div>
        </div>

        {/* Presets */}
        <div className="flex items-center gap-1">
          {PRESETS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => onSelectPreset(sec)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                defaultDuration === sec
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0B0E14] text-slate-300 border border-slate-800'
              }`}
            >
              {sec}s
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={isRunning ? onPause : onStart}
            className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center active:scale-95"
            aria-label={isRunning ? 'Pause timer' : 'Start timer'}
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-slate-800 text-slate-300 flex items-center justify-center active:scale-95"
            aria-label="Reset timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-slate-800 text-slate-400 flex items-center justify-center active:scale-95"
            aria-label="Close timer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
