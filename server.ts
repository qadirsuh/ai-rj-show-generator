import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { runProgramDirector } from "./agent/programDirector";
import { synthesize, ttsProviderStatus, TtsError } from "./agent/tts";
import { findRjVoice, DEFAULT_RJ_VOICE_KEY, UPLIFT_HOST } from "./src/data/rjVoices";
import type { AgentStreamEvent, ShowBlockRundown } from "./src/types";
import { saveShow, listShows, getShow, storeStatus } from "./agent/store";

/** Saves an accepted show and stamps where it was stored; never fails the request. */
async function persistShow(rundown: ShowBlockRundown): Promise<ShowBlockRundown> {
  try {
    const id = await saveShow(rundown);
    const { backend } = storeStatus();
    return { ...rundown, saved: { id, backend: backend as "firestore" | "memory", createdAt: new Date().toISOString() } };
  } catch (err: any) {
    console.warn("[store] could not save show:", err?.message || err);
    return rundown;
  }
}

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// Lazy Gemini client helper
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  // GEMINI_BACKEND=vertex: call Gemini through Vertex AI in the Google Cloud project (billed via
  // Cloud Billing, so project credits apply; on Cloud Run it signs in as the service account).
  if (process.env.GEMINI_BACKEND === "vertex") {
    const project = process.env.GEMINI_VERTEX_PROJECT || process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
    if (!aiClient) {
      aiClient = new GoogleGenAI({ vertexai: true, project, location: process.env.GEMINI_VERTEX_LOCATION || "global" });
      console.log(`[gemini] using Vertex AI (project ${project})`);
    }
    return aiClient;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Check if request is for an Urdu station
function isUrduContent(text: string): boolean {
  const urduKeywords = ["urdu", "karachi", "lahore", "islamabad", "fm 100", "fm 101", "fm 91", "awaz fm", "mast fm", "pakistan", "desi", "coke studio", "ghazal", "rawalpindi", "peshawar", "multan", "chai", "qawwali", "ایف ایم"];
  const lower = text.toLowerCase();
  // Check keywords or Arabic/Urdu Unicode range
  return urduKeywords.some(k => lower.includes(k)) || /[\u0600-\u06FF]/.test(text);
}

// Convert common English broadcast terms, station names, and numbers into pure Urdu Nastaliq phonetic equivalents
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
    [/\bRock\b/gi, "راک"],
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

// Fallback generator for realistic radio rundown if API key is not present or API fails
function generateFallbackRundown(params: {
  stationName: string;
  city: string;
  rjPersona: string;
  realTimeTopic: string;
  currentWeather: string;
  musicGenre?: string;
  frequencyOrTagline?: string;
  language?: string;
}) {
  const station = params.stationName || "FM 100 Pakistan";
  const city = params.city || "Karachi, Pakistan";
  const persona = params.rjPersona || "RJ Fareeha - Subha Bakhair Chai & Masti";
  const topic = params.realTimeTopic || "Shahrah-e-Faisal traffic update & Burns Road Sunday Halwa Puri crowd";
  const weather = params.currentWeather || "31°C, Warm sea breeze with bright sunshine";
  const genre = params.musicGenre || "Pakistani Pop, Coke Studio & Classic Hits";
  const isUrdu = isUrduContent(`${station} ${city} ${persona} ${topic} ${params.language || ""}`);

  if (isUrdu) {
    return {
      id: `block-urdu-${Date.now()}`,
      blockTitle: `15-Min Urdu FM Block: ${station} (${city})`,
      generatedAt: new Date().toISOString(),
      totalDurationSeconds: 245,
      targetDurationFormatted: "04:05",
      stationConfig: {
        stationName: station,
        frequencyOrTagline: params.frequencyOrTagline || "Pakistan's #1 Hit Radio (104.0 FM)",
        city,
        rjPersona: "RJ Fareeha - Subha Bakhair Chai & Masti",
        personaTone: "Pur-Josh, Dilkash, Dostana aur Zabardast Urdu Radio RJ Style (RJ Fareeha)",
        realTimeTopic: topic,
        currentWeather: weather,
        musicGenre: genre,
      },
      producerSummary: `15-Minute Prime Urdu Broadcast Clock for ${station} (${city}) hosted by RJ Fareeha. Features Urdu Station ID Sweeper, back-to-back Pakistani hit tracks, RJ Banter on stress busters & WhatsApp voice notes, top sponsor spots, and an energetic re-entry outro.`,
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
[Roman Urdu: "Islam-o-Alaikum! Kya haal hain aap sab ke? Main hoon aap ki host RJ Fareeha, aur aap sun rahe hain FM 104. Umeed hai aap ka din bohat zabardast guzar raha hoga. Agar aap traffic mein phanse hain ya kaam se thak gaye hain, toh bilkul tension na lein, kyunki main layi hoon aap ke لیے bohat saara good music aur positive vibes!"]
[SFX: Station Laser Whoosh into Song 1 Intro Ramp]`,
          soundEffects: ["Rubab Station Sweeper", "Sub-Bass Drop", "FM 104 Frequency Zing"],
          audioBed: "Dholak & Acoustic Guitar Morning Bed (115 BPM)",
          hostNotes: "Warm, authentic Urdu radio greeting with high positive vocal energy by RJ Fareeha. Hit the music post at 00:34."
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
[Roman Urdu: "Welcome back! Gaana toh aap ne enjoy kar liya, ab baari hai aap ke paighamaat ki. WhatsApp par itne mazay mazay ke voice notes aa rahe hain ke kya bataoon. Ek listener ne kaha hai ke unka stress breaker raat ki long drive hai. Kya baat hai, bilkul perfect! Chalein isi baat par sunte hain ek aur zabardast track, aap kahin mat jayiye ga, sunte rahiye FM 104 Fareeha ke saath!"]
[SFX: Stager Riser Transition into Next Block]`,
          soundEffects: ["Sub Sweeper", "Eastern Chime", "Impact Riser"],
          audioBed: "Atmospheric Ambient Sitar & Synth Bed (95 BPM)",
          hostNotes: "Smooth RJ Fareeha tone, recap listener voice notes, build excitement for the upcoming music track."
        }
      ]
    };
  }

  return {
    id: `block-${Date.now()}`,
    blockTitle: `15-Min Power Block: ${station} (${city})`,
    generatedAt: new Date().toISOString(),
    totalDurationSeconds: 900,
    targetDurationFormatted: "15:00",
    stationConfig: {
      stationName: station,
      frequencyOrTagline: params.frequencyOrTagline || "The Beat of the City",
      city,
      rjPersona: persona,
      personaTone: "Upbeat, local-savvy, punchy and engaging",
      realTimeTopic: topic,
      currentWeather: weather,
      musicGenre: genre,
    },
    producerSummary: `15-minute high-rotation block featuring ${station} Station ID sweep with live weather, back-to-back dynamic track transition, mid-block trending topical banter on ${topic}, a high-impact commercial cluster, and a punchy song tease outro.`,
    segments: [
      {
        id: "seg-1",
        segmentIndex: 1,
        segmentType: "STATION_ID_WEATHER",
        title: "Station ID + AI Weather/Traffic Sweep",
        subtitle: "Opening Stinger & Commuter Snapshot",
        durationSeconds: 75,
        startTimeFormatted: "00:00",
        endTimeFormatted: "01:15",
        icon: "Radio",
        badgeColor: "emerald",
        spokenScript: `[SFX: Heavy Sub-Bass Station Stinger into Upbeat Synth Bed]
"You are locked in with your AI host right here on ${station}, live across ${city}! Let's check your numbers right now: we're sitting at a gorgeous ${weather}. If you're hitting the highways, traffic is moving smoothly on the main corridors with only minor tap-outs near downtown. Keep the windows down, dial cranked all the way up, because we've got back-to-back non-stop heat coming at you right now!"
[SFX: Station Laser Whoosh into Song 1 Intro Ramp]`,
        soundEffects: ["Sub-Bass Stinger", "Weather Chime", "Laser Sweeper 04"],
        audioBed: "High-Energy Morning Drive Bed (124 BPM)",
        hostNotes: "Punchy delivery, high vocal modulation on station callout. Hit the post at 01:14."
      },
      {
        id: "seg-2",
        segmentIndex: 2,
        segmentType: "MUSIC_TRANSITION",
        title: "Music 1 transitioning to Music 2",
        subtitle: "Back-to-Back High Energy Rotation",
        durationSeconds: 420,
        startTimeFormatted: "01:15",
        endTimeFormatted: "08:15",
        icon: "Music",
        badgeColor: "indigo",
        musicTracks: [
          {
            title: "Midnight Neon Dreams",
            artist: "The Velvet Echoes",
            genre: genre,
            bpm: 122,
            durationSeconds: 210,
            introRampSeconds: 14,
            outroFadeSeconds: 8,
            transitionType: "4-Bar Beatmatched Crossfade"
          },
          {
            title: "Electric Skyline",
            artist: "Solaris Wave ft. Aria",
            genre: genre,
            bpm: 125,
            durationSeconds: 210,
            introRampSeconds: 10,
            outroFadeSeconds: 6,
            transitionType: "Hard Beat Drop with Reverb Tail"
          }
        ],
        transitionDescription: "Track 1 outros with filtered synth loop at bar 64; Track 2 kicks in on downbeat with seamless key-compatible energy ramp."
      },
      {
        id: "seg-3",
        segmentIndex: 3,
        segmentType: "RJ_BANTER",
        title: "AI RJ Banter (Trending City News)",
        subtitle: `Local Buzz: ${topic}`,
        durationSeconds: 105,
        startTimeFormatted: "08:15",
        endTimeFormatted: "10:00",
        icon: "Mic",
        badgeColor: "amber",
        spokenScript: `[SFX: Subtle Lo-Fi Rhythm Bed Fade-In]
"Back on your airwaves, and holy sparks, ${city} is buzzing today! Everyone on the feeds is talking about ${topic}. If you're heading out that way, grab your crew early because lines are already stretching around the block. Drop a voice note on our studio line or tag us @${station.replace(/\s+/g, '').toLowerCase()} to let me know what you're seeing out there. We're going to take a lightning-fast sponsor breather, and then we're right back with another round of monster tracks!"
[SFX: Rapid Beat Stutter Outro]`,
        soundEffects: ["News Ticker Chime", "Studio Phone Ping", "Whoosh Stinger"],
        audioBed: "Groovy Modern Funk Strum Bed (110 BPM)",
        hostNotes: "Incorporate conversational cadence. Keep it relatable and ask for listener feedback."
      },
      {
        id: "seg-4",
        segmentIndex: 4,
        segmentType: "COMMERCIAL_BREAK",
        title: "Commercial Ad Break",
        subtitle: "Local Sponsor Cluster (2 x 45s Spots)",
        durationSeconds: 90,
        startTimeFormatted: "10:00",
        endTimeFormatted: "11:30",
        icon: "Megaphone",
        badgeColor: "rose",
        commercialAds: [
          {
            sponsor: `${city} Artisan Coffee Roasters`,
            headline: "Fuel Your City Grind",
            copy: "Cold brew steeped 24 hours in small batches. Stop by any downtown location today and mention the station code 'ONAIR' for 20% off your morning pour.",
            callToAction: "Visit artisanroasters.com or find them on 4th & Pike.",
            durationSeconds: 45
          },
          {
            sponsor: "Apex Metro Mobility",
            headline: "Zero Emission City Cruising",
            copy: "Skip the traffic gridlock. Download the Apex app, unlock a high-speed e-bike on any street corner, and enjoy your first 30 minutes free this week.",
            callToAction: "Search Apex Mobility in the app store today.",
            durationSeconds: 45
          }
        ]
      },
      {
        id: "seg-5",
        segmentIndex: 5,
        segmentType: "SONG_OUTRO",
        title: "AI Song Outro",
        subtitle: "Re-Entry Hook, Back-Sell & Track Launch",
        durationSeconds: 90,
        startTimeFormatted: "11:30",
        endTimeFormatted: "13:00",
        icon: "RadioReceiver",
        badgeColor: "cyan",
        spokenScript: `[SFX: Station Sweeper ID 'Your City, Your Sound']
"That was two solid local spots keeping ${city} running! You're locked back into the 15-minute power hour on ${station}. Coming up next in our upcoming block, we've got exclusive ticket giveaways and brand new unreleased remixes dropping at the top of the hour. But right now, sink into this massive groove—stay right here!"
[SFX: Stager Riser Transition into Next block]`,
        soundEffects: ["Sweep FX Stager", "Vinyl Spinback Chime", "Riser Impact"],
        audioBed: "Atmospheric Synth Pad Bed (95 BPM)",
        hostNotes: "Smooth tone, tease the top-of-hour special feature, bridge directly into next track rotation."
      }
    ]
  };
}

