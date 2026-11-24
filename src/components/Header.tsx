import React, { useEffect, useState } from "react";
import { Radio, Sparkles, Volume2, Clock } from "lucide-react";

interface HeaderProps {
  onAir: boolean;
  setOnAir: (val: boolean) => void;
  stationName: string;
  frequency: string;
  totalDurationSeconds?: number;
}

export const Header: React.FC<HeaderProps> = ({
  onAir,
  setOnAir,
  stationName,
  frequency
}) => {
  const [timeString, setTimeString] = useState<string>("" );

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString("en-US", {
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header id="studio-header" className="sticky top-0 z-40 bg-[#0f1117] border-b border-slate-800 px-4 lg:px-8 py-3.5 shadow-xl">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Brand & Studio Station Identity */}
        <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-start">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center animate-pulse shadow-lg shadow-red-600/30">
              <div className="w-3 h-3 rounded-full bg-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white uppercase font-sans">
                  AI STUDIO <span className="text-red-500">LIVE</span>
                </h1>
                <span className="text-[10px] font-mono font-bold bg-blue-950/80 text-blue-400 border border-blue-800/60 px-2 py-0.5 rounded uppercase tracking-wider">
                  15-Min Block
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                {stationName || "104.7 Pulse FM"} <span className="text-slate-600">•</span> <span className="text-blue-400">{frequency || "Live Transmission"}</span>
              </p>
            </div>
          </div>

          {/* Glowing ON AIR Tally Sign */}
          <button
            id="on-air-tally-toggle"
            onClick={() => setOnAir(!onAir)}
            title="Toggle On-Air Studio Mode"
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg border font-black text-xs tracking-wider uppercase transition-all duration-200 ${
              onAir
                ? "bg-red-950/80 text-red-400 border-red-600/80 shadow-[0_0_15px_rgba(239,68,68,0.4)]"
                : "bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${onAir ? "bg-red-500 shadow-[0_0_8px_#ef4444] animate-ping" : "bg-slate-600"}`} />
            <span>{onAir ? "ON AIR" : "OFF AIR"}</span>
          </button>
        </div>

        {/* Center/Right: Studio Clock & Status */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
          {/* Status Badge */}
          <div className="hidden sm:flex items-center px-3.5 py-1 rounded-full border border-green-500/30 bg-green-500/10 text-green-400 text-xs font-mono uppercase tracking-widest">
            Status: {onAir ? "Broadcasting" : "Ready"}
          </div>

          {/* Master UTC Clock */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-700 bg-slate-800/80 text-slate-400 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            <span>{timeString} UTC</span>
          </div>
        </div>
      </div>
    </header>
  );
};

