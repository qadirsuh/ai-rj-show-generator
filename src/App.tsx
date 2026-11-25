import React, { useState, useEffect, useRef } from "react";
import { Header } from "./components/Header";
import { ProducerDashboard } from "./components/ProducerDashboard";
import { VisualTimeline } from "./components/VisualTimeline";
import { SegmentCard } from "./components/SegmentCard";
import { ShowBlockRundown, RundownSegment, GenerateRequestPayload, MusicTrack, CommercialAd, AgentTraceStep, AgentStreamEvent } from "./types";
import { AgentTracePanel } from "./components/AgentTracePanel";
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
  useEffect(() => subscribeToTtsSettings(setTtsSettingsState), []);
  // The RJ whose voice is selected right now — scripts are written for this host.
  const selectedHost = hostForVoice(ttsSettings.provider, ttsSettings.voice);

  // Initialize with authentic Pakistani Urdu FM 100 station configuration on first load.
  // Guarded so React StrictMode's double effect run in dev doesn't start two agent runs.
  const initialGenerateStarted = useRef(false);
  useEffect(() => {
    if (!initialGenerateStarted.current) {
      initialGenerateStarted.current = true;
      handleGenerate({
        stationName: "FM 100 Pakistan",
        city: "Karachi, Pakistan",
        rjPersona: "RJ Fareeha - Subha Bakhair Chai & Masti",
        realTimeTopic: "Stress buster & WhatsApp voice notes",
        currentWeather: "31°C, Warm sea breeze with bright sunshine",
        musicGenre: "Pakistani Pop, Coke Studio & Classic Hits",
        frequencyOrTagline: "Pakistan's #1 Hit Radio (104.0 FM)"
      });
    }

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
        body: JSON.stringify(payload)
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

      setRundown(data);
      if (data.segments && data.segments.length > 0) {
        setSelectedSegmentId(data.segments[0].id);
        // Prefetch Segment 3 uplift TTS
        const seg3 = data.segments.find(s => s.id === "seg-3" || s.segmentType === "RJ_BANTER");
        if (seg3 && seg3.spokenScript) {
          prefetchUpliftTTS(seg3.spokenScript).then(() => {
            setIsNextUpliftConverted(true);
          });
        }
      }
    } catch (err: any) {
      console.error("Error generating rundown:", err);
      setAgentFallbackReason(err?.message || "network error");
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
      setRundown(fallbackRundown);
      setSelectedSegmentId("seg-1");

      // Background prefetch
      if (fallbackRundown.segments[2]?.spokenScript) {
        prefetchUpliftTTS(fallbackRundown.segments[2].spokenScript).then(() => {
          setIsNextUpliftConverted(true);
        });
      }
    } finally {
      setIsLoading(false);
      setAgentThinkingTurn(null);
    }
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
  // Switching RJ voice/provider: re-buffer the banter segment in the new voice
  useEffect(() => {
    return subscribeToTtsSettings(() => {
      setIsNextUpliftConverted(false);
      const banter = rundown?.segments.find(s => s.segmentType === "RJ_BANTER");
      if (banter?.spokenScript) {
        prefetchUpliftTTS(banter.spokenScript).then(audio => {
          if (audio) setIsNextUpliftConverted(true);
        });
      }
    });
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

  return (
    <div id="ai-radio-jockey-app" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-white">
      {/* Studio Header */}
      <Header
        onAir={onAir}
        setOnAir={setOnAir}
        stationName={rundown?.stationConfig?.stationName || "FM 100 Pakistan"}
        frequency={rundown?.stationConfig?.frequencyOrTagline || "Live Feed"}
        totalDurationSeconds={rundown?.totalDurationSeconds || 900}
      />

      {/* Main Studio Workstation */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Error notification banner if any (HIGH VISIBILITY RED) */}
        {error && (
          <div 
            id="uplift-error-alert" 
            role="alert"
            className="bg-red-950/90 border-2 border-red-500 text-red-100 px-5 py-4 rounded-xl flex items-start justify-between gap-4 text-sm shadow-2xl shadow-red-950/70 animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex items-start gap-3.5">
              <div className="p-2 rounded-lg bg-red-900/80 border border-red-500 text-red-200 shrink-0 mt-0.5">
                <AlertCircle className="w-5 h-5 text-red-300" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="bg-red-500 text-black font-black text-[10px] px-2 py-0.5 rounded tracking-wider uppercase">
                    ERROR
                  </span>
                  <span className="font-bold text-red-300 text-xs tracking-wider uppercase">
                    Text-to-Speech
                  </span>
                </div>
                <div className="text-red-100 text-sm font-semibold leading-relaxed select-text font-mono">
                  {error}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-400 hover:text-white p-1 rounded-lg hover:bg-red-900/60 transition shrink-0"
              title="Dismiss error"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Section 1: Producer Parameter Control Deck */}
        <ProducerDashboard
          onGenerate={handleGenerate}
          isLoading={isLoading}
          initialConfig={rundown?.stationConfig}
        />

        {/* Live view of the Program Director agent's tool calls */}
        <AgentTracePanel
          steps={agentSteps}
          isRunning={isLoading}
          thinkingTurn={agentThinkingTurn}
          startedAt={agentStartedAt}
          fallbackReason={agentFallbackReason}
        />

        {rundown && (
          <div className="space-y-6">
            {/* Producer Summary Callout */}
            <div className="bg-slate-900/70 border border-slate-800/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex items-start sm:items-center gap-2.5">
                <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <strong className="text-white">Producer Summary:</strong> {rundown.producerSummary}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-slate-400">
                <span>Block ID: {rundown.id}</span>
                <span>•</span>
                <span className="text-emerald-400 font-bold">5 of 5 Segments Structured</span>
              </div>
            </div>

            {/* Section 2: Show Segments */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Show Segments
                  </h3>
                </div>
                <div className="text-xs font-mono text-slate-400">
                  Exact Order: Station ID → Music → Banter → Commercials → Outro
                </div>
              </div>

              <div className="space-y-4">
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
            </div>

            {/* Voice/script mismatch: the selected RJ voice differs from the host the script was written for */}
            {rundown.host && !isLoading && (rundown.host.name !== selectedHost.name || rundown.host.gender !== selectedHost.gender) && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-700/60 bg-amber-950/40 text-xs text-amber-100">
                <span>
                  This script was written for <strong>{rundown.host.name}</strong> ({rundown.host.gender}), but the selected voice is{" "}
                  <strong>{selectedHost.name}</strong> ({selectedHost.gender}). Regenerate so the name and Urdu grammar match the voice.
                </span>
                <button
                  type="button"
                  onClick={() => lastPayloadRef.current && handleGenerate(lastPayloadRef.current)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate for {selectedHost.name}
                </button>
              </div>
            )}

            {/* Section 3: Visual Timeline Master Continuous Player (PREVIEW PLAYER ONLY - NO AUTO SCROLLING) */}
            <VisualTimeline
              rundown={rundown}
              selectedSegmentId={selectedSegmentId}
              onSelectSegment={(id) => {
                setSelectedSegmentId(id);
                // Preview player only: DO NOT scroll up to the block card
              }}
              activePlayingSegmentId={activePlayingSegmentId}
              setActivePlayingSegmentId={setActivePlayingSegmentId}
              onPrefetchNextBlock={handlePrefetchNextBlock}
              isNextUpliftConverted={isNextUpliftConverted}
              onAutoFitBlockLengths={handleAutoFitBlockLengths}
            />
          </div>
        )}
      </main>

      {/* Studio Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 px-4 py-6 text-center text-xs font-mono text-slate-400">
        <p>Awaaz Agent • AI program director for Pakistani FM radio • Built with Gemini</p>
      </footer>
    </div>
  );
}

export default App;