// Active Uplift AI API Key provided by user
const ACTIVE_UPLIFT_API_KEY = "sk_api_529027b03894b60fdb82f32c1dd404df00aa9be0d7c6782592ff14cd54c94384";

function getEffectiveUpliftKey(): string {
  const envKey = process.env.UPLIFT_API_KEY;
  // Ignore known exhausted/expired keys in container environment
  if (
    envKey &&
    envKey !== "sk_api_69f98d607495428bd621a47bf82c25e0e3340bc447a425f5d28092a499e3eeab" &&
    envKey !== "sk_api_7bda80a4fcf34850537383c6bf39a1ebc09a5cb21e9045608316b7d44075daad"
  ) {
    return envKey;
  }
  return ACTIVE_UPLIFT_API_KEY;
}

// API Route: RJ voice TTS — provider "uplift" (default) or "elevenlabs" (voice "yatin" | "charvi").
// Urdu text gets aerab (zabar/zer/pesh) added by Gemini first for clearer pronunciation.
app.post("/api/tts", async (req, res) => {
  const { text, provider = "uplift", voice = DEFAULT_RJ_VOICE_KEY, aerab = true } = req.body || {};
  if (!text || typeof text !== "string") {
    return res.status(400).json({ success: false, error: "Text is required for TTS synthesis" });
  }
  if (provider !== "uplift" && provider !== "elevenlabs") {
    return res.status(400).json({ success: false, error: `Unknown TTS provider "${provider}"` });
  }
  if (provider === "elevenlabs" && !findRjVoice(voice)) {
    return res.status(400).json({ success: false, error: `Unknown RJ voice "${voice}"` });
  }
  try {
    const { audio, spokenText } = await synthesize({
      ai: getGeminiClient(),
      text: text.trim(),
      provider,
      voice,
      upliftKey: getEffectiveUpliftKey(),
      aerab: aerab !== false,
    });
    return res.json({
      success: true,
      audioData: `data:audio/mpeg;base64,${audio.toString("base64")}`,
      source: provider,
      voice: provider === "elevenlabs" ? voice : "late-night-rj",
      spokenText,
    });
  } catch (error: any) {
    const status = error instanceof TtsError ? error.status : 500;
    console.error("TTS error:", error?.message || error);
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      success: false,
      error: provider === "elevenlabs" ? "ElevenLabs TTS Error" : "Uplift AI TTS Error",
      message: error?.message || String(error),
    });
  }
});

