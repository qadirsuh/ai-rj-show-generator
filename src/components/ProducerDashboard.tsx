import React, { useEffect, useRef, useState } from "react";
import { Wand2, Loader2, ChevronDown, CloudSun, Newspaper, Music, Megaphone, ShieldCheck, Mic, Square } from "lucide-react";
import { GenerateRequestPayload } from "../types";
import { VoiceSelector } from "./VoiceSelector";

interface ProducerDashboardProps {
  onGenerate: (payload: GenerateRequestPayload) => void;
  /** Cancels the running agent (only called after the producer confirms). */
  onStop: () => void;
  isLoading: boolean;
  /** Whether a finished show is on screen; it stays if the run is stopped. */
  hasShow?: boolean;
  initialConfig?: Partial<GenerateRequestPayload>;
}

// rjPersona is the show's name / vibe; the host's name and gender come from the selected voice.
const PRESETS = [
  {
    id: "karachi",
    label: "FM 100 Karachi",
    sub: "Pakistani pop & Coke Studio",
    stationName: "FM 100 Pakistan",
    city: "Karachi, Pakistan",
    frequencyOrTagline: "Pakistan's #1 Hit Radio (100.0 FM)",
    rjPersona: "Subha Bakhair — chai & masti morning show",
    musicGenre: "Pakistani Pop, Coke Studio & Classic Hits",
  },
  {
    id: "lahore",
    label: "FM 101 Lahore",
    sub: "Urdu fusion & Punjabi pop",
    stationName: "FM 101 Mast FM",
    city: "Lahore, Pakistan",
    frequencyOrTagline: "Lahore Lahore Hai (101.0 FM)",
    rjPersona: "Dil Dil Lahore — evening masti show",
    musicGenre: "Urdu Fusion, Punjabi Pop & Coke Studio",
  },
  {
    id: "islamabad",
    label: "FM 91 Islamabad",
    sub: "Indie pop & acoustic",
    stationName: "FM 91 Islamabad",
    city: "Islamabad, Pakistan",
    frequencyOrTagline: "The Voice of the Youth (91.0 FM)",
    rjPersona: "Margalla Sunset Vibes — chill drive-time show",
    musicGenre: "Urdu Indie Pop, Acoustic & Lo-Fi Chill",
  },
];

const AGENT_STEPS = [
  { Icon: CloudSun, text: "Checks live weather" },
  { Icon: Newspaper, text: "Finds today's local news" },
  { Icon: Music, text: "Picks songs by rotation rules" },
  { Icon: Megaphone, text: "Schedules booked sponsors" },
  { Icon: Mic, text: "Writes the RJ script in Urdu" },
  { Icon: ShieldCheck, text: "Checks it against station rules" },
];

const inputClass =
  "w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 transition";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function ConfirmStopDialog({ hasShow, onKeepGoing, onStop }: { hasShow: boolean; onKeepGoing: () => void; onStop: () => void }) {
  const keepRef = useRef<HTMLButtonElement>(null);
  const keepGoingRef = useRef(onKeepGoing);
  keepGoingRef.current = onKeepGoing;
  useEffect(() => {
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && keepGoingRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onKeepGoing}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="stop-dialog-title"
        aria-describedby="stop-dialog-body"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl space-y-4"
      >
        <div className="space-y-1.5">
          <h3 id="stop-dialog-title" className="text-base font-semibold text-white">Stop producing this show?</h3>
          <p id="stop-dialog-body" className="text-sm text-slate-400 leading-relaxed">
            The agent stops right away and nothing from this run is kept.
            {hasShow ? " Your current show stays as it is." : ""} You can start again at any time.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            ref={keepRef}
            type="button"
            onClick={onKeepGoing}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-200 border border-slate-700 hover:bg-slate-800 transition"
          >
            Keep producing
          </button>
          <button
            type="button"
            onClick={onStop}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-500 transition"
          >
            Stop
          </button>
        </div>
      </div>
    </div>
  );
}

