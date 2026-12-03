import { findRjVoice, DEFAULT_RJ_VOICE_KEY, RJ_VOICES, rjVoiceGender } from "../data/rjVoices";

/**
 * Web Audio API synthesizer for studio broadcast SFX, radio sweepers, stingers, and audio beds.
 * Provides authentic radio sound effects and Urdu FM station jingles synthesized dynamically.
 */

let audioCtx: AudioContext | null = null;
let currentHtmlAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export const SoundFX = {
  // Deep punchy sub-bass stinger with pitch envelope
  playStinger: () => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(35, ctx.currentTime + 0.4);
      
      gain.gain.setValueAtTime(0.7, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // High-energy laser sweeper / whoosh
  playSweeper: () => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.45);
      
      gain.gain.setValueAtTime(0.35, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // News ticker chime / studio bell
  playNewsChime: () => {
    try {
      const ctx = getAudioContext();
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08);
        
        gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.08);
        gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.08 + 0.5);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(ctx.currentTime + i * 0.08);
        osc.stop(ctx.currentTime + i * 0.08 + 0.5);
      });
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // Urdu FM Rubab / Sitar Harmonic Chime (Eastern Modal Pentatonic Scale)
  playRubabChime: () => {
    try {
      const ctx = getAudioContext();
      // Eastern Raag Bhupali / Khamaj inspired harmonic sequence: C4 (261.63), E4 (329.63), G4 (392.00), A4 (440.00), C5 (523.25)
      const notes = [261.63, 329.63, 392.00, 440.00, 523.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const subHarmonic = ctx.createOscillator();
        const gain = ctx.createGain();

        // Plucked string harmonic overtone
        osc.type = "triangle";
        subHarmonic.type = "sine";
        
        const noteStart = ctx.currentTime + idx * 0.11;
        osc.frequency.setValueAtTime(freq, noteStart);
        subHarmonic.frequency.setValueAtTime(freq * 2, noteStart);

        gain.gain.setValueAtTime(0, noteStart);
        gain.gain.linearRampToValueAtTime(0.28, noteStart + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.7);

        osc.connect(gain);
        subHarmonic.connect(gain);
        gain.connect(ctx.destination);

        osc.start(noteStart);
        subHarmonic.start(noteStart);
        osc.stop(noteStart + 0.7);
        subHarmonic.stop(noteStart + 0.7);
      });
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // Dholak / Tabla Sub-Bass Stinger (Authentic Bayan resonance + Dayan slap)
  playTablaStinger: () => {
    try {
      const ctx = getAudioContext();
      // 1. Bayan bass pitch drop (Ghe / Dha)
      const bayanOsc = ctx.createOscillator();
      const bayanGain = ctx.createGain();
      bayanOsc.type = "sine";
      bayanOsc.frequency.setValueAtTime(95, ctx.currentTime);
      bayanOsc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.35);
      bayanGain.gain.setValueAtTime(0.7, ctx.currentTime);
      bayanGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      bayanOsc.connect(bayanGain);
      bayanGain.connect(ctx.destination);
      bayanOsc.start();
      bayanOsc.stop(ctx.currentTime + 0.5);

      // 2. Dayan high rim slap (Ta / Tin)
      const dayanOsc = ctx.createOscillator();
      const dayanGain = ctx.createGain();
      dayanOsc.type = "triangle";
      dayanOsc.frequency.setValueAtTime(293.66, ctx.currentTime); // D4 Dayan tuning
      dayanGain.gain.setValueAtTime(0.45, ctx.currentTime);
      dayanGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      dayanOsc.connect(dayanGain);
      dayanGain.connect(ctx.destination);
      dayanOsc.start();
      dayanOsc.stop(ctx.currentTime + 0.22);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // Urdu Khabarnama / News Headline Broadcast Gong
  playUrduNewsGong: () => {
    try {
      const ctx = getAudioContext();
      [110, 220, 330, 440, 587.33].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, ctx.currentTime);
        gain.gain.setValueAtTime(0.25 / (i + 1), ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 1.6);
      });
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // FM 100 / FM 101 Radio Frequency Sweep
  playFM100Sweeper: () => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(200, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(3200, ctx.currentTime + 0.3);
      filter.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.6);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // Synthesized FM 100/101 Urdu Station ID Jingle
  playUrduStationJingleSample: () => {
    try {
      SoundFX.playFM100Sweeper();
      setTimeout(() => {
        SoundFX.playRubabChime();
      }, 300);
      setTimeout(() => {
        SoundFX.playTablaStinger();
      }, 850);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // Vinyl spinback / brake sound
  playVinylSpinback: () => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "triangle";
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.35);
      
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  },

  // On-Air Mic Click / Talkback chime
  playMicClick: () => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  }
};

/**
 * Convert common English radio words and digits into Urdu phonetics before sending to TTS
 */
