import React, { useMemo, useState } from 'react';
import { Sparkles, Loader2, ArrowDownToLine, RefreshCw, ChevronDown } from 'lucide-react';
import { callIronLegAI, computeMuscleRecovery } from '../lib/ai';
import { addDays, toDateKey } from '../utils/workoutMath';
import ExerciseDemoPanel from './ExerciseDemoPanel';

export default function AICoachCard({
  logsByDate,
  selectedDate,
  allExercises,
  onLoadPlan,
  onOpenAISettings,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState(null);
  const [exerciseCount, setExerciseCount] = useState(5);
  const [expandedCards, setExpandedCards] = useState({});

  const toggleCard = (idx) => {
    setExpandedCards((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const recovery = useMemo(
    () => computeMuscleRecovery(logsByDate, selectedDate),
    [logsByDate, selectedDate]
  );

  const readyMuscles = useMemo(
    () => recovery.filter((r) => r.status === 'ready').map((r) => r.muscle),
    [recovery]
  );

  const recentMuscles = useMemo(
    () => recovery.filter((r) => r.status !== 'ready'),
    [recovery]
  );

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const todayKey = selectedDate || toDateKey();
      const cutoff = addDays(todayKey, -14);
      const recentLogs = Object.entries(logsByDate)
        .filter(([d]) => d <= todayKey && d >= cutoff)
        .sort(([a], [b]) => (a > b ? -1 : 1))
        .slice(0, 10)
        .map(([date, entries]) => ({
          date,
          exercises: (entries || []).map((e) => ({
            name: e.exerciseName,
            muscleGroup: e.muscleGroup,
            equipment: e.equipment,
            sets: (e.sets || []).map((s) => ({
              weight: s.weight,
              reps: s.reps,
            })),
          })),
        }));

      const knownExercises = allExercises.slice(0, 90).map((ex) => ({
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        trackingType: ex.trackingType,
      }));

      const res = await callIronLegAI({
        action: 'coach',
        exerciseCount,
        recoverySummary: recovery,
        recentLogs,
        knownExercises,
      });

      if (!res || !Array.isArray(res.exercises) || res.exercises.length === 0) {
        throw new Error('AI Coach returned an empty plan. Try again.');
      }
      setExpandedCards({});
      setPlan({
        ...res,
        exercises: res.exercises.slice(0, exerciseCount),
      });
    } catch (err) {
      setError(err?.message || 'Failed to generate AI workout plan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="AI Muscle-Recovery Coach"
      className="surface-card rounded-2xl p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#F97316]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-extrabold uppercase tracking-wide text-[#F2FBF7] leading-none">
              AI Coach: Today’s Suggestion
            </h3>
            <p className="text-[11px] text-[#86A89E] mt-0.5 truncate">
              {readyMuscles.length > 0
                ? `Rested: ${readyMuscles.slice(0, 4).join(', ')}`
                : 'All muscle groups trained recently'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="h-9 px-3.5 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#091514] font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60 transition-[transform,background-color] duration-150"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Thinking
            </>
          ) : plan ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Generate Plan
            </>
          )}
        </button>
      </div>

      {/* Exercise Count Selector */}
      <div className="flex items-center justify-between gap-2 bg-[#091514] border border-white/[0.08] rounded-xl px-3 py-2">
        <span className="text-[11px] font-bold text-[#86A89E] uppercase tracking-wider shrink-0">
          How many lifts?
        </span>
        <div className="flex items-center gap-1">
          {[3, 4, 5, 6, 7, 8].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => setExerciseCount(count)}
              className={`w-8 h-8 rounded-lg font-mono-nums text-xs font-bold cursor-pointer transition-colors ${
                exerciseCount === count
                  ? 'bg-[#F97316] text-[#091514]'
                  : 'bg-[#152C29] text-[#86A89E] hover:text-[#F2FBF7]'
              }`}
            >
              {count}
            </button>
          ))}
        </div>
      </div>

      {/* Recovery Readiness Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {readyMuscles.map((m) => (
          <span
            key={m}
            className="px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-300 text-[10px] font-bold shrink-0"
          >
            {m} • Ready
          </span>
        ))}
        {recentMuscles.map((r) => (
          <span
            key={r.muscle}
            className="px-2.5 py-1 rounded-full bg-[#091514] border border-white/[0.08] text-[#86A89E] text-[10px] font-semibold shrink-0"
          >
            {r.muscle} • {r.daysSince === 0 ? 'Today' : `${r.daysSince}d ago`}
          </span>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
          <span className="break-words">{error}</span>
          {onOpenAISettings && (
            <button
              type="button"
              onClick={onOpenAISettings}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold text-[10px] uppercase shrink-0 cursor-pointer"
            >
              AI Key
            </button>
          )}
        </div>
      )}

      {/* Generated Suggestion Preview */}
      {plan && (
        <div className="pt-2.5 border-t border-white/[0.08] space-y-2.5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-extrabold uppercase tracking-wider text-[#F97316]">
                {plan.focusTitle || 'Recommended Session'}
              </span>
              {plan.modelUsed && (
                <span className="font-mono-nums text-[9px] text-[#86A89E]">
                  {plan.modelUsed}
                </span>
              )}
            </div>
            {plan.rationale && (
              <p className="text-xs text-[#86A89E] mt-0.5 leading-snug">
                {plan.rationale}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            {plan.exercises.map((ex, idx) => {
              const isOpen = Boolean(expandedCards[idx]);
              return (
                <div
                  key={`${ex.name}-${idx}`}
                  className={`rounded-xl bg-[#091514] border transition-colors ${
                    isOpen ? 'border-orange-500/45' : 'border-white/[0.07]'
                  } px-3 py-2.5`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCard(idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99] transition-transform"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F2FBF7] truncate">
                        {ex.name}
                      </div>
                      <div className="text-[10px] text-[#86A89E] mt-0.5">
                        {ex.muscleGroup} • {ex.equipment}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="font-mono-nums text-[11px] font-bold text-[#F97316]">
                        {ex.sets || 3}×{ex.reps || 10}
                        {ex.trackingType !== 'reps_only' && ex.weight ? ` @ ${ex.weight}kg` : ''}
                      </div>
                      <span
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                          isOpen
                            ? 'bg-orange-500/15 border-orange-500/40 text-[#F97316]'
                            : 'bg-[#0F211F] border-white/10 text-[#86A89E]'
                        }`}
                      >
                        How-to
                        <ChevronDown
                          className={`w-3 h-3 transition-transform duration-200 ease-athletic ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </div>
                  </button>

                  {isOpen && <ExerciseDemoPanel exercise={ex} />}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onLoadPlan(plan.exercises);
              setPlan(null);
            }}
            className="w-full h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#091514] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-[transform,background-color] duration-150"
          >
            <ArrowDownToLine className="w-4 h-4" />
            Load Into Today’s Log
          </button>
          {plan.modelUsed && (
            <div className="flex items-center justify-end">
              <span className="px-2 py-0.5 rounded-full bg-[#091514] border border-white/[0.08] font-mono-nums text-[9px] text-[#86A89E]">
                {plan.modelUsed}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
