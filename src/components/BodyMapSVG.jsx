import React, { useState, useEffect } from 'react';
import { Flame, Plus, Zap, Activity } from 'lucide-react';
import { MUSCLE_GROUPS } from '../data/exercises';

const RUNNER_ZONES = {
  cardio: {
    label: 'Cardio Engine',
    detail: 'Heart & Lungs • Aerobic & VO₂ Max',
  },
  core: {
    label: 'Core Stabilizers',
    detail: 'Trunk & Posture • Rotational Control',
  },
  quads: {
    label: 'Quads & Glutes',
    detail: 'Hip Drive • Knee Extension Power',
  },
  calves: {
    label: 'Calves & Achilles',
    detail: 'Elastic Recoil • Ground Push-Off',
  },
};

export default function BodyMapSVG({
  selectedDate = null,
  trainedMuscles = [],
  trainedBackSubParts = [],
  selectedMuscle = null,
  onSelectMuscle,
  dayStats = { sets: 0, volume: 0, estCalories: 0, cardioMinutes: 0, cardioDistance: 0 },
  onOpenAddExercise,
}) {
  const [viewOverride, setViewOverride] = useState(null); // null | 'anatomy' | 'cardio'
  const [sprintMode, setSprintMode] = useState(false);
  const [activeRunnerZone, setActiveRunnerZone] = useState('cardio');

  useEffect(() => {
    setViewOverride(null);
  }, [selectedDate]);

  const isOnlyCardio = trainedMuscles.length === 1 && trainedMuscles[0] === 'Cardio';
  const hasCardio = trainedMuscles.includes('Cardio');
  const hasStrengthAndCardio = hasCardio && !isOnlyCardio;
  const showCardioRunner =
    viewOverride === 'cardio' ||
    (viewOverride === null && (isOnlyCardio || selectedMuscle === 'Cardio'));
  const showThreeHumans = !showCardioRunner && hasStrengthAndCardio;

  const isTrained = (muscle) => trainedMuscles.includes(muscle);
  const isSelected = (muscle) => selectedMuscle === muscle;
  const isBackPartTrained = (part) =>
    trainedBackSubParts.includes(part) ||
    (trainedBackSubParts.length === 0 && isTrained('Back'));

  const getFill = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return 'url(#activeMuscleGrad)';
    if (trained) return 'url(#trainedFiberGrad)';
    return '#142A27';
  };

  const getStroke = (muscle, trainedOverride = null) => {
    const trained = trainedOverride !== null ? trainedOverride : isTrained(muscle);
    if (isSelected(muscle)) return '#FDBA74';
    if (trained) return '#F97316';
    return '#264C46';
  };

  const handleTap = (muscle) => {
    if (muscle === 'Cardio') {
      setViewOverride(selectedMuscle === 'Cardio' ? null : 'cardio');
    } else if (viewOverride === 'cardio') {
      setViewOverride(null);
    }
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

  const runnerZoneMeta = RUNNER_ZONES[activeRunnerZone] || RUNNER_ZONES.cardio;
  const getRunnerZoneStroke = (zone) =>
    activeRunnerZone === zone ? '#FDBA74' : sprintMode ? '#FB923C' : '#F97316';
  const getRunnerZoneFill = (zone) =>
    activeRunnerZone === zone ? 'url(#activeMuscleGrad)' : 'url(#trainedFiberGrad)';

  const renderBaseSilhouette = () => (
    <g fill="#12151E" stroke="#264C46" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M120,14 C109,14 102,23 103,35 C103,44 110,52 120,52 C130,52 137,44 137,35 C138,23 131,14 120,14 Z" />
      <path d="M109,50 C108,58 100,63 83,68 C100,64 140,64 157,68 C140,63 132,58 131,50 Z" />
      <path d="M74,70 C90,64 150,64 166,70 C172,88 164,116 155,138 C149,154 152,172 158,192 C142,202 98,202 82,192 C88,172 91,154 85,138 C76,116 68,88 74,70 Z" />
      <path d="M73,71 C58,74 51,88 50,106 C49,122 44,142 39,162 C36,174 33,186 35,196 C37,202 43,204 46,198 C49,190 50,178 53,168 C58,148 64,132 68,116 C70,104 72,88 74,74 Z" />
      <path d="M167,71 C182,74 189,88 190,106 C191,122 196,142 201,162 C204,174 207,186 205,196 C203,202 197,204 194,198 C191,190 190,178 187,168 C182,148 176,132 172,116 C170,104 168,88 166,74 Z" />
      <path d="M82,192 C78,218 80,252 84,276 C86,296 84,322 86,348 C87,358 83,366 91,368 C99,369 103,362 103,350 C105,326 109,298 110,276 C113,248 116,220 118,198 Z" />
      <path d="M158,192 C162,218 160,252 156,276 C154,296 156,322 154,348 C153,358 157,366 149,368 C141,369 137,362 137,350 C135,326 131,298 130,276 C127,248 124,220 122,198 Z" />
    </g>
  );

  return (
    <section
      aria-label={showCardioRunner ? 'Interactive Cardio Running Map' : 'Dual Front and Back Muscle Map'}
      className="bg-gradient-to-b from-[#122926] via-[#0C1B19] to-[#091514] border-b border-white/[0.06] px-4 pt-3 pb-4"
    >
      <div className="max-w-xl mx-auto space-y-3">
        {/* Top Full-Width Card: Dual Front & Back Muscle Maps OR Interactive Running Man */}
        <div className="surface-card rounded-3xl p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-extrabold uppercase tracking-wide text-[#F2FBF7] leading-none">
                {showCardioRunner ? 'Cardio Runner' : 'Muscle Map'}
              </h2>
              {(hasCardio || selectedMuscle === 'Cardio') && (
                <div className="inline-flex items-center rounded-full bg-[#091514] border border-white/[0.08] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setViewOverride(hasStrengthAndCardio ? null : 'anatomy');
                      if (selectedMuscle === 'Cardio' && onSelectMuscle) {
                        onSelectMuscle(null);
                      }
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      !showCardioRunner
                        ? 'bg-white/10 text-[#F2FBF7]'
                        : 'text-[#86A89E] hover:text-[#F2FBF7]'
                    }`}
                  >
                    {hasStrengthAndCardio ? 'All 3' : 'Anatomy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewOverride('cardio')}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      showCardioRunner
                        ? 'bg-[#F97316] text-[#091514]'
                        : 'text-[#86A89E] hover:text-[#F2FBF7]'
                    }`}
                  >
                    Runner
                  </button>
                </div>
              )}
            </div>

            {showCardioRunner ? (
              <button
                type="button"
                onClick={() => setSprintMode((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider cursor-pointer active:scale-95 transition-all ${
                  sprintMode
                    ? 'bg-[#F97316] text-[#091514] shadow-[0_0_14px_rgba(249,115,22,0.45)]'
                    : 'bg-orange-500/15 text-orange-300 border border-orange-500/35 hover:bg-orange-500/25'
                }`}
              >
                <Zap className="w-3 h-3" />
                {sprintMode ? 'Sprint Boost' : 'Steady Pace'}
              </button>
            ) : trainedMuscles.length > 0 ? (
              <span className="font-mono-nums text-[11px] font-bold text-[#F97316]">
                {trainedMuscles.length} zone{trainedMuscles.length === 1 ? '' : 's'} active
              </span>
            ) : (
              <span className="text-[11px] text-[#86A89E]">Tap muscle to filter</span>
            )}
          </div>

          {showCardioRunner ? (
            <div className="bg-[#091514]/80 border border-white/[0.06] rounded-2xl p-3 flex flex-col items-center">
              <svg
                viewBox="0 0 280 185"
                className="w-full max-w-[300px] h-44 sm:h-48 select-none overflow-visible"
                role="img"
                aria-label="Interactive running man cardio map"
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
                  <radialGradient id="runnerGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F97316" stopOpacity={sprintMode ? '0.26' : '0.14'} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Ambient Floor & Glow */}
                <ellipse cx="145" cy="96" rx="86" ry="62" fill="url(#runnerGlow)" />
                <line x1="20" y1="166" x2="260" y2="166" stroke="#264C46" strokeWidth="1.5" strokeLinecap="round" />
                <line
                  x1="36"
                  y1="172"
                  x2="244"
                  y2="172"
                  stroke="#F97316"
                  strokeOpacity="0.3"
                  strokeWidth="1.2"
                  strokeDasharray="6 8"
                  strokeLinecap="round"
                />

                {/* Animated Speed Streaks */}
                <g className={sprintMode ? 'animate-speed-streak-fast' : 'animate-speed-streak'}>
                  <line x1="34" y1="54" x2="82" y2="54" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.65" />
                  <line x1="22" y1="78" x2="66" y2="78" stroke="#FB923C" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.45" />
                  <line x1="30" y1="106" x2="78" y2="106" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.55" />
                  <line x1="18" y1="136" x2="54" y2="136" stroke="#FDBA74" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.4" />
                </g>

                {/* Animated Running Man Silhouette */}
                <g className={sprintMode ? 'animate-runner-sprint' : 'animate-runner-stride'}>
                  {/* Base Athlete Silhouette */}
                  <g fill="#0F2220" stroke="#264C46" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
                    {/* Head */}
                    <circle cx="176" cy="30" r="11.5" />
                    {/* Back Arm */}
                    <path d="M156,50 L127,66 L108,54" fill="none" stroke="#16302C" strokeWidth="10" />
                    <path d="M156,50 L127,66 L108,54" fill="none" stroke="#264C46" strokeWidth="1.2" />
                    {/* Back Leg */}
                    <path d="M132,96 L102,126 L74,154" fill="none" stroke="#122825" strokeWidth="13" />
                    <path d="M74,154 L63,157" fill="none" stroke="#F97316" strokeWidth="4" />
                    {/* Torso */}
                    <path d="M150,44 C162,43 170,51 167,63 L150,96 C144,104 132,104 127,96 L138,54 C140,47 144,44 150,44 Z" />
                    {/* Front Leg */}
                    <path d="M140,96 L176,112 L166,154" fill="none" stroke="#16302C" strokeWidth="13" />
                    <path d="M166,154 L179,157" fill="none" stroke="#F97316" strokeWidth="4" />
                    {/* Front Arm */}
                    <path d="M162,53 L182,76 L205,63" fill="none" stroke="#1A3833" strokeWidth="10" />
                    <path d="M162,53 L182,76 L205,63" fill="none" stroke="#2E5B54" strokeWidth="1.2" />
                  </g>

                  {/* Interactive Zone: Quads & Glutes */}
                  <g
                    className="cursor-pointer transition-opacity hover:opacity-100"
                    onClick={() => setActiveRunnerZone('quads')}
                    aria-label="Quads and Glutes"
                  >
                    <path
                      d="M141,92 C154,93 170,99 178,108 C176,116 168,118 158,114 C146,110 137,103 141,92 Z"
                      fill={getRunnerZoneFill('quads')}
                      stroke={getRunnerZoneStroke('quads')}
                      strokeWidth={activeRunnerZone === 'quads' ? 1.8 : 1.1}
                    />
                    <path
                      d="M132,93 C121,101 110,111 102,123 C106,129 114,127 121,119 C129,110 136,102 132,93 Z"
                      fill={getRunnerZoneFill('quads')}
                      stroke={getRunnerZoneStroke('quads')}
                      strokeWidth={activeRunnerZone === 'quads' ? 1.8 : 1.1}
                    />
                  </g>

                  {/* Interactive Zone: Calves & Achilles */}
                  <g
                    className="cursor-pointer"
                    onClick={() => setActiveRunnerZone('calves')}
                    aria-label="Calves and Achilles"
                  >
                    <path
                      d="M178,114 C182,125 178,140 169,150 C163,148 164,135 168,121 C171,115 174,112 178,114 Z"
                      fill={getRunnerZoneFill('calves')}
                      stroke={getRunnerZoneStroke('calves')}
                      strokeWidth={activeRunnerZone === 'calves' ? 1.8 : 1.1}
                    />
                    <path
                      d="M100,127 C92,135 83,144 76,152 C80,156 89,150 96,142 C102,135 104,130 100,127 Z"
                      fill={getRunnerZoneFill('calves')}
                      stroke={getRunnerZoneStroke('calves')}
                      strokeWidth={activeRunnerZone === 'calves' ? 1.8 : 1.1}
                    />
                  </g>

                  {/* Interactive Zone: Core Stabilizers */}
                  <path
                    d="M140,70 C148,70 154,74 152,84 L145,96 C138,96 134,92 135,83 Z"
                    fill={getRunnerZoneFill('core')}
                    stroke={getRunnerZoneStroke('core')}
                    strokeWidth={activeRunnerZone === 'core' ? 1.8 : 1.1}
                    className="cursor-pointer"
                    onClick={() => setActiveRunnerZone('core')}
                    aria-label="Core Stabilizers"
                  />

                  {/* Interactive Zone: Cardio Engine (Heart & Lungs Pulse) */}
                  <g
                    className="cursor-pointer"
                    onClick={() => setActiveRunnerZone('cardio')}
                    aria-label="Cardio Engine"
                  >
                    <circle
                      cx="155"
                      cy="58"
                      r="12"
                      fill="#F97316"
                      fillOpacity="0.22"
                      className="animate-cardio-pulse"
                    />
                    <circle
                      cx="155"
                      cy="58"
                      r="6"
                      fill={activeRunnerZone === 'cardio' ? '#FDBA74' : '#F97316'}
                      stroke="#091514"
                      strokeWidth="1.4"
                    />
                  </g>
                </g>
              </svg>

              {/* Interactive Zone Callout + Live Cardio Telemetry */}
              <div className="w-full mt-1 pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-orange-500/15 border border-orange-500/35 flex items-center justify-center text-[#F97316] shrink-0">
                    <Activity className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#F2FBF7] truncate">
                      {runnerZoneMeta.label}
                    </div>
                    <div className="text-[10px] text-[#86A89E] truncate">
                      {runnerZoneMeta.detail}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-1 rounded-lg bg-[#0F211F] border border-white/[0.08] font-mono-nums text-[10px] font-bold text-[#F2FBF7]">
                    {dayStats.cardioMinutes || 0} min
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-[#0F211F] border border-white/[0.08] font-mono-nums text-[10px] font-bold text-[#F97316]">
                    {dayStats.cardioDistance || 0} km
                  </span>
                </div>
              </div>

              {/* Quick Interactive Zone Selector Pills */}
              <div className="w-full flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar">
                {Object.entries(RUNNER_ZONES).map(([key, meta]) => {
                  const active = activeRunnerZone === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveRunnerZone(key)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#F97316] text-[#091514]'
                          : 'bg-white/[0.04] text-[#86A89E] hover:text-[#F2FBF7]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={`grid ${showThreeHumans ? 'grid-cols-3 gap-2' : 'grid-cols-2 gap-2.5'}`}>
              {/* FRONT Figure */}
              <div className="bg-[#091514]/80 border border-white/[0.06] rounded-2xl py-2 px-1 flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#86A89E] mb-1">
                  Front
                </span>
                <svg
                  viewBox="0 0 240 385"
                  className={`w-full select-none ${showThreeHumans ? 'max-w-[104px] h-36 sm:h-44' : 'max-w-[138px] h-44 sm:h-48'}`}
                  role="img"
                  aria-label="Front human anatomical muscle map"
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
                  {renderBaseSilhouette()}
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
                </svg>
              </div>

              {/* BACK Figure */}
              <div className="bg-[#091514]/80 border border-white/[0.06] rounded-2xl py-2 px-1 flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#86A89E] mb-1">
                  Back
                </span>
                <svg
                  viewBox="0 0 240 385"
                  className={`w-full select-none ${showThreeHumans ? 'max-w-[104px] h-36 sm:h-44' : 'max-w-[138px] h-44 sm:h-48'}`}
                  role="img"
                  aria-label="Back human anatomical muscle map"
                >
                  {renderBaseSilhouette()}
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
                </svg>
              </div>

              {/* 3rd Human: RUNNER Figure when both Strength + Cardio are logged */}
              {showThreeHumans && (
                <button
                  type="button"
                  onClick={() => setViewOverride('cardio')}
                  className="bg-[#091514]/80 border border-orange-500/30 hover:border-[#F97316] rounded-2xl py-2 px-1 flex flex-col items-center justify-between cursor-pointer active:scale-[0.98] transition-all"
                  aria-label="Open Cardio Runner view"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#F97316] mb-1">
                    Runner
                  </span>
                  <svg
                    viewBox="35 5 190 175"
                    className="w-full max-w-[104px] h-36 sm:h-44 select-none overflow-visible"
                    role="img"
                    aria-label="Running man cardio indicator"
                  >
                    <line x1="44" y1="166" x2="216" y2="166" stroke="#264C46" strokeWidth="1.5" strokeLinecap="round" />
                    <g className="animate-speed-streak">
                      <line x1="48" y1="62" x2="84" y2="62" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
                      <line x1="42" y1="106" x2="78" y2="106" stroke="#FB923C" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.5" />
                    </g>
                    <g className="animate-runner-stride">
                      <g fill="#0F2220" stroke="#264C46" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
                        <circle cx="164" cy="30" r="11" />
                        <path d="M145,50 L118,66 L100,54" fill="none" stroke="#16302C" strokeWidth="9.5" />
                        <path d="M124,96 L96,126 L70,154" fill="none" stroke="#122825" strokeWidth="12" />
                        <path d="M70,154 L60,157" fill="none" stroke="#F97316" strokeWidth="4" />
                        <path d="M140,44 C151,43 159,51 156,63 L140,96 C134,104 124,104 119,96 L129,54 C131,47 135,44 140,44 Z" />
                        <path d="M132,96 L166,112 L156,154" fill="none" stroke="#16302C" strokeWidth="12" />
                        <path d="M156,154 L168,157" fill="none" stroke="#F97316" strokeWidth="4" />
                        <path d="M151,53 L170,76 L192,63" fill="none" stroke="#1A3833" strokeWidth="9.5" />
                      </g>
                      <path
                        d="M133,92 C145,93 160,99 167,108 C165,115 157,117 148,113 C137,109 129,102 133,92 Z"
                        fill="url(#trainedFiberGrad)"
                        stroke="#F97316"
                        strokeWidth="1.2"
                      />
                      <circle cx="145" cy="58" r="10" fill="#F97316" fillOpacity="0.22" className="animate-cardio-pulse" />
                      <circle cx="145" cy="58" r="5" fill="#F97316" stroke="#091514" strokeWidth="1.2" />
                    </g>
                  </svg>
                  <span className="font-mono-nums text-[9px] font-bold text-[#86A89E]">
                    {dayStats.cardioMinutes > 0 ? `${dayStats.cardioMinutes}m` : 'Cardio'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3 Compact Stat Tiles Directly Below Dual Muscle Map */}
        <div className="grid grid-cols-3 gap-2">
          <div className="surface-card rounded-2xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#86A89E]">
              Daily Volume
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F2FBF7] leading-none mt-1 tabular-nums whitespace-nowrap">
              {dayStats.volume.toLocaleString()}
              <span className="font-mono-nums text-[10px] font-semibold text-[#86A89E] ml-1">kg</span>
            </div>
          </div>
          <div className="surface-card rounded-2xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#86A89E]">
              Sets
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F2FBF7] leading-none mt-1 tabular-nums">
              {dayStats.sets}
            </div>
          </div>
          <div className="surface-card rounded-2xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#86A89E] flex items-center gap-1">
              <Flame className="w-3 h-3 text-[#F97316] shrink-0" />
              Est. Burn
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F97316] leading-none mt-1 tabular-nums whitespace-nowrap">
              ~{dayStats.estCalories}
              <span className="font-mono-nums text-[10px] font-semibold text-[#86A89E] ml-0.5">kcal</span>
            </div>
          </div>
        </div>

        {/* Full-Width Primary + ADD LIFT Button */}
        <button
          type="button"
          onClick={onOpenAddExercise}
          className="w-full h-11 rounded-full bg-[#10B981] hover:bg-[#34D399] text-[#061210] font-extrabold text-xs uppercase tracking-wider cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150 ease-athletic flex items-center justify-center gap-1.5 shadow-[0_4px_16px_rgba(16,185,129,0.22)]"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Add Lift
        </button>

        {/* Horizontal Muscle Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          <button
            type="button"
            onClick={() => {
              setViewOverride(null);
              if (onSelectMuscle) onSelectMuscle(null);
            }}
            className={`px-3.5 h-8 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              !selectedMuscle
                ? 'bg-[#F2FBF7] text-[#091514]'
                : 'bg-white/[0.04] text-[#86A89E] hover:text-[#F2FBF7]'
            }`}
          >
            All
          </button>
          {MUSCLE_GROUPS.map((m) => {
            const active = isSelected(m);
            const trained = isTrained(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleTap(m)}
                className={`px-3.5 h-8 rounded-full text-[11px] font-bold shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F97316] text-[#091514]'
                    : trained
                      ? 'bg-orange-500/15 text-orange-300 border border-orange-500/35'
                      : 'bg-white/[0.04] text-[#86A89E] hover:text-[#F2FBF7]'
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