export function convertEnglishToUrduPhonetics(text: string): string {
  if (!text) return "";
  let result = text;

  const replacements: Array<[RegExp, string]> = [
    [/FM\s*104/gi, "ایف ایم ون او فور"],
    [/FM\s*100\s*Pakistan/gi, "ایف ایم ون ہنڈریڈ پاکستان"],
    [/FM\s*100/gi, "ایف ایم ون ہنڈریڈ"],
    [/FM\s*101/gi, "ایف ایم ون او ون"],
    [/FM\s*91/gi, "ایف ایم نائنٹی ون"],
    [/FM\s*107/gi, "ایف ایم ون او سیون"],
    [/\bFM\b/gi, "ایف ایم"],
    [/\bFareeha\b/gi, "فریحہ"],
    [/\bPakistan\b/gi, "پاکستان"],
    [/\bKarachi\b/gi, "کراچی"],
    [/\bLahore\b/gi, "لاہور"],
    [/\bIslamabad\b/gi, "اسلام آباد"],
    [/\bRawalpindi\b/gi, "راولپنڈی"],
    [/\bMultan\b/gi, "ملتان"],
    [/\bPeshawar\b/gi, "پشاور"],
    [/\bLive\b/gi, "لائیو"],
    [/\bNon-stop\b/gi, "نان اسٹاپ"],
    [/\bNonstop\b/gi, "نان اسٹاپ"],
    [/\bWhatsApp\b/gi, "واٹس ایپ"],
    [/\bVoice Note\b/gi, "وائس نوٹ"],
    [/\bVoice Notes\b/gi, "وائس نوٹس"],
    [/\bSocial Media\b/gi, "سوشل میڈیا"],
    [/\bShow\b/gi, "شو"],
    [/\bStudio\b/gi, "اسٹوڈیو"],
    [/\bCommercial\b/gi, "کمرشل"],
    [/\bCommercials\b/gi, "کمرشلز"],
    [/\bBreak\b/gi, "بریک"],
    [/\bTraffic\b/gi, "ٹریفک"],
    [/\bOnline\b/gi, "آن لائن"],
    [/\bRadio\b/gi, "ریڈیو"],
    [/\bCallers\b/gi, "کالرز"],
    [/\bCaller\b/gi, "کالر"],
    [/\bApp\b/gi, "ایپ"],
    [/\bDownload\b/gi, "ڈاؤنلوڈ"],
    [/\bDiscount\b/gi, "ڈسکاؤنٹ"],
    [/\bPromo Code\b/gi, "پرومو کوڈ"],
    [/\bRJ\b/gi, "آر جے"],
    [/\bDJ\b/gi, "ڈی جے"],
    [/\bMusic\b/gi, "میوزک"],
    [/\bHits\b/gi, "ہٹس"],
    [/\bHit\b/gi, "ہٹ"],
    [/\bPop\b/gi, "پاپ"],
    [/\bTrack\b/gi, "ٹریک"],
    [/\bTracks\b/gi, "ٹریکس"],
    [/\bSong\b/gi, "سونگ"],
    [/\bSongs\b/gi, "سونگز"],
    [/\bFavorite\b/gi, "فیورٹ"],
    [/\bSuper\b/gi, "سپر"],
    [/\bStar\b/gi, "اسٹار"],
    [/\bLucky Draw\b/gi, "لکی ڈرا"],
    [/\bSpecial\b/gi, "اسپیشل"]
  ];

  for (const [pattern, urduWord] of replacements) {
    result = result.replace(pattern, urduWord);
  }

  return result;
}

/**
 * Clean script of production bracket cues for speech synthesis
 */
export function cleanScriptForAudio(script: string, preferRomanUrdu = false): string {
  // If Roman Urdu is preferred and script contains [Roman Urdu: "..."], extract that
  if (preferRomanUrdu) {
    const romanMatch = script.match(/\[Roman Urdu:\s*"?([^"\]]+)"?\]/i);
    if (romanMatch && romanMatch[1]) {
      return romanMatch[1].trim();
    }
  }

  // Otherwise clean out bracket tags
  const textWithoutTags = script
    .replace(/\[Roman Urdu:[^\]]*\]/gi, "")
    .replace(/\[SFX:[^\]]*\]/gi, "")
    .replace(/\[Bed:[^\]]*\]/gi, "")
    .replace(/\[Host:[^\]]*\]/gi, "")
    .replace(/\[Note:[^\]]*\]/gi, "")
    .replace(/\[Sound Effect:[^\]]*\]/gi, "")
    .replace(/"/g, "")
    .trim();

  // If it's Urdu, also convert any leftover English words (like FM 100) to Urdu phonetics
  if (isUrduScript(textWithoutTags)) {
    return convertEnglishToUrduPhonetics(textWithoutTags);
  }

  return textWithoutTags;
}

/**
 * Detect whether text contains Urdu / Arabic characters or South Asian cues
 */
export function isUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text) || /assalam|shukriya|mausam|khabar|aap sun rahe/i.test(text);
}

// In-memory audio cache for pre-converted Uplift AI TTS
const ttsAudioCache = new Map<string, string>();
const ttsFetchPromises = new Map<string, Promise<string | null>>();

// ---------------------------------------------------------------------------
// Voice provider settings (Uplift AI or ElevenLabs + RJ voice)
// ---------------------------------------------------------------------------
export type TtsProvider = "uplift" | "elevenlabs";
/** Key of a voice in RJ_VOICES (src/data/rjVoices.ts). */
export type TtsVoice = string;
export interface TtsSettings { provider: TtsProvider; voice: TtsVoice }

const TTS_SETTINGS_KEY = "rj-tts-settings";
let ttsSettings: TtsSettings = (() => {
  try {
    // Every visit starts on ElevenLabs (Uplift is opt-in per session); the last ElevenLabs voice is kept.
    const saved = JSON.parse(localStorage.getItem(TTS_SETTINGS_KEY) || "null");
    if (saved && findRjVoice(saved.voice)) return { provider: "elevenlabs", voice: saved.voice };
  } catch (e) {}
  return { provider: "elevenlabs", voice: DEFAULT_RJ_VOICE_KEY };
})();
const ttsSettingsListeners = new Set<(s: TtsSettings) => void>();

export function getTtsSettings(): TtsSettings {
  return ttsSettings;
}

export function setTtsSettings(update: Partial<TtsSettings>) {
  ttsSettings = { ...ttsSettings, ...update };
  try { localStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(ttsSettings)); } catch (e) {}
  ttsSettingsListeners.forEach(l => l(ttsSettings));
}

export function subscribeToTtsSettings(listener: (s: TtsSettings) => void): () => void {
  ttsSettingsListeners.add(listener);
  return () => { ttsSettingsListeners.delete(listener); };
}

/** Cache audio per provider + voice so switching voices never replays the old one. */
function ttsCacheKey(cleanedText: string, settings: TtsSettings = ttsSettings): string {
  const { provider, voice } = settings;
  return `${provider}:${provider === "elevenlabs" ? voice : "late-night-rj"}:${cleanedText}`;
}

