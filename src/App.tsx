import React, { useState, useEffect, useRef } from "react";
import { Header } from "./components/Header";
import { ProducerDashboard } from "./components/ProducerDashboard";
import { VisualTimeline } from "./components/VisualTimeline";
import { SegmentCard } from "./components/SegmentCard";
import { ShowBlockRundown, RundownSegment, GenerateRequestPayload, MusicTrack, CommercialAd, AgentTraceStep, AgentStreamEvent } from "./types";
import { AgentTracePanel } from "./components/AgentTracePanel";
import type { FlowEvent, VoiceStatus } from "./components/AgentFlowGraph";
import { 
  playVoiceTrackSpeech, 
  stopVoiceTrackSpeech, 
  stopAllAudioPlayback,
  prefetchUpliftTTS,
  isUpliftTTSCached,
  subscribeToUpliftErrors,
  subscribeToTtsSettings,
  getTtsSettings
} from "./components/AudioEngine";
import { hostForVoice } from "./data/rjVoices";
import { Layers, Info, AlertCircle, Sparkles, X, RefreshCw } from "lucide-react";

export function App() {
  const [rundown, setRundown] = useState<ShowBlockRundown | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>("seg-1");
  const [activePlayingSegmentId, setActivePlayingSegmentId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [onAir, setOnAir] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isNextUpliftConverted, setIsNextUpliftConverted] = useState<boolean>(false);
  const [agentSteps, setAgentSteps] = useState<AgentTraceStep[]>([]);
  const [agentThinkingTurn, setAgentThinkingTurn] = useState<number | null>(null);
  const [agentStartedAt, setAgentStartedAt] = useState<number | null>(null);
  const [agentFallbackReason, setAgentFallbackReason] = useState<string | null>(null);
  const [ttsSettings, setTtsSettingsState] = useState(getTtsSettings());
  const lastPayloadRef = useRef<GenerateRequestPayload | null>(null);
  // The agent run in progress; aborting its controller cancels the request and the server-side agent.
  const runRef = useRef<{ controller: AbortController } | null>(null);
  const [agentStopped, setAgentStopped] = useState<boolean>(false);
  // Events for the animated agent map, a key that changes per run, and the voice synthesis status.
  const [flowEvents, setFlowEvents] = useState<FlowEvent[]>([]);
  const [runKey, setRunKey] = useState<number>(0);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");

  // Synthesize every RJ voice clip of a new show in the background so playback starts without waiting.
  const prefetchShowVoices = (show: ShowBlockRundown) => {
    setIsNextUpliftConverted(false);
    setVoiceStatus("working");
    const voiced = show.segments.filter(
      s => s.spokenScript && s.segmentType !== "MUSIC_TRANSITION" && s.segmentType !== "COMMERCIAL_BREAK"
    );
    Promise.all(voiced.map(s => prefetchUpliftTTS(s.spokenScript!))).then(clips => {
      const allReady = clips.every(Boolean);
      if (allReady) setIsNextUpliftConverted(true);
      setVoiceStatus(allReady ? "done" : "error");
    });
  };
  useEffect(() => subscribeToTtsSettings(setTtsSettingsState), []);
  // The RJ whose voice is selected right now — scripts are written for this host.
  const selectedHost = hostForVoice(ttsSettings.provider, ttsSettings.voice);

  // A show is generated only when the producer presses "Generate show" — never on page load
  // (each run spends Gemini credits and takes about a minute).
  useEffect(() => {
    const unsubscribe = subscribeToUpliftErrors((err) => {
      setError(err.message);
      setActivePlayingSegmentId(null);
      setOnAir(false);
    });

    return () => unsubscribe();
  }, []);

  const handleGenerate = async (requested: GenerateRequestPayload) => {
    // Write the script for the RJ whose voice is selected (name + gendered Urdu grammar)
    const current = getTtsSettings();
    const payload: GenerateRequestPayload = { ...requested, rjHost: hostForVoice(current.provider, current.voice) };
    lastPayloadRef.current = requested;
    // Only one run at a time: a new run replaces any earlier one.
    runRef.current?.controller.abort();
    const run = { controller: new AbortController() };
    runRef.current = run;
    setAgentStopped(false);
    setFlowEvents([]);
    setRunKey(k => k + 1);
    setVoiceStatus("idle");
    setIsLoading(true);
    setError(null);
    setIsNextUpliftConverted(false);
    setAgentSteps([]);
    setAgentThinkingTurn(null);
    setAgentFallbackReason(null);
    setAgentStartedAt(Date.now());
    try {
      const res = await fetch("/api/generate-rundown/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: run.controller.signal
      });
      if (!res.ok || !res.body) {
        throw new Error(`Server returned status ${res.status}`);
      }

      // Read NDJSON events as the agent works: thinking → step → … → done
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let data: ShowBlockRundown | null = null;
      while (true) {
        const { value, done } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event: AgentStreamEvent = JSON.parse(line);
          if (event.type === "done") setFlowEvents(prev => [...prev, { type: "done", fallback: event.fallback }]);
          else setFlowEvents(prev => [...prev, event]);
          if (event.type === "thinking") setAgentThinkingTurn(event.turn);
          else if (event.type === "step") setAgentSteps(prev => [...prev, event.step]);
          else if (event.type === "done") {
            data = event.rundown;
            if (event.fallback) setAgentFallbackReason(event.error || "unknown error");
          }
        }
        if (done) break;
      }
      if (!data) throw new Error("Stream ended without a rundown");
      if (run.controller.signal.aborted) return;

      // A new show replaces the old one: stop whatever was playing.
      stopAllAudioPlayback();
      setActivePlayingSegmentId(null);
      setRundown(data);
      if (data.segments && data.segments.length > 0) {
        setSelectedSegmentId(data.segments[0].id);
        prefetchShowVoices(data);
      }
    } catch (err: any) {
      // Stopped by the producer (or replaced by a newer run): keep the current show, no fallback.
      if (run.controller.signal.aborted) return;
      console.error("Error generating rundown:", err);
      setAgentFallbackReason(err?.message || "network error");
      setFlowEvents(prev => [...prev, { type: "done", fallback: true }]);
      // If server error or timeout, load default station rundown smoothly without crashing
      const fallbackRundown: ShowBlockRundown = {
        id: `block-urdu-${Date.now()}`,
        blockTitle: `15-Min Urdu FM Block: ${payload.stationName || "FM 100 Pakistan"} (${payload.city || "Karachi"})`,
        generatedAt: new Date().toISOString(),
        totalDurationSeconds: 245,
        targetDurationFormatted: "04:05",
        stationConfig: {
          stationName: payload.stationName || "FM 100 Pakistan",
          frequencyOrTagline: payload.frequencyOrTagline || "Pakistan's #1 Hit Radio (104.0 FM)",
          city: payload.city || "Karachi, Pakistan",
          rjPersona: "RJ Fareeha - Subha Bakhair Chai & Masti",
          personaTone: "Pur-Josh, Dilkash, Dostana aur Zabardast Urdu Radio RJ Style (RJ Fareeha)",
          realTimeTopic: payload.realTimeTopic || "Stress buster & WhatsApp voice notes",
          currentWeather: payload.currentWeather || "31°C, Warm sea breeze with bright sunshine",
          musicGenre: payload.musicGenre || "Pakistani Pop, Coke Studio & Classic Hits"
        },
        producerSummary: "15-Minute Prime Urdu Broadcast Clock for FM 100 Pakistan hosted by RJ Fareeha. Features Urdu Station ID Sweeper, back-to-back Pakistani hit tracks, RJ Banter on stress busters & WhatsApp voice notes, top sponsor spots, and an energetic re-entry outro.",
        segments: [
          {
            id: "seg-1",
            segmentIndex: 1,
            segmentType: "STATION_ID_WEATHER",
            title: "Station ID + AI Weather & Morning Snapshot",
            subtitle: "Urdu Station Sweeper & RJ Fareeha Intro",
            durationSeconds: 35,
            startTimeFormatted: "00:00",
            endTimeFormatted: "00:35",
            icon: "Radio",
            badgeColor: "blue",
            spokenScript: `[SFX: Heavy Eastern Sub-Bass Stinger & Rubab Harmonic Sweeper]
"اسلام و علیکم! کیا حال ہیں آپ سب کے؟ میں ہوں آپ کی ہوسٹ آر جے فریحہ، اور آپ سن رہے ہیں ایف ایم ون او فور۔ امید ہے آپ کا دن بہت زبردست گزر رہا ہوگا۔ اگر آپ ٹریفک میں پھنسے ہیں یا کام سے تھک گئے ہیں، تو بالکل ٹینشن نہ لیں، کیونکہ میں لائی ہوں آپ کے لیے بہت سارا گڈ میوزک اور پازیٹو وائبز!"
[Roman Urdu: "Islam-o-Alaikum! Kya haal hain aap sab ke? Main hoon aap ki host RJ Fareeha, aur aap sun rahe hain FM 104. Umeed hai aap ka din bohat zabardast guzar raha hoga. Agar aap traffic mein phanse hain ya kaam se thak gaye hain, toh bilkul tension na lein, kyunki main layi hoon aap ke liye bohat saara good music aur positive vibes!"]
[SFX: Station Laser Whoosh into Song 1 Intro Ramp]`,
            soundEffects: ["Rubab Station Sweeper", "Sub-Bass Drop", "FM 104 Frequency Zing"],
            audioBed: "Dholak & Acoustic Guitar Morning Bed (115 BPM)",
            hostNotes: "Warm, authentic Urdu radio greeting with high positive vocal energy by RJ Fareeha. Hit the music post seamlessly."
          },
          {
            id: "seg-2",
            segmentIndex: 2,
            segmentType: "MUSIC_TRANSITION",
            title: "Tajdar-e-Haram transitioning to Afreen Afreen",
            subtitle: "Coke Studio Sufi Qawwali to Pop Segue",
            durationSeconds: 100,
            startTimeFormatted: "00:35",
            endTimeFormatted: "02:15",
            icon: "Music",
            badgeColor: "slate",
            musicTracks: [
              {
                title: "Tajdar-e-Haram",
                artist: "Atif Aslam (Coke Studio Season 8)",
                genre: "Sufi Qawwali Anthem",
                bpm: 88,
                durationSeconds: 50,
                introRampSeconds: 8,
                outroFadeSeconds: 6,
                transitionType: "Harmonium Drone & Clapping Ramp",
                audioUrl: "/audio/tajdar-e-haram.mp3"
              },
              {
                title: "Afreen Afreen",
                artist: "Rahat Fateh Ali Khan & Momina Mustehsan (Coke Studio Season 9)",
                genre: "Qawwali Pop",
                bpm: 92,
                durationSeconds: 50,
                introRampSeconds: 8,
                outroFadeSeconds: 6,
                transitionType: "Tabla Theka into Vocal Alaap",
                audioUrl: "/audio/afreen-afreen.mp3"
              }
            ],
            transitionDescription: "Tajdar-e-Haram harmonium swell and clapping crescendo smoothly segues into the iconic tabla theka and vocal alaap of Afreen Afreen."
          },
          {
            id: "seg-3",
            segmentIndex: 3,
            segmentType: "RJ_BANTER",
            title: "AI RJ Banter (Stress Buster Discussion)",
            subtitle: "Listeners WhatsApp Voice Notes Topic",
            durationSeconds: 45,
            startTimeFormatted: "02:15",
            endTimeFormatted: "03:00",
            icon: "Mic",
            badgeColor: "purple",
            spokenScript: `[SFX: Lo-Fi Tabla & Keyboard Bed Fade-In]
"اچھا جی، روٹین کے کاموں سے تو ہم سب ہی بور ہو جاتے ہیں، ہے نا؟ تو آج کا ٹاپک بہت سمپل ہے۔ آپ مجھے بتائیں گے کہ آپ کا فیورٹ اسٹرس بریکر کیا ہے؟ کیا وہ دوستوں کے ساتھ چائے کی بیٹھک ہے، کوئی اچھی سی مووی دیکھنا، یا پھر مزےدار سا کھانا؟ جلدی سے اپنا فون اٹھائیں اور مجھے اپنے واٹس ایپ وائس نوٹس بھیجیں۔ میں آپ کے میسجز براہِ راست شو میں پلے کروں گی!"
[Roman Urdu: "Acha jee, routine ke kaamon se toh hum sab hi bore ho jaate hain, hai na? Toh aaj ka topic bohat simple hai. Aap mujhe batayein ge ke aap ka favorite stress breaker kya hai? Kya woh doston ke saath chai ki baithak hai, koi achi si movie dekhna, ya phir mazedar sa khaana? Jaldi se apna phone uthayein aur mujhe apne WhatsApp voice notes bhejein. Main aap ke messages barah-e-raast show mein play karoon gi!"]
[SFX: Fast Radio Chime Stutter]`,
            soundEffects: ["Studio WhatsApp Tone", "Radio News Gong", "Chai Cup Ting"],
            audioBed: "Groovy Urdu Fusion Strum Bed (108 BPM)",
            hostNotes: "Engage listeners directly as RJ Fareeha, ask for WhatsApp voice notes, keep delivery bubbly and relatable."
          },
          {
            id: "seg-4",
            segmentIndex: 4,
            segmentType: "COMMERCIAL_BREAK",
            title: "Commercial Ad Break (Pakistani Sponsors)",
            subtitle: "Authentic Brand Audio Spot (1 x 30s)",
            durationSeconds: 30,
            startTimeFormatted: "03:00",
            endTimeFormatted: "03:30",
            icon: "Megaphone",
            badgeColor: "slate",
            commercialAds: [
              {
                sponsor: "Tapal Danedar Tea",
                headline: "چائے بنی خوب جمی! ہر پاکستانی کے دل کی پکار، چائے بنے بس تپال دانے دار",
                copy: "Chai bani khoob jami! Har Pakistani ke dil ki pukaar: Chai bane, bas Tapal Danedar!",
                callToAction: "آج ہی تپال دانے دار کی کڑک چائے سے اپنی صبح کو خاص بنائیں!",
                durationSeconds: 30,
                audioUrl: "/ads/tapal.mp3"
              }
            ]
          },
          {
            id: "seg-5",
            segmentIndex: 5,
            segmentType: "SONG_OUTRO",
            title: "AI Song Outro & Listeners Voice Note Wrap",
            subtitle: "Back-Sell & Next Hit Track Tease",
            durationSeconds: 35,
            startTimeFormatted: "03:30",
            endTimeFormatted: "04:05",
            icon: "RadioReceiver",
            badgeColor: "blue",
            spokenScript: `[SFX: FM Station Sweeper 'آپ کی دھڑکن، آپ کی آواز']
"ویلکم بیک! گانا تو آپ نے انجوائے کر لیا، اب باری ہے آپ کے پیغامات کی۔ واٹس ایپ پر اتنے مزے مزے کے وائس نوٹس آ رہے ہیں کہ کیا بتاؤں۔ ایک لسنر نے کہا ہے کہ ان کا اسٹرس بریکر رات کی لانگ ڈرائیو ہے۔ کیا بات ہے، بالکل پرفیکٹ! چلیں اسی بات پر سنتے ہیں ایک اور زبردست ٹریک، آپ کہیں مت جائیے گا، سنتے رہیے ایف ایم ون او فور فریحہ کے ساتھ!"
[Roman Urdu: "Welcome back! Gaana toh aap ne enjoy kar liya, ab baari hai aap ke paighamaat ki. WhatsApp par itne mazay mazay ke voice notes aa rahe hain ke kya bataoon. Ek listener ne kaha hai ke unka stress breaker raat ki long drive hai. Kya बात hai, bilkul perfect! Chalein isi baat par sunte hain ek aur zabardast track, aap kahin mat jayiye ga, sunte rahiye FM 104 Fareeha ke saath!"]
[SFX: Stager Riser Transition into Next Block]`,
            soundEffects: ["Sub Sweeper", "Eastern Chime", "Impact Riser"],
            audioBed: "Atmospheric Ambient Sitar & Synth Bed (95 BPM)",
            hostNotes: "Smooth RJ Fareeha tone, recap listener voice notes, build excitement for the upcoming music track."
          }
        ]
      };
      stopAllAudioPlayback();
      setActivePlayingSegmentId(null);
      setRundown(fallbackRundown);
      setSelectedSegmentId("seg-1");
      prefetchShowVoices(fallbackRundown);
    } finally {
      if (runRef.current === run) {
        runRef.current = null;
        setIsLoading(false);
        setAgentThinkingTurn(null);
      }
    }
  };

  // Producer confirmed "Stop": cancel the request; the server sees the disconnect and aborts the agent.
  const handleStopGeneration = () => {
    const run = runRef.current;
    if (!run) return;
    runRef.current = null;
    run.controller.abort();
    setIsLoading(false);
    setAgentThinkingTurn(null);
    setAgentStopped(true);
    setFlowEvents(prev => [...prev, { type: "stopped" }]);
  };

  // Playback handlers
  const handlePlaySpeech = (segmentId: string, scriptText: string) => {
    if (!rundown) return;
    setError(null);
    stopAllAudioPlayback();
    setActivePlayingSegmentId(segmentId);
    setOnAir(true);
    playVoiceTrackSpeech(
      scriptText,
      rundown.stationConfig.personaTone || rundown.stationConfig.rjPersona,
      () => {
        setActivePlayingSegmentId(segmentId);
        setOnAir(true);
      },
      () => {
        setActivePlayingSegmentId(null);
      },
      (errMsg) => {
        setError(errMsg);
        setActivePlayingSegmentId(null);
        setOnAir(false);
      }
    );
  };

  const handleStopSpeech = () => {
    stopAllAudioPlayback();
    setActivePlayingSegmentId(null);
  };

  const handleUpdateScript = (segmentId: string, newScript: string) => {
    if (!rundown) return;
    const updatedSegments = rundown.segments.map((seg) => {
      if (seg.id === segmentId) {
        return { ...seg, spokenScript: newScript };
      }
      return seg;
    });
    setRundown({ ...rundown, segments: updatedSegments });
  };

  // Recalculates segment start and end timestamps dynamically when music tracks change
  const handleUpdateMusicTracks = (segmentId: string, updatedTracks: MusicTrack[]) => {
    if (!rundown) return;
    
    // Calculate new duration for segment 2 based on tracks
    const totalMusicSeconds = updatedTracks.reduce((sum, t) => sum + (t.durationSeconds || 210), 0);
    const effectiveMusicSeconds = Math.max(120, totalMusicSeconds);

    let currentSec = 0;
    const updatedSegments = rundown.segments.map((seg) => {
      const segDuration = seg.id === segmentId ? effectiveMusicSeconds : seg.durationSeconds;
      const startM = Math.floor(currentSec / 60);
      const startS = Math.round(currentSec % 60);
      const endSec = currentSec + segDuration;
      const endM = Math.floor(endSec / 60);
      const endS = Math.round(endSec % 60);

      currentSec = endSec;

      const formatT = (m: number, s: number) => `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;

      if (seg.id === segmentId) {
        return {
          ...seg,
          durationSeconds: effectiveMusicSeconds,
          musicTracks: updatedTracks,
          startTimeFormatted: formatT(startM, startS),
          endTimeFormatted: formatT(endM, endS)
        };
      }

      return {
        ...seg,
        startTimeFormatted: formatT(startM, startS),
        endTimeFormatted: formatT(endM, endS)
      };
    });

    setRundown({
      ...rundown,
      totalDurationSeconds: currentSec,
      targetDurationFormatted: `${Math.floor(currentSec / 60)}:${currentSec % 60 < 10 ? "0" : ""}${currentSec % 60}`,
      segments: updatedSegments
    });
  };

  // Recalculates segment start and end timestamps dynamically when commercial ads change
  const handleUpdateCommercialAds = (segmentId: string, updatedAds: CommercialAd[]) => {
    if (!rundown) return;
    
    const totalAdSeconds = updatedAds.reduce((sum, a) => sum + (a.durationSeconds || 15), 0);
    const effectiveAdSeconds = Math.max(15, totalAdSeconds);

    let currentSec = 0;
    const updatedSegments = rundown.segments.map((seg) => {
      const segDuration = seg.id === segmentId ? effectiveAdSeconds : seg.durationSeconds;
      const startM = Math.floor(currentSec / 60);
      const startS = Math.round(currentSec % 60);
      const endSec = currentSec + segDuration;
      const endM = Math.floor(endSec / 60);
      const endS = Math.round(endSec % 60);

      currentSec = endSec;

      const formatT = (m: number, s: number) => `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;

      if (seg.id === segmentId) {
        return {
          ...seg,
          durationSeconds: effectiveAdSeconds,
          commercialAds: updatedAds,
          startTimeFormatted: formatT(startM, startS),
          endTimeFormatted: formatT(endM, endS)
        };
      }

      return {
        ...seg,
        startTimeFormatted: formatT(startM, startS),
        endTimeFormatted: formatT(endM, endS)
      };
    });

    setRundown({
      ...rundown,
      totalDurationSeconds: currentSec,
      targetDurationFormatted: `${Math.floor(currentSec / 60)}:${currentSec % 60 < 10 ? "0" : ""}${currentSec % 60}`,
      segments: updatedSegments
    });
  };

  // Pre-fetch next block TTS on user action or music start
  // Switching RJ voice/provider: buffer the show's opening line in the new voice once the
  // producer settles on one (the player prefetches the rest as it plays).
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = subscribeToTtsSettings(() => {
      setIsNextUpliftConverted(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const opener = rundown?.segments.find(s => s.spokenScript && s.segmentType !== "MUSIC_TRANSITION" && s.segmentType !== "COMMERCIAL_BREAK");
        if (opener?.spokenScript) prefetchUpliftTTS(opener.spokenScript);
      }, 1000);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [rundown]);

  const handlePrefetchNextBlock = (nextSegmentId: string) => {
    if (!rundown) return;
    const target = rundown.segments.find(s => s.id === nextSegmentId || s.segmentType === "RJ_BANTER");
    if (target && target.spokenScript) {
      prefetchUpliftTTS(target.spokenScript).then(() => {
        setIsNextUpliftConverted(true);
      });
    }
  };

  // Auto-fits all segment block lengths exactly to their spoken voice duration or content length
  const handleAutoFitBlockLengths = () => {
    if (!rundown) return;

    let currentSec = 0;
    const updatedSegments = rundown.segments.map((seg) => {
      let duration = seg.durationSeconds;
      if (seg.spokenScript) {
        // Calculate spoken voice length
        const wordCount = seg.spokenScript.replace(/\[.*?\]/g, "").trim().split(/\s+/).filter(Boolean).length;
        duration = Math.max(15, Math.round((wordCount / 130) * 60));
      } else if (seg.musicTracks && seg.musicTracks.length > 0) {
        duration = seg.musicTracks.reduce((sum, t) => sum + (t.durationSeconds || 180), 0);
      } else if (seg.commercialAds && seg.commercialAds.length > 0) {
        duration = seg.commercialAds.reduce((sum, a) => sum + (a.durationSeconds || 45), 0);
      }

      const startM = Math.floor(currentSec / 60);
      const startS = Math.round(currentSec % 60);
      const endSec = currentSec + duration;
      const endM = Math.floor(endSec / 60);
      const endS = Math.round(endSec % 60);

      currentSec = endSec;

      const formatT = (m: number, s: number) => `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;

      return {
        ...seg,
        durationSeconds: duration,
        startTimeFormatted: formatT(startM, startS),
        endTimeFormatted: formatT(endM, endS)
      };
    });

    setRundown({
      ...rundown,
      totalDurationSeconds: currentSec,
      targetDurationFormatted: `${Math.floor(currentSec / 60)}:${currentSec % 60 < 10 ? "0" : ""}${currentSec % 60}`,
      segments: updatedSegments
    });
  };

  const formatLength = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")}`;
  const voiceMismatch =
    rundown?.host && !isLoading && (rundown.host.name !== selectedHost.name || rundown.host.gender !== selectedHost.gender);

  return (
    <div id="ai-radio-jockey-app" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-white">
      <Header
        onAir={onAir}
        setOnAir={setOnAir}
        stationName={rundown?.stationConfig?.stationName || "FM 100 Pakistan"}
        frequency={rundown?.stationConfig?.frequencyOrTagline || ""}
        totalDurationSeconds={rundown?.totalDurationSeconds}
      />

      {/* Bottom padding leaves room for the sticky player */}
      <main className={`flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-6 space-y-6 ${rundown ? "pb-32" : "pb-10"}`}>
        {error && (
          <div id="uplift-error-alert" role="alert" className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl border border-red-900/70 bg-red-950/50 text-sm text-red-200">
            <span className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" />
              <span className="break-words"><span className="font-medium text-red-100">Voice unavailable.</span> {error}</span>
            </span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="shrink-0 p-0.5 rounded text-red-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <ProducerDashboard
          onGenerate={handleGenerate}
          onStop={handleStopGeneration}
          isLoading={isLoading}
          hasShow={Boolean(rundown)}
          initialConfig={rundown?.stationConfig}
        />

        <AgentTracePanel
          steps={agentSteps}
          isRunning={isLoading}
          thinkingTurn={agentThinkingTurn}
          startedAt={agentStartedAt}
          fallbackReason={agentFallbackReason}
          stopped={agentStopped}
          flowEvents={flowEvents}
          runKey={runKey}
          voiceStatus={voiceStatus}
        />

        {!rundown && !isLoading && agentSteps.length === 0 && (
          <section className="border border-dashed border-slate-800 rounded-2xl px-6 py-10 text-center space-y-2">
            <h2 className="text-sm font-semibold text-slate-200">No show yet</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              Choose a station and host above, then press <span className="text-slate-200 font-medium">Generate show</span>.
              The agent takes about a minute; you can follow every step here and stop it at any time.
            </p>
          </section>
        )}

        {rundown && (
          <section aria-labelledby="show-heading" className="space-y-4">
            {/* Show header */}
            <div className="space-y-3">
              <div>
                <p className="text-xs text-slate-400">
                  {rundown.stationConfig.stationName} · {rundown.stationConfig.city}
                </p>
                <h2 id="show-heading" className="text-xl font-semibold text-white mt-0.5">{rundown.blockTitle}</h2>
                <p className="text-sm text-slate-400 mt-1.5 max-w-3xl leading-relaxed">{rundown.producerSummary}</p>
              </div>
              <dl className="flex flex-wrap gap-2 text-xs">
                {[
                  ["Length", formatLength(rundown.totalDurationSeconds)],
                  ["Host", rundown.host?.name ?? rundown.stationConfig.rjPersona.split(" - ")[0]],
                  ["Segments", String(rundown.segments.length)],
                  ...(rundown.stationConfig.currentWeather ? [["Weather", rundown.stationConfig.currentWeather.split(" (")[0]]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-800 bg-slate-900/60">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-slate-200 font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Voice/script mismatch: the selected voice differs from the host the script was written for */}
            {voiceMismatch && rundown.host && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-800/60 bg-amber-950/30 text-sm text-amber-100">
                <span>
                  Written for <strong>{rundown.host.name}</strong>, but <strong>{selectedHost.name}</strong> is selected. Regenerate so the
                  name and Urdu grammar match the voice.
                </span>
                <button
                  type="button"
                  onClick={() => lastPayloadRef.current && handleGenerate(lastPayloadRef.current)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate for {selectedHost.name}
                </button>
              </div>
            )}

            <div className="space-y-3">
              {rundown.segments.map((segment: RundownSegment) => (
                <SegmentCard
                  key={segment.id}
                  segment={segment}
                  stationConfig={rundown.stationConfig}
                  isSelected={selectedSegmentId === segment.id}
                  isPlaying={activePlayingSegmentId === segment.id}
                  onPlaySpeech={handlePlaySpeech}
                  onStopSpeech={handleStopSpeech}
                  onUpdateScript={handleUpdateScript}
                  onUpdateMusicTracks={handleUpdateMusicTracks}
                  onUpdateCommercialAds={handleUpdateCommercialAds}
                  onPrefetchNextBlock={handlePrefetchNextBlock}
                  isNextUpliftConverted={isNextUpliftConverted}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className={`border-t border-slate-900 px-4 py-6 text-center text-xs text-slate-500 ${rundown ? "mb-20" : ""}`}>
        Awaaz.fm · Urdu RJ Show Agent · Built with Gemini
      </footer>

      {/* Sticky show player */}
      {rundown && (
        <VisualTimeline
          key={rundown.id}
          rundown={rundown}
          selectedSegmentId={selectedSegmentId}
          onSelectSegment={id => setSelectedSegmentId(id)}
          activePlayingSegmentId={activePlayingSegmentId}
          setActivePlayingSegmentId={setActivePlayingSegmentId}
          onPrefetchNextBlock={handlePrefetchNextBlock}
          isNextUpliftConverted={isNextUpliftConverted}
          onAutoFitBlockLengths={handleAutoFitBlockLengths}
        />
      )}
    </div>
  );
}

export default App;
