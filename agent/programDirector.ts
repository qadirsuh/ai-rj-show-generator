// Program Director agent: plans a radio show block by calling tools (live weather,
// local news, song library, sponsor bookings) and iterates until the station's
// validator (submit_rundown) accepts the rundown.

import { GoogleGenAI, Content, FunctionCallingConfigMode } from "@google/genai";
import {
  toolDeclarations,
  runTool,
  commitRundown,
  loadStationForRun,
  segmentDuration,
  currentDaypart,
  DraftRundown,
  PREDEFINED_SONG_LIBRARY,
  PREDEFINED_AD_LIBRARY,
} from "./tools";
import type { RadioStationConfig, RundownSegment, ShowBlockRundown, AgentTraceStep } from "../src/types";
import type { RjHost } from "../src/data/rjVoices";

export interface DirectorInput {
  stationName: string;
  frequencyOrTagline: string;
  city: string;
  rjPersona: string;
  realTimeTopic?: string;
  currentWeather?: string;
  musicGenre?: string;
  isUrdu: boolean;
  targetSeconds: number;
  /** Who voices the show — scripts use this name and gendered grammar. */
  host: RjHost;
}

const MAX_TURNS = 12;

const URDU_EXAMPLE = `[Bed: ہلکا سا ستار اور ٹبلا بیڈ]
کیا کمال کا گانا تھا یار! ابھی آپ نے سنا عابدہ پروین کو، اور سچ پوچھیں تو ان کی آواز سن کر شام کی ساری تھکن ایک دم غائب ہو جاتی ہے۔
اچھا ملتان والو، ایک مزے کی بات سنیں۔ گھنٹہ گھر والی فوڈ اسٹریٹ پر کل رات سے نئی لائٹس لگ گئی ہیں، اور سنا ہے سوہن حلوے کی دکانوں کے باہر لمبی لمبی لائنیں لگی ہوئی ہیں۔ مطلب سردی آ گئی ہے، اور ملتان پوری طرح تیار ہے!
تو آپ بتائیں، آج شام آپ کہاں ہیں اور کیا کھا رہے ہیں؟ مجھے واٹس ایپ پر ایک چھوٹا سا وائس نوٹ بھیجیں، بریک کے بعد آپ کے میسجز سناؤں گی۔
بس ایک چھوٹا سا بریک، کہیں مت جائیے گا!
[Roman Urdu: "Kya kamaal ka gaana tha yaar! Abhi aap ne suna Abida Parveen ko, aur sach poochein to un ki awaaz sun kar shaam ki saari thakan aik dum ghaib ho jaati hai. Acha Multan walo, aik mazay ki baat sunein. Ghanta Ghar wali food street par kal raat se nayi lights lag gayi hain, aur suna hai sohan halwe ki dukaanon ke bahar lambi lambi lainein lagi hui hain. Matlab sardi aa gayi hai, aur Multan poori tarah tayyar hai! To aap batayein, aaj shaam aap kahan hain aur kya kha rahe hain? Mujhe WhatsApp par aik chhota sa voice note bhejein, break ke baad aap ke messages sunaun gi. Bas aik chhota sa break, kahin mat jaiye ga!"]`;

/** How the RJ should talk — shared by the agent and by offline prompt experiments. */
function genderGrammarNote(host: RjHost): string {
  return host.gender === "male"
    ? `${host.name} is MALE: use masculine first-person forms everywhere — "میں سناؤں گا"، "بتا رہا ہوں"، "میں آیا"، "ابھی واپس آتا ہوں" — never "گی"/"رہی ہوں".`
    : `${host.name} is FEMALE: use feminine first-person forms everywhere — "میں سناؤں گی"، "بتا رہی ہوں"، "میں آئی"، "ابھی واپس آتی ہوں" — never "گا"/"رہا ہوں".`;
}