function ttsRequest(cleanedText: string, settings: TtsSettings): Promise<Response> {
  return fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleanedText, provider: settings.provider, voice: settings.voice })
  });
}

export interface UpliftErrorInfo {
  /** Plain-language message with what to do next (shown to the producer). */
  message: string;
  status?: number;
  /** The provider's original error text. */
  raw?: string;
  /** Provider that failed, and the one to switch to. */
  provider: TtsProvider;
  switchTo: TtsProvider;
  timestamp: number;
}

export const TTS_PROVIDER_LABEL: Record<TtsProvider, string> = { elevenlabs: "ElevenLabs", uplift: "Uplift" };
const otherProvider = (p: TtsProvider): TtsProvider => (p === "uplift" ? "elevenlabs" : "uplift");

/** Turns provider errors (402 out of credit, 401 bad key, 429 busy…) into a clear next step. */
export function friendlyTtsError(raw: string, status: number | undefined, provider: TtsProvider): string {
  const name = TTS_PROVIDER_LABEL[provider];
  const other = TTS_PROVIDER_LABEL[otherProvider(provider)];
  const code = status ?? Number(raw.match(/\((\d{3})\)/)?.[1]);
  if (code === 402 || /payment required|quota|credit|insufficient|limit reached/i.test(raw)) {
    return `${name} is out of credit${provider === "uplift" ? " on its free plan" : ""}. Switch to ${other} and play again.`;
  }
  if (code === 401 || code === 403 || /api key|unauthori[sz]ed|invalid key/i.test(raw)) {
    return `${name} rejected the API key. Switch to ${other}, or check the key in .env.`;
  }
  if (code === 429) return `${name} is busy right now. Play again in a moment, or switch to ${other}.`;
  if (/connection|failed to fetch|network/i.test(raw)) {
    return `Couldn't reach ${name}. Check the connection and play again, or switch to ${other}.`;
  }
  return `${name} couldn't voice this segment. Play again, or switch to ${other}.`;
}

/**
 * Switch the voice provider after a failure. For ElevenLabs, keep the show's host if the catalog
 * has them (e.g. RJ Fareeha), otherwise a voice of the same gender, so the script still matches.
 */
export function switchTtsProvider(to: TtsProvider, host?: { name: string; gender: "male" | "female" }) {
  if (to === "uplift") return setTtsSettings({ provider: "uplift" });
  const voice =
    (host && RJ_VOICES.find(v => v.name === host.name)) ||
    (host && RJ_VOICES.find(v => rjVoiceGender(v) === host.gender)) ||
    findRjVoice(ttsSettings.voice) ||
    findRjVoice(DEFAULT_RJ_VOICE_KEY);
  setTtsSettings({ provider: "elevenlabs", voice: voice!.key });
}

type UpliftErrorListener = (err: UpliftErrorInfo) => void;
const upliftErrorListeners = new Set<UpliftErrorListener>();

export function subscribeToUpliftErrors(listener: UpliftErrorListener): () => void {
  upliftErrorListeners.add(listener);
  return () => {
    upliftErrorListeners.delete(listener);
  };
}

/** Reports a voice failure to every listener; returns the plain-language message. */
export function emitUpliftError(info: { message: string; status?: number; raw?: string; provider?: TtsProvider }): string {
  const provider = info.provider ?? ttsSettings.provider;
  const errPayload: UpliftErrorInfo = {
    message: friendlyTtsError(info.message, info.status, provider),
    status: info.status,
    raw: info.raw ?? info.message,
    provider,
    switchTo: otherProvider(provider),
    timestamp: Date.now()
  };
  upliftErrorListeners.forEach((fn) => {
    try {
      fn(errPayload);
    } catch (e) {
      console.error("Error in uplift error listener:", e);
    }
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("uplift-tts-error", { detail: errPayload }));
  }
  return errPayload.message;
}

let activeMusicInterval: number | null = null;
let activeMusicGain: GainNode | null = null;

/**
 * Pre-fetch and cache Uplift AI TTS audio in the background
 * Called when music or preceding segments start playing
 */
export async function prefetchUpliftTTS(script: string, preferRomanUrdu = false): Promise<string | null> {
  const cleanedText = cleanScriptForAudio(script, preferRomanUrdu);
  const ttsSnapshot = getTtsSettings();
  const cacheKey = ttsCacheKey(cleanedText, ttsSnapshot);
  if (!cleanedText) return null;

  if (ttsAudioCache.has(cacheKey)) {
    return ttsAudioCache.get(cacheKey)!;
  }

  if (ttsFetchPromises.has(cacheKey)) {
    return ttsFetchPromises.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    try {
      const response = await ttsRequest(cleanedText, ttsSnapshot);

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.audioData) {
          ttsAudioCache.set(cacheKey, data.audioData);
          return data.audioData as string;
        } else {
          const errMsg = data.message || data.error || "Uplift AI prefetch failed";
          emitUpliftError({ message: errMsg, status: response.status, provider: ttsSnapshot.provider });
        }
      } else {
        let errMsg = `Uplift AI Error (${response.status})`;
        try {
          const errData = await response.json();
          errMsg = errData.message || errData.error || errMsg;
        } catch (e) {}
        emitUpliftError({ message: errMsg, status: response.status, provider: ttsSnapshot.provider });
      }
    } catch (err: any) {
      console.warn("Background Uplift AI prefetch exception:", err);
      emitUpliftError({ message: `connection error: ${err.message || err}`, provider: ttsSnapshot.provider });
    } finally {
      ttsFetchPromises.delete(cacheKey);
    }
    return null;
  })();

  ttsFetchPromises.set(cacheKey, fetchPromise);
  return fetchPromise;
}

export function isUpliftTTSCached(script: string, preferRomanUrdu = false): boolean {
  const cleanedText = cleanScriptForAudio(script, preferRomanUrdu);
  return ttsAudioCache.has(ttsCacheKey(cleanedText));
}

/**
 * Synthesizes an energetic Pakistani / Urdu radio musical groove for the music block preview
 */
