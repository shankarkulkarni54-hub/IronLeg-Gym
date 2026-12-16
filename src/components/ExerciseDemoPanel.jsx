import React, { useEffect, useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import Model from 'react-body-highlighter';
import { findBestExerciseDemo, loadExerciseDemoDb } from '../lib/exerciseDemos';

const GROUP_TO_RBH = {
  Chest: { view: 'anterior', muscles: ['chest'] },
  Back: { view: 'posterior', muscles: ['upper-back', 'lower-back'] },
  Traps: { view: 'posterior', muscles: ['trapezius'] },
  Shoulders: { view: 'anterior', muscles: ['front-deltoids'] },
  Biceps: { view: 'anterior', muscles: ['biceps'] },
  Triceps: { view: 'posterior', muscles: ['triceps'] },
  Forearms: { view: 'anterior', muscles: ['forearm'] },
  Quads: { view: 'anterior', muscles: ['quadriceps'] },
  Hamstrings: { view: 'posterior', muscles: ['hamstring'] },
  Glutes: { view: 'posterior', muscles: ['gluteal'] },
  Calves: { view: 'posterior', muscles: ['calves'] },
  Core: { view: 'anterior', muscles: ['abs', 'obliques'] },
  Cardio: { view: 'anterior', muscles: ['quadriceps', 'calves'] },
};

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
  const cfg = GROUP_TO_RBH[muscleGroup] || GROUP_TO_RBH.Chest;
  return (
    <Model
      type={cfg.view}
      data={[{ name: muscleGroup || 'Target', muscles: cfg.muscles }]}
      bodyColor="var(--rbh-base)"
      highlightedColors={['var(--rbh-highlight)']}
      style={{ width: '76px' }}
      svgStyle={{ width: '100%', height: '104px' }}
    />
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

  const hasGif = Boolean(demo?.gifUrl && !imgError);
  const hasAnimatedFrames = Boolean(!hasGif && demo?.frames?.length > 0 && !imgError);
  const cues =
    Array.isArray(exercise?.formCues) && exercise.formCues.length > 0
      ? exercise.formCues.slice(0, 3)
      : demo?.instructions?.length > 0
        ? demo.instructions.slice(0, 3)
        : DEFAULT_CUES_BY_MUSCLE[exercise?.muscleGroup] || DEFAULT_CUES_BY_MUSCLE.Chest;

  return (
    <div className="animate-panel-enter mt-2.5 pt-2.5 border-t border-white/[0.08] flex flex-col sm:flex-row gap-3">
      {/* Animated Exercise GIF / Anatomical Muscle Highlight */}
      <div className="w-full sm:w-36 h-36 sm:h-32 rounded-xl bg-[#12141A] border border-white/[0.08] overflow-hidden relative flex items-center justify-center shrink-0">
        {hasGif ? (
          <img
            src={demo.gifUrl}
            alt={`${exercise.name} form animation`}
            onError={() => setImgError(true)}
            className="w-full h-full object-contain bg-white"
          />
        ) : hasAnimatedFrames ? (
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
