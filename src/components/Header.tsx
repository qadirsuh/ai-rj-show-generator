import React, { useEffect, useState } from "react";
import { Radio, Sparkles, Clock } from "lucide-react";

interface HeaderProps {
  onAir: boolean;
  setOnAir: (val: boolean) => void;
  stationName: string;
  frequency: string;
  totalDurationSeconds?: number;
}

const pktTime = () =>
  new Date().toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Karachi",
  });

export const Header: React.FC<HeaderProps> = ({ onAir, setOnAir, stationName, frequency }) => {
  const [timeString, setTimeString] = useState<string>(pktTime());

  useEffect(() => {
    const timer = setInterval(() => setTimeString(pktTime()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header id="studio-header" className="sm:sticky sm:top-0 z-40 bg-[#0f1117]/95 backdrop-blur border-b border-slate-800 px-4 lg:px-8 py-3">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Product identity */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-900/40">
            <Radio className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="flex items-baseline gap-2 text-lg font-bold tracking-tight text-white leading-tight">
              Awaaz.fm
              <span lang="ur" dir="rtl" className="text-base font-semibold text-cyan-400">آواز</span>
            </h1>
            <p className="text-xs text-slate-400 truncate">Pakistan's first AI-run FM show Generator — in natural Urdu</p>
          </div>
        </div>

        {/* Station + live status */}
        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          <div className="text-xs font-mono text-slate-300 truncate max-w-[16rem]" title={`${stationName} · ${frequency}`}>
            {stationName || "FM 100 Pakistan"}
            {frequency && <span className="hidden sm:inline text-slate-500"> · {frequency}</span>}
          </div>

          <button
            id="on-air-tally-toggle"
            type="button"
            onClick={() => setOnAir(!onAir)}
            aria-pressed={onAir}
            title="Toggle on-air mode"
            className={`flex items-center gap-2 px-3 py-1 rounded-full border font-bold text-[11px] tracking-wider uppercase transition ${
              onAir
                ? "bg-red-950/70 text-red-300 border-red-600/70 shadow-[0_0_12px_rgba(239,68,68,0.35)]"
                : "bg-slate-900 text-slate-500 border-slate-700 hover:text-slate-300"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${onAir ? "bg-red-500 animate-pulse" : "bg-slate-600"}`} />
            {onAir ? "On Air" : "Off Air"}
          </button>

          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-700 bg-slate-800/70 text-slate-300 text-[11px] font-mono" title="Pakistan Standard Time">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            {timeString} PKT
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-blue-800/60 bg-blue-950/50 text-blue-300 text-[11px] font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            Built with Gemini
          </div>
        </div>
      </div>
    </header>
  );
};
