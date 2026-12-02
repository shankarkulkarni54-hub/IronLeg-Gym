import React, { useState } from 'react';
import { RotateCw } from 'lucide-react';

export default function BodyMapSVG({
  trainedMuscles = [],
  selectedMuscle = null,
  onSelectMuscle,
}) {
  const [view, setView] = useState('front');

  const isTrained = (muscle) => trainedMuscles.includes(muscle);
  const isSelected = (muscle) => selectedMuscle === muscle;

  const getFill = (muscle) => {
    if (isSelected(muscle)) return '#10B981';
    if (isTrained(muscle)) return 'rgba(16, 185, 129, 0.55)';
    return '#1E2532';
  };

  const getStroke = (muscle) => {
    if (isSelected(muscle)) return '#34D399';
    if (isTrained(muscle)) return '#10B981';
    return '#334155';
  };

  const handleTap = (muscle) => {
    if (!onSelectMuscle) return;
    onSelectMuscle(selectedMuscle === muscle ? null : muscle);
  };

  const regionProps = (muscle) => ({
    fill: getFill(muscle),
    stroke: getStroke(muscle),
    strokeWidth: isSelected(muscle) ? 2 : 1.2,
    className:
      'cursor-pointer transition-all duration-200 hover:brightness-125 active:scale-[0.99]',
    onClick: () => handleTap(muscle),
  });

  return (
    <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-3.5">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Muscle Map
          </h3>
          <p className="text-[11px] text-slate-500">
            {selectedMuscle
              ? `Filtering: ${selectedMuscle}`
              : trainedMuscles.length > 0
                ? `${trainedMuscles.length} muscle group${trainedMuscles.length > 1 ? 's' : ''} trained`
                : 'Tap a muscle to filter'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedMuscle && (
            <button
              type="button"
              onClick={() => onSelectMuscle(null)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 active:scale-95"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setView((v) => (v === 'front' ? 'back' : 'front'))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B0E14] border border-slate-800 text-xs font-medium text-slate-200 hover:border-slate-700 active:scale-95"
          >
            <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
            {view === 'front' ? 'Front' : 'Back'}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4">
        <svg
          viewBox="0 0 220 340"
          className="w-44 h-64 select-none"
          role="img"
          aria-label={`${view} anatomical muscle map`}
        >
          {/* Silhouette Base */}
          <g fill="#0F131B" stroke="#1E293B" strokeWidth="1.2">
            {/* Head & Neck */}
            <circle cx="110" cy="28" r="18" />
            <rect x="101" y="45" width="18" height="12" rx="4" />
            {/* Torso outline */}
            <path d="M68,62 Q110,54 152,62 L145,155 Q110,165 75,155 Z" />
            {/* Pelvis */}
            <path d="M75,155 L145,155 L148,185 L72,185 Z" />
            {/* Left & Right Forearms */}
            <path d="M44,122 L32,175 L46,178 L58,128 Z" />
            <path d="M176,122 L188,175 L174,178 L162,128 Z" />
            {/* Hands */}
            <ellipse cx="37" cy="186" rx="7" ry="10" />
            <ellipse cx="183" cy="186" rx="7" ry="10" />
          </g>

          {view === 'front' ? (
            <g>
              {/* Shoulders (Front Delts) */}
              <path d="M68,62 Q52,65 48,88 L66,92 L72,66 Z" {...regionProps('Shoulders')} />
              <path d="M152,62 Q168,65 172,88 L154,92 L148,66 Z" {...regionProps('Shoulders')} />

              {/* Chest (Pectorals) */}
              <path d="M73,68 L108,72 L108,104 Q88,108 72,96 Z" {...regionProps('Chest')} />
              <path d="M147,68 L112,72 L112,104 Q132,108 148,96 Z" {...regionProps('Chest')} />

              {/* Biceps */}
              <path d="M48,90 L65,94 L60,126 L44,122 Z" {...regionProps('Biceps')} />
              <path d="M172,90 L155,94 L160,126 L176,122 Z" {...regionProps('Biceps')} />

              {/* Core (Abs + Obliques) */}
              <rect x="92" y="108" width="16" height="14" rx="3" {...regionProps('Core')} />
              <rect x="112" y="108" width="16" height="14" rx="3" {...regionProps('Core')} />
              <rect x="92" y="125" width="16" height="14" rx="3" {...regionProps('Core')} />
              <rect x="112" y="125" width="16" height="14" rx="3" {...regionProps('Core')} />
              <rect x="93" y="142" width="15" height="16" rx="3" {...regionProps('Core')} />
              <rect x="112" y="142" width="15" height="16" rx="3" {...regionProps('Core')} />

              {/* Quads */}
              <path d="M72,186 L106,186 L101,255 L75,255 Z" {...regionProps('Quads')} />
              <path d="M114,186 L148,186 L145,255 L119,255 Z" {...regionProps('Quads')} />

              {/* Calves (Front/Tibialis-Gastroc) */}
              <path d="M76,264 L100,264 L96,322 L78,322 Z" {...regionProps('Calves')} />
              <path d="M120,264 L144,264 L142,322 L124,322 Z" {...regionProps('Calves')} />
            </g>
          ) : (
            <g>
              {/* Rear Shoulders */}
              <path d="M68,62 Q52,65 48,88 L66,92 L72,66 Z" {...regionProps('Shoulders')} />
              <path d="M152,62 Q168,65 172,88 L154,92 L148,66 Z" {...regionProps('Shoulders')} />

              {/* Back (Traps + Lats + Mid-Back) */}
              <path d="M84,56 L110,52 L136,56 L146,96 L122,146 L98,146 L74,96 Z" {...regionProps('Back')} />

              {/* Triceps */}
              <path d="M48,90 L65,94 L60,126 L44,122 Z" {...regionProps('Triceps')} />
              <path d="M172,90 L155,94 L160,126 L176,122 Z" {...regionProps('Triceps')} />

              {/* Hamstrings (incl. Glutes posterior chain) */}
              <path d="M72,168 L108,168 L103,255 L75,255 Z" {...regionProps('Hamstrings')} />
              <path d="M112,168 L148,168 L145,255 L117,255 Z" {...regionProps('Hamstrings')} />

              {/* Calves */}
              <path d="M75,264 L102,264 L96,322 L78,322 Z" {...regionProps('Calves')} />
              <path d="M118,264 L145,264 L142,322 L124,322 Z" {...regionProps('Calves')} />
            </g>
          )}
        </svg>

        {/* Quick Muscle Pills alongside SVG for thumb precision */}
        <div className="flex flex-col gap-1.5 flex-1 max-w-[130px]">
          {(view === 'front'
            ? ['Chest', 'Shoulders', 'Biceps', 'Core', 'Quads', 'Calves', 'Cardio']
            : ['Back', 'Shoulders', 'Triceps', 'Hamstrings', 'Calves', 'Cardio']
          ).map((m) => {
            const active = isSelected(m);
            const trained = isTrained(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleTap(m)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors active:scale-95 ${
                  active
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : trained
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-[#0B0E14] text-slate-400 border border-slate-800/80 hover:text-slate-200'
                }`}
              >
                <span>{m}</span>
                {trained && !active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
