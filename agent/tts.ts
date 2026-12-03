// Text-to-speech for RJ voice tracks: Uplift AI (Urdu) or ElevenLabs, with an
// optional Gemini pass that adds Urdu aerab (zabar/zer/pesh) so ambiguous words
// such as ہٹ are read as "hit" (ہِٹ), not "hat".

import { GoogleGenAI } from "@google/genai";
import { findRjVoice, DEFAULT_RJ_VOICE_KEY, RJ_VOICES } from "../src/data/rjVoices";

export type TtsProvider = "uplift" | "elevenlabs";

export class TtsError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Pronunciation fixes
// ---------------------------------------------------------------------------

// Optional Urdu diacritics between letters, so a word still matches after the aerab pass.
const D = "[\\u064B-\\u0652\\u0670]*";
// Whole word only: not preceded or followed by another Arabic-script letter.
const LETTER = "[\\u0621-\\u064A\\u066E-\\u06D3]";
const word = (letters: string) =>
  new RegExp(
    `(?<!${LETTER}${D})` + letters.split("").map(ch => (ch === " " ? "\\s+" : ch + D)).join("") + `(?!${LETTER})`,
    "g"
  );

/**
 * Words the TTS voices mispronounce, respelled the way they are sung or said.
 * Applied to every RJ line right before synthesis (after the aerab pass), so it also fixes
 * shows saved before the catalog spelling changed.
 */
const PRONUNCIATIONS: Array<[RegExp, string]> = [
  // "Afreen Afreen": آفریں (noon ghunna) is read as "afrain"; the zer + noon makes it "afreen".
  [word("آفریں"), "آفرِین"],
  [word("آفرین"), "آفرِین"],
  // Singers and song titles, each spelling picked by ear on ElevenLabs v4 (Dec 2026).
  // Plain entries strip any diacritics the aerab pass added (e.g. فَتْح was read "Fath").
  [word("راحت فتح علی خان"), "راحت فتح علی خان"],
  [word("عاطف اسلم"), "عاطف اسلم"],
  [word("مومنہ مستحسن"), "مومِنہ مُستِحسن"],
  [word("مستحسن"), "مُستِحسن"],
  [word("پسوڑی"), "پسُوری"],
  [word("پسوری"), "پسُوری"],
  [word("تو جھوم"), "تُو جھُوم"],
  [word("عابدہ پروین"), "عابِدہ پَروِین"],
  [word("کنا یاری"), "کَنا یاری"],
  [word("وہاب بگٹی"), "وہاب بُگٹی"],
  [word("بگٹی"), "بُگٹی"],
  [word("چھاپ تلک"), "چھاپ تِلک"],
  [word("تاجدار حرم"), "تاج دارِ حَرَم"],
  [word("تاج دار حرم"), "تاج دارِ حَرَم"],
  [word("شے گل"), "شے گِل"],
  // The aerab pass writes اَیف اَیم, which the voices read as "F IAM": keep FM plain.
  [word("ایف ایم"), "ایف ایم"],
  // ثنا is read with an Arabic "th" ("Thana"); سَنا sounds the same as the intended "Sana".
  [word("ثناء"), "سَنا"],
  [word("ثنا"), "سَنا"],
];

export function fixPronunciation(text: string): string {
  return PRONUNCIATIONS.reduce((t, [pattern, spoken]) => t.replace(pattern, spoken), text);
}

// ---------------------------------------------------------------------------
// Aerab (diacritics) for Urdu
// ---------------------------------------------------------------------------

const aerabCache = new Map<string, string>();
const URDU_CHARS = /[؀-ۿ]/;

export async function addUrduAerab(ai: GoogleGenAI | null, text: string): Promise<string> {
  if (!ai || !URDU_CHARS.test(text)) return text;
  const cached = aerabCache.get(text);
  if (cached) return cached;
  try {
    const res = await ai.models.generateContent({
      model: process.env.AERAB_MODEL || "gemini-3.8-flash",
      contents:
        `Add Urdu diacritics (zabar َ, zer ِ, pesh ُ, jazm ْ, shadd ّ) to this Urdu text ONLY on words a text-to-speech ` +
        `engine could mispronounce: English loanwords written in Urdu script (e.g. ہٹ → ہِٹ, not ہَٹ), names, and ambiguous ` +
        `short words. Leave common unambiguous words bare. Do not change, add or remove any letters, words or punctuation. ` +
        `Return only the text.\n\n${text}`,
    });
    const out = res.text?.trim();
    // Guard against the model rewriting the text: stripped of diacritics it must match the input.
    const strip = (s: string) => s.replace(/[ً-ْٰ]/g, "").replace(/\s+/g, " ").trim();
    if (out && strip(out) === strip(text)) {
      aerabCache.set(text, out);
      return out;
    }
    console.warn("[tts] aerab pass changed the text; using original");
  } catch (err: any) {
    console.warn("[tts] aerab pass failed, using original text:", err?.message || err);
  }
  return text;
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

async function upliftSynthesize(text: string, apiKey: string): Promise<Buffer> {
  const res = await fetch("https://api.upliftai.org/v1/synthesis/text-to-speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ voiceId: "late-night-rj", text, outputFormat: "MP3_22050_128" }),
  });
  if (!res.ok) {
    const raw = await res.text();
    let msg = raw;
    try {
      const j = JSON.parse(raw);
      msg = j.message || j.error || raw;
    } catch {}
    throw new TtsError(`Uplift AI Error (${res.status}): ${msg}`, res.status);
  }
  return Buffer.from(await res.arrayBuffer());
}

