import React, { useState } from 'react';
import {
  Copy,
  Plus,
  Trash2,
  Trophy,
  Zap,
  ListOrdered,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  calcEntryBest1RM,
  calcEntryMaxWeight,
  calcEntryVolume,
  findPreviousExerciseSession,
  generateId,
} from '../utils/workoutMath';
import { inferEquipmentFromName } from '../data/exercises';

const SET_TYPES = [
  { code: 'N', label: 'Normal', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' },
  { code: 'W', label: 'Warm-up', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
  { code: 'D', label: 'Drop', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/40' },
  { code: 'F', label: 'Failure', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/40' },
];

function getSetTypeMeta(code) {
  return SET_TYPES.find((t) => t.code === code) || SET_TYPES[0];
}

function nextSetType(code) {
  const idx = SET_TYPES.findIndex((t) => t.code === code);
  return SET_TYPES[(idx + 1) % SET_TYPES.length].code;
}

export default function WorkoutEntryCard({
  entry,
  dateStr,
  logsByDate,
  isPR,
  isTop = true,
  onUpdateEntry,
  onDeleteEntry,
}) {
  const [mode, setMode] = useState('sets'); // 'sets' | 'quick'
  const [isExpanded, setIsExpanded] = useState(false);

  // Quick mode local state initialized from first working set
  const firstSet = entry.sets[0] || { weight: 20, reps: 10, distance: 0 };
  const [quickWeight, setQuickWeight] = useState(firstSet.weight ?? 20);
  const [quickSets, setQuickSets] = useState(Math.max(1, entry.sets.length || 3));
  const [quickReps, setQuickReps] = useState(firstSet.reps ?? 10);
  const [quickDistance, setQuickDistance] = useState(firstSet.distance ?? 0);

  const prevSession = findPreviousExerciseSession(logsByDate, dateStr, entry.exerciseId);
  const tracking = entry.trackingType || 'weight_reps';
  const volume = calcEntryVolume(entry);
  const best1RM = calcEntryBest1RM(entry);
  const maxWeight = calcEntryMaxWeight(entry);
  const equipmentLabel = inferEquipmentFromName(entry.exerciseName, entry.equipment);

  const handleCopyLast = () => {
    if (!prevSession) return;
    const copiedSets = prevSession.entry.sets.map((s) => ({
      ...s,
      id: generateId(),
      completed: false,
    }));
    onUpdateEntry({ ...entry, sets: copiedSets, updatedAt: new Date().toISOString() });
    if (copiedSets[0]) {
      setQuickWeight(copiedSets[0].weight ?? 0);
      setQuickSets(copiedSets.length);
      setQuickReps(copiedSets[0].reps ?? 10);
      setQuickDistance(copiedSets[0].distance ?? 0);
    }
  };

  const handleApplyQuick = () => {
    const count = Math.max(1, Math.min(20, Number(quickSets) || 1));
    const newSets = Array.from({ length: count }, () => ({
      id: generateId(),
      type: 'N',
      weight: tracking === 'weight_reps' ? Number(quickWeight) || 0 : 0,
      reps: Number(quickReps) || 0,
      distance: tracking === 'duration_distance' ? Number(quickDistance) || 0 : 0,
      completed: true,
    }));
    onUpdateEntry({ ...entry, sets: newSets, updatedAt: new Date().toISOString() });
  };

  const updateSet = (setId, patch) => {
    const updated = entry.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s));
    onUpdateEntry({ ...entry, sets: updated, updatedAt: new Date().toISOString() });
  };

  const addSet = () => {
    const last = entry.sets[entry.sets.length - 1] || {
      type: 'N',
      weight: 20,
      reps: 10,
      distance: 0,
    };
    const newSet = {
      id: generateId(),
      type: last.type === 'W' ? 'N' : last.type || 'N',
      weight: last.weight ?? 0,
      reps: last.reps ?? 10,
      distance: last.distance ?? 0,
      completed: false,
    };
    onUpdateEntry({
      ...entry,
      sets: [...entry.sets, newSet],
      updatedAt: new Date().toISOString(),
    });
  };

  const removeSet = (setId) => {
    const filtered = entry.sets.filter((s) => s.id !== setId);
    onUpdateEntry({ ...entry, sets: filtered, updatedAt: new Date().toISOString() });
  };

  return (
    <div className="bg-[#151A23] border border-slate-800/80 rounded-2xl p-3.5 space-y-3">
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-white truncate">{entry.exerciseName}</h3>
            {isPR && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[10px] font-bold">
                <Trophy className="w-3 h-3" />
                PR
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 tabular-nums flex-wrap">
            <span className="text-emerald-400 font-medium">{entry.muscleGroup}</span>
            <span>•</span>
            <span>{equipmentLabel}</span>
            {tracking === 'weight_reps' && best1RM > 0 && (
              <>
                <span>•</span>
                <span>Est 1RM: {best1RM} kg</span>
              </>
            )}
            {volume > 0 && tracking === 'weight_reps' && (
              <>
                <span>•</span>
                <span>Vol: {Math.round(volume).toLocaleString()} kg</span>
              </>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-300 hover:text-white flex items-center justify-center"
            aria-label={isExpanded ? 'Collapse exercise' : 'Expand exercise'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onDeleteEntry(entry.id)}
            className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-500 hover:text-rose-400 flex items-center justify-center"
            aria-label="Remove exercise"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Summary Line when Collapsed */}
      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="w-full text-left px-3 py-2 rounded-xl bg-[#0B0E14] border border-slate-800/80 text-xs text-slate-300 flex items-center justify-between tabular-nums hover:border-slate-700"
        >
          <span>
            {entry.sets.length} set{entry.sets.length === 1 ? '' : 's'}
            {tracking === 'weight_reps' && maxWeight > 0 ? ` • Top ${maxWeight} kg` : ''}
          </span>
          <span className="text-emerald-400 font-semibold">Tap to edit</span>
        </button>
      ) : (
        <>
          {/* Action Toolbar: Mode Toggle + Copy Last */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-xl bg-[#0B0E14] p-0.5 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('sets')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  mode === 'sets' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                Set-by-Set
              </button>
              <button
                type="button"
                onClick={() => setMode('quick')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  mode === 'quick' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Quick
              </button>
            </div>

            {prevSession && (
              <button
                type="button"
                onClick={handleCopyLast}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0B0E14] border border-slate-800 text-[11px] font-semibold text-emerald-400 hover:border-emerald-500/40 active:scale-95"
                title={`Copy sets from ${prevSession.date}`}
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Last
              </button>
            )}
          </div>

          {/* Mode Body */}
          {mode === 'quick' ? (
            <div className="bg-[#0B0E14] border border-slate-800/80 rounded-xl p-3 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {tracking === 'weight_reps' && (
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={quickWeight}
                      onChange={(e) => setQuickWeight(e.target.value)}
                      className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {tracking !== 'duration_distance' ? (
                  <>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Sets
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={quickSets}
                        onChange={(e) => setQuickSets(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Reps
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quickReps}
                        onChange={(e) => setQuickReps(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={quickReps}
                        onChange={(e) => setQuickReps(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Distance (km)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={quickDistance}
                        onChange={(e) => setQuickDistance(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Rounds
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quickSets}
                        onChange={(e) => setQuickSets(e.target.value)}
                        className="w-full h-11 px-2 rounded-xl bg-[#151A23] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleApplyQuick}
                className="w-full h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs active:scale-[0.98]"
              >
                {tracking === 'weight_reps'
                  ? `Log ${quickWeight} kg × ${quickSets} × ${quickReps}`
                  : tracking === 'reps_only'
                    ? `Log ${quickSets} sets × ${quickReps} reps`
                    : `Log ${quickReps} min • ${quickDistance} km`}
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {/* Column Headers */}
              <div className="grid grid-cols-12 gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <div className="col-span-2 text-center">Set</div>
                {tracking === 'weight_reps' && (
                  <>
                    <div className="col-span-5 text-center">kg</div>
                    <div className="col-span-4 text-center">Reps</div>
                  </>
                )}
                {tracking === 'reps_only' && (
                  <div className="col-span-9 text-center">Reps</div>
                )}
                {tracking === 'duration_distance' && (
                  <>
                    <div className="col-span-5 text-center">Min</div>
                    <div className="col-span-4 text-center">km</div>
                  </>
                )}
                <div className="col-span-1" />
              </div>

              {entry.sets.map((s, idx) => {
                const typeMeta = getSetTypeMeta(s.type);
                return (
                  <div
                    key={s.id}
                    className="grid grid-cols-12 gap-1.5 items-center p-1 rounded-xl bg-[#0B0E14]/60"
                  >
                    {/* Set # + Type Tag */}
                    <div className="col-span-2 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateSet(s.id, { type: nextSetType(s.type) })}
                        title={`Set type: ${typeMeta.label} (tap to cycle)`}
                        className={`w-8 h-9 rounded-lg border text-[11px] font-extrabold tabular-nums flex items-center justify-center active:scale-90 ${typeMeta.cls}`}
                      >
                        {s.type === 'N' ? idx + 1 : s.type}
                      </button>
                    </div>

                    {tracking === 'weight_reps' && (
                      <>
                        <div className="col-span-5">
                          <input
                            type="number"
                            step="0.5"
                            value={s.weight}
                            onChange={(e) =>
                              updateSet(s.id, {
                                weight: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-2 rounded-lg bg-[#0B0E14] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(s.id, {
                                reps: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-2 rounded-lg bg-[#0B0E14] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </>
                    )}

                    {tracking === 'reps_only' && (
                      <div className="col-span-9">
                        <input
                          type="number"
                          value={s.reps}
                          onChange={(e) =>
                            updateSet(s.id, {
                              reps: e.target.value === '' ? '' : Number(e.target.value),
                            })
                          }
                          className="w-full h-10 px-2 rounded-lg bg-[#0B0E14] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    )}

                    {tracking === 'duration_distance' && (
                      <>
                        <div className="col-span-5">
                          <input
                            type="number"
                            step="0.5"
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(s.id, {
                                reps: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-2 rounded-lg bg-[#0B0E14] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            step="0.1"
                            value={s.distance ?? 0}
                            onChange={(e) =>
                              updateSet(s.id, {
                                distance: e.target.value === '' ? '' : Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-2 rounded-lg bg-[#0B0E14] border border-slate-800 text-center text-sm font-bold tabular-nums text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </>
                    )}

                    {/* Delete Set */}
                    <div className="col-span-1 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => removeSet(s.id)}
                        className="w-7 h-10 rounded-lg text-slate-600 hover:text-rose-400 flex items-center justify-center"
                        aria-label="Delete set"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addSet}
                className="w-full h-10 rounded-xl bg-[#0B0E14] border border-dashed border-slate-800 hover:border-emerald-500/50 text-xs font-semibold text-slate-400 hover:text-emerald-400 flex items-center justify-center gap-1.5 active:scale-[0.99]"
              >
                <Plus className="w-4 h-4" />
                Add Set
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
