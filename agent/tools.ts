// Tools available to the Program Director agent.
// Each tool is a plain async function plus a Gemini function declaration.
// The agent decides which to call; the server executes them and feeds results back.

import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { PREDEFINED_SONG_LIBRARY } from "../src/data/songLibrary";
import { PREDEFINED_AD_LIBRARY } from "../src/data/adLibrary";
import type { RundownSegment, SegmentType } from "../src/types";

// ---------------------------------------------------------------------------
// Station state (in-memory for now; move to Firestore for deployment)
// ---------------------------------------------------------------------------

interface SponsorBooking {
  adId: string;
  spotsBookedToday: number;
  spotsAiredToday: number;
  priority: "high" | "normal";
  dayparts: Array<"morning" | "afternoon" | "evening" | "night">;
}

const sponsorBookings: SponsorBooking[] = [
  { adId: "ad-tapal", spotsBookedToday: 8, spotsAiredToday: 0, priority: "high", dayparts: ["morning", "evening"] },
  { adId: "ad-easypaisa", spotsBookedToday: 6, spotsAiredToday: 0, priority: "high", dayparts: ["morning", "afternoon", "evening"] },
  { adId: "ad-meezan", spotsBookedToday: 4, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "afternoon"] },
  { adId: "ad-foodpanda", spotsBookedToday: 6, spotsAiredToday: 0, priority: "normal", dayparts: ["afternoon", "evening", "night"] },
  { adId: "ad-shan", spotsBookedToday: 4, spotsAiredToday: 0, priority: "normal", dayparts: ["afternoon", "evening"] },
  { adId: "ad-zong", spotsBookedToday: 5, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "afternoon", "evening", "night"] },
  { adId: "ad-bykea", spotsBookedToday: 5, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "evening", "night"] },
];

// Correct Urdu spellings so the model never has to guess how to write names in Nastaliq.
const URDU_NAMES: Record<string, { title?: string; artist?: string; sponsor?: string }> = {
  "song-tajdar-e-haram": { title: "تاجدارِ حرم", artist: "عاطف اسلم" },
  "song-afreen": { title: "آفریں آفریں", artist: "راحت فتح علی خان اور مومنہ مستحسن" },
  "song-pasoori": { title: "پسوڑی", artist: "علی سیٹھی اور شے گل" },
  "song-tu-jhoom": { title: "تو جھوم", artist: "عابدہ پروین اور نصیبو لال" },
  "song-kana-yaari": { title: "کنا یاری", artist: "کیفی خلیل، ایوا بی اور وہاب بگٹی" },
  "song-chhaap-tilak": { title: "چھاپ تلک", artist: "عابدہ پروین اور راحت فتح علی خان" },
  "ad-bykea": { sponsor: "بائیکیا" },
  "ad-easypaisa": { sponsor: "ایزی پیسہ" },
  "ad-foodpanda": { sponsor: "فوڈ پانڈا" },
  "ad-meezan": { sponsor: "میزان بینک" },
  "ad-shan": { sponsor: "شان فوڈز" },
  "ad-tapal": { sponsor: "تپال دانے دار" },
  "ad-zong": { sponsor: "زونگ" },
};

// Songs aired in the previous show block — rotation rule forbids immediate repeats.
let lastBlockSongIds: string[] = [];

export function currentDaypart(): SponsorBooking["dayparts"][number] {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Karachi" }).format(new Date())
  );
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

// ---------------------------------------------------------------------------
// Tool: get_weather (Open-Meteo, no API key needed)
// ---------------------------------------------------------------------------

const WEATHER_CODES: Record<number, string> = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow", 75: "heavy snow",
  80: "rain showers", 81: "heavy rain showers", 82: "violent rain showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "severe thunderstorm with hail",
};

// Network tools give up after 15s (or when the run is cancelled) instead of hanging the agent.
const toolSignal = (signal?: AbortSignal) =>
  signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);

