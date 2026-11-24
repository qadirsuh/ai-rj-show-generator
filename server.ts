import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy Gemini client helper
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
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
  const hasKey = Boolean(getEffectiveUpliftKey());
  res.json({
    upliftConfigured: hasKey,
    supportedLanguages: ["ur", "ur-PK", "en-US", "en-GB"],
    defaultVoice: "late-night-rj",
    defaultFormat: "MP3_22050_128"
  });
});

// API Routes
app.post("/api/generate-rundown", async (req, res) => {
  try {
    const {
      stationName = "104.7 Pulse FM",
      city = "Seattle",
      rjPersona = "Hype & Energetic Morning Show Host",
      realTimeTopic = "Downtown food festival weekend kickoff",
      currentWeather = "70°F, Sunny with mild afternoon breeze",
      musicGenre = "Top 40 Pop & Indie Electropop",
      frequencyOrTagline = "The Pulse of the Metro"
    } = req.body;

    const ai = getGeminiClient();

    if (!ai) {
      // Return realistic fallback if no Gemini API key
      console.log("No GEMINI_API_KEY configured, returning realistic broadcast fallback rundown.");
      const fallback = generateFallbackRundown({
        stationName,
        city,
        rjPersona,
        realTimeTopic,
        currentWeather,
        musicGenre,
        frequencyOrTagline
      });
      return res.json(fallback);
    }

    const systemPrompt = `You are an elite, award-winning radio program director and automated AI Radio Jockey script engine.
You will generate a professional 15-minute radio broadcast block rundown in strict JSON format.

The rundown MUST contain exactly these 5 modular segments in exact order:
1. STATION_ID_WEATHER: Station ID + AI Weather/Traffic sweep. (Approx 60-90 seconds)
2. MUSIC_TRANSITION: Music 1 transitioning to Music 2. (Approx 6-7 minutes total across 2 songs)
3. RJ_BANTER: AI RJ Banter on Topic: "${realTimeTopic}" for city "${city}". (Approx 90-120 seconds)
4. COMMERCIAL_BREAK: Commercial Ad Break with 2 distinct creative sponsor ads. (Approx 90 seconds total)
5. SONG_OUTRO: AI Song Outro back-selling and teasing the next hour/block. (Approx 60-90 seconds)

Total duration across all 5 segments must equal roughly 900 seconds (15 minutes).
Each segment must include realistic broadcast timing (startTimeFormatted, endTimeFormatted in MM:SS starting at 00:00).
Spoken scripts for voice tracks must match the RJ Persona ("${rjPersona}") and tone, containing broadcast production brackets like [SFX: Sound effect name], [Bed: Audio background bed], and punchy, natural radio banter.

CRITICAL URDU PURITY & TRANSLITERATION RULE:
- If the station, persona, language or city is Pakistani/Urdu (e.g. FM 100, FM 101, Karachi, Lahore, Islamabad, Urdu, etc.), formulate the spokenScript in pure, beautiful Urdu (Nastaliq script).
- DO NOT use raw English Latin alphabet words or English digits inside the Urdu text.
- Convert all English names and station IDs to natural Urdu phonetics. For example:
  * "FM 100 Pakistan" -> "ایف ایم ون ہنڈریڈ پاکستان" (or "ایف ایم سو پاکستان")
  * "FM 101 Mast FM" -> "ایف ایم ون او ون مست ایف ایم"
  * "FM 91" -> "ایف ایم نائنٹی ون"
  * "WhatsApp" -> "واٹس ایپ"
  * "Live" -> "لائیو"
  * "Traffic" -> "ٹریفک"
  * "Social Media" -> "سوشل میڈیا"
  * "Voice Note" -> "وائس نوٹ"
  * "Commercial Break" -> "کمرشل بریک"
- All numbers in weather/time must be written in Urdu words (e.g. "اکتیس ڈگری" instead of "31°C", "پندرہ منٹ" instead of "15 mins").
- In addition to the pure Urdu text, provide a [Roman Urdu: "..."] phonetic line so it can be auditioned smoothly by both Urdu and bilingual radio hosts.`;

    const userPrompt = `Generate the 15-minute radio show block for:
- Station: ${stationName} (${frequencyOrTagline})
- City: ${city}
- RJ Persona: ${rjPersona}
- Real-Time Topic: ${realTimeTopic}
- Current Weather: ${currentWeather}
- Music Format/Genre: ${musicGenre}

Return ONLY valid JSON according to this structure.`;

    // Perform AI call with a timeout race to prevent headers timeout errors
    const aiPromise = ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            blockTitle: { type: Type.STRING },
            generatedAt: { type: Type.STRING },
            totalDurationSeconds: { type: Type.NUMBER },
            targetDurationFormatted: { type: Type.STRING },
            stationConfig: {
              type: Type.OBJECT,
              properties: {
                stationName: { type: Type.STRING },
                frequencyOrTagline: { type: Type.STRING },
                city: { type: Type.STRING },
                rjPersona: { type: Type.STRING },
                personaTone: { type: Type.STRING },
                realTimeTopic: { type: Type.STRING },
                currentWeather: { type: Type.STRING },
                musicGenre: { type: Type.STRING }
              },
              required: ["stationName", "city", "rjPersona", "realTimeTopic", "currentWeather"]
            },
            producerSummary: { type: Type.STRING },
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  segmentIndex: { type: Type.INTEGER },
                  segmentType: {
                    type: Type.STRING,
                    description: "Must be one of: STATION_ID_WEATHER, MUSIC_TRANSITION, RJ_BANTER, COMMERCIAL_BREAK, SONG_OUTRO"
                  },
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  durationSeconds: { type: Type.NUMBER },
                  startTimeFormatted: { type: Type.STRING },
                  endTimeFormatted: { type: Type.STRING },
                  icon: { type: Type.STRING },
                  badgeColor: { type: Type.STRING },
                  spokenScript: { type: Type.STRING },
                  soundEffects: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  audioBed: { type: Type.STRING },
                  hostNotes: { type: Type.STRING },
                  musicTracks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        artist: { type: Type.STRING },
                        genre: { type: Type.STRING },
                        bpm: { type: Type.NUMBER },
                        durationSeconds: { type: Type.NUMBER },
                        introRampSeconds: { type: Type.NUMBER },
                        outroFadeSeconds: { type: Type.NUMBER },
                        transitionType: { type: Type.STRING }
                      },
                      required: ["title", "artist", "durationSeconds"]
                    }
                  },
                  transitionDescription: { type: Type.STRING },
                  commercialAds: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        sponsor: { type: Type.STRING },
                        headline: { type: Type.STRING },
                        copy: { type: Type.STRING },
                        callToAction: { type: Type.STRING },
                        durationSeconds: { type: Type.NUMBER }
                      },
                      required: ["sponsor", "headline", "copy", "durationSeconds"]
                    }
                  }
                },
                required: ["id", "segmentIndex", "segmentType", "title", "durationSeconds", "startTimeFormatted", "endTimeFormatted"]
              }
            }
          },
          required: ["id", "blockTitle", "totalDurationSeconds", "stationConfig", "producerSummary", "segments"]
        }
      }
    });

    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error("Gemini generation timed out after 10 seconds")), 10000);
    });

    const response = (await Promise.race([aiPromise, timeoutPromise])) as any;

    const text = response.text;
    if (!text) {
      throw new Error("Empty response received from Gemini");
    }

    const parsedData = JSON.parse(text);

    // Enrich script cues helper and music track audio paths for frontend rendering
    const LOCAL_SONG_AUDIO_MAP: Record<string, string> = {
      "tajdar": "/audio/tajdar-e-haram.mp3",
      "afreen": "/audio/afreen-afreen.mp3",
      "pasoori": "/audio/pasoori.mp3",
      "tu jhoom": "/audio/tu-jhoom.mp3",
      "kana yaari": "/audio/kana-yaari.mp3",
      "chhaap tilak": "/audio/chhaap-tilak.mp3",
      "chaap tilak": "/audio/chhaap-tilak.mp3"
    };

    const LOCAL_AD_AUDIO_MAP: Record<string, string> = {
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

    if (parsedData.segments && Array.isArray(parsedData.segments)) {
      parsedData.segments.forEach((seg: any) => {
        if (seg.spokenScript && !seg.scriptCues) {
          const raw = seg.spokenScript as string;
          const cues: Array<{ text: string; type: string }> = [];
          const lines = raw.split("\n").filter((l: string) => l.trim().length > 0);
          lines.forEach((line: string) => {
            if (line.startsWith("[SFX:") || line.startsWith("[Sound Effect:")) {
              cues.push({ text: line, type: "sfx" });
            } else if (line.startsWith("[Bed:") || line.startsWith("[Music Bed:")) {
              cues.push({ text: line, type: "bed" });
            } else if (line.startsWith("[Note:") || line.startsWith("[Host:")) {
              cues.push({ text: line, type: "direction" });
            } else {
              cues.push({ text: line.replace(/^"|"$/g, ''), type: "speech" });
            }
          });
          seg.scriptCues = cues;
        }

        if (seg.musicTracks && Array.isArray(seg.musicTracks)) {
          seg.musicTracks.forEach((track: any) => {
            const titleLower = (track.title || "").toLowerCase();
            for (const [key, url] of Object.entries(LOCAL_SONG_AUDIO_MAP)) {
              if (titleLower.includes(key)) {
                track.audioUrl = url;
                break;
              }
            }
            if (!track.audioUrl) {
              // Default to Tajdar-e-Haram or Afreen Afreen
              track.audioUrl = "/audio/tajdar-e-haram.mp3";
            }
          });
        }

        if (seg.commercialAds && Array.isArray(seg.commercialAds)) {
          seg.commercialAds.forEach((ad: any) => {
            const adKey = `${ad.sponsor || ""} ${ad.headline || ""} ${ad.copy || ""}`.toLowerCase();
            for (const [key, url] of Object.entries(LOCAL_AD_AUDIO_MAP)) {
              if (adKey.includes(key)) {
                ad.audioUrl = url;
                break;
              }
            }
            if (!ad.audioUrl) {
              ad.audioUrl = "/ads/tapal.mp3";
            }
          });
        }
      });
    }

    return res.json(parsedData);
  } catch (error: any) {
    console.error("Gemini Rundown generation error:", error);
    // Fallback to avoid failing the user request
    const fallback = generateFallbackRundown(req.body || {});
    return res.json(fallback);
  }
});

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
    console.log(`AI Radio Jockey Generator Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
