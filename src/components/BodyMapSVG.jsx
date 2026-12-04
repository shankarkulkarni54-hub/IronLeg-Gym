import React, { useState } from 'react';
import { RotateCw } from 'lucide-react';

export default function BodyMapSVG({
  trainedMuscles = [],
  trainedBackSubParts = [],
  selectedMuscle = null,
  onSelectMuscle,
}) {
  const [view, setView] = useState('front');

  const isTrained = (muscle) => trainedMuscles.includes(muscle);
  const isSelected = (muscle) => selectedMuscle === muscle;
  const isBackPartTrained = (part) =>
    trainedBackSubParts.includes(part) ||
    (trainedBackSubParts.length === 0 && isTrained('Back'));

  const getFill = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return '#10B981';
    if (trained) return 'rgba(16, 185, 129, 0.52)';
    return '#1B2230';
  };

  const getStroke = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return '#6EE7B7';
    if (trained) return '#10B981';
    return '#2D3748';
  };

  const handleTap = (muscle) => {
    if (!onSelectMuscle) return;
    onSelectMuscle(selectedMuscle === muscle ? null : muscle);
  };

  const regionProps = (muscle, trainedOverride = null, title = null) => ({
    fill: getFill(muscle, trainedOverride),
    stroke: getStroke(muscle, trainedOverride),
    strokeWidth: isSelected(muscle) ? 1.8 : 1,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    className:
      'cursor-pointer transition-all duration-200 hover:brightness-125 active:scale-[0.99]',
    onClick: () => handleTap(muscle),
    ...(title ? { 'aria-label': title } : {}),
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
          viewBox="0 0 240 385"
          className="w-44 h-68 select-none"
          role="img"
          aria-label={`${view} human anatomical muscle map`}
        >
          {/* Natural Human Silhouette Base */}
          <g fill="#0E131C" stroke="#283548" strokeWidth="1.2" strokeLinejoin="round">
            {/* Head & Jawline */}
            <path d="M120,14 C108,14 102,24 103,35 C103,44 110,52 120,52 C130,52 137,44 137,35 C138,24 132,14 120,14 Z" />
            {/* Neck & Traps */}
            <path d="M109,50 C108,58 100,63 83,68 C100,64 140,64 157,68 C140,63 132,58 131,50 Z" />
            {/* Torso & Hips */}
            <path d="M74,70 C90,64 150,64 166,70 C172,88 164,116 155,138 C149,154 152,172 158,192 C142,202 98,202 82,192 C88,172 91,154 85,138 C76,116 68,88 74,70 Z" />
            {/* Arms + Forearms + Hands */}
            <path d="M73,71 C58,74 51,88 50,106 C49,122 44,142 39,162 C36,174 33,186 35,196 C37,202 43,204 46,198 C49,190 50,178 53,168 C58,148 64,132 68,116 C70,104 72,88 74,74 Z" />
            <path d="M167,71 C182,74 189,88 190,106 C191,122 196,142 201,162 C204,174 207,186 205,196 C203,202 197,204 194,198 C191,190 190,178 187,168 C182,148 176,132 172,116 C170,104 168,88 166,74 Z" />
            {/* Legs + Ankles + Feet */}
            <path d="M82,192 C78,218 80,252 84,276 C86,296 84,322 86,348 C87,358 83,366 91,368 C99,369 103,362 103,350 C105,326 109,298 110,276 C113,248 116,220 118,198 Z" />
            <path d="M158,192 C162,218 160,252 156,276 C154,296 156,322 154,348 C153,358 157,366 149,368 C141,369 137,362 137,350 C135,326 131,298 130,276 C127,248 124,220 122,198 Z" />
          </g>

          {view === 'front' ? (
            <g>
              {/* Front Deltoids (Shoulders) */}
              <path d="M74,71 C61,74 54,86 55,101 C63,103 71,97 75,86 Z" {...regionProps('Shoulders')} />
              <path d="M166,71 C179,74 186,86 185,101 C177,103 169,97 165,86 Z" {...regionProps('Shoulders')} />

              {/* Pectorals (Chest) */}
              <path d="M77,74 C92,70 109,73 118,80 C118,95 116,108 106,112 C92,115 79,108 75,95 Z" {...regionProps('Chest')} />
              <path d="M163,74 C148,70 131,73 122,80 C122,95 124,108 134,112 C148,115 161,108 165,95 Z" {...regionProps('Chest')} />

              {/* Biceps */}
              <path d="M55,103 C52,116 51,129 56,138 C63,138 68,125 70,108 C66,102 60,101 55,103 Z" {...regionProps('Biceps')} />
              <path d="M185,103 C188,116 189,129 184,138 C177,138 172,125 170,108 C174,102 180,101 185,103 Z" {...regionProps('Biceps')} />

              {/* Core (Rectus Abdominis + Obliques) */}
              <path d="M101,116 C113,114 127,114 139,116 C141,134 139,156 135,178 C126,184 114,184 105,178 C101,156 99,134 101,116 Z" {...regionProps('Core')} />
              <path d="M84,122 C91,120 96,124 98,136 C99,150 98,162 93,172 C87,164 84,145 84,122 Z" {...regionProps('Core')} />
              <path d="M156,122 C149,120 144,124 142,136 C141,150 142,162 147,172 C153,164 156,145 156,122 Z" {...regionProps('Core')} />

              {/* Quads */}
              <path d="M83,198 C96,194 110,198 115,212 C115,238 111,264 103,275 C92,276 84,262 82,238 C80,218 81,206 83,198 Z" {...regionProps('Quads')} />
              <path d="M157,198 C144,194 130,198 125,212 C125,238 129,264 137,275 C148,276 156,262 158,238 C160,218 159,206 157,198 Z" {...regionProps('Quads')} />

              {/* Calves */}
              <path d="M86,288 C95,284 104,288 106,304 C106,322 102,338 95,344 C88,338 85,320 86,288 Z" {...regionProps('Calves')} />
              <path d="M154,288 C145,284 136,288 134,304 C134,322 138,338 145,344 C152,338 155,320 154,288 Z" {...regionProps('Calves')} />
            </g>
          ) : (
            <g>
              {/* Rear Deltoids (Shoulders / Rear Delts) */}
              <path
                d="M74,71 C61,74 54,86 55,101 C63,103 71,97 75,86 Z"
                {...regionProps(
                  'Shoulders',
                  isTrained('Shoulders') || trainedBackSubParts.includes('Rear Delts'),
                  'Rear Delts'
                )}
              />
              <path
                d="M166,71 C179,74 186,86 185,101 C177,103 169,97 165,86 Z"
                {...regionProps(
                  'Shoulders',
                  isTrained('Shoulders') || trainedBackSubParts.includes('Rear Delts'),
                  'Rear Delts'
                )}
              />

              {/* Upper / Mid Back (Traps & Rhomboids) */}
              <path
                d="M107,54 C115,52 125,52 133,54 L148,74 C146,92 136,108 120,114 C104,108 94,92 92,74 Z"
                {...regionProps(
                  'Back',
                  isBackPartTrained('Upper / Mid Back'),
                  'Upper / Mid Back'
                )}
              />

              {/* Lats (Latissimus Dorsi V-Taper) */}
              <path
                d="M78,86 C86,84 95,94 105,112 C108,128 106,144 98,154 C88,142 80,118 78,86 Z"
                {...regionProps('Back', isBackPartTrained('Lats'), 'Lats')}
              />
              <path
                d="M162,86 C154,84 145,94 135,112 C132,128 134,144 142,154 C152,142 160,118 162,86 Z"
                {...regionProps('Back', isBackPartTrained('Lats'), 'Lats')}
              />

              {/* Lower Back / Erectors (Lumbar Erector Spinae) */}
              <path
                d="M107,118 C115,115 125,115 133,118 C135,138 134,158 129,170 C123,173 117,173 111,170 C106,158 105,138 107,118 Z"
                {...regionProps(
                  'Back',
                  isBackPartTrained('Lower Back / Erectors'),
                  'Lower Back / Erectors'
                )}
              />

              {/* Triceps */}
              <path d="M55,103 C51,116 51,130 57,140 C64,139 69,124 71,108 C67,102 60,101 55,103 Z" {...regionProps('Triceps')} />
              <path d="M185,103 C189,116 189,130 183,140 C176,139 171,124 169,108 C173,102 180,101 185,103 Z" {...regionProps('Triceps')} />

              {/* Glutes + Hamstrings */}
              <path d="M84,180 C98,172 114,176 117,194 C117,228 113,258 104,274 C92,275 84,258 82,232 C80,208 81,192 84,180 Z" {...regionProps('Hamstrings')} />
              <path d="M156,180 C142,172 126,176 123,194 C123,228 127,258 136,274 C148,275 156,258 158,232 C160,208 159,192 156,180 Z" {...regionProps('Hamstrings')} />

              {/* Calves (Gastrocnemius) */}
              <path d="M85,286 C95,280 105,286 107,304 C107,322 102,338 95,345 C87,338 84,318 85,286 Z" {...regionProps('Calves')} />
              <path d="M155,286 C145,280 135,286 133,304 C133,322 138,338 145,345 C153,338 156,318 155,286 Z" {...regionProps('Calves')} />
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