// API Route: Uplift AI Text-to-Speech proxy for Urdu voice generation
app.post("/api/tts/uplift", async (req, res) => {
  try {
    const { 
      text, 
      voiceId = "late-night-rj", 
      outputFormat = "MP3_22050_128" 
    } = req.body;
    
    const upliftApiKey = getEffectiveUpliftKey();

    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "Text is required for TTS synthesis" });
    }

    if (!upliftApiKey) {
      return res.status(401).json({
        success: false,
        error: "Uplift API Key Missing",
        message: "UPLIFT_API_KEY is not configured in environment variables."
      });
    }

    // Call Uplift AI Text-to-Speech API endpoint with exact params
    const response = await fetch("https://api.upliftai.org/v1/synthesis/text-to-speech", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${upliftApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        voiceId: voiceId || "late-night-rj",
        text: text.trim(),
        outputFormat: outputFormat || "MP3_22050_128"
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsedMessage = errText;
      let rejectCode = "";
      try {
        const jsonErr = JSON.parse(errText);
        parsedMessage = jsonErr.message || jsonErr.error || errText;
        if (jsonErr.rejectReasonCode) {
          rejectCode = jsonErr.rejectReasonCode;
        }
      } catch (e) {}

      console.error("Uplift AI API returned error:", response.status, errText);
      const fullErrorMessage = rejectCode
        ? `Uplift AI Error (${response.status}): ${parsedMessage} [${rejectCode}]`
        : `Uplift AI Error (${response.status}): ${parsedMessage}`;

      return res.status(response.status >= 400 && response.status < 600 ? response.status : 500).json({
        success: false,
        error: `Uplift AI Error (${response.status})`,
        message: fullErrorMessage,
        rejectReasonCode: rejectCode || undefined,
        status: response.status,
        raw: errText
      });
    }

    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("audio/") || contentType.includes("application/octet-stream") || contentType.includes("binary")) {
      const audioBuffer = await response.arrayBuffer();
      const base64Audio = Buffer.from(audioBuffer).toString("base64");
      return res.json({
        success: true,
        audioData: `data:audio/mp3;base64,${base64Audio}`,
        source: "uplift-ai",
        voiceId: voiceId || "late-night-rj",
        outputFormat: outputFormat || "MP3_22050_128"
      });
    } else {
      // If it returned json (e.g. data URI or arrayBuffer directly)
      const arrayBuf = await response.arrayBuffer();
      const base64Audio = Buffer.from(arrayBuf).toString("base64");
      return res.json({
        success: true,
        audioData: `data:audio/mp3;base64,${base64Audio}`,
        source: "uplift-ai",
        voiceId: voiceId || "late-night-rj",
        outputFormat: outputFormat || "MP3_22050_128"
      });
    }
  } catch (error: any) {
    console.error("Uplift TTS error:", error);
    return res.status(500).json({
      success: false,
      error: "Uplift AI Connection Error",
      message: `Exception connecting to Uplift AI: ${error.message || error}`
    });
  }
});

