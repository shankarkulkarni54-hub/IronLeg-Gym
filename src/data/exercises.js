export const MUSCLE_GROUPS = [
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
  'Cardio',
];

export const EQUIPMENT_TYPES = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight',
];

export const TRACKING_TYPES = [
  { id: 'weight_reps', label: 'Weight × Reps', short: 'kg × reps' },
  { id: 'reps_only', label: 'Reps Only', short: 'reps' },
  { id: 'timed_hold', label: 'Timed Hold (sec)', short: 'sec' },
  { id: 'duration_distance', label: 'Duration / Distance', short: 'min / km' },
  { id: 'hiit_interval', label: 'HIIT Interval', short: 'work / rest (s)' },
];

export function inferTrackingType(name = '', current = '', extra = {}) {
  const n = String(name || '').toLowerCase();
  if (
    extra?.type === 'hiit' ||
    String(extra?.category || '').toUpperCase() === 'HIIT' ||
    /\b(hiit|interval|intervals|sprint|sprints|tabata|emom)\b/i.test(n)
  ) {
    return 'hiit_interval';
  }
  if (
    /\b(plank|side plank|hollow hold|hollow body|dead hang|wall sit|l-sit|isometric|static hold)\b/i.test(
      n
    )
  ) {
    return 'timed_hold';
  }
  return current || 'weight_reps';
}

export function inferEquipmentFromName(name = '', current = '') {
  const n = String(name).toLowerCase();
  if (/\b(dumbbell|dumbell|db)\b/.test(n)) return 'Dumbbell';
  if (/\b(cable|pulldown|pushdown|face pull|crossover)\b/.test(n)) return 'Cable';
  if (/\b(machine|pec deck|leg press|hack squat|leg extension|leg curl|smith)\b/.test(n)) {
    return 'Machine';
  }
  if (/\b(bodyweight|push-up|pushup|pull-up|pullup|chin-up|chinup|plank|hollow hold|dead hang|wall sit|dip|rollout|sit-up)\b/.test(n)) {
    return 'Bodyweight';
  }
  if (/\b(barbell|ez-bar|ez bar|pendlay)\b/.test(n)) return 'Barbell';
  return current || 'Barbell';
}

