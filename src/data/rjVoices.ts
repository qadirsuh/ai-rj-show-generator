// ElevenLabs voice catalog for the RJ voice dropdown.
// Display names are Pakistani RJ names; `source` keeps the original ElevenLabs
// library voice name so a voice can be traced back. Used by both the server
// (to resolve and whitelist voice IDs) and the UI.

export type RjVoiceGroup = "Male · Energetic" | "Male · Smooth & Late Night" | "Female · Energetic" | "Female · Smooth & Late Night";

export interface RjVoice {
  key: string;
  name: string;
  group: RjVoiceGroup;
  style: string;
  voiceId: string;
  source: string;
}

export const RJ_VOICES: RjVoice[] = [
  // Male · Energetic
  { key: "haseeb", name: "RJ Haseeb", group: "Male · Energetic", style: "Energetic & punchy", voiceId: "aPfeouerZvEVukwmLSP0", source: "Haseeb - Energetic, Punchy and Engaging" },
  { key: "daniyal", name: "RJ Daniyal", group: "Male · Energetic", style: "Warm & lively", voiceId: "iWNf11sz1GrUE4ppxTOL", source: "Viraj - Warm, Energetic and Lively" },
  { key: "hamza", name: "RJ Hamza", group: "Male · Energetic", style: "High-energy & dynamic", voiceId: "2556POjcpyFv2aOI2L36", source: "Rahul - Energetic and dynamic" },
  { key: "saad", name: "RJ Saad", group: "Male · Energetic", style: "Friendly & conversational", voiceId: "IvLWq57RKibBrqZGpQrC", source: "Rian - Energetic Hindi Conversational" },
  { key: "shehryar", name: "RJ Shehryar", group: "Male · Energetic", style: "Chatty & easygoing (Kannada-based)", voiceId: "uRYWCYlMBqH2D91pGofK", source: "Sushant R - Engaging & Warm RJ" },

  // Male · Smooth & Late Night
  { key: "faraz", name: "RJ Faraz", group: "Male · Smooth & Late Night", style: "Deep, warm & intimate", voiceId: "k1QOdxmfP7snU9FBdiLb", source: "RJ Rakshit - Deep, Warm and Intimate" },
  { key: "shahzad", name: "RJ Shahzad", group: "Male · Smooth & Late Night", style: "Deep & romantic", voiceId: "5hGxuqlCQ5wQP0Xmv186", source: "Pavan M - Deep Flirty Romantic RJ" },
  { key: "arsalan", name: "RJ Arsalan", group: "Male · Smooth & Late Night", style: "Smooth, calm & steady", voiceId: "oI6V1Hn1IF1P08IfLdaL", source: "RJ Arjun - Smooth, Calm and Steady" },
  { key: "usman", name: "RJ Usman", group: "Male · Smooth & Late Night", style: "Gentle & soothing", voiceId: "U3KWNVmnC2pDzdI9k5XH", source: "Yatin - Gentle & Romantic RJ" },
  { key: "bilal", name: "RJ Bilal", group: "Male · Smooth & Late Night", style: "Soft & tender", voiceId: "hRKCLdG8a4wR6WPgMGQr", source: "Yash - Soft, Romantic and Tender" },
  { key: "ali", name: "RJ Ali", group: "Male · Smooth & Late Night", style: "Late-night storyteller", voiceId: "AeRl4NZYQjP93pybVfGh", source: "Alok K - Late Night Storyteller" },
  { key: "kamran", name: "RJ Kamran", group: "Male · Smooth & Late Night", style: "Sharp & dramatic", voiceId: "4TtQOFdD5CTAMJR5jZen", source: "Aarush - Gripping, Intense and Thriller" },
  { key: "adeel", name: "RJ Adeel", group: "Male · Smooth & Late Night", style: "Narrator & documentary", voiceId: "IBGAYWXUwIebFwBgj12c", source: "Rj AdDy - Narrator & Documentary" },

  // Female · Energetic
  { key: "hira", name: "RJ Hira", group: "Female · Energetic", style: "Vibrant & upbeat", voiceId: "RGI3cldvKRqgPfGMoCLC", source: "Halle - Energetic Fun Creator" },
  { key: "sana", name: "RJ Sana", group: "Female · Energetic", style: "Bold & confident", voiceId: "U5UXnPygDjprjuoeZRK4", source: "Shruti - Bold, Confident and Energetic" },
  { key: "ayesha", name: "RJ Ayesha", group: "Female · Energetic", style: "Energetic & pleasant", voiceId: "xAmuYLyEOAjjvwszDZPp", source: "Riya Rao - Energetic and Pleasant" },
  { key: "mahnoor", name: "RJ Mahnoor", group: "Female · Energetic", style: "Young & cheerful", voiceId: "S85GAlTdJF2N4BFuGH1l", source: "Samayra - Young, Energetic Ad Narrator" },
  { key: "zara", name: "RJ Zara", group: "Female · Energetic", style: "Sweet & versatile", voiceId: "sMfpGFsaOYAHWEiUj9cx", source: "SimranAg - Sweet, Energetic & Versatile" },

  // Female · Smooth & Late Night
  { key: "fareeha", name: "RJ Fareeha", group: "Female · Smooth & Late Night", style: "Warm late-night RJ", voiceId: "Y7NPnUtnEC1PFHKNXmVx", source: "Charvi - Smooth Late Night RJ" },
];

export const RJ_VOICE_GROUPS: RjVoiceGroup[] = ["Male · Energetic", "Male · Smooth & Late Night", "Female · Energetic", "Female · Smooth & Late Night"];

export const DEFAULT_RJ_VOICE_KEY = "sana"; // female, energetic — the voice a first-time visitor hears

export type RjGender = "male" | "female";

export function rjVoiceGender(v: RjVoice): RjGender {
  return v.group.startsWith("Female") ? "female" : "male";
}

/** The on-air host the script is written for: name + gender (Urdu verbs agree with gender). */
export interface RjHost {
  name: string;
  gender: RjGender;
}

/** Uplift AI has a single Urdu voice ("late-night-rj"). */
export const UPLIFT_HOST: RjHost = { name: "RJ Fareeha", gender: "female" };

export function findRjVoice(key: string | undefined): RjVoice | undefined {
  return RJ_VOICES.find(v => v.key === key);
}

/** Host the scripts should be written for, given the selected TTS provider + voice. */
export function hostForVoice(provider: "uplift" | "elevenlabs", voiceKey: string): RjHost {
  if (provider === "uplift") return UPLIFT_HOST;
  const v = findRjVoice(voiceKey) ?? findRjVoice(DEFAULT_RJ_VOICE_KEY)!;
  return { name: v.name, gender: rjVoiceGender(v) };
}