async function getWeather(args: { city: string }, signal?: AbortSignal) {
  const name = (args.city || "").split(/[,/]/)[0].trim();
  const geo = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1`,
    { signal: toolSignal(signal) }
  ).then(r => r.json());
  const place = geo?.results?.[0];
  if (!place) return { error: `Could not find city "${name}"` };

  const wx = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto`,
    { signal: toolSignal(signal) }
  ).then(r => r.json());
  const c = wx?.current;
  if (!c) return { error: "Weather service returned no data" };

  return {
    city: `${place.name}, ${place.country}`,
    localTime: c.time,
    temperatureC: c.temperature_2m,
    feelsLikeC: c.apparent_temperature,
    humidityPct: c.relative_humidity_2m,
    windKmh: c.wind_speed_10m,
    condition: WEATHER_CODES[c.weather_code] ?? `code ${c.weather_code}`,
    todayHighC: wx.daily?.temperature_2m_max?.[0],
    todayLowC: wx.daily?.temperature_2m_min?.[0],
  };
}

// ---------------------------------------------------------------------------
// Tool: get_local_news (Gemini + Google Search grounding)
// ---------------------------------------------------------------------------

async function getLocalNews(ai: GoogleGenAI, model: string, args: { city: string }, signal?: AbortSignal) {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Asia/Karachi" }).format(new Date());
  const prompt =
    `Today is ${today}. Use Google Search to find 3-4 light, radio-friendly news items or events in ${args.city} ` +
    `from the last 7 days (events, traffic, weather impact, sports, food, culture). Skip anything older. ` +
    `Avoid politics, violence and tragedy. ` +
    `One short factual line each, plain text. Only include things the search results actually report.`;
  const res = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], abortSignal: signal },
  });
  const sources =
    res.candidates?.[0]?.groundingMetadata?.groundingChunks
      ?.map(ch => ({ title: ch.web?.title, url: ch.web?.uri }))
      .filter(s => s.url)
      .slice(0, 5) ?? [];
  if (sources.length === 0) {
    return {
      headlines: res.text ?? "",
      sources,
      warning: "No web search results were returned; these items are NOT verified news. Treat them as general color only and do not present them as today's news.",
    };
  }
  return { headlines: res.text ?? "", sources };
}

// ---------------------------------------------------------------------------
// Tool: search_song_library
// ---------------------------------------------------------------------------

function searchSongLibrary(args: { query?: string; minBpm?: number; maxBpm?: number }) {
  const q = (args.query || "").toLowerCase();
  return {
    songs: PREDEFINED_SONG_LIBRARY.filter(s => {
      if (args.minBpm && (s.bpm ?? 0) < args.minBpm) return false;
      if (args.maxBpm && (s.bpm ?? 999) > args.maxBpm) return false;
      return true;
    })
      .map(s => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        titleUrdu: URDU_NAMES[s.id]?.title,
        artistUrdu: URDU_NAMES[s.id]?.artist,
        genre: s.genre,
        bpm: s.bpm,
        durationSeconds: s.durationSeconds,
        playedInLastBlock: lastBlockSongIds.includes(s.id),
        matchesQuery: q ? `${s.title} ${s.artist} ${s.genre}`.toLowerCase().includes(q) : undefined,
      })),
    rotationRule: "Songs with playedInLastBlock=true may NOT be scheduled.",
  };
}

// ---------------------------------------------------------------------------
// Tool: get_sponsor_bookings
// ---------------------------------------------------------------------------

