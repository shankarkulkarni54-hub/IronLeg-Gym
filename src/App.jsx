import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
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
  Sun,
  Moon,
} from 'lucide-react';
import {
  DEFAULT_EXERCISES,
  inferEquipmentFromName,
  inferTrackingType,
} from './data/exercises';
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
  getFrontSubPartsHit,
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

const VALID_TABS = ['log', 'coach', 'intel', 'history', 'lifts'];

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const saved = localStorage.getItem('ironleg_active_tab_v1');
      return VALID_TABS.includes(saved) ? saved : 'log';
    } catch {
      return 'log';
    }
  }); // 'log' | 'coach' | 'intel' | 'history' | 'lifts'

  useEffect(() => {
    try {
      localStorage.setItem('ironleg_active_tab_v1', activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);
  const [selectedDate, setSelectedDate] = useState(() => toDateKey());
  const [muscleFilter, setMuscleFilter] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('ironleg_theme_v1') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#F2F2F7' : '#000000');
    }
    try {
      localStorage.setItem('ironleg_theme_v1', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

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
            trackingType: inferTrackingType(
              row.exercise_name,
              matchedEx?.trackingType || 'weight_reps'
            ),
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
      const t = inferTrackingType(e.exerciseName, e.trackingType);
      sets += e.sets?.length || 0;
      if (t === 'weight_reps') {
        volume += calcEntryVolume(e);
      } else if (t === 'duration_distance') {
        for (const s of e.sets || []) {
          cardioMinutes += Number(s.reps) || 0;
          cardioDistance += Number(s.distance) || 0;
        }
      } else if (t === 'hiit_interval') {
        for (const s of e.sets || []) {
          cardioMinutes += ((Number(s.reps) || 0) + (Number(s.distance) || 0)) / 60;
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

  const frontSubParts = useMemo(
    () => getFrontSubPartsHit(currentDayEntries),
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

    const resolvedTracking = inferTrackingType(
      exercise.name,
      exercise.trackingType || 'weight_reps'
    );
    const defaultSets =
      resolvedTracking === 'hiit_interval'
        ? Array.from({ length: 6 }, () => ({
            id: generateId(),
            type: 'N',
            weight: 0,
            reps: 30,
            distance: 30,
            completed: false,
          }))
        : Array.from(
            { length: resolvedTracking === 'duration_distance' ? 1 : 3 },
            () => ({
              id: generateId(),
              type: 'N',
              weight: resolvedTracking === 'weight_reps' ? 20 : 0,
              reps:
                resolvedTracking === 'timed_hold'
                  ? 45
                  : resolvedTracking === 'duration_distance'
                    ? 20
                    : 10,
              distance: 0,
              completed: false,
            })
          );

    const newEntry = {
      id: generateId(),
      date: selectedDate,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: inferEquipmentFromName(exercise.name, exercise.equipment),
      trackingType: resolvedTracking,
      sets: defaultSets,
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
    const tracking = inferTrackingType(
      name,
      item.trackingType || matched?.trackingType || 'weight_reps',
      item
    );
    const setCount = Math.max(1, Math.min(15, Number(item.sets) || (tracking === 'hiit_interval' ? 6 : 3)));
    const repsCount =
      tracking === 'hiit_interval'
        ? Math.max(5, Number(item.workSec ?? item.reps) || 30)
        : tracking === 'timed_hold'
          ? Math.max(5, Number(item.reps) || 45)
          : Math.max(1, Number(item.reps) || 10);
    const restSecVal =
      tracking === 'hiit_interval'
        ? Math.max(0, Number(item.restSec ?? item.distance) || 30)
        : 0;
    const weightVal = tracking === 'weight_reps' ? Number(item.weight) || 20 : 0;

    return {
      id: generateId(),
      date: selectedDate,
      exerciseId:
        matched?.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      exerciseName: matched?.name || name,
      muscleGroup: item.muscleGroup || matched?.muscleGroup || (tracking === 'hiit_interval' ? 'Cardio' : 'Chest'),
      equipment: inferEquipmentFromName(
        name,
        item.equipment || matched?.equipment
      ),
      trackingType: tracking,
      ...(Array.isArray(item.formCues) && item.formCues.length > 0
        ? { formCues: item.formCues }
        : {}),
      sets: Array.from({ length: setCount }, () => ({
        id: generateId(),
        type: 'N',
        weight: weightVal,
        reps: repsCount,
        distance: restSecVal,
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

  const handleAddIntelNoteFromCopilot = (note) => {
    if (!note || (!note.title && !note.detail && !note.aiRule)) return;
    const newNote = {
      id: generateId(),
      title: String(note.title || 'Training Note').trim(),
      timeframe: String(note.timeframe || 'Today').trim(),
      detail: String(note.detail || note.aiRule || '').trim(),
      aiRule: String(note.aiRule || note.detail || '').trim(),
      active: true,
      createdAt: new Date().toISOString(),
    };
    handleUpdateHealthIntel({
      ...healthIntel,
      notes: [newNote, ...(healthIntel?.notes || [])],
      updatedAt: new Date().toISOString(),
    });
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
    <MotionConfig reducedMotion="user">
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="app-shell bg-[#090A0D] text-[#F5F5F7] flex flex-col"
    >
      {/* Top App Bar */}
      <header className="fixed top-0 inset-x-0 z-30 liquid-glass-header pb-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#181B23] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Dumbbell className="w-4 h-4 text-[#F97316]" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight text-[#F5F5F7] leading-none">
                IronLeg
              </h1>
              <button
                type="button"
                onClick={() => {
                  if (syncState === 'error' && syncError) {
                    setShowSyncError((s) => !s);
                  }
                }}
                title={syncState === 'error' ? syncError : undefined}
                className={`flex items-center gap-1.5 mt-1 text-left ${
                  syncState === 'error' ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {syncState === 'offline' ? (
                  <CloudOff className="w-3 h-3 text-[#949BA8]" strokeWidth={1.75} />
                ) : (
                  <Cloud
                    className={`w-3 h-3 ${
                      syncState === 'error' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                    strokeWidth={1.75}
                  />
                )}
                <span
                  className={`text-[11px] font-medium ${
                    syncState === 'error'
                      ? 'text-rose-400 underline decoration-dotted'
                      : syncState === 'synced'
                        ? 'text-emerald-400'
                        : 'text-[#949BA8]'
                  }`}
                >
                  {syncState === 'offline'
                    ? 'Offline'
                    : syncState === 'syncing'
                      ? 'Syncing'
                      : syncState === 'error'
                        ? 'Sync error'
                        : syncState === 'local'
                          ? 'Local only'
                          : 'Synced'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshFromSupabase}
              disabled={syncState === 'syncing'}
              className={`h-9 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium cursor-pointer active:scale-95 transition-colors ${
                syncState === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#12141A] border-white/[0.08] text-[#F5F5F7] hover:bg-[#181B23]'
              } disabled:opacity-60`}
              title="Push local data to Supabase and pull cloud data"
            >
              <CloudUpload className="w-4 h-4 text-[#949BA8]" strokeWidth={1.75} />
              <span className="whitespace-nowrap">
                {syncState === 'syncing' ? 'Syncing' : 'Sync'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="w-9 h-9 rounded-lg bg-[#12141A] border border-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7] hover:bg-[#181B23] flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowAISettings(true)}
              className="w-9 h-9 rounded-lg bg-[#12141A] border border-white/[0.08] text-[#949BA8] hover:text-[#F5F5F7] hover:bg-[#181B23] flex items-center justify-center cursor-pointer active:scale-95 transition-colors relative"
              title="AI Settings"
              aria-label="AI Settings"
            >
              <KeyRound className="w-4 h-4" strokeWidth={1.75} />
              {hasLocalAIKey && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 border border-[#090A0D] absolute top-1.5 right-1.5" />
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
      <main className="flex-1 main-scroll-area">
        {(pullDistance > 10 || isRefreshing) && (
          <div
            className="flex items-center justify-center gap-2 text-xs font-bold text-[#F97316] overflow-hidden transition-all"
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
        <motion.div
          key={activeTab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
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
                <div className="max-w-xl mx-auto px-4 pt-3 animate-panel-enter">
                  <div className="rounded-2xl bg-[#12141A] border border-emerald-500/30 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-emerald-300 leading-none">
                          Session completed
                        </div>
                        <p className="font-mono-nums text-[11px] text-[#949BA8] mt-1 truncate">
                          {currentDayEntries.length} exercises • {dayStats.sets} sets • {dayStats.volume.toLocaleString()} kg
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleCompleteWorkout}
                      className="h-9 px-3 rounded-lg bg-[#090A0D] border border-white/[0.08] text-xs font-medium text-[#F5F5F7] flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition-colors"
                    >
                      <Undo2 className="w-4 h-4 text-[#949BA8]" strokeWidth={1.75} />
                      Undo
                    </button>
                  </div>
                </div>
              )}

              {/* Open Atmospheric Split Hero: Muscle Silhouette + Editorial Metrics */}
              <BodyMapSVG
                selectedDate={selectedDate}
                trainedMuscles={trainedMusclesToday}
                trainedFrontSubParts={frontSubParts}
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
                    <h2 className="font-display text-xl font-extrabold uppercase tracking-wider text-[#F5F5F7]">
                      {muscleFilter ? `${muscleFilter} Log` : 'Workout Log'}
                    </h2>
                    <span className="font-mono-nums text-xs font-semibold text-[#949BA8]">
                      {visibleEntries.length} lift{visibleEntries.length === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                {visibleEntries.length === 0 ? (
                  <div className="border border-dashed border-white/10 rounded-3xl p-8 text-center space-y-3">
                    <Dumbbell className="w-10 h-10 text-[#949BA8] mx-auto" />
                    <div>
                      <p className="text-sm font-bold text-[#F5F5F7]">
                        {muscleFilter
                          ? `No ${muscleFilter} exercises logged today`
                          : 'No exercises logged for this day'}
                      </p>
                      <p className="text-xs text-[#949BA8] mt-1">
                        Tap "+ Add Lift" above or open the Coach tab for an AI plan.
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
                    <AnimatePresence mode="popLayout" initial={false}>
                      {visibleEntries.map((entry, idx) => (
                        <motion.div
                          key={entry.id}
                          layout
                          initial={{ opacity: 0, y: 6, scale: 0.985 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{
                            opacity: 0,
                            scale: 0.96,
                            transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
                          }}
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                            mass: 0.8,
                          }}
                        >
                          <WorkoutEntryCard
                            entry={entry}
                            dateStr={selectedDate}
                            logsByDate={logsByDate}
                            isPR={isExercisePR(logsByDate, selectedDate, entry)}
                            isTop={idx === 0}
                            onUpdateEntry={handleUpdateEntry}
                            onDeleteEntry={handleDeleteEntry}
                          />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}

                {/* Docked Complete Workout Action Bar */}
                {currentDayEntries.length > 0 && !isDayCompleted && (
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={handleToggleCompleteWorkout}
                      className="w-full h-12 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                      Complete workout
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'coach' && (
          <div className="max-w-xl mx-auto px-4 pt-4 pb-[calc(152px+env(safe-area-inset-bottom))]">
            <AICoachCard
              logsByDate={logsByDate}
              todayLogEntries={currentDayEntries}
              selectedDate={selectedDate}
              allExercises={allExercises}
              healthIntel={healthIntel}
              onAddSingleExercise={handleAddSingleAIExercise}
              onLoadPlan={handleLoadAIPlan}
              onAddIntelNote={handleAddIntelNoteFromCopilot}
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
        </motion.div>
      </main>

      {/* Bottom Safe-Area Frosted Fade & Navigation Dock */}
      <div aria-hidden="true" className="bottom-safe-fade" />
      <nav
        aria-label="Primary Navigation"
        className="fixed left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-md z-30 liquid-glass-nav p-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {[
            { id: 'log', label: 'Log', Icon: Dumbbell, active: activeTab === 'log' && !showExercisePicker },
            { id: 'coach', label: 'Coach', Icon: Sparkles, active: activeTab === 'coach' && !showExercisePicker },
            { id: 'intel', label: 'Intel', Icon: ShieldAlert, active: activeTab === 'intel' && !showExercisePicker },
            { id: 'history', label: 'History', Icon: CalendarDays, active: activeTab === 'history' && !showExercisePicker },
            { id: 'lifts', label: 'Lifts', Icon: BookOpen, active: activeTab === 'lifts' || showExercisePicker },
          ].map(({ id, label, Icon, active }) => (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setShowExercisePicker(false);
                setActiveTab(id);
              }}
              className={`relative h-12 min-h-[44px] px-1 rounded-[20px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors duration-150 ${
                active
                  ? 'font-semibold'
                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
              style={
                active
                  ? { color: theme === 'light' ? '#8F6D1A' : '#E8C568' }
                  : undefined
              }
            >
              {active && (
                <motion.div
                  layoutId="activeTabPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
                  className="absolute inset-0 rounded-[20px] liquid-glass-tab-active"
                />
              )}
              <Icon className="relative z-10 w-4 h-4" strokeWidth={1.75} />
              <span className="relative z-10">{label}</span>
            </motion.button>
          ))}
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
    </MotionConfig>
  );
}
