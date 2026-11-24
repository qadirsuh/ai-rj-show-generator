import React, { useState, useEffect, useRef, useMemo } from "react";
import { ShowBlockRundown, RundownSegment } from "../types";
import { 
  Clock, 
  Play, 
  Pause, 
  RotateCcw, 
  Radio, 
  Music, 
  Mic, 
  Megaphone, 
  RadioReceiver, 
  RadioTower, 
  CheckCircle2, 
  Sparkles, 
  Wand2,
  Volume2,
  AlertCircle
} from "lucide-react";
import { 
  playUrduOrStandardVoiceTrack, 
  stopVoiceTrackSpeech, 
  playSongAudioClip, 
  stopMusicPlayback, 
  playCommercialAdAudioClip, 
  stopCommercialAdPlayback, 
  stopAllAudioPlayback, 
  getActiveAudioElement,
  prefetchUpliftTTS,
  SoundFX,
  resolveRealTrackDuration,
  resolveRealAdDuration,
  onAudioDurationUpdated,
  subscribeToUpliftErrors
} from "./AudioEngine";

interface VisualTimelineProps {
  rundown: ShowBlockRundown;
  selectedSegmentId: string | null;
  onSelectSegment: (id: string) => void;
  activePlayingSegmentId: string | null;
  setActivePlayingSegmentId: (id: string | null) => void;
  onPrefetchNextBlock?: (nextSegmentId: string) => void;
  isNextUpliftConverted?: boolean;
  onAutoFitBlockLengths?: () => void;
}

interface FlattenedTimelineItem {
  segmentId: string;
  segmentIndex: number;
  segmentType: string;
  itemType: "voice" | "music_track" | "ad";
  itemTitle: string;
  itemSubtitle?: string;
  audioUrl?: string;
  bpm?: number;
  spokenScript?: string;
  rawItem?: any;
  durationSeconds: number;
  globalStartSeconds: number;
  globalEndSeconds: number;
}