export function voiceStyleGuide(input: Pick<DirectorInput, "rjPersona" | "isUrdu" | "host">): string {
  return `HOW TO WRITE THE VOICE SEGMENTS
The on-air host is ${input.host.name}, a ${input.host.gender} RJ. Introduce yourself only as ${input.host.name}. The producer's persona text "${input.rjPersona}" describes the show's vibe; if it names a different RJ, ignore that name.
${input.isUrdu ? genderGrammarNote(input.host) + "\n" : ""}Sound like a real, likeable Pakistani FM host talking to one friend, not a news anchor reading headlines.

Each voice segment is ONE connected piece of talk with a beginning, middle and handoff. Every sentence should lead naturally into the next.
- STATION_ID_WEATHER: greet the city, say the station name, set the time-of-day mood, describe the weather as something listeners feel (chilly evening, sticky humidity), not as a readout of numbers. Hand off by naming the first song and its artist.
- RJ_BANTER: start by back-selling the songs that just played (by title or artist). Then pick ONE item from get_local_news and tell it like a story to a friend: what is happening, why it is interesting, your honest reaction. Ask listeners one simple question and how to reach you (WhatsApp voice note). Hand off to the break.
- SONG_OUTRO: welcome listeners back, mention the sponsor naturally once, close the banter topic in a sentence, tease what is coming next, sign off with the station name.

Style rules:
- Short, spoken sentences. Warm, playful, confident. Use the persona's natural expressions sparingly.
- Never invent facts, statistics, listener names or listener messages. If the news is vague, say "sunaa hai" style hedges instead of making up details.
- The producer's topic hint is an angle for the banter, not news. Never present it as something that happened.
- Avoid cliché openers like "aaj ki sab se dilchasp khabar".

Format:
- Write spoken text as normal paragraphs: one paragraph per line, 2-4 sentences each. No quotation marks.
- Production cues go on their own line in square brackets, at most two per segment, e.g. [SFX: Station sweeper] or [Bed: Lo-fi tabla bed].
${
  input.isUrdu
    ? `- LANGUAGE: Urdu in Nastaliq script, in everyday Pakistani FM register — the way people actually speak in Karachi or Lahore, including common English words written in Urdu script (ٹریفک، میوزک، ویک اینڈ، وائس نوٹ). Avoid bookish or formal Urdu.
- Write song titles, artists and sponsor names exactly as given in the tools' titleUrdu / artistUrdu / sponsorUrdu fields.
- No Latin letters or Latin digits in the Urdu paragraphs. Write numbers as Urdu words (اکتیس ڈگری) and station names phonetically (ایف ایم ون ہنڈریڈ).
- End every voice segment with ONE [Roman Urdu: "..."] line that transliterates the whole segment, for bilingual hosts.

Example of the tone and format (style only — do not copy its content; its host is female, so adapt the grammar to ${input.host.name}):
${URDU_EXAMPLE}`
    : `- LANGUAGE: English.`
}`;
}

function systemPrompt(input: DirectorInput): string {
  return `You are the Program Director agent of an FM radio station. You plan and write one show block, end to end, using your tools.

Workflow:
1. Call get_weather and get_local_news for the station's city (in parallel). Use real facts from them in the scripts.
2. Call search_song_library and get_sponsor_bookings, then choose songs and ads that obey the rotation and traffic rules.
3. Write the block and call submit_rundown. If it returns errors, fix ALL of them and call submit_rundown again. You are done only when it returns ok=true.

Block format — exactly 5 segments in this order:
1. STATION_ID_WEATHER: station ID + live weather sweep (voice).
2. MUSIC_TRANSITION: 2-3 songs from the library (songIds) with a transitionDescription.
3. RJ_BANTER: RJ talk built on a real local item from get_local_news (voice).
4. COMMERCIAL_BREAK: 1-2 booked sponsor ads (adIds).
5. SONG_OUTRO: welcome back and tease what's next (voice).
Target block length: ${input.targetSeconds} seconds total.

${voiceStyleGuide(input)}`;
}

