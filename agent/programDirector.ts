// Program Director agent: plans a radio show block by calling tools (live weather,
// local news, song library, sponsor bookings) and iterates until the station's
// validator (submit_rundown) accepts the rundown.

import { GoogleGenAI, Content, FunctionCallingConfigMode } from "@google/genai";
import {
  toolDeclarations,
  runTool,
  commitRundown,
  segmentDuration,
  currentDaypart,
  DraftRundown,
  PREDEFINED_SONG_LIBRARY,
  PREDEFINED_AD_LIBRARY,
} from "./tools";
import type { RadioStationConfig, RundownSegment, ShowBlockRundown, AgentTraceStep } from "../src/types";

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
}

const MAX_TURNS = 12;

function systemPrompt(input: DirectorInput): string {
  return `You are the Program Director agent of an FM radio station. You plan and write one show block, end to end, using your tools.

Workflow:
1. Call get_weather and get_local_news for the station's city (in parallel). Use real facts from them in the scripts.
2. Call search_song_library and get_sponsor_bookings, then choose songs and ads that obey the rotation and traffic rules.
3. Write the block and call submit_rundown. If it returns errors, fix ALL of them and call submit_rundown again. You are done only when it returns ok=true.

Block format — exactly 5 segments in this order:
1. STATION_ID_WEATHER: station ID + live weather/traffic sweep (voice).
2. MUSIC_TRANSITION: 2-3 songs from the library (songIds) with a transitionDescription.
3. RJ_BANTER: RJ talk built on a real local item from get_local_news (voice).
4. COMMERCIAL_BREAK: 1-2 booked sponsor ads (adIds).
5. SONG_OUTRO: back-sell the songs and tease what's next (voice).
Target block length: ${input.targetSeconds} seconds total.

Voice scripts: write in the RJ persona "${input.rjPersona}". Put one spoken line or cue per line. Production cues go on their own lines in brackets, e.g. [SFX: Station sweeper], [Bed: Lo-fi tabla bed].
${
  input.isUrdu
    ? `LANGUAGE: Urdu. Spoken lines must be pure Urdu (Nastaliq) — no Latin letters, no Latin digits. Transliterate English words and station names (e.g. "FM 100" -> "ایف ایم ون ہنڈریڈ", "WhatsApp" -> "واٹس ایپ") and write numbers as Urdu words ("31°C" -> "اکتیس ڈگری"). After each Urdu paragraph add a [Roman Urdu: "..."] line for bilingual hosts.`
    : `LANGUAGE: English.`
}
Keep content light and family-friendly; never invent news that the tools did not return.`;
}

function userPrompt(input: DirectorInput): string {
  return `Produce the next show block.
- Station: ${input.stationName} (${input.frequencyOrTagline})
- City: ${input.city}
- RJ persona: ${input.rjPersona}
- Music format: ${input.musicGenre || "station default"}
- Daypart (Pakistan time): ${currentDaypart()}
${input.realTimeTopic ? `- Producer's topic hint: ${input.realTimeTopic}` : ""}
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
    rjPersona: input.rjPersona,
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

export async function runProgramDirector(
  ai: GoogleGenAI,
  model: string,
  input: DirectorInput,
  opts: { deadlineMs: number; onStep?: (step: AgentTraceStep) => void; onThinking?: (turn: number) => void }
): Promise<ShowBlockRundown> {
  const startedAt = Date.now();
  const trace: AgentTraceStep[] = [];
  const record = (step: AgentTraceStep) => {
    trace.push(step);
    opts.onStep?.(step);
    console.log(`[agent] turn ${step.turn} ${step.tool}${step.ok === false ? " ✗" : ""} (${step.ms}ms) ${step.resultSummary}`);
  };

  const history: Content[] = [{ role: "user", parts: [{ text: userPrompt(input) }] }];
  let liveWeather: string | undefined;
  let newsTopic: string | undefined;

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    if (Date.now() - startedAt > opts.deadlineMs) throw new Error(`Agent exceeded ${opts.deadlineMs / 1000}s deadline`);
    opts.onThinking?.(turn);

    const response = await ai.models.generateContent({
      model,
      contents: history,
      config: {
        systemInstruction: systemPrompt(input),
        tools: [{ functionDeclarations: toolDeclarations }],
        // ANY = the agent must always act through a tool; it finishes only via an accepted submit_rundown.
        toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
      },
    });

    const modelContent = response.candidates?.[0]?.content;
    const calls = response.functionCalls ?? [];
    if (!modelContent || calls.length === 0) throw new Error("Agent returned no tool call");
    // Keep the model turn verbatim (preserves thought signatures required by Gemini 3).
    history.push(modelContent);

    const ctx = { ai, model, isUrdu: input.isUrdu, targetSeconds: input.targetSeconds };
    const results = await Promise.all(
      calls.map(async call => {
        const t0 = Date.now();
        let result: any;
        try {
          result = await runTool(call.name!, call.args ?? {}, ctx);
        } catch (err: any) {
          result = { error: err?.message || String(err) };
        }
        return { call, result, ms: Date.now() - t0 };
      })
    );

    let accepted: DraftRundown | null = null;
    for (const { call, result, ms } of results) {
      const ok = !result?.error && result?.ok !== false;
      if (call.name === "get_weather" && ok) {
        liveWeather = `${Math.round(result.temperatureC)}°C, ${result.condition} (feels like ${Math.round(result.feelsLikeC)}°C, humidity ${result.humidityPct}%)`;
      }
      if (call.name === "get_local_news" && ok) newsTopic = summarize(result.headlines, 160);
      if (call.name === "submit_rundown" && result?.ok) accepted = call.args as unknown as DraftRundown;

      record({
        turn,
        tool: call.name!,
        args: call.name === "submit_rundown" ? `${(call.args as any)?.segments?.length ?? 0} segments` : summarize(call.args, 160),
        resultSummary: describeResult(call.name!, result),
        ok,
        ms,
        errors: call.name === "submit_rundown" && !result?.ok ? result?.errors : undefined,
        sources: call.name === "get_local_news" ? result?.sources : undefined,
      });
    }

    if (accepted) {
      commitRundown(accepted);
      const rundown = hydrate(accepted, input, liveWeather, newsTopic);
      return { ...rundown, agentTrace: trace };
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
