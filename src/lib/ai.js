import { supabase } from './supabase';
import { addDays, parseDateKey, toDateKey } from '../utils/workoutMath';

const GEMINI_KEY_STORAGE = 'ironleg_gemini_api_key_v1';
const GROQ_KEY_STORAGE = 'ironleg_groq_api_key_v1';
const OPENROUTER_KEY_STORAGE = 'ironleg_openrouter_api_key_v1';
const HYDROGEN_TIMEOUT_MS = 20000;
const FALLBACK_TIMEOUT_MS = 12000;
const GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];

export const MAJOR_LIFTING_MUSCLES = [
  'Chest',
  'Back',
  'Shoulders',
  'Quads',
  'Hamstrings',
  'Biceps',
  'Triceps',
];

const TRACKED_MUSCLES = [
  'Chest',
  'Back',
  'Shoulders',
  'Traps',
  'Biceps',
  'Triceps',
  'Forearms',
  'Quads',
  'Hamstrings',
  'Glutes',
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

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        base64,
        mimeType: file.type || 'application/pdf',
      });
    };
    reader.readAsDataURL(file);
  });
}

function buildSafetyBlock(intel = {}) {
  const activeNotes = Array.isArray(intel?.notes)
    ? intel.notes.filter((n) => n?.active !== false)
    : [];
  const constraintsText = String(intel?.constraintsText || '').trim();
  const normalizedConstraints = String(intel?.normalizedConstraints || '').trim();
  const hasSafetyIntel =
    activeNotes.length > 0 || Boolean(constraintsText) || Boolean(normalizedConstraints);

  if (!hasSafetyIntel) {
    return 'No active medical or injury constraints logged.';
  }

  return `STRICT MEDICAL & INJURY SAFETY CONSTRAINTS (MANDATORY — NEVER VIOLATE):
FAULT-TOLERANT INTERPRETATION: The user's notes below may contain typos, shorthand, or casual phrasing (e.g., "vericoceltmay", "disc bulge", "back pain", "knee issue", "3 months back"). Infer intent generously, NEVER require exact medical spelling to enforce a precaution, and always err on the side of caution for post-surgical recovery and spinal/joint protection.
${activeNotes
  .map(
    (n) =>
      `- Raw Note: "${n.title || 'Condition'}${n.timeframe ? ` (${n.timeframe})` : ''}: ${n.detail || n.normalizedRule || ''}"${
        n.aiRule || n.normalizedRule
          ? `\n  AI Interpreted Rule: ${n.aiRule || n.normalizedRule}`
          : ''
      }`
  )
  .join('\n')}
${constraintsText ? `User Precautions & Guidelines (Raw):\n${constraintsText}` : ''}
${normalizedConstraints ? `AI Interpreted Precautions:\n${normalizedConstraints}` : ''}
You MUST strictly avoid any exercise that violates these precautions—specifically avoiding heavy spinal axial loading (heavy barbell back squats, conventional deadlifts, heavy barbell shrugs) or Valsalva-heavy straining when back/disc or post-surgical precautions are active—and prefer controlled machine, cable, seated/chest-supported dumbbell, or bodyweight movements.`;
}