export function playSynthesizedMusicPreview(trackTitle: string, bpm = 118, onEnd?: () => void): () => void {
  stopMusicPlayback();
  try {
    const ctx = getAudioContext();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.22, ctx.currentTime);
    masterGain.connect(ctx.destination);
    activeMusicGain = masterGain;

    const beatInterval = (60 / Math.max(80, Math.min(140, bpm))) * 1000;
    
    // Raag Bhupali / Pop chord progressions: C major / A minor / F major / G major
    const chords = [
      [261.63, 329.63, 392.00, 523.25], // C - E - G - C
      [220.00, 261.63, 329.63, 440.00], // A - C - E - A
      [174.61, 220.00, 261.63, 349.23], // F - A - C - F
      [196.00, 246.94, 293.66, 392.00]  // G - B - D - G
    ];

    let step = 0;

    activeMusicInterval = window.setInterval(() => {
      if (!activeMusicGain) return;
      const now = ctx.currentTime;
      const currentChord = chords[Math.floor(step / 4) % chords.length];
      const chordNote = currentChord[step % currentChord.length];

      // Plucked melody / sitar note
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = step % 2 === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(chordNote, now);
      
      noteGain.gain.setValueAtTime(0, now);
      noteGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + (beatInterval / 1000) * 0.9);

      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start(now);
      osc.stop(now + (beatInterval / 1000));

      // Dholak / Tabla Bayan kick on downbeats (step 0 and 2)
      if (step % 2 === 0) {
        const kickOsc = ctx.createOscillator();
        const kickGain = ctx.createGain();
        kickOsc.type = "sine";
        kickOsc.frequency.setValueAtTime(100, now);
        kickOsc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
        kickGain.gain.setValueAtTime(0.35, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        kickOsc.connect(kickGain);
        kickGain.connect(masterGain);
        kickOsc.start(now);
        kickOsc.stop(now + 0.25);
      }

      // Tabla Dayan clap on backbeat
      if (step % 2 === 1) {
        const snareOsc = ctx.createOscillator();
        const snareGain = ctx.createGain();
        snareOsc.type = "triangle";
        snareOsc.frequency.setValueAtTime(320, now);
        snareGain.gain.setValueAtTime(0.15, now);
        snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        snareOsc.connect(snareGain);
        snareGain.connect(masterGain);
        snareOsc.start(now);
        snareOsc.stop(now + 0.12);
      }

      step++;
    }, beatInterval / 2);

    return stopMusicPlayback;
  } catch (e) {
    console.warn("Music synthesizer error:", e);
    return () => {};
  }
}

let activeSongAudio: HTMLAudioElement | null = null;
let activeSongTimer: number | null = null;

/**
 * Estimates realistic spoken duration in seconds based on script text length
 * Standard conversational broadcast rate: ~2.2 words/sec + 2.5s buffer for intro/outro
 */
export function estimateSpokenDurationSeconds(script: string): number {
  if (!script) return 20;
  const cleaned = script
    .replace(/\[SFX:[^\]]*\]/gi, " ")
    .replace(/\[Bed:[^\]]*\]/gi, " ")
    .replace(/\[Audio Bed:[^\]]*\]/gi, " ")
    .replace(/\[Roman Urdu:[^\]]*\]/gi, " ")
    .replace(/\[Sound Effect:[^\]]*\]/gi, " ")
    .replace(/\[Cue:[^\]]*\]/gi, " ")
    .replace(/[^\w\s\u0600-\u06FF]/g, " ")
    .trim();

  const words = cleaned.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return 20;
  
  const estimated = Math.round(words.length / 2.2) + 3;
  return Math.max(15, Math.min(120, estimated));
}

const LOCAL_SONG_FILE_MAP: Record<string, string> = {
  "tajdar": "/audio/tajdar-e-haram.mp3",
  "afreen": "/audio/afreen-afreen.mp3",
  "pasoori": "/audio/pasoori.mp3",
  "tu jhoom": "/audio/tu-jhoom.mp3",
  "jhoom": "/audio/tu-jhoom.mp3",
  "kana yaari": "/audio/kana-yaari.mp3",
  "yaari": "/audio/kana-yaari.mp3",
  "chhaap tilak": "/audio/chhaap-tilak.mp3",
  "chaap tilak": "/audio/chhaap-tilak.mp3"
};

const LOCAL_AD_FILE_MAP: Record<string, string> = {
  "foodpanda": "/ads/foodpanda.mp3",
  "panda": "/ads/foodpanda.mp3",
  "shan": "/ads/shan.mp3",
  "easypaisa": "/ads/easypaisa.mp3",
  "easy paisa": "/ads/easypaisa.mp3",
  "tapal": "/ads/tapal.mp3",
  "danedar": "/ads/tapal.mp3",
  "zong": "/ads/zong.mp3",
  "bykea": "/ads/bykea.mp3",
  "meezan": "/ads/meezan.mp3"
};

export const REAL_AUDIO_FILE_DURATIONS: Record<string, number> = {
  "/audio/tajdar-e-haram.mp3": 50,
  "/audio/afreen-afreen.mp3": 50,
  "/audio/chhaap-tilak.mp3": 50,
  "/audio/pasoori.mp3": 45,
  "/audio/tu-jhoom.mp3": 50,
  "/audio/kana-yaari.mp3": 45,
  "/ads/bykea.mp3": 30,
  "/ads/easypaisa.mp3": 35,
  "/ads/foodpanda.mp3": 30,
  "/ads/meezan.mp3": 35,
  "/ads/shan.mp3": 30,
  "/ads/tapal.mp3": 30,
  "/ads/zong.mp3": 30
};

type DurationUpdateListener = (url: string, duration: number) => void;
const durationListeners: Set<DurationUpdateListener> = new Set();

export function onAudioDurationUpdated(listener: DurationUpdateListener): () => void {
  durationListeners.add(listener);
  return () => durationListeners.delete(listener);
}

/**
 * Dynamically probes the exact audio file duration in the browser
 */
