import React, { useState, useEffect, useRef } from 'react';
import { Flame, Plus, Zap, Activity } from 'lucide-react';
import { FRONT_MUSCLES, BACK_MUSCLES } from 'body-muscles';
import { MUSCLE_GROUPS } from '../data/exercises';

function AnimatedNumber({ value, format = (v) => v }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = Number(value) || 0;
    if (start === end) {
      setDisplay(end);
      return;
    }
    const duration = 320;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      prevRef.current = end;
    };
  }, [value]);

  return <>{format(display)}</>;
}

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
  trainedFrontSubParts = [],
  trainedBackSubParts = [],
  selectedMuscle = null,
  onSelectMuscle,
  dayStats = { sets: 0, volume: 0, estCalories: 0, cardioMinutes: 0, cardioDistance: 0 },
  onOpenAddExercise,
}) {
  const [viewOverride, setViewOverride] = useState(null); // null | 'anatomy' | 'cardio'
  const [sprintMode, setSprintMode] = useState(false);
  const [activeRunnerZone, setActiveRunnerZone] = useState('cardio');
  const [hoveredMuscleName, setHoveredMuscleName] = useState('');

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
  const isFrontPartTrained = (part, parentMuscle, siblingParts) => {
    if (trainedFrontSubParts.includes(part)) return true;
    const anySiblingHit = siblingParts.some((s) => trainedFrontSubParts.includes(s));
    return !anySiblingHit && isTrained(parentMuscle);
  };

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
    return '#2A303D';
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

  const isMusclePathTrained = (id) => {
    // Chest (Clavicular Upper vs Sternal Lower/Mid)
    if (id.startsWith('chest-upper-')) {
      return isFrontPartTrained('Upper Chest', 'Chest', ['Upper Chest', 'Mid Chest', 'Lower Chest']);
    }
    if (id.startsWith('chest-lower-')) {
      return (
        isFrontPartTrained('Mid Chest', 'Chest', ['Upper Chest', 'Mid Chest', 'Lower Chest']) ||
        isFrontPartTrained('Lower Chest', 'Chest', ['Upper Chest', 'Mid Chest', 'Lower Chest'])
      );
    }
    // Shoulders
    if (id.startsWith('shoulder-front-')) {
      return isFrontPartTrained('Front Delts', 'Shoulders', ['Front Delts', 'Side Delts']);
    }
    if (id.startsWith('shoulder-side-')) {
      return isFrontPartTrained('Side Delts', 'Shoulders', ['Front Delts', 'Side Delts']);
    }
    if (id.startsWith('deltoid-rear-')) {
      return isTrained('Shoulders') || trainedBackSubParts.includes('Rear Delts');
    }
    // Back & Traps
    if (id.startsWith('lats-')) return isBackPartTrained('Lats');
    if (id.startsWith('traps-')) {
      return (
        isTrained('Traps') ||
        trainedBackSubParts.includes('Traps') ||
        isBackPartTrained('Upper / Mid Back')
      );
    }
    if (id.startsWith('lower-back-')) return isBackPartTrained('Lower Back / Erectors');
    // Arms & Forearms
    if (id.startsWith('biceps-')) return isTrained('Biceps');
    if (id.startsWith('triceps-')) return isTrained('Triceps');
    if (id.startsWith('forearm-')) {
      return (
        isTrained('Forearms') ||
        trainedFrontSubParts.includes('Forearms') ||
        trainedBackSubParts.includes('Forearms')
      );
    }
    // Core
    if (id.startsWith('abs-') || id.startsWith('serratus-')) {
      return isFrontPartTrained('Abs', 'Core', ['Abs', 'Obliques']);
    }
    if (id.startsWith('obliques-')) {
      return isFrontPartTrained('Obliques', 'Core', ['Abs', 'Obliques']);
    }
    // Legs & Glutes
    if (id.startsWith('quads-') || id.startsWith('adductors-')) return isTrained('Quads');
    if (id.startsWith('hamstrings-')) return isTrained('Hamstrings');
    if (id.startsWith('gluteus-')) {
      return isTrained('Glutes') || trainedBackSubParts.includes('Glutes');
    }
    if (id.startsWith('calves-')) return isTrained('Calves');
    return false;
  };

  const getMuscleGroupForPath = (id) => {
    if (id.startsWith('chest-')) return 'Chest';
    if (id.startsWith('shoulder-') || id.startsWith('deltoid-rear-')) return 'Shoulders';
    if (id.startsWith('traps-')) return 'Traps';
    if (id.startsWith('lats-') || id.startsWith('lower-back-')) return 'Back';
    if (id.startsWith('biceps-')) return 'Biceps';
    if (id.startsWith('triceps-')) return 'Triceps';
    if (id.startsWith('forearm-')) return 'Forearms';
    if (id.startsWith('abs-') || id.startsWith('obliques-') || id.startsWith('serratus-')) return 'Core';
    if (id.startsWith('quads-') || id.startsWith('adductors-')) return 'Quads';
    if (id.startsWith('hamstrings-')) return 'Hamstrings';
    if (id.startsWith('gluteus-')) return 'Glutes';
    if (id.startsWith('calves-')) return 'Calves';
    return null;
  };

  const renderAnatomicalPaths = (musclesList) =>
    musclesList.map((m) => {
      const group = getMuscleGroupForPath(m.id);
      const trained = group ? isMusclePathTrained(m.id) : false;
      const selected = group ? isSelected(group) : false;

      if (!group) {
        return (
          <path
            key={m.id}
            d={m.path}
            fill="#1B1F2A"
            stroke="#2A303D"
            strokeWidth={0.18}
            strokeLinejoin="round"
            aria-label={m.name}
          />
        );
      }

      return (
        <path
          key={m.id}
          d={m.path}
          fill={selected ? 'url(#activeMuscleGrad)' : trained ? 'url(#trainedFiberGrad)' : '#1B1F2A'}
          stroke={selected ? '#FDBA74' : trained ? '#F97316' : '#2A303D'}
          strokeWidth={selected ? 0.35 : 0.22}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="cursor-pointer transition-[fill,stroke,opacity] duration-200 ease-athletic hover:opacity-85 active:opacity-75"
          onMouseEnter={() => setHoveredMuscleName(m.name)}
          onMouseLeave={() => setHoveredMuscleName('')}
          onClick={() => {
            setHoveredMuscleName(m.name);
            handleTap(group);
          }}
          aria-label={m.name}
        >
          <title>{m.name}</title>
        </path>
      );
    });

  return (
    <section
      aria-label={showCardioRunner ? 'Interactive Cardio Running Map' : 'Dual Front and Back Muscle Map'}
      className="bg-[#090A0D] border-b border-white/[0.06] px-4 pt-3 pb-4"
    >
      <div className="max-w-xl mx-auto space-y-3">
        {/* Top Full-Width Card: Dual Front & Back Muscle Maps OR Interactive Running Man */}
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-[#F5F5F7] leading-none">
                {showCardioRunner ? 'Cardio runner' : 'Muscle map'}
              </h2>
              {(hasCardio || selectedMuscle === 'Cardio') && (
                <div className="inline-flex items-center rounded-lg bg-[#090A0D] border border-white/[0.08] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setViewOverride(hasStrengthAndCardio ? null : 'anatomy');
                      if (selectedMuscle === 'Cardio' && onSelectMuscle) {
                        onSelectMuscle(null);
                      }
                    }}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      !showCardioRunner
                        ? 'bg-[#181B23] text-[#F5F5F7]'
                        : 'text-[#949BA8] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {hasStrengthAndCardio ? 'All 3' : 'Anatomy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewOverride('cardio')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      showCardioRunner
                        ? 'bg-[#F97316] text-[#090A0D] font-semibold'
                        : 'text-[#949BA8] hover:text-[#F5F5F7]'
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
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer active:scale-95 transition-colors ${
                  sprintMode
                    ? 'bg-[#F97316] text-[#090A0D] font-semibold'
                    : 'bg-[#181B23] text-[#F5F5F7] border border-white/[0.08] hover:border-white/15'
                }`}
              >
                <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
                {sprintMode ? 'Sprint boost' : 'Steady pace'}
              </button>
            ) : hoveredMuscleName ? (
              <span className="text-[11px] font-medium text-[#F97316] truncate max-w-[170px] animate-panel-enter">
                {hoveredMuscleName}
              </span>
            ) : trainedMuscles.length > 0 ? (
              <span className="font-mono-nums text-xs font-medium text-[#F97316]">
                {trainedMuscles.length} zone{trainedMuscles.length === 1 ? '' : 's'} active
              </span>
            ) : (
              <span className="text-xs text-[#949BA8]">Tap muscle to filter</span>
            )}
          </div>

          {showCardioRunner ? (
            <div className="bg-[#090A0D]/80 border border-white/[0.06] rounded-2xl p-3 flex flex-col items-center">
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
                <line x1="20" y1="166" x2="260" y2="166" stroke="#2A303D" strokeWidth="1.5" strokeLinecap="round" />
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
                  <g fill="#14171F" stroke="#2A303D" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
                    {/* Head */}
                    <circle cx="176" cy="30" r="11.5" />
                    {/* Back Arm */}
                    <path d="M156,50 L127,66 L108,54" fill="none" stroke="#1A1F2B" strokeWidth="10" />
                    <path d="M156,50 L127,66 L108,54" fill="none" stroke="#2A303D" strokeWidth="1.2" />
                    {/* Back Leg */}
                    <path d="M132,96 L102,126 L74,154" fill="none" stroke="#161A24" strokeWidth="13" />
                    <path d="M74,154 L63,157" fill="none" stroke="#F97316" strokeWidth="4" />
                    {/* Torso */}
                    <path d="M150,44 C162,43 170,51 167,63 L150,96 C144,104 132,104 127,96 L138,54 C140,47 144,44 150,44 Z" />
                    {/* Front Leg */}
                    <path d="M140,96 L176,112 L166,154" fill="none" stroke="#1A1F2B" strokeWidth="13" />
                    <path d="M166,154 L179,157" fill="none" stroke="#F97316" strokeWidth="4" />
                    {/* Front Arm */}
                    <path d="M162,53 L182,76 L205,63" fill="none" stroke="#1E2432" strokeWidth="10" />
                    <path d="M162,53 L182,76 L205,63" fill="none" stroke="#343B4A" strokeWidth="1.2" />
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
                      stroke="#090A0D"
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
                    <div className="text-[11px] font-bold text-[#F5F5F7] truncate">
                      {runnerZoneMeta.label}
                    </div>
                    <div className="text-[10px] text-[#949BA8] truncate">
                      {runnerZoneMeta.detail}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-1 rounded-lg bg-[#12141A] border border-white/[0.08] font-mono-nums text-[10px] font-bold text-[#F5F5F7]">
                    {dayStats.cardioMinutes || 0} min
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-[#12141A] border border-white/[0.08] font-mono-nums text-[10px] font-bold text-[#F97316]">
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
                          ? 'bg-[#F97316] text-[#090A0D]'
                          : 'bg-white/[0.04] text-[#949BA8] hover:text-[#F5F5F7]'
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
              <div className="bg-[#090A0D] border border-white/[0.06] rounded-xl py-2.5 px-2 flex flex-col items-center">
                <span className="text-[11px] font-medium text-[#949BA8] mb-1.5">
                  Front
                </span>
                <svg
                  viewBox="0 0 35 93"
                  className={`w-full select-none ${showThreeHumans ? 'max-w-[96px] h-40 sm:h-48' : 'max-w-[126px] h-48 sm:h-56'}`}
                  role="img"
                  aria-label="Front human anatomical muscle map"
                >
                  <defs>
                    <linearGradient id="trainedFiberGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FB923C" stopOpacity="0.95" />
                      <stop offset="55%" stopColor="#F97316" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="#C2410C" stopOpacity="0.65" />
                    </linearGradient>
                    <linearGradient id="activeMuscleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FDBA74" />
                      <stop offset="100%" stopColor="#F97316" />
                    </linearGradient>
                  </defs>
                  {renderAnatomicalPaths(FRONT_MUSCLES)}
                </svg>
              </div>

              {/* BACK Figure */}
              <div className="bg-[#090A0D] border border-white/[0.06] rounded-xl py-2.5 px-2 flex flex-col items-center">
                <span className="text-[11px] font-medium text-[#949BA8] mb-1.5">
                  Back
                </span>
                <svg
                  viewBox="37 0 35 93"
                  className={`w-full select-none ${showThreeHumans ? 'max-w-[96px] h-40 sm:h-48' : 'max-w-[126px] h-48 sm:h-56'}`}
                  role="img"
                  aria-label="Back human anatomical muscle map"
                >
                  <defs>
                    <linearGradient id="trainedFiberGradBack" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FB923C" stopOpacity="0.95" />
                      <stop offset="55%" stopColor="#F97316" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="#C2410C" stopOpacity="0.65" />
                    </linearGradient>
                  </defs>
                  {renderAnatomicalPaths(BACK_MUSCLES)}
                </svg>
              </div>

              {/* 3rd Human: RUNNER Figure when both Strength + Cardio are logged */}
              {showThreeHumans && (
                <button
                  type="button"
                  onClick={() => setViewOverride('cardio')}
                  className="bg-[#090A0D]/80 border border-orange-500/30 hover:border-[#F97316] rounded-2xl py-2 px-1 flex flex-col items-center justify-between cursor-pointer active:scale-[0.98] transition-all"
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
                    <line x1="44" y1="166" x2="216" y2="166" stroke="#2A303D" strokeWidth="1.5" strokeLinecap="round" />
                    <g className="animate-speed-streak">
                      <line x1="48" y1="62" x2="84" y2="62" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.6" />
                      <line x1="42" y1="106" x2="78" y2="106" stroke="#FB923C" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.5" />
                    </g>
                    <g className="animate-runner-stride">
                      <g fill="#14171F" stroke="#2A303D" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
                        <circle cx="164" cy="30" r="11" />
                        <path d="M145,50 L118,66 L100,54" fill="none" stroke="#1A1F2B" strokeWidth="9.5" />
                        <path d="M124,96 L96,126 L70,154" fill="none" stroke="#161A24" strokeWidth="12" />
                        <path d="M70,154 L60,157" fill="none" stroke="#F97316" strokeWidth="4" />
                        <path d="M140,44 C151,43 159,51 156,63 L140,96 C134,104 124,104 119,96 L129,54 C131,47 135,44 140,44 Z" />
                        <path d="M132,96 L166,112 L156,154" fill="none" stroke="#1A1F2B" strokeWidth="12" />
                        <path d="M156,154 L168,157" fill="none" stroke="#F97316" strokeWidth="4" />
                        <path d="M151,53 L170,76 L192,63" fill="none" stroke="#1E2432" strokeWidth="9.5" />
                      </g>
                      <path
                        d="M133,92 C145,93 160,99 167,108 C165,115 157,117 148,113 C137,109 129,102 133,92 Z"
                        fill="url(#trainedFiberGrad)"
                        stroke="#F97316"
                        strokeWidth="1.2"
                      />
                      <circle cx="145" cy="58" r="10" fill="#F97316" fillOpacity="0.22" className="animate-cardio-pulse" />
                      <circle cx="145" cy="58" r="5" fill="#F97316" stroke="#090A0D" strokeWidth="1.2" />
                    </g>
                  </svg>
                  <span className="font-mono-nums text-[9px] font-bold text-[#949BA8]">
                    {dayStats.cardioMinutes > 0 ? `${dayStats.cardioMinutes}m` : 'Cardio'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3 Compact Stat Tiles Directly Below Dual Muscle Map */}
        <div className="grid grid-cols-3 gap-2">
          <div className="surface-card rounded-2xl p-3">
            <div className="text-[11px] font-medium text-[#949BA8]">
              Daily volume
            </div>
            <div className="font-mono-nums text-xl sm:text-2xl font-semibold text-[#F5F5F7] leading-none mt-1.5 tabular-nums whitespace-nowrap">
              <AnimatedNumber value={dayStats.volume} format={(v) => v.toLocaleString()} />
              <span className="text-xs font-normal text-[#949BA8] ml-1">kg</span>
            </div>
          </div>
          <div className="surface-card rounded-2xl p-3">
            <div className="text-[11px] font-medium text-[#949BA8]">
              Sets
            </div>
            <div className="font-mono-nums text-xl sm:text-2xl font-semibold text-[#F5F5F7] leading-none mt-1.5 tabular-nums">
              <AnimatedNumber value={dayStats.sets} />
            </div>
          </div>
          <div className="surface-card rounded-2xl p-3">
            <div className="text-[11px] font-medium text-[#949BA8] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#F97316] shrink-0" strokeWidth={1.75} />
              Est. burn
            </div>
            <div className="font-mono-nums text-xl sm:text-2xl font-semibold text-[#F97316] leading-none mt-1.5 tabular-nums whitespace-nowrap">
              ~<AnimatedNumber value={dayStats.estCalories} />
              <span className="text-xs font-normal text-[#949BA8] ml-0.5">kcal</span>
            </div>
          </div>
        </div>

        {/* Full-Width Primary Add Lift Button */}
        <button
          type="button"
          onClick={onOpenAddExercise}
          className="w-full h-11 rounded-xl bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-semibold text-sm cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150 ease-athletic flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          Add lift
        </button>

        {/* Horizontal Muscle Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          <button
            type="button"
            onClick={() => {
              setViewOverride(null);
              if (onSelectMuscle) onSelectMuscle(null);
            }}
            className={`px-3 h-8 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
              !selectedMuscle
                ? 'bg-[#F5F5F7] text-[#090A0D] font-semibold'
                : 'bg-[#12141A] border border-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7]'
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
                className={`px-3 h-8 rounded-lg text-xs font-medium shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F97316] text-[#090A0D] font-semibold'
                    : trained
                      ? 'bg-[#181B23] text-[#F5F5F7] border border-orange-500/35'
                      : 'bg-[#12141A] border border-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7]'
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