// API Route: Uplift AI Status check
app.get("/api/tts/status", (req, res) => {
  const upliftKey = getEffectiveUpliftKey();
  res.json({
    upliftConfigured: Boolean(upliftKey),
    providers: ttsProviderStatus(upliftKey),
    supportedLanguages: ["ur", "ur-PK", "en-US", "en-GB"],
    defaultVoice: "late-night-rj",
    defaultFormat: "MP3_22050_128"
  });
});

// API Routes
function directorInputFrom(body: any) {
  const {
    stationName = "FM 100 Pakistan",
    city = "Karachi, Pakistan",
    rjPersona = "RJ Fareeha - Subha Bakhair Chai & Masti",
    realTimeTopic = "",
    currentWeather = "",
    musicGenre = "Pakistani Pop, Coke Studio & Classic Hits",
    frequencyOrTagline = "Pakistan's #1 Hit Radio",
    targetDurationSeconds = 300,
  } = body || {};
  const rjHost = body?.rjHost;
  const host =
    rjHost && typeof rjHost.name === "string" && rjHost.name.trim() && (rjHost.gender === "male" || rjHost.gender === "female")
      ? { name: rjHost.name.trim().slice(0, 40), gender: rjHost.gender as "male" | "female" }
      : UPLIFT_HOST;
  return {
    host,
    stationName, frequencyOrTagline, city, rjPersona, realTimeTopic, currentWeather, musicGenre,
    isUrdu: isUrduContent(`${stationName} ${city} ${rjPersona} ${realTimeTopic} ${musicGenre}`),
    targetSeconds: Math.min(Math.max(Number(targetDurationSeconds) || 300, 200), 420),
  };
}

