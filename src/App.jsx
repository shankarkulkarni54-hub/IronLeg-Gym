import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Dumbbell,
  CalendarDays,
  BookOpen,
  Layers,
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
import HistoryTab from './components/HistoryTab';

export default function App() {
  const [activeTab, setActiveTab] = useState('log'); // 'log' | 'history'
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
      className="min-h-screen bg-[#090A0D] text-[#F5F5F7] flex flex-col"
    >
      {(pullDistance > 10 || isRefreshing) && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-bold text-[#F97316] bg-[#090A0D] overflow-hidden transition-all"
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
      <header className="sticky top-0 z-30 bg-[#090A0D]/92 backdrop-blur-md border-b border-white/[0.08] px-3.5 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
              <Dumbbell className="w-5 h-5 text-[#090A0D] stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#F5F5F7] leading-none">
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
                  <CloudOff className="w-3 h-3 text-[#8A94A6]" />
                ) : (
                  <Cloud
                    className={`w-3 h-3 ${
                      syncState === 'error' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  />
                )}
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    syncState === 'error'
                      ? 'text-rose-400 underline decoration-dotted'
                      : syncState === 'synced'
                        ? 'text-emerald-400'
                        : 'text-[#8A94A6]'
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={refreshFromSupabase}
              disabled={syncState === 'syncing'}
              className={`h-9 px-3 rounded-full border flex items-center gap-1.5 text-xs font-bold cursor-pointer active:scale-95 transition-colors ${
                syncState === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#12141A] border-white/10 text-[#F5F5F7] hover:border-orange-500/45'
              } disabled:opacity-60`}
              title="Push local data to Supabase and pull cloud data"
            >
              <CloudUpload
                className={`w-3.5 h-3.5 text-[#F97316] ${syncState === 'syncing' ? 'animate-pulse' : ''}`}
              />
              <span className="text-[11px] whitespace-nowrap">
                {syncState === 'syncing' ? 'Syncing...' : 'Sync to Cloud'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowTemplates(true)}
              className="w-9 h-9 rounded-full bg-[#12141A] border border-white/10 text-[#F5F5F7] hover:border-orange-500/45 flex items-center justify-center cursor-pointer active:scale-95"
              title="Workout Templates"
              aria-label="Workout Templates"
            >
              <Layers className="w-4 h-4 text-[#F97316]" />
            </button>
          </div>
        </div>
        {syncState === 'error' && showSyncError && syncError && (
          <div className="max-w-xl mx-auto mt-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
            <span className="break-all">{syncError}</span>
            <button
              type="button"
              onClick={() => setShowSyncError(false)}
              className="text-[11px] font-bold text-rose-200 shrink-0 px-2 py-0.5 rounded bg-rose-500/20 cursor-pointer"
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

            <div className="pb-32">
              {/* Session Completed Header Banner when marked done */}
              {isDayCompleted && (
                <div className="max-w-xl mx-auto px-4 pt-3">
                  <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-display text-lg font-extrabold uppercase tracking-wide text-emerald-300 leading-none">
                          Session Completed
                        </div>
                        <p className="text-[11px] text-[#8A94A6] mt-0.5 truncate">
                          {currentDayEntries.length} exercises • {dayStats.sets} sets • {dayStats.volume.toLocaleString()} kg
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleCompleteWorkout}
                      className="h-9 px-3 rounded-full bg-[#090A0D] border border-white/10 text-xs font-bold text-[#F5F5F7] flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  </div>
                </div>
              )}

              {/* Open Atmospheric Split Hero: Muscle Silhouette + Editorial Metrics */}
              <BodyMapSVG
                trainedMuscles={trainedMusclesToday}
                trainedBackSubParts={backSubParts}
                selectedMuscle={muscleFilter}
                onSelectMuscle={setMuscleFilter}
                dayStats={dayStats}
                onOpenTemplates={() => setShowTemplates(true)}
                onOpenAddExercise={() => setShowExercisePicker(true)}
              />

              {/* Connected Fit AI Workout Log List */}
              <div className="max-w-xl mx-auto px-4 pt-4 space-y-3">
                {visibleEntries.length > 0 && (
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-extrabold uppercase tracking-wider text-[#F5F5F7]">
                      {muscleFilter ? `${muscleFilter} Log` : 'Workout Log'}
                    </h2>
                    <span className="font-mono-nums text-xs font-semibold text-[#8A94A6]">
                      {visibleEntries.length} lift{visibleEntries.length === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                {visibleEntries.length === 0 ? (
                  <div className="border border-dashed border-white/10 rounded-3xl p-8 text-center space-y-3">
                    <Dumbbell className="w-10 h-10 text-[#8A94A6] mx-auto" />
                    <div>
                      <p className="text-sm font-bold text-[#F5F5F7]">
                        {muscleFilter
                          ? `No ${muscleFilter} exercises logged today`
                          : 'No exercises logged for this day'}
                      </p>
                      <p className="text-xs text-[#8A94A6] mt-1">
                        Tap "+ Add Exercise" above or load a saved template.
                      </p>
                    </div>
                    {muscleFilter && (
                      <button
                        type="button"
                        onClick={() => setMuscleFilter(null)}
                        className="px-4 h-10 rounded-full bg-white/[0.06] border border-white/10 text-[#F5F5F7] text-xs font-semibold cursor-pointer"
                      >
                        Show All Zones
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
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

                {/* Docked Complete Workout Action Bar */}
                {currentDayEntries.length > 0 && !isDayCompleted && (
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={handleToggleCompleteWorkout}
                      className="w-full h-13 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#090A0D] font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150 ease-athletic shadow-lg shadow-emerald-500/20"
                    >
                      <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                      Complete Workout
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'history' && (
          <HistoryTab
            logsByDate={logsByDate}
            onJumpToDate={(dateStr) => {
              setSelectedDate(dateStr);
              setActiveTab('log');
            }}
          />
        )}

        {activeTab === 'lifts' && (
          <ExercisePickerModal
            exercises={allExercises}
            initialMuscle={muscleFilter}
            embedded
            onSelectExercise={handleAddExerciseToDay}
            onAddCustomExercise={handleAddCustomExercise}
          />
        )}
      </main>

      {/* Floating Glass Pill Bottom Navigation Dock */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-28px)] max-w-md z-30 rounded-full bg-[#161922]/90 backdrop-blur-xl border border-white/12 shadow-2xl px-2 py-1.5"
      >
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('log');
            }}
            className={`h-12 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === 'log' && !showExercisePicker
                ? 'bg-[#F97316] text-[#090A0D]'
                : 'text-[#8A94A6] hover:text-[#F5F5F7]'
            }`}
          >
            <Dumbbell className="w-4 h-4" />
            Log
          </button>
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('history');
            }}
            className={`h-12 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === 'history' && !showExercisePicker
                ? 'bg-[#F97316] text-[#090A0D]'
                : 'text-[#8A94A6] hover:text-[#F5F5F7]'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            History
          </button>
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('lifts');
            }}
            className={`h-12 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              activeTab === 'lifts' || showExercisePicker
                ? 'bg-[#F97316] text-[#090A0D]'
                : 'text-[#8A94A6] hover:text-[#F5F5F7]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Lifts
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