export const DEFAULT_EXERCISES = [
  // Chest (8)
  { id: 'barbell-bench-press', name: 'Barbell Bench Press', muscleGroup: 'Chest', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'incline-barbell-press', name: 'Incline Barbell Bench Press', muscleGroup: 'Chest', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'decline-barbell-press', name: 'Decline Barbell Bench Press', muscleGroup: 'Chest', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-bench-press', name: 'Dumbbell Bench Press', muscleGroup: 'Chest', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', muscleGroup: 'Chest', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-fly', name: 'Dumbbell Chest Fly', muscleGroup: 'Chest', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'cable-crossover', name: 'Cable Crossover', muscleGroup: 'Chest', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'pec-deck-fly', name: 'Pec Deck Machine Fly', muscleGroup: 'Chest', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'chest-press-machine', name: 'Chest Press Machine', muscleGroup: 'Chest', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'push-ups', name: 'Push-Ups', muscleGroup: 'Chest', equipment: 'Bodyweight', trackingType: 'reps_only' },

  // Back (10)
  { id: 'conventional-deadlift', name: 'Conventional Deadlift', muscleGroup: 'Back', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'barbell-bent-over-row', name: 'Barbell Bent-Over Row', muscleGroup: 'Back', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'pendlay-row', name: 'Pendlay Row', muscleGroup: 'Back', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 't-bar-row', name: 'T-Bar Row', muscleGroup: 'Back', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'one-arm-dumbbell-row', name: 'One-Arm Dumbbell Row', muscleGroup: 'Back', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'chest-supported-dumbbell-row', name: 'Chest-Supported Dumbbell Row', muscleGroup: 'Back', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'lat-pulldown', name: 'Lat Pulldown', muscleGroup: 'Back', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'seated-cable-row', name: 'Seated Cable Row', muscleGroup: 'Back', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'straight-arm-pulldown', name: 'Straight-Arm Cable Pulldown', muscleGroup: 'Back', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'chest-supported-row', name: 'Chest-Supported Row Machine', muscleGroup: 'Back', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'pull-ups', name: 'Pull-Ups', muscleGroup: 'Back', equipment: 'Bodyweight', trackingType: 'reps_only' },
  { id: 'chin-ups', name: 'Chin-Ups', muscleGroup: 'Back', equipment: 'Bodyweight', trackingType: 'reps_only' },

  // Shoulders (8)
  { id: 'overhead-barbell-press', name: 'Overhead Barbell Press', muscleGroup: 'Shoulders', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'seated-dumbbell-press', name: 'Seated Dumbbell Shoulder Press', muscleGroup: 'Shoulders', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'arnold-press', name: 'Arnold Press', muscleGroup: 'Shoulders', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-lateral-raise', name: 'Dumbbell Lateral Raise', muscleGroup: 'Shoulders', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-front-raise', name: 'Dumbbell Front Raise', muscleGroup: 'Shoulders', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'cable-lateral-raise', name: 'Cable Lateral Raise', muscleGroup: 'Shoulders', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'face-pull', name: 'Cable Face Pull', muscleGroup: 'Shoulders', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'reverse-pec-deck', name: 'Reverse Pec Deck', muscleGroup: 'Shoulders', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'shoulder-press-machine', name: 'Shoulder Press Machine', muscleGroup: 'Shoulders', equipment: 'Machine', trackingType: 'weight_reps' },

  // Traps (4)
  { id: 'dumbbell-shrug', name: 'Dumbbell Shrug', muscleGroup: 'Traps', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'machine-shrug', name: 'Machine Shrug', muscleGroup: 'Traps', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'upright-cable-row', name: 'Upright Cable Row', muscleGroup: 'Traps', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'chest-supported-trap-row', name: 'Chest-Supported Upper-Trap Row', muscleGroup: 'Traps', equipment: 'Dumbbell', trackingType: 'weight_reps' },

  // Biceps (6)
  { id: 'barbell-bicep-curl', name: 'Barbell Bicep Curl', muscleGroup: 'Biceps', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'ez-bar-preacher-curl', name: 'EZ-Bar Preacher Curl', muscleGroup: 'Biceps', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-curl', name: 'Alternating Dumbbell Curl', muscleGroup: 'Biceps', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'hammer-curl', name: 'Dumbbell Hammer Curl', muscleGroup: 'Biceps', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'incline-dumbbell-curl', name: 'Incline Dumbbell Curl', muscleGroup: 'Biceps', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'cable-bicep-curl', name: 'Cable Bicep Curl', muscleGroup: 'Biceps', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'preacher-curl-machine', name: 'Preacher Curl Machine', muscleGroup: 'Biceps', equipment: 'Machine', trackingType: 'weight_reps' },

  // Triceps (6)
  { id: 'close-grip-bench-press', name: 'Close-Grip Bench Press', muscleGroup: 'Triceps', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'skull-crushers', name: 'Barbell Skull Crushers', muscleGroup: 'Triceps', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'overhead-dumbbell-extension', name: 'Overhead Dumbbell Tricep Extension', muscleGroup: 'Triceps', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'tricep-rope-pushdown', name: 'Cable Rope Pushdown', muscleGroup: 'Triceps', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'overhead-cable-extension', name: 'Overhead Cable Tricep Extension', muscleGroup: 'Triceps', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'tricep-dips', name: 'Parallel Bar Dips', muscleGroup: 'Triceps', equipment: 'Bodyweight', trackingType: 'reps_only' },

  // Forearms (4)
  { id: 'dumbbell-wrist-curl', name: 'Dumbbell Wrist Curl', muscleGroup: 'Forearms', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'reverse-barbell-curl', name: 'Reverse Barbell Curl', muscleGroup: 'Forearms', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'reverse-wrist-curl', name: 'Reverse Dumbbell Wrist Curl', muscleGroup: 'Forearms', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'farmer-carry', name: 'Dumbbell Farmer Carry', muscleGroup: 'Forearms', equipment: 'Dumbbell', trackingType: 'weight_reps' },

  // Quads (7)
  { id: 'barbell-back-squat', name: 'Barbell Back Squat', muscleGroup: 'Quads', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'barbell-front-squat', name: 'Barbell Front Squat', muscleGroup: 'Quads', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', muscleGroup: 'Quads', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-walking-lunge', name: 'Dumbbell Walking Lunge', muscleGroup: 'Quads', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'goblet-squat', name: 'Dumbbell Goblet Squat', muscleGroup: 'Quads', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'leg-press', name: '45° Leg Press', muscleGroup: 'Quads', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'hack-squat', name: 'Hack Squat Machine', muscleGroup: 'Quads', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'leg-extension', name: 'Leg Extension Machine', muscleGroup: 'Quads', equipment: 'Machine', trackingType: 'weight_reps' },

  // Hamstrings (5)
  { id: 'romanian-deadlift', name: 'Romanian Deadlift (RDL)', muscleGroup: 'Hamstrings', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'sumo-deadlift', name: 'Sumo Deadlift', muscleGroup: 'Hamstrings', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'dumbbell-rdl', name: 'Dumbbell Romanian Deadlift', muscleGroup: 'Hamstrings', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'lying-leg-curl', name: 'Lying Leg Curl Machine', muscleGroup: 'Hamstrings', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'seated-leg-curl', name: 'Seated Leg Curl Machine', muscleGroup: 'Hamstrings', equipment: 'Machine', trackingType: 'weight_reps' },

  // Glutes (5)
  { id: 'hip-thrust', name: 'Barbell Hip Thrust', muscleGroup: 'Glutes', equipment: 'Barbell', trackingType: 'weight_reps' },
  { id: 'glute-bridge', name: 'Glute Bridge', muscleGroup: 'Glutes', equipment: 'Bodyweight', trackingType: 'reps_only' },
  { id: 'cable-glute-kickback', name: 'Cable Glute Kickback', muscleGroup: 'Glutes', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'machine-glute-extension', name: 'Machine Glute Extension', muscleGroup: 'Glutes', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'hip-abduction-machine', name: 'Hip Abduction Machine', muscleGroup: 'Glutes', equipment: 'Machine', trackingType: 'weight_reps' },

  // Calves (4)
  { id: 'standing-calf-raise', name: 'Standing Calf Raise Machine', muscleGroup: 'Calves', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'seated-calf-raise', name: 'Seated Calf Raise Machine', muscleGroup: 'Calves', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'leg-press-calf-raise', name: 'Leg Press Calf Raise', muscleGroup: 'Calves', equipment: 'Machine', trackingType: 'weight_reps' },
  { id: 'single-leg-calf-raise', name: 'Single-Leg Dumbbell Calf Raise', muscleGroup: 'Calves', equipment: 'Dumbbell', trackingType: 'weight_reps' },

  // Core (9)
  { id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'reps_only' },
  { id: 'cable-crunch', name: 'Kneeling Cable Crunch', muscleGroup: 'Core', equipment: 'Cable', trackingType: 'weight_reps' },
  { id: 'ab-wheel-rollout', name: 'Ab Wheel Rollout', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'reps_only' },
  { id: 'plank', name: 'Plank Hold', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'timed_hold' },
  { id: 'side-plank', name: 'Side Plank', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'timed_hold' },
  { id: 'hollow-hold', name: 'Hollow Hold', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'timed_hold' },
  { id: 'dead-hang', name: 'Dead Hang', muscleGroup: 'Back', equipment: 'Bodyweight', trackingType: 'timed_hold' },
  { id: 'wall-sit', name: 'Wall Sit', muscleGroup: 'Quads', equipment: 'Bodyweight', trackingType: 'timed_hold' },
  { id: 'russian-twist', name: 'Weighted Russian Twist', muscleGroup: 'Core', equipment: 'Dumbbell', trackingType: 'weight_reps' },
  { id: 'decline-sit-up', name: 'Decline Sit-Up', muscleGroup: 'Core', equipment: 'Bodyweight', trackingType: 'reps_only' },

  // Cardio & HIIT (9)
  { id: 'incline-treadmill-intervals', name: 'Incline Treadmill Intervals', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'hiit_interval' },
  { id: 'air-bike-sprints', name: 'Air Bike Sprints', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'hiit_interval' },
  { id: 'rowing-intervals', name: 'Rowing Ergometer Intervals', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'hiit_interval' },
  { id: 'battle-rope-intervals', name: 'Battle Rope Intervals', muscleGroup: 'Cardio', equipment: 'Bodyweight', trackingType: 'hiit_interval' },
  { id: 'treadmill-run', name: 'Treadmill Run', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'duration_distance' },
  { id: 'stationary-bike', name: 'Stationary Bike', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'duration_distance' },
  { id: 'rowing-machine', name: 'Rowing Ergometer', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'duration_distance' },
  { id: 'stair-climber', name: 'Stair Climber', muscleGroup: 'Cardio', equipment: 'Machine', trackingType: 'duration_distance' },
  { id: 'jump-rope', name: 'Jump Rope', muscleGroup: 'Cardio', equipment: 'Bodyweight', trackingType: 'duration_distance' },
];