function buildCoachPrompt(payload) {
  const exerciseCount = Math.max(1, Math.min(12, Number(payload.exerciseCount) || 5));
  const safetyBlock = buildSafetyBlock(payload.healthIntel || {});

  const isFullHIIT = Boolean(payload.isAllMajorMusclesRecovering);
  const hiitBlockCount = Math.min(4, Math.max(3, exerciseCount));

  if (isFullHIIT) {
    return `You are an expert strength & conditioning coach for the IronLeg gym app.
ALL major lifting muscle groups (Chest, Back, Shoulders, Quads, Hamstrings, Biceps, Triceps) were trained within the last 48-72 hours and are still recovering.
AUTOMATICALLY switch today's plan to a FULL HIIT CONDITIONING SESSION with ${hiitBlockCount} structured interval blocks totaling ~15-20 minutes (active recovery).
In "rationale", clearly explain that all major lifting muscles are still recovering from recent sessions, so today is an active-recovery HIIT conditioning day.

${safetyBlock}

HIIT & SAFETY RULES (MANDATORY):
1. Return ${hiitBlockCount} structured interval blocks (such as Incline Treadmill Intervals, Air Bike Sprints, Stationary Bike Intervals, Rowing Ergometer Intervals, Battle Rope Intervals, or Elliptical Intervals).
2. If ANY back, disc, knee, or post-surgical precautions are active in INTEL above, STRICTLY avoid high-impact spinal-jarring, heavy axial-loading, or Valsalva-heavy moves (NO burpees, NO box jumps, NO jump squats, NO kettlebell swings, NO heavy thrusters). Stick strictly to low-impact, spine-friendly options.
3. For each HIIT block, set "category": "HIIT", "type": "hiit", "muscleGroup": "Cardio", "trackingType": "hiit_interval", "sets" = number of rounds (e.g. 6), "workSec" = work seconds (e.g. 30), "restSec" = rest seconds (e.g. 30), "reps" = workSec, "weight": 0.
4. Include a concise "progressionNote" summarizing the block duration (e.g., "6 rounds × 30s work / 30s rest (~6 min total) — low-impact zone 4 conditioning").

Recovery readiness (last 14 days):
${JSON.stringify(payload.recoverySummary || [])}

Recent workout history (last 14 days):
${JSON.stringify(payload.recentLogs || [])}

Known exercises (custom + library):
${JSON.stringify(payload.knownExercises || [])}

Return ONLY valid JSON with this exact schema:
{
  "focusTitle": "Full HIIT Conditioning (Active Recovery)",
  "rationale": "All major lifting muscles are still recovering from the last 48-72 hours, so today focuses on low-impact HIIT conditioning.",
  "exercises": [
    {
      "name": "Incline Treadmill Intervals",
      "category": "HIIT",
      "type": "hiit",
      "muscleGroup": "Cardio",
      "equipment": "Machine",
      "trackingType": "hiit_interval",
      "sets": 6,
      "workSec": 30,
      "restSec": 30,
      "reps": 30,
      "weight": 0,
      "progressionNote": "6 rounds × 30s work / 30s rest (~6 min total) — spine-friendly incline push.",
      "formCues": [
        "Setup: set 4-6% incline and tall upright posture.",
        "Execution: brisk athletic stride for work interval; step to side rails or slow walk on rest.",
        "Control: steady nasal/rhythmic breathing without straining."
      ]
    }
  ]
}`;
  }

  return `You are an expert strength-training coach for the IronLeg gym app.
Analyze the user's muscle recovery readiness, 30-day exercise history, and medical safety constraints below, then recommend today's workout with EXACTLY ${exerciseCount} top exercises targeting the freshest/most rested muscle groups.
Prefer matching exercise names from their known exercise list when appropriate.

${safetyBlock}

MUSCLE PRIORITIZATION & ROUND-ROBIN BALANCING (MANDATORY):
1. PRIMARY COMPOUND MUSCLES FIRST (Chest, Back, Shoulders, Quads, Hamstrings, Glutes): Dedicate the majority of slots (first ${Math.max(2, exerciseCount - 2)}-${Math.max(2, exerciseCount - 1)} lifts) to the most rested/overdue primary muscles (highest "daysSince" or null), grouped cohesively (e.g., Push, Pull, or Lower).
2. ROUND-ROBIN ACCESSORIES (Biceps, Triceps, Traps, Forearms, Calves, Core): Use the remaining 1-2 slots to rotate through the most overdue rested accessory muscles (highest "daysSince" or null) that pair naturally with today's primary lifts, so small muscles are trained evenly over the week without crowding out main lifts.

CONSERVATIVE 3-4 WEEK DOUBLE-PROGRESSION RULES (MANDATORY):
1. NEVER increase weight immediately after only 1 or 2 sessions at a given load.
2. Keep the SAME weight across sessions while building reps from 8 up to 10-12 reps across ALL sets.
3. ONLY recommend a small weight bump (+2.5 kg on barbells/cables/machines, +1 to +2 kg on dumbbells) once the 30-day history shows at least 3-4 completed sessions at that weight with 10-12 reps completed on ALL sets. When bumping weight, reset target reps back to 8 reps.
4. For every exercise, include a concise "progressionNote" stating why the weight stayed the same (e.g., "Session 2 of 4 at 10 kg — build to 3x12 before moving to 12.5 kg") or why it progressed.
5. For isometric/core holds (such as Plank Hold, Side Plank, Hollow Hold, Dead Hang, Wall Sit), set "trackingType": "timed_hold" and set "reps" in SECONDS (e.g. 30 or 45), NEVER minutes and NEVER distance.

Recovery readiness (last 14 days):
${JSON.stringify(payload.recoverySummary || [])}

30-day per-exercise progression summary (sessions, dates, weights, reps achieved):
${JSON.stringify(payload.thirtyDaySummary || [])}

Recent workout history (last 14 days):
${JSON.stringify(payload.recentLogs || [])}

Known exercises (custom + library):
${JSON.stringify(payload.knownExercises || [])}

Return ONLY valid JSON with this exact schema:
{
  "focusTitle": "Short title e.g. Upper Push & Arms",
  "rationale": "One concise sentence explaining why these muscles are ready today and how safety/progression was applied.",
  "exercises": [
    {
      "name": "Exercise Name",
      "muscleGroup": "Chest|Back|Shoulders|Traps|Biceps|Triceps|Forearms|Quads|Hamstrings|Glutes|Calves|Core|Cardio",
      "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
      "trackingType": "weight_reps|reps_only|timed_hold|duration_distance|hiit_interval",
      "sets": 3,
      "reps": 10,
      "weight": 40,
      "progressionNote": "Session 2 of 4 at 40 kg — build to 3x12 before moving to 42.5 kg",
      "formCues": [
        "Setup: brief body/grip setup cue.",
        "Execution: brief movement path & tempo cue.",
        "Control: brief breathing or lockout cue."
      ]
    }
  ]
}`;
}

