import React, { useRef, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  FileUp,
  Loader2,
  Sparkles,
  Pencil,
  Trash2,
  Check,
  X,
  FileText,
} from 'lucide-react';
import { callIronLegAI, compressImageToBase64, fileToBase64 } from '../lib/ai';
import { generateId } from '../utils/workoutMath';

export default function IntelTab({
  healthIntel,
  onUpdateHealthIntel,
  onOpenAISettings,
}) {
  const notes = Array.isArray(healthIntel?.notes) ? healthIntel.notes : [];
  const constraintsActive = healthIntel?.constraintsActive !== false;

  const [constraintsDraft, setConstraintsDraft] = useState(
    healthIntel?.constraintsText || ''
  );
  const [constraintsSaved, setConstraintsSaved] = useState(false);

  // Sync draft when remote intel updates externally
  React.useEffect(() => {
    setConstraintsDraft(healthIntel?.constraintsText || '');
  }, [healthIntel?.constraintsText]);

  // Add / Edit Health Note form state
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTimeframe, setNoteTimeframe] = useState('');
  const [noteDetail, setNoteDetail] = useState('');

  // Multimodal Report / Scan Extraction state
  const fileInputRef = useRef(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extractStatus, setExtractStatus] = useState('');
  const [normalizingNoteIds, setNormalizingNoteIds] = useState({});
  const [normalizingConstraints, setNormalizingConstraints] = useState(false);

  const latestIntelRef = useRef(healthIntel);
  React.useEffect(() => {
    latestIntelRef.current = healthIntel;
  }, [healthIntel]);

  const autoNormalizedRef = useRef(new Set());
  React.useEffect(() => {
    for (const n of notes) {
      if (!n?.id || n.aiRule || autoNormalizedRef.current.has(n.id)) continue;
      autoNormalizedRef.current.add(n.id);
      normalizeNoteInBackground(n);
    }
  }, [notes]);

  const commitIntel = (patch) => {
    const next = {
      ...latestIntelRef.current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    latestIntelRef.current = next;
    onUpdateHealthIntel(next);
  };

  const normalizeNoteInBackground = async (note) => {
    setNormalizingNoteIds((prev) => ({ ...prev, [note.id]: true }));
    try {
      const res = await callIronLegAI({
        action: 'normalize_intel',
        kind: 'note',
        title: note.title,
        timeframe: note.timeframe,
        detail: note.detail,
      });
      const aiRule = String(res?.normalizedRule || '').trim();
      const correctedTitle = String(res?.correctedTitle || '').trim();
      const correctedTimeframe = String(res?.correctedTimeframe || '').trim();
      const correctedDetail = String(res?.correctedDetail || '').trim();
      if (!aiRule && !correctedTitle && !correctedDetail) return;
      const currentNotes = Array.isArray(latestIntelRef.current?.notes)
        ? latestIntelRef.current.notes
        : [];
      commitIntel({
        notes: currentNotes.map((n) =>
          n.id === note.id
            ? {
                ...n,
                title: correctedTitle || n.title,
                timeframe: correctedTimeframe || n.timeframe,
                detail: correctedDetail || n.detail,
                aiRule: aiRule || n.aiRule,
                updatedAt: new Date().toISOString(),
              }
            : n
        ),
      });
    } catch {
      // Fail gracefully without blocking raw note storage
    } finally {
      setNormalizingNoteIds((prev) => {
        const next = { ...prev };
        delete next[note.id];
        return next;
      });
    }
  };

  const normalizeConstraintsInBackground = async (rawText) => {
    if (!rawText) {
      commitIntel({ normalizedConstraints: '' });
      return;
    }
    setNormalizingConstraints(true);
    try {
      const res = await callIronLegAI({
        action: 'normalize_intel',
        kind: 'constraints',
        rawText,
      });
      const normalized = String(res?.normalizedRule || '').trim();
      const correctedText = String(res?.correctedDetail || '').trim();
      if (normalized || correctedText) {
        if (correctedText) setConstraintsDraft(correctedText);
        commitIntel({
          ...(correctedText ? { constraintsText: correctedText } : {}),
          ...(normalized ? { normalizedConstraints: normalized } : {}),
        });
      }
    } catch {
      // Fail gracefully without blocking raw text storage
    } finally {
      setNormalizingConstraints(false);
    }
  };

  const resetNoteForm = () => {
    setShowNoteForm(false);
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteTimeframe('');
    setNoteDetail('');
  };

  const handleSaveNote = (e) => {
    e.preventDefault();
    const title = noteTitle.trim();
    const detail = noteDetail.trim();
    if (!title && !detail) return;
    const nowIso = new Date().toISOString();

    if (editingNoteId) {
      let updatedTarget = null;
      const nextNotes = notes.map((n) => {
        if (n.id !== editingNoteId) return n;
        updatedTarget = {
          ...n,
          title: title || 'Health Precaution',
          timeframe: noteTimeframe.trim(),
          detail,
          aiRule: '',
          updatedAt: nowIso,
        };
        return updatedTarget;
      });
      commitIntel({ notes: nextNotes });
      if (updatedTarget) normalizeNoteInBackground(updatedTarget);
    } else {
      const newNote = {
        id: generateId(),
        title: title || 'Health Precaution',
        timeframe: noteTimeframe.trim(),
        detail,
        aiRule: '',
        active: true,
        source: 'manual',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitIntel({ notes: [newNote, ...notes] });
      normalizeNoteInBackground(newNote);
    }
    resetNoteForm();
  };

  const handleEditNote = (note) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title || '');
    setNoteTimeframe(note.timeframe || '');
    setNoteDetail(note.detail || '');
    setShowNoteForm(true);
  };

  const handleToggleNote = (id) => {
    const nextNotes = notes.map((n) =>
      n.id === id
        ? { ...n, active: !n.active, updatedAt: new Date().toISOString() }
        : n
    );
    commitIntel({ notes: nextNotes });
  };

  const handleDeleteNote = (id) => {
    commitIntel({ notes: notes.filter((n) => n.id !== id) });
  };

  const handleSaveConstraints = () => {
    const trimmed = constraintsDraft.trim();
    commitIntel({ constraintsText: trimmed });
    setConstraintsSaved(true);
    setTimeout(() => setConstraintsSaved(false), 1800);
    normalizeConstraintsInBackground(trimmed);
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExtracting(true);
    setExtractError('');
    setExtractStatus('');

    try {
      const isImage = file.type.startsWith('image/');
      const { base64, mimeType } = isImage
        ? await compressImageToBase64(file, 1200, 0.85)
        : await fileToBase64(file);

      const res = await callIronLegAI({
        action: 'extract_intel',
        fileBase64: base64,
        mimeType,
        fileName: file.name,
      });

      const extractedText = String(res?.constraintsSummary || '').trim();
      const suggested = Array.isArray(res?.suggestedNotes) ? res.suggestedNotes : [];

      const mergedConstraints = extractedText
        ? constraintsDraft.trim()
          ? `${constraintsDraft.trim()}\n\n[${file.name}]\n${extractedText}`
          : extractedText
        : constraintsDraft.trim();

      const nowIso = new Date().toISOString();
      const existingTitles = new Set(
        notes.map((n) => (n.title || '').trim().toLowerCase())
      );
      const newExtractedNotes = [];
      for (const s of suggested) {
        const sTitle = String(s?.title || '').trim();
        const sDetail = String(s?.detail || '').trim();
        if (!sTitle || !sDetail || existingTitles.has(sTitle.toLowerCase())) continue;
        existingTitles.add(sTitle.toLowerCase());
        newExtractedNotes.push({
          id: generateId(),
          title: sTitle,
          timeframe: String(s?.timeframe || '').trim(),
          detail: sDetail,
          active: true,
          source: 'report',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      setConstraintsDraft(mergedConstraints);
      commitIntel({
        constraintsText: mergedConstraints,
        constraintsActive: true,
        notes: [...newExtractedNotes, ...notes],
      });
      setExtractStatus(
        `Extracted precautions from ${file.name}${res?.modelUsed ? ` via ${res.modelUsed}` : ''}.`
      );
    } catch (err) {
      setExtractError(err?.message || 'Could not extract precautions from file.');
    } finally {
      setExtracting(false);
    }
  };

  const activeNoteCount = notes.filter((n) => n.active !== false).length;

  return (
    <div className="max-w-xl mx-auto px-4 pt-3 pb-36 space-y-3">
      {/* Header Banner */}
      <section className="surface-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-[#F97316]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold uppercase tracking-wide text-[#F2FBF7] leading-none">
                Personal Intelligence
              </h2>
              <p className="text-[11px] text-[#86A89E] mt-0.5 truncate">
                {activeNoteCount} active note{activeNoteCount === 1 ? '' : 's'} • Wired to AI Coach
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (showNoteForm && !editingNoteId) {
                resetNoteForm();
              } else {
                setEditingNoteId(null);
                setNoteTitle('');
                setNoteTimeframe('');
                setNoteDetail('');
                setShowNoteForm(true);
              }
            }}
            className="h-9 px-3 rounded-full bg-[#10B981] hover:bg-[#34D399] text-[#061210] font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Add Note
          </button>
        </div>
      </section>

      {/* Add / Edit Health Note Form */}
      {showNoteForm && (
        <form
          onSubmit={handleSaveNote}
          className="surface-elevated animate-panel-enter rounded-2xl p-3.5 space-y-2.5 border border-orange-500/35"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
              {editingNoteId ? 'Edit Health Note' : 'New Health / Injury Note'}
            </span>
            <button
              type="button"
              onClick={resetNoteForm}
              className="w-7 h-7 rounded-full bg-[#091514] text-[#86A89E] hover:text-[#F2FBF7] flex items-center justify-center cursor-pointer"
              aria-label="Close note form"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Condition (e.g. Disc bulge history)"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#091514] border border-white/10 text-xs text-[#F2FBF7] placeholder-[#86A89E]/55 focus:outline-none focus:border-[#F97316]"
            />
            <input
              type="text"
              placeholder="Timeline (e.g. 3 months ago)"
              value={noteTimeframe}
              onChange={(e) => setNoteTimeframe(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#091514] border border-white/10 text-xs text-[#F2FBF7] placeholder-[#86A89E]/55 focus:outline-none focus:border-[#F97316]"
            />
          </div>

          <textarea
            rows={2}
            required
            placeholder="Training precaution (e.g. Avoid heavy axial spinal compression like deadlifts & back squats)"
            value={noteDetail}
            onChange={(e) => setNoteDetail(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#091514] border border-white/10 text-xs text-[#F2FBF7] placeholder-[#86A89E]/55 focus:outline-none focus:border-[#F97316] resize-none"
          />

          <button
            type="submit"
            className="w-full h-10 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#091514] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <Check className="w-4 h-4" />
            {editingNoteId ? 'Update Note' : 'Save Health Note'}
          </button>
        </form>
      )}

      {/* Medical Report / Scan Uploader */}
      <section className="surface-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#F2FBF7]">
              Medical Report / Scan Uploader
            </h3>
            <p className="text-[11px] text-[#86A89E] mt-0.5">
              Upload a discharge summary, MRI/physio report, or scan (PDF or Photo)
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleFileSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={extracting}
            className="h-9 px-3 rounded-xl bg-[#152C29] border border-orange-500/35 hover:border-[#F97316] text-orange-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-55"
          >
            {extracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                Extracting...
              </>
            ) : (
              <>
                <FileUp className="w-3.5 h-3.5 text-[#F97316]" />
                Upload Report
              </>
            )}
          </button>
        </div>

        {extractStatus && (
          <div className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{extractStatus}</span>
          </div>
        )}

        {extractError && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
            <span className="break-words">{extractError}</span>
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
      </section>

      {/* Editable Active Constraints Box */}
      <section className="surface-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileText className="w-4 h-4 text-[#F97316] shrink-0" />
            <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#F2FBF7] truncate">
              AI Training Precautions & Contraindications
            </h3>
          </div>
          <button
            type="button"
            onClick={() => commitIntel({ constraintsActive: !constraintsActive })}
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
              constraintsActive
                ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300'
                : 'bg-[#091514] border border-white/10 text-[#86A89E]'
            }`}
          >
            {constraintsActive ? 'Active' : 'Paused'}
          </button>
        </div>

        <textarea
          rows={4}
          value={constraintsDraft}
          onChange={(e) => setConstraintsDraft(e.target.value)}
          placeholder="Add or edit overarching gym precautions here (or upload a medical report above to auto-fill)..."
          className="w-full px-3 py-2.5 rounded-xl bg-[#091514] border border-white/10 text-xs text-[#F2FBF7] placeholder-[#86A89E]/55 focus:outline-none focus:border-[#F97316] leading-relaxed"
        />

        <div className="flex items-center justify-between gap-2">
          {normalizingConstraints ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#F97316]">
              <Loader2 className="w-3 h-3 animate-spin" />
              Interpreting precautions...
            </span>
          ) : (
            <span className="text-[10px] text-[#86A89E]">
              Casual phrasing & typos are auto-interpreted for Coach
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveConstraints}
            className="h-9 px-4 rounded-full bg-[#152C29] border border-white/12 hover:border-[#10B981] text-xs font-bold text-[#F2FBF7] flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition-colors"
          >
            <Check className="w-3.5 h-3.5 text-[#10B981]" />
            {constraintsSaved ? 'Saved!' : 'Save Guidelines'}
          </button>
        </div>

        {healthIntel?.normalizedConstraints && (
          <div className="p-2.5 rounded-xl bg-[#091514] border border-emerald-500/25 space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Sparkles className="w-3 h-3" />
              AI Interpreted Rule
            </div>
            <p className="text-[11px] text-[#F2FBF7]/90 leading-snug">
              {healthIntel.normalizedConstraints}
            </p>
          </div>
        )}
      </section>

      {/* Health / Injury Notes List */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#86A89E]">
            Saved Health & Injury Notes
          </h3>
          <span className="font-mono-nums text-[11px] text-[#86A89E]">
            {notes.length} note{notes.length === 1 ? '' : 's'}
          </span>
        </div>

        {notes.length === 0 ? (
          <div className="border border-dashed border-white/10 rounded-2xl p-6 text-center space-y-1.5">
            <ShieldAlert className="w-8 h-8 text-[#86A89E] mx-auto" />
            <p className="text-xs font-bold text-[#F2FBF7]">No health notes added yet</p>
            <p className="text-[11px] text-[#86A89E]">
              Tap “+ Add Note” or upload a report so AI Coach respects your recovery & joint safety.
            </p>
          </div>
        ) : (
          notes.map((note) => {
            const isActive = note.active !== false;
            return (
              <div
                key={note.id}
                className={`surface-card rounded-2xl p-3.5 space-y-2 border transition-opacity ${
                  isActive ? 'border-white/[0.1]' : 'opacity-60 border-white/[0.05]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-[#F2FBF7]">
                        {note.title}
                      </span>
                      {note.timeframe && (
                        <span className="px-2 py-0.5 rounded-full bg-[#091514] border border-white/10 text-[10px] font-semibold text-[#86A89E]">
                          {note.timeframe}
                        </span>
                      )}
                      {note.source === 'report' && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[9px] font-bold uppercase">
                          Report
                        </span>
                      )}
                    </div>
                    {note.detail && (
                      <p className="text-xs text-[#86A89E] mt-1 leading-snug">
                        {note.detail}
                      </p>
                    )}
                    {normalizingNoteIds[note.id] ? (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] text-[#F97316]">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Interpreting AI rule...
                      </div>
                    ) : (
                      note.aiRule && (
                        <div className="mt-2 p-2 rounded-xl bg-[#091514] border border-emerald-500/25">
                          <div className="flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-300">
                            <Sparkles className="w-2.5 h-2.5" />
                            AI Rule
                          </div>
                          <p className="text-[11px] text-[#F2FBF7]/90 mt-0.5 leading-snug">
                            {note.aiRule}
                          </p>
                        </div>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleNote(note.id)}
                      className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300'
                          : 'bg-[#091514] border border-white/10 text-[#86A89E]'
                      }`}
                    >
                      {isActive ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditNote(note)}
                      aria-label={`Edit ${note.title}`}
                      className="w-8 h-8 rounded-xl bg-[#091514] border border-white/10 text-[#86A89E] hover:text-[#F2FBF7] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label={`Delete ${note.title}`}
                      className="w-8 h-8 rounded-xl bg-[#091514] border border-white/10 text-[#86A89E] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
