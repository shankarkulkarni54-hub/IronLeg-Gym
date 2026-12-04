import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Dumbbell,
  TrendingUp,
  CalendarDays,
  BookOpen,
  Plus,
  Layers,
  Flame,
  Cloud,
  CloudOff,
  CloudUpload,
  RefreshCw,
  CheckCircle2,
  Undo2,
} from 'lucide-react';
import { DEFAULT_EXERCISES, inferEquipmentFromName } from './data/exercises';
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
  dedupeDayEntries,
  formatSupabaseError,
  supabase,
} from './lib/supabase';
import {
  calcEntryVolume,
  estimateDailyCalories,
  generateId,
  getBackSubPartsHit,
  isExercisePR,
  toDateKey,
} from './utils/workoutMath';
import DateStrip from './components/DateStrip';
import BodyMapSVG from './components/BodyMapSVG';
import WorkoutEntryCard from './components/WorkoutEntryCard';
import ExercisePickerModal from './components/ExercisePickerModal';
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
      const remoteDupIdsToDelete = [];
      setLogsByDate((prev) => {
        const next = { ...prev };
        for (const row of remote.logs) {
          const d = row.workout_date || row.date;
          if (!d) continue;
          const list = next[d] ? [...next[d]] : [];
          const rowNameKey = (row.exercise_name || '').trim().toLowerCase();
          const alreadyHasId = list.some((item) => item.id === row.id);
          const sameNameIdx = list.findIndex(
            (item) => (item.exerciseName || '').trim().toLowerCase() === rowNameKey
          );

          const matchedEx = DEFAULT_EXERCISES.find(
            (ex) => ex.name.toLowerCase() === rowNameKey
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

          const mappedEntry = {
            id: row.id,
            date: d,
            exerciseId:
              matchedEx?.id ||
              (row.exercise_name || 'exercise')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-'),
            exerciseName: row.exercise_name,
            muscleGroup: row.muscle_group,
            equipment: inferEquipmentFromName(
              row.exercise_name,
              row.equipment || matchedEx?.equipment
            ),
            trackingType: matchedEx?.trackingType || 'weight_reps',
            sets: parsedSets,
            notes: row.notes || undefined,
            updatedAt: row.created_at,
          };

          if (!alreadyHasId && sameNameIdx === -1) {
            list.push(mappedEntry);
          } else if (sameNameIdx !== -1 && list[sameNameIdx].id !== row.id) {
            const existing = list[sameNameIdx];
            if (parsedSets.length > (existing.sets?.length || 0)) {
              remoteDupIdsToDelete.push(existing.id);
              list[sameNameIdx] = mappedEntry;
            } else {
              remoteDupIdsToDelete.push(row.id);
            }
          }

          const { deduped, duplicateIds } = dedupeDayEntries(list);
          if (duplicateIds.length > 0) {
            remoteDupIdsToDelete.push(...duplicateIds);
          }
          next[d] = deduped;
        }
        return next;
      });

      if (remoteDupIdsToDelete.length > 0) {
        Promise.all(
          Array.from(new Set(remoteDupIdsToDelete)).map((dupId) =>
            deleteWorkoutEntryFromSupabase(dupId)
          )
        ).catch(() => {});
      }
    }

    if (remote.templates && remote.templates.length > 0) {
      setTemplates((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const existingNames = new Set(
          prev.map((t) => (t.name || '').trim().toLowerCase())
        );
        const merged = [...prev];
        for (const t of remote.templates) {
          const tName = (t.template_name || t.name || '').trim();
          if (!existingIds.has(t.id) && !existingNames.has(tName.toLowerCase())) {
            merged.push({
              id: t.id,
              name: tName,
              exercises: Array.isArray(t.exercises) ? t.exercises : [],
              createdAt: t.created_at,
            });
            existingIds.add(t.id);
            existingNames.add(tName.toLowerCase());
          }
        }
        return merged;
      });
    }

    if (remote.customExercises && remote.customExercises.length > 0) {
      setCustomExercises((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const existingNames = new Set(
          prev.map((c) => (c.name || '').trim().toLowerCase())
        );
        const merged = [...prev];
        for (const c of remote.customExercises) {
          const cName = (c.exercise_name || c.name || '').trim();
          if (!existingIds.has(c.id) && !existingNames.has(cName.toLowerCase())) {
            merged.push({
              id: c.id,
              name: cName,
              muscleGroup: c.muscle_group,
              equipment: inferEquipmentFromName(cName, c.equipment || 'Barbell'),
              trackingType: c.tracking_type || 'weight_reps',
              isCustom: true,
              createdAt: c.created_at,
            });
            existingIds.add(c.id);
            existingNames.add(cName.toLowerCase());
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
    const estCalories = estimateDailyCalories(currentDayEntries);
    return { sets, volume: Math.round(volume), estCalories };
  }, [currentDayEntries]);

  const backSubParts = useMemo(
    () => getBackSubPartsHit(currentDayEntries),
    [currentDayEntries]
  );

  const isDayCompleted = useMemo(
    () =>
      currentDayEntries.length > 0 &&
      currentDayEntries.every(
        (e) =>
          Array.isArray(e.sets) &&
          e.sets.length > 0 &&
          e.sets.every((s) => Boolean(s.completed))
      ),
    [currentDayEntries]
  );

  const handleToggleCompleteWorkout = () => {
    if (currentDayEntries.length === 0) return;
    const nextDone = !isDayCompleted;
    const nowIso = new Date().toISOString();
    const updatedDay = currentDayEntries.map((entry) => ({
      ...entry,
      sets: (entry.sets || []).map((s) => ({ ...s, completed: nextDone })),
      updatedAt: nowIso,
    }));

    setLogsByDate((prev) => ({
      ...prev,
      [selectedDate]: updatedDay,
    }));
  };

  const handleAddExerciseToDay = (exercise) => {
    const existingList = logsByDate[selectedDate] || [];
    const existingIdx = existingList.findIndex(
      (e) =>
        e.exerciseId === exercise.id ||
        (e.exerciseName || '').toLowerCase() === (exercise.name || '').toLowerCase()
    );

    if (existingIdx !== -1) {
      // Avoid duplicating the same exercise card on the same day; move it to the top instead
      const existingEntry = existingList[existingIdx];
      const reordered = [
        existingEntry,
        ...existingList.filter((_, idx) => idx !== existingIdx),
      ];
      setLogsByDate((prev) => ({
        ...prev,
        [selectedDate]: reordered,
      }));
      setShowExercisePicker(false);
      setActiveTab('log');
      return;
    }

    const newEntry = {
      id: generateId(),
      date: selectedDate,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: inferEquipmentFromName(exercise.name, exercise.equipment),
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

    // Place newly added exercise at the top of the day's list
    setLogsByDate((prev) => ({
      ...prev,
      [selectedDate]: [newEntry, ...(prev[selectedDate] || [])],
    }));
    setShowExercisePicker(false);
    setActiveTab('log');
    syncWorkoutEntryToSupabase(newEntry).then((r) => {
      if (r.ok) setSyncState('synced');
    });
  };

  const handleUpdateEntry = (updatedEntry) => {
    setLogsByDate((prev) => {
      const list = prev[selectedDate] || [];
      const others = list.filter((e) => e.id !== updatedEntry.id);
      return {
        ...prev,
        // Move active/edited exercise to the top of the day's list
        [selectedDate]: [updatedEntry, ...others],
      };
    });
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
    if (showExercisePicker || showTemplates) return;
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
                trainedBackSubParts={backSubParts}
                selectedMuscle={muscleFilter}
                onSelectMuscle={setMuscleFilter}
              />

              {/* Day Summary + Primary Actions */}
              <div className="flex items-center justify-between gap-2 flex-wrap bg-[#151A23] border border-slate-800/80 rounded-2xl p-3">
                <div className="flex items-center gap-3.5 tabular-nums">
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
                  <div className="h-7 w-px bg-slate-800" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500 flex items-center gap-1">
                      <Flame className="w-3 h-3 text-amber-400" />
                      Burn (est.)
                    </div>
                    <div className="text-base font-extrabold text-amber-400">
                      ~{dayStats.estCalories} kcal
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

              {/* Complete Workout Banner / Button */}
              {currentDayEntries.length > 0 && (
                <div
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                    isDayCompleted
                      ? 'bg-emerald-500/15 border-emerald-500/40'
                      : 'bg-[#151A23] border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${
                        isDayCompleted ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">
                        {isDayCompleted
                          ? 'Workout Completed'
                          : 'Finish Today’s Session'}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {isDayCompleted
                          ? `All ${currentDayEntries.length} exercise${currentDayEntries.length === 1 ? '' : 's'} marked complete`
                          : `Mark all ${currentDayEntries.length} exercise${currentDayEntries.length === 1 ? '' : 's'} as completed`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCompleteWorkout}
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-colors ${
                      isDayCompleted
                        ? 'bg-[#0B0E14] border border-slate-700 text-slate-200 hover:text-white'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {isDayCompleted ? (
                      <>
                        <Undo2 className="w-3.5 h-3.5" />
                        Undo
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Complete Workout
                      </>
                    )}
                  </button>
                </div>
              )}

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
                  {visibleEntries.map((entry, idx) => (
                    <WorkoutEntryCard
                      key={entry.id}
                      entry={entry}
                      dateStr={selectedDate}
                      logsByDate={logsByDate}
                      isPR={isExercisePR(logsByDate, selectedDate, entry)}
                      isTop={idx === 0}
                      onUpdateEntry={handleUpdateEntry}
                      onDeleteEntry={handleDeleteEntry}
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
    </div>
  );
}
