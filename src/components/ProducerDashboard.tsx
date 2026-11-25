import React, { useState } from "react";
import { 
  Radio, 
  MapPin, 
  UserCheck, 
  Flame, 
  CloudSun, 
  Music, 
  Sparkles, 
  Wand2, 
  RefreshCw,
  Sliders,
  CheckCircle2,
  ChevronDown
} from "lucide-react";
import { GenerateRequestPayload } from "../types";

interface ProducerDashboardProps {
  onGenerate: (payload: GenerateRequestPayload) => void;
  isLoading: boolean;
  initialConfig?: Partial<GenerateRequestPayload>;
  isSidebarMode?: boolean;
}

const PERSONA_PRESETS = [
  "Jax 'Midnight' Sterling - Smooth & Chill",
  "Luna V - High Energy Tech MC",
  "Hype & Energetic Morning Show Host",
  "Witty & Sarcastic Rock DJ",
  "Urban Beats & Culture Host"
];

const PRESETS = [
  {
    name: "FM 100 Karachi (Urdu)",
    tag: "Urdu FM",
    stationName: "FM 100 Pakistan",
    city: "Karachi, Pakistan",
    frequencyOrTagline: "Pakistan's #1 Hit Radio (100.0 FM)",
    rjPersona: "RJ Fareeha - Subha Bakhair Chai & Masti",
    realTimeTopic: "Shahrah-e-Faisal traffic update & Burns Road Sunday Halwa Puri crowd",
    currentWeather: "31°C, Warm sea breeze with bright sunshine",
    musicGenre: "Pakistani Pop, Coke Studio & Classic Hits"
  },
  {
    name: "FM 101 Mast FM Lahore",
    tag: "Urdu FM",
    stationName: "FM 101 Mast FM",
    city: "Lahore, Pakistan",
    frequencyOrTagline: "Lahore Lahore Hai - Non-Stop Music (101.0 FM)",
    rjPersona: "RJ Fareeha & Ali - Dil Dil Lahore Masti",
    realTimeTopic: "Gaddafi Stadium cricket match fever and MM Alam road evening food crowd",
    currentWeather: "28°C, Pleasant evening breeze over Liberty Chowk",
    musicGenre: "Urdu Fusion, Punjabi Pop & Coke Studio"
  },
  {
    name: "FM 91 Islamabad (Indie Drive)",
    tag: "Urdu FM",
    stationName: "FM 91 Islamabad",
    city: "Islamabad / Rawalpindi",
    frequencyOrTagline: "The Voice of the Youth (91.0 FM)",
    rjPersona: "RJ Fareeha - Margalla Sunset Vibes",
    realTimeTopic: "Monal Margalla Hills hiking festival and fresh indie pop tracks",
    currentWeather: "24°C, Crisp mountain air and starry night",
    musicGenre: "Urdu Indie Pop, Acoustic & Lo-Fi Chill"
  }
];

