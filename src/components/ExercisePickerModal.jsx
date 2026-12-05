import React, { useState, useMemo } from 'react';
import { Search, Plus, X, Dumbbell, Check, Cable, Cpu, User } from 'lucide-react';
import { MUSCLE_GROUPS, EQUIPMENT_TYPES, TRACKING_TYPES } from '../data/exercises';
import { generateId } from '../utils/workoutMath';

const EQUIP_ICON = {
  Barbell: Dumbbell,
  Dumbbell: Dumbbell,
  Cable: Cable,
  Machine: Cpu,
  Bodyweight: User,
};

export default function ExercisePickerModal({
  exercises,
  initialMuscle = null,
  embedded = false,
  onSelectExercise,
  onAddCustomExercise,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState(initialMuscle || 'All');
  const [equipmentFilter, setEquipmentFilter] = useState('All');
  const [showCustomForm, setShowCustomForm] = useState(false);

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
      id: generateId(),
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
    <div
      className={
        embedded
          ? 'flex flex-col bg-[#090A0D] min-h-[calc(100vh-140px)] pb-24 max-w-xl mx-auto w-full'
          : 'fixed inset-0 z-20 flex flex-col bg-[#090A0D] pb-24'
      }
    >
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.08] bg-[#12141A]">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#F5F5F7] leading-none">
            {showCustomForm ? 'New Custom Lift' : 'Exercise Library'}
          </h2>
          <p className="text-xs text-[#8A94A6] font-mono-nums mt-0.5">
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
              className="flex items-center gap-1.5 px-3 h-10 rounded-xl bg-[#F97316] text-[#090A0D] text-xs font-extrabold uppercase tracking-wider cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Custom
            </button>
          )}
          {(showCustomForm || !embedded) && onClose && (
            <button
              type="button"
              onClick={showCustomForm ? () => setShowCustomForm(false) : onClose}
              className="w-10 h-10 rounded-xl bg-[#181B23] border border-white/10 flex items-center justify-center text-[#F5F5F7] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {showCustomForm ? (
        <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto p-4 space-y-5 max-w-lg mx-auto w-full">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#8A94A6] mb-2">
              Exercise Name
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g., Landmine Press"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-[#12141A] border border-white/10 text-[#F5F5F7] placeholder-[#8A94A6]/60 focus:outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#8A94A6] mb-2">
              Muscle Group
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MUSCLE_GROUPS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCustomMuscle(m)}
                  className={`h-11 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    customMuscle === m
                      ? 'bg-orange-500/20 border-[#F97316] text-orange-300'
                      : 'bg-[#12141A] border-white/10 text-[#8A94A6]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#8A94A6] mb-2">
              Equipment
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EQUIPMENT_TYPES.map((eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setCustomEquipment(eq)}
                  className={`h-11 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    customEquipment === eq
                      ? 'bg-orange-500/20 border-[#F97316] text-orange-300'
                      : 'bg-[#12141A] border-white/10 text-[#8A94A6]'
                  }`}
                >
                  {eq}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#8A94A6] mb-2">
              Tracking Type
            </label>
            <div className="space-y-2">
              {TRACKING_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCustomTracking(t.id)}
                  className={`w-full h-12 px-4 rounded-xl border flex items-center justify-between text-sm font-semibold cursor-pointer ${
                    customTracking === t.id
                      ? 'bg-orange-500/15 border-[#F97316] text-orange-300'
                      : 'bg-[#12141A] border-white/10 text-[#F5F5F7]'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="text-xs text-[#8A94A6]">{t.short}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-extrabold text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <Check className="w-4 h-4" />
            Save & Add to Workout
          </button>
        </form>
      ) : (
        <>
          <div className="p-3.5 space-y-2.5 bg-[#090A0D] border-b border-white/[0.08]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8A94A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search 70+ exercises..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#12141A] border border-white/10 text-sm text-[#F5F5F7] placeholder-[#8A94A6]/60 focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {['All', ...MUSCLE_GROUPS].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMuscleFilter(m)}
                  className={`px-3.5 h-8 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    muscleFilter === m
                      ? 'bg-[#F97316] text-[#090A0D]'
                      : 'bg-[#12141A] text-[#8A94A6] border border-white/10'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {['All', ...EQUIPMENT_TYPES].map((eq) => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setEquipmentFilter(eq)}
                  className={`px-3 h-7 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                    equipmentFilter === eq
                      ? 'bg-[#F5F5F7] text-[#090A0D]'
                      : 'bg-[#12141A] text-[#8A94A6] border border-white/10'
                  }`}
                >
                  {eq}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2 pb-10">
            {filtered.length === 0 ? (
              <div className="text-center py-12">
                <Dumbbell className="w-10 h-10 text-[#8A94A6] mx-auto mb-2" />
                <p className="text-sm text-[#8A94A6]">No exercises match your filters</p>
                <button
                  type="button"
                  onClick={() => {
                    setCustomName(search);
                    setShowCustomForm(true);
                  }}
                  className="mt-3 px-4 h-10 rounded-xl bg-orange-500/15 text-orange-300 border border-orange-500/35 text-xs font-bold cursor-pointer"
                >
                  + Create "{search || 'Custom Exercise'}"
                </button>
              </div>
            ) : (
              filtered.map((ex) => {
                const Icon = EQUIP_ICON[ex.equipment] || Dumbbell;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => onSelectExercise(ex)}
                    className="w-full text-left p-3.5 surface-card rounded-2xl hover:border-orange-500/45 cursor-pointer active:scale-[0.99] transition-all flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#181B23] border border-white/10 flex items-center justify-center text-[#F97316] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#F5F5F7] truncate">{ex.name}</span>
                          {ex.isCustom && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[10px] font-bold">
                              CUSTOM
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-[#8A94A6]">
                          <span className="text-orange-300 font-semibold">{ex.muscleGroup}</span>
                          <span>•</span>
                          <span>{ex.equipment}</span>
                        </div>
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-[#090A0D] border border-white/10 flex items-center justify-center text-[#F97316] shrink-0">
                      <Plus className="w-4 h-4" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
