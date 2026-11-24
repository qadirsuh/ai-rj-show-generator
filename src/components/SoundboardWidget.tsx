import React, { useState } from "react";
import { SoundFX } from "./AudioEngine";
import { Radio, Zap, Bell, Disc, Mic, Volume2, Sparkles, Music2 } from "lucide-react";

export const SoundboardWidget: React.FC = () => {
  const [activeFX, setActiveFX] = useState<string | null>(null);

  const triggerFX = (name: string, fn: () => void) => {
    setActiveFX(name);
    fn();
    setTimeout(() => setActiveFX(null), 700);
  };

  const urduFxButtons = [
    {
      id: "rubab",
      label: "Rubab Chime",
      desc: "Eastern Harmonic",
      icon: Sparkles,
      color: "bg-emerald-950/30 border-emerald-800/40 hover:border-emerald-500/60 text-emerald-300",
      action: () => triggerFX("rubab", SoundFX.playRubabChime)
    },
    {
      id: "tabla",
      label: "Tabla Stinger",
      desc: "Dholak Sub Bass",
      icon: Zap,
      color: "bg-amber-950/30 border-amber-800/40 hover:border-amber-500/60 text-amber-300",
      action: () => triggerFX("tabla", SoundFX.playTablaStinger)
    },
    {
      id: "khabar",
      label: "Khabarnama Gong",
      desc: "Urdu News Alert",
      icon: Bell,
      color: "bg-purple-950/30 border-purple-800/40 hover:border-purple-500/60 text-purple-300",
      action: () => triggerFX("khabar", SoundFX.playUrduNewsGong)
    },
    {
      id: "fm100",
      label: "FM 100 Sweeper",
      desc: "Urdu Radio Sweep",
      icon: Radio,
      color: "bg-blue-950/30 border-blue-800/40 hover:border-blue-500/60 text-blue-300",
      action: () => triggerFX("fm100", SoundFX.playFM100Sweeper)
    },
    {
      id: "station-sample",
      label: "Urdu Station Sample",
      desc: "FM 100/101 Jingle",
      icon: Music2,
      color: "bg-indigo-950/40 border-indigo-700/50 hover:border-indigo-400 text-indigo-200",
      action: () => triggerFX("station-sample", SoundFX.playUrduStationJingleSample)
    }
  ];

  const standardFxButtons = [
    {
      id: "sweeper",
      label: "Laser Sweep",
      desc: "FM Whoosh",
      icon: Radio,
      color: "bg-slate-900/90 border-slate-800 hover:border-blue-500/50 text-slate-200",
      action: () => triggerFX("sweeper", SoundFX.playSweeper)
    },
    {
      id: "spinback",
      label: "Vinyl Brake",
      desc: "Drop & Rewind",
      icon: Disc,
      color: "bg-slate-900/90 border-slate-800 hover:border-blue-500/50 text-slate-200",
      action: () => triggerFX("spinback", SoundFX.playVinylSpinback)
    },
    {
      id: "mic",
      label: "Mic Beep",
      desc: "Talkback",
      icon: Mic,
      color: "bg-slate-900/90 border-slate-800 hover:border-blue-500/50 text-slate-200",
      action: () => triggerFX("mic", SoundFX.playMicClick)
    }
  ];

  return (
    <div id="soundboard-widget" className="bg-[#0f1117] border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3">
      <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs font-bold uppercase tracking-widest text-slate-300">Urdu & Broadcast Studio Cart Wall</h4>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-700/50 text-emerald-400 font-mono">
            Urdu Sounds Ready
          </span>
        </div>
      </div>

      {/* Urdu Radio SFX Group */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <span>اردو ریڈیو ساؤنڈز (Urdu FM Cues & Jingles)</span>
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {urduFxButtons.map((fx) => {
            const Icon = fx.icon;
            const isTriggered = activeFX === fx.id;
            return (
              <button
                key={fx.id}
                id={`fx-btn-${fx.id}`}
                onClick={fx.action}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all duration-150 active:scale-95 text-center ${
                  fx.color
                } ${isTriggered ? "ring-2 ring-emerald-500 border-emerald-500 bg-emerald-600/30 scale-105" : ""}`}
              >
                <Icon className={`w-4 h-4 mb-1 ${isTriggered ? "animate-bounce text-white" : ""}`} />
                <span className="text-xs font-bold leading-tight">{fx.label}</span>
                <span className="text-[9px] opacity-75 leading-tight mt-0.5 font-mono">{fx.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Standard Broadcast SFX */}
      <div className="space-y-1.5 pt-1 border-t border-slate-800/50">
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          Standard Cart Triggers
        </span>
        <div className="grid grid-cols-3 gap-2">
          {standardFxButtons.map((fx) => {
            const Icon = fx.icon;
            const isTriggered = activeFX === fx.id;
            return (
              <button
                key={fx.id}
                id={`fx-btn-${fx.id}`}
                onClick={fx.action}
                className={`flex flex-col items-center justify-center p-2 rounded-xl border transition-all duration-150 active:scale-95 text-center ${
                  fx.color
                } ${isTriggered ? "ring-2 ring-blue-500 border-blue-500 bg-blue-600/20" : ""}`}
              >
                <Icon className={`w-3.5 h-3.5 mb-0.5 text-blue-400 ${isTriggered ? "animate-bounce" : ""}`} />
                <span className="text-[11px] font-bold leading-tight">{fx.label}</span>
                <span className="text-[9px] text-slate-500 leading-tight mt-0.5 font-mono">{fx.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};


