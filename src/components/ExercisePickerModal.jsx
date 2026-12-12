import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  Plus,
  X,
  Dumbbell,
  Check,
  Cable,
  Cpu,
  User,
  Camera,
  Loader2,
  Sparkles,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { MUSCLE_GROUPS, EQUIPMENT_TYPES, TRACKING_TYPES } from '../data/exercises';
import { generateId } from '../utils/workoutMath';
import { callIronLegAI, compressImageToBase64 } from '../lib/ai';
import ExerciseDemoPanel from './ExerciseDemoPanel';

const EQUIP_ICON = {
  Barbell: Dumbbell,
  Dumbbell: Dumbbell,
  Cable: Cable,
  Machine: Cpu,
  Bodyweight: User,
};

export default function ExercisePickerModal({
  exercises,
  recentExerciseNames = [],
  initialMuscle = null,
  embedded = false,
  onSelectExercise,
  onAddCustomExercise,
  onDeleteCustomExercise,
  onOpenAISettings,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState(initialMuscle || 'All');
  const [equipmentFilter, setEquipmentFilter] = useState('All');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [expandedHowToId, setExpandedHowToId] = useState(null);

  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState(initialMuscle || 'Chest');
  const [customEquipment, setCustomEquipment] = useState('Barbell');
  const [customTracking, setCustomTracking] = useState('weight_reps');

  // Camera & Description Scanner State
  const cameraInputRef = useRef(null);
  const [showScannerPanel, setShowScannerPanel] = useState(false);
  const [scanDescription, setScanDescription] = useState('');
  const [scanImageData, setScanImageData] = useState(null); // { base64, mimeType, previewUrl }
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [scanPreview, setScanPreview] = useState('');
  const [selectedScanName, setSelectedScanName] = useState('');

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

  const runAIScan = async ({ imageData = scanImageData, description = scanDescription } = {}) => {
    const trimmedDesc = description.trim();
    if (!imageData?.base64 && !trimmedDesc) {
      setScanError('Snap a photo or describe how you plan to use the equipment.');
      return;
    }

    setScanLoading(true);
    setScanError('');
    setScanResult(null);

    try {
      const knownSet = new Set([
        ...exercises.map((ex) => ex.name),
        ...recentExerciseNames,
      ]);

      const res = await callIronLegAI({
        action: 'scan',
        ...(imageData?.base64
          ? { imageBase64: imageData.base64, mimeType: imageData.mimeType }
          : {}),
        ...(trimmedDesc ? { userDescription: trimmedDesc } : {}),
        knownExerciseNames: Array.from(knownSet).slice(0, 120),
      });

      const primaryName =
        res.matchedExistingName || res.exerciseName || 'Detected Exercise';
      setScanResult(res);
      setSelectedScanName(primaryName);
    } catch (err) {
      setScanError(err?.message || 'Could not identify exercise.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleCameraSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanLoading(true);
    setScanError('');
    setScanResult(null);

    try {
      const compressed = await compressImageToBase64(file, 800, 0.8);
      setScanImageData(compressed);
      setScanPreview(compressed.previewUrl);
      await runAIScan({ imageData: compressed, description: scanDescription });
    } catch (err) {
      setScanError(err?.message || 'Could not process photo.');
      setScanLoading(false);
    }
  };

  const resetScanner = () => {
    setScanResult(null);
    setScanPreview('');
    setScanImageData(null);
    setScanError('');
    setScanDescription('');
    setShowScannerPanel(false);
  };

  const handleAddScannedExercise = () => {
    if (!scanResult) return;
    const chosenName = (selectedScanName || scanResult.exerciseName || '').trim();
    if (!chosenName) return;

    const existing = exercises.find(
      (ex) => ex.name.toLowerCase() === chosenName.toLowerCase()
    );

    if (existing) {
      resetScanner();
      onSelectExercise(existing);
      return;
    }

    const newEx = {
      id: generateId(),
      name: chosenName,
      muscleGroup: MUSCLE_GROUPS.includes(scanResult.muscleGroup)
        ? scanResult.muscleGroup
        : 'Chest',
      equipment: EQUIPMENT_TYPES.includes(scanResult.equipment)
        ? scanResult.equipment
        : 'Machine',
      trackingType: scanResult.trackingType || 'weight_reps',
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    onAddCustomExercise(newEx);
    resetScanner();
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
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-[#12141A]">
        <div>
          <h2 className="text-base font-semibold text-[#F5F5F7] leading-none">
            {showCustomForm ? 'New custom lift' : 'Exercise library'}
          </h2>
          <p className="text-xs text-[#949BA8] font-mono-nums mt-1">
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
              className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] text-xs font-semibold cursor-pointer active:scale-95 transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              Custom
            </button>
          )}
          {(showCustomForm || !embedded) && onClose && (
            <button
              type="button"
              onClick={showCustomForm ? () => setShowCustomForm(false) : onClose}
              className="w-9 h-9 rounded-lg bg-[#181B23] border border-white/[0.08] flex items-center justify-center text-[#F5F5F7] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {showCustomForm ? (
        <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto p-4 space-y-5 max-w-lg mx-auto w-full">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#949BA8] mb-2">
              Exercise Name
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g., Landmine Press"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-[#12141A] border border-white/10 text-[#F5F5F7] placeholder-[#949BA8]/60 focus:outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#949BA8] mb-2">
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
                      : 'bg-[#12141A] border-white/10 text-[#949BA8]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#949BA8] mb-2">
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
                      : 'bg-[#12141A] border-white/10 text-[#949BA8]'
                  }`}
                >
                  {eq}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#949BA8] mb-2">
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
                  <span className="text-xs text-[#949BA8]">{t.short}</span>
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
          <div className="p-4 space-y-3 bg-[#090A0D] border-b border-white/[0.08]">
            {/* Search + Camera Scan Button */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#949BA8] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                <input
                  type="text"
                  placeholder="Search exercises"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-10 pl-9 pr-4 rounded-xl bg-[#12141A] border border-white/[0.08] text-sm text-[#F5F5F7] placeholder-[#949BA8]/60 focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleCameraSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => setShowScannerPanel((prev) => !prev)}
                disabled={scanLoading}
                className={`h-10 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60 transition-colors ${
                  showScannerPanel
                    ? 'bg-[#F97316] border-[#F97316] text-[#090A0D] font-semibold'
                    : 'bg-[#12141A] border-white/[0.08] hover:border-[#F97316] text-[#F5F5F7]'
                }`}
                title="Scan a machine or describe what you'll do"
              >
                {scanLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Camera className="w-4 h-4 text-[#F97316]" strokeWidth={1.75} />
                )}
                <span className="whitespace-nowrap">
                  {scanLoading ? 'Analyzing' : 'Scan / AI'}
                </span>
              </button>
            </div>

            {showScannerPanel && (
              <div className="surface-elevated animate-panel-enter rounded-2xl p-3 space-y-2.5 border border-orange-500/35">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F97316]">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Exercise Advisor
                  </span>
                  <button
                    type="button"
                    onClick={resetScanner}
                    className="w-7 h-7 rounded-full bg-[#090A0D] text-[#949BA8] hover:text-[#F5F5F7] flex items-center justify-center cursor-pointer"
                    aria-label="Close AI advisor"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={scanDescription}
                  onChange={(e) => setScanDescription(e.target.value)}
                  placeholder="Describe what you'll do (optional) — e.g. lie on incline bench on my belly and pull dumbbells for my back..."
                  className="w-full px-3 py-2 rounded-xl bg-[#090A0D] border border-white/10 text-xs text-[#F5F5F7] placeholder-[#949BA8]/60 focus:outline-none focus:border-[#F97316] resize-none"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={scanLoading}
                    className="h-10 px-3 rounded-xl bg-[#090A0D] border border-orange-500/35 hover:border-[#F97316] text-orange-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4 text-[#F97316] shrink-0" />
                    <span className="truncate">
                      {scanImageData ? 'Retake Photo' : 'Take Photo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runAIScan()}
                    disabled={scanLoading || (!scanDescription.trim() && !scanImageData)}
                    className="h-10 px-3 rounded-xl bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-45"
                  >
                    {scanLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span className="truncate">
                      {scanImageData ? 'Analyze' : 'Advise Lift'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {scanError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
                <span className="break-words">{scanError}</span>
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

            {scanResult && (
              <div className="surface-elevated animate-panel-enter rounded-2xl p-3 space-y-2.5 border border-[#F97316]/45">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {scanPreview && (
                      <img
                        src={scanPreview}
                        alt="Scanned exercise"
                        className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#F97316]">
                          <Sparkles className="w-3 h-3" />
                          AI Detected
                        </span>
                        {scanResult.matchedExistingName && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold uppercase">
                            Matched Library
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-[#F5F5F7] truncate mt-0.5">
                        {selectedScanName}
                      </div>
                      <div className="text-[11px] text-[#949BA8]">
                        {scanResult.muscleGroup} • {scanResult.equipment}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setScanResult(null);
                      setScanPreview('');
                    }}
                    className="w-8 h-8 rounded-full bg-[#090A0D] text-[#949BA8] hover:text-[#F5F5F7] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Dismiss scan result"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {scanResult.confidenceNote && (
                  <p className="text-[11px] text-[#949BA8] leading-snug">
                    {scanResult.confidenceNote}
                  </p>
                )}

                {/* Primary + 2 Quick Alternatives */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    scanResult.matchedExistingName || scanResult.exerciseName,
                    ...(Array.isArray(scanResult.alternatives)
                      ? scanResult.alternatives.slice(0, 2)
                      : []),
                  ]
                    .filter(Boolean)
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => setSelectedScanName(alt)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          selectedScanName === alt
                            ? 'bg-[#F97316] text-[#090A0D]'
                            : 'bg-[#090A0D] border border-white/10 text-[#949BA8] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {alt}
                      </button>
                    ))}
                </div>

                <button
                  type="button"
                  onClick={handleAddScannedExercise}
                  className="w-full h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#090A0D] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Add to Today’s Log
                </button>
              </div>
            )}

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {['All', ...MUSCLE_GROUPS].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMuscleFilter(m)}
                  className={`px-3.5 h-8 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    muscleFilter === m
                      ? 'bg-[#F97316] text-[#090A0D]'
                      : 'bg-[#12141A] text-[#949BA8] border border-white/10'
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
                      : 'bg-[#12141A] text-[#949BA8] border border-white/10'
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
                <Dumbbell className="w-10 h-10 text-[#949BA8] mx-auto mb-2" />
                <p className="text-sm text-[#949BA8]">No exercises match your filters</p>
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
                const isHowToOpen = expandedHowToId === ex.id;
                return (
                  <div
                    key={ex.id}
                    className={`w-full p-3.5 surface-card rounded-2xl transition-colors ${
                      isHowToOpen ? 'border-orange-500/45' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex-1 min-w-0 flex items-center gap-3 text-left">
                        <div className="w-10 h-10 rounded-xl bg-[#181B23] border border-white/10 flex items-center justify-center text-[#F97316] shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#F5F5F7] truncate">{ex.name}</span>
                            {ex.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[10px] font-bold shrink-0">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-[#949BA8]">
                            <span className="text-orange-300 font-semibold">{ex.muscleGroup}</span>
                            <span>•</span>
                            <span>{ex.equipment}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {ex.isCustom && onDeleteCustomExercise && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomExercise(ex.id)}
                            aria-label={`Delete custom exercise ${ex.name}`}
                            title="Delete custom exercise"
                            className="w-9 h-9 rounded-xl bg-[#090A0D] border border-white/10 text-[#949BA8] hover:text-rose-400 hover:border-rose-500/40 flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHowToId((prev) => (prev === ex.id ? null : ex.id))
                          }
                          aria-expanded={isHowToOpen}
                          aria-label={`How-to for ${ex.name}`}
                          className={`h-9 inline-flex items-center gap-1 px-2.5 rounded-xl text-[11px] font-semibold border cursor-pointer active:scale-95 transition-colors ${
                            isHowToOpen
                              ? 'bg-[#181B23] border-orange-500/45 text-[#F97316]'
                              : 'bg-[#090A0D] border-white/10 text-[#949BA8] hover:text-[#F5F5F7]'
                          }`}
                        >
                          <span>How-to</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-200 ease-athletic ${
                              isHowToOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectExercise(ex)}
                          aria-label={`Add ${ex.name} to workout`}
                          className="w-9 h-9 rounded-xl bg-[#090A0D] border border-white/10 flex items-center justify-center text-[#F97316] hover:border-orange-500/45 cursor-pointer active:scale-95 transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {isHowToOpen && <ExerciseDemoPanel exercise={ex} />}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
