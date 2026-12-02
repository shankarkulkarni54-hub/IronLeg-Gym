import React, { useState, useMemo } from 'react';
import { Search, Plus, X, Dumbbell, Check } from 'lucide-react';
import { MUSCLE_GROUPS, EQUIPMENT_TYPES, TRACKING_TYPES } from '../data/exercises';
import { generateId } from '../utils/workoutMath';

export default function ExercisePickerModal({
  exercises,
  initialMuscle = null,
  onSelectExercise,
  onAddCustomExercise,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState(initialMuscle || 'All');
  const [equipmentFilter, setEquipmentFilter] = useState('All');
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom Exercise form state
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState(initialMuscle || 'Chest');
  const [customEquipment, setCustomEquipment] = useState('Barbell');
  const [customTracking, setCustomTracking] = useState('weight_reps');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscleFilter !== 'All' && ex.muscleGroup !== muscleFilter) return false;
      if (equipmentFilter !== 'All' && ex.equipment !== equipmentFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q) && !ex.muscleGroup.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [exercises, search, muscleFilter, equipmentFilter]);

  const handleCreateCustom = (e) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    const newEx = {
      id: `custom-${generateId()}`,
      name: trimmed,
      muscleGroup: customMuscle,
      equipment: customEquipment,
      trackingType: customTracking,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    onAddCustomExercise(newEx);
    onSelectExercise(newEx);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0E14]">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800/80 bg-[#151A23]">
        <div>
          <h2 className="text-base font-bold text-white">
            {showCustomForm ? 'New Custom Exercise' : 'Exercise Library'}
          </h2>
          <p className="text-xs text-slate-400">
            {showCustomForm
              ? 'Add a movement to your personal library'
              : `${filtered.length} of ${exercises.length} movements`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!showCustomForm && (
            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Custom Exercise
            </button>
          )}
          <button
            type="button"
            onClick={showCustomForm ? () => setShowCustomForm(false) : onClose}
            className="w-10 h-10 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {showCustomForm ? (
        <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto p-4 space-y-5 max-w-lg mx-auto w-full">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Exercise Name
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g., Landmine Press"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-[#151A23] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Muscle Group
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MUSCLE_GROUPS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCustomMuscle(m)}
                  className={`h-11 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    customMuscle === m
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-[#151A23] border-slate-800 text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Equipment
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EQUIPMENT_TYPES.map((eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setCustomEquipment(eq)}
                  className={`h-11 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    customEquipment === eq
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-[#151A23] border-slate-800 text-slate-400'
                  }`}
                >
                  {eq}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Tracking Type
            </label>
            <div className="space-y-2">
              {TRACKING_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCustomTracking(t.id)}
                  className={`w-full h-12 px-4 rounded-xl border flex items-center justify-between text-sm font-medium ${
                    customTracking === t.id
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      : 'bg-[#151A23] border-slate-800 text-slate-300'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="text-xs text-slate-500">{t.short}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <Check className="w-4 h-4" />
            Save & Add to Workout
          </button>
        </form>
      ) : (
        <>
          {/* Search & Filter Chips */}
          <div className="p-3.5 space-y-2.5 bg-[#0B0E14] border-b border-slate-800/70">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search 65+ exercises..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#151A23] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Muscle Group Chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {['All', ...MUSCLE_GROUPS].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMuscleFilter(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                    muscleFilter === m
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#151A23] text-slate-400 border border-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Equipment Chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {['All', ...EQUIPMENT_TYPES].map((eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setEquipmentFilter(eq)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition-colors ${
                    equipmentFilter === eq
                      ? 'bg-slate-200 text-slate-950 font-semibold'
                      : 'bg-[#151A23] text-slate-400 border border-slate-800/80'
                  }`}
                >
                  {eq}
                </button>
              ))}
            </div>
          </div>

          {/* Exercise List */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2 pb-10">
            {filtered.length === 0 ? (
              <div className="text-center py-12">
                <Dumbbell className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-400">No exercises match your filters</p>
                <button
                  type="button"
                  onClick={() => {
                    setCustomName(search);
                    setShowCustomForm(true);
                  }}
                  className="mt-3 px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-semibold"
                >
                  + Create "{search || 'Custom Exercise'}"
                </button>
              </div>
            ) : (
              filtered.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onSelectExercise(ex)}
                  className="w-full text-left p-3.5 rounded-2xl bg-[#151A23] border border-slate-800/80 hover:border-emerald-500/50 active:scale-[0.99] transition-all flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">{ex.name}</span>
                      {ex.isCustom && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                          CUSTOM
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                      <span className="text-emerald-400 font-medium">{ex.muscleGroup}</span>
                      <span>•</span>
                      <span>{ex.equipment}</span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-emerald-400 shrink-0">
                    <Plus className="w-4 h-4" />
                  </div>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