export const ProducerDashboard: React.FC<ProducerDashboardProps> = ({
  onGenerate,
  isLoading,
  initialConfig,
  isSidebarMode = false
}) => {
  const [stationName, setStationName] = useState(initialConfig?.stationName || "FM 100 Pakistan");
  const [city, setCity] = useState(initialConfig?.city || "Karachi, Pakistan");
  const [rjPersona, setRjPersona] = useState(initialConfig?.rjPersona || "RJ Fareeha - Subha Bakhair Chai & Masti");
  const [realTimeTopic, setRealTimeTopic] = useState(
    initialConfig?.realTimeTopic || "Shahrah-e-Faisal traffic update & Burns Road Sunday Halwa Puri crowd"
  );
  const [currentWeather, setCurrentWeather] = useState(
    initialConfig?.currentWeather || "31°C, Warm sea breeze with bright sunshine"
  );
  const [musicGenre, setMusicGenre] = useState(initialConfig?.musicGenre || "Pakistani Pop, Coke Studio & Classic Hits");
  const [frequencyOrTagline, setFrequencyOrTagline] = useState(
    initialConfig?.frequencyOrTagline || "Pakistan's #1 Hit Radio (100.0 FM)"
  );

  const [selectedPresetName, setSelectedPresetName] = useState<string>("FM 100 Karachi (Urdu)");

  // Sync state if initialConfig updates from outside
  React.useEffect(() => {
    if (initialConfig?.stationName) setStationName(initialConfig.stationName);
    if (initialConfig?.city) setCity(initialConfig.city);
    if (initialConfig?.rjPersona) setRjPersona(initialConfig.rjPersona);
    if (initialConfig?.realTimeTopic) setRealTimeTopic(initialConfig.realTimeTopic);
    if (initialConfig?.currentWeather) setCurrentWeather(initialConfig.currentWeather);
    if (initialConfig?.musicGenre) setMusicGenre(initialConfig.musicGenre);
    if (initialConfig?.frequencyOrTagline) setFrequencyOrTagline(initialConfig.frequencyOrTagline);
  }, [initialConfig]);

  const handleApplyPreset = (preset: typeof PRESETS[0]) => {
    setSelectedPresetName(preset.name);
    setStationName(preset.stationName);
    setCity(preset.city);
    setFrequencyOrTagline(preset.frequencyOrTagline);
    setRjPersona(preset.rjPersona);
    setRealTimeTopic(preset.realTimeTopic);
    setCurrentWeather(preset.currentWeather);
    setMusicGenre(preset.musicGenre);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate({
      stationName,
      city,
      rjPersona,
      realTimeTopic,
      currentWeather,
      musicGenre,
      frequencyOrTagline
    });
  };

  return (
    <div id="producer-control-deck" className="bg-[#0f1117] border border-slate-800 rounded-2xl p-5 lg:p-6 flex flex-col gap-5 shadow-2xl">
      {/* Top Bar: Title + Preset Selector */}
      <div className="flex flex-col gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">Broadcast Parameters</h2>
          </div>
          <span className="text-[10px] font-mono text-slate-500">Agent-powered</span>
        </div>

        {/* Quick Station Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap mr-1">
            Presets:
          </span>
          {PRESETS.map((p) => {
            const isSelected = selectedPresetName === p.name;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => handleApplyPreset(p)}
                className={`text-[11px] px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition border ${
                  isSelected
                    ? "bg-blue-600/20 text-blue-400 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]"
                    : "bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className={isSidebarMode ? "flex flex-col gap-3.5" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"}>
          {/* Station Name */}
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold flex items-center justify-between">
              <span>Station Name</span>
            </label>
            <input
              id="input-station-name"
              type="text"
              required
              value={stationName}
              onChange={(e) => setStationName(e.target.value)}
              placeholder="e.g. NEON WAVE 98.7"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-blue-400 font-medium focus:outline-none focus:border-blue-500 placeholder-slate-600 transition"
            />
          </div>

          {/* Broadcast City */}
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              Broadcast City
            </label>
            <input
              id="input-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Seattle, WA"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 placeholder-slate-600 transition"
            />
          </div>

          {/* Station Tagline */}
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              Tagline / Frequency
            </label>
            <input
              id="input-tagline"
              type="text"
              value={frequencyOrTagline}
              onChange={(e) => setFrequencyOrTagline(e.target.value)}
              placeholder="e.g. Seattle's Electronic Heartbeat"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 placeholder-slate-600 transition"
            />
          </div>

          {/* RJ Persona */}
          <div className={`space-y-1 ${isSidebarMode ? "" : "md:col-span-2 lg:col-span-1"}`}>
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              RJ Persona / Character
            </label>
            <input
              id="input-rj-persona"
              type="text"
              required
              value={rjPersona}
              onChange={(e) => setRjPersona(e.target.value)}
              placeholder="e.g. Jax 'Midnight' Sterling - Smooth & Chill"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-purple-300 focus:outline-none focus:border-blue-500 placeholder-slate-600 transition"
            />
          </div>

          {/* Real-Time Topic */}
          <div className={`space-y-1 ${isSidebarMode ? "" : "md:col-span-2 lg:col-span-1"}`}>
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              Real-Time Trending Topic
            </label>
            <textarea
              id="input-topic"
              rows={isSidebarMode ? 3 : 2}
              required
              value={realTimeTopic}
              onChange={(e) => setRealTimeTopic(e.target.value)}
              placeholder="e.g. The new tech hub opening in South Lake Union..."
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 resize-none placeholder-slate-600 transition"
            />
          </div>

          {/* Current Weather */}
          <div className={`space-y-1 ${isSidebarMode ? "" : "md:col-span-2 lg:col-span-1"}`}>
            <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              Current Weather & Traffic
            </label>
            <input
              id="input-weather"
              type="text"
              required
              value={currentWeather}
              onChange={(e) => setCurrentWeather(e.target.value)}
              placeholder="e.g. Partly Cloudy, 64°F"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 placeholder-slate-600 transition"
            />
          </div>
        </div>

        {/* Generate Button */}
        <button
          id="generate-show-block-btn"
          type="submit"
          disabled={isLoading}
          className={`w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-blue-900/20 transition-all uppercase tracking-tight flex items-center justify-center gap-2 text-sm cursor-pointer ${
            isLoading ? "opacity-60 cursor-not-allowed" : "active:scale-[0.99]"
          }`}
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin text-white" />
              <span>Agent is building your show...</span>
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4 text-blue-200" />
              <span>Generate Show Block</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};

