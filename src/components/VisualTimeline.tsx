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
  isUpliftTTSCached,
  SoundFX,
  resolveRealTrackDuration,
  resolveRealAdDuration,
  onAudioDurationUpdated,
  subscribeToUpliftErrors,
  switchTtsProvider,
  TTS_PROVIDER_LABEL,
  type UpliftErrorInfo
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
  const [voiceFailure, setVoiceFailure] = useState<UpliftErrorInfo | null>(null);
  // True while the RJ voice for the current item is still being synthesized: the playhead
  // holds still instead of running ahead over silence.
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const bufferingRef = useRef<boolean>(false);
  const setBuffering = (value: boolean) => {
    bufferingRef.current = value;
    setIsBuffering(value);
  };
  const [, setDurationTick] = useState<number>(0);

  useEffect(() => {
    const unsubDur = onAudioDurationUpdated(() => {
      setDurationTick((prev) => prev + 1);
    });
    const unsubErr = subscribeToUpliftErrors((err) => {
      // A failed background prefetch must not stop the show; the voice item reports its own error when it plays.
      if (!bufferingRef.current && !isVoiceItemActive()) return;
      setTimelineError(err.message);
      setVoiceFailure(err);
      isPlayingRef.current = false; // stop now, so the failed clip's "ended" can't start the next item
      setIsPlaying(false);
      setIsVoiceSpeaking(false);
      setBuffering(false);
    });
    return () => {
      unsubDur();
      unsubErr();
    };
  }, []);

  const timelineBarRef = useRef<HTMLDivElement | null>(null);
  const [hoverSeconds, setHoverSeconds] = useState<number | null>(null);
  const [dragSeconds, setDragSeconds] = useState<number | null>(null);
  const activeItemIndexRef = useRef<number>(-1);
  const itemsRef = useRef<FlattenedTimelineItem[]>([]);
  const isVoiceItemActive = () => itemsRef.current[activeItemIndexRef.current]?.itemType === "voice";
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
  itemsRef.current = flattenedTimelineItems;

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
    setBuffering(false);

    // Synthesize the next RJ voice clip while this item plays, so it starts without a wait.
    const nextVoice = flattenedTimelineItems.slice(index + 1).find((it) => it.itemType === "voice" && it.spokenScript);
    if (nextVoice?.spokenScript) prefetchUpliftTTS(nextVoice.spokenScript);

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

    } else if (item.itemType === "ad") {
      SoundFX.playNewsChime();
      playCommercialAdAudioClip(
        item.rawItem || { sponsor: item.itemTitle, audioUrl: item.audioUrl, durationSeconds: item.durationSeconds },
        onEndCallback,
        seekOffsetSeconds
      );
    } else if (item.itemType === "voice" && item.spokenScript) {
      setTimelineError(null);
      // Hold the playhead until the voice actually starts (synthesis can take a few seconds).
      setBuffering(!isUpliftTTSCached(item.spokenScript));
      playUrduOrStandardVoiceTrack(item.spokenScript, rundown.stationConfig.personaTone, {
        seekSeconds: seekOffsetSeconds,
        onStart: () => {
          setBuffering(false);
          setIsVoiceSpeaking(true);
        },
        onEnd: () => {
          setBuffering(false);
          setIsVoiceSpeaking(false);
          onEndCallback();
        },
        onError: (errMsg) => {
          isPlayingRef.current = false; // the engine calls onEnd right after; don't chain to the next item
          setBuffering(false);
          setIsVoiceSpeaking(false);
          setIsPlaying(false);
          setTimelineError(errMsg);
        }
      });
    } else {
      // Voice segment without a script: nothing to say, move on.
      onEndCallback();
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

        if (activeItem && audioEl) {
          // Follow the real audio clock; while a clip is still loading (paused) the playhead waits.
          if (!audioEl.paused && !isNaN(audioEl.currentTime)) {
            const realTime = activeItem.globalStartSeconds + audioEl.currentTime;
            setCurrentPlayheadSeconds(Math.min(totalSeconds, realTime));
          }
        } else if (activeItem && !bufferingRef.current) {
          // Browser speech / synthesized music have no audio element: advance by wall clock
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
      setBuffering(false);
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
    setBuffering(false);
    stopAllAudioPlayback();
    setIsVoiceSpeaking(false);
    setIsMusicPlaying(false);
    setCurrentPlayheadSeconds(0);
    activeItemIndexRef.current = -1;
  };

  // 6. Pointer position on the seek bar → seconds
  const secondsAtPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * totalSeconds;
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
  const displayPercent = totalSeconds > 0 && dragSeconds !== null ? (dragSeconds / totalSeconds) * 100 : playheadPercent;

  const kindLabel = !isPlaying
    ? "Ready to play"
    : isBuffering
      ? "Preparing RJ voice…"
      : isVoiceSpeaking
      ? "RJ on air"
      : isMusicPlaying
        ? "Now playing"
        : "Ad break";
  const nowTitle = activeFlattenedItem?.itemTitle || activeSegmentItem?.segment.title || rundown.blockTitle;
  const segmentIndex = activeSegmentItem?.segment.segmentIndex || 1;

  return (
    <div
      id="visual-timeline-container"
      role="region"
      aria-label="Show player"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-[#0b0d12]/90 backdrop-blur-md"
    >
      {timelineError && (
        <div role="alert" className="border-b border-red-900/60 bg-red-950/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex items-center justify-between gap-3 text-xs text-red-200">
            <span className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-400" />
              <span className="truncate">{timelineError}</span>
            </span>
            <span className="flex items-center gap-3 shrink-0">
              {voiceFailure && (
                <button
                  type="button"
                  onClick={() => {
                    // Switch provider (keeping the show's host where possible) and carry on from here.
                    switchTtsProvider(voiceFailure.switchTo, rundown.host);
                    setTimelineError(null);
                    setVoiceFailure(null);
                    seekAndPlayFromTimestamp(currentPlayheadSeconds, true);
                  }}
                  className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold transition"
                >
                  Switch to {TTS_PROVIDER_LABEL[voiceFailure.switchTo]} &amp; play
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTimelineError(null);
                  setVoiceFailure(null);
                }}
                className="text-red-300 hover:text-white"
              >
                Dismiss
              </button>
            </span>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3 sm:gap-5">
        {/* Play / pause */}
        <button
          type="button"
          id="master-continuous-play-btn"
          onClick={handleToggleMasterPlay}
          aria-label={isPlaying ? "Pause show" : "Play show"}
          className="shrink-0 w-11 h-11 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition"
        >
          {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current translate-x-[1px]" />}
        </button>

        {/* Now playing */}
        <div className="min-w-0 w-32 sm:w-60 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap">
            {isPlaying && !isBuffering && <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />}
            {isBuffering && (
              <span className="w-3 h-3 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" aria-hidden />
            )}
            <span className="hidden sm:inline">{kindLabel}</span>
            <span className="hidden sm:inline text-slate-600">·</span>
            <span>Segment {segmentIndex} of {rundown.segments.length}</span>
          </div>
          <div className="text-sm font-medium text-white truncate" title={nowTitle}>{nowTitle}</div>
        </div>

        {/* Seek bar */}
        <div className="flex-1 min-w-0 flex items-center gap-3">
          <span className="hidden sm:block text-[11px] font-mono tabular-nums text-slate-400 w-10 text-right">
            {formatMinSec(dragSeconds ?? currentPlayheadSeconds)}
          </span>
          <div className="flex-1 min-w-0">
        <div
          ref={timelineBarRef}
          role="slider"
          tabIndex={0}
          aria-label="Broadcast position"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalSeconds)}
          aria-valuenow={Math.round(currentPlayheadSeconds)}
          aria-valuetext={`${formatMinSec(currentPlayheadSeconds)} of ${formatMinSec(totalSeconds)}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragSeconds(secondsAtPointer(e));
          }}
          onPointerMove={(e) => {
            const secs = secondsAtPointer(e);
            setHoverSeconds(secs);
            if (dragSeconds !== null) setDragSeconds(secs);
          }}
          onPointerUp={(e) => {
            if (dragSeconds === null) return;
            const secs = secondsAtPointer(e);
            setDragSeconds(null);
            // Seek once on release instead of on every pointer move
            seekAndPlayFromTimestamp(Math.min(secs, Math.max(0, totalSeconds - 0.5)), true);
          }}
          onPointerCancel={() => setDragSeconds(null)}
          onPointerLeave={() => setHoverSeconds(null)}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 15 : 5;
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const delta = e.key === "ArrowRight" ? step : -step;
              seekAndPlayFromTimestamp(Math.max(0, Math.min(totalSeconds - 0.5, currentPlayheadSeconds + delta)), true);
            } else if (e.key === "Home") {
              e.preventDefault();
              seekAndPlayFromTimestamp(0, true);
            }
          }}
          className="group relative w-full h-6 flex items-center cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-full"
        >
          {/* Track */}
          <div className="relative w-full h-1.5 group-hover:h-2.5 transition-all duration-150 rounded-full bg-slate-800 overflow-hidden">
            {/* Hover preview fill */}
            {hoverSeconds !== null && (
              <div
                className="absolute inset-y-0 left-0 bg-slate-600/60"
                style={{ width: `${(hoverSeconds / totalSeconds) * 100}%` }}
              />
            )}
            {/* Progress fill */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
              style={{ width: `${Math.max(0, Math.min(100, displayPercent))}%` }}
            />
          </div>

          {/* Knob */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(56,189,248,0.7)] scale-90 group-hover:scale-110 transition-transform pointer-events-none"
            style={{ left: `${Math.max(0, Math.min(100, displayPercent))}%` }}
          />

          {/* Hover tooltip: time + segment under the cursor */}
          {hoverSeconds !== null && (
            <div
              className="absolute bottom-full mb-1.5 -translate-x-1/2 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-200 whitespace-nowrap pointer-events-none shadow-lg"
              style={{ left: `${Math.max(4, Math.min(96, (hoverSeconds / totalSeconds) * 100))}%` }}
            >
              {formatMinSec(hoverSeconds)}
              {(() => {
                const seg = segmentTimeMap.find(m => hoverSeconds >= m.startSeconds && hoverSeconds < m.endSeconds);
                return seg ? <span className="text-slate-400"> · SEG 0{seg.segment.segmentIndex}</span> : null;
              })()}
            </div>
          )}
        </div>

          </div>
          <span className="hidden sm:block text-[11px] font-mono tabular-nums text-slate-500 w-10">{formatMinSec(totalSeconds)}</span>
        </div>

        {/* Secondary actions */}
        <div className="hidden md:flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleResetTimeline}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="Back to start"
            aria-label="Back to start"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {onAutoFitBlockLengths && (
            <button
              type="button"
              onClick={onAutoFitBlockLengths}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Fit segment lengths to the real audio"
              aria-label="Fit segment lengths to the real audio"
            >
              <Wand2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

