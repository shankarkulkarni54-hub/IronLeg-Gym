import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Copy,
  Plus,
  Trash2,
  Trophy,
  Zap,
  ListOrdered,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Cable,
  Cpu,
  User,
  Mic,
  Undo2,
  X,
} from 'lucide-react';
import {
  calcEntryBest1RM,
  calcEntryMaxWeight,
  calcEntryVolume,
  findPreviousExerciseSession,
  generateId,
  parseSpokenSets,
} from '../utils/workoutMath';
import {
  inferEquipmentFromName,
  inferTrackingType,
} from '../data/exercises';
import ExerciseDemoPanel from './ExerciseDemoPanel';

const SET_TYPES = [
  { code: 'N', label: 'Normal', cls: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  { code: 'W', label: 'Warm-up', cls: 'bg-[#181B23] text-[#949BA8] border-white/15' },
  { code: 'D', label: 'Drop', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/35' },
  { code: 'F', label: 'Failure', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35' },
];

const EQUIPMENT_META = {
  Barbell: {
    avatar: 'bg-orange-500/15 text-[#F97316] border-orange-500/30',
    Icon: Dumbbell,
  },
  Dumbbell: {
    avatar: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    Icon: Dumbbell,
  },
  Cable: {
    avatar: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    Icon: Cable,
  },
  Machine: {
    avatar: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    Icon: Cpu,
  },
  Bodyweight: {
    avatar: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    Icon: User,
  },
};

function getSetTypeMeta(code) {
  return SET_TYPES.find((t) => t.code === code) || SET_TYPES[0];
}

function nextSetType(code) {
  const idx = SET_TYPES.findIndex((t) => t.code === code);
  return SET_TYPES[(idx + 1) % SET_TYPES.length].code;
}

export default function WorkoutEntryCard({
  entry,
  dateStr,
  logsByDate,
  isPR,
  isTop = false,
  onUpdateEntry,
  onDeleteEntry,
}) {
  const [mode, setMode] = useState('sets');
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors
      }
    };
  }, []);

  const tracking = inferTrackingType(entry.exerciseName, entry.trackingType);
  const firstSet = entry.sets[0] || {
    weight: 20,
    reps: tracking === 'timed_hold' ? 45 : tracking === 'hiit_interval' ? 30 : 10,
    distance: tracking === 'hiit_interval' ? 30 : 0,
  };
  const [quickWeight, setQuickWeight] = useState(firstSet.weight ?? 20);
  const [quickSets, setQuickSets] = useState(Math.max(1, entry.sets.length || (tracking === 'hiit_interval' ? 6 : 3)));
  const [quickReps, setQuickReps] = useState(
    firstSet.reps ?? (tracking === 'timed_hold' ? 45 : tracking === 'hiit_interval' ? 30 : 10)
  );
  const [quickDistance, setQuickDistance] = useState(
    firstSet.distance ?? (tracking === 'hiit_interval' ? 30 : 0)
  );

  const prevSession = findPreviousExerciseSession(logsByDate, dateStr, entry.exerciseId);
  const volume = calcEntryVolume(entry);
  const best1RM = calcEntryBest1RM(entry);
  const maxWeight = calcEntryMaxWeight(entry);
  const equipmentLabel = inferEquipmentFromName(entry.exerciseName, entry.equipment);
  const equipMeta = EQUIPMENT_META[equipmentLabel] || EQUIPMENT_META.Barbell;
  const EquipIcon = equipMeta.Icon;

  const handleCopyLast = () => {
    if (!prevSession) return;
    const copiedSets = prevSession.entry.sets.map((s) => ({
      ...s,
      id: generateId(),
      completed: false,
    }));
    onUpdateEntry({ ...entry, sets: copiedSets, updatedAt: new Date().toISOString() });
    if (copiedSets[0]) {
      setQuickWeight(copiedSets[0].weight ?? 0);
      setQuickSets(copiedSets.length);
      setQuickReps(copiedSets[0].reps ?? 10);
      setQuickDistance(copiedSets[0].distance ?? 0);
    }
  };

  const handleApplyQuick = () => {
    const count = Math.max(1, Math.min(20, Number(quickSets) || 1));
    const newSets = Array.from({ length: count }, () => ({
      id: generateId(),
      type: 'N',
      weight: tracking === 'weight_reps' ? Number(quickWeight) || 0 : 0,
      reps: Number(quickReps) || 0,
      distance:
        tracking === 'duration_distance' || tracking === 'hiit_interval'
          ? Number(quickDistance) || 0
          : 0,
      completed: true,
    }));
    onUpdateEntry({ ...entry, sets: newSets, updatedAt: new Date().toISOString() });
  };

  const updateSet = (setId, patch) => {
    const updated = entry.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s));
    onUpdateEntry({ ...entry, sets: updated, updatedAt: new Date().toISOString() });
  };

  const addSet = () => {
    const last = entry.sets[entry.sets.length - 1] || {
      type: 'N',
      weight: 20,
      reps: 10,
      distance: 0,
    };
    const newSet = {
      id: generateId(),
      type: last.type === 'W' ? 'N' : last.type || 'N',
      weight: last.weight ?? 0,
      reps: last.reps ?? 10,
      distance: last.distance ?? 0,
      completed: false,
    };
    onUpdateEntry({
      ...entry,
      sets: [...entry.sets, newSet],
      updatedAt: new Date().toISOString(),
    });
  };

  const removeSet = (setId) => {
    const filtered = entry.sets.filter((s) => s.id !== setId);
    onUpdateEntry({ ...entry, sets: filtered, updatedAt: new Date().toISOString() });
  };

  const handleVoiceToggle = () => {
    if (voiceListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setVoiceListening(false);
      setVoiceMessage(null);
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setVoiceMessage({
        kind: 'error',
        text: 'Voice logging requires Chrome on Android or desktop.',
      });
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognitionRef.current = recognition;

      setVoiceListening(true);
      setVoiceMessage({
        kind: 'listening',
        text:
          tracking === 'timed_hold'
            ? 'Listening... say 45 45 60'
            : tracking === 'hiit_interval'
              ? 'Listening... say 30/30 30/30'
              : 'Listening... say 10/12 15/10',
      });

      recognition.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        const parsedSets = parseSpokenSets(transcript, tracking);
        setVoiceListening(false);

        if (parsedSets.length === 0) {
          setVoiceMessage({
            kind: 'error',
            text: transcript
              ? `Heard "${transcript}" — say numbers like 10/12 15/10`
              : 'Did not catch any numbers — try again.',
          });
          return;
        }

        const prevSets = entry.sets;
        onUpdateEntry({
          ...entry,
          sets: parsedSets,
          updatedAt: new Date().toISOString(),
        });
        setMode('sets');
        setVoiceMessage({
          kind: 'success',
          text: `Logged ${parsedSets.length} ${
            tracking === 'hiit_interval'
              ? parsedSets.length === 1
                ? 'round'
                : 'rounds'
              : parsedSets.length === 1
                ? 'set'
                : 'sets'
          }`,
          undoSets: prevSets,
        });
      };

      recognition.onerror = (event) => {
        setVoiceListening(false);
        const errCode = event?.error || '';
        setVoiceMessage({
          kind: 'error',
          text:
            errCode === 'not-allowed'
              ? 'Microphone permission denied.'
              : errCode === 'no-speech'
                ? 'No speech detected — tap mic and try again.'
                : 'Voice recognition unavailable — try again.',
        });
      };

      recognition.onend = () => {
        setVoiceListening(false);
      };

      recognition.start();
    } catch {
      setVoiceListening(false);
      setVoiceMessage({
        kind: 'error',
        text: 'Could not start microphone.',
      });
    }
  };

  const handleVoiceUndo = () => {
    if (!voiceMessage?.undoSets) return;
    onUpdateEntry({
      ...entry,
      sets: voiceMessage.undoSets,
      updatedAt: new Date().toISOString(),
    });
    setVoiceMessage(null);
  };

  return (
    <article
      className={`transition-[background-color,box-shadow] duration-150 ease-athletic rounded-2xl p-4 ${
        isExpanded
          ? 'surface-card ring-1 ring-white/15'
          : 'surface-card'
      }`}
    >
      {/* Unified Single-Column Card Header */}
      <div className="flex items-start justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="min-w-0 flex-1 flex items-center gap-3 text-left cursor-pointer"
        >
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${equipMeta.avatar}`}
          >
            <EquipIcon className="w-4 h-4" />
          </div>

          <motion.div layout="position" className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isTop && (
                <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-[#F97316] text-[9px] font-extrabold uppercase tracking-wider shrink-0 whitespace-nowrap">
                  Latest
                </span>
              )}
              {isPR && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-extrabold uppercase shrink-0 whitespace-nowrap">
                  <Trophy className="w-2.5 h-2.5" />
                  PR
                </span>
              )}
              {tracking === 'weight_reps' && best1RM > 0 && (
                <span className="font-mono-nums text-[10px] font-semibold text-[#949BA8] whitespace-nowrap">
                  1RM {best1RM}kg
                </span>
              )}
            </div>
            <h3 className="text-[15px] font-bold text-[#F5F5F7] leading-snug mt-0.5 break-words">
              {entry.exerciseName}
            </h3>
          </motion.div>
        </button>

        <div className="flex items-center gap-1 shrink-0 pt-0.5">
          {isExpanded && (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={handleVoiceToggle}
                aria-label={voiceListening ? 'Stop voice logging' : 'Voice log sets'}
                title={voiceListening ? 'Stop listening' : 'Speak sets (e.g. 10/12 15/10)'}
                className={`relative w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  voiceListening
                    ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/45'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#F97316]'
                }`}
              >
                {voiceListening && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                )}
                <Mic className="w-4 h-4" strokeWidth={1.75} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onDeleteEntry(entry.id)}
                className="w-11 h-11 rounded-full text-[#949BA8] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Remove exercise"
              >
                <Trash2 className="w-4 h-4" />
              </motion.button>
            </>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setIsExpanded((v) => !v)}
            className="w-11 h-11 rounded-full bg-white/[0.04] hover:bg-white/[0.08] text-[#F5F5F7] flex items-center justify-center cursor-pointer transition-colors"
            aria-label={isExpanded ? 'Collapse exercise' : 'Expand exercise'}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ease-athletic ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </motion.button>
        </div>
      </div>

      {/* Consistent Summary Footer on Every Card + Direct How-to Toggle */}
      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#090A0D]/75 border border-white/[0.06] flex items-center justify-between gap-2 text-left cursor-pointer hover:border-white/15 transition-colors"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-[#949BA8] min-w-0 truncate">
            <span className="text-[#F5F5F7]/85 font-semibold shrink-0">{entry.muscleGroup}</span>
            <span className="shrink-0">•</span>
            <span className="truncate">{equipmentLabel}</span>
          </div>

          <div className="font-mono-nums text-[11px] font-bold text-[#F5F5F7] shrink-0 whitespace-nowrap">
            {tracking === 'hiit_interval' ? (
              <>
                {entry.sets.length} {entry.sets.length === 1 ? 'round' : 'rounds'}
                {entry.sets[0]
                  ? ` • ${Number(entry.sets[0].reps) || 30}s / ${Number(entry.sets[0].distance) || 30}s`
                  : ''}
              </>
            ) : tracking === 'timed_hold' ? (
              <>
                {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'}
                {entry.sets[0]?.reps ? ` • ${entry.sets[0].reps}s` : ''}
              </>
            ) : tracking === 'duration_distance' ? (
              <>
                {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'}
                {entry.sets[0]?.reps ? ` • ${entry.sets[0].reps} min` : ''}
                {entry.sets[0]?.distance ? ` • ${entry.sets[0].distance} km` : ''}
              </>
            ) : (
              <>
                {entry.sets.length} sets
                {tracking === 'weight_reps' && maxWeight > 0 ? ` • ${maxWeight}kg` : ''}
                {tracking === 'weight_reps' && volume > 0
                  ? ` • ${Math.round(volume).toLocaleString()} kg`
                  : ''}
              </>
            )}
          </div>
        </button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowHowTo((v) => !v)}
          aria-expanded={showHowTo}
          className={`shrink-0 h-[34px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
            showHowTo
              ? 'bg-[#181B23] border-orange-500/45 text-[#F97316]'
              : 'bg-[#090A0D]/75 border-white/[0.06] text-[#949BA8] hover:text-[#F5F5F7] hover:border-white/15'
          }`}
        >
          How-to
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-athletic ${
              showHowTo ? 'rotate-180' : ''
            }`}
          />
        </motion.button>
      </div>

      {/* Collapsible How-to Demo (accessible whether card is collapsed or expanded) */}
      <AnimatePresence initial={false}>
        {showHowTo && (
          <motion.div
            key="howto-drawer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-2">
              <ExerciseDemoPanel
                exercise={{
                  name: entry.exerciseName,
                  muscleGroup: entry.muscleGroup,
                  equipment: equipmentLabel,
                  trackingType: tracking,
                  formCues: entry.formCues || [],
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanded Drawer (smooth height collapse with overflow clipping) */}
      <AnimatePresence initial={false}>
      {isExpanded && (
        <motion.div
          key="sets-drawer"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
        <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-3">
          <AnimatePresence initial={false}>
            {voiceMessage && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                  voiceMessage.kind === 'listening'
                    ? 'bg-rose-500/10 border-rose-500/30 text-[#F5F5F7]'
                    : voiceMessage.kind === 'success'
                      ? 'bg-[#181B23] border-white/10 text-[#F5F5F7]'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {voiceMessage.kind === 'listening' && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                  )}
                  <span className="truncate font-medium">{voiceMessage.text}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {voiceMessage.kind === 'success' && voiceMessage.undoSets && (
                    <button
                      type="button"
                      onClick={handleVoiceUndo}
                      className="px-2 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[#F97316] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      Undo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (voiceListening) handleVoiceToggle();
                      else setVoiceMessage(null);
                    }}
                    aria-label="Dismiss voice status"
                    className="w-6 h-6 rounded-full text-[#949BA8] hover:text-[#F5F5F7] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="relative inline-flex rounded-full bg-[#090A0D] p-0.5 border border-white/10">
              <button
                type="button"
                onClick={() => setMode('sets')}
                className={`relative flex items-center gap-1 px-3 h-8 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                  mode === 'sets'
                    ? 'text-[#090A0D]'
                    : 'text-[#949BA8] hover:text-[#F5F5F7]'
                }`}
              >
                {mode === 'sets' && (
                  <motion.div
                    layoutId={`mode-pill-${entry.id}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                    className="absolute inset-0 rounded-full bg-[#F97316]"
                  />
                )}
                <ListOrdered className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">Set-by-Set</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('quick')}
                className={`relative flex items-center gap-1 px-3 h-8 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                  mode === 'quick'
                    ? 'text-[#090A0D]'
                    : 'text-[#949BA8] hover:text-[#F5F5F7]'
                }`}
              >
                {mode === 'quick' && (
                  <motion.div
                    layoutId={`mode-pill-${entry.id}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                    className="absolute inset-0 rounded-full bg-[#F97316]"
                  />
                )}
                <Zap className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">Quick</span>
              </button>
            </div>

            {prevSession && (
              <button
                type="button"
                onClick={handleCopyLast}
                className="flex items-center gap-1.5 px-3 h-8 rounded-full bg-[#090A0D] border border-white/10 text-[11px] font-bold text-orange-300 hover:border-orange-500/40 cursor-pointer active:scale-95 transition-transform"
                title={`Copy sets from ${prevSession.date}`}
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Last
              </button>
            )}
          </div>

          {mode === 'quick' ? (
            <div className="bg-[#090A0D] border border-white/10 rounded-xl p-3 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {tracking === 'weight_reps' && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={quickWeight}
                      onChange={(e) => setQuickWeight(e.target.value)}
                      className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                    />
                  </div>
                )}

                {tracking !== 'duration_distance' && tracking !== 'hiit_interval' ? (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Sets
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={quickSets}
                        onChange={(e) => setQuickSets(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        {tracking === 'timed_hold' ? 'Hold (sec)' : 'Reps'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quickReps}
                        onChange={(e) => setQuickReps(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  </>
                ) : tracking === 'hiit_interval' ? (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Work (sec)
                      </label>
                      <input
                        type="number"
                        min="5"
                        step="5"
                        value={quickReps}
                        onChange={(e) => setQuickReps(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Rest (sec)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="5"
                        value={quickDistance}
                        onChange={(e) => setQuickDistance(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Rounds
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quickSets}
                        onChange={(e) => setQuickSets(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={quickReps}
                        onChange={(e) => setQuickReps(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Distance (km)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={quickDistance}
                        onChange={(e) => setQuickDistance(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1">
                        Rounds
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quickSets}
                        onChange={(e) => setQuickSets(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleApplyQuick}
                className="w-full h-11 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider cursor-pointer active:scale-[0.98] transition-transform"
              >
                {tracking === 'weight_reps'
                  ? `Apply ${quickWeight} kg × ${quickSets} × ${quickReps}`
                  : tracking === 'reps_only'
                    ? `Apply ${quickSets} sets × ${quickReps} reps`
                    : tracking === 'timed_hold'
                      ? `Apply ${quickSets} sets × ${quickReps}s hold`
                      : tracking === 'hiit_interval'
                        ? `Apply ${quickReps}s / ${quickDistance}s × ${quickSets} rounds`
                        : `Apply ${quickReps} min • ${quickDistance} km`}
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-12 gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#949BA8]">
                <div className="col-span-2 text-center">
                  {tracking === 'hiit_interval' ? 'Round' : 'Set'}
                </div>
                {tracking === 'weight_reps' && (
                  <>
                    <div className="col-span-5 text-center">kg</div>
                    <div className="col-span-4 text-center">Reps</div>
                  </>
                )}
                {tracking === 'reps_only' && (
                  <div className="col-span-9 text-center">Reps</div>
                )}
                {tracking === 'timed_hold' && (
                  <div className="col-span-9 text-center">Sec</div>
                )}
                {tracking === 'duration_distance' && (
                  <>
                    <div className="col-span-5 text-center">Min</div>
                    <div className="col-span-4 text-center">km</div>
                  </>
                )}
                {tracking === 'hiit_interval' && (
                  <>
                    <div className="col-span-5 text-center">Work (sec)</div>
                    <div className="col-span-4 text-center">Rest (sec)</div>
                  </>
                )}
                <div className="col-span-1" />
              </div>

              {entry.sets.map((s, idx) => {
                const typeMeta = getSetTypeMeta(s.type);
                return (
                  <div
                    key={s.id}
                    className="grid grid-cols-12 gap-1.5 items-center p-1 rounded-xl bg-[#090A0D]"
                  >
                    <div className="col-span-2 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => updateSet(s.id, { type: nextSetType(s.type) })}
                        title={`Set type: ${typeMeta.label} (tap to cycle)`}
                        className={`w-10 h-10 rounded-lg border text-xs font-bold font-mono-nums flex items-center justify-center cursor-pointer active:scale-90 transition-transform ${typeMeta.cls}`}
                      >
                        {s.type === 'N' ? idx + 1 : s.type}
                      </button>
                    </div>

                    {tracking === 'weight_reps' && (
                      <>
                        <div className="col-span-5">
                          <input
                            type="number"
                            step="0.5"
                            value={s.weight}
                            onChange={(e) =>
                              updateSet(s.id, {
                                weight: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-11 px-2 rounded-lg bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(s.id, {
                                reps: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-11 px-2 rounded-lg bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                          />
                        </div>
                      </>
                    )}

                    {(tracking === 'reps_only' || tracking === 'timed_hold') && (
                      <div className="col-span-9">
                        <input
                          type="number"
                          value={s.reps}
                          onChange={(e) =>
                            updateSet(s.id, {
                              reps: e.target.value === '' ? '' : Number(e.target.value),
                            })
                          }
                          className="w-full h-11 px-2 rounded-lg bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                        />
                      </div>
                    )}

                    {(tracking === 'duration_distance' || tracking === 'hiit_interval') && (
                      <>
                        <div className="col-span-5">
                          <input
                            type="number"
                            step={tracking === 'hiit_interval' ? '5' : '0.5'}
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(s.id, {
                                reps: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-11 px-2 rounded-lg bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            step={tracking === 'hiit_interval' ? '5' : '0.1'}
                            value={s.distance ?? 0}
                            onChange={(e) =>
                              updateSet(s.id, {
                                distance: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-11 px-2 rounded-lg bg-[#14171F] border border-white/10 text-center text-sm font-bold font-mono-nums text-[#F5F5F7] focus:outline-none focus:border-[#F97316]"
                          />
                        </div>
                      </>
                    )}

                    <div className="col-span-1 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => removeSet(s.id)}
                        className="w-8 h-11 rounded-lg text-[#949BA8] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        aria-label="Delete set"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addSet}
                className="w-full h-11 rounded-full bg-[#090A0D] border border-dashed border-white/15 hover:border-[#F97316]/60 text-xs font-bold text-[#949BA8] hover:text-orange-300 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99] transition-colors"
              >
                <Plus className="w-4 h-4" />
                {tracking === 'hiit_interval' ? 'Add Round' : 'Add Set'}
              </button>
            </div>
          )}
        </div>
        </motion.div>
      )}
      </AnimatePresence>
    </article>
  );
}
