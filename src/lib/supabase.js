import { createClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://wavjhdxsmptpurgogzhf.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
  'sb_publishable_E4HtXtbS0BsOW7LcGt6VRg_ilDgRC2r';

const supabaseUrl =
  import.meta.env?.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL;
const supabaseAnonKey =
  import.meta.env?.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toValidUuid(id, context = '') {
  if (typeof id === 'string') {
    if (UUID_REGEX.test(id)) return id;
    if (id.startsWith('custom-') && UUID_REGEX.test(id.slice(7))) {
      return id.slice(7);
    }
  }
  const str = `${String(id || '')}|${String(context || '')}` || String(Math.random());
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ (ch + i), 2246822519);
    h4 = Math.imul(h4 ^ (ch * (i + 1)), 3266489917);
  }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
  const raw = `${hex(h1)}${hex(h2)}${hex(h3)}${hex(h4)}`;
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-5${raw.slice(13, 16)}-8${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
}

export function formatSupabaseError(err) {
  if (!err) return '';
  if (typeof err === 'string') return err;
  const parts = [];
  if (err.code) parts.push(`[${err.code}]`);
  if (err.message) parts.push(err.message);
  if (err.details) parts.push(err.details);
  if (err.hint) parts.push(`Hint: ${err.hint}`);
  return parts.length > 0 ? parts.join(' — ') : 'Unknown Supabase error';
}

export const DEFAULT_PROFILES = [
  { id: 'shankar', name: 'Shankar' },
  { id: 'akshata', name: 'Akshata' },
];

const ACTIVE_PROFILE_KEY = 'ironleg_active_profile';
const PROFILES_LIST_KEY = 'ironleg_profiles_v1';

const STORAGE_KEYS = {
  LOGS: 'ironleg_workout_logs_v1',
  CUSTOM_EXERCISES: 'ironleg_custom_exercises_v1',
  HEALTH_INTEL: 'ironleg_health_intel_v1',
  COACH_PLAN: 'ironleg_active_coach_plan',
};

function sanitizeProfileId(raw) {
  return (
    String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'shankar'
  );
}

export function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_LIST_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PROFILES;
    const cleaned = parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({ id: sanitizeProfileId(p.id), name: p.name.trim() || p.id }));
    return cleaned.length > 0 ? cleaned : DEFAULT_PROFILES;
  } catch {
    return DEFAULT_PROFILES;
  }
}

export function saveProfiles(profiles) {
  try {
    localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(profiles));
  } catch (e) {
    console.warn('Failed to save profiles list', e);
  }
}

export function getActiveProfileId() {
  try {
    const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (saved) return sanitizeProfileId(saved);
    return 'shankar';
  } catch {
    return 'shankar';
  }
}

export function setActiveProfileId(profileId) {
  const cleanId = sanitizeProfileId(profileId);
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, cleanId);
  } catch (e) {
    console.warn('Failed to save active profile', e);
  }
  return cleanId;
}

export function createProfileId(name) {
  return sanitizeProfileId(name || `profile-${Date.now().toString(36)}`);
}

function getProfileStorageKey(profileId, baseKey) {
  const id = sanitizeProfileId(profileId || getActiveProfileId());
  return `ironleg_${id}_${baseKey}`;
}

function readProfileItem(profileId, baseKey) {
  const id = sanitizeProfileId(profileId || getActiveProfileId());
  const namespacedKey = getProfileStorageKey(id, baseKey);
  const value = localStorage.getItem(namespacedKey);
  if (value !== null) return value;
  // Safe zero-loss fallback for existing Shankar data
  if (id === 'shankar') {
    return localStorage.getItem(baseKey);
  }
  return null;
}

function writeProfileItem(profileId, baseKey, value) {
  const id = sanitizeProfileId(profileId || getActiveProfileId());
  const namespacedKey = getProfileStorageKey(id, baseKey);
  localStorage.setItem(namespacedKey, value);
}