app.post("/api/generate-rundown", async (req, res) => {
  const input = directorInputFrom(req.body);
  const ai = getGeminiClient();
  if (!ai) {
    console.log("No GEMINI_API_KEY configured, returning fallback rundown.");
    return res.json(generateFallbackRundown(input));
  }

  try {
    const rundown = await runProgramDirector(ai, process.env.GEMINI_MODEL || "gemini-3.8-flash", input, {
      deadlineMs: Number(process.env.GEMINI_TIMEOUT_MS) || 180000,
    });
    return res.json(await persistShow(rundown));
  } catch (error: any) {
    console.error("Program Director agent error:", error);
    // Fallback to avoid failing the user request
    return res.json(generateFallbackRundown(req.body || {}));
  }
});

// Streaming variant: emits the agent's thinking/tool steps live as NDJSON, then the final rundown.
app.post("/api/generate-rundown/stream", async (req, res) => {
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  const send = (event: AgentStreamEvent) => res.write(JSON.stringify(event) + "\n");

  const body = req.body || {};
  const input = directorInputFrom(body);
  const ai = getGeminiClient();
  if (!ai) {
    send({ type: "done", rundown: generateFallbackRundown(input) as any, fallback: true, error: "GEMINI_API_KEY is not configured" });
    return res.end();
  }
  // The producer pressed Stop (or closed the tab): abort the agent and its in-flight Gemini/tool calls.
  const cancel = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) cancel.abort();
  });
  try {
    const rundown = await runProgramDirector(ai, process.env.GEMINI_MODEL || "gemini-3.8-flash", input, {
      deadlineMs: Number(process.env.GEMINI_TIMEOUT_MS) || 180000,
      onThinking: turn => send({ type: "thinking", turn }),
      onToolStart: (turn, tool) => send({ type: "tool_start", turn, tool }),
      onStep: step => send({ type: "step", step }),
      signal: cancel.signal,
    });
    send({ type: "done", rundown: await persistShow(rundown) });
  } catch (error: any) {
    if (cancel.signal.aborted) {
      console.log("[agent] run cancelled by the client");
      return;
    }
    console.error("Program Director agent error:", error);
    send({ type: "done", rundown: generateFallbackRundown(body) as any, fallback: true, error: error?.message || String(error) });
  }
  res.end();
});