export function probeAudioFileDuration(audioUrl: string): Promise<number> {
  return new Promise((resolve) => {
    if (!audioUrl) {
      resolve(180);
      return;
    }
    const tempAudio = new Audio();
    tempAudio.preload = "metadata";
    let isResolved = false;

    tempAudio.onloadedmetadata = () => {
      if (!isResolved) {
        isResolved = true;
        const dur = Math.round(tempAudio.duration);
        if (dur && !isNaN(dur) && dur > 0) {
          REAL_AUDIO_FILE_DURATIONS[audioUrl] = dur;
          durationListeners.forEach((l) => l(audioUrl, dur));
          resolve(dur);
        } else {
          resolve(REAL_AUDIO_FILE_DURATIONS[audioUrl] || 180);
        }
      }
    };

    tempAudio.onerror = () => {
      if (!isResolved) {
        isResolved = true;
        resolve(REAL_AUDIO_FILE_DURATIONS[audioUrl] || 180);
      }
    };

    // 4 second timeout fallback
    setTimeout(() => {
      if (!isResolved) {
        isResolved = true;
        resolve(REAL_AUDIO_FILE_DURATIONS[audioUrl] || 180);
      }
    }, 4000);

    tempAudio.src = audioUrl;
  });
}

/**
 * Auto-probe all static music and ad tracks on client start
 */
export function autoProbeAllAudioFiles(): void {
  if (typeof window === "undefined") return;
  const urls = Object.keys(REAL_AUDIO_FILE_DURATIONS);
  urls.forEach((url) => {
    probeAudioFileDuration(url);
  });
}

// Auto probe in browser context
if (typeof window !== "undefined") {
  setTimeout(() => {
    autoProbeAllAudioFiles();
  }, 500);
}

export function resolveRealTrackDuration(audioUrlOrTitle?: string, fallback = 180): number {
  if (!audioUrlOrTitle) return fallback;
  if (REAL_AUDIO_FILE_DURATIONS[audioUrlOrTitle]) {
    return REAL_AUDIO_FILE_DURATIONS[audioUrlOrTitle];
  }
  const lower = audioUrlOrTitle.toLowerCase();
  for (const [key, path] of Object.entries(LOCAL_SONG_FILE_MAP)) {
    if (lower.includes(key)) {
      return REAL_AUDIO_FILE_DURATIONS[path] || fallback;
    }
  }
  return fallback;
}

export function resolveRealAdDuration(audioUrlOrSponsor?: string, fallback = 30): number {
  if (!audioUrlOrSponsor) return fallback;
  if (REAL_AUDIO_FILE_DURATIONS[audioUrlOrSponsor]) {
    return REAL_AUDIO_FILE_DURATIONS[audioUrlOrSponsor];
  }
  const lower = audioUrlOrSponsor.toLowerCase();
  for (const [key, path] of Object.entries(LOCAL_AD_FILE_MAP)) {
    if (lower.includes(key)) {
      return REAL_AUDIO_FILE_DURATIONS[path] || fallback;
    }
  }
  return fallback;
}

export function estimateSpokenDuration(script: string): number {
  if (!script) return 15;
  const clean = script.replace(/\[.*?\]/g, "").trim();
  const words = clean.split(/\s+/).filter(Boolean).length;
  // Radio RJ conversational rate: ~2.3 words per second (138 WPM)
  return Math.max(12, Math.round(words / 2.3));
}

let activeAdAudio: HTMLAudioElement | null = null;
let activeAdTimer: number | null = null;
let currentPlaybackSessionId = 0;
const trackedAudioElements = new Set<HTMLAudioElement>();

export function stopCommercialAdPlayback() {
  if (activeAdTimer !== null) {
    clearTimeout(activeAdTimer);
    activeAdTimer = null;
  }
  if (activeAdAudio) {
    try {
      activeAdAudio.pause();
      activeAdAudio.currentTime = 0;
      activeAdAudio.src = "";
    } catch (e) {}
    trackedAudioElements.delete(activeAdAudio);
    activeAdAudio = null;
  }
}

/**
 * Plays a real commercial radio ad audio file with authentic brand audio track and optional seek
 */
export function playCommercialAdAudioClip(
  ad: { sponsor: string; headline?: string; copy?: string; callToAction?: string; audioUrl?: string; durationSeconds?: number },
  onEnd?: () => void,
  seekSeconds = 0
): () => void {
  // 1. Hard stop ALL active audio, voices, and music first
  stopAllAudioPlayback();
  const sessionId = currentPlaybackSessionId;

  let resolvedAudioUrl = ad.audioUrl;
  if (!resolvedAudioUrl || (!resolvedAudioUrl.startsWith("/ads/") && !resolvedAudioUrl.startsWith("data:") && !resolvedAudioUrl.startsWith("blob:"))) {
    const keyString = `${ad.sponsor || ""} ${ad.headline || ""} ${ad.copy || ""}`.toLowerCase();
    for (const [key, path] of Object.entries(LOCAL_AD_FILE_MAP)) {
      if (keyString.includes(key)) {
        resolvedAudioUrl = path;
        break;
      }
    }
  }

  // Normalize /audio/ads/ to /ads/
  if (resolvedAudioUrl && resolvedAudioUrl.startsWith("/audio/ads/")) {
    resolvedAudioUrl = resolvedAudioUrl.replace("/audio/ads/", "/ads/");
  }

  // Fallback to default authentic ad audio if not matched
  if (!resolvedAudioUrl) {
    resolvedAudioUrl = "/ads/foodpanda.mp3";
  }

  try {
    const audio = new Audio(resolvedAudioUrl);
    activeAdAudio = audio;
    trackedAudioElements.add(audio);
    audio.volume = 0.95;

    const cleanup = () => {
      if (activeAdTimer !== null) {
        clearTimeout(activeAdTimer);
        activeAdTimer = null;
      }
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch (e) {}
      trackedAudioElements.delete(audio);
      if (activeAdAudio === audio) {
        activeAdAudio = null;
      }
    };

    audio.onended = () => {
      cleanup();
      if (sessionId === currentPlaybackSessionId && onEnd) onEnd();
    };

    audio.onerror = () => {
      console.warn("Commercial ad audio load error:", resolvedAudioUrl);
      cleanup();
      if (sessionId === currentPlaybackSessionId && onEnd) onEnd();
    };

    const applySeek = () => {
      try {
        if (seekSeconds > 0 && (!audio.duration || seekSeconds < audio.duration)) {
          audio.currentTime = seekSeconds;
        }
      } catch (e) {}
    };

    if (seekSeconds > 0) {
      if (audio.readyState >= 1) {
        applySeek();
      } else {
        audio.onloadedmetadata = applySeek;
      }
    }

    audio.play().then(() => {
      if (sessionId !== currentPlaybackSessionId) {
        cleanup();
      }
    }).catch((e) => {
      console.warn("Ad audio playback error:", e);
      cleanup();
      if (sessionId === currentPlaybackSessionId && onEnd) onEnd();
    });

    return cleanup;
  } catch (err) {
    console.warn("Ad audio exception:", err);
    if (onEnd) onEnd();
    return () => {};
  }
}

