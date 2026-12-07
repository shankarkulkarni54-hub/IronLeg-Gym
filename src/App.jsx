import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Dumbbell,
  CalendarDays,
  BookOpen,
  KeyRound,
  Cloud,
  CloudOff,
  CloudUpload,
  RefreshCw,
  CheckCircle2,
  Undo2,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { DEFAULT_EXERCISES, inferEquipmentFromName } from './data/exercises';
import {
  loadLocalLogs,
  saveLocalLogs,
  loadLocalCustomExercises,
  saveLocalCustomExercises,
  loadLocalHealthIntel,
  saveLocalHealthIntel,
  syncWorkoutEntryToSupabase,
  deleteWorkoutEntryFromSupabase,
  syncCustomExerciseToSupabase,
  deleteCustomExerciseFromSupabase,
  syncHealthIntelToSupabase,
  pullHealthIntelFromSupabase,
  pushAllLocalToSupabase,
  pullFromSupabase,
  dedupeDayEntries,
  formatSupabaseError,
  supabase,
} from './lib/supabase';
import { hasAnyLocalAIKey, callIronLegAI } from './lib/ai';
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
import AICoachCard from './components/AICoachCard';
import AISettingsModal from './components/AISettingsModal';
import HistoryTab from './components/HistoryTab';
import IntelTab from './components/IntelTab';

