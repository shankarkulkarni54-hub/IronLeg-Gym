import React, { useState } from 'react';
import { X, KeyRound, Eye, EyeOff, Check, Trash2 } from 'lucide-react';
import { loadLocalGeminiKey, saveLocalGeminiKey } from '../lib/ai';

export default function AISettingsModal({ onClose, onSaved }) {
  const [apiKey, setApiKey] = useState(() => loadLocalGeminiKey());
  const [showKey, setShowKey] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    saveLocalGeminiKey(apiKey);
    if (onSaved) onSaved(Boolean(apiKey.trim()));
    onClose();
  };

  const handleClear = () => {
    setApiKey('');
    saveLocalGeminiKey('');
    if (onSaved) onSaved(false);
  };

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
              <p className="text-xs text-[#8A94A6] mt-0.5">
                Gemini 4 Hydrogen • 3.8 Flash fallback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#090A0D] border border-white/10 flex items-center justify-center text-[#8A94A6] hover:text-[#F5F5F7] cursor-pointer"
            aria-label="Close AI Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#8A94A6] leading-relaxed">
          Save your personal Gemini API key locally in this browser (`localStorage`) to power AI Coach & Camera Scan immediately, or leave empty to route through your deployed <code className="text-[#F5F5F7]">ironleg-ai</code> Supabase Edge Function.
        </p>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#8A94A6] mb-1.5">
              Personal Gemini API Key (Local Only)
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                placeholder="AIzaSy..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#090A0D] border border-white/10 text-sm font-mono-nums text-[#F5F5F7] placeholder-[#8A94A6]/50 focus:outline-none focus:border-[#F97316]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#8A94A6] hover:text-[#F5F5F7] cursor-pointer"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 h-11 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#090A0D] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
            >
              <Check className="w-4 h-4" />
              Save Key
            </button>
            {apiKey && (
              <button
                type="button"
                onClick={handleClear}
                className="w-11 h-11 rounded-full bg-[#090A0D] border border-white/10 text-[#8A94A6] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                title="Clear saved API key"
                aria-label="Clear saved API key"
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