export const VisualTimeline: React.FC<VisualTimelineProps> = ({
  rundown,
  selectedSegmentId,
  onSelectSegment,
  activePlayingSegmentId,
  setActivePlayingSegmentId,
  onPrefetchNextBlock,
  isNextUpliftConverted = false,
  onAutoFitBlockLengths
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentPlayheadSeconds, setCurrentPlayheadSeconds] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isVoiceSpeaking, setIsVoiceSpeaking] = useState<boolean>(false);
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(false);
  const [currentActiveTrackName, setCurrentActiveTrackName] = useState<string>("");
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [, setDurationTick] = useState<number>(0);

  useEffect(() => {
    const unsubDur = onAudioDurationUpdated(() => {
      setDurationTick((prev) => prev + 1);
    });
    const unsubErr = subscribeToUpliftErrors((err) => {
      setTimelineError(err.message);
      setIsPlaying(false);
      setIsVoiceSpeaking(false);
    });
    return () => {
      unsubDur();
      unsubErr();
    };
  }, []);

  const timelineBarRef = useRef<HTMLDivElement | null>(null);
  const activeItemIndexRef = useRef<number>(-1);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;

  // 1. Calculate continuous segment map with zero gaps
  const segmentTimeMap = useMemo(() => {
    let accSeconds = 0;
    return rundown.segments.map((seg) => {
      let dur = seg.durationSeconds;
      if (seg.segmentType === "MUSIC_TRANSITION" && seg.musicTracks && seg.musicTracks.length > 0) {
        dur = seg.musicTracks.reduce((sum, t) => sum + resolveRealTrackDuration(t.audioUrl || t.title, t.durationSeconds || 180), 0);
      } else if (seg.segmentType === "COMMERCIAL_BREAK" && seg.commercialAds && seg.commercialAds.length > 0) {
        dur = seg.commercialAds.reduce((sum, a) => sum + resolveRealAdDuration(a.audioUrl || a.sponsor, a.durationSeconds || 30), 0);
      }
      const start = accSeconds;
      const end = accSeconds + dur;
      accSeconds = end;
      return {
        segment: { ...seg, durationSeconds: dur },
        startSeconds: start,
        endSeconds: end
      };
    });
  }, [rundown.segments]);

  // Total continuous duration in seconds
  const totalSeconds = useMemo(() => {
    if (segmentTimeMap.length === 0) return 900;
    return segmentTimeMap[segmentTimeMap.length - 1].endSeconds;
  }, [segmentTimeMap]);

  // 2. Flatten all segments, tracks, and ads into a sequential, gapless playlist
  const flattenedTimelineItems = useMemo<FlattenedTimelineItem[]>(() => {
    const items: FlattenedTimelineItem[] = [];
    let accSeconds = 0;

    segmentTimeMap.forEach(({ segment }) => {
      if (segment.segmentType === "MUSIC_TRANSITION" && segment.musicTracks && segment.musicTracks.length > 0) {
        segment.musicTracks.forEach((track, tIdx) => {
          const dur = resolveRealTrackDuration(track.audioUrl || track.title, track.durationSeconds || 180);
          items.push({
            segmentId: segment.id,
            segmentIndex: segment.segmentIndex,
            segmentType: segment.segmentType,
            itemType: "music_track",
            itemTitle: track.title,
            itemSubtitle: track.artist,
            audioUrl: track.audioUrl,
            bpm: track.bpm,
            rawItem: track,
            durationSeconds: dur,
            globalStartSeconds: accSeconds,
            globalEndSeconds: accSeconds + dur
          });
          accSeconds += dur;
        });
      } else if (segment.segmentType === "COMMERCIAL_BREAK" && segment.commercialAds && segment.commercialAds.length > 0) {
        segment.commercialAds.forEach((ad, aIdx) => {
          const dur = resolveRealAdDuration(ad.audioUrl || ad.sponsor, ad.durationSeconds || 30);
          items.push({
            segmentId: segment.id,
            segmentIndex: segment.segmentIndex,
            segmentType: segment.segmentType,
            itemType: "ad",
            itemTitle: ad.sponsor,
            itemSubtitle: ad.headline,
            audioUrl: ad.audioUrl,
            rawItem: ad,
            durationSeconds: dur,
            globalStartSeconds: accSeconds,
            globalEndSeconds: accSeconds + dur
          });
          accSeconds += dur;
        });
      } else {
        // Spoken voice track
        const dur = segment.durationSeconds;
        items.push({
          segmentId: segment.id,
          segmentIndex: segment.segmentIndex,
          segmentType: segment.segmentType,
          itemType: "voice",
          itemTitle: segment.title,
          spokenScript: segment.spokenScript,
          durationSeconds: dur,
          globalStartSeconds: accSeconds,
          globalEndSeconds: accSeconds + dur
        });
        accSeconds += dur;
      }
    });

    return items;
  }, [segmentTimeMap]);

  // Current active segment and timeline item based on playhead
  const activeSegmentItem = useMemo(() => {
    const found = segmentTimeMap.find(
      (m) => currentPlayheadSeconds >= m.startSeconds && currentPlayheadSeconds < m.endSeconds
    );
    return found || segmentTimeMap[0] || null;
  }, [currentPlayheadSeconds, segmentTimeMap]);

  const activeFlattenedItem = useMemo(() => {
    const found = flattenedTimelineItems.find(
      (item) => currentPlayheadSeconds >= item.globalStartSeconds && currentPlayheadSeconds < item.globalEndSeconds
    );
    return found || flattenedTimelineItems[0] || null;
  }, [currentPlayheadSeconds, flattenedTimelineItems]);

  // 3. Gapless Execution: Play item at a specific index
  const playItemAtIndex = (index: number, seekOffsetSeconds = 0) => {
    if (index < 0 || index >= flattenedTimelineItems.length) {
      // Completed full broadcast
      setIsPlaying(false);
      stopAllAudioPlayback();
      setActivePlayingSegmentId(null);
      activeItemIndexRef.current = -1;
      return;
    }

    activeItemIndexRef.current = index;
    const item = flattenedTimelineItems[index];

    setActivePlayingSegmentId(item.segmentId);
    onSelectSegment(item.segmentId);
    setCurrentActiveTrackName(item.itemTitle);

    // Cleanly stop any existing audio first
    stopAllAudioPlayback();
    setIsVoiceSpeaking(false);
    setIsMusicPlaying(false);

    // Next item callback for seamless zero-gap chaining
    const currentItemIndex = index;
    const onEndCallback = () => {
      if (!isPlayingRef.current || activeItemIndexRef.current !== currentItemIndex) return;
      const nextIdx = currentItemIndex + 1;
      if (nextIdx < flattenedTimelineItems.length) {
        const nextItem = flattenedTimelineItems[nextIdx];
        setCurrentPlayheadSeconds(nextItem.globalStartSeconds);
        playItemAtIndex(nextIdx, 0);
      } else {
        setIsPlaying(false);
        stopAllAudioPlayback();
        setActivePlayingSegmentId(null);
        activeItemIndexRef.current = -1;
      }
    };

    if (item.itemType === "music_track") {
      setIsMusicPlaying(true);
      playSongAudioClip(
        {
          title: item.itemTitle,
          bpm: item.bpm || 118,
          audioUrl: item.audioUrl,
          durationSeconds: item.durationSeconds
        },
        item.bpm || 118,
        item.audioUrl,
        onEndCallback,
        seekOffsetSeconds,
        false
      );

      // Pre-fetch Uplift TTS for next voice block while music is playing
      if (onPrefetchNextBlock) {
        onPrefetchNextBlock("seg-3");
      }
      const seg3 = rundown.segments.find((s) => s.id === "seg-3" || s.segmentType === "RJ_BANTER");
      if (seg3 && seg3.spokenScript) {
        prefetchUpliftTTS(seg3.spokenScript);
      }
    } else if (item.itemType === "ad") {
      SoundFX.playNewsChime();
      playCommercialAdAudioClip(
        item.rawItem || { sponsor: item.itemTitle, audioUrl: item.audioUrl, durationSeconds: item.durationSeconds },
        onEndCallback,
        seekOffsetSeconds
      );
    } else if (item.itemType === "voice" && item.spokenScript) {
      setIsVoiceSpeaking(true);
      setTimelineError(null);
      playUrduOrStandardVoiceTrack(item.spokenScript, rundown.stationConfig.personaTone, {
        seekSeconds: seekOffsetSeconds,
        onStart: () => {
          setIsVoiceSpeaking(true);
        },
        onEnd: () => {
          setIsVoiceSpeaking(false);
          onEndCallback();
        },
        onError: (errMsg) => {
          setIsVoiceSpeaking(false);
          setIsPlaying(false);
          setTimelineError(errMsg);
        }
      });
    }
  };

  // 4. Seek and trigger continuous playback from any timestamp
  const seekAndPlayFromTimestamp = (timestampSeconds: number, startPlaybackIfPaused = false) => {
    // 1. Force stop all current audio and speech immediately
    stopAllAudioPlayback();

    const clampedTime = Math.max(0, Math.min(totalSeconds - 0.1, timestampSeconds));
    setCurrentPlayheadSeconds(clampedTime);

    // Find the item covering clampedTime
    const itemIndex = flattenedTimelineItems.findIndex(
      (item) => clampedTime >= item.globalStartSeconds && clampedTime < item.globalEndSeconds
    );

    const targetIndex = itemIndex >= 0 ? itemIndex : 0;
    const targetItem = flattenedTimelineItems[targetIndex];
    const offsetInItem = targetItem ? Math.max(0, clampedTime - targetItem.globalStartSeconds) : 0;

    if (isPlaying || startPlaybackIfPaused) {
      if (!isPlaying) setIsPlaying(true);
      playItemAtIndex(targetIndex, offsetInItem);
    }
  };

  // 5. Real-time playhead synchronization with HTML5 audio currentTime
  useEffect(() => {
    let animId: number | null = null;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (isPlayingRef.current) {
        const activeIdx = activeItemIndexRef.current;
        const activeItem = flattenedTimelineItems[activeIdx];
        const audioEl = getActiveAudioElement();

        if (activeItem && audioEl && !audioEl.paused && !isNaN(audioEl.currentTime)) {
          const realTime = activeItem.globalStartSeconds + audioEl.currentTime;
          setCurrentPlayheadSeconds(Math.min(totalSeconds, realTime));
        } else if (activeItem) {
          // Voice fallback speech / non-audio elements
          setCurrentPlayheadSeconds((prev) => {
            const next = prev + dt * playbackSpeed;
            if (next >= totalSeconds) {
              setIsPlaying(false);
              stopAllAudioPlayback();
              return 0;
            }
            return next;
          });
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, [flattenedTimelineItems, playbackSpeed, totalSeconds]);

  // Master Play / Pause toggle
  const handleToggleMasterPlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopAllAudioPlayback();
      setIsVoiceSpeaking(false);
      setIsMusicPlaying(false);
    } else {
      setIsPlaying(true);
      const startTime = currentPlayheadSeconds >= totalSeconds ? 0 : currentPlayheadSeconds;
      seekAndPlayFromTimestamp(startTime, true);
    }
  };

  const handleResetTimeline = () => {
    setIsPlaying(false);
    stopAllAudioPlayback();
    setIsVoiceSpeaking(false);
    setIsMusicPlaying(false);
    setCurrentPlayheadSeconds(0);
    activeItemIndexRef.current = -1;
  };

  // 6. Direct click seeking on the timeline bar
  const handleTimelineSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineBarRef.current) return;
    const rect = timelineBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, clickX / rect.width));
    const targetSeconds = percentage * totalSeconds;

    // Immediately seek audio and start playing if not already playing
    seekAndPlayFromTimestamp(targetSeconds, true);
  };

  const getSegmentTheme = (type: string) => {
    switch (type) {
      case "STATION_ID_WEATHER":
        return {
          bg: "bg-blue-600",
          hoverBg: "hover:bg-blue-500",
          border: "border-blue-500",
          text: "text-blue-400",
          name: "Station Intro",
          icon: Radio
        };
      case "MUSIC_TRANSITION":
        return {
          bg: "bg-indigo-600",
          hoverBg: "hover:bg-indigo-500",
          border: "border-indigo-500",
          text: "text-indigo-400",
          name: "Music Rotation",
          icon: Music
        };
      case "RJ_BANTER":
        return {
          bg: "bg-purple-600",
          hoverBg: "hover:bg-purple-500",
          border: "border-purple-500",
          text: "text-purple-400",
          name: "AI RJ Banter",
          icon: Mic
        };
      case "COMMERCIAL_BREAK":
        return {
          bg: "bg-slate-700",
          hoverBg: "hover:bg-slate-600",
          border: "border-slate-600",
          text: "text-slate-300",
          name: "Commercials",
          icon: Megaphone
        };
      case "SONG_OUTRO":
        return {
          bg: "bg-blue-600",
          hoverBg: "hover:bg-blue-500",
          border: "border-blue-500",
          text: "text-blue-400",
          name: "AI Outro",
          icon: RadioReceiver
        };
      default:
        return {
          bg: "bg-slate-800",
          hoverBg: "hover:bg-slate-700",
          border: "border-slate-700",
          text: "text-slate-400",
          name: "Segment",
          icon: Radio
        };
    }
  };

  const formatMinSec = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const playheadPercent = totalSeconds > 0 ? (currentPlayheadSeconds / totalSeconds) * 100 : 0;

  return (
    <div id="visual-timeline-container" className="bg-[#0f1117] border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4">
      {/* Uplift AI Timeline Error Alert (RED) */}
      {timelineError && (
        <div 
          id="timeline-uplift-error-alert" 
          role="alert"
          className="p-3.5 bg-red-950/90 border-2 border-red-500 rounded-xl text-xs text-red-100 flex items-start justify-between gap-3 shadow-xl shadow-red-950/70 animate-in fade-in"
        >
          <div className="flex items-start gap-2.5">
            <div className="p-1 rounded bg-red-900 border border-red-500 text-red-200 shrink-0 mt-0.5">
              <AlertCircle className="w-4 h-4 text-red-300" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="bg-red-500 text-black font-black text-[9px] px-1.5 py-0.2 rounded uppercase">
                  PLAYBACK STOPPED
                </span>
                <span className="font-bold text-red-300 text-xs uppercase tracking-wider">
                  Uplift AI Error
                </span>
              </div>
              <p className="font-mono text-red-100 text-xs leading-relaxed select-text pt-0.5">
                {timelineError}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTimelineError(null)}
            className="text-red-400 hover:text-white text-xs px-2 py-1 rounded hover:bg-red-900/60 transition shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header Info & Continuous Player Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl border ${isPlaying ? "bg-red-500/20 border-red-500/40 text-red-400" : "bg-blue-500/20 border-blue-500/40 text-blue-400"}`}>
            <RadioTower className={`w-5 h-5 ${isPlaying ? "animate-pulse" : ""}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-widest">
                Continuous Broadcast Player (Gapless & Seekable)
              </h3>
              {isPlaying && (
                <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-red-400 bg-red-950/80 px-2 py-0.5 rounded-full border border-red-800/60 animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-ping" />
                  LIVE ON-AIR
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Click anywhere on the timeline or segment blocks to seek instantly • Real media lengths & zero gap transitions
            </p>
          </div>
        </div>

        {/* Master Player Deck */}
        <div className="flex flex-wrap items-center gap-3 font-mono">
          {/* Main Play / Pause Button */}
          <button
            type="button"
            id="master-continuous-play-btn"
            onClick={handleToggleMasterPlay}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow-lg transition-all ${
              isPlaying
                ? "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-900/30"
                : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/30"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                <span>PAUSE BROADCAST</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>PLAY CONTINUOUS</span>
              </>
            )}
          </button>

          {/* Reset button */}
          <button
            type="button"
            onClick={handleResetTimeline}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold border border-slate-700 transition"
            title="Reset playback to 00:00"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Auto-Fit Block Lengths Button */}
          {onAutoFitBlockLengths && (
            <button
              type="button"
              onClick={onAutoFitBlockLengths}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-950/70 hover:bg-indigo-900/80 text-indigo-300 hover:text-white rounded-xl text-xs font-semibold border border-indigo-700/50 shadow transition"
              title="Recalculate segment durations to match exact spoken script length"
            >
              <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Fit Exact Lengths</span>
            </button>
          )}

          {/* Time Counter Readout */}
          <div className="bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-white">{formatMinSec(currentPlayheadSeconds)}</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-400">{formatMinSec(totalSeconds)}</span>
            <span className="text-[10px] text-blue-400 font-mono ml-1">
              ({Math.round(playheadPercent)}%)
            </span>
          </div>
        </div>
      </div>

      {/* ACTIVE ITEM & AUDIO STATUS TICKER */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-950/80 border border-slate-800/80 rounded-xl text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[10px] uppercase font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
            Now Playing:
          </span>
          <span className="font-bold text-white">
            SEG 0{activeSegmentItem?.segment.segmentIndex || 1}: {activeSegmentItem?.segment.title}
          </span>
          {activeFlattenedItem && activeFlattenedItem.itemTitle && (
            <span className="text-slate-300 font-medium bg-slate-900 border border-slate-700 px-2 py-0.5 rounded text-[11px]">
              ▶ {activeFlattenedItem.itemTitle} {activeFlattenedItem.itemSubtitle ? `(${activeFlattenedItem.itemSubtitle})` : ""}
            </span>
          )}
          <span className="text-slate-400 font-mono text-[11px]">
            ({formatMinSec(currentPlayheadSeconds)} of {formatMinSec(totalSeconds)})
          </span>

          {/* Live Audio Status Badge */}
          {isPlaying && (
            <>
              {isVoiceSpeaking ? (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300 bg-emerald-950/80 border border-emerald-700 px-2 py-0.5 rounded-md animate-pulse">
                  <Mic className="w-3 h-3 text-emerald-400" />
                  Voice Active (RJ Speech)
                </span>
              ) : isMusicPlaying ? (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-300 bg-indigo-950/80 border border-indigo-700 px-2 py-0.5 rounded-md animate-pulse">
                  <Music className="w-3 h-3 text-indigo-400" />
                  Playing Track: {currentActiveTrackName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300 bg-amber-950/80 border border-amber-700 px-2 py-0.5 rounded-md animate-pulse">
                  <Volume2 className="w-3 h-3 text-amber-400" />
                  Playing Commercial Ad Spot
                </span>
              )}
            </>
          )}
        </div>

        {/* Uplift Pre-conversion Status Chip */}
        <div className="flex items-center gap-2">
          {isNextUpliftConverted ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-md">
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              ⚡ Uplift AI Seg 03 TTS Buffered & Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-purple-400 bg-purple-950/60 border border-purple-800/60 px-2 py-0.5 rounded-md">
              <Sparkles className="w-3 h-3 text-purple-400 animate-spin" />
              ⚡ Uplift AI Background Pre-converter Active
            </span>
          )}
        </div>
      </div>

      {/* CONTINUOUS TIMELINE SCRUBBER BAR WITH INSTANT CLICK-TO-SEEK */}
      <div className="space-y-2">
        <div
          ref={timelineBarRef}
          onClick={handleTimelineSeek}
          className="relative w-full h-16 bg-slate-950 rounded-xl p-1 border border-slate-800 flex gap-1 cursor-pointer overflow-hidden shadow-inner select-none group hover:border-slate-600 transition-colors"
          title="Click anywhere to instantly seek audio playback to that exact second"
        >
          {/* Sub-item subdivisions inside segments */}
          {flattenedTimelineItems.map((item, idx) => {
            const widthPercent = (item.durationSeconds / totalSeconds) * 100;
            const isCurrentActive = currentPlayheadSeconds >= item.globalStartSeconds && currentPlayheadSeconds < item.globalEndSeconds;
            const theme = getSegmentTheme(item.segmentType);

            return (
              <div
                key={`${item.segmentId}-${item.itemType}-${idx}`}
                style={{ width: `${Math.max(3, widthPercent)}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSegment(item.segmentId);
                  seekAndPlayFromTimestamp(item.globalStartSeconds, true);
                }}
                className={`h-full rounded-lg ${theme.bg} transition-all duration-150 flex flex-col justify-between p-1.5 text-white relative select-none cursor-pointer ${
                  isCurrentActive
                    ? "brightness-125 ring-2 ring-white/90 shadow-lg"
                    : "opacity-80 hover:opacity-100 hover:brightness-110"
                }`}
                title={`Click to play: ${item.itemTitle} (${formatMinSec(item.durationSeconds)})`}
              >
                <div className="flex items-center justify-between gap-1 overflow-hidden">
                  <span className="text-[9px] font-mono font-bold bg-black/40 px-1 py-0.2 rounded shrink-0">
                    0{item.segmentIndex}
                  </span>
                  <span className="text-[10px] font-bold truncate">
                    {item.itemTitle}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono opacity-90">
                  <span className="truncate">{formatMinSec(item.globalStartSeconds)}</span>
                  <span className="bg-black/30 px-1 rounded font-semibold">{formatMinSec(item.durationSeconds)}</span>
                </div>
              </div>
            );
          })}

          {/* MOVING VERTICAL PLAYHEAD LINE */}
          <div
            style={{ left: `${Math.max(0, Math.min(100, playheadPercent))}%` }}
            className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_12px_#ffffff] z-30 pointer-events-none transition-all duration-75"
          >
            {/* Playhead Top Knob */}
            <div className="absolute -top-1 -left-1.5 w-4 h-3 bg-white rounded-sm shadow-md flex items-center justify-center">
              <div className="w-1.5 h-1.5 bg-blue-600 rounded-full" />
            </div>

            {/* Playhead Bottom Knob */}
            <div className="absolute -bottom-1 -left-1.5 w-4 h-3 bg-white rounded-sm shadow-md flex items-center justify-center">
              <div className="w-1.5 h-1.5 bg-blue-600 rounded-full" />
            </div>
          </div>
        </div>

        {/* Time Marker Scale (00:00 to Total Length) */}
        <div className="flex justify-between text-[10px] font-mono text-slate-500 px-1">
          <span>00:00 [START]</span>
          <span>{formatMinSec(totalSeconds * 0.25)}</span>
          <span>{formatMinSec(totalSeconds * 0.5)}</span>
          <span>{formatMinSec(totalSeconds * 0.75)}</span>
          <span>{formatMinSec(totalSeconds)} [END]</span>
        </div>
      </div>

      {/* Quick Segment Selector Cards with Instant Audio Seek */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-800/80">
        {segmentTimeMap.map(({ segment, startSeconds, endSeconds }) => {
          const isSelected = selectedSegmentId === segment.id;
          const isLive = activeSegmentItem?.segment.id === segment.id && isPlaying;

          return (
            <button
              key={segment.id}
              id={`quick-seg-btn-${segment.segmentIndex}`}
              onClick={() => {
                onSelectSegment(segment.id);
                // Seek audio immediately to the beginning of this segment and start playing
                seekAndPlayFromTimestamp(startSeconds, true);
              }}
              className={`p-2.5 rounded-xl border text-left transition-all duration-150 flex flex-col justify-between ${
                isLive
                  ? "bg-blue-950/60 border-blue-500 ring-2 ring-blue-400 shadow-lg"
                  : isSelected
                  ? "bg-slate-800/90 border-slate-600 ring-1 ring-slate-500"
                  : "bg-slate-900/60 border-slate-800 hover:bg-slate-800/40 text-slate-400"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold font-mono text-blue-400">
                  SEG 0{segment.segmentIndex}
                </span>
                {isLive && (
                  <span className="text-[9px] font-mono font-bold text-red-400 animate-pulse bg-red-950/80 px-1 py-0.2 rounded border border-red-800/60">
                    LIVE
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold text-slate-200 truncate">
                {segment.title}
              </div>
              <div className="text-[10px] font-mono text-slate-500 flex items-center justify-between mt-1">
                <span>{formatMinSec(startSeconds)}</span>
                <span className="font-semibold text-slate-400">{formatMinSec(segment.durationSeconds)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

