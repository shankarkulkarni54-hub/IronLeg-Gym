import { supabase } from './supabase';
import { addDays, parseDateKey, toDateKey } from '../utils/workoutMath';

const GEMINI_KEY_STORAGE = 'ironleg_gemini_api_key_v1';
const GROQ_KEY_STORAGE = 'ironleg_groq_api_key_v1';
const OPENROUTER_KEY_STORAGE = 'ironleg_openrouter_api_key_v1';
const AI_TIMEOUT_MS = 15000;
const GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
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
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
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

function loadLocalKey(storageKey) {
  try {
    return (localStorage.getItem(storageKey) || '').trim();
  } catch {
    return '';
  }
}

function saveLocalKey(storageKey, key) {
  try {
    const trimmed = (key || '').trim();
    if (!trimmed) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, trimmed);
    }
  } catch (e) {
    console.warn('Failed to save API key to localStorage', e);
  }
}

export const loadLocalGroqKey = () => loadLocalKey(GROQ_KEY_STORAGE);
export const saveLocalGroqKey = (key) => saveLocalKey(GROQ_KEY_STORAGE, key);
export const loadLocalOpenRouterKey = () => loadLocalKey(OPENROUTER_KEY_STORAGE);
export const saveLocalOpenRouterKey = (key) => saveLocalKey(OPENROUTER_KEY_STORAGE, key);

export function hasAnyLocalAIKey() {
  return Boolean(
    loadLocalGeminiKey() || loadLocalGroqKey() || loadLocalOpenRouterKey()
  );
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

function buildCoachPrompt(payload) {
  const exerciseCount = Math.max(1, Math.min(12, Number(payload.exerciseCount) || 5));
  return `You are an expert strength-training coach for the IronLeg gym app.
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
      "weight": 40,
      "formCues": [
        "Setup: brief body/grip setup cue.",
        "Execution: brief movement path & tempo cue.",
        "Control: brief breathing or lockout cue."
      ]
    }
  ]
}`;
}

function buildScanPrompt(payload) {
  const userDescription = String(payload.userDescription || '').trim();
  const hasImage = Boolean(payload.imageBase64);

  const contextInstruction = hasImage && userDescription
    ? `Identify the exact gym exercise shown in this photo, taking into account the user's description of how they plan to use the equipment: "${userDescription}". For example, if the photo shows an incline bench and the user says they will lie on their belly and pull dumbbells for their back, advise "Chest-Supported Dumbbell Row".`
    : userDescription
      ? `Based on the user's description of the equipment and movement they plan to do: "${userDescription}", advise the exact gym exercise name, target muscle group, and equipment.`
      : `Identify the gym exercise or gym machine shown in this photo.`;

  return `${contextInstruction}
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
}

function buildGeminiBody(payload, model = '') {
  const thinkingPatch =
    model === 'gemini-4-hydrogen'
      ? { thinkingConfig: { thinkingLevel: 'low' } }
      : {};

  if (payload.action === 'coach') {
    return {
      contents: [{ role: 'user', parts: [{ text: buildCoachPrompt(payload) }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
        ...thinkingPatch,
      },
    };
  }

  const parts = [{ text: buildScanPrompt(payload) }];
  if (payload.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: payload.mimeType || 'image/jpeg',
        data: payload.imageBase64,
      },
    });
  }

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.25,
      responseMimeType: 'application/json',
      ...thinkingPatch,
    },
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

async function fetchWithTimeout(url, options, timeoutMs = AI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiModel(apiKey, model, payload) {
  const cleanKey = (apiKey || '').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildGeminiBody(payload, model)),
  });

  if (!res.ok) {
    let msg = `${model} HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) msg = `${errJson.error.message} (${res.status})`;
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return { ...parseJsonResponse(rawText), modelUsed: model };
}

