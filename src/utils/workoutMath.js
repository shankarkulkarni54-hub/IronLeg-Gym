export function toDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, delta) {
  const dt = parseDateKey(dateStr);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

export function getWeekStrip(selectedDateStr) {
  const center = parseDateKey(selectedDateStr);
  const dayOfWeek = center.getDay(); // 0 = Sun
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(center);
  monday.setDate(center.getDate() + mondayOffset);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    days.push({
      dateStr: toDateKey(d),
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
    });
  }
  return days;
}

export function formatReadableDate(dateStr) {
  const today = toDateKey();
  const yesterday = addDays(today, -1);
  if (dateStr === today) return 'Today';
  if (dateStr === yesterday) return 'Yesterday';
  return parseDateKey(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function calcEpley1RM(weight, reps) {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

export function calcEntryVolume(entry) {
  if (!entry || !Array.isArray(entry.sets)) return 0;
  return entry.sets.reduce((acc, s) => {
    const w = Number(s.weight) || 0;
    const r = Number(s.reps) || 0;
    if (entry.trackingType === 'reps_only') return acc + r;
    if (entry.trackingType === 'timed_hold') return acc + r;
    if (entry.trackingType === 'duration_distance') return acc + r;
    if (entry.trackingType === 'hiit_interval') return acc + r;
    return acc + w * r;
  }, 0);
}

export function calcEntryMaxWeight(entry) {
  if (!entry || !Array.isArray(entry.sets)) return 0;
  return entry.sets.reduce((max, s) => Math.max(max, Number(s.weight) || 0), 0);
}

export function calcEntryBest1RM(entry) {
  if (!entry || !Array.isArray(entry.sets)) return 0;
  return entry.sets.reduce((best, s) => {
    if (s.type === 'W') return best; // Warm-up sets don't count for PR 1RM
    return Math.max(best, calcEpley1RM(s.weight, s.reps));
  }, 0);
}

export function isExercisePR(logsByDate, dateStr, entry) {
  if (!entry || entry.trackingType !== 'weight_reps') return false;
  const currentBest = calcEntryBest1RM(entry);
  if (currentBest <= 0) return false;

  let prevBest = 0;
  for (const [d, entries] of Object.entries(logsByDate)) {
    if (d >= dateStr) continue;
    for (const e of entries) {
      if (e.exerciseId === entry.exerciseId) {
        prevBest = Math.max(prevBest, calcEntryBest1RM(e));
      }
    }
  }
  return prevBest > 0 ? currentBest > prevBest : true;
}

export function findPreviousExerciseSession(logsByDate, beforeDateStr, exerciseId) {
  const sortedDates = Object.keys(logsByDate)
    .filter((d) => d < beforeDateStr)
    .sort((a, b) => (a > b ? -1 : 1));

  for (const d of sortedDates) {
    const found = (logsByDate[d] || []).find((e) => e.exerciseId === exerciseId);
    if (found && found.sets && found.sets.length > 0) {
      return { date: d, entry: found };
    }
  }
  return null;
}

export function estimateDailyCalories(entries = [], bodyWeightKg = 75) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  const weightFactor = Math.max(0.6, Math.min(1.6, bodyWeightKg / 75));
  let totalKcal = 0;

  for (const entry of entries) {
    const sets = Array.isArray(entry.sets) ? entry.sets : [];
    if (entry.trackingType === 'timed_hold') {
      const totalSecs = sets.reduce((sum, s) => sum + (Number(s.reps) || 0), 0);
      totalKcal += (totalSecs / 60) * 4 * weightFactor;
    } else if (entry.trackingType === 'hiit_interval') {
      const totalWorkSecs = sets.reduce((sum, s) => sum + (Number(s.reps) || 0), 0);
      totalKcal += (totalWorkSecs / 60) * 11 * weightFactor;
    } else if (entry.trackingType === 'duration_distance') {
      const totalMins = sets.reduce((sum, s) => sum + (Number(s.reps) || 0), 0);
      totalKcal += totalMins * 8 * weightFactor;
    } else if (entry.trackingType === 'reps_only') {
      const totalReps = sets.reduce((sum, s) => sum + (Number(s.reps) || 0), 0);
      totalKcal += sets.length * 4.5 * weightFactor + totalReps * 0.25;
    } else {
      const vol = calcEntryVolume(entry);
      totalKcal += sets.length * 5.5 * weightFactor + vol * 0.012;
    }
  }

  return Math.round(totalKcal);
}

export function getBackSubPartsHit(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const hit = new Set();

  for (const entry of entries) {
    const name = (entry.exerciseName || '').toLowerCase();
    const muscle = (entry.muscleGroup || '').toLowerCase();

    if (/lat|pulldown|pull-up|pullup|chin-up|chinup|straight-arm/.test(name)) {
      hit.add('Lats');
    }
    if (
      /row|t-bar|pendlay|shrug|trap|rhomboid/.test(name) ||
      (muscle === 'back' && !/deadlift|lat|pulldown|pull-up|chin-up/.test(name))
    ) {
      hit.add('Upper / Mid Back');
    }
    if (/face pull|reverse pec|rear delt|reverse fly/.test(name)) {
      hit.add('Rear Delts');
    }
    if (/deadlift|rdl|hyperextension|back extension|good morning|erector/.test(name)) {
      hit.add('Lower Back / Erectors');
    }
    if (muscle === 'traps' || /shrug|trap|upright|face pull/.test(name)) {
      hit.add('Traps');
    }
    if (muscle === 'glutes' || /glute|hip thrust|kickback|abduction|squat|deadlift|rdl|lunge/.test(name)) {
      hit.add('Glutes');
    }
    if (muscle === 'forearms' || /wrist curl|reverse curl|farmer|hammer curl|dead hang/.test(name)) {
      hit.add('Forearms');
    }
  }

  const order = ['Lats', 'Upper / Mid Back', 'Traps', 'Rear Delts', 'Lower Back / Erectors', 'Glutes', 'Forearms'];
  return order.filter((part) => hit.has(part));
}

export function getFrontSubPartsHit(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const hit = new Set();

  for (const entry of entries) {
    const name = (entry.exerciseName || '').toLowerCase();
    const muscle = (entry.muscleGroup || '').toLowerCase();

    // Chest sub-regions: Upper Chest, Mid Chest, Lower Chest
    if (muscle === 'chest' || /bench|chest|pec|fly|push-up|pushup/.test(name)) {
      if (/incline|inclin|low-to-high|low to high|clavicular/.test(name)) {
        hit.add('Upper Chest');
      } else if (/decline|dip|high-to-low|high to low/.test(name)) {
        hit.add('Lower Chest');
      } else {
        hit.add('Mid Chest');
      }
    }

    // Shoulders sub-regions: Front Delts, Side Delts
    if (muscle === 'shoulders' || /shoulder|delt|overhead|ohp|arnold|lateral|front raise|upright/.test(name)) {
      if (/lateral|side raise|upright row/.test(name)) {
        hit.add('Side Delts');
      } else if (/face pull|reverse pec|rear delt|reverse fly/.test(name)) {
        // Rear delts handled by getBackSubPartsHit
      } else if (/front raise|arnold|overhead|shoulder press|military/.test(name)) {
        hit.add('Front Delts');
        if (/overhead|shoulder press|arnold|military/.test(name)) {
          hit.add('Side Delts');
        }
      } else if (muscle === 'shoulders') {
        hit.add('Front Delts');
        hit.add('Side Delts');
      }
    }

    // Core sub-regions: Abs, Obliques
    if (muscle === 'core' || /crunch|plank|sit-up|situp|leg raise|ab wheel|russian twist|woodchop|pallof/.test(name)) {
      if (/russian twist|side plank|woodchop|pallof|oblique/.test(name)) {
        hit.add('Obliques');
      } else {
        hit.add('Abs');
      }
    }
    // Forearms secondary/direct hit
    if (muscle === 'forearms' || /wrist curl|reverse curl|farmer|hammer curl|dead hang/.test(name)) {
      hit.add('Forearms');
    }
  }

  return Array.from(hit);
}

export function exportWorkoutsToCSV(logsByDate) {
  const headers = [
    'Date',
    'Exercise',
    'Muscle Group',
    'Equipment',
    'Tracking Type',
    'Set #',
    'Set Type',
    'Weight (kg)',
    'Reps / Duration',
    'Distance (km)',
    'Est 1RM (kg)',
  ];
  const rows = [headers.join(',')];

  const sortedDates = Object.keys(logsByDate).sort();
  for (const date of sortedDates) {
    for (const entry of logsByDate[date] || []) {
      (entry.sets || []).forEach((s, idx) => {
        const est1rm =
          entry.trackingType === 'weight_reps' && s.type !== 'W'
            ? calcEpley1RM(s.weight, s.reps)
            : '';
        const row = [
          date,
          `"${(entry.exerciseName || '').replace(/"/g, '""')}"`,
          entry.muscleGroup || '',
          entry.equipment || '',
          entry.trackingType || 'weight_reps',
          idx + 1,
          s.type || 'N',
          s.weight ?? 0,
          s.reps ?? 0,
          s.distance ?? '',
          est1rm,
        ];
        rows.push(row.join(','));
      });
    }
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ironleg-gym-export-${toDateKey()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function playTimerBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [0, 0.22, 0.44].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 2 ? 1046.5 : 880, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    });
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

export function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2, 11) + '-' + Date.now().toString(36);
}

export function parseSpokenSets(transcript = '', trackingType = 'weight_reps') {
  const raw = String(transcript || '')
    .toLowerCase()
    .replace(/\b(slash|by|for|of|into)\b/g, ' / ')
    .replace(/\b(kgs?|kilograms?|reps?|repetitions?|seconds?|secs?|and)\b/g, ' ')
    .replace(/(\d)\s*[x×*]\s*(\d)/g, '$1 / $2')
    .replace(/,/g, ' ')
    .trim();

  const nums = (raw.match(/\d+(?:\.\d+)?/g) || [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (nums.length === 0) return [];

  if (trackingType === 'timed_hold' || trackingType === 'reps_only') {
    return nums
      .filter((n) => n > 0)
      .slice(0, 20)
      .map((n) => ({
        id: generateId(),
        type: 'N',
        weight: 0,
        reps: Math.round(n),
        distance: 0,
        completed: false,
      }));
  }

  if (trackingType === 'hiit_interval' || trackingType === 'duration_distance') {
    const sets = [];
    if (nums.length === 1) {
      sets.push({
        id: generateId(),
        type: 'N',
        weight: 0,
        reps: Math.round(nums[0]),
        distance: trackingType === 'hiit_interval' ? 30 : 0,
        completed: false,
      });
    } else {
      for (let i = 0; i + 1 < nums.length && sets.length < 20; i += 2) {
        sets.push({
          id: generateId(),
          type: 'N',
          weight: 0,
          reps: Math.round(nums[i]),
          distance: nums[i + 1],
          completed: false,
        });
      }
      if (nums.length % 2 === 1 && sets.length < 20) {
        sets.push({
          id: generateId(),
          type: 'N',
          weight: 0,
          reps: Math.round(nums[nums.length - 1]),
          distance: trackingType === 'hiit_interval' ? 30 : 0,
          completed: false,
        });
      }
    }
    return sets;
  }

  const sets = [];
  for (let i = 0; i + 1 < nums.length && sets.length < 20; i += 2) {
    const weight = nums[i];
    const reps = Math.round(nums[i + 1]);
    if (reps > 0) {
      sets.push({
        id: generateId(),
        type: 'N',
        weight,
        reps,
        distance: 0,
        completed: false,
      });
    }
  }
  return sets;
}
