import React, { useState } from 'react';
import { X, KeyRound, Eye, EyeOff, Check, Trash2, Loader2, Activity } from 'lucide-react';
import {
  loadLocalGeminiKey,
  saveLocalGeminiKey,
  loadLocalGroqKey,
  saveLocalGroqKey,
  loadLocalOpenRouterKey,
  saveLocalOpenRouterKey,
  testGeminiKey,
} from '../lib/ai';

export default function AISettingsModal({ onClose, onSaved }) {
  const [geminiKey, setGeminiKey] = useState(() => loadLocalGeminiKey());
  const [groqKey, setGroqKey] = useState(() => loadLocalGroqKey());
  const [openRouterKey, setOpenRouterKey] = useState(() => loadLocalOpenRouterKey());
  const [showVisible, setShowVisible] = useState({
    gemini: false,
    groq: false,
    openrouter: false,
  });
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState(null);
  const [testError, setTestError] = useState('');

  const hasAnyKey = Boolean(
    geminiKey.trim() || groqKey.trim() || openRouterKey.trim()
  );

  const handleSave = (e) => {
    e.preventDefault();
    saveLocalGeminiKey(geminiKey);
    saveLocalGroqKey(groqKey);
    saveLocalOpenRouterKey(openRouterKey);
    if (onSaved) onSaved(hasAnyKey);
    onClose();
  };

  const handleClear = () => {
    setGeminiKey('');
    setGroqKey('');
    setOpenRouterKey('');
    saveLocalGeminiKey('');
    saveLocalGroqKey('');
    saveLocalOpenRouterKey('');
    setTestResults(null);
    setTestError('');
    if (onSaved) onSaved(false);
  };

  const handleTestGemini = async () => {
    const trimmed = geminiKey.trim();
    if (!trimmed) {
      setTestError('Paste a Gemini API key above before testing.');
      setTestResults(null);
      return;
    }
    // Persist trimmed key right away so subsequent Coach/Scan calls use the exact tested key
    saveLocalGeminiKey(trimmed);
    setGeminiKey(trimmed);
    if (onSaved) onSaved(true);

    setTesting(true);
    setTestError('');
    setTestResults(null);
    try {
      const results = await testGeminiKey(trimmed);
      setTestResults(results);
    } catch (err) {
      setTestError(err?.message || 'Could not test Gemini API key.');
    } finally {
      setTesting(false);
    }
  };

  const keyFields = [
    {
      id: 'gemini',
      label: 'Gemini API Key (Primary)',
      placeholder: 'AIzaSy...',
      value: geminiKey,
      onChange: setGeminiKey,
    },
    {
      id: 'groq',
      label: 'Groq API Key (Optional Backup)',
      placeholder: 'gsk_...',
      value: groqKey,
      onChange: setGroqKey,
    },
    {
      id: 'openrouter',
      label: 'OpenRouter API Key (Optional Backup)',
      placeholder: 'sk-or-...',
      value: openRouterKey,
      onChange: setOpenRouterKey,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md surface-card rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-[#F97316]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F5F5F7] leading-none">
                AI Settings
              </h2>
              <p className="text-xs text-[#949BA8] mt-0.5">
                15s failover: Gemini → Groq → OpenRouter
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#090A0D] border border-white/10 flex items-center justify-center text-[#949BA8] hover:text-[#F5F5F7] cursor-pointer"
            aria-label="Close AI Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#949BA8] leading-relaxed">
          Keys are saved locally in this browser (<code className="text-[#F5F5F7]">localStorage</code>). If Gemini is slow or rate-limited, IronLeg automatically fails over to your backup keys.
        </p>

        <form onSubmit={handleSave} className="space-y-3">
          {keyFields.map((field) => {
            const visible = showVisible[field.id];
            return (
              <div key={field.id}>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8] mb-1.5">
                  {field.label}
                </label>
                <div className="relative">
                  <input
                    type={visible ? 'text' : 'password'}
                    placeholder={field.placeholder}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#090A0D] border border-white/10 text-sm font-mono-nums text-[#F5F5F7] placeholder-[#949BA8]/50 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowVisible((prev) => ({ ...prev, [field.id]: !prev[field.id] }))
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#949BA8] hover:text-[#F5F5F7] cursor-pointer"
                    aria-label={visible ? `Hide ${field.label}` : `Show ${field.label}`}
                  >
                    {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {field.id === 'gemini' && (
                  <div className="mt-2 space-y-2">
                    <button
                      type="button"
                      onClick={handleTestGemini}
                      disabled={testing || !geminiKey.trim()}
                      className="w-full h-9 rounded-xl bg-[#090A0D] border border-orange-500/35 hover:border-[#F97316] text-orange-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      {testing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                          Testing Gemini Key...
                        </>
                      ) : (
                        <>
                          <Activity className="w-3.5 h-3.5 text-[#F97316]" />
                          Test Gemini Key
                        </>
                      )}
                    </button>

                    {testError && (
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 break-words">
                        {testError}
                      </div>
                    )}

                    {testResults && (
                      <div className="p-2.5 rounded-xl bg-[#090A0D] border border-white/10 space-y-1.5">
                        {testResults.map((r) => (
                          <div
                            key={r.model}
                            className="flex items-start justify-between gap-2 text-[11px]"
                          >
                            <span className="font-mono-nums font-bold text-[#F5F5F7] shrink-0">
                              {r.model}
                            </span>
                            <span
                              className={`text-right break-words font-mono-nums ${
                                r.ok ? 'text-emerald-300 font-bold' : 'text-rose-300'
                              }`}
                            >
                              {r.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 h-11 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
            >
              <Check className="w-4 h-4" />
              Save Keys
            </button>
            {hasAnyKey && (
              <button
                type="button"
                onClick={handleClear}
                className="w-11 h-11 rounded-full bg-[#090A0D] border border-white/10 text-[#949BA8] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                title="Clear all saved API keys"
                aria-label="Clear all saved API keys"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