export const ProducerDashboard: React.FC<ProducerDashboardProps> = ({ onGenerate, onStop, isLoading, hasShow = false, initialConfig }) => {
  const [confirmingStop, setConfirmingStop] = useState(false);
  // The run can also finish while the dialog is open; close it then.
  useEffect(() => {
    if (!isLoading) setConfirmingStop(false);
  }, [isLoading]);
  const [presetId, setPresetId] = useState<string>("karachi");
  const base = PRESETS[0];
  const [stationName, setStationName] = useState(initialConfig?.stationName || base.stationName);
  const [city, setCity] = useState(initialConfig?.city || base.city);
  const [frequencyOrTagline, setFrequencyOrTagline] = useState(initialConfig?.frequencyOrTagline || base.frequencyOrTagline);
  const [rjPersona, setRjPersona] = useState(base.rjPersona);
  const [musicGenre, setMusicGenre] = useState(base.musicGenre);
  const [realTimeTopic, setRealTimeTopic] = useState("");
  const [currentWeather, setCurrentWeather] = useState("");

  const applyPreset = (p: typeof PRESETS[number]) => {
    setPresetId(p.id);
    setStationName(p.stationName);
    setCity(p.city);
    setFrequencyOrTagline(p.frequencyOrTagline);
    setRjPersona(p.rjPersona);
    setMusicGenre(p.musicGenre);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate({ stationName, city, rjPersona, realTimeTopic, currentWeather, musicGenre, frequencyOrTagline });
  };

  return (
    <section id="producer-control-deck" aria-labelledby="plan-heading" className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
      <div className="space-y-1">
        <h2 id="plan-heading" className="text-lg font-semibold text-white">Plan the next show</h2>
        <p className="text-sm text-slate-400 max-w-2xl">
          Pick a station and a host. The agent does the rest — live, end to end.
        </p>
      </div>

      {/* What the agent will do */}
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
        {AGENT_STEPS.map(({ Icon, text }) => (
          <li key={text} className="flex items-center gap-1.5">
            <Icon className="w-3.5 h-3.5 text-cyan-400" />
            {text}
          </li>
        ))}
      </ul>

      {/* Station presets */}
      <div role="radiogroup" aria-label="Station" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {PRESETS.map(p => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => applyPreset(p)}
              className={`text-left rounded-xl border px-4 py-3 transition ${
                active
                  ? "border-blue-500/70 bg-blue-500/10 ring-1 ring-blue-500/40"
                  : "border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-900"
              }`}
            >
              <div className={`text-sm font-semibold ${active ? "text-white" : "text-slate-200"}`}>{p.label}</div>
              <div className="text-xs text-slate-500 mt-0.5">{p.sub}</div>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Station">
            <input id="input-station-name" required value={stationName} onChange={e => setStationName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="City" hint="weather & news come from here">
            <input id="input-city" required value={city} onChange={e => setCity(e.target.value)} className={inputClass} />
          </Field>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs font-medium text-slate-300">
              <span>Host voice</span>
              <span id="voice-engine-label">Voice engine</span>
            </div>
            <VoiceSelector compact />
          </div>
          <Field label="Show theme" hint="optional">
            <input
              id="input-topic"
              value={realTimeTopic}
              onChange={e => setRealTimeTopic(e.target.value)}
              placeholder="e.g. evening commute — the agent finds the news itself"
              className={inputClass}
            />
          </Field>
        </div>

        <details className="group rounded-xl border border-slate-800 bg-slate-950/30 open:bg-slate-950/50">
          <summary className="flex items-center justify-between cursor-pointer list-none px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200">
            More options
            <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 pb-4 pt-1">
            <Field label="Show name & vibe">
              <input id="input-rj-persona" value={rjPersona} onChange={e => setRjPersona(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Tagline / frequency">
              <input id="input-tagline" value={frequencyOrTagline} onChange={e => setFrequencyOrTagline(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Music format">
              <input id="input-genre" value={musicGenre} onChange={e => setMusicGenre(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Weather note" hint="only used if live weather fails">
              <input id="input-weather" value={currentWeather} onChange={e => setCurrentWeather(e.target.value)} placeholder="e.g. 31°C, sea breeze" className={inputClass} />
            </Field>
          </div>
        </details>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            id="generate-show-block-btn"
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-lg shadow-blue-950/50 transition active:scale-[0.99]"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {isLoading ? "Agent is producing your show…" : "Generate show"}
          </button>
          {isLoading && (
            <button
              id="stop-generation-btn"
              type="button"
              onClick={() => setConfirmingStop(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-700 hover:border-red-500/60 hover:bg-red-950/40 text-slate-200 hover:text-red-200 text-sm font-semibold transition"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop
            </button>
          )}
        </div>
      </form>

      {confirmingStop && (
        <ConfirmStopDialog
          hasShow={hasShow}
          onKeepGoing={() => setConfirmingStop(false)}
          onStop={() => {
            setConfirmingStop(false);
            onStop();
          }}
        />
      )}
    </section>
  );
};
