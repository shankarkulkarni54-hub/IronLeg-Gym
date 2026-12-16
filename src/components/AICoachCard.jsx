import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Loader2,
  ArrowDownToLine,
  ArrowLeftRight,
  RefreshCw,
  ChevronDown,
  Plus,
  ShieldCheck,
  Camera,
  Image as ImageIcon,
  ArrowUp,
  X,
} from 'lucide-react';
import {
  callIronLegAI,
  compressImageToBase64,
  computeMuscleRecovery,
  isExerciseBlockedByIntel,
  MAJOR_LIFTING_MUSCLES,
} from '../lib/ai';
import { inferTrackingType } from '../data/exercises';
import { addDays, toDateKey } from '../utils/workoutMath';
import ExerciseDemoPanel from './ExerciseDemoPanel';

const ACTIVE_COACH_PLAN_KEY = 'ironleg_active_coach_plan';

function loadStoredCoachPlan() {
  try {
    const raw = localStorage.getItem(ACTIVE_COACH_PLAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveStoredCoachPlan(plan) {
  try {
    if (!plan || !Array.isArray(plan.exercises) || plan.exercises.length === 0) {
      localStorage.removeItem(ACTIVE_COACH_PLAN_KEY);
    } else {
      localStorage.setItem(ACTIVE_COACH_PLAN_KEY, JSON.stringify(plan));
    }
  } catch (e) {
    console.warn('Failed to persist active coach plan', e);
  }
}

function buildThirtyDaySummary(logsByDate = {}, todayKey) {
  const cutoff30 = addDays(todayKey, -30);
  const byExercise = new Map();

  const sortedDates = Object.keys(logsByDate)
    .filter((d) => d <= todayKey && d >= cutoff30)
    .sort((a, b) => (a > b ? -1 : 1));

  for (const date of sortedDates) {
    for (const e of logsByDate[date] || []) {
      const name = (e?.exerciseName || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!byExercise.has(key)) {
        byExercise.set(key, {
          name,
          muscleGroup: e.muscleGroup,
          equipment: e.equipment,
          sessionCount: 0,
          sessions: [],
        });
      }
      const record = byExercise.get(key);
      record.sessionCount += 1;
      if (record.sessions.length < 6) {
        const setsArr = Array.isArray(e.sets) ? e.sets : [];
        const maxWeight = setsArr.reduce(
          (m, s) => Math.max(m, Number(s.weight) || 0),
          0
        );
        const minReps = setsArr.reduce(
          (m, s) => Math.min(m, Number(s.reps) || 0),
          setsArr.length > 0 ? Infinity : 0
        );
        record.sessions.push({
          date,
          sets: setsArr.length,
          maxWeight,
          minReps: minReps === Infinity ? 0 : minReps,
          repsList: setsArr.map((s) => Number(s.reps) || 0),
        });
      }
    }
  }

  return Array.from(byExercise.values()).slice(0, 35);
}

export default function AICoachCard({
  logsByDate,
  todayLogEntries = [],
  selectedDate,
  allExercises,
  healthIntel,
  onAddSingleExercise,
  onLoadPlan,
  onAddIntelNote,
  onOpenAISettings,
}) {
  const [loading, setLoading] = useState(false);
  const [swappingIndex, setSwappingIndex] = useState(null);
  const [swappedOutNames, setSwappedOutNames] = useState([]);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState(() => loadStoredCoachPlan());
  const [exerciseCount, setExerciseCount] = useState(5);
  const [expandedCards, setExpandedCards] = useState({});
  const [expandedRecoveryGroup, setExpandedRecoveryGroup] = useState(null); // null | 'upper' | 'lower'

  // Coach Copilot State
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotImage, setCopilotImage] = useState(null); // { base64, mimeType, previewUrl }
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const [copilotBanner, setCopilotBanner] = useState(null); // { reply, tags, modelUsed, expanded }
  const [copilotHistory, setCopilotHistory] = useState([]);
  const cameraCaptureRef = useRef(null);
  const galleryPickerRef = useRef(null);

  useEffect(() => {
    saveStoredCoachPlan(plan);
  }, [plan]);

  const toggleCard = (idx) => {
    setExpandedCards((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const handleAddSingle = (ex, idx) => {
    if (!onAddSingleExercise || !plan) return;
    const remaining = plan.exercises.filter((_, i) => i !== idx);
    const isLast = remaining.length === 0;
    if (isLast) {
      saveStoredCoachPlan(null);
      setExpandedCards({});
      setPlan(null);
      onAddSingleExercise(ex, true);
      return;
    }

    onAddSingleExercise(ex, false);

    // Shift expanded card indices so remaining open drawers stay aligned
    setExpandedCards((prev) => {
      const next = {};
      for (const [k, v] of Object.entries(prev)) {
        const num = Number(k);
        if (!v || num === idx) continue;
        next[num > idx ? num - 1 : num] = true;
      }
      return next;
    });

    setPlan((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.filter((_, i) => i !== idx),
          }
        : null
    );
  };

  const handleSwapExercise = async (ex, idx) => {
    if (!plan || swappingIndex !== null) return;
    setError('');
    setSwappingIndex(idx);

    const excludedNames = Array.from(
      new Set([
        ...swappedOutNames,
        ...plan.exercises.map((item) => item?.name).filter(Boolean),
      ])
    );

    try {
      const todayKey = selectedDate || toDateKey();
      const thirtyDaySummary = buildThirtyDaySummary(logsByDate, todayKey);
      const knownExercises = (allExercises || []).slice(0, 60).map((e) => ({
        name: e.name,
        muscleGroup: e.muscleGroup,
        equipment: e.equipment,
        trackingType: e.trackingType,
      }));

      const res = await callIronLegAI({
        action: 'swap_exercise',
        exercise: ex,
        excludedNames,
        safetyRules: activeIntel,
        thirtyDaySummary,
        knownExercises,
      });

      const replacement = res?.exercise;
      if (!replacement?.name) {
        throw new Error('Could not find an alternative exercise.');
      }

      setSwappedOutNames((prev) => [...prev, ex.name]);
      setPlan((prev) => {
        if (!prev) return null;
        const nextExercises = [...prev.exercises];
        nextExercises[idx] = {
          ...replacement,
          muscleGroup: replacement.muscleGroup || ex.muscleGroup,
        };
        return {
          ...prev,
          exercises: nextExercises,
          modelUsed: res.modelUsed || prev.modelUsed,
          hydrogenFallbackReason: res.hydrogenFallbackReason || '',
        };
      });
    } catch (err) {
      const excludedLower = new Set(excludedNames.map((n) => n.toLowerCase()));
      const localAlt = (allExercises || []).find(
        (candidate) =>
          candidate.muscleGroup === ex.muscleGroup &&
          !excludedLower.has((candidate.name || '').toLowerCase())
      );
      if (localAlt) {
        setSwappedOutNames((prev) => [...prev, ex.name]);
        setPlan((prev) => {
          if (!prev) return null;
          const nextExercises = [...prev.exercises];
          nextExercises[idx] = {
            name: localAlt.name,
            muscleGroup: localAlt.muscleGroup,
            equipment: localAlt.equipment,
            trackingType: localAlt.trackingType || ex.trackingType || 'weight_reps',
            sets: ex.sets || 3,
            reps: ex.reps || 10,
            weight: ex.weight || 0,
            progressionNote: `Swapped for ${ex.muscleGroup} (${localAlt.equipment})`,
            formCues: Array.isArray(localAlt.formCues) ? localAlt.formCues : [],
          };
          return { ...prev, exercises: nextExercises };
        });
      } else {
        setError(err?.message || 'Failed to swap exercise.');
      }
    } finally {
      setSwappingIndex(null);
    }
  };

  const activeIntel = useMemo(() => {
    const notes = (healthIntel?.notes || []).filter((n) => n.active !== false);
    const constraintsText =
      healthIntel?.constraintsActive !== false
        ? (healthIntel?.constraintsText || '').trim()
        : '';
    const normalizedConstraints =
      healthIntel?.constraintsActive !== false
        ? (healthIntel?.normalizedConstraints || '').trim()
        : '';
    return {
      notes,
      constraintsText,
      normalizedConstraints,
      hasActive:
        notes.length > 0 || Boolean(constraintsText) || Boolean(normalizedConstraints),
    };
  }, [healthIntel]);

  const recovery = useMemo(
    () => computeMuscleRecovery(logsByDate, selectedDate),
    [logsByDate, selectedDate]
  );

  const readyMuscles = useMemo(
    () => recovery.filter((r) => r.status === 'ready').map((r) => r.muscle),
    [recovery]
  );

  const recoveryGroups = useMemo(() => {
    const upperList = ['Chest', 'Back', 'Shoulders', 'Traps', 'Biceps', 'Triceps', 'Forearms'];
    const lowerList = ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'];
    const byName = new Map(recovery.map((r) => [r.muscle, r]));
    const buildGroup = (id, label, names) => {
      const items = names.map((n) => byName.get(n) || { muscle: n, status: 'ready', daysSince: null });
      const readyCount = items.filter((i) => i.status === 'ready').length;
      return { id, label, items, readyCount, total: items.length };
    };
    return [
      buildGroup('upper', 'Upper', upperList),
      buildGroup('lower', 'Lower & Core', lowerList),
    ];
  }, [recovery]);

  const isAllMajorMusclesRecovering = useMemo(
    () =>
      MAJOR_LIFTING_MUSCLES.every(
        (m) => recovery.find((r) => r.muscle === m)?.status !== 'ready'
      ),
    [recovery]
  );

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    setSwappedOutNames([]);
    try {
      const todayKey = selectedDate || toDateKey();
      const cutoff = addDays(todayKey, -14);
      const recentLogs = Object.entries(logsByDate)
        .filter(([d]) => d <= todayKey && d >= cutoff)
        .sort(([a], [b]) => (a > b ? -1 : 1))
        .slice(0, 10)
        .map(([date, entries]) => ({
          date,
          exercises: (entries || []).map((e) => ({
            name: e.exerciseName,
            muscleGroup: e.muscleGroup,
            equipment: e.equipment,
            sets: (e.sets || []).map((s) => ({
              weight: s.weight,
              reps: s.reps,
            })),
          })),
        }));

      const knownExercises = allExercises.slice(0, 90).map((ex) => ({
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        trackingType: ex.trackingType,
      }));

      const thirtyDaySummary = buildThirtyDaySummary(logsByDate, todayKey);

      const res = await callIronLegAI({
        action: 'coach',
        exerciseCount,
        isAllMajorMusclesRecovering,
        recoverySummary: recovery,
        thirtyDaySummary,
        recentLogs,
        knownExercises,
        healthIntel: {
          notes: activeIntel.notes,
          constraintsText: activeIntel.constraintsText,
          normalizedConstraints: activeIntel.normalizedConstraints,
        },
      });

      if (!res || !Array.isArray(res.exercises) || res.exercises.length === 0) {
        throw new Error('AI Coach returned an empty plan. Try again.');
      }
      setExpandedCards({});
      setPlan({
        ...res,
        exercises: res.exercises.slice(0, exerciseCount),
      });
    } catch (err) {
      setError(err?.message || 'Failed to generate AI workout plan.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopilotFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowPhotoMenu(false);
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 800, 0.8);
      setCopilotImage(compressed);
    } catch (err) {
      setError(err?.message || 'Could not read image.');
    }
  };

  const handleCopilotSubmit = async (e) => {
    e?.preventDefault();
    const message = copilotInput.trim();
    if ((!message && !copilotImage) || copilotLoading) return;

    setError('');
    setShowPhotoMenu(false);
    setCopilotLoading(true);

    try {
      const todayKey = selectedDate || toDateKey();
      const thirtyDaySummary = buildThirtyDaySummary(logsByDate, todayKey);
      const knownExercises = (allExercises || []).slice(0, 75).map((ex) => ({
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        trackingType: ex.trackingType,
      }));

      const res = await callIronLegAI({
        action: 'coach_copilot',
        message,
        copilotHistory: copilotHistory.slice(-6),
        imageBase64: copilotImage?.base64 || '',
        mimeType: copilotImage?.mimeType || 'image/jpeg',
        currentCoachPlan: (plan?.exercises || []).map((ex) => ({
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          equipment: ex.equipment,
          sets: ex.sets,
          reps: ex.reps,
          weight: ex.weight,
        })),
        todayLog: (todayLogEntries || []).map((entry) => ({
          name: entry.exerciseName,
          muscleGroup: entry.muscleGroup,
          equipment: entry.equipment,
          sets: (entry.sets || []).length,
        })),
        recoverySummary: recovery,
        thirtyDaySummary,
        knownExercises,
        healthIntel: {
          notes: activeIntel.notes,
          constraintsText: activeIntel.constraintsText,
          normalizedConstraints: activeIntel.normalizedConstraints,
        },
      });

      const actions = Array.isArray(res?.actions) ? res.actions : [];
      const executedTags = [];
      const blockedReasons = [];

      for (const act of actions) {
        if (!act || !act.type) continue;

        if (act.type === 'add_intel_note' && act.intelNote && onAddIntelNote) {
          onAddIntelNote(act.intelNote);
          executedTags.push('Saved to Intel');
          continue;
        }

        if (
          (act.type === 'add_to_coach' ||
            act.type === 'replace_in_coach' ||
            act.type === 'add_to_log') &&
          act.exercise?.name
        ) {
          const blockedMsg = isExerciseBlockedByIntel(act.exercise.name, healthIntel);
          if (blockedMsg) {
            blockedReasons.push(`${act.exercise.name}: ${blockedMsg}`);
            continue;
          }

          if (act.type === 'add_to_log' && onAddSingleExercise) {
            onAddSingleExercise(act.exercise, false);
            executedTags.push(`Logged ${act.exercise.name}`);
          } else if (act.type === 'add_to_coach') {
            setPlan((prev) => {
              const base = prev || {
                focusTitle: 'Custom Coach Session',
                rationale: 'Updated via Coach Copilot.',
                exercises: [],
              };
              const exists = base.exercises.some(
                (item) =>
                  (item.name || '').toLowerCase() ===
                  (act.exercise.name || '').toLowerCase()
              );
              const nextExercises = exists
                ? base.exercises
                : [...base.exercises, act.exercise];
              return {
                ...base,
                exercises: nextExercises,
                modelUsed: res.modelUsed || base.modelUsed,
              };
            });
            executedTags.push(`Added ${act.exercise.name} to Coach`);
          } else if (act.type === 'replace_in_coach') {
            setPlan((prev) => {
              if (!prev) {
                return {
                  focusTitle: 'Custom Coach Session',
                  rationale: 'Updated via Coach Copilot.',
                  exercises: [act.exercise],
                  modelUsed: res.modelUsed,
                };
              }
              const targetLower = String(act.replaceTargetName || '').toLowerCase();
              let replaced = false;
              const nextExercises = prev.exercises.map((item) => {
                if (!replaced && targetLower && (item.name || '').toLowerCase() === targetLower) {
                  replaced = true;
                  return act.exercise;
                }
                return item;
              });
              if (!replaced) {
                nextExercises.push(act.exercise);
              }
              return {
                ...prev,
                exercises: nextExercises,
                modelUsed: res.modelUsed || prev.modelUsed,
              };
            });
            executedTags.push(`Updated Coach with ${act.exercise.name}`);
          }
        }
      }

      const finalReply = [
        res?.reply || 'Done.',
        blockedReasons.length > 0 ? blockedReasons.join(' ') : '',
      ]
        .filter(Boolean)
        .join(' ');

      setCopilotBanner({
        reply: finalReply,
        tags: executedTags,
        modelUsed: res?.modelUsed || '',
        expanded: false,
      });
      setCopilotHistory((prev) =>
        [
          ...prev,
          { role: 'user', text: message || '[Machine photo]' },
          { role: 'assistant', text: finalReply },
        ].slice(-6)
      );
      setCopilotInput('');
      setCopilotImage(null);
    } catch (err) {
      setError(err?.message || 'Coach Copilot failed.');
    } finally {
      setCopilotLoading(false);
    }
  };

  return (
    <>
    <section
      aria-label="AI Muscle-Recovery Coach"
      className="surface-card rounded-2xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#181B23] border border-white/[0.08] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#F97316]" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#F5F5F7] leading-none">
              Today’s suggestion
            </h3>
            <p className="text-xs text-[#949BA8] mt-1 truncate">
              {readyMuscles.length > 0 && !isAllMajorMusclesRecovering
                ? `Rested: ${readyMuscles.slice(0, 4).join(', ')}`
                : 'All major muscles recovering — HIIT ready'}
            </p>
            {activeIntel.hasActive && (
              <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium">
                <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                Safety intel active
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="h-9 px-3.5 rounded-lg bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60 transition-[transform,background-color] duration-150"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
              Thinking
            </>
          ) : plan ? (
            <>
              <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              Refresh
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" strokeWidth={1.75} />
              Generate plan
            </>
          )}
        </button>
      </div>

      {/* Exercise Count Selector */}
      <div className="flex items-center justify-between gap-2 flex-wrap bg-[#090A0D] border border-white/[0.08] rounded-xl px-2.5 py-2">
        <span className="text-xs font-medium text-[#949BA8] shrink-0">
          How many lifts?
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {[3, 4, 5, 6, 7, 8].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => setExerciseCount(count)}
              className={`w-6 sm:w-7 h-7 rounded-lg font-mono-nums text-xs font-medium cursor-pointer transition-colors ${
                exerciseCount === count
                  ? 'bg-[#F97316] text-[#090A0D] font-semibold'
                  : 'bg-[#181B23] text-[#949BA8] hover:text-[#F5F5F7]'
              }`}
            >
              {count}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Recovery Readiness (Upper / Lower & Core) */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          {recoveryGroups.map((group) => {
            const isOpen = expandedRecoveryGroup === group.id;
            const allReady = group.readyCount === group.total;
            const noneReady = group.readyCount === 0;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() =>
                  setExpandedRecoveryGroup((prev) => (prev === group.id ? null : group.id))
                }
                aria-expanded={isOpen}
                className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-1.5 text-left cursor-pointer active:scale-[0.98] transition-colors ${
                  isOpen
                    ? 'bg-[#181B23] border-[#F97316]/45 text-[#F5F5F7]'
                    : allReady
                      ? 'bg-[#181B23] border-emerald-500/25 text-emerald-300'
                      : noneReady
                        ? 'bg-[#090A0D] border-white/[0.08] text-[#949BA8]'
                        : 'bg-[#181B23] border-white/[0.10] text-[#F5F5F7]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold leading-tight truncate">
                    {group.label}
                  </div>
                  <div
                    className={`text-[10px] font-mono-nums mt-0.5 ${
                      allReady
                        ? 'text-emerald-300'
                        : noneReady
                          ? 'text-[#949BA8]'
                          : 'text-[#949BA8]'
                    }`}
                  >
                    {group.readyCount}/{group.total} ready
                  </div>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ease-athletic ${
                    isOpen ? 'rotate-180 text-[#F97316]' : 'text-[#949BA8]'
                  }`}
                  strokeWidth={1.75}
                />
              </button>
            );
          })}
        </div>

        <AnimatePresence initial={false}>
        {expandedRecoveryGroup && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-1.5 flex-wrap p-2.5 rounded-xl bg-[#090A0D] border border-white/[0.07]"
          >
            {(recoveryGroups.find((g) => g.id === expandedRecoveryGroup)?.items || []).map((r) => (
              <span
                key={r.muscle}
                className={`px-2 py-0.5 rounded-md border text-[11px] shrink-0 whitespace-nowrap ${
                  r.status === 'ready'
                    ? 'bg-[#181B23] border-emerald-500/25 text-emerald-300 font-medium'
                    : 'bg-[#12141A] border-white/[0.08] text-[#949BA8] font-normal'
                }`}
              >
                {r.muscle} •{' '}
                {r.status === 'ready'
                  ? 'Ready'
                  : r.daysSince === 0
                    ? 'Today'
                    : `${r.daysSince}d ago`}
              </span>
            ))}
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
          <span className="break-words">{error}</span>
          {onOpenAISettings && (
            <button
              type="button"
              onClick={onOpenAISettings}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold text-[10px] uppercase shrink-0 cursor-pointer"
            >
              AI Key
            </button>
          )}
        </div>
      )}

      {/* Generated Suggestion Preview */}
      {plan && (
        <div className="pt-2.5 border-t border-white/[0.08] space-y-2.5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-extrabold uppercase tracking-wider text-[#F97316]">
                {plan.focusTitle || 'Recommended Session'}
              </span>
              {plan.modelUsed && (
                <span className="font-mono-nums text-[9px] text-[#949BA8]">
                  {plan.modelUsed}
                </span>
              )}
            </div>
            {plan.rationale && (
              <p className="text-xs text-[#949BA8] mt-0.5 leading-snug">
                {plan.rationale}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <AnimatePresence mode="popLayout" initial={false}>
            {plan.exercises.map((ex, idx) => {
              const isOpen = Boolean(expandedCards[idx]);
              return (
                <motion.div
                  key={`${ex.name}-${idx}`}
                  layout
                  initial={{ opacity: 0, y: 6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                  className={`rounded-xl bg-[#090A0D] border transition-colors ${
                    isOpen ? 'border-orange-500/45' : 'border-white/[0.07]'
                  } px-3 py-2.5`}
                >
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCard(idx)}
                      aria-expanded={isOpen}
                      className="min-w-0 w-full text-left cursor-pointer active:scale-[0.99] transition-transform"
                    >
                      <div className="text-xs font-bold text-[#F5F5F7] leading-snug flex items-center gap-1.5 flex-wrap">
                        <span>{ex.name}</span>
                        {(ex.category === 'HIIT' || ex.type === 'hiit' || ex.trackingType === 'hiit_interval') && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-[#F97316] text-[9px] font-bold uppercase tracking-wider">
                            HIIT
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-[#949BA8] mt-0.5">
                        <span>{ex.muscleGroup} • {ex.equipment}</span>
                        {(() => {
                          const t = inferTrackingType(ex.name, ex.trackingType, ex);
                          if (t === 'hiit_interval') {
                            const work = ex.workSec ?? ex.reps ?? 30;
                            const rest = ex.restSec ?? ex.distance ?? 30;
                            return (
                              <span className="font-mono-nums font-bold text-[#F97316]">
                                • {ex.sets || 6} rounds • {work}s / {rest}s
                              </span>
                            );
                          }
                          if (t === 'timed_hold') {
                            return (
                              <span className="font-mono-nums font-bold text-[#F97316]">
                                • {ex.sets || 3}×{ex.reps || 45}s hold
                              </span>
                            );
                          }
                          return (
                            <span className="font-mono-nums font-bold text-[#F97316]">
                              • {ex.sets || 3}×{ex.reps || 10}
                              {t !== 'reps_only' && ex.weight ? ` @ ${ex.weight}kg` : ''}
                            </span>
                          );
                        })()}
                      </div>
                      {ex.progressionNote && (
                        <p className="text-[10px] text-[#949BA8]/90 mt-1 leading-snug">
                          {ex.progressionNote}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSwapExercise(ex, idx)}
                        disabled={swappingIndex !== null}
                        title="Don't have this equipment? Swap for another exercise targeting the same muscle"
                        aria-label={`Swap ${ex.name} for another ${ex.muscleGroup} exercise`}
                        className="h-7 px-2.5 rounded-lg bg-[#12141A] hover:bg-[#181B23] border border-white/[0.08] hover:border-white/20 text-[#949BA8] hover:text-[#F5F5F7] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors disabled:opacity-50"
                      >
                        {swappingIndex === idx ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#F97316]" />
                        ) : (
                          <ArrowLeftRight className="w-3 h-3" strokeWidth={1.75} />
                        )}
                        <span>Swap</span>
                      </button>
                      {onAddSingleExercise && (
                        <button
                          type="button"
                          onClick={() => handleAddSingle(ex, idx)}
                          className="h-7 px-2.5 rounded-lg bg-[#181B23] hover:bg-[#1E222D] border border-white/[0.10] hover:border-[#F97316] text-[#F5F5F7] text-[11px] font-medium flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#F97316]" strokeWidth={1.75} />
                          Add
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleCard(idx)}
                        aria-expanded={isOpen}
                        className={`h-7 inline-flex items-center gap-1 px-2 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-[#181B23] border-orange-500/45 text-[#F97316]'
                            : 'bg-[#12141A] border-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7]'
                        }`}
                      >
                        How-to
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 ease-athletic ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.985 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <ExerciseDemoPanel exercise={ex} />
                    </motion.div>
                  )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              const exercisesToLoad = plan.exercises;
              saveStoredCoachPlan(null);
              setPlan(null);
              onLoadPlan(exercisesToLoad);
            }}
            className="w-full h-11 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150"
          >
            <ArrowDownToLine className="w-4 h-4" strokeWidth={1.75} />
            Load all into today’s log
          </button>
          {plan.modelUsed && (
            <div className="flex flex-col items-end gap-1">
              <span className="px-2 py-0.5 rounded-md bg-[#090A0D] border border-white/[0.08] font-mono-nums text-[11px] text-[#949BA8]">
                {plan.modelUsed}
              </span>
              {plan.hydrogenFallbackReason && (
                <span className="text-[10px] text-[#949BA8]/80 text-right break-words">
                  Hydrogen skipped: {plan.hydrogenFallbackReason}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>

    {/* Smoked-Glass Coach Copilot Bar & Reply Banner */}
    <div
      className="fixed left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-xl z-20 space-y-2"
      style={{ bottom: 'calc(82px + env(safe-area-inset-bottom))' }}
    >
      <AnimatePresence initial={false}>
      {copilotBanner && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="copilot-reply-glass rounded-2xl px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setCopilotBanner((prev) =>
                  prev ? { ...prev, expanded: !prev.expanded } : null
                )
              }
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <p
                className={`text-[#F5F5F7] leading-snug ${
                  copilotBanner.expanded ? '' : 'line-clamp-3'
                }`}
              >
                {copilotBanner.reply}
              </p>
              {(copilotBanner.tags?.length > 0 || copilotBanner.modelUsed) && (
                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                  {copilotBanner.tags?.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold"
                    >
                      {tag}
                    </span>
                  ))}
                  {copilotBanner.modelUsed && (
                    <span className="font-mono-nums text-[10px] text-[#949BA8]">
                      {copilotBanner.modelUsed}
                    </span>
                  )}
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCopilotBanner(null)}
              aria-label="Dismiss Coach reply"
              className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#949BA8] hover:text-[#F5F5F7] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {showPhotoMenu && (
        <div className="animate-panel-enter copilot-reply-glass rounded-2xl p-1.5 inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => cameraCaptureRef.current?.click()}
            className="h-8 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#F5F5F7] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#F97316]" />
            Take Photo
          </button>
          <button
            type="button"
            onClick={() => galleryPickerRef.current?.click()}
            className="h-8 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#F5F5F7] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#F97316]" />
            Gallery
          </button>
        </div>
      )}

      {copilotImage && (
        <div className="animate-panel-enter copilot-reply-glass rounded-xl px-2.5 py-1.5 inline-flex items-center gap-2">
          <img
            src={copilotImage.previewUrl}
            alt="Attached machine"
            className="w-7 h-7 rounded-lg object-cover border border-white/15"
          />
          <span className="text-[11px] text-[#F5F5F7] font-medium">
            Machine photo attached
          </span>
          <button
            type="button"
            onClick={() => setCopilotImage(null)}
            aria-label="Remove attached photo"
            className="w-5 h-5 rounded-full bg-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleCopilotSubmit}
        className="copilot-glass-bar rounded-[22px] p-1.5 flex items-center gap-1.5"
      >
        <input
          ref={cameraCaptureRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleCopilotFileSelected}
          className="hidden"
        />
        <input
          ref={galleryPickerRef}
          type="file"
          accept="image/*"
          onChange={handleCopilotFileSelected}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => setShowPhotoMenu((v) => !v)}
          disabled={copilotLoading}
          aria-label="Attach machine photo or take photo"
          title="Take photo or choose from gallery"
          className={`w-9 h-9 rounded-2xl border flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-colors disabled:opacity-50 ${
            showPhotoMenu || copilotImage
              ? 'bg-white/[0.12] border-[#F97316]/60 text-[#F97316]'
              : 'bg-white/[0.05] border-white/[0.10] text-[#949BA8] hover:text-[#F5F5F7]'
          }`}
        >
          <Camera className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <input
          type="text"
          value={copilotInput}
          onChange={(e) => setCopilotInput(e.target.value)}
          placeholder="Ask Coach, add Pec Deck, or snap a machine..."
          disabled={copilotLoading}
          className="flex-1 min-w-0 h-9 px-2 bg-transparent text-xs text-[#F5F5F7] placeholder:text-[#949BA8]/75 focus:outline-none"
        />

        <button
          type="submit"
          disabled={copilotLoading || (!copilotInput.trim() && !copilotImage)}
          aria-label="Send to Coach Copilot"
          className="copilot-send-pill h-9 px-3 rounded-2xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-45"
        >
          {copilotLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.25} />
          )}
          <span>Send</span>
        </button>
      </form>
    </div>
    </>
  );
}
