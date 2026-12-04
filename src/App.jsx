import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Dumbbell,
  TrendingUp,
  CalendarDays,
  BookOpen,
  Plus,
  Layers,
  Disc,
  Timer,
  Cloud,
  CloudOff,
  CloudUpload,
  RefreshCw,
} from 'lucide-react';
import { DEFAULT_EXERCISES } from './data/exercises';
import {
  loadLocalLogs,
  saveLocalLogs,
  loadLocalTemplates,
  saveLocalTemplates,
  loadLocalCustomExercises,
  saveLocalCustomExercises,
  syncWorkoutEntryToSupabase,
  deleteWorkoutEntryFromSupabase,
  syncTemplateToSupabase,
  deleteTemplateFromSupabase,
  syncCustomExerciseToSupabase,
  pushAllLocalToSupabase,
  pullFromSupabase,
  formatSupabaseError,
  supabase,
} from './lib/supabase';
import {
  calcEntryVolume,
  generateId,
  isExercisePR,
  toDateKey,
} from './utils/workoutMath';
import DateStrip from './components/DateStrip';
import BodyMapSVG from './components/BodyMapSVG';
import WorkoutEntryCard from './components/WorkoutEntryCard';
import ExercisePickerModal from './components/ExercisePickerModal';
import PlateCalculatorModal from './components/PlateCalculatorModal';
import RestTimerBar from './components/RestTimerBar';
import TemplatesModal from './components/TemplatesModal';
import ProgressTab from './components/ProgressTab';
import HistoryTab from './components/HistoryTab';

