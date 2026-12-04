import { createClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://wavjhdxsmptpurgogzhf.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
  'sb_publishable_E4HtXtbS0BsOW7LcGt6VRg_ilDgRC2r';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL;
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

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

export function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    return raw ? JSON.parse(raw) : {};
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

// Background Supabase sync helpers (non-blocking, offline-first)
export async function syncWorkoutEntryToSupabase(entry) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const payload = {
      id: entry.id,
      date: entry.date,
      exercise_id: entry.exerciseId,
      exercise_name: entry.exerciseName,
      muscle_group: entry.muscleGroup,
      equipment: entry.equipment,
      tracking_type: entry.trackingType,
      sets: entry.sets,
      updated_at: entry.updatedAt || new Date().toISOString(),
    };
    const { error } = await supabase
      .from('workout_logs')
      .upsert(payload, { onConflict: 'id' });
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
      .eq('id', entryId);
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function syncTemplateToSupabase(template) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const payload = {
      id: template.id,
      name: template.name,
      exercises: template.exercises,
      created_at: template.createdAt || new Date().toISOString(),
    };
    const { error } = await supabase
      .from('workout_templates')
      .upsert(payload, { onConflict: 'id' });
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
      .eq('id', templateId);
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export async function syncCustomExerciseToSupabase(exercise) {
  if (!supabase || !navigator.onLine) return { ok: false, offline: true };
  try {
    const payload = {
      id: exercise.id,
      name: exercise.name,
      muscle_group: exercise.muscleGroup,
      equipment: exercise.equipment,
      tracking_type: exercise.trackingType,
      created_at: exercise.createdAt || new Date().toISOString(),
    };
    const { error } = await supabase
      .from('custom_exercises')
      .upsert(payload, { onConflict: 'id' });
    if (error) return { ok: false, error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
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
    const logRows = [];
    for (const entries of Object.values(logsByDate)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        logRows.push({
          id: entry.id,
          date: entry.date,
          exercise_id: entry.exerciseId,
          exercise_name: entry.exerciseName,
          muscle_group: entry.muscleGroup,
          equipment: entry.equipment,
          tracking_type: entry.trackingType || 'weight_reps',
          sets: Array.isArray(entry.sets) ? entry.sets : [],
          updated_at: entry.updatedAt || new Date().toISOString(),
        });
      }
    }

    const templateRows = templates.map((t) => ({
      id: t.id,
      name: t.name,
      exercises: Array.isArray(t.exercises) ? t.exercises : [],
      created_at: t.createdAt || new Date().toISOString(),
    }));

    const customRows = customExercises.map((ex) => ({
      id: ex.id,
      name: ex.name,
      muscle_group: ex.muscleGroup,
      equipment: ex.equipment,
      tracking_type: ex.trackingType || 'weight_reps',
      created_at: ex.createdAt || new Date().toISOString(),
    }));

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