function getSponsorBookings() {
  const daypart = currentDaypart();
  return {
    daypart,
    bookings: sponsorBookings.map(b => {
      const ad = PREDEFINED_AD_LIBRARY.find(a => a.id === b.adId)!;
      return {
        adId: b.adId,
        sponsor: ad.sponsor,
        sponsorUrdu: URDU_NAMES[b.adId]?.sponsor,
        category: ad.category,
        durationSeconds: ad.durationSeconds,
        priority: b.priority,
        spotsRemainingToday: b.spotsBookedToday - b.spotsAiredToday,
        bookedForCurrentDaypart: b.dayparts.includes(daypart),
      };
    }),
    trafficRules: [
      "Only schedule ads with spotsRemainingToday > 0 and bookedForCurrentDaypart = true.",
      "Never place two ads of the same category in one break (competitor separation).",
      "Prefer high-priority sponsors.",
    ],
  };
}

// ---------------------------------------------------------------------------
// Tool: submit_rundown (validator — the agent must fix every error it reports)
// ---------------------------------------------------------------------------

export interface DraftSegment {
  segmentType: SegmentType;
  title: string;
  subtitle?: string;
  spokenScript?: string;
  soundEffects?: string[];
  audioBed?: string;
  hostNotes?: string;
  songIds?: string[];
  transitionDescription?: string;
  adIds?: string[];
}

export interface DraftRundown {
  blockTitle: string;
  producerSummary: string;
  personaTone: string;
  segments: DraftSegment[];
}

const SEGMENT_ORDER: SegmentType[] = [
  "STATION_ID_WEATHER",
  "MUSIC_TRANSITION",
  "RJ_BANTER",
  "COMMERCIAL_BREAK",
  "SONG_OUTRO",
];

const VOICE_LIMITS: Partial<Record<SegmentType, [number, number]>> = {
  STATION_ID_WEATHER: [25, 60],
  RJ_BANTER: [40, 90],
  SONG_OUTRO: [25, 60],
};

/** Spoken lines only: drop [SFX: ...], [Bed: ...], [Roman Urdu: ...] and other bracketed cues. */
function speechLines(script: string): string[] {
  return script
    .split("\n")
    .map(l => l.trim())
    .filter(l => l && !l.startsWith("["));
}

export function estimateSpeechSeconds(script: string, isUrdu: boolean): number {
  const words = speechLines(script).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.round(words / (isUrdu ? 2.3 : 2.6));
}

export function segmentDuration(seg: DraftSegment, isUrdu: boolean): number {
  if (seg.segmentType === "MUSIC_TRANSITION") {
    return (seg.songIds ?? []).reduce(
      (t, id) => t + (PREDEFINED_SONG_LIBRARY.find(s => s.id === id)?.durationSeconds ?? 0), 0);
  }
  if (seg.segmentType === "COMMERCIAL_BREAK") {
    return (seg.adIds ?? []).reduce(
      (t, id) => t + (PREDEFINED_AD_LIBRARY.find(a => a.id === id)?.durationSeconds ?? 0), 0);
  }
  return estimateSpeechSeconds(seg.spokenScript ?? "", isUrdu);
}

// First-person gendered verb endings: "سناؤں گی / رہی ہوں" are feminine, "سناؤں گا / رہا ہوں" masculine.
const FEMININE_FIRST_PERSON = /\S*[وؤ]ں گی|\S+ (?:رہی|گئی|آئی|تھی|سکتی|چکی) ہوں/g;
const MASCULINE_FIRST_PERSON = /\S*[وؤ]ں گا|\S+ (?:رہا|گیا|آیا|تھا|سکتا|چکا) ہوں/g;