export function loadStoredCoachPlanForProfile(profileId = getActiveProfileId()) {
  try {
    const raw = readProfileItem(profileId, STORAGE_KEYS.COACH_PLAN);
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

export function saveStoredCoachPlanForProfile(plan, profileId = getActiveProfileId()) {
  try {
    const id = sanitizeProfileId(profileId || getActiveProfileId());
    const key = getProfileStorageKey(id, STORAGE_KEYS.COACH_PLAN);
    if (!plan || !Array.isArray(plan.exercises) || plan.exercises.length === 0) {
      localStorage.removeItem(key);
      if (id === 'shankar') {
        localStorage.removeItem(STORAGE_KEYS.COACH_PLAN);
      }
    } else {
      localStorage.setItem(key, JSON.stringify(plan));
    }
  } catch (e) {
    console.warn('Failed to persist active coach plan', e);
  }
}

function freshUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return toValidUuid(`${Date.now()}-${Math.random()}`);
}

export function dedupeDayEntries(entries = []) {
  const byName = new Map();
  const duplicateIds = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const key = (entry.exerciseName || entry.exerciseId || entry.id || '')
      .trim()
      .toLowerCase();
    if (!key) continue;

    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, entry);
      continue;
    }

    const existingSets = Array.isArray(existing.sets) ? existing.sets.length : 0;
    const nextSets = Array.isArray(entry.sets) ? entry.sets.length : 0;
    const existingTime = Date.parse(existing.updatedAt || 0) || 0;
    const nextTime = Date.parse(entry.updatedAt || 0) || 0;

    if (nextSets > existingSets || (nextSets === existingSets && nextTime > existingTime)) {
      if (existing.id && existing.id !== entry.id) duplicateIds.push(existing.id);
      byName.set(key, entry);
    } else {
      if (entry.id && entry.id !== existing.id) duplicateIds.push(entry.id);
    }
  }

  return { deduped: Array.from(byName.values()), duplicateIds };
}

export function loadLocalLogs(profileId = getActiveProfileId()) {
  try {
    const raw = readProfileItem(profileId, STORAGE_KEYS.LOGS);
    const parsed = raw ? JSON.parse(raw) : {};
    const seenIds = new Set();
    let mutated = false;
    for (const [dateKey, entries] of Object.entries(parsed)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        if (!entry.id || seenIds.has(entry.id)) {
          entry.id = freshUuid();
          mutated = true;
        }
        seenIds.add(entry.id);
      }
      const { deduped, duplicateIds } = dedupeDayEntries(entries);
      if (duplicateIds.length > 0 || deduped.length !== entries.length) {
        parsed[dateKey] = deduped;
        mutated = true;
      }
    }
    if (mutated) saveLocalLogs(parsed, profileId);
    return parsed;
  } catch {
    return {};
  }
}

export function saveLocalLogs(logsByDate, profileId = getActiveProfileId()) {
  try {
    writeProfileItem(profileId, STORAGE_KEYS.LOGS, JSON.stringify(logsByDate));
  } catch (e) {
    console.warn('Failed to save logs to localStorage', e);
  }
}

export function loadLocalCustomExercises(profileId = getActiveProfileId()) {
  try {
    const raw = readProfileItem(profileId, STORAGE_KEYS.CUSTOM_EXERCISES);
    const parsed = raw ? JSON.parse(raw) : [];
    const seenIds = new Set();
    let mutated = false;
    for (const ex of parsed) {
      if (!ex || typeof ex !== 'object') continue;
      if (!ex.id || seenIds.has(ex.id)) {
        ex.id = freshUuid();
        mutated = true;
      }
      seenIds.add(ex.id);
    }
    if (mutated) saveLocalCustomExercises(parsed, profileId);
    return parsed;
  } catch {
    return [];
  }
}

export function saveLocalCustomExercises(exercises, profileId = getActiveProfileId()) {
  try {
    writeProfileItem(profileId, STORAGE_KEYS.CUSTOM_EXERCISES, JSON.stringify(exercises));
  } catch (e) {
    console.warn('Failed to save custom exercises to localStorage', e);
  }
}

function getHealthIntelRowId(profileId = getActiveProfileId()) {
  const id = sanitizeProfileId(profileId);
  return id === 'shankar'
    ? toValidUuid('ironleg-primary-health-intel')
    : toValidUuid(`ironleg-health-intel-${id}`);
}

export function loadLocalHealthIntel(profileId = getActiveProfileId()) {
  try {
    const raw = readProfileItem(profileId, STORAGE_KEYS.HEALTH_INTEL);
    if (!raw) {
      return { notes: [], constraintsText: '', normalizedConstraints: '', constraintsActive: true, updatedAt: null };
    }
    const parsed = JSON.parse(raw);
    return {
      notes: Array.isArray(parsed?.notes) ? parsed.notes : [],
      constraintsText: typeof parsed?.constraintsText === 'string' ? parsed.constraintsText : '',
      normalizedConstraints: typeof parsed?.normalizedConstraints === 'string' ? parsed.normalizedConstraints : '',
      constraintsActive: parsed?.constraintsActive !== false,
      updatedAt: parsed?.updatedAt || null,
    };
  } catch {
    return { notes: [], constraintsText: '', normalizedConstraints: '', constraintsActive: true, updatedAt: null };
  }
}