/**
 * Plays a real song audio clip with optional seek & full broadcast duration (no artificial cutoff)
 */
export function playSongAudioClip(
  trackOrTitle: string | { title: string; bpm?: number; audioUrl?: string; durationSeconds?: number },
  bpmOrOnEnd?: number | (() => void),
  audioUrl?: string,
  onEndCallback?: () => void,
  seekSeconds = 0,
  isAudition = false
): () => void {
  // 1. Hard stop ALL active audio, voices, and ads first
  stopAllAudioPlayback();
  const sessionId = currentPlaybackSessionId;

  let trackInfo: { title: string; bpm?: number; audioUrl?: string; durationSeconds?: number } = { title: "Pakistani Hit" };
  let onEnd: (() => void) | undefined = undefined;

  if (typeof trackOrTitle === "string") {
    trackInfo = {
      title: trackOrTitle,
      bpm: typeof bpmOrOnEnd === "number" ? bpmOrOnEnd : 118,
      audioUrl: audioUrl
    };
    onEnd = onEndCallback;
  } else {
    trackInfo = trackOrTitle;
    // Callers pass either (track, onEnd) or (track, bpm, audioUrl, onEnd, …); the continuous
    // player uses the second form, so its onEnd must not be dropped or the next song never starts.
    onEnd = typeof bpmOrOnEnd === "function" ? bpmOrOnEnd : onEndCallback;
  }

  // Resolve local audio file path if not set or generic
  if (!trackInfo.audioUrl || !trackInfo.audioUrl.startsWith("/audio/")) {
    const titleLower = (trackInfo.title || "").toLowerCase();
    for (const [key, path] of Object.entries(LOCAL_SONG_FILE_MAP)) {
      if (titleLower.includes(key)) {
        trackInfo.audioUrl = path;
        break;
      }
    }
  }

  if (trackInfo.audioUrl) {
    try {
      const audio = new Audio(trackInfo.audioUrl);
      activeSongAudio = audio;
      trackedAudioElements.add(audio);
      audio.volume = 0.85;

      const cleanup = () => {
        if (activeSongTimer !== null) {
          clearTimeout(activeSongTimer);
          activeSongTimer = null;
        }
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch (e) {}
        trackedAudioElements.delete(audio);
        if (activeSongAudio === audio) {
          activeSongAudio = null;
        }
      };

      audio.onended = () => {
        cleanup();
        if (sessionId === currentPlaybackSessionId && onEnd) onEnd();
      };

      audio.onerror = () => {
        console.warn("Audio clip load error, falling back to synthesized groove:", trackInfo.title);
        cleanup();
        if (sessionId === currentPlaybackSessionId) {
          playSynthesizedMusicPreview(trackInfo.title, trackInfo.bpm || 118, onEnd);
        }
      };

      const applySeek = () => {
        try {
          if (seekSeconds > 0 && (!audio.duration || seekSeconds < audio.duration)) {
            audio.currentTime = seekSeconds;
          }
        } catch (e) {}
      };

      if (seekSeconds > 0) {
        if (audio.readyState >= 1) {
          applySeek();
        } else {
          audio.onloadedmetadata = applySeek;
        }
      }

      audio.play().then(() => {
        if (sessionId !== currentPlaybackSessionId) {
          cleanup();
          return;
        }

        // If it's a short 45s modal audition preview, apply fade out
        if (isAudition) {
          activeSongTimer = window.setTimeout(() => {
            const fadeInterval = window.setInterval(() => {
              if (audio && audio.volume > 0.08) {
                audio.volume = Math.max(0, audio.volume - 0.08);
              } else {
                clearInterval(fadeInterval);
                cleanup();
                if (sessionId === currentPlaybackSessionId && onEnd) onEnd();
              }
            }, 100);
          }, 45000);
        }
      }).catch((e) => {
        console.warn("Autoplay blocked or stream error, falling back:", e);
        cleanup();
        if (sessionId === currentPlaybackSessionId) {
          playSynthesizedMusicPreview(trackInfo.title, trackInfo.bpm || 118, onEnd);
        }
      });

      return cleanup;
    } catch (err) {
      console.warn("Audio element exception, using synthesizer:", err);
      return playSynthesizedMusicPreview(trackInfo.title, trackInfo.bpm || 118, onEnd);
    }
  }

  // Fallback to synthesized beat
  return playSynthesizedMusicPreview(trackInfo.title, trackInfo.bpm || 118, onEnd);
}