function buildSwapExercisePrompt(payload) {
  const ex = payload.exercise || {};
  const safetyBlock = buildSafetyBlock(payload.safetyRules || {});

  return `You are an expert strength-training coach for the IronLeg gym app.
The user does NOT have access to "${ex.name || 'this exercise'}" (${ex.equipment || 'equipment'}) at their gym today.
Suggest ONE practical alternative exercise targeting the EXACT SAME muscle group ("${ex.muscleGroup || 'Chest'}") using different equipment or setup.
Do NOT suggest any exercise in the excluded list below.

${safetyBlock}

Original exercise to replace:
${JSON.stringify({
  name: ex.name,
  muscleGroup: ex.muscleGroup,
  equipment: ex.equipment,
  trackingType: ex.trackingType,
  sets: ex.sets,
  reps: ex.reps,
  weight: ex.weight,
})}

Excluded exercise names (do NOT repeat any of these):
${JSON.stringify(payload.excludedNames || [])}

30-day per-exercise progression summary:
${JSON.stringify(payload.thirtyDaySummary || [])}

Known exercises (prefer matching a clean name if fitting):
${JSON.stringify(payload.knownExercises || [])}

Return ONLY valid JSON with this exact schema:
{
  "exercise": {
    "name": "Alternative Exercise Name",
    "muscleGroup": "${ex.muscleGroup || 'Chest'}",
    "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
    "trackingType": "weight_reps|reps_only|timed_hold|duration_distance|hiit_interval",
    "sets": ${Number(ex.sets) || 3},
    "reps": ${Number(ex.reps) || 10},
    "weight": ${Number(ex.weight) || 20},
    "progressionNote": "Concise 1-line progression or starting load note.",
    "formCues": [
      "Setup: brief body/grip setup cue.",
      "Execution: brief movement path & tempo cue.",
      "Control: brief breathing or lockout cue."
    ]
  }
}`;
}

function buildNormalizeIntelPrompt(payload) {
  const inputBlock =
    payload.kind === 'constraints'
      ? `User training precautions text:\n"${payload.rawText || ''}"`
      : `Condition/Title: "${payload.title || ''}"\nTimeline: "${payload.timeframe || ''}"\nNote/Detail: "${payload.detail || ''}"`;

  return `You are a sports-medicine & strength-training safety assistant.
Interpret rough, misspelled, shorthand, or casual user text into a clear, conservative gym safety rule.
Examples:
- "vericoceltmay 3 months back" -> "Varicocelectomy post-op recovery (3 months): avoid heavy intra-abdominal pressure, breath-holding (Valsalva), and maximal straining."
- "disc bulge couple yrs ago" -> "Lumbar disc bulge history: avoid heavy axial spinal compression (conventional deadlifts, heavy barbell back squats) and favor chest-supported or machine alternatives."

Err on the side of caution for post-surgical recovery and spinal/joint protection.

${inputBlock}

Return ONLY valid JSON with this exact schema:
{
  "correctedTitle": "Spelling and grammar corrected short condition/title (or empty string if constraints)",
  "correctedTimeframe": "Spelling and grammar corrected timeline (or empty string if none)",
  "correctedDetail": "Spelling and grammar corrected version of the user's note/precaution text (preserving their meaning cleanly)",
  "normalizedRule": "Concise 1-2 sentence actionable gym safety rule in plain English.",
  "avoidMovements": ["Movement or loading pattern to avoid 1", "Movement 2"]
}`;
}

