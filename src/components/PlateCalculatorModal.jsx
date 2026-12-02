import React, { useState, useMemo } from 'react';
import { X, Disc, Minus, Plus } from 'lucide-react';

const PLATES = [
  { weight: 25, color: 'bg-red-500 border-red-400 text-white', height: 'h-20' },
  { weight: 20, color: 'bg-blue-500 border-blue-400 text-white', height: 'h-18' },
  { weight: 15, color: 'bg-amber-400 border-amber-300 text-slate-950', height: 'h-16' },
  { weight: 10, color: 'bg-emerald-500 border-emerald-400 text-slate-950', height: 'h-14' },
  { weight: 5, color: 'bg-slate-200 border-white text-slate-950', height: 'h-11' },
  { weight: 2.5, color: 'bg-slate-700 border-slate-500 text-white', height: 'h-9' },
  { weight: 1.25, color: 'bg-slate-500 border-slate-400 text-white', height: 'h-7' },
];

const BAR_WEIGHT = 20;

export default function PlateCalculatorModal({ initialWeight = 60, onClose, onApply }) {
  const [targetWeight, setTargetWeight] = useState(
    Math.max(BAR_WEIGHT, Number(initialWeight) || 60)
  );

  const calculation = useMemo(() => {
    const clamped = Math.max(BAR_WEIGHT, Number(targetWeight) || BAR_WEIGHT);
    let remainingPerSide = (clamped - BAR_WEIGHT) / 2;
    const perSide = [];

    for (const plate of PLATES) {
      while (remainingPerSide >= plate.weight - 0.001) {
        perSide.push(plate);
        remainingPerSide = Math.round((remainingPerSide - plate.weight) * 100) / 100;
      }
    }

    const loadedPerSide = perSide.reduce((s, p) => s + p.weight, 0);
    const actualTotal = BAR_WEIGHT + loadedPerSide * 2;
    return { perSide, actualTotal, remainder: remainingPerSide * 2 };
  }, [targetWeight]);

  const adjust = (delta) => {
    setTargetWeight((w) => Math.max(BAR_WEIGHT, Math.round(((Number(w) || BAR_WEIGHT) + delta) * 10) / 10));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-[#151A23] border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-5 pb-safe">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Disc className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">Plate Calculator</h2>
              <p className="text-xs text-slate-400">20 kg Olympic Barbell</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Weight Input & Stepper */}
        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => adjust(-2.5)}
            className="w-12 h-12 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95"
          >
            <Minus className="w-5 h-5" />
          </button>
          <div className="flex-1 relative">
            <input
              type="number"
              step="2.5"
              min={20}
              value={targetWeight}
              onChange={(e) => setTargetWeight(e.target.value)}
              className="w-full h-12 px-4 pr-10 rounded-xl bg-[#0B0E14] border border-slate-800 text-center text-xl font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
              kg
            </span>
          </div>
          <button
            type="button"
            onClick={() => adjust(2.5)}
            className="w-12 h-12 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Presets */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-5">
          {[40, 60, 80, 100, 120, 140, 160].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setTargetWeight(preset)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums shrink-0 ${
                Number(targetWeight) === preset
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0B0E14] text-slate-400 border border-slate-800'
              }`}
            >
              {preset}kg
            </button>
          ))}
        </div>

        {/* Barbell Visual */}
        <div className="bg-[#0B0E14] border border-slate-800/90 rounded-2xl p-4 mb-4">
          <div className="flex items-center justify-center min-h-[96px]">
            {/* Left sleeve */}
            <div className="w-4 h-3 bg-slate-600 rounded-l-sm" />
            {/* Collar */}
            <div className="w-2.5 h-6 bg-slate-400 rounded-xs" />
            {/* Plates on one side */}
            <div className="flex items-center gap-1 mx-1">
              {calculation.perSide.length === 0 ? (
                <span className="text-xs text-slate-500 px-3">Empty Bar (20 kg)</span>
              ) : (
                calculation.perSide.map((p, idx) => (
                  <div
                    key={idx}
                    className={`w-6 ${p.height} ${p.color} border rounded-sm flex items-center justify-center text-[10px] font-bold tabular-nums shadow-md`}
                    title={`${p.weight} kg`}
                  >
                    <span className="-rotate-90 whitespace-nowrap">{p.weight}</span>
                  </div>
                ))
              )}
            </div>
            {/* Barbell shaft */}
            <div className="flex-1 h-2.5 bg-gradient-to-b from-slate-300 to-slate-500 rounded-r-full min-w-[36px]" />
          </div>

          <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-400">Each Side:</span>
            <span className="font-semibold text-emerald-400 tabular-nums">
              {calculation.perSide.length > 0
                ? calculation.perSide.map((p) => `${p.weight}kg`).join(' + ')
                : 'No plates'}
            </span>
          </div>
          {calculation.remainder > 0 && (
            <p className="text-[11px] text-amber-400 mt-1.5 text-right tabular-nums">
              Closest loadable: {calculation.actualTotal} kg
            </p>
          )}
        </div>

        {onApply && (
          <button
            type="button"
            onClick={() => {
              onApply(calculation.actualTotal);
              onClose();
            }}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm active:scale-[0.98] transition-transform"
          >
            Use {calculation.actualTotal} kg
          </button>
        )}
      </div>
    </div>
  );
}