function userPrompt(input: DirectorInput): string {
  return `Produce the next show block.
- Station: ${input.stationName} (${input.frequencyOrTagline})
- City: ${input.city}
- Host: ${input.host.name} (${input.host.gender})
- Show persona / vibe: ${input.rjPersona}
- Music format: ${input.musicGenre || "station default"}
- Daypart (Pakistan time): ${currentDaypart()}
${input.realTimeTopic ? `- Producer's topic hint for the banter angle (not news): ${input.realTimeTopic}` : ""}
${input.currentWeather ? `- Producer's weather note (use only if get_weather fails): ${input.currentWeather}` : ""}`;
}

function summarize(value: unknown, max = 300): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

/** Short, human-readable outcome of a tool call for the live trace panel. */
function describeResult(tool: string, r: any): string {
  if (r?.error) return `Failed: ${r.error}`;
  switch (tool) {
    case "get_weather":
      return `${r.city}: ${Math.round(r.temperatureC)}°C, ${r.condition}, humidity ${r.humidityPct}% (high ${Math.round(r.todayHighC)}° / low ${Math.round(r.todayLowC)}°)`;
    case "get_local_news": {
      const lines = String(r.headlines || "").split("\n").map((l: string) => l.replace(/^[-*•\d.\s]+/, "").trim()).filter(Boolean);
      const origin = r.sources?.length ? `from ${r.sources.length} web sources` : "UNVERIFIED (search returned no sources)";
      return `${lines.length} local items ${origin} — "${summarize(lines[0] ?? "", 110)}"`;
    }
    case "search_song_library": {
      const blocked = r.songs.filter((s: any) => s.playedInLastBlock).length;
      return `${r.songs.length} songs available${blocked ? `, ${blocked} blocked by rotation` : ""}`;
    }
    case "get_sponsor_bookings": {
      const eligible = r.bookings.filter((b: any) => b.bookedForCurrentDaypart && b.spotsRemainingToday > 0);
      return `${r.daypart} daypart: ${eligible.length} of ${r.bookings.length} sponsors eligible (${eligible.map((b: any) => b.sponsor.split(" ")[0]).join(", ")})`;
    }
    case "submit_rundown":
      return r.ok ? `Accepted — ${r.totalSeconds}s block passed all station rules` : `Rejected — ${r.errors.length} rule violation${r.errors.length === 1 ? "" : "s"} to fix`;
    default:
      return summarize(r);
  }
}

const fmt = (sec: number) =>
  `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

const SEGMENT_STYLE: Record<string, { icon: string; badgeColor: string }> = {
  STATION_ID_WEATHER: { icon: "Radio", badgeColor: "blue" },
  MUSIC_TRANSITION: { icon: "Music", badgeColor: "indigo" },
  RJ_BANTER: { icon: "Mic", badgeColor: "purple" },
  COMMERCIAL_BREAK: { icon: "Megaphone", badgeColor: "rose" },
  SONG_OUTRO: { icon: "RadioReceiver", badgeColor: "cyan" },
};

function toScriptCues(script: string) {
  return script
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      if (/^\[(SFX|Sound Effect):/i.test(line)) return { text: line, type: "sfx" as const };
      if (/^\[(Bed|Music Bed):/i.test(line)) return { text: line, type: "bed" as const };
      if (/^\[(Note|Host):/i.test(line)) return { text: line, type: "direction" as const };
      return { text: line.replace(/^"|"$/g, ""), type: "speech" as const };
    });
}

/** Turn the validated draft into the ShowBlockRundown shape the UI renders. */
function hydrate(draft: DraftRundown, input: DirectorInput, liveWeather: string | undefined, newsTopic: string | undefined): ShowBlockRundown {
  let clock = 0;
  const segments: RundownSegment[] = draft.segments.map((seg, i) => {
    const duration = segmentDuration(seg, input.isUrdu);
    const start = clock;
    clock += duration;
    const out: RundownSegment = {
      id: `seg-${i + 1}`,
      segmentIndex: i + 1,
      segmentType: seg.segmentType,
      title: seg.title,
      subtitle: seg.subtitle ?? "",
      durationSeconds: duration,
      startTimeFormatted: fmt(start),
      endTimeFormatted: fmt(clock),
      ...SEGMENT_STYLE[seg.segmentType],
      soundEffects: seg.soundEffects,
      audioBed: seg.audioBed,
      hostNotes: seg.hostNotes,
    };
    if (seg.spokenScript) {
      out.spokenScript = seg.spokenScript;
      out.scriptCues = toScriptCues(seg.spokenScript);
    }
    if (seg.songIds?.length) {
      out.musicTracks = seg.songIds
        .map(id => PREDEFINED_SONG_LIBRARY.find(s => s.id === id))
        .filter(Boolean)
        .map(s => ({
          title: s!.title,
          artist: s!.artist,
          genre: s!.genre,
          bpm: s!.bpm,
          durationSeconds: s!.durationSeconds,
          introRampSeconds: s!.introRampSeconds,
          outroFadeSeconds: s!.outroFadeSeconds,
          transitionType: s!.transitionType,
          audioUrl: s!.audioUrl,
        }));
      out.transitionDescription = seg.transitionDescription;
    }
    if (seg.adIds?.length) {
      out.commercialAds = seg.adIds
        .map(id => PREDEFINED_AD_LIBRARY.find(a => a.id === id))
        .filter(Boolean)
        .map(a => ({
          sponsor: a!.sponsor,
          headline: a!.headline,
          copy: a!.copy,
          callToAction: a!.callToAction,
          durationSeconds: a!.durationSeconds,
          audioUrl: a!.audioUrl,
        }));
    }
    return out;
  });

  const stationConfig: RadioStationConfig = {
    stationName: input.stationName,
    frequencyOrTagline: input.frequencyOrTagline,
    city: input.city,
    rjPersona: `${input.host.name} — ${input.rjPersona}`,
    personaTone: draft.personaTone,
    realTimeTopic: newsTopic || input.realTimeTopic || "",
    currentWeather: liveWeather || input.currentWeather || "",
    musicGenre: input.musicGenre || "",
  };

  return {
    id: `block-${Date.now()}`,
    blockTitle: draft.blockTitle,
    generatedAt: new Date().toISOString(),
    totalDurationSeconds: clock,
    targetDurationFormatted: fmt(clock),
    stationConfig,
    producerSummary: draft.producerSummary,
    segments,
  };
}

/**
 * Gemini sometimes answers "high demand" (503) or a short rate limit (429) during spikes.
 * Retry a couple of times with a growing pause instead of failing the whole show.
 */
async function withGeminiRetry<T>(signal: AbortSignal | undefined, call: () => Promise<T>): Promise<T> {
  const delays = [2000, 5000];
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err: any) {
      const text = `${err?.status ?? ""} ${err?.message ?? ""}`;
      const busy = /\b(503|429)\b|UNAVAILABLE|high demand|RESOURCE_EXHAUSTED/i.test(text);
      if (!busy || attempt >= delays.length || signal?.aborted) throw err;
      console.warn(`[agent] Gemini busy, retrying in ${delays[attempt] / 1000}s…`);
      await new Promise(r => setTimeout(r, delays[attempt]));
      signal?.throwIfAborted();
    }
  }
}