// ElevenLabs Starter allows 3 concurrent requests; queue extra ones instead of failing.
const ELEVEN_MAX_CONCURRENT = Number(process.env.ELEVENLABS_MAX_CONCURRENCY) || 3;
let elevenActive = 0;
const elevenWaiters: Array<() => void> = [];
async function withElevenSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (elevenActive >= ELEVEN_MAX_CONCURRENT) await new Promise<void>(r => elevenWaiters.push(r));
  elevenActive++;
  try {
    return await fn();
  } finally {
    elevenActive--;
    elevenWaiters.shift()?.();
  }
}

async function elevenLabsSynthesize(text: string, voiceKey: string): Promise<Buffer> {
  return withElevenSlot(() => elevenLabsRequest(text, voiceKey));
}

// Each library voice's creator-recommended settings (stability, similarity, style, speed), cached per voice.
const voiceSettingsCache = new Map<string, Promise<Record<string, unknown> | undefined>>();
function creatorVoiceSettings(voiceId: string, apiKey: string): Promise<Record<string, unknown> | undefined> {
  if (!voiceSettingsCache.has(voiceId)) {
    voiceSettingsCache.set(
      voiceId,
      fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}?with_settings=true`, {
        headers: { "xi-api-key": apiKey },
      })
        .then(r => (r.ok ? r.json() : undefined))
        .then(v => v?.settings ?? undefined)
        .catch(() => {
          voiceSettingsCache.delete(voiceId); // retry on the next request
          return undefined;
        })
    );
  }
  return voiceSettingsCache.get(voiceId)!;
}

async function elevenLabsRequest(text: string, voiceKey: string, attempt = 1): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new TtsError("ElevenLabs is not configured: set ELEVENLABS_API_KEY in .env", 401);
  const voiceId = findRjVoice(voiceKey)?.voiceId;
  if (!voiceId) throw new TtsError(`Unknown RJ voice "${voiceKey}"`, 400);
  const modelId = process.env.ELEVENLABS_MODEL || "eleven_v4";
  // The library voices are tuned by their creators for multilingual v2 / v4; send those
  // settings so the app sounds like the ElevenLabs preview. eleven_v3 uses its own defaults.
  const voiceSettings = modelId === "eleven_v3" ? undefined : await creatorVoiceSettings(voiceId, apiKey);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: modelId,
        ...(voiceSettings ? { voice_settings: voiceSettings } : {}),
      }),
    }
  );
  if (!res.ok) {
    const raw = await res.text();
    let msg = raw;
    try {
      const j = JSON.parse(raw);
      msg = j.detail?.message || j.detail || j.message || raw;
      if (typeof msg !== "string") msg = JSON.stringify(msg);
    } catch {}
    // Concurrency limit hit by another client of the same account: back off once and retry.
    if (res.status === 429 && attempt === 1) {
      await new Promise(r => setTimeout(r, 1500));
      return elevenLabsRequest(text, voiceKey, 2);
    }
    throw new TtsError(`ElevenLabs Error (${res.status}): ${msg}`, res.status);
  }
  return Buffer.from(await res.arrayBuffer());
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export async function synthesize(opts: {
  ai: GoogleGenAI | null;
  text: string;
  provider: TtsProvider;
  voice?: string;
  upliftKey: string;
  aerab?: boolean;
}): Promise<{ audio: Buffer; spokenText: string }> {
  const withAerab = opts.aerab === false ? opts.text : await addUrduAerab(opts.ai, opts.text);
  const spokenText = fixPronunciation(withAerab);
  const audio =
    opts.provider === "elevenlabs"
      ? await elevenLabsSynthesize(spokenText, opts.voice || DEFAULT_RJ_VOICE_KEY)
      : await upliftSynthesize(spokenText, opts.upliftKey);
  return { audio, spokenText };
}

export function ttsProviderStatus(upliftKey: string) {
  return {
    uplift: { configured: Boolean(upliftKey) },
    elevenlabs: {
      configured: Boolean(process.env.ELEVENLABS_API_KEY),
      voiceCount: RJ_VOICES.length,
    },
  };
}
