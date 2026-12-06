import React, { useState } from 'react';
import { X, KeyRound, Eye, EyeOff, Check, Trash2 } from 'lucide-react';
import {
  loadLocalGeminiKey,
  saveLocalGeminiKey,
  loadLocalGroqKey,
  saveLocalGroqKey,
  loadLocalOpenRouterKey,
  saveLocalOpenRouterKey,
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
    if (onSaved) onSaved(false);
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
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#F2FBF7] leading-none">
                AI Settings
              </h2>
              <p className="text-xs text-[#86A89E] mt-0.5">
                8s failover: Gemini → Groq → OpenRouter
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#091514] border border-white/10 flex items-center justify-center text-[#86A89E] hover:text-[#F2FBF7] cursor-pointer"
            aria-label="Close AI Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#86A89E] leading-relaxed">
          Keys are saved locally in this browser (<code className="text-[#F2FBF7]">localStorage</code>). If Gemini is slow or rate-limited, IronLeg automatically fails over to your backup keys.
        </p>

        <form onSubmit={handleSave} className="space-y-3">
          {keyFields.map((field) => {
            const visible = showVisible[field.id];
            return (
              <div key={field.id}>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#86A89E] mb-1.5">
                  {field.label}
                </label>
                <div className="relative">
                  <input
                    type={visible ? 'text' : 'password'}
                    placeholder={field.placeholder}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#091514] border border-white/10 text-sm font-mono-nums text-[#F2FBF7] placeholder-[#86A89E]/50 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowVisible((prev) => ({ ...prev, [field.id]: !prev[field.id] }))
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#86A89E] hover:text-[#F2FBF7] cursor-pointer"
                    aria-label={visible ? `Hide ${field.label}` : `Show ${field.label}`}
                  >
                    {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            );
          })}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 h-11 rounded-full bg-[#F97316] hover:bg-[#FB923C] text-[#091514] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
            >
              <Check className="w-4 h-4" />
              Save Keys
            </button>
            {hasAnyKey && (
              <button
                type="button"
                onClick={handleClear}
                className="w-11 h-11 rounded-full bg-[#091514] border border-white/10 text-[#86A89E] hover:text-rose-400 flex items-center justify-center cursor-pointer"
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