export function saveLocalHealthIntel(intel, profileId = getActiveProfileId()) {
  try {
    writeProfileItem(profileId, STORAGE_KEYS.HEALTH_INTEL, JSON.stringify(intel));
  } catch (e) {
    console.warn('Failed to save health intel to localStorage', e);
  }
}

function isMissingProfileColumnError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42703' || (msg.includes('profile_id') && (msg.includes('does not exist') || msg.includes('schema cache')));
}

export async function syncHealthIntelToSupabase(intel, profileId = getActiveProfileId()) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  const id = sanitizeProfileId(profileId);
  const rowId = getHealthIntelRowId(id);
  try {
    let { error } = await supabase.from('health_intel').upsert(
      {
        id: rowId,
        profile_id: id,
        notes: intel?.notes || [],
        constraints_text: intel?.constraintsText || '',
        constraints_active: intel?.constraintsActive !== false,
        updated_at: intel?.updatedAt || new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error && isMissingProfileColumnError(error) && id === 'shankar') {
      const retry = await supabase.from('health_intel').upsert(
        {
          id: rowId,
          notes: intel?.notes || [],
          constraints_text: intel?.constraintsText || '',
          constraints_active: intel?.constraintsActive !== false,
          updated_at: intel?.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      error = retry.error;
    }
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function pullHealthIntelFromSupabase(profileId = getActiveProfileId()) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  const id = sanitizeProfileId(profileId);
  const rowId = getHealthIntelRowId(id);
  try {
    const { data, error } = await supabase
      .from('health_intel')
      .select('*')
      .eq('id', rowId)
      .maybeSingle();
    if (error) return { ok: false, error };
    if (!data) return { ok: true, intel: null };
    return {
      ok: true,
      intel: {
        notes: Array.isArray(data.notes) ? data.notes : [],
        constraintsText: data.constraints_text || '',
        constraintsActive: data.constraints_active !== false,
        updatedAt: data.updated_at || null,
      },
    };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function mapEntryToWorkoutLogRow(entry, profileId = getActiveProfileId(), includeProfileId = true) {
  const setsArr = Array.isArray(entry.sets) ? entry.sets : [];
  const firstSet = setsArr[0] || {};
  const maxWeight = setsArr.reduce(
    (m, s) => Math.max(m, Number(s.weight) || 0),
    0
  );
  return {
    id: toValidUuid(entry.id),
    ...(includeProfileId ? { profile_id: sanitizeProfileId(profileId) } : {}),
    workout_date: entry.date,
    exercise_name: entry.exerciseName,
    muscle_group: entry.muscleGroup || 'Chest',
    equipment: entry.equipment || null,
    weight_kg: Number(maxWeight || firstSet.weight || 0),
    sets: Math.max(1, setsArr.length || 1),
    reps: Math.max(1, Math.round(Number(firstSet.reps) || 1)),
    set_details: setsArr,
    notes: entry.notes || null,
    created_at: entry.updatedAt || new Date().toISOString(),
  };
}

function mapCustomExerciseToRow(exercise, profileId = getActiveProfileId(), includeProfileId = true) {
  return {
    id: toValidUuid(exercise.id),
    ...(includeProfileId ? { profile_id: sanitizeProfileId(profileId) } : {}),
    exercise_name: exercise.name,
    muscle_group: exercise.muscleGroup || 'Chest',
    equipment: exercise.equipment || null,
    tracking_type: exercise.trackingType || 'weight_reps',
    created_at: exercise.createdAt || new Date().toISOString(),
  };
}

export async function syncWorkoutEntryToSupabase(entry, profileId = getActiveProfileId()) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  const id = sanitizeProfileId(profileId);
  try {
    let { error } = await supabase
      .from('workout_logs')
      .upsert(mapEntryToWorkoutLogRow(entry, id, true), { onConflict: 'id' });
    if (error && isMissingProfileColumnError(error)) {
      if (id !== 'shankar') {
        return { ok: false, missingProfileColumn: true, error };
      }
      const retry = await supabase
        .from('workout_logs')
        .upsert(mapEntryToWorkoutLogRow(entry, id, false), { onConflict: 'id' });
      error = retry.error;
    }
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function deleteWorkoutEntryFromSupabase(entryId) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('workout_logs')
      .delete()
      .eq('id', toValidUuid(entryId));
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function syncCustomExerciseToSupabase(exercise, profileId = getActiveProfileId()) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  const id = sanitizeProfileId(profileId);
  try {
    let { error } = await supabase
      .from('custom_exercises')
      .upsert(mapCustomExerciseToRow(exercise, id, true), { onConflict: 'id' });
    if (error && isMissingProfileColumnError(error)) {
      if (id !== 'shankar') {
        return { ok: false, missingProfileColumn: true, error };
      }
      const retry = await supabase
        .from('custom_exercises')
        .upsert(mapCustomExerciseToRow(exercise, id, false), { onConflict: 'id' });
      error = retry.error;
    }
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function deleteCustomExerciseFromSupabase(exerciseId) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('custom_exercises')
      .delete()
      .eq('id', toValidUuid(exerciseId));
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function dedupeByKey(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    if (!row) continue;
    const key = keyFn(row);
    if (key) map.set(key, row);
  }
  return Array.from(map.values());
}

async function safeUpsertBatch(table, rows) {
  if (rows.length === 0) return { error: null };
  const res = await supabase.from(table).upsert(rows, { onConflict: 'id' });
  if (res.error && res.error.code === '21000') {
    for (const row of rows) {
      const single = await supabase.from(table).upsert(row, { onConflict: 'id' });
      if (single.error) return single;
    }
    return { error: null };
  }
  return res;
}

export async function pushAllLocalToSupabase({
  logsByDate = {},
  customExercises = [],
  profileId = getActiveProfileId(),
}) {
  if (!supabase || !navigator.onLine) {
    return { ok: false, offline: true };
  }
  const id = sanitizeProfileId(profileId);

  try {
    const buildRows = (includeProfileId) => {
      const rawLogRows = [];
      for (const [dateKey, entries] of Object.entries(logsByDate)) {
        if (!Array.isArray(entries)) continue;
        entries.forEach((entry, idx) => {
          if (!entry) return;
          rawLogRows.push(
            mapEntryToWorkoutLogRow(
              {
                ...entry,
                id: entry.id || toValidUuid(entry.exerciseName, `${id}-${dateKey}-${idx}`),
                date: entry.date || dateKey,
              },
              id,
              includeProfileId
            )
          );
        });
      }

      const logRows = dedupeByKey(rawLogRows, (r) => r.id);
      const customRows = dedupeByKey(
        dedupeByKey(
          customExercises.map((ex) => mapCustomExerciseToRow(ex, id, includeProfileId)),
          (r) => r.id
        ),
        (r) => (r.exercise_name || '').toLowerCase() || r.id
      );
      return { logRows, customRows };
    };

    let { logRows, customRows } = buildRows(true);
    let results = await Promise.all([
      safeUpsertBatch('workout_logs', logRows),
      safeUpsertBatch('custom_exercises', customRows),
    ]);
    let firstErr = results.find((r) => r.error)?.error || null;

    if (firstErr && isMissingProfileColumnError(firstErr)) {
      if (id !== 'shankar') {
        return { ok: false, missingProfileColumn: true, error: firstErr };
      }
      ({ logRows, customRows } = buildRows(false));
      results = await Promise.all([
        safeUpsertBatch('workout_logs', logRows),
        safeUpsertBatch('custom_exercises', customRows),
      ]);
      firstErr = results.find((r) => r.error)?.error || null;
    }

    if (firstErr) {
      return { ok: false, error: firstErr };
    }

    return {
      ok: true,
      pushedCounts: {
        logs: logRows.length,
        customExercises: customRows.length,
      },
    };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function pullFromSupabase(profileId = getActiveProfileId()) {
  if (!supabase || !navigator.onLine) return null;
  const id = sanitizeProfileId(profileId);
  try {
    let [logsRes, customRes] = await Promise.all([
      supabase.from('workout_logs').select('*').eq('profile_id', id),
      supabase.from('custom_exercises').select('*').eq('profile_id', id),
    ]);

    const missingCol =
      isMissingProfileColumnError(logsRes.error) ||
      isMissingProfileColumnError(customRes.error);

    if (missingCol) {
      if (id !== 'shankar') {
        return {
          logs: null,
          customExercises: null,
          missingProfileColumn: true,
          error: logsRes.error || customRes.error,
        };
      }
      [logsRes, customRes] = await Promise.all([
        supabase.from('workout_logs').select('*'),
        supabase.from('custom_exercises').select('*'),
      ]);
    }

    const firstError = logsRes.error || customRes.error || null;

    return {
      logs: !logsRes.error && Array.isArray(logsRes.data) ? logsRes.data : null,
      customExercises:
        !customRes.error && Array.isArray(customRes.data)
          ? customRes.data
          : null,
      error: firstError,
    };
  } catch (err) {
    return { logs: null, customExercises: null, error: err };
  }
}
