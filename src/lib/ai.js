import { supabase } from './supabase';
import { addDays, parseDateKey, toDateKey } from '../utils/workoutMath';

const GEMINI_KEY_STORAGE = 'ironleg_gemini_api_key_v1';
const MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

const TRACKED_MUSCLES = [
  'Chest',
  'Back',
  'Shoulders',
  'Quads',
  'Hamstrings',
  'Biceps',
  'Triceps',
  'Calves',
  'Core',
];

export function loadLocalGeminiKey() {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveLocalGeminiKey(key) {
  try {
    const trimmed = (key || '').trim();
    if (!trimmed) {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    }
  } catch (e) {
    console.warn('Failed to save Gemini key to localStorage', e);
  }
}

export function computeMuscleRecovery(logsByDate = {}, referenceDateStr = toDateKey()) {
  const cutoffDate = addDays(referenceDateStr, -14);
  const lastTrainedByMuscle = new Map();

  const sortedDates = Object.keys(logsByDate)
    .filter((d) => d <= referenceDateStr && d >= cutoffDate)
    .sort((a, b) => (a > b ? -1 : 1));

  for (const dateStr of sortedDates) {
    const entries = logsByDate[dateStr] || [];
    for (const entry of entries) {
      const m = entry.muscleGroup;
      if (!TRACKED_MUSCLES.includes(m)) continue;
      if (!lastTrainedByMuscle.has(m)) {
        lastTrainedByMuscle.set(m, {
          dateStr,
          sets: entry.sets?.length || 0,
        });
      }
    }
  }

  const refDateObj = parseDateKey(referenceDateStr);

  return TRACKED_MUSCLES.map((muscle) => {
    const info = lastTrainedByMuscle.get(muscle);
    if (!info) {
      return {
        muscle,
        daysSince: null,
        status: 'ready', // Rested / Due
        lastDate: null,
      };
    }
    const diffDays = Math.round(
      (refDateObj - parseDateKey(info.dateStr)) / (1000 * 60 * 60 * 24)
    );
    const status =
      diffDays === 0 ? 'today' : diffDays <= 2 ? 'recovering' : 'ready';
    return {
      muscle,
      daysSince: diffDays,
      status,
      lastDate: info.dateStr,
    };
  });
}

export async function compressImageToBase64(file, maxWidth = 800, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.round(img.width * scale);
        const targetH = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildGeminiBody(payload) {
  if (payload.action === 'coach') {
    const exerciseCount = Math.max(1, Math.min(12, Number(payload.exerciseCount) || 5));
    const prompt = `You are an expert strength-training coach for the IronLeg gym app.
Analyze the user's muscle recovery readiness and recent workout history below, then recommend today's workout with EXACTLY ${exerciseCount} top exercises targeting the freshest/most rested muscle groups.
Use progressive overload based on their last logged weights and reps. Prefer matching exercise names from their known exercise list when appropriate.

Recovery readiness (last 14 days):
${JSON.stringify(payload.recoverySummary || [])}

Recent workout history (last 14 days):
${JSON.stringify(payload.recentLogs || [])}

Known exercises (custom + library):
${JSON.stringify(payload.knownExercises || [])}

Return ONLY valid JSON with this exact schema:
{
  "focusTitle": "Short title e.g. Upper Push & Arms",
  "rationale": "One concise sentence explaining why these muscles are ready today.",
  "exercises": [
    {
      "name": "Exercise Name",
      "muscleGroup": "Chest|Back|Shoulders|Biceps|Triceps|Quads|Hamstrings|Calves|Core|Cardio",
      "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
      "trackingType": "weight_reps|reps_only|duration_distance",
      "sets": 3,
      "reps": 10,
      "weight": 40
    }
  ]
}`;
    return {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
    };
  }

  const userDescription = String(payload.userDescription || '').trim();
  const hasImage = Boolean(payload.imageBase64);

  const contextInstruction = hasImage && userDescription
    ? `Identify the exact gym exercise shown in this photo, taking into account the user's description of how they plan to use the equipment: "${userDescription}". For example, if the photo shows an incline bench and the user says they will lie on their belly and pull dumbbells for their back, advise "Chest-Supported Dumbbell Row".`
    : userDescription
      ? `Based on the user's description of the equipment and movement they plan to do: "${userDescription}", advise the exact gym exercise name, target muscle group, and equipment.`
      : `Identify the gym exercise or gym machine shown in this photo.`;

  const prompt = `${contextInstruction}
Match it to an existing exercise name from the user's library below if it represents the same movement (to avoid creating duplicate exercise names).

Existing exercise names:
${JSON.stringify(payload.knownExerciseNames || [])}

Return ONLY valid JSON with this exact schema:
{
  "exerciseName": "Best exercise name",
  "matchedExistingName": "Exact matching name from existing list or null",
  "muscleGroup": "Chest|Back|Shoulders|Biceps|Triceps|Quads|Hamstrings|Calves|Core|Cardio",
  "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
  "trackingType": "weight_reps|reps_only|duration_distance",
  "alternatives": ["Alternative Name 1", "Alternative Name 2"],
  "confidenceNote": "Brief 1-line note explaining why this exercise fits the machine/setup"
}`;

  const parts = [{ text: prompt }];
  if (hasImage) {
    parts.push({
      inlineData: {
        mimeType: payload.mimeType || 'image/jpeg',
        data: payload.imageBase64,
      },
    });
  }

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
  };
}

function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiDirect(apiKey, payload) {
  const body = buildGeminiBody(payload);

  const attempt = async (model) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { res, model };
  };

  let lastRes = null;
  let lastModel = MODEL_CHAIN[0];

  for (let i = 0; i < MODEL_CHAIN.length; i++) {
    const model = MODEL_CHAIN[i];
    const { res } = await attempt(model);
    lastRes = res;
    lastModel = model;

    if (res.ok) {
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return { ...parseJsonResponse(rawText), modelUsed: model };
    }

    // Brief backoff before trying the next fallback model on 429/503
    if (i < MODEL_CHAIN.length - 1 && (res.status === 429 || res.status === 503)) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  let errMsg = `Gemini error (${lastRes?.status || 'network'})`;
  try {
    const errJson = await lastRes.json();
    if (errJson?.error?.message) {
      errMsg = `${errJson.error.message} (${lastRes.status})`;
    }
  } catch {
    // ignore parse error
  }
  throw new Error(errMsg);
}

export async function callIronLegAI(payload) {
  const localKey = loadLocalGeminiKey();
  if (localKey) {
    return callGeminiDirect(localKey, payload);
  }

  if (!supabase) {
    throw new Error('No Gemini API key saved in AI Settings and Supabase is unavailable.');
  }

  const { data, error } = await supabase.functions.invoke('ironleg-ai', {
    body: payload,
  });

  if (error) {
    throw new Error(
      error.message ||
        'Edge Function unavailable. Add your Gemini API key in AI Settings (header key icon) to run immediately.'
    );
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data;
}
