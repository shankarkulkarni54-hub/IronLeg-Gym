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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md surface-card rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
              <Layers className="w-5 h-5 text-[#F97316]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F5F5F7] leading-none">
                Workout Templates
              </h2>
              <p className="text-xs text-[#8A94A6] mt-0.5">Save or load routines in one tap</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#090A0D] border border-white/10 flex items-center justify-center text-[#8A94A6] hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mb-4 p-3 rounded-2xl bg-[#090A0D] border border-white/10 space-y-2.5">
          <div className="text-xs font-bold text-[#F5F5F7] flex items-center gap-1.5">
            <BookmarkPlus className="w-4 h-4 text-[#F97316]" />
            Save Current Day ({currentDayEntries.length} exercise{currentDayEntries.length === 1 ? '' : 's'})
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="e.g., Push Day, Upper Body"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              disabled={currentDayEntries.length === 0}
              className="flex-1 h-11 px-3 rounded-xl bg-[#181B23] border border-white/10 text-sm text-[#F5F5F7] placeholder-[#8A94A6]/60 focus:outline-none focus:border-[#F97316] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={currentDayEntries.length === 0 || !templateName.trim()}
              className="px-4 h-11 rounded-xl bg-[#F97316] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer active:scale-95"
            >
              Save
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2">
          {templates.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#8A94A6]">
              No saved templates yet. Log exercises for today and save them above!
            </div>
          ) : (
            templates.map((tpl) => (
              <div
                key={tpl.id}
                className="p-3.5 rounded-2xl bg-[#090A0D] border border-white/[0.08] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#F5F5F7] truncate">{tpl.name}</h4>
                  <p className="text-[11px] text-[#8A94A6] truncate mt-0.5">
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
                    className="flex items-center gap-1 px-3 h-10 rounded-xl bg-[#F97316] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider cursor-pointer active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(tpl.id)}
                    className="w-9 h-10 rounded-xl bg-[#181B23] border border-white/10 text-[#8A94A6] hover:text-rose-400 flex items-center justify-center cursor-pointer"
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
