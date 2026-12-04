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

export function toValidUuid(id) {
  if (typeof id === 'string') {
    if (UUID_REGEX.test(id)) return id;
    if (id.startsWith('custom-') && UUID_REGEX.test(id.slice(7))) {
      return id.slice(7);
    }
  }
  // Deterministic UUID-shaped fallback from string so repeated upserts stay idempotent
  const str = String(id || Math.random());
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
  const raw = `${hex(h1)}${hex(h2)}${hex(h1 ^ h2)}${hex(h1 + h2)}`;
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-4${raw.slice(13, 16)}-a${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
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

const STORAGE_KEYS = {
  LOGS: 'ironleg_workout_logs_v1',
  TEMPLATES: 'ironleg_workout_templates_v1',
  CUSTOM_EXERCISES: 'ironleg_custom_exercises_v1',
};

function freshUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return toValidUuid(`${Date.now()}-${Math.random()}`);
}

export function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    const parsed = raw ? JSON.parse(raw) : {};
    const seenIds = new Set();
    for (const entries of Object.values(parsed)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        if (!entry.id || seenIds.has(entry.id)) {
          entry.id = freshUuid();
        }
        seenIds.add(entry.id);
      }
    }
    return parsed;
  } catch {
    return {};
  }
}

export function saveLocalLogs(logsByDate) {
  try {
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logsByDate));
  } catch (e) {
    console.warn('Failed to save logs to localStorage', e);
  }
}

export function loadLocalTemplates() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEMPLATES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalTemplates(templates) {
  try {
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  } catch (e) {
    console.warn('Failed to save templates to localStorage', e);
  }
}

export function loadLocalCustomExercises() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_EXERCISES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomExercises(exercises) {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_EXERCISES, JSON.stringify(exercises));
  } catch (e) {
    console.warn('Failed to save custom exercises to localStorage', e);
  }
}

function mapEntryToWorkoutLogRow(entry) {
  const setsArr = Array.isArray(entry.sets) ? entry.sets : [];
  const firstSet = setsArr[0] || {};
  const maxWeight = setsArr.reduce(
    (m, s) => Math.max(m, Number(s.weight) || 0),
    0
  );
  return {
    id: toValidUuid(entry.id),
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

function mapTemplateToRow(template) {
  return {
    id: toValidUuid(template.id),
    template_name: template.name,
    exercises: Array.isArray(template.exercises) ? template.exercises : [],
    created_at: template.createdAt || new Date().toISOString(),
  };
}

function mapCustomExerciseToRow(exercise) {
  return {
    id: toValidUuid(exercise.id),
    exercise_name: exercise.name,
    muscle_group: exercise.muscleGroup || 'Chest',
    equipment: exercise.equipment || null,
    tracking_type: exercise.trackingType || 'weight_reps',
    created_at: exercise.createdAt || new Date().toISOString(),
  };
}

// Background Supabase sync helpers (non-blocking, offline-first)
export async function syncWorkoutEntryToSupabase(entry) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('workout_logs')
      .upsert(mapEntryToWorkoutLogRow(entry), { onConflict: 'id' });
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

export async function syncTemplateToSupabase(template) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('workout_templates')
      .upsert(mapTemplateToRow(template), { onConflict: 'id' });
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function deleteTemplateFromSupabase(templateId) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('workout_templates')
      .delete()
      .eq('id', toValidUuid(templateId));
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function syncCustomExerciseToSupabase(exercise) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const { error } = await supabase
      .from('custom_exercises')
      .upsert(mapCustomExerciseToRow(exercise), { onConflict: 'id' });
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function dedupeById(rows) {
  const map = new Map();
  for (const row of rows) {
    if (row && row.id) {
      map.set(row.id, row);
    }
  }
  return Array.from(map.values());
}

export async function pushAllLocalToSupabase({
  logsByDate = {},
  templates = [],
  customExercises = [],
}) {
  if (!supabase || !navigator.onLine) {
    return { ok: false, offline: true };
  }

  try {
    const rawLogRows = [];
    for (const [dateKey, entries] of Object.entries(logsByDate)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        rawLogRows.push(
          mapEntryToWorkoutLogRow({ ...entry, date: entry.date || dateKey })
        );
      }
    }

    const logRows = dedupeById(rawLogRows);
    const templateRows = dedupeById(templates.map(mapTemplateToRow));
    const customRows = dedupeById(customExercises.map(mapCustomExerciseToRow));

    const ops = [];
    if (logRows.length > 0) {
      ops.push(
        supabase.from('workout_logs').upsert(logRows, { onConflict: 'id' })
      );
    }
    if (templateRows.length > 0) {
      ops.push(
        supabase
          .from('workout_templates')
          .upsert(templateRows, { onConflict: 'id' })
      );
    }
    if (customRows.length > 0) {
      ops.push(
        supabase
          .from('custom_exercises')
          .upsert(customRows, { onConflict: 'id' })
      );
    }

    const results = await Promise.all(ops);
    const firstErr = results.find((r) => r.error)?.error || null;

    if (firstErr) {
      return { ok: false, error: firstErr };
    }

    return {
      ok: true,
      pushedCounts: {
        logs: logRows.length,
        templates: templateRows.length,
        customExercises: customRows.length,
      },
    };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function pullFromSupabase() {
  if (!supabase || !navigator.onLine) return null;
  try {
    const [logsRes, templatesRes, customRes] = await Promise.all([
      supabase.from('workout_logs').select('*'),
      supabase.from('workout_templates').select('*'),
      supabase.from('custom_exercises').select('*'),
    ]);

    const firstError =
      logsRes.error || templatesRes.error || customRes.error || null;

    return {
      logs: !logsRes.error && Array.isArray(logsRes.data) ? logsRes.data : null,
      templates:
        !templatesRes.error && Array.isArray(templatesRes.data)
          ? templatesRes.data
          : null,
      customExercises:
        !customRes.error && Array.isArray(customRes.data)
          ? customRes.data
          : null,
      error: firstError,
    };
  } catch (err) {
    return { logs: null, templates: null, customExercises: null, error: err };
  }
}
