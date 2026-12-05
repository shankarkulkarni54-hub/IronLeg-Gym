import React, { useState } from 'react';
import { RotateCw, Flame, Plus, Layers } from 'lucide-react';

export default function BodyMapSVG({
  trainedMuscles = [],
  trainedBackSubParts = [],
  selectedMuscle = null,
  onSelectMuscle,
  dayStats = { sets: 0, volume: 0, estCalories: 0 },
  onOpenTemplates,
  onOpenAddExercise,
}) {
  const [view, setView] = useState('front');

  const isTrained = (muscle) => trainedMuscles.includes(muscle);
  const isSelected = (muscle) => selectedMuscle === muscle;
  const isBackPartTrained = (part) =>
    trainedBackSubParts.includes(part) ||
    (trainedBackSubParts.length === 0 && isTrained('Back'));

  const getFill = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return 'url(#activeMuscleGrad)';
    if (trained) return 'url(#trainedFiberGrad)';
    return '#1B1F2A';
  };

  const getStroke = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return '#FDBA74';
    if (trained) return '#F97316';
    return '#2D3343';
  };

  const handleTap = (muscle) => {
    if (!onSelectMuscle) return;
    onSelectMuscle(selectedMuscle === muscle ? null : muscle);
  };

  const regionProps = (muscle, trainedOverride = null, label = null) => ({
    fill: getFill(muscle, trainedOverride),
    stroke: getStroke(muscle, trainedOverride),
    strokeWidth: isSelected(muscle) ? 1.8 : 1,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    className:
      'cursor-pointer transition-[fill,stroke] duration-200 ease-athletic hover:brightness-125',
    onClick: () => handleTap(muscle),
    ...(label ? { 'aria-label': label } : {}),
  });

  const filterChips =
    view === 'front'
      ? ['Chest', 'Shoulders', 'Biceps', 'Core', 'Quads', 'Calves', 'Cardio']
      : ['Back', 'Shoulders', 'Triceps', 'Hamstrings', 'Calves', 'Cardio'];

  return (
    <section
      aria-label="Muscle and Daily Output Hub"
      className="bg-gradient-to-b from-[#171A24] via-[#101218] to-[#090A0D] border-b border-white/[0.06] px-4 pt-3 pb-3.5"
    >
      <div className="max-w-xl mx-auto space-y-3">
        {/* Compact Asymmetric Bento Hub */}
        <div className="grid grid-cols-12 gap-3 items-center">
          {/* Left (5 cols): Compact Focal Human Silhouette + Flip */}
          <div className="col-span-5 flex flex-col items-center justify-center relative bg-[#090A0D]/70 border border-white/[0.07] rounded-2xl py-2 px-1">
            <button
              type="button"
              onClick={() => setView((v) => (v === 'front' ? 'back' : 'front'))}
              className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 h-6 rounded-full bg-[#181B23] border border-white/10 text-[9px] font-bold uppercase tracking-wider text-[#F5F5F7] cursor-pointer active:scale-95"
              aria-label={`Switch to ${view === 'front' ? 'back' : 'front'} view`}
            >
              <RotateCw className="w-2.5 h-2.5 text-[#F97316]" />
              {view}
            </button>

            <svg
              viewBox="0 0 240 385"
              className="w-full max-w-[136px] h-48 select-none"
              role="img"
              aria-label={`${view} human anatomical muscle map`}
            >
              <defs>
                <linearGradient id="trainedFiberGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FB923C" stopOpacity="0.92" />
                  <stop offset="55%" stopColor="#F97316" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#C2410C" stopOpacity="0.55" />
                </linearGradient>
                <linearGradient id="activeMuscleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FDBA74" />
                  <stop offset="100%" stopColor="#F97316" />
                </linearGradient>
              </defs>

              <g fill="#12151E" stroke="#2B3242" strokeWidth="1.2" strokeLinejoin="round">
                <path d="M120,14 C109,14 102,23 103,35 C103,44 110,52 120,52 C130,52 137,44 137,35 C138,23 131,14 120,14 Z" />
                <path d="M109,50 C108,58 100,63 83,68 C100,64 140,64 157,68 C140,63 132,58 131,50 Z" />
                <path d="M74,70 C90,64 150,64 166,70 C172,88 164,116 155,138 C149,154 152,172 158,192 C142,202 98,202 82,192 C88,172 91,154 85,138 C76,116 68,88 74,70 Z" />
                <path d="M73,71 C58,74 51,88 50,106 C49,122 44,142 39,162 C36,174 33,186 35,196 C37,202 43,204 46,198 C49,190 50,178 53,168 C58,148 64,132 68,116 C70,104 72,88 74,74 Z" />
                <path d="M167,71 C182,74 189,88 190,106 C191,122 196,142 201,162 C204,174 207,186 205,196 C203,202 197,204 194,198 C191,190 190,178 187,168 C182,148 176,132 172,116 C170,104 168,88 166,74 Z" />
                <path d="M82,192 C78,218 80,252 84,276 C86,296 84,322 86,348 C87,358 83,366 91,368 C99,369 103,362 103,350 C105,326 109,298 110,276 C113,248 116,220 118,198 Z" />
                <path d="M158,192 C162,218 160,252 156,276 C154,296 156,322 154,348 C153,358 157,366 149,368 C141,369 137,362 137,350 C135,326 131,298 130,276 C127,248 124,220 122,198 Z" />
              </g>

              {view === 'front' ? (
                <g>
                  <path d="M74,71 C61,74 54,86 55,101 C63,103 71,97 75,86 Z" {...regionProps('Shoulders')} />
                  <path d="M166,71 C179,74 186,86 185,101 C177,103 169,97 165,86 Z" {...regionProps('Shoulders')} />
                  <path d="M77,74 C92,70 109,73 118,80 C118,95 116,108 106,112 C92,115 79,108 75,95 Z" {...regionProps('Chest')} />
                  <path d="M163,74 C148,70 131,73 122,80 C122,95 124,108 134,112 C148,115 161,108 165,95 Z" {...regionProps('Chest')} />
                  <path d="M55,103 C52,116 51,129 56,138 C63,138 68,125 70,108 C66,102 60,101 55,103 Z" {...regionProps('Biceps')} />
                  <path d="M185,103 C188,116 189,129 184,138 C177,138 172,125 170,108 C174,102 180,101 185,103 Z" {...regionProps('Biceps')} />
                  <path d="M101,116 C113,114 127,114 139,116 C141,134 139,156 135,178 C126,184 114,184 105,178 C101,156 99,134 101,116 Z" {...regionProps('Core')} />
                  <path d="M84,122 C91,120 96,124 98,136 C99,150 98,162 93,172 C87,164 84,145 84,122 Z" {...regionProps('Core')} />
                  <path d="M156,122 C149,120 144,124 142,136 C141,150 142,162 147,172 C153,164 156,145 156,122 Z" {...regionProps('Core')} />
                  <path d="M83,198 C96,194 110,198 115,212 C115,238 111,264 103,275 C92,276 84,262 82,238 C80,218 81,206 83,198 Z" {...regionProps('Quads')} />
                  <path d="M157,198 C144,194 130,198 125,212 C125,238 129,264 137,275 C148,276 156,262 158,238 C160,218 159,206 157,198 Z" {...regionProps('Quads')} />
                  <path d="M86,288 C95,284 104,288 106,304 C106,322 102,338 95,344 C88,338 85,320 86,288 Z" {...regionProps('Calves')} />
                  <path d="M154,288 C145,284 136,288 134,304 C134,322 138,338 145,344 C152,338 155,320 154,288 Z" {...regionProps('Calves')} />
                </g>
              ) : (
                <g>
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
                  <path
                    d="M107,54 C115,52 125,52 133,54 L148,74 C146,92 136,108 120,114 C104,108 94,92 92,74 Z"
                    {...regionProps('Back', isBackPartTrained('Upper / Mid Back'), 'Upper / Mid Back')}
                  />
                  <path
                    d="M78,86 C86,84 95,94 105,112 C108,128 106,144 98,154 C88,142 80,118 78,86 Z"
                    {...regionProps('Back', isBackPartTrained('Lats'), 'Lats')}
                  />
                  <path
                    d="M162,86 C154,84 145,94 135,112 C132,128 134,144 142,154 C152,142 160,118 162,86 Z"
                    {...regionProps('Back', isBackPartTrained('Lats'), 'Lats')}
                  />
                  <path
                    d="M107,118 C115,115 125,115 133,118 C135,138 134,158 129,170 C123,173 117,173 111,170 C106,158 105,138 107,118 Z"
                    {...regionProps('Back', isBackPartTrained('Lower Back / Erectors'), 'Lower Back / Erectors')}
                  />
                  <path d="M55,103 C51,116 51,130 57,140 C64,139 69,124 71,108 C67,102 60,101 55,103 Z" {...regionProps('Triceps')} />
                  <path d="M185,103 C189,116 189,130 183,140 C176,139 171,124 169,108 C173,102 180,101 185,103 Z" {...regionProps('Triceps')} />
                  <path d="M84,180 C98,172 114,176 117,194 C117,228 113,258 104,274 C92,275 84,258 82,232 C80,208 81,192 84,180 Z" {...regionProps('Hamstrings')} />
                  <path d="M156,180 C142,172 126,176 123,194 C123,228 127,258 136,274 C148,275 156,258 158,232 C160,208 159,192 156,180 Z" {...regionProps('Hamstrings')} />
                  <path d="M85,286 C95,280 105,286 107,304 C107,322 102,338 95,345 C87,338 84,318 85,286 Z" {...regionProps('Calves')} />
                  <path d="M155,286 C145,280 135,286 133,304 C133,322 138,338 145,345 C153,338 156,318 155,286 Z" {...regionProps('Calves')} />
                </g>
              )}
            </svg>
          </div>

          {/* Right (7 cols): Hero Telemetry + Actions */}
          <div className="col-span-7 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#8A94A6]">
                  Daily Volume
                </span>
                {trainedMuscles.length > 0 && (
                  <span className="font-mono-nums text-[10px] font-bold text-[#F97316]">
                    {trainedMuscles.length} zone{trainedMuscles.length === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              <div className="font-display text-[42px] font-extrabold text-[#F5F5F7] leading-none mt-0.5 tabular-nums">
                {dayStats.volume.toLocaleString()}
                <span className="font-mono-nums text-xs font-semibold text-[#8A94A6] ml-1">kg</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[#090A0D]/70 border border-white/[0.07] rounded-xl px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A94A6]">
                  Sets
                </div>
                <div className="font-display text-2xl font-extrabold text-[#F5F5F7] leading-none mt-0.5 tabular-nums">
                  {dayStats.sets}
                </div>
              </div>
              <div className="bg-[#090A0D]/70 border border-white/[0.07] rounded-xl px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A94A6] flex items-center gap-1">
                  <Flame className="w-3 h-3 text-[#F97316] shrink-0" />
                  Est. Burn
                </div>
                <div className="font-display text-2xl font-extrabold text-[#F97316] leading-none mt-0.5 tabular-nums whitespace-nowrap">
                  ~{dayStats.estCalories}
                  <span className="font-mono-nums text-[10px] font-semibold text-[#8A94A6] ml-0.5">kcal</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenAddExercise}
                className="flex-1 h-11 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider cursor-pointer active:scale-[0.97] transition-[transform,background-color] duration-150 ease-athletic flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Add Lift
              </button>
              <button
                type="button"
                onClick={onOpenTemplates}
                className="w-11 h-11 rounded-full bg-white/[0.05] border border-white/10 hover:border-white/25 text-[#F5F5F7] flex items-center justify-center cursor-pointer active:scale-[0.97] shrink-0"
                title="Workout Templates"
                aria-label="Workout Templates"
              >
                <Layers className="w-4 h-4 text-[#F97316]" />
              </button>
            </div>
          </div>
        </div>

        {/* Single-line Inline Muscle Zone Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onSelectMuscle && onSelectMuscle(null)}
            className={`px-3 h-7 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              !selectedMuscle
                ? 'bg-[#F5F5F7] text-[#090A0D]'
                : 'bg-white/[0.04] text-[#8A94A6] hover:text-[#F5F5F7]'
            }`}
          >
            All
          </button>
          {filterChips.map((m) => {
            const active = isSelected(m);
            const trained = isTrained(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleTap(m)}
                className={`px-3 h-7 rounded-full text-[11px] font-bold shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F97316] text-[#090A0D]'
                    : trained
                      ? 'bg-orange-500/15 text-orange-300 border border-orange-500/35'
                      : 'bg-white/[0.04] text-[#8A94A6] hover:text-[#F5F5F7]'
                }`}
              >
                {trained && !active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
                )}
                <span>{m}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