export default function App() {
  const [activeTab, setActiveTab] = useState('log'); // 'log' | 'coach' | 'intel' | 'history' | 'lifts'
  const [selectedDate, setSelectedDate] = useState(() => toDateKey());
  const [muscleFilter, setMuscleFilter] = useState(null);

  // Offline-first state
  const [logsByDate, setLogsByDate] = useState(() => loadLocalLogs());
  const [customExercises, setCustomExercises] = useState(() =>
    loadLocalCustomExercises()
  );
  const [healthIntel, setHealthIntel] = useState(() => loadLocalHealthIntel());
  const [syncState, setSyncState] = useState(() =>
    !navigator.onLine ? 'offline' : supabase ? 'synced' : 'local'
  );

  // Modals
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);
  const [hasLocalAIKey, setHasLocalAIKey] = useState(() =>
    hasAnyLocalAIKey()
  );

  const normalizeExerciseKey = (name) =>
    String(name || '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, ' ');

  const allExercises = useMemo(() => {
    const seenIds = new Set();
    const seenNames = new Set();
    const result = [];
    for (const ex of [...customExercises, ...DEFAULT_EXERCISES]) {
      const key = normalizeExerciseKey(ex?.name);
      if (!key || seenIds.has(ex.id) || seenNames.has(key)) continue;
      seenIds.add(ex.id);
      seenNames.add(key);
      result.push(ex);
    }
    return result;
  }, [customExercises]);

  const recentExerciseNames = useMemo(() => {
    const names = new Set();
    for (const entries of Object.values(logsByDate)) {
      for (const e of entries || []) {
        if (e?.exerciseName) names.add(e.exerciseName);
      }
    }
    return Array.from(names);
  }, [logsByDate]);

  // Persist to localStorage on change
  useEffect(() => {
    saveLocalLogs(logsByDate);
  }, [logsByDate]);

  useEffect(() => {
    saveLocalCustomExercises(customExercises);
  }, [customExercises]);

  // Pull-to-refresh state
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [showSyncError, setShowSyncError] = useState(false);
  const touchStartYRef = useRef(null);
  const latestDataRef = useRef({ logsByDate, customExercises });
  const hasMountedRef = useRef(false);

  useEffect(() => {
    latestDataRef.current = { logsByDate, customExercises };
  }, [logsByDate, customExercises]);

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

    if (remote.customExercises && remote.customExercises.length > 0) {
      setCustomExercises((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const existingNames = new Set(
          prev.map((c) => normalizeExerciseKey(c.name))
        );
        const merged = [...prev];
        for (const c of remote.customExercises) {
          const cName = (c.exercise_name || c.name || '').trim();
          const cKey = normalizeExerciseKey(cName);
          if (!existingIds.has(c.id) && !existingNames.has(cKey)) {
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
            existingNames.add(cKey);
          }
        }
        return merged;
      });
    }

    setSyncState('synced');

    // Quietly pull health intel if table exists in Supabase
    pullHealthIntelFromSupabase()
      .then((res) => {
        if (!res?.ok || !res.intel) return;
        setHealthIntel((prev) => {
          const prevTime = Date.parse(prev?.updatedAt || 0) || 0;
          const remoteTime = Date.parse(res.intel.updatedAt || 0) || 0;
          if (remoteTime > prevTime) {
            saveLocalHealthIntel(res.intel);
            return res.intel;
          }
          return prev;
        });
      })
      .catch(() => {});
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
  }, [logsByDate, customExercises]);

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
    let cardioMinutes = 0;
    let cardioDistance = 0;
    for (const e of currentDayEntries) {
      sets += e.sets?.length || 0;
      if (e.trackingType === 'weight_reps') {
        volume += calcEntryVolume(e);
      } else if (e.trackingType === 'duration_distance') {
        for (const s of e.sets || []) {
          cardioMinutes += Number(s.reps) || 0;
          cardioDistance += Number(s.distance) || 0;
        }
      }
    }
    const estCalories = estimateDailyCalories(currentDayEntries);
    return {
      sets,
      volume: Math.round(volume),
      estCalories,
      cardioMinutes: Math.round(cardioMinutes),
      cardioDistance: Math.round(cardioDistance * 10) / 10,
    };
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
    const key = normalizeExerciseKey(ex?.name);
    if (!key) return;
    setCustomExercises((prev) => {
      if (prev.some((c) => normalizeExerciseKey(c.name) === key)) {
        return prev;
      }
      return [ex, ...prev];
    });
    syncCustomExerciseToSupabase(ex);

    // Silently polish spelling/capitalization in the background
    if (hasAnyLocalAIKey() && ex.name) {
      callIronLegAI({
        action: 'polish_text',
        kind: 'exercise_name',
        text: ex.name,
      })
        .then((res) => {
          const cleanName = String(res?.correctedText || '').trim();
          if (!cleanName || cleanName === ex.name) return;

          setCustomExercises((prev) =>
            prev.map((c) => {
              if (c.id !== ex.id) return c;
              const updated = { ...c, name: cleanName };
              syncCustomExerciseToSupabase(updated);
              return updated;
            })
          );

          setLogsByDate((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const [dateKey, list] of Object.entries(prev)) {
              const updatedList = (list || []).map((entry) => {
                if (entry.exerciseId !== ex.id && entry.exerciseName !== ex.name) {
                  return entry;
                }
                changed = true;
                const updatedEntry = {
                  ...entry,
                  exerciseName: cleanName,
                  updatedAt: new Date().toISOString(),
                };
                syncWorkoutEntryToSupabase(updatedEntry);
                return updatedEntry;
              });
              next[dateKey] = updatedList;
            }
            return changed ? next : prev;
          });
        })
        .catch(() => {});
    }
  };

  const handleUpdateHealthIntel = (nextIntel) => {
    setHealthIntel(nextIntel);
    saveLocalHealthIntel(nextIntel);
    syncHealthIntelToSupabase(nextIntel).catch(() => {});
  };

  const handleDeleteCustomExercise = (exerciseId) => {
    setCustomExercises((prev) => prev.filter((c) => c.id !== exerciseId));
    deleteCustomExerciseFromSupabase(exerciseId);
  };

  const buildEntryFromAISuggestion = (item) => {
    const name = (item?.name || '').trim();
    if (!name) return null;

    const matched = allExercises.find(
      (ex) => ex.name.toLowerCase() === name.toLowerCase()
    );
    const tracking = item.trackingType || matched?.trackingType || 'weight_reps';
    const setCount = Math.max(1, Math.min(10, Number(item.sets) || 3));
    const repsCount = Math.max(1, Number(item.reps) || 10);
    const weightVal = tracking === 'weight_reps' ? Number(item.weight) || 20 : 0;

    return {
      id: generateId(),
      date: selectedDate,
      exerciseId:
        matched?.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      exerciseName: matched?.name || name,
      muscleGroup: item.muscleGroup || matched?.muscleGroup || 'Chest',
      equipment: inferEquipmentFromName(
        name,
        item.equipment || matched?.equipment
      ),
      trackingType: tracking,
      sets: Array.from({ length: setCount }, () => ({
        id: generateId(),
        type: 'N',
        weight: weightVal,
        reps: repsCount,
        distance: 0,
        completed: false,
      })),
      updatedAt: new Date().toISOString(),
    };
  };

  const handleAddSingleAIExercise = (item, switchToLog = false) => {
    const entry = buildEntryFromAISuggestion(item);
    if (!entry) return;
    setLogsByDate((prev) => {
      const existing = prev[selectedDate] || [];
      const { deduped } = dedupeDayEntries([entry, ...existing]);
      return {
        ...prev,
        [selectedDate]: deduped,
      };
    });
    syncWorkoutEntryToSupabase(entry);
    if (switchToLog) {
      setActiveTab('log');
    }
  };

  const handleLoadAIPlan = (suggestedExercises = []) => {
    if (!Array.isArray(suggestedExercises) || suggestedExercises.length === 0) return;

    const newEntries = suggestedExercises
      .map(buildEntryFromAISuggestion)
      .filter(Boolean);
    if (newEntries.length === 0) return;

    setLogsByDate((prev) => {
      const existing = prev[selectedDate] || [];
      const { deduped } = dedupeDayEntries([...newEntries, ...existing]);
      return {
        ...prev,
        [selectedDate]: deduped,
      };
    });

    newEntries.forEach((e) => syncWorkoutEntryToSupabase(e));
    setActiveTab('log');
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
    if (showExercisePicker || showAISettings) return;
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
      className="min-h-screen bg-[#091514] text-[#F2FBF7] flex flex-col"
    >
      {(pullDistance > 10 || isRefreshing) && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-bold text-[#F97316] bg-[#091514] overflow-hidden transition-all"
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
      <header className="sticky top-0 z-30 bg-[#091514]/92 backdrop-blur-md border-b border-white/[0.08] px-3.5 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
              <Dumbbell className="w-5 h-5 text-[#091514] stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#F2FBF7] leading-none">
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
                  <CloudOff className="w-3 h-3 text-[#86A89E]" />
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
                        : 'text-[#86A89E]'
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
                  : 'bg-[#0F211F] border-white/10 text-[#F2FBF7] hover:border-orange-500/45'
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
              onClick={() => setShowAISettings(true)}
              className="w-9 h-9 rounded-full bg-[#0F211F] border border-white/10 text-[#F2FBF7] hover:border-orange-500/45 flex items-center justify-center cursor-pointer active:scale-95 relative"
              title="AI Settings (Gemini API Key)"
              aria-label="AI Settings"
            >
              <KeyRound className="w-4 h-4 text-[#F97316]" />
              {hasLocalAIKey && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 border border-[#091514] absolute top-1 right-1" />
              )}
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
              onSelectDate={(d) => {
                setSelectedDate(d);
                setMuscleFilter(null);
              }}
              logsByDate={logsByDate}
            />

            <div className="pb-40">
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
                        <p className="text-[11px] text-[#86A89E] mt-0.5 truncate">
                          {currentDayEntries.length} exercises • {dayStats.sets} sets • {dayStats.volume.toLocaleString()} kg
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleCompleteWorkout}
                      className="h-9 px-3 rounded-full bg-[#091514] border border-white/10 text-xs font-bold text-[#F2FBF7] flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  </div>
                </div>
              )}

              {/* Open Atmospheric Split Hero: Muscle Silhouette + Editorial Metrics */}
              <BodyMapSVG
                selectedDate={selectedDate}
                trainedMuscles={trainedMusclesToday}
                trainedBackSubParts={backSubParts}
                selectedMuscle={muscleFilter}
                onSelectMuscle={setMuscleFilter}
                dayStats={dayStats}
                onOpenAddExercise={() => setShowExercisePicker(true)}
              />

              {/* Workout Log */}
              <div className="max-w-xl mx-auto px-4 pt-4 space-y-3">
                {visibleEntries.length > 0 && (
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-extrabold uppercase tracking-wider text-[#F2FBF7]">
                      {muscleFilter ? `${muscleFilter} Log` : 'Workout Log'}
                    </h2>
                    <span className="font-mono-nums text-xs font-semibold text-[#86A89E]">
                      {visibleEntries.length} lift{visibleEntries.length === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                {visibleEntries.length === 0 ? (
                  <div className="border border-dashed border-white/10 rounded-3xl p-8 text-center space-y-3">
                    <Dumbbell className="w-10 h-10 text-[#86A89E] mx-auto" />
                    <div>
                      <p className="text-sm font-bold text-[#F2FBF7]">
                        {muscleFilter
                          ? `No ${muscleFilter} exercises logged today`
                          : 'No exercises logged for this day'}
                      </p>
                      <p className="text-xs text-[#86A89E] mt-1">
                        Tap "+ Add Lift" above or open the Coach tab for an AI plan.
                      </p>
                    </div>
                    {muscleFilter && (
                      <button
                        type="button"
                        onClick={() => setMuscleFilter(null)}
                        className="px-4 h-10 rounded-full bg-white/[0.06] border border-white/10 text-[#F2FBF7] text-xs font-semibold cursor-pointer"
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
                      className="w-full h-13 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#091514] font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150 ease-athletic shadow-lg shadow-emerald-500/20"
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

        {activeTab === 'coach' && (
          <div className="max-w-xl mx-auto px-4 pt-4 pb-32">
            <AICoachCard
              logsByDate={logsByDate}
              selectedDate={selectedDate}
              allExercises={allExercises}
              healthIntel={healthIntel}
              onAddSingleExercise={handleAddSingleAIExercise}
              onLoadPlan={handleLoadAIPlan}
              onOpenAISettings={() => setShowAISettings(true)}
            />
          </div>
        )}

        {activeTab === 'intel' && (
          <IntelTab
            healthIntel={healthIntel}
            onUpdateHealthIntel={handleUpdateHealthIntel}
            onOpenAISettings={() => setShowAISettings(true)}
          />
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
            recentExerciseNames={recentExerciseNames}
            initialMuscle={muscleFilter}
            embedded
            onSelectExercise={handleAddExerciseToDay}
            onAddCustomExercise={handleAddCustomExercise}
            onDeleteCustomExercise={handleDeleteCustomExercise}
            onOpenAISettings={() => setShowAISettings(true)}
          />
        )}
      </main>

      {/* Floating Glass Pill Bottom Navigation Dock */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-20px)] max-w-md z-30 rounded-full bg-[#132825]/90 backdrop-blur-xl border border-white/12 shadow-2xl px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('log');
            }}
            className={`h-12 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.94] transition-[transform,background-color,color,box-shadow] duration-150 ease-athletic ${
              activeTab === 'log' && !showExercisePicker
                ? 'bg-[#10B981] text-[#061210] shadow-[0_4px_14px_rgba(16,185,129,0.32)]'
                : 'text-[#86A89E] hover:text-[#F2FBF7]'
            }`}
          >
            <Dumbbell className="w-4 h-4" />
            Log
          </button>
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('coach');
            }}
            className={`h-12 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.94] transition-[transform,background-color,color,box-shadow] duration-150 ease-athletic ${
              activeTab === 'coach' && !showExercisePicker
                ? 'bg-[#10B981] text-[#061210] shadow-[0_4px_14px_rgba(16,185,129,0.32)]'
                : 'text-[#86A89E] hover:text-[#F2FBF7]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Coach
          </button>
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('intel');
            }}
            className={`h-12 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.94] transition-[transform,background-color,color,box-shadow] duration-150 ease-athletic ${
              activeTab === 'intel' && !showExercisePicker
                ? 'bg-[#10B981] text-[#061210] shadow-[0_4px_14px_rgba(16,185,129,0.32)]'
                : 'text-[#86A89E] hover:text-[#F2FBF7]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Intel
          </button>
          <button
            type="button"
            onClick={() => {
              setShowExercisePicker(false);
              setActiveTab('history');
            }}
            className={`h-12 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.94] transition-[transform,background-color,color,box-shadow] duration-150 ease-athletic ${
              activeTab === 'history' && !showExercisePicker
                ? 'bg-[#10B981] text-[#061210] shadow-[0_4px_14px_rgba(16,185,129,0.32)]'
                : 'text-[#86A89E] hover:text-[#F2FBF7]'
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
            className={`h-12 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.94] transition-[transform,background-color,color,box-shadow] duration-150 ease-athletic ${
              activeTab === 'lifts' || showExercisePicker
                ? 'bg-[#10B981] text-[#061210] shadow-[0_4px_14px_rgba(16,185,129,0.32)]'
                : 'text-[#86A89E] hover:text-[#F2FBF7]'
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
          recentExerciseNames={recentExerciseNames}
          initialMuscle={muscleFilter}
          onSelectExercise={handleAddExerciseToDay}
          onAddCustomExercise={handleAddCustomExercise}
          onDeleteCustomExercise={handleDeleteCustomExercise}
          onOpenAISettings={() => setShowAISettings(true)}
          onClose={() => setShowExercisePicker(false)}
        />
      )}

      {showAISettings && (
        <AISettingsModal
          onSaved={(saved) => setHasLocalAIKey(saved)}
          onClose={() => setShowAISettings(false)}
        />
      )}
    </div>
  );
}
