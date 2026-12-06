const FREE_EXERCISE_DB_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const FREE_EXERCISE_IMG_BASE =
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
  Chest: ['chest'],
  Back: ['lats', 'middle back', 'lower back', 'traps'],
  Shoulders: ['shoulders'],
  Biceps: ['biceps'],
  Triceps: ['triceps'],
  Quads: ['quadriceps'],
  Hamstrings: ['hamstrings', 'glutes'],
  Calves: ['calves'],
  Core: ['abdominals'],
  Cardio: ['quadriceps', 'hamstrings', 'calves'],
};

const EQUIP_SYNONYMS = {
  Barbell: ['barbell', 'e-z curl bar'],
  Dumbbell: ['dumbbell'],
  Machine: ['machine'],
  Cable: ['cable'],
  Bodyweight: ['body only'],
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

export async function loadExerciseDemoDb() {
  if (cachedDb) return cachedDb;
  if (!cachedDbPromise) {
    cachedDbPromise = fetch(FREE_EXERCISE_DB_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        cachedDb = Array.isArray(data) ? data : [];
        return cachedDb;
      })
      .catch(() => {
        cachedDbPromise = null;
        return [];
      });
  }
  return cachedDbPromise;
}

export function findBestExerciseDemo(db, exercise) {
  if (!Array.isArray(db) || db.length === 0 || !exercise?.name) return null;

  const queryTokens = tokenize(exercise.name);
  if (queryTokens.length === 0) return null;

  const targetMuscles = MUSCLE_SYNONYMS[exercise.muscleGroup] || [];
  const targetEquips = EQUIP_SYNONYMS[exercise.equipment] || [];

  let bestItem = null;
  let bestScore = 0;

  for (const item of db) {
    if (!item?.name || !Array.isArray(item.images) || item.images.length === 0) {
      continue;
    }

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
    ].map((m) => String(m).toLowerCase());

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

  // Require meaningful token match to avoid unrelated demonstrations
  if (!bestItem || bestScore < 3.2) return null;

  const frames = bestItem.images
    .slice(0, 2)
    .map((p) => `${FREE_EXERCISE_IMG_BASE}${p}`);

  return {
    name: bestItem.name,
    frames,
    instructions: Array.isArray(bestItem.instructions)
      ? bestItem.instructions.slice(0, 3)
      : [],
  };
}
