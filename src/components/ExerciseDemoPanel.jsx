import React, { useEffect, useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import { findBestExerciseDemo, loadExerciseDemoDb } from '../lib/exerciseDemos';

const BACK_MUSCLES = new Set(['Back', 'Triceps', 'Hamstrings']);

const DEFAULT_CUES_BY_MUSCLE = {
  Chest: [
    'Set shoulder blades down and back against the bench before pressing.',
    'Lower with a controlled 2-second eccentric until a deep chest stretch.',
    'Drive through the mid-chest and exhale smoothly near lockout.',
  ],
  Back: [
    'Brace your core and initiate the pull by depressing your shoulder blades.',
    'Lead with your elbows rather than your hands to keep tension on the lats.',
    'Pause briefly at peak contraction, then control the return.',
  ],
  Shoulders: [
    'Stack ribs over pelvis and keep your core braced without arching.',
    'Control the weight smoothly through the working range without swinging.',
    'Lower slowly under tension before starting the next rep.',
  ],
  Biceps: [
    'Pin elbows softly at your sides to isolate the biceps.',
    'Curl smoothly without leaning back or swinging the torso.',
    'Squeeze at the top and lower under control for 2 seconds.',
  ],
  Triceps: [
    'Lock upper arms in position and keep elbows tucked.',
    'Extend fully to contract the triceps at the bottom/top of the rep.',
    'Control the return without letting elbows flare outward.',
  ],
  Quads: [
    'Brace your core and keep feet planted with even mid-foot pressure.',
    'Track knees smoothly over toes through a full, controlled depth.',
    'Drive evenly through the floor and exhale as you stand.',
  ],
  Hamstrings: [
    'Keep a neutral spine and hinge from the hips with soft knees.',
    'Lower until you feel a strong hamstring stretch without rounding.',
    'Drive hips forward or curl smoothly with controlled tempo.',
  ],
  Calves: [
    'Pause for a full second in the deep bottom stretch on every rep.',
    'Drive up onto the balls of your feet to a strong peak contraction.',
    'Avoid bouncing out of the bottom to keep tension on the calves.',
  ],
  Core: [
    'Exhale and brace your ribs down toward your pelvis.',
    'Move slowly with tension rather than using momentum.',
    'Keep your lower back supported and breathing steady.',
  ],
  Cardio: [
    'Maintain tall posture with relaxed shoulders and rhythmic breathing.',
    'Keep cadence steady and land softly beneath your center of mass.',
    'Stay in your target effort zone for the full interval.',
  ],
};

function MiniMuscleHighlightSVG({ muscleGroup }) {
  const showBack = BACK_MUSCLES.has(muscleGroup);
  const fillFor = (target) =>
    muscleGroup === target ? '#F97316' : '#1B1F2A';
  const strokeFor = (target) =>
    muscleGroup === target ? '#FDBA74' : '#2A303D';

  return (
    <svg
      viewBox="0 0 240 385"
      className="w-20 h-28 select-none shrink-0"
      role="img"
      aria-label={`${muscleGroup} anatomical highlight`}
    >
      <g fill="#12141A" stroke="#2A303D" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M120,14 C109,14 102,23 103,35 C103,44 110,52 120,52 C130,52 137,44 137,35 C138,23 131,14 120,14 Z" />
        <path d="M74,70 C90,64 150,64 166,70 C172,88 164,116 155,138 C149,154 152,172 158,192 C142,202 98,202 82,192 C88,172 91,154 85,138 C76,116 68,88 74,70 Z" />
        <path d="M73,71 C58,74 51,88 50,106 C49,122 44,142 39,162 C36,174 33,186 35,196 C37,202 43,204 46,198 C49,190 50,178 53,168 C58,148 64,132 68,116 C70,104 72,88 74,74 Z" />
        <path d="M167,71 C182,74 189,88 190,106 C191,122 196,142 201,162 C204,174 207,186 205,196 C203,202 197,204 194,198 C191,190 190,178 187,168 C182,148 176,132 172,116 C170,104 168,88 166,74 Z" />
        <path d="M82,192 C78,218 80,252 84,276 C86,296 84,322 86,348 C87,358 83,366 91,368 C99,369 103,362 103,350 C105,326 109,298 110,276 C113,248 116,220 118,198 Z" />
        <path d="M158,192 C162,218 160,252 156,276 C154,296 156,322 154,348 C153,358 157,366 149,368 C141,369 137,362 137,350 C135,326 131,298 130,276 C127,248 124,220 122,198 Z" />
      </g>
      {!showBack ? (
        <g>
          <path d="M74,71 C61,74 54,86 55,101 C63,103 71,97 75,86 Z" fill={fillFor('Shoulders')} stroke={strokeFor('Shoulders')} />
          <path d="M166,71 C179,74 186,86 185,101 C177,103 169,97 165,86 Z" fill={fillFor('Shoulders')} stroke={strokeFor('Shoulders')} />
          <path d="M77,74 C92,70 109,73 118,80 C118,95 116,108 106,112 C92,115 79,108 75,95 Z" fill={fillFor('Chest')} stroke={strokeFor('Chest')} />
          <path d="M163,74 C148,70 131,73 122,80 C122,95 124,108 134,112 C148,115 161,108 165,95 Z" fill={fillFor('Chest')} stroke={strokeFor('Chest')} />
          <path d="M55,103 C52,116 51,129 56,138 C63,138 68,125 70,108 C66,102 60,101 55,103 Z" fill={fillFor('Biceps')} stroke={strokeFor('Biceps')} />
          <path d="M185,103 C188,116 189,129 184,138 C177,138 172,125 170,108 C174,102 180,101 185,103 Z" fill={fillFor('Biceps')} stroke={strokeFor('Biceps')} />
          <path d="M101,116 C113,114 127,114 139,116 C141,134 139,156 135,178 C126,184 114,184 105,178 C101,156 99,134 101,116 Z" fill={fillFor('Core')} stroke={strokeFor('Core')} />
          <path d="M83,198 C96,194 110,198 115,212 C115,238 111,264 103,275 C92,276 84,262 82,238 C80,218 81,206 83,198 Z" fill={fillFor('Quads')} stroke={strokeFor('Quads')} />
          <path d="M157,198 C144,194 130,198 125,212 C125,238 129,264 137,275 C148,276 156,262 158,238 C160,218 159,206 157,198 Z" fill={fillFor('Quads')} stroke={strokeFor('Quads')} />
          <path d="M86,288 C95,284 104,288 106,304 C106,322 102,338 95,344 C88,338 85,320 86,288 Z" fill={fillFor('Calves')} stroke={strokeFor('Calves')} />
          <path d="M154,288 C145,284 136,288 134,304 C134,322 138,338 145,344 C152,338 155,320 154,288 Z" fill={fillFor('Calves')} stroke={strokeFor('Calves')} />
        </g>
      ) : (
        <g>
          <path d="M107,54 C115,52 125,52 133,54 L148,74 C146,92 136,108 120,114 C104,108 94,92 92,74 Z" fill={fillFor('Back')} stroke={strokeFor('Back')} />
          <path d="M78,86 C86,84 95,94 105,112 C108,128 106,144 98,154 C88,142 80,118 78,86 Z" fill={fillFor('Back')} stroke={strokeFor('Back')} />
          <path d="M162,86 C154,84 145,94 135,112 C132,128 134,144 142,154 C152,142 160,118 162,86 Z" fill={fillFor('Back')} stroke={strokeFor('Back')} />
          <path d="M55,103 C51,116 51,130 57,140 C64,139 69,124 71,108 C67,102 60,101 55,103 Z" fill={fillFor('Triceps')} stroke={strokeFor('Triceps')} />
          <path d="M185,103 C189,116 189,130 183,140 C176,139 171,124 169,108 C173,102 180,101 185,103 Z" fill={fillFor('Triceps')} stroke={strokeFor('Triceps')} />
          <path d="M84,180 C98,172 114,176 117,194 C117,228 113,258 104,274 C92,275 84,258 82,232 C80,208 81,192 84,180 Z" fill={fillFor('Hamstrings')} stroke={strokeFor('Hamstrings')} />
          <path d="M156,180 C142,172 126,176 123,194 C123,228 127,258 136,274 C148,275 156,258 158,232 C160,208 159,192 156,180 Z" fill={fillFor('Hamstrings')} stroke={strokeFor('Hamstrings')} />
        </g>
      )}
    </svg>
  );
}

export default function ExerciseDemoPanel({ exercise }) {
  const [demo, setDemo] = useState(null);
  const [dbLoaded, setDbLoaded] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    setImgError(false);
    setFrameIdx(0);
    loadExerciseDemoDb().then((db) => {
      if (!active) return;
      setDemo(findBestExerciseDemo(db, exercise));
      setDbLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [exercise?.name, exercise?.muscleGroup, exercise?.equipment]);

  useEffect(() => {
    if (!demo?.frames || demo.frames.length < 2 || imgError) return;
    // Preload second frame so alternating every 800ms is flicker-free
    const preload = new Image();
    preload.src = demo.frames[1];
    const timer = setInterval(() => {
      setFrameIdx((prev) => (prev === 0 ? 1 : 0));
    }, 800);
    return () => clearInterval(timer);
  }, [demo, imgError]);

  const hasAnimatedFrames = Boolean(demo?.frames?.length > 0 && !imgError);
  const cues =
    Array.isArray(exercise?.formCues) && exercise.formCues.length > 0
      ? exercise.formCues.slice(0, 3)
      : demo?.instructions?.length > 0
        ? demo.instructions.slice(0, 3)
        : DEFAULT_CUES_BY_MUSCLE[exercise?.muscleGroup] || DEFAULT_CUES_BY_MUSCLE.Chest;

  return (
    <div className="animate-panel-enter mt-2.5 pt-2.5 border-t border-white/[0.08] flex flex-col sm:flex-row gap-3">
      {/* Animated Human Figure / Anatomical Muscle Highlight */}
      <div className="w-full sm:w-36 h-36 sm:h-32 rounded-xl bg-[#12141A] border border-white/[0.08] overflow-hidden relative flex items-center justify-center shrink-0">
        {hasAnimatedFrames ? (
          <>
            <img
              src={demo.frames[frameIdx] || demo.frames[0]}
              alt={`${exercise.name} form demonstration`}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#090A0D]/85 border border-white/10 font-mono-nums text-[9px] font-bold text-[#F97316] flex items-center gap-1">
              <Play className="w-2.5 h-2.5 fill-current" />
              {frameIdx === 0 ? 'Start' : 'Peak'}
            </span>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 p-2 text-center">
            <MiniMuscleHighlightSVG muscleGroup={exercise?.muscleGroup || 'Chest'} />
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#F97316]">
              {dbLoaded ? `${exercise?.muscleGroup || 'Target'} Focus` : 'Loading Demo...'}
            </span>
          </div>
        )}
      </div>

      {/* Step-by-Step Form Cues */}
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#F97316]">
          <Sparkles className="w-3 h-3" />
          Form Cues
        </div>
        <ol className="space-y-1.5">
          {cues.map((cue, i) => (
            <li key={i} className="flex items-start gap-2 text-[11px] text-[#F5F5F7]/90 leading-snug">
              <span className="w-4 h-4 rounded-full bg-[#181B23] border border-orange-500/35 font-mono-nums text-[9px] font-bold text-[#F97316] flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <span className="min-w-0">{cue}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
