import React, { useState } from 'react';
import { X, BookmarkPlus, Play, Trash2, Layers } from 'lucide-react';
import { generateId } from '../utils/workoutMath';

export default function TemplatesModal({
  templates,
  currentDayEntries,
  onSaveTemplate,
  onLoadTemplate,
  onDeleteTemplate,
  onClose,
}) {
  const [templateName, setTemplateName] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    const trimmed = templateName.trim();
    if (!trimmed || currentDayEntries.length === 0) return;

    const newTemplate = {
      id: generateId(),
      name: trimmed,
      exercises: currentDayEntries.map((entry) => ({
        exerciseId: entry.exerciseId,
        exerciseName: entry.exerciseName,
        muscleGroup: entry.muscleGroup,
        equipment: entry.equipment,
        trackingType: entry.trackingType || 'weight_reps',
        setsCount: Math.max(1, entry.sets?.length || 3),
        defaultWeight: entry.sets?.[0]?.weight ?? 20,
        defaultReps: entry.sets?.[0]?.reps ?? 10,
      })),
      createdAt: new Date().toISOString(),
    };
    onSaveTemplate(newTemplate);
    setTemplateName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-[#151A23] border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Layers className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Workout Templates</h2>
              <p className="text-xs text-slate-400">Save or load routines in one tap</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#0B0E14] border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Save current day as template */}
        <form onSubmit={handleSave} className="mb-4 p-3 rounded-2xl bg-[#0B0E14] border border-slate-800/90 space-y-2.5">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <BookmarkPlus className="w-4 h-4 text-emerald-400" />
            Save Current Day ({currentDayEntries.length} exercise{currentDayEntries.length === 1 ? '' : 's'})
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="e.g., Push Day, Upper Body"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              disabled={currentDayEntries.length === 0}
              className="flex-1 h-11 px-3 rounded-xl bg-[#151A23] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={currentDayEntries.length === 0 || !templateName.trim()}
              className="px-4 h-11 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs disabled:opacity-40 active:scale-95"
            >
              Save
            </button>
          </div>
        </form>

        {/* Saved Templates List */}
        <div className="flex-1 overflow-y-auto space-y-2">
          {templates.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No saved templates yet. Log exercises for today and save them above!
            </div>
          ) : (
            templates.map((tpl) => (
              <div
                key={tpl.id}
                className="p-3.5 rounded-2xl bg-[#0B0E14] border border-slate-800/90 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white truncate">{tpl.name}</h4>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {tpl.exercises.length} exercises •{' '}
                    {tpl.exercises.map((e) => e.exerciseName).slice(0, 3).join(', ')}
                    {tpl.exercises.length > 3 ? '...' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadTemplate(tpl);
                      onClose();
                    }}
                    className="flex items-center gap-1 px-3 h-10 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(tpl.id)}
                    className="w-9 h-10 rounded-xl bg-[#151A23] border border-slate-800 text-slate-500 hover:text-rose-400 flex items-center justify-center"
                    aria-label="Delete template"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