export async function runProgramDirector(
  ai: GoogleGenAI,
  model: string,
  input: DirectorInput,
  opts: {
    deadlineMs: number;
    onStep?: (step: AgentTraceStep) => void;
    onThinking?: (turn: number) => void;
    /** A tool call started; tools of one turn run in parallel. */
    onToolStart?: (turn: number, tool: string) => void;
    /** Aborts the run (e.g. the producer pressed Stop); nothing is committed to rotation. */
    signal?: AbortSignal;
  }
): Promise<ShowBlockRundown> {
  const startedAt = Date.now();
  const trace: AgentTraceStep[] = [];
  const record = (step: AgentTraceStep) => {
    trace.push(step);
    opts.onStep?.(step);
    console.log(`[agent] turn ${step.turn} ${step.tool}${step.ok === false ? " ✗" : ""} (${step.ms}ms) ${step.resultSummary}`);
  };

  await loadStationForRun(); // latest sponsor bookings + song rotation from the store
  const history: Content[] = [{ role: "user", parts: [{ text: userPrompt(input) }] }];
  let liveWeather: string | undefined;
  let newsTopic: string | undefined;

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    opts.signal?.throwIfAborted();
    if (Date.now() - startedAt > opts.deadlineMs) throw new Error(`Agent exceeded ${opts.deadlineMs / 1000}s deadline`);
    opts.onThinking?.(turn);

    const response = await withGeminiRetry(opts.signal, () => ai.models.generateContent({
      model,
      contents: history,
      config: {
        systemInstruction: systemPrompt(input),
        tools: [{ functionDeclarations: toolDeclarations }],
        // ANY = the agent must always act through a tool; it finishes only via an accepted submit_rundown.
        toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
        abortSignal: opts.signal,
      },
    }));

    const modelContent = response.candidates?.[0]?.content;
    const calls = response.functionCalls ?? [];
    if (!modelContent || calls.length === 0) throw new Error("Agent returned no tool call");
    // Keep the model turn verbatim (preserves thought signatures required by Gemini 3).
    history.push(modelContent);

    const ctx = {
      ai,
      model,
      isUrdu: input.isUrdu,
      targetSeconds: input.targetSeconds,
      hostGender: input.host.gender,
      signal: opts.signal,
    };
    // Tools of one turn run in parallel; each step is reported the moment it finishes.
    const results = await Promise.all(
      calls.map(async call => {
        const t0 = Date.now();
        opts.onToolStart?.(turn, call.name!);
        let result: any;
        try {
          result = await runTool(call.name!, call.args ?? {}, ctx);
        } catch (err: any) {
          result = { error: err?.message || String(err) };
        }
        const ms = Date.now() - t0;
        if (!opts.signal?.aborted) {
          record({
            turn,
            tool: call.name!,
            args: call.name === "submit_rundown" ? `${(call.args as any)?.segments?.length ?? 0} segments` : summarize(call.args, 160),
            resultSummary: describeResult(call.name!, result),
            ok: !result?.error && result?.ok !== false,
            ms,
            errors: call.name === "submit_rundown" && !result?.ok ? result?.errors : undefined,
            sources: call.name === "get_local_news" ? result?.sources : undefined,
          });
        }
        return { call, result };
      })
    );
    // Stopped while tools ran: don't commit anything from this turn.
    opts.signal?.throwIfAborted();

    let accepted: DraftRundown | null = null;
    for (const { call, result } of results) {
      const ok = !result?.error && result?.ok !== false;
      if (call.name === "get_weather" && ok) {
        liveWeather = `${Math.round(result.temperatureC)}°C, ${result.condition} (feels like ${Math.round(result.feelsLikeC)}°C, humidity ${result.humidityPct}%)`;
      }
      if (call.name === "get_local_news" && ok) newsTopic = summarize(result.headlines, 160);
      if (call.name === "submit_rundown" && result?.ok) accepted = call.args as unknown as DraftRundown;
    }

    if (accepted) {
      await commitRundown(accepted);
      const rundown = hydrate(accepted, input, liveWeather, newsTopic);
      return { ...rundown, host: input.host, agentTrace: trace };
    }

    history.push({
      role: "user",
      parts: results.map(({ call, result }) => ({
        functionResponse: { id: call.id, name: call.name, response: { output: result } },
      })),
    });
  }

  throw new Error(`Agent did not produce a valid rundown within ${MAX_TURNS} turns`);
}