export function validateRundown(draft: DraftRundown, opts: { isUrdu: boolean; targetSeconds: number; hostGender?: "male" | "female" }) {
  const errors: string[] = [];
  const segs = draft.segments ?? [];
  const daypart = currentDaypart();

  const types = segs.map(s => s.segmentType);
  if (types.join() !== SEGMENT_ORDER.join()) {
    errors.push(`Segments must be exactly, in order: ${SEGMENT_ORDER.join(", ")}. Got: ${types.join(", ")}.`);
  }

  segs.forEach((seg, i) => {
    const label = `Segment ${i + 1} (${seg.segmentType})`;
    const limits = VOICE_LIMITS[seg.segmentType];

    if (limits) {
      if (!seg.spokenScript?.trim()) {
        errors.push(`${label}: spokenScript is required.`);
        return;
      }
      const secs = estimateSpeechSeconds(seg.spokenScript, opts.isUrdu);
      if (secs < limits[0] || secs > limits[1]) {
        errors.push(`${label}: spoken part is ~${secs}s; it must be ${limits[0]}-${limits[1]}s. ${secs < limits[0] ? "Lengthen" : "Shorten"} the script.`);
      }
      if (opts.isUrdu && opts.hostGender) {
        const wrong = speechLines(seg.spokenScript)
          .join(" ")
          .match(opts.hostGender === "male" ? FEMININE_FIRST_PERSON : MASCULINE_FIRST_PERSON);
        if (wrong?.length) {
          errors.push(`${label}: the host is ${opts.hostGender}, but the script uses ${opts.hostGender === "male" ? "feminine" : "masculine"} first-person forms: ${[...new Set(wrong)].join("، ")}. Use ${opts.hostGender} forms instead.`);
        }
      }
      if (opts.isUrdu) {
        const latin = speechLines(seg.spokenScript)
          .join(" ")
          .match(/[A-Za-z0-9][A-Za-z0-9'°%-]*/g);
        if (latin?.length) {
          errors.push(`${label}: Urdu speech lines contain Latin letters/digits: ${[...new Set(latin)].slice(0, 12).join(", ")}. Rewrite them in Urdu script (numbers as Urdu words). Keep Roman Urdu only inside the [Roman Urdu: "..."] line.`);
        }
      }
    }

    if (seg.segmentType === "MUSIC_TRANSITION") {
      const ids = seg.songIds ?? [];
      if (ids.length < 2 || ids.length > 3) errors.push(`${label}: schedule 2-3 songs (got ${ids.length}).`);
      if (new Set(ids).size !== ids.length) errors.push(`${label}: duplicate songs.`);
      ids.forEach(id => {
        if (!PREDEFINED_SONG_LIBRARY.some(s => s.id === id)) errors.push(`${label}: unknown song id "${id}" — use search_song_library.`);
        else if (lastBlockSongIds.includes(id)) errors.push(`${label}: "${id}" aired in the previous block (rotation rule).`);
      });
    }

    if (seg.segmentType === "COMMERCIAL_BREAK") {
      const ids = seg.adIds ?? [];
      if (ids.length < 1 || ids.length > 2) errors.push(`${label}: schedule 1-2 ads (got ${ids.length}).`);
      const cats = new Map<string, string>();
      ids.forEach(id => {
        const ad = PREDEFINED_AD_LIBRARY.find(a => a.id === id);
        const booking = sponsorBookings.find(b => b.adId === id);
        if (!ad || !booking) {
          errors.push(`${label}: unknown ad id "${id}" — use get_sponsor_bookings.`);
          return;
        }
        if (booking.spotsBookedToday - booking.spotsAiredToday <= 0) errors.push(`${label}: ${ad.sponsor} has no spots remaining today.`);
        if (!booking.dayparts.includes(daypart)) errors.push(`${label}: ${ad.sponsor} is not booked for the ${daypart} daypart.`);
        if (cats.has(ad.category)) errors.push(`${label}: ${ad.sponsor} and ${cats.get(ad.category)} are competitors (${ad.category}); separate them.`);
        cats.set(ad.category, ad.sponsor);
      });
    }
  });

  const total = segs.reduce((t, s) => t + segmentDuration(s, opts.isUrdu), 0);
  const tolerance = Math.round(opts.targetSeconds * 0.15);
  if (Math.abs(total - opts.targetSeconds) > tolerance) {
    errors.push(`Total block length is ~${total}s; target is ${opts.targetSeconds}s ±${tolerance}s. Adjust script lengths, song count or ad count.`);
  }

  return { ok: errors.length === 0, totalSeconds: total, errors };
}

/** Called once a rundown is accepted: consume ad spots and update rotation history. */
export function commitRundown(draft: DraftRundown) {
  for (const seg of draft.segments) {
    seg.adIds?.forEach(id => {
      const b = sponsorBookings.find(x => x.adId === id);
      if (b) b.spotsAiredToday++;
    });
  }
  lastBlockSongIds = draft.segments.flatMap(s => s.songIds ?? []);
}

// ---------------------------------------------------------------------------
// Declarations + dispatcher
// ---------------------------------------------------------------------------

export const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "get_weather",
    description: "Get live current weather and today's high/low for a city.",
    parameters: {
      type: Type.OBJECT,
      properties: { city: { type: Type.STRING, description: "City name, e.g. 'Karachi'" } },
      required: ["city"],
    },
  },
  {
    name: "get_local_news",
    description: "Search the web for light, radio-friendly local happenings in a city today. Returns headlines and sources.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING },
      },
      required: ["city"],
    },
  },
  {
    name: "search_song_library",
    description: "List songs in the station library (id, title, artist, genre, bpm, duration, rotation status). Optionally filter by bpm.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Optional text to match against title/artist/genre." },
        minBpm: { type: Type.NUMBER },
        maxBpm: { type: Type.NUMBER },
      },
    },
  },
  {
    name: "get_sponsor_bookings",
    description: "Get today's sponsor ad bookings: remaining spots, category, priority and whether booked for the current daypart.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "submit_rundown",
    description:
      "Submit the finished show block for validation. Returns {ok, errors}. If ok=false, fix every error and submit again. " +
      "Durations are computed by the station system (songs/ads from the library, voice from script length) — do not send times.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        blockTitle: { type: Type.STRING },
        producerSummary: { type: Type.STRING, description: "2-3 sentences for the producer, mentioning the live weather and news used." },
        personaTone: { type: Type.STRING },
        segments: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              segmentType: { type: Type.STRING, enum: SEGMENT_ORDER },
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              spokenScript: { type: Type.STRING, description: "Voice segments only. Spoken paragraphs one per line; cues on their own line in [SFX: ...] / [Bed: ...] brackets; for Urdu, end with one [Roman Urdu: \"...\"] line." },
              soundEffects: { type: Type.ARRAY, items: { type: Type.STRING } },
              audioBed: { type: Type.STRING },
              hostNotes: { type: Type.STRING },
              songIds: { type: Type.ARRAY, items: { type: Type.STRING }, description: "MUSIC_TRANSITION only: song ids from search_song_library." },
              transitionDescription: { type: Type.STRING },
              adIds: { type: Type.ARRAY, items: { type: Type.STRING }, description: "COMMERCIAL_BREAK only: ad ids from get_sponsor_bookings." },
            },
            required: ["segmentType", "title"],
          },
        },
      },
      required: ["blockTitle", "producerSummary", "personaTone", "segments"],
    },
  },
];

export async function runTool(
  name: string,
  args: any,
  ctx: {
    ai: GoogleGenAI;
    model: string;
    isUrdu: boolean;
    targetSeconds: number;
    hostGender?: "male" | "female";
    signal?: AbortSignal;
  }
): Promise<any> {
  switch (name) {
    case "get_weather":
      return getWeather(args, ctx.signal);
    case "get_local_news":
      return getLocalNews(ctx.ai, ctx.model, args, ctx.signal);
    case "search_song_library":
      return searchSongLibrary(args);
    case "get_sponsor_bookings":
      return getSponsorBookings();
    case "submit_rundown":
      return validateRundown(args, { isUrdu: ctx.isUrdu, targetSeconds: ctx.targetSeconds, hostGender: ctx.hostGender });
    default:
      return { error: `Unknown tool ${name}` };
  }
}

// Re-exported for hydration in the agent
export { PREDEFINED_SONG_LIBRARY, PREDEFINED_AD_LIBRARY };
export type { RundownSegment };
