const ANIMATED_GIF_DB_URL =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json';
const ANIMATED_GIF_BASE =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';

const FALLBACK_DB_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const FALLBACK_IMG_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

let cachedDbPromise = null;
let cachedDb = null;

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'with',
  'on',
  'in',
  'for',
  'to',
  'of',
  'and',
  'or',
  'medium',
  'grip',
]);

const MUSCLE_SYNONYMS = {
  Chest: ['chest', 'pectorals'],
  Back: ['lats', 'middle back', 'lower back', 'back', 'upper back'],
  Shoulders: ['shoulders', 'delts', 'deltoids'],
  Traps: ['traps', 'trapezius'],
  Biceps: ['biceps'],
  Triceps: ['triceps'],
  Forearms: ['forearms', 'forearm'],
  Quads: ['quadriceps', 'quads'],
  Hamstrings: ['hamstrings'],
  Glutes: ['glutes', 'gluteal'],
  Calves: ['calves'],
  Core: ['abdominals', 'abs', 'waist'],
  Cardio: ['cardio', 'quadriceps', 'hamstrings', 'calves'],
};

const EQUIP_SYNONYMS = {
  Barbell: ['barbell', 'e-z curl bar', 'ez barbell', 'olympic barbell'],
  Dumbbell: ['dumbbell'],
  Machine: ['machine', 'leverage machine', 'sled machine', 'smith machine'],
  Cable: ['cable'],
  Bodyweight: ['body only', 'body weight', 'bodyweight'],
};

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/dumbell/g, 'dumbbell')
    .replace(/pulldown/g, 'pull down')
    .replace(/pushdown/g, 'push down')
    .replace(/lat\b/g, 'lats')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));
}

function splitEnglishInstructions(raw) {
  if (Array.isArray(raw)) return raw.slice(0, 3);
  const text = String(raw || '').trim();
  if (!text) return [];
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
}

export async function loadExerciseDemoDb() {
  if (cachedDb) return cachedDb;
  if (!cachedDbPromise) {
    cachedDbPromise = fetch(ANIMATED_GIF_DB_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          cachedDb = { source: 'gif', items: data };
          return cachedDb;
        }
        throw new Error('Empty dataset');
      })
      .catch(() =>
        fetch(FALLBACK_DB_URL)
          .then((res) => (res.ok ? res.json() : []))
          .then((data) => {
            cachedDb = {
              source: 'frames',
              items: Array.isArray(data) ? data : [],
            };
            return cachedDb;
          })
          .catch(() => {
            cachedDbPromise = null;
            return { source: 'gif', items: [] };
          })
      );
  }
  return cachedDbPromise;
}

export function findBestExerciseDemo(db, exercise) {
  const items = Array.isArray(db) ? db : db?.items;
  const source = Array.isArray(db) ? 'frames' : db?.source || 'gif';
  if (!Array.isArray(items) || items.length === 0 || !exercise?.name) return null;

  const queryTokens = tokenize(exercise.name);
  if (queryTokens.length === 0) return null;

  const targetMuscles = MUSCLE_SYNONYMS[exercise.muscleGroup] || [];
  const targetEquips = EQUIP_SYNONYMS[exercise.equipment] || [];

  let bestItem = null;
  let bestScore = 0;

  for (const item of items) {
    const hasMedia =
      source === 'gif'
        ? Boolean(item?.gif_url)
        : Array.isArray(item?.images) && item.images.length > 0;
    if (!item?.name || !hasMedia) continue;

    const itemTokens = tokenize(item.name);
    if (itemTokens.length === 0) continue;

    let overlap = 0;
    for (const qt of queryTokens) {
      if (itemTokens.includes(qt)) {
        overlap += 1;
      } else if (
        qt.length >= 4 &&
        itemTokens.some((it) => it.startsWith(qt) || qt.startsWith(it))
      ) {
        overlap += 0.65;
      }
    }

    if (overlap === 0) continue;

    const precision = overlap / Math.max(queryTokens.length, itemTokens.length);
    let score = overlap * 2 + precision * 3;

    const itemMuscles = [
      ...(item.primaryMuscles || []),
      ...(item.secondaryMuscles || []),
      item.target,
      item.body_part,
      item.muscle_group,
    ]
      .filter(Boolean)
      .map((m) => String(m).toLowerCase());

    if (targetMuscles.some((m) => itemMuscles.includes(m))) {
      score += 1.25;
    }
    if (
      item.equipment &&
      targetEquips.includes(String(item.equipment).toLowerCase())
    ) {
      score += 0.85;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  if (!bestItem || bestScore < 3.0) return null;

  if (source === 'gif') {
    return {
      name: bestItem.name,
      gifUrl: `${ANIMATED_GIF_BASE}${bestItem.gif_url}`,
      frames: [],
      instructions: splitEnglishInstructions(bestItem.instructions?.en),
    };
  }

  const frames = bestItem.images
    .slice(0, 2)
    .map((p) => `${FALLBACK_IMG_BASE}${p}`);

  return {
    name: bestItem.name,
    gifUrl: '',
    frames,
    instructions: Array.isArray(bestItem.instructions)
      ? bestItem.instructions.slice(0, 3)
      : [],
  };
}
