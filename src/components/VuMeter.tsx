import React, { useEffect, useState } from "react";

interface VuMeterProps {
  isActive: boolean;
  channelName?: string;
}

export const VuMeter: React.FC<VuMeterProps> = ({ isActive, channelName = "PGM OUT" }) => {
  const [levels, setLevels] = useState<{ left: number; right: number }>({ left: 15, right: 12 });

  useEffect(() => {
    if (!isActive) {
      setLevels({ left: 5, right: 4 });
      return;
    }

    const interval = setInterval(() => {
      const base = 50 + Math.random() * 42;
      const jitter = (Math.random() - 0.5) * 16;
      setLevels({
        left: Math.min(98, Math.max(10, base + jitter)),
        right: Math.min(98, Math.max(10, base - jitter * 0.8))
      });
    }, 90);

    return () => clearInterval(interval);
  }, [isActive]);

  const segmentsCount = 14;

  const renderMeterBars = (currentLevel: number) => {
    return (
      <div className="flex gap-0.5 items-end h-3.5 bg-slate-950/80 px-1 py-0.5 rounded border border-slate-800/80">
        {Array.from({ length: segmentsCount }).map((_, idx) => {
          const threshold = (idx / segmentsCount) * 100;
          const isLit = currentLevel > threshold;
          
          let colorClass = "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]";
          if (idx >= 10 && idx < 12) {
            colorClass = "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]";
          } else if (idx >= 12) {
            colorClass = "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]";
          }

          return (
            <div
              key={idx}
              className={`w-1 h-full rounded-2xs transition-all duration-75 ${
                isLit ? colorClass : "bg-slate-800/60"
              }`}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div id="studio-vu-meter" className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-2.5 py-1.5 rounded-lg text-xs font-mono select-none">
      <div className="flex flex-col">
        <span className="text-[10px] text-slate-400 tracking-wider font-semibold uppercase">{channelName}</span>
        <span className={`text-[9px] font-bold ${isActive ? "text-emerald-400 animate-pulse" : "text-slate-500"}`}>
          {isActive ? "LIVE 0dB" : "IDLE"}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] text-slate-400 w-2 font-bold">L</span>
          {renderMeterBars(levels.left)}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] text-slate-400 w-2 font-bold">R</span>
          {renderMeterBars(levels.right)}
        </div>
      </div>
    </div>
  );
};