function buildPolishTextPrompt(payload) {
  return `Fix any spelling mistakes, typos, grammar issues, or rough capitalization in this gym exercise name without changing the exercise itself.
For example: "chest support dumbel row" -> "Chest-Supported Dumbbell Row", "isollateral lat pull down" -> "Iso-Lateral Lat Pulldown".

Input: "${payload.text || ''}"

Return ONLY valid JSON:
{
  "correctedText": "Cleaned, properly spelled exercise name"
}`;
}

function buildExtractIntelPrompt(payload) {
  return `You are a sports-medicine & strength-training safety assistant.
Read the attached medical report, discharge summary, imaging report, or physio note (${payload.fileName || 'uploaded document'}).
Extract concise, actionable gym training precautions and movement contraindications so an AI workout coach knows which movements/loads to avoid and which safer alternatives to favor.

Return ONLY valid JSON with this exact schema:
{
  "constraintsSummary": "Concise bullet-style plain text summary of training precautions & movements to avoid (max 6 lines).",
  "suggestedNotes": [
    {
      "title": "Short condition/history title",
      "timeframe": "e.g. 3 months ago or ongoing",
      "detail": "Specific gym precaution / movement contraindication"
    }
  ]
}`;
}

function buildCoachCopilotPrompt(payload) {
  const safetyBlock = buildSafetyBlock(payload.healthIntel || {});
  const hasImage = Boolean(payload.imageBase64);
  const userMessage = String(payload.message || '').trim();

  return `You are the IronLeg AI Coach Copilot embedded inside the Coach tab.
The user is talking to you directly while viewing today's Coach plan. You can answer briefly AND execute real app actions via structured JSON.

${safetyBlock}

Context:
- User message: ${userMessage ? `"${userMessage}"` : '(No text — user attached a gym machine/exercise photo to identify and act on)'}
- Photo attached: ${hasImage ? 'YES (identify the machine/exercise shown in the photo)' : 'NO'}
- Recent Copilot conversation (for follow-up context): ${JSON.stringify(payload.copilotHistory || [])}
- Tracked muscle groups (12): ${TRACKED_MUSCLES.join(', ')}
- Today's current Coach plan: ${JSON.stringify(payload.currentCoachPlan || [])}
- Today's already-logged exercises (Log tab): ${JSON.stringify(payload.todayLog || [])}
- Muscle recovery readiness (last 14 days): ${JSON.stringify(payload.recoverySummary || [])}
- 30-day per-exercise history (for 3-4 week double-progression weights/reps): ${JSON.stringify(payload.thirtyDaySummary || [])}
- Known exercises: ${JSON.stringify(payload.knownExercises || [])}

STRICT SAFETY GATE (MANDATORY):
Before emitting "add_to_coach", "replace_in_coach", or "add_to_log", ALWAYS validate the exercise against active Intel precautions above.
- If the user asks for an unsafe lift (e.g., conventional deadlift, barbell back squat, heavy barbell shrug, or Valsalva-heavy movement when spinal/disc or post-op precautions are active), DO NOT emit "add_to_coach" or "add_to_log" for the unsafe lift. Instead, warn clearly in "reply" why it is unsafe and offer a safe machine/cable alternative (or add the safe alternative if they asked for a replacement).
- SORENESS / PAIN / INJURY OVERRIDE (CRITICAL): If the user mentions soreness, pain, tightness, or strain in a specific muscle or joint (e.g., "hamstring soreness", "shoulder hurts", "knee pain"):
  1. Emit "add_intel_note" to save it to Intel.
  2. Check "currentCoachPlan" for ANY exercise targeting that sore muscle/joint. NEVER replace a sore muscle's exercise with ANOTHER exercise for the SAME sore muscle (for example, NEVER swap a Hamstrings exercise to another Hamstrings exercise when hamstrings are sore!).
  3. Instead, emit "replace_in_coach" replacing it with an exercise for a DIFFERENT, rested, uninjured muscle group from "recoverySummary" (e.g., Chest, Back, Shoulders, Biceps, Triceps, Calves, or Core) that respects all active Intel safety rules.
- If a photo is attached without specific instructions to log it, default to "add_to_log" if they ask to log/add it, or "add_to_coach" if they ask to include it in Coach (or "add_to_log" if they just snapped a machine they are about to use, explaining what you added).
- Keep "reply" concise (1-3 short sentences).
- Follow 3-4 week double-progression rules for target sets/reps/weight, and use "trackingType": "timed_hold" (reps in seconds) for isometric holds or "hiit_interval" (sets=rounds, workSec, restSec) for HIIT blocks.

Return ONLY valid JSON with this exact schema:
{
  "reply": "Concise 1-3 sentence Coach response.",
  "actions": [
    {
      "type": "add_to_coach|replace_in_coach|add_to_log|add_intel_note",
      "replaceTargetName": "Exact exercise name from currentCoachPlan if type is replace_in_coach, else null",
      "exercise": {
        "name": "Exercise Name",
        "muscleGroup": "Chest|Back|Shoulders|Traps|Biceps|Triceps|Forearms|Quads|Hamstrings|Glutes|Calves|Core|Cardio",
        "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
        "trackingType": "weight_reps|reps_only|timed_hold|duration_distance|hiit_interval",
        "sets": 3,
        "reps": 10,
        "weight": 35,
        "progressionNote": "Brief 1-line progression/safety note.",
        "formCues": [
          "Setup: brief setup cue.",
          "Execution: brief movement cue.",
          "Control: brief breathing/tempo cue."
        ]
      },
      "intelNote": {
        "title": "Short condition/symptom title",
        "timeframe": "Today / Ongoing",
        "detail": "User-reported note",
        "aiRule": "Actionable conservative gym safety rule"
      }
    }
  ]
}
(Include only relevant keys per action: "exercise" for coach/log actions, "intelNote" for add_intel_note. Return "actions": [] if only answering a question or blocking an unsafe lift.)`;
}

