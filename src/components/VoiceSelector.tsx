import React, { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { getTtsSettings, setTtsSettings, subscribeToTtsSettings, TtsSettings, TtsProvider } from "./AudioEngine";
import { RJ_VOICES, RJ_VOICE_GROUPS, UPLIFT_HOST } from "../data/rjVoices";

interface ProviderStatus {
  uplift: { configured: boolean };
  elevenlabs: { configured: boolean };
}

const PROVIDERS: Array<{ id: TtsProvider; label: string }> = [
  { id: "elevenlabs", label: "ElevenLabs" },
  { id: "uplift", label: "Uplift" },
];

/** Host voice picker: the selected voice also decides the host name + gender the agent writes for. */
export function VoiceSelector({ compact = false }: { compact?: boolean }) {
  const [settings, setSettings] = useState<TtsSettings>(getTtsSettings());
  const [status, setStatus] = useState<ProviderStatus | null>(null);

  useEffect(() => subscribeToTtsSettings(setSettings), []);
  useEffect(() => {
    fetch("/api/tts/status")
      .then(r => r.json())
      .then(d => setStatus(d.providers ?? null))
      .catch(() => setStatus(null));
  }, []);

  const elevenMissing = settings.provider === "elevenlabs" && status && !status.elevenlabs.configured;

  return (
    <div className={compact ? "space-y-1.5" : "flex flex-wrap items-center gap-2"}>
      <div className="flex items-stretch gap-2">
        {settings.provider === "elevenlabs" ? (
          <div className="relative flex-1 min-w-0">
            <select
              aria-label="Host voice"
              value={settings.voice}
              onChange={e => setTtsSettings({ voice: e.target.value })}
              className="w-full appearance-none bg-slate-950 border border-slate-800 rounded-lg pl-3 pr-9 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 cursor-pointer transition"
            >
              {RJ_VOICE_GROUPS.map(group => (
                <optgroup key={group} label={group}>
                  {RJ_VOICES.filter(v => v.group === group).map(v => (
                    <option key={v.key} value={v.key}>
                      {v.name} · {v.style}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        ) : (
          <div className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 truncate">
            {UPLIFT_HOST.name} · Uplift Urdu voice
          </div>
        )}

        <div role="radiogroup" aria-label="Voice provider" className="inline-flex shrink-0 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
          {PROVIDERS.map(p => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={settings.provider === p.id}
              onClick={() => setTtsSettings({ provider: p.id })}
              className={`px-2.5 rounded-md text-xs font-medium transition ${
                settings.provider === p.id ? "bg-slate-700 text-white" : "text-slate-500 hover:text-slate-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {elevenMissing && (
        <p className="flex items-center gap-1.5 text-[11px] text-amber-300">
          <AlertTriangle className="w-3 h-3" />
          ElevenLabs key missing — set ELEVENLABS_API_KEY in .env
        </p>
      )}
    </div>
  );
}
