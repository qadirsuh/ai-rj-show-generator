import React, { useEffect, useState } from "react";
import { Mic, AlertTriangle, ChevronDown } from "lucide-react";
import { getTtsSettings, setTtsSettings, subscribeToTtsSettings, TtsSettings, TtsProvider } from "./AudioEngine";
import { RJ_VOICES, RJ_VOICE_GROUPS, findRjVoice } from "../data/rjVoices";

interface ProviderStatus {
  uplift: { configured: boolean };
  elevenlabs: { configured: boolean };
}

const PROVIDERS: Array<{ id: TtsProvider; label: string }> = [
  { id: "uplift", label: "Uplift AI" },
  { id: "elevenlabs", label: "ElevenLabs" },
];

export function VoiceSelector() {
  const [settings, setSettings] = useState<TtsSettings>(getTtsSettings());
  const [status, setStatus] = useState<ProviderStatus | null>(null);

  useEffect(() => subscribeToTtsSettings(setSettings), []);
  useEffect(() => {
    fetch("/api/tts/status")
      .then(r => r.json())
      .then(d => setStatus(d.providers ?? null))
      .catch(() => setStatus(null));
  }, []);

  const selectedVoice = findRjVoice(settings.voice);
  const elevenMissing = settings.provider === "elevenlabs" && status && !status.elevenlabs.configured;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-bold text-slate-400">
        <Mic className="w-3.5 h-3.5 text-cyan-400" />
        RJ Voice
      </span>

      <div role="radiogroup" aria-label="Text-to-speech provider" className="inline-flex p-0.5 rounded-lg bg-slate-950 border border-slate-800">
        {PROVIDERS.map(p => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={settings.provider === p.id}
            onClick={() => setTtsSettings({ provider: p.id })}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
              settings.provider === p.id ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {settings.provider === "elevenlabs" && (
        <label className="relative inline-flex items-center">
          <span className="sr-only">ElevenLabs RJ voice</span>
          <select
            value={settings.voice}
            onChange={e => setTtsSettings({ voice: e.target.value })}
            className="appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            {RJ_VOICE_GROUPS.map(group => (
              <optgroup key={group} label={group}>
                {RJ_VOICES.filter(v => v.group === group).map(v => (
                  <option key={v.key} value={v.key}>
                    {v.name} — {v.style}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
        </label>
      )}

      {settings.provider === "elevenlabs" && selectedVoice && (
        <span className="text-[10px] font-mono text-slate-500 hidden md:inline">{selectedVoice.group}</span>
      )}

      {elevenMissing && (
        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300 bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded-md">
          <AlertTriangle className="w-3 h-3" />
          ElevenLabs API key not set (ELEVENLABS_API_KEY)
        </span>
      )}
    </div>
  );
}
