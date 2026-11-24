import React, { useState, useEffect, useRef } from "react";
import { ShowBlockRundown } from "../types";
import { X, Play, Square, Pause, Type, FastForward, ArrowDown, Radio, Mic, AlertCircle } from "lucide-react";
import { playVoiceTrackSpeech, stopVoiceTrackSpeech, stopAllAudioPlayback, subscribeToUpliftErrors } from "./AudioEngine";

interface TeleprompterModalProps {
  rundown: ShowBlockRundown;
  isOpen: boolean;
  onClose: () => void;
}

export const TeleprompterModal: React.FC<TeleprompterModalProps> = ({
  rundown,
  isOpen,
  onClose
}) => {
  const [fontSize, setFontSize] = useState<number>(24);
  const [isScrolling, setIsScrolling] = useState<boolean>(false);
  const [scrollSpeed, setScrollSpeed] = useState<number>(2);
  const [isPlayingSpeech, setIsPlayingSpeech] = useState<boolean>(false);
  const [teleprompterError, setTeleprompterError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeToUpliftErrors((err) => {
      setTeleprompterError(err.message);
      setIsPlayingSpeech(false);
      setIsScrolling(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let scrollInterval: any = null;
    if (isScrolling && scrollContainerRef.current) {
      scrollInterval = setInterval(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop += scrollSpeed;
        }
      }, 50);
    }
    return () => clearInterval(scrollInterval);
  }, [isScrolling, scrollSpeed]);

  if (!isOpen) return null;

  // Extract all voice tracks
  const voiceSegments = rundown.segments.filter(
    (s) => s.spokenScript && s.spokenScript.trim().length > 0
  );

  const fullSpeechText = voiceSegments.map((s) => s.spokenScript).join("\n\n");

  const handleTogglePlaySpeech = () => {
    if (isPlayingSpeech) {
      stopAllAudioPlayback();
      setIsPlayingSpeech(false);
    } else {
      setTeleprompterError(null);
      stopAllAudioPlayback();
      setIsPlayingSpeech(true);
      setIsScrolling(true);
      playVoiceTrackSpeech(
        fullSpeechText,
        rundown.stationConfig.rjPersona,
        () => setIsPlayingSpeech(true),
        () => setIsPlayingSpeech(false),
        (errMsg) => {
          setIsPlayingSpeech(false);
          setIsScrolling(false);
          setTeleprompterError(errMsg);
        }
      );
    }
  };

  return (
    <div id="teleprompter-modal-backdrop" className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex flex-col justify-between p-4 sm:p-8 animate-in fade-in duration-200">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800 bg-slate-950/80 px-4 py-3 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <Mic className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              Studio Teleprompter • <span className="text-cyan-400">{rundown.stationConfig.stationName}</span>
            </h3>
            <p className="text-xs font-mono text-slate-400">
              Host Persona: {rundown.stationConfig.rjPersona} | City: {rundown.stationConfig.city}
            </p>
          </div>
        </div>

        {/* Teleprompter Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Font size */}
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs text-slate-300">
            <Type className="w-3.5 h-3.5 text-slate-400" />
            <button
              onClick={() => setFontSize((f) => Math.max(16, f - 4))}
              className="px-2 py-0.5 hover:bg-slate-800 rounded font-bold"
            >
              A-
            </button>
            <span className="font-mono text-cyan-400">{fontSize}px</span>
            <button
              onClick={() => setFontSize((f) => Math.min(48, f + 4))}
              className="px-2 py-0.5 hover:bg-slate-800 rounded font-bold"
            >
              A+
            </button>
          </div>

          {/* Auto-Scroll Toggle & Speed */}
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs text-slate-300">
            <button
              onClick={() => setIsScrolling(!isScrolling)}
              className={`flex items-center gap-1 font-bold ${
                isScrolling ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              {isScrolling ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isScrolling ? "Pause Scroll" : "Auto Scroll"}</span>
            </button>
            <input
              type="range"
              min="1"
              max="6"
              value={scrollSpeed}
              onChange={(e) => setScrollSpeed(Number(e.target.value))}
              className="w-16 accent-emerald-500"
              title="Scroll Speed"
            />
          </div>

          {/* Audition AI Voice */}
          <button
            onClick={handleTogglePlaySpeech}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
              isPlayingSpeech
                ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                : "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
            }`}
          >
            {isPlayingSpeech ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlayingSpeech ? "Stop AI Voice" : "Audition Voice"}</span>
          </button>

          {/* Close */}
          <button
            onClick={() => {
              stopAllAudioPlayback();
              setIsPlayingSpeech(false);
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Uplift AI Teleprompter Error Alert (RED) */}
      {teleprompterError && (
        <div 
          id="teleprompter-uplift-error-alert" 
          role="alert"
          className="mt-3 p-3.5 bg-red-950/90 border-2 border-red-500 rounded-xl text-xs text-red-100 flex items-start justify-between gap-3 shadow-2xl shadow-red-950/80 animate-in fade-in max-w-5xl mx-auto w-full"
        >
          <div className="flex items-start gap-2.5">
            <div className="p-1 rounded bg-red-900 border border-red-500 text-red-200 shrink-0 mt-0.5">
              <AlertCircle className="w-4 h-4 text-red-300" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="bg-red-500 text-black font-black text-[9px] px-1.5 py-0.2 rounded uppercase">
                  SYNTHESIS ERROR
                </span>
                <span className="font-bold text-red-300 text-xs uppercase tracking-wider">
                  Uplift AI API Error
                </span>
              </div>
              <p className="font-mono text-red-100 text-xs leading-relaxed select-text pt-0.5">
                {teleprompterError}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTeleprompterError(null)}
            className="text-red-400 hover:text-white text-xs px-2 py-1 rounded hover:bg-red-900/60 transition shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Teleprompter Content Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto my-4 px-4 sm:px-12 py-8 space-y-12 max-w-5xl mx-auto w-full scroll-smooth select-text"
        style={{ fontSize: `${fontSize}px` }}
      >
        {voiceSegments.map((segment) => (
          <div key={segment.id} className="space-y-4 pb-8 border-b border-slate-800/80">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-bold bg-blue-950 text-blue-300 border border-blue-800 px-2.5 py-1 rounded-md uppercase">
                SEGMENT #{segment.segmentIndex} • {segment.startTimeFormatted} - {segment.endTimeFormatted}
              </span>
              <span className="text-xs font-mono text-slate-400 font-bold">
                {segment.title}
              </span>
            </div>

            <div className="font-sans font-medium text-slate-100 leading-relaxed tracking-wide space-y-4">
              {segment.spokenScript?.split("\n").map((line, idx) => {
                const trimmed = line.trim();
                // Filter out SFX tags
                if (trimmed.startsWith("[SFX:") || trimmed.startsWith("[Sound Effect:") || trimmed.startsWith("[sfx:")) {
                  return null;
                }
                if (trimmed.startsWith("[Bed:") || trimmed.startsWith("[Audio Bed:")) {
                  return (
                    <div
                      key={idx}
                      className="text-purple-400 font-mono text-sm uppercase font-bold bg-purple-950/40 border border-purple-800/60 px-3 py-1.5 rounded-lg inline-block my-1"
                    >
                      {trimmed}
                    </div>
                  );
                }
                if (trimmed.startsWith("[Roman Urdu:")) {
                  const cleanRoman = trimmed.replace(/\[Roman Urdu:\s*"?|"?\]/gi, '').replace(/\[SFX:[^\]]*\]/gi, '').trim();
                  if (!cleanRoman) return null;
                  return (
                    <div
                      key={idx}
                      className="text-emerald-300 font-mono text-base bg-emerald-950/40 border border-emerald-800/60 p-3 rounded-xl my-2 leading-relaxed"
                    >
                      <span className="font-bold mr-2 text-emerald-400">[Roman Urdu CUE]:</span>
                      <span>{cleanRoman}</span>
                    </div>
                  );
                }

                // Strip any inline SFX brackets
                const cleanedText = trimmed.replace(/\[SFX:[^\]]*\]/gi, '').trim();
                if (!cleanedText) return null;

                const hasUrdu = /[\u0600-\u06FF]/.test(cleanedText);
                return (
                  <p 
                    key={idx} 
                    dir={hasUrdu ? "rtl" : "ltr"}
                    className={`my-2 selection:bg-blue-500/30 ${
                      hasUrdu 
                        ? "text-right font-medium text-emerald-100 leading-loose text-[1.15em]" 
                        : "text-slate-100 italic"
                    }`}
                  >
                    {cleanedText.startsWith('"') ? cleanedText : `"${cleanedText.replace(/^"|"$/g, '')}"`}
                  </p>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Info */}
      <div className="text-center text-xs font-mono text-slate-500 pt-2 border-t border-slate-900">
        Press ESC or click close to exit Teleprompter mode • Reading speed auto-paces to ~140 WPM broadcast standard
      </div>
    </div>
  );
};