// Saved shows (Firestore when configured)
app.get("/api/store/status", (_req, res) => res.json(storeStatus()));

app.get("/api/shows", async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
  res.json({ shows: await listShows(limit) });
});

app.get("/api/shows/latest", async (_req, res) => {
  const show = await getShow();
  res.json({ show: show ? withSaved(show) : null });
});

app.get("/api/shows/:id", async (req, res) => {
  const show = await getShow(req.params.id);
  if (!show) return res.status(404).json({ error: "Show not found" });
  res.json({ show: withSaved(show) });
});

function withSaved(show: { id: string; rundown: ShowBlockRundown; createdAt: string }): ShowBlockRundown {
  const { backend } = storeStatus();
  return { ...show.rundown, saved: { id: show.id, backend: backend as "firestore" | "memory", createdAt: show.createdAt } };
}

// Quick preset suggestions endpoint
app.get("/api/presets", (req, res) => {
  res.json([
    {
      name: "FM 100 Karachi (Urdu Morning)",
      stationName: "FM 100 Pakistan",
      city: "Karachi, Pakistan",
      rjPersona: "RJ Daniyal - Subha Bakhair Chai & Masti",
      frequencyOrTagline: "پاکستان کی سب سے بڑی آواز (100.0 FM)",
      realTimeTopic: "Shahrah-e-Faisal traffic update & Burns Road Sunday Halwa Puri crowd",
      currentWeather: "31°C, Warm sea breeze with bright sunshine",
      musicGenre: "Pakistani Pop, Coke Studio & Classic Hits"
    },
    {
      name: "FM 101 Mast FM Lahore",
      stationName: "FM 101 Mast FM",
      city: "Lahore, Pakistan",
      rjPersona: "RJ Ayesha & Ali - Dil Dil Lahore Masti",
      frequencyOrTagline: "لاہور لاہور ہے - نان اسٹاپ میوزک (101.0 FM)",
      realTimeTopic: "Gaddafi Stadium cricket fever and MM Alam food street weekend buzz",
      currentWeather: "28°C, Pleasant evening breeze over Liberty Chowk",
      musicGenre: "Urdu Fusion, Punjabi Pop & Sufi Rock"
    },
    {
      name: "FM 91 Islamabad (Twin Cities Drive)",
      stationName: "FM 91 Islamabad",
      city: "Islamabad / Rawalpindi",
      rjPersona: "RJ Zeeshan - Margalla Sunset Vibes",
      frequencyOrTagline: "The Voice of the Youth (91.0 FM)",
      realTimeTopic: "Monal Margalla Hills hiking festival and fresh indie music drops",
      currentWeather: "24°C, Crisp mountain air and starry night",
      musicGenre: "Urdu Indie Pop, Acoustic & Lo-Fi Chill"
    },
    {
      name: "Awaz FM 107 Multan",
      stationName: "Awaz FM 107",
      city: "Multan, Pakistan",
      rjPersona: "RJ Faiza - Madinatul Auliya Evening Express",
      frequencyOrTagline: "دل کی آواز - 107 ایف ایم",
      realTimeTopic: "Mango festival celebration and local handicrafts showcase",
      currentWeather: "34°C, Clear sunny skies",
      musicGenre: "Saraiki Folk, Urdu Ghazals & Contemporary Melodies"
    },
    {
      name: "Pulse FM 104.7 Austin",
      stationName: "104.7 Pulse FM",
      city: "Austin, TX",
      rjPersona: "Hype & Energetic Morning Show Host",
      frequencyOrTagline: "Austin's #1 Hit Music Station",
      realTimeTopic: "Downtown breakfast taco festival kickoff & traffic detour on South Congress",
      currentWeather: "74°F, Bright sun with a warm morning breeze",
      musicGenre: "Upbeat Pop & Dance-Pop Hits"
    },
    {
      name: "Neon Wave 98.7 Seattle",
      stationName: "NEON WAVE 98.7",
      city: "Seattle, WA",
      rjPersona: "Jax 'Midnight' Sterling - Smooth & Chill",
      frequencyOrTagline: "Seattle's Electronic Heartbeat",
      realTimeTopic: "The new tech hub opening in South Lake Union and coffee shop culture",
      currentWeather: "64°F, Partly Cloudy with Puget Sound breeze",
      musicGenre: "Synthwave & Future Beats"
    }
  ]);
});

// Audio duration metadata endpoint
app.get("/api/audio-durations", (req, res) => {
  res.json({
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
  });
});

// Vite middleware & static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Awaaz.fm server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