export async function testGeminiKey(rawKey) {
  const cleanKey = (rawKey || '').trim();
  if (!cleanKey) {
    throw new Error('Paste a Gemini API key first.');
  }

  const modelsToPing = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  const results = [];

  for (const model of modelsToPing) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const body = {
      contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
      generationConfig: {
        maxOutputTokens: 16,
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: 'low' } }
          : {}),
      },
    };

    try {
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        results.push({
          model,
          ok: true,
          status: res.status,
          message: `Connected (HTTP ${res.status})`,
        });
        continue;
      }

      let code = '';
      let msg = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        code = errJson?.error?.status || errJson?.error?.details?.[0]?.reason || '';
        if (errJson?.error?.message) {
          msg = `${res.status}${code ? ` ${code}` : ''}: ${errJson.error.message}`;
        }
      } catch {
        // ignore JSON parse error
      }
      results.push({ model, ok: false, status: res.status, message: msg });
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      results.push({
        model,
        ok: false,
        status: isTimeout ? 408 : 0,
        message: isTimeout ? 'Timeout (15s)' : err?.message || 'Network error',
      });
    }
  }

  return results;
}

async function callOpenAICompatible({ url, apiKey, model, badge, payload, extraHeaders = {} }) {
  const isCoach = payload.action === 'coach';
  const promptText = isCoach ? buildCoachPrompt(payload) : buildScanPrompt(payload);
  const content =
    !isCoach && payload.imageBase64
      ? [
          { type: 'text', text: promptText },
          {
            type: 'image_url',
            image_url: {
              url: `data:${payload.mimeType || 'image/jpeg'};base64,${payload.imageBase64}`,
            },
          },
        ]
      : promptText;

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      temperature: isCoach ? 0.4 : 0.25,
      response_format: { type: 'json_object' },
    }),
  });

  if (!res.ok) {
    let msg = `${badge} HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) msg = `${errJson.error.message} (${res.status})`;
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }

  const data = await res.json();
  const rawText = data?.choices?.[0]?.message?.content || '';
  return { ...parseJsonResponse(rawText), modelUsed: badge };
}

export async function callIronLegAI(payload) {
  const geminiKey = loadLocalGeminiKey();
  const groqKey = loadLocalGroqKey();
  const openRouterKey = loadLocalOpenRouterKey();

  const providers = [];
  if (geminiKey) {
    for (const model of GEMINI_MODELS) {
      providers.push(() => callGeminiModel(geminiKey, model, payload));
    }
  }

  if (payload.action === 'coach') {
    if (groqKey) {
      providers.push(() =>
        callOpenAICompatible({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: 'openai/gpt-oss-120b',
          badge: 'groq • gpt-oss-120b',
          payload,
        })
      );
    }
    if (openRouterKey) {
      providers.push(() =>
        callOpenAICompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: 'openrouter/free',
          badge: 'openrouter • free',
          payload,
          extraHeaders: { 'X-Title': 'IronLeg' },
        })
      );
    }
  } else if (openRouterKey) {
    providers.push(() =>
      callOpenAICompatible({
        url: 'https://openrouter.ai/api/v1/chat/completions',
        apiKey: openRouterKey,
        model: 'google/gemma-4-26b-a4b-it:free',
        badge: 'openrouter • gemma-4-26b',
        payload,
        extraHeaders: { 'X-Title': 'IronLeg' },
      })
    );
    providers.push(() =>
      callOpenAICompatible({
        url: 'https://openrouter.ai/api/v1/chat/completions',
        apiKey: openRouterKey,
        model: 'openrouter/free',
        badge: 'openrouter • free',
        payload,
        extraHeaders: { 'X-Title': 'IronLeg' },
      })
    );
  }

  if (providers.length > 0) {
    let lastErr = null;
    for (const runProvider of providers) {
      try {
        return await runProvider();
      } catch (err) {
        lastErr = err;
      }
    }
    const reason =
      lastErr?.name === 'AbortError'
        ? 'Request timed out (8s)'
        : lastErr?.message || 'All providers failed';
    throw new Error(`AI request failed: ${reason}`);
  }

  if (!supabase) {
    throw new Error('No AI API keys saved in AI Settings and Supabase is unavailable.');
  }

  const { data, error } = await supabase.functions.invoke('ironleg-ai', {
    body: payload,
  });

  if (error) {
    const msg = error.message || '';
    if (msg.toLowerCase().includes('failed to send a request')) {
      throw new Error(
        'Edge Function is not deployed yet — tap "AI Key" to add your Gemini, Groq, or OpenRouter key.'
      );
    }
    throw new Error(
      msg ||
        'Edge Function unavailable. Add an API key in AI Settings (header key icon) to run immediately.'
    );
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data;
}