export function isExerciseBlockedByIntel(exerciseName = '', healthIntel = {}) {
  const name = String(exerciseName || '').toLowerCase();
  const activeNotes = Array.isArray(healthIntel?.notes)
    ? healthIntel.notes.filter((n) => n?.active !== false)
    : [];
  const combinedIntel = [
    healthIntel?.constraintsActive !== false ? healthIntel?.constraintsText : '',
    healthIntel?.constraintsActive !== false ? healthIntel?.normalizedConstraints : '',
    ...activeNotes.map((n) => `${n.title || ''} ${n.detail || ''} ${n.aiRule || ''}`),
  ]
    .join(' ')
    .toLowerCase();

  if (!combinedIntel.trim()) return null;

  const hasBackOrPostOp =
    /\b(disc|spine|spinal|lumbar|back|sciatica|varicocele|vericocele|post-op|surgery|valsalva|hernia|strain)\b/.test(
      combinedIntel
    );
  if (!hasBackOrPostOp) return null;

  if (/\b(conventional deadlift|barbell deadlift|barbell back squat|good morning)\b/.test(name)) {
    return 'Blocked by active Intel spinal/post-op precautions (avoids heavy axial loading & Valsalva strain).';
  }
  return null;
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
  "muscleGroup": "Chest|Back|Shoulders|Traps|Biceps|Triceps|Forearms|Quads|Hamstrings|Glutes|Calves|Core|Cardio",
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

  if (payload.action === 'coach_copilot') {
    const parts = [{ text: buildCoachCopilotPrompt(payload) }];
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
        temperature: 0.35,
        maxOutputTokens: model === 'gemini-4-hydrogen' ? 4096 : 2048,
        responseMimeType: 'application/json',
        ...thinkingPatch,
      },
    };
  }

  if (payload.action === 'polish_text') {
    return {
      contents: [{ role: 'user', parts: [{ text: buildPolishTextPrompt(payload) }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 128,
        responseMimeType: 'application/json',
        ...thinkingPatch,
      },
    };
  }

  if (payload.action === 'swap_exercise') {
    return {
      contents: [{ role: 'user', parts: [{ text: buildSwapExercisePrompt(payload) }] }],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: model === 'gemini-4-hydrogen' ? 4096 : 1024,
        responseMimeType: 'application/json',
        ...thinkingPatch,
      },
    };
  }

  if (payload.action === 'normalize_intel') {
    return {
      contents: [{ role: 'user', parts: [{ text: buildNormalizeIntelPrompt(payload) }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 512,
        responseMimeType: 'application/json',
        ...thinkingPatch,
      },
    };
  }

  if (payload.action === 'extract_intel') {
    const parts = [{ text: buildExtractIntelPrompt(payload) }];
    if (payload.fileBase64) {
      parts.push({
        inlineData: {
          mimeType: payload.mimeType || 'application/pdf',
          data: payload.fileBase64,
        },
      });
    }
    return {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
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
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model returned invalid JSON');
  }
}

async function fetchWithTimeout(url, options, timeoutMs = FALLBACK_TIMEOUT_MS) {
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
  const timeoutMs =
    model === 'gemini-4-hydrogen' ? HYDROGEN_TIMEOUT_MS : FALLBACK_TIMEOUT_MS;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildGeminiBody(payload, model)),
    },
    timeoutMs
  );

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
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const nonThoughtText = parts
    .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
    .map((p) => p.text)
    .join('\n');
  const rawText = nonThoughtText || parts[parts.length - 1]?.text || '';
  try {
    return { ...parseJsonResponse(rawText), modelUsed: model };
  } catch {
    const finish = candidate?.finishReason ? ` (${candidate.finishReason})` : '';
    throw new Error(`Invalid JSON from ${model}${finish}`);
  }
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
  const isCopilot = payload.action === 'coach_copilot';
  const isSwap = payload.action === 'swap_exercise';
  const isExtract = payload.action === 'extract_intel';
  const isNormalize = payload.action === 'normalize_intel';
  const isPolish = payload.action === 'polish_text';
  const promptText = isCoach
    ? buildCoachPrompt(payload)
    : isCopilot
      ? buildCoachCopilotPrompt(payload)
      : isSwap
        ? buildSwapExercisePrompt(payload)
        : isPolish
          ? buildPolishTextPrompt(payload)
          : isNormalize
            ? buildNormalizeIntelPrompt(payload)
            : isExtract
              ? buildExtractIntelPrompt(payload)
              : buildScanPrompt(payload);
  const imgBase64 =
    payload.imageBase64 ||
    (isExtract && payload.mimeType?.startsWith('image/') ? payload.fileBase64 : '');
  const content =
    !isCoach && !isSwap && !isNormalize && !isPolish && imgBase64
      ? [
          { type: 'text', text: promptText },
          {
            type: 'image_url',
            image_url: {
              url: `data:${payload.mimeType || 'image/jpeg'};base64,${imgBase64}`,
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
      providers.push({
        name: model,
        run: () => callGeminiModel(geminiKey, model, payload),
      });
    }
  }

  if (
    payload.action === 'coach' ||
    (payload.action === 'coach_copilot' && !payload.imageBase64) ||
    payload.action === 'swap_exercise' ||
    payload.action === 'normalize_intel' ||
    payload.action === 'polish_text'
  ) {
    if (groqKey) {
      providers.push({
        name: 'groq',
        run: () =>
          callOpenAICompatible({
            url: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: groqKey,
            model: 'openai/gpt-oss-120b',
            badge: 'groq • gpt-oss-120b',
            payload,
          }),
      });
    }
    if (openRouterKey) {
      providers.push({
        name: 'openrouter',
        run: () =>
          callOpenAICompatible({
            url: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            model: 'openrouter/free',
            badge: 'openrouter • free',
            payload,
            extraHeaders: { 'X-Title': 'IronLeg' },
          }),
      });
    }
  } else if (openRouterKey) {
    providers.push({
      name: 'openrouter-gemma',
      run: () =>
        callOpenAICompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: 'google/gemma-4-26b-a4b-it:free',
          badge: 'openrouter • gemma-4-26b',
          payload,
          extraHeaders: { 'X-Title': 'IronLeg' },
        }),
    });
    providers.push({
      name: 'openrouter-free',
      run: () =>
        callOpenAICompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: 'openrouter/free',
          badge: 'openrouter • free',
          payload,
          extraHeaders: { 'X-Title': 'IronLeg' },
        }),
    });
  }

  if (providers.length > 0) {
    let lastErr = null;
    let hydrogenFallbackReason = '';
    for (const provider of providers) {
      try {
        const result = await provider.run();
        if (hydrogenFallbackReason && result && typeof result === 'object') {
          result.hydrogenFallbackReason = hydrogenFallbackReason;
        }
        return result;
      } catch (err) {
        lastErr = err;
        if (provider.name === 'gemini-4-hydrogen') {
          hydrogenFallbackReason =
            err?.name === 'AbortError'
              ? 'Timed out after 30s'
              : err?.message || 'Failed';
          console.warn('[IronLeg AI] gemini-4-hydrogen failed, falling back:', hydrogenFallbackReason);
        }
      }
    }
    const reason =
      lastErr?.name === 'AbortError'
        ? 'Request timed out'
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