export function stopMusicPlayback() {
  if (activeSongTimer !== null) {
    clearTimeout(activeSongTimer);
    activeSongTimer = null;
  }
  if (activeSongAudio) {
    try {
      activeSongAudio.pause();
      activeSongAudio.currentTime = 0;
      activeSongAudio.src = "";
    } catch (e) {}
    trackedAudioElements.delete(activeSongAudio);
    activeSongAudio = null;
  }
  if (activeMusicInterval !== null) {
    clearInterval(activeMusicInterval);
    activeMusicInterval = null;
  }
  if (activeMusicGain) {
    try {
      if (audioCtx) {
        activeMusicGain.gain.setValueAtTime(activeMusicGain.gain.value, audioCtx.currentTime);
        activeMusicGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.1);
      }
    } catch (e) {}
    activeMusicGain = null;
  }
}

/**
 * Uplift AI TTS synthesis with strict error reporting
 */
export async function playUrduOrStandardVoiceTrack(
  script: string,
  personaTone: string,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (errorMessage: string) => void;
    onSourceChange?: (source: "uplift-ai" | "neural-speech" | "studio-sample") => void;
    preferRomanUrdu?: boolean;
    seekSeconds?: number;
  }
): Promise<void> {
  // 1. Hard stop ALL active audio, voices, music, ads, and pending speech first
  stopAllAudioPlayback();
  const sessionId = currentPlaybackSessionId;

  const isUrdu = isUrduScript(script) || (personaTone || "").toLowerCase().includes("urdu");
  const cleanedText = cleanScriptForAudio(script, options?.preferRomanUrdu);
  const ttsSnapshot = getTtsSettings();
  const cacheKey = ttsCacheKey(cleanedText, ttsSnapshot);

  if (!cleanedText) {
    if (options?.onEnd) options.onEnd();
    return;
  }

  // A prefetch for this exact clip is already running: wait for it instead of synthesizing twice.
  const inFlight = ttsFetchPromises.get(cacheKey);
  if (inFlight && !ttsAudioCache.has(cacheKey)) {
    await inFlight;
    if (sessionId !== currentPlaybackSessionId) return;
  }

  // Check if we have pre-cached Uplift audio
  if (ttsAudioCache.has(cacheKey)) {
    if (sessionId !== currentPlaybackSessionId) return;

    const cachedAudioData = ttsAudioCache.get(cacheKey)!;
    if (options?.onSourceChange) options.onSourceChange("uplift-ai");
    if (options?.onStart) options.onStart();

    const audio = new Audio(cachedAudioData);
    currentHtmlAudio = audio;
    trackedAudioElements.add(audio);

    audio.onended = () => {
      trackedAudioElements.delete(audio);
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      if (sessionId === currentPlaybackSessionId && options?.onEnd) options.onEnd();
    };
    audio.onerror = () => {
      trackedAudioElements.delete(audio);
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      if (sessionId === currentPlaybackSessionId) {
        const errMsg = "Cached Uplift AI audio playback failed.";
        const shown = emitUpliftError({ message: errMsg, provider: ttsSnapshot.provider });
        if (options?.onError) options.onError(shown);
        if (options?.onEnd) options.onEnd();
      }
    };

    const applySeek = () => {
      try {
        if (options?.seekSeconds && options.seekSeconds > 0 && (!audio.duration || options.seekSeconds < audio.duration)) {
          audio.currentTime = options.seekSeconds;
        }
      } catch (e) {}
    };

    if (options?.seekSeconds && options.seekSeconds > 0) {
      if (audio.readyState >= 1) {
        applySeek();
      } else {
        audio.onloadedmetadata = applySeek;
      }
    }

    try {
      await audio.play();
      if (sessionId !== currentPlaybackSessionId) {
        audio.pause();
        audio.currentTime = 0;
        trackedAudioElements.delete(audio);
      }
      return;
    } catch (e: any) {
      console.warn("Cached audio playback error:", e);
      if (sessionId !== currentPlaybackSessionId) return;
      const errMsg = `Failed to play cached Uplift AI audio: ${e.message || e}`;
      const shown = emitUpliftError({ message: errMsg, provider: ttsSnapshot.provider });
      if (options?.onError) options.onError(shown);
      if (options?.onEnd) options.onEnd();
      return;
    }
  }

  // Attempt Uplift AI TTS if it is an Urdu script
  if (isUrdu) {
    try {
      const response = await ttsRequest(cleanedText, ttsSnapshot);

      // If user clicked another block or seek point while fetch was in flight, ABORT immediately!
      if (sessionId !== currentPlaybackSessionId) {
        return;
      }

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.audioData) {
          ttsAudioCache.set(cacheKey, data.audioData);

          if (sessionId !== currentPlaybackSessionId) {
            return;
          }

          if (options?.onSourceChange) options.onSourceChange("uplift-ai");
          if (options?.onStart) options.onStart();

          const audio = new Audio(data.audioData);
          currentHtmlAudio = audio;
          trackedAudioElements.add(audio);

          audio.onended = () => {
            trackedAudioElements.delete(audio);
            if (currentHtmlAudio === audio) currentHtmlAudio = null;
            if (sessionId === currentPlaybackSessionId && options?.onEnd) options.onEnd();
          };
          audio.onerror = () => {
            trackedAudioElements.delete(audio);
            if (currentHtmlAudio === audio) currentHtmlAudio = null;
            if (sessionId === currentPlaybackSessionId) {
              const errMsg = "Uplift AI audio element failed to decode/play audio stream.";
              const shown = emitUpliftError({ message: errMsg, provider: ttsSnapshot.provider });
              if (options?.onError) options.onError(shown);
              if (options?.onEnd) options.onEnd();
            }
          };

          const applySeek = () => {
            try {
              if (options?.seekSeconds && options.seekSeconds > 0 && (!audio.duration || options.seekSeconds < audio.duration)) {
                audio.currentTime = options.seekSeconds;
              }
            } catch (e) {}
          };

          if (options?.seekSeconds && options.seekSeconds > 0) {
            if (audio.readyState >= 1) {
              applySeek();
            } else {
              audio.onloadedmetadata = applySeek;
            }
          }

          await audio.play();
          if (sessionId !== currentPlaybackSessionId) {
            audio.pause();
            audio.currentTime = 0;
            trackedAudioElements.delete(audio);
          }
          return;
        } else {
          const errMsg = data.message || data.error || "Uplift AI TTS generation failed.";
          const shown = emitUpliftError({ message: errMsg, status: response.status, provider: ttsSnapshot.provider });
          if (options?.onError) options.onError(shown);
          if (options?.onEnd) options.onEnd();
          return;
        }
      } else {
        // Uplift API returned error (e.g. 402, 401, 500)
        let errMsg = `Uplift AI Error (${response.status})`;
        try {
          const errData = await response.json();
          errMsg = errData.message || errData.error || errMsg;
        } catch (e) {
          try {
            const errText = await response.text();
            if (errText) errMsg = `Uplift AI Error (${response.status}): ${errText}`;
          } catch (e2) {}
        }
        console.error("Uplift AI returned error:", errMsg);
        const shown = emitUpliftError({ message: errMsg, status: response.status, provider: ttsSnapshot.provider });
        if (options?.onError) options.onError(shown);
        if (options?.onEnd) options.onEnd();
        return;
      }
    } catch (e: any) {
      console.error("Uplift AI fetch exception:", e);
      if (sessionId !== currentPlaybackSessionId) {
        return;
      }
      const errMsg = `Uplift AI Connection Error: ${e.message || e}`;
      const shown = emitUpliftError({ message: errMsg, provider: ttsSnapshot.provider });
      if (options?.onError) options.onError(shown);
      if (options?.onEnd) options.onEnd();
      return;
    }
  }

  // Non-Urdu voice tracks only (if any)
  if (sessionId === currentPlaybackSessionId) {
    fallbackToNativeSpeech(cleanedText, personaTone, isUrdu, options, sessionId);
  }
}