export default function App() {
  const [activeTab, setActiveTab] = useState('log'); // 'log' | 'progress' | 'history'
  const [selectedDate, setSelectedDate] = useState(() => toDateKey());
  const [muscleFilter, setMuscleFilter] = useState(null);

  // Offline-first state
  const [logsByDate, setLogsByDate] = useState(() => loadLocalLogs());
  const [templates, setTemplates] = useState(() => loadLocalTemplates());
  const [customExercises, setCustomExercises] = useState(() =>
    loadLocalCustomExercises()
  );
  const [syncState, setSyncState] = useState(() =>
    !navigator.onLine ? 'offline' : supabase ? 'synced' : 'local'
  );

  // Modals
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [plateCalcState, setPlateCalcState] = useState({
    open: false,
    initialWeight: 60,
    onApply: null,
  });

  // Rest Timer
  const [showTimer, setShowTimer] = useState(false);
  const [defaultRestSec, setDefaultRestSec] = useState(90);
  const [timerSeconds, setTimerSeconds] = useState(90);
  const [timerRunning, setTimerRunning] = useState(false);

  const allExercises = useMemo(
    () => [...customExercises, ...DEFAULT_EXERCISES],
    [customExercises]
  );

  // Persist to localStorage on change
  useEffect(() => {
    saveLocalLogs(logsByDate);
  }, [logsByDate]);

  useEffect(() => {
    saveLocalTemplates(templates);
  }, [templates]);

  useEffect(() => {
    saveLocalCustomExercises(customExercises);
  }, [customExercises]);

  // Pull-to-refresh state
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [showSyncError, setShowSyncError] = useState(false);
  const touchStartYRef = useRef(null);
  const latestDataRef = useRef({ logsByDate, templates, customExercises });
  const hasMountedRef = useRef(false);

  useEffect(() => {
    latestDataRef.current = { logsByDate, templates, customExercises };
  }, [logsByDate, templates, customExercises]);

  const refreshFromSupabase = useCallback(async () => {
    if (!supabase || !navigator.onLine) {
      setSyncState(navigator.onLine ? 'local' : 'offline');
      if (!supabase) {
        setSyncError('Supabase client is not initialized (missing URL or anon key).');
      }
      return;
    }
    setSyncState('syncing');

    const pushRes = await pushAllLocalToSupabase(latestDataRef.current);
    const remote = await pullFromSupabase();

    const err =
      (pushRes && !pushRes.ok && !pushRes.offline ? pushRes.error : null) ||
      remote?.error ||
      null;

    if (!remote || err) {
      setSyncState('error');
      setSyncError(
        formatSupabaseError(err) || 'Failed to sync with Supabase.'
      );
      setShowSyncError(true);
      return;
    }

    setSyncError('');
    setShowSyncError(false);

    if (remote.logs && remote.logs.length > 0) {
      setLogsByDate((prev) => {
        const next = { ...prev };
        for (const row of remote.logs) {
          const d = row.workout_date || row.date;
          if (!d) continue;
          const list = next[d] ? [...next[d]] : [];
          if (!list.some((item) => item.id === row.id)) {
            const matchedEx = DEFAULT_EXERCISES.find(
              (ex) =>
                ex.name.toLowerCase() ===
                (row.exercise_name || '').toLowerCase()
            );
            const fallbackSets = Array.from(
              { length: Math.max(1, Number(row.sets) || 1) },
              (_, idx) => ({
                id: `${row.id}-s-${idx}`,
                type: 'N',
                weight: Number(row.weight_kg) || 0,
                reps: Number(row.reps) || 1,
                distance: 0,
                completed: true,
              })
            );
            const parsedSets = Array.isArray(row.set_details)
              ? row.set_details
              : Array.isArray(row.sets)
                ? row.sets
                : fallbackSets;

            list.push({
              id: row.id,
              date: d,
              exerciseId:
                matchedEx?.id ||
                (row.exercise_name || 'exercise')
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-'),
              exerciseName: row.exercise_name,
              muscleGroup: row.muscle_group,
              equipment: row.equipment || matchedEx?.equipment || 'Barbell',
              trackingType: matchedEx?.trackingType || 'weight_reps',
              sets: parsedSets,
              notes: row.notes || undefined,
              updatedAt: row.created_at,
            });
            next[d] = list;
          }
        }
        return next;
      });
    }

    if (remote.templates && remote.templates.length > 0) {
      setTemplates((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const merged = [...prev];
        for (const t of remote.templates) {
          if (!existingIds.has(t.id)) {
            merged.push({
              id: t.id,
              name: t.template_name || t.name,
              exercises: Array.isArray(t.exercises) ? t.exercises : [],
              createdAt: t.created_at,
            });
          }
        }
        return merged;
      });
    }

    if (remote.customExercises && remote.customExercises.length > 0) {
      setCustomExercises((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const merged = [...prev];
        for (const c of remote.customExercises) {
          if (!existingIds.has(c.id)) {
            merged.push({
              id: c.id,
              name: c.exercise_name || c.name,
              muscleGroup: c.muscle_group,
              equipment: c.equipment || 'Barbell',
              trackingType: c.tracking_type || 'weight_reps',
              isCustom: true,
              createdAt: c.created_at,
            });
          }
        }
        return merged;
      });
    }

    setSyncState('synced');
  }, []);

  // Auto-push any localStorage changes to Supabase (debounced)
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (!supabase || !navigator.onLine) return;

    const timer = setTimeout(async () => {
      const res = await pushAllLocalToSupabase({
        logsByDate,
        templates,
        customExercises,
      });
      if (res.ok) {
        setSyncState('synced');
        setSyncError('');
        setShowSyncError(false);
      } else if (!res.offline) {
        setSyncState('error');
        setSyncError(formatSupabaseError(res.error));
        setShowSyncError(true);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [logsByDate, templates, customExercises]);

  // Network listeners + initial Supabase pull + SW controllerchange reload
  useEffect(() => {
    const onOnline = () => {
      setSyncState(supabase ? 'synced' : 'local');
      refreshFromSupabase();
    };
    const onOffline = () => setSyncState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    refreshFromSupabase();

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, [refreshFromSupabase]);

  const currentDayEntries = useMemo(
    () => logsByDate[selectedDate] || [],
    [logsByDate, selectedDate]
  );

  const trainedMusclesToday = useMemo(
    () => Array.from(new Set(currentDayEntries.map((e) => e.muscleGroup))),
    [currentDayEntries]
  );

  const visibleEntries = useMemo(() => {
    if (!muscleFilter) return currentDayEntries;
    return currentDayEntries.filter((e) => e.muscleGroup === muscleFilter);
  }, [currentDayEntries, muscleFilter]);

  const dayStats = useMemo(() => {
    let sets = 0;
    let volume = 0;
    for (const e of currentDayEntries) {
      sets += e.sets?.length || 0;
      if (e.trackingType === 'weight_reps') {
        volume += calcEntryVolume(e);
      }
    }
    return { sets, volume: Math.round(volume) };
  }, [currentDayEntries]);

  const handleAddExerciseToDay = (exercise) => {
    const newEntry = {
      id: generateId(),
      date: selectedDate,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: exercise.equipment,
      trackingType: exercise.trackingType || 'weight_reps',
      sets: [
        {
          id: generateId(),
          type: 'N',
          weight: exercise.trackingType === 'weight_reps' ? 20 : 0,
          reps: 10,
          distance: 0,
          completed: false,
        },
      ],
      updatedAt: new Date().toISOString(),
    };

    setLogsByDate((prev) => ({
      ...prev,
      [selectedDate]: [...(prev[selectedDate] || []), newEntry],
    }));
    setShowExercisePicker(false);
    setActiveTab('log');
    syncWorkoutEntryToSupabase(newEntry).then((r) => {
      if (r.ok) setSyncState('synced');
    });
  };

  const handleUpdateEntry = (updatedEntry) => {
    setLogsByDate((prev) => ({
      ...prev,
      [selectedDate]: (prev[selectedDate] || []).map((e) =>
        e.id === updatedEntry.id ? updatedEntry : e
      ),
    }));
    syncWorkoutEntryToSupabase(updatedEntry).then((r) => {
      if (r.ok) setSyncState('synced');
    });
  };

  const handleDeleteEntry = (entryId) => {
    setLogsByDate((prev) => {
      const remaining = (prev[selectedDate] || []).filter((e) => e.id !== entryId);
      const next = { ...prev };
      if (remaining.length === 0) {
        delete next[selectedDate];
      } else {
        next[selectedDate] = remaining;
      }
      return next;
    });
    deleteWorkoutEntryFromSupabase(entryId);
  };

  const handleAddCustomExercise = (ex) => {
    setCustomExercises((prev) => [ex, ...prev]);
    syncCustomExerciseToSupabase(ex);
  };

  const handleSaveTemplate = (tpl) => {
    setTemplates((prev) => [tpl, ...prev]);
    syncTemplateToSupabase(tpl);
  };

  const handleDeleteTemplate = (tplId) => {
    setTemplates((prev) => prev.filter((t) => t.id !== tplId));
    deleteTemplateFromSupabase(tplId);
  };

  const handleLoadTemplate = (tpl) => {
    const newEntries = tpl.exercises.map((item) => ({
      id: generateId(),
      date: selectedDate,
      exerciseId: item.exerciseId,
      exerciseName: item.exerciseName,
      muscleGroup: item.muscleGroup,
      equipment: item.equipment,
      trackingType: item.trackingType || 'weight_reps',
      sets: Array.from({ length: item.setsCount || 3 }, () => ({
        id: generateId(),
        type: 'N',
        weight: item.trackingType === 'weight_reps' ? item.defaultWeight ?? 20 : 0,
        reps: item.defaultReps ?? 10,
        distance: 0,
        completed: false,
      })),
      updatedAt: new Date().toISOString(),
    }));

    setLogsByDate((prev) => ({
      ...prev,
      [selectedDate]: [...(prev[selectedDate] || []), ...newEntries],
    }));

    newEntries.forEach((e) => syncWorkoutEntryToSupabase(e));
  };

  const triggerAutoRest = useCallback(() => {
    setTimerSeconds(defaultRestSec);
    setTimerRunning(true);
    setShowTimer(true);
  }, [defaultRestSec]);

  const handleTick = useCallback(() => {
    setTimerSeconds((s) => Math.max(0, s - 1));
  }, []);

  const handleFullRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshFromSupabase();
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } else if (reg.installing) {
            reg.installing.addEventListener('statechange', (e) => {
              if (e.target.state === 'installed' && navigator.serviceWorker.controller) {
                window.location.reload();
              }
            });
          }
        }
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, refreshFromSupabase]);

  const handleTouchStart = (e) => {
    if (showExercisePicker || showTemplates || plateCalcState.open) return;
    if (window.scrollY <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e) => {
    if (touchStartYRef.current === null || isRefreshing) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0 && window.scrollY <= 0) {
      setPullDistance(Math.min(84, delta * 0.5));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 56 && !isRefreshing) {
      handleFullRefresh();
    }
    setPullDistance(0);
    touchStartYRef.current = null;
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col"
    >
      {(pullDistance > 10 || isRefreshing) && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-400 bg-[#0B0E14] overflow-hidden transition-all"
          style={{ height: isRefreshing ? 40 : Math.min(48, pullDistance) }}
        >
          <RefreshCw
            className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          <span>
            {isRefreshing
              ? 'Syncing & checking updates...'
              : pullDistance >= 56
                ? 'Release to refresh'
                : 'Pull down to refresh'}
          </span>
        </div>
      )}
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0E14]/90 backdrop-blur-md border-b border-slate-800/80 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Dumbbell className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white leading-none">
                IRONLEG
              </h1>
              <button
                type="button"
                onClick={() => {
                  if (syncState === 'error' && syncError) {
                    setShowSyncError((s) => !s);
                  }
                }}
                title={syncState === 'error' ? syncError : undefined}
                className={`flex items-center gap-1.5 mt-0.5 text-left ${
                  syncState === 'error' ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {syncState === 'offline' ? (
                  <CloudOff className="w-3 h-3 text-slate-500" />
                ) : (
                  <Cloud
                    className={`w-3 h-3 ${
                      syncState === 'error' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  />
                )}
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    syncState === 'error'
                      ? 'text-rose-400 underline decoration-dotted'
                      : 'text-slate-400'
                  }`}
                >
                  {syncState === 'offline'
                    ? 'Offline Mode'
                    : syncState === 'syncing'
                      ? 'Syncing...'
                      : syncState === 'error'
                        ? 'Sync Error'
                        : syncState === 'local'
                          ? 'Local Only'
                          : 'Synced'}
                </span>
              </button>
            </div>
          </div>

          {/* Quick Gym Tools */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={refreshFromSupabase}
              disabled={syncState === 'syncing'}
              className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold active:scale-95 transition-colors ${
                syncState === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
              } disabled:opacity-60`}
              title="Push local data to Supabase and pull cloud data"
            >
              <CloudUpload
                className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-pulse' : ''}`}
              />
              <span className="text-[11px] whitespace-nowrap">
                {syncState === 'syncing' ? 'Syncing...' : 'Sync to Cloud'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTimer((s) => !s);
                if (!showTimer && timerSeconds === 0) setTimerSeconds(defaultRestSec);
              }}
              className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold tabular-nums active:scale-95 ${
                timerRunning
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-[#151A23] border-slate-800 text-slate-300'
              }`}
              title="Rest Timer"
            >
              <Timer className="w-4 h-4" />
              {timerRunning && (
                <span>
                  {Math.floor(timerSeconds / 60)}:
                  {String(timerSeconds % 60).padStart(2, '0')}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                setPlateCalcState({ open: true, initialWeight: 60, onApply: null })
              }
              className="w-9 h-9 rounded-xl bg-[#151A23] border border-slate-800 text-slate-300 flex items-center justify-center active:scale-95"
              title="Barbell Plate Calculator"
            >
              <Disc className="w-4 h-4 text-emerald-400" />
            </button>
            <button
              type="button"
              onClick={() => setShowTemplates(true)}
              className="w-9 h-9 rounded-xl bg-[#151A23] border border-slate-800 text-slate-300 flex items-center justify-center active:scale-95"
              title="Workout Templates"
            >
              <Layers className="w-4 h-4 text-emerald-400" />
            </button>
          </div>
        </div>
        {syncState === 'error' && showSyncError && syncError && (
          <div className="max-w-2xl mx-auto mt-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
            <span className="break-all">{syncError}</span>
            <button
              type="button"
              onClick={() => setShowSyncError(false)}
              className="text-[11px] font-bold text-rose-200 shrink-0 px-2 py-0.5 rounded bg-rose-500/20"
            >
              Dismiss
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'log' && (
          <>
            <DateStrip
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              logsByDate={logsByDate}
            />

            <div className="p-3.5 space-y-3.5 pb-28 max-w-2xl mx-auto">
              {/* Interactive Body Map */}
              <BodyMapSVG
                trainedMuscles={trainedMusclesToday}
                selectedMuscle={muscleFilter}
                onSelectMuscle={setMuscleFilter}
              />

              {/* Day Summary + Primary Actions */}
              <div className="flex items-center justify-between gap-2 bg-[#151A23] border border-slate-800/80 rounded-2xl p-3">
                <div className="flex items-center gap-4 tabular-nums">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Sets
                    </div>
                    <div className="text-base font-extrabold text-white">
                      {dayStats.sets}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-slate-800" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Volume
                    </div>
                    <div className="text-base font-extrabold text-emerald-400">
                      {dayStats.volume.toLocaleString()} kg
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTemplates(true)}
                    className="h-10 px-3 rounded-xl bg-[#0B0E14] border border-slate-800 text-xs font-semibold text-slate-200 active:scale-95"
                  >
                    Templates
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowExercisePicker(true)}
                    className="h-10 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 active:scale-95"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    Add Exercise
                  </button>
                </div>
              </div>

              {/* Logged Exercises */}
              {visibleEntries.length === 0 ? (
                <div className="bg-[#151A23] border border-dashed border-slate-800 rounded-2xl p-8 text-center space-y-3">
                  <Dumbbell className="w-10 h-10 text-slate-600 mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-slate-300">
                      {muscleFilter
                        ? `No ${muscleFilter} exercises logged today`
                        : 'No exercises logged for this day'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Tap "+ Add Exercise" or load a saved routine template.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowExercisePicker(true)}
                      className="px-4 h-10 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs active:scale-95"
                    >
                      + Add {muscleFilter || 'Exercise'}
                    </button>
                    {muscleFilter && (
                      <button
                        type="button"
                        onClick={() => setMuscleFilter(null)}
                        className="px-4 h-10 rounded-xl bg-[#0B0E14] border border-slate-800 text-slate-300 text-xs font-semibold"
                      >
                        Show All
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleEntries.map((entry) => (
                    <WorkoutEntryCard
                      key={entry.id}
                      entry={entry}
                      dateStr={selectedDate}
                      logsByDate={logsByDate}
                      isPR={isExercisePR(logsByDate, selectedDate, entry)}
                      onUpdateEntry={handleUpdateEntry}
                      onDeleteEntry={handleDeleteEntry}
                      onOpenPlateCalc={(initialWeight, onApply) =>
                        setPlateCalcState({ open: true, initialWeight, onApply })
                      }
                      onSetCompleted={triggerAutoRest}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'progress' && <ProgressTab logsByDate={logsByDate} />}

        {activeTab === 'history' && (
          <HistoryTab
            logsByDate={logsByDate}
            onJumpToDate={(dateStr) => {
              setSelectedDate(dateStr);
              setActiveTab('log');
            }}
          />
        )}
      </main>

      {/* Rest Timer Floating Bar */}
      {showTimer && (
        <RestTimerBar
          timerSeconds={timerSeconds}
          isRunning={timerRunning}
          defaultDuration={defaultRestSec}
          onSelectPreset={(sec) => {
            setDefaultRestSec(sec);
            setTimerSeconds(sec);
            setTimerRunning(true);
          }}
          onStart={() => setTimerRunning(true)}
          onPause={() => setTimerRunning(false)}
          onReset={() => {
            setTimerRunning(false);
            setTimerSeconds(defaultRestSec);
          }}
          onClose={() => {
            setTimerRunning(false);
            setShowTimer(false);
          }}
          onTick={handleTick}
        />
      )}

      {/* Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#151A23]/95 backdrop-blur-md border-t border-slate-800/80 pb-safe">
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
              activeTab === 'log' ? 'text-emerald-400' : 'text-slate-500'
            }`}
          >
            <Dumbbell className="w-5 h-5" />
            Log
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
              activeTab === 'progress' ? 'text-emerald-400' : 'text-slate-500'
            }`}
          >
            <TrendingUp className="w-5 h-5" />
            Progress
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
              activeTab === 'history' ? 'text-emerald-400' : 'text-slate-500'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            History
          </button>
          <button
            type="button"
            onClick={() => setShowExercisePicker(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-emerald-400 transition-colors"
          >
            <BookOpen className="w-5 h-5" />
            Exercises
          </button>
        </div>
      </nav>

      {/* Modals */}
      {showExercisePicker && (
        <ExercisePickerModal
          exercises={allExercises}
          initialMuscle={muscleFilter}
          onSelectExercise={handleAddExerciseToDay}
          onAddCustomExercise={handleAddCustomExercise}
          onClose={() => setShowExercisePicker(false)}
        />
      )}

      {showTemplates && (
        <TemplatesModal
          templates={templates}
          currentDayEntries={currentDayEntries}
          onSaveTemplate={handleSaveTemplate}
          onLoadTemplate={handleLoadTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {plateCalcState.open && (
        <PlateCalculatorModal
          initialWeight={plateCalcState.initialWeight}
          onApply={plateCalcState.onApply}
          onClose={() =>
            setPlateCalcState({ open: false, initialWeight: 60, onApply: null })
          }
        />
      )}
    </div>
  );
}