function fallbackToNativeSpeech(
  cleanedText: string,
  personaTone: string,
  isUrdu: boolean,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onSourceChange?: (source: "uplift-ai" | "neural-speech" | "studio-sample") => void;
  },
  sessionId?: number
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (options?.onEnd) options.onEnd();
    return;
  }

  if (sessionId !== undefined && sessionId !== currentPlaybackSessionId) {
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanedText);

  if (options?.onSourceChange) options.onSourceChange("neural-speech");

  const lowerPersona = (personaTone || "").toLowerCase();
  if (lowerPersona.includes("hype") || lowerPersona.includes("energy") || lowerPersona.includes("masti")) {
    utterance.rate = 1.12;
    utterance.pitch = 1.08;
  } else if (lowerPersona.includes("chill") || lowerPersona.includes("late") || lowerPersona.includes("lo-fi")) {
    utterance.rate = 0.92;
    utterance.pitch = 0.88;
  } else {
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
  }

  const voices = window.speechSynthesis.getVoices();
  
  if (isUrdu) {
    utterance.lang = "ur-PK";
    const urduVoice = voices.find(v => v.lang.includes("ur") || v.lang.includes("ur-PK") || v.lang.includes("ur_PK")) ||
                      voices.find(v => v.lang.includes("hi") || v.lang.includes("hi-IN")) ||
                      voices.find(v => v.name.toLowerCase().includes("urdu") || v.name.toLowerCase().includes("pakistan"));
    if (urduVoice) {
      utterance.voice = urduVoice;
    }
  } else {
    utterance.lang = "en-US";
    const englishVoice = voices.find(v => 
      v.lang.startsWith("en") && (v.name.includes("Natural") || v.name.includes("Google") || v.name.includes("Daniel") || v.name.includes("Samantha"))
    ) || voices.find(v => v.lang.startsWith("en")) || voices[0];
    if (englishVoice) {
      utterance.voice = englishVoice;
    }
  }

  if (options?.onStart) {
    utterance.onstart = () => {
      if (sessionId === undefined || sessionId === currentPlaybackSessionId) {
        if (options.onStart) options.onStart();
      }
    };
  }
  if (options?.onEnd) {
    utterance.onend = () => {
      if (sessionId === undefined || sessionId === currentPlaybackSessionId) {
        if (options.onEnd) options.onEnd();
      }
    };
  }
  utterance.onerror = () => {
    if (sessionId === undefined || sessionId === currentPlaybackSessionId) {
      if (options?.onEnd) options.onEnd();
    }
  };

  window.speechSynthesis.speak(utterance);
}

/**
 * Speech Synthesis Helper with Persona Modulation and error propagation
 */
export function playVoiceTrackSpeech(
  script: string, 
  personaTone: string,
  onStart?: () => void,
  onEnd?: () => void,
  onErrorOrSeekSeconds?: ((errMsg: string) => void) | number,
  seekSeconds = 0
): void {
  let onError: ((errMsg: string) => void) | undefined;
  let seek = seekSeconds;
  if (typeof onErrorOrSeekSeconds === "number") {
    seek = onErrorOrSeekSeconds;
  } else if (typeof onErrorOrSeekSeconds === "function") {
    onError = onErrorOrSeekSeconds;
  }
  playUrduOrStandardVoiceTrack(script, personaTone, { onStart, onEnd, onError, seekSeconds: seek });
}

export function stopVoiceTrackSpeech() {
  if (currentHtmlAudio) {
    try {
      currentHtmlAudio.pause();
      currentHtmlAudio.currentTime = 0;
      currentHtmlAudio.src = "";
    } catch (e) {}
    trackedAudioElements.delete(currentHtmlAudio);
    currentHtmlAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function stopAllAudioPlayback() {
  // Invalidate any in-flight async TTS or audio callbacks
  currentPlaybackSessionId++;

  stopCommercialAdPlayback();
  stopVoiceTrackSpeech();
  stopMusicPlayback();

  // Force kill any remaining tracked HTML Audio elements
  trackedAudioElements.forEach((audio) => {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.src = "";
    } catch (e) {}
  });
  trackedAudioElements.clear();

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function getActiveAudioElement(): HTMLAudioElement | null {
  return activeSongAudio || activeAdAudio || currentHtmlAudio || null;
}

