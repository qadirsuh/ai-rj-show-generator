export interface RadioStationConfig {
  stationName: string;
  frequencyOrTagline: string;
  city: string;
  rjPersona: string;
  personaTone: string;
  realTimeTopic: string;
  currentWeather: string;
  musicGenre: string;
}

export type SegmentType = 
  | 'STATION_ID_WEATHER'
  | 'MUSIC_TRANSITION'
  | 'RJ_BANTER'
  | 'COMMERCIAL_BREAK'
  | 'SONG_OUTRO';

export interface VoiceTrackCue {
  text: string;
  type: 'speech' | 'sfx' | 'bed' | 'direction';
}

export interface MusicTrack {
  title: string;
  artist: string;
  genre?: string;
  bpm?: number;
  durationSeconds: number;
  introRampSeconds?: number;
  outroFadeSeconds?: number;
  transitionType?: string;
  audioUrl?: string;
  previewUrl?: string;
}

export interface CommercialAd {
  sponsor: string;
  headline: string;
  copy: string;
  callToAction: string;
  durationSeconds: number;
  audioUrl?: string;
}

export interface RundownSegment {
  id: string;
  segmentIndex: number;
  segmentType: SegmentType;
  title: string;
  subtitle: string;
  durationSeconds: number;
  startTimeFormatted: string;
  endTimeFormatted: string;
  icon: string;
  badgeColor: string;
  
  // Voice Track content
  spokenScript?: string;
  scriptCues?: VoiceTrackCue[];
  soundEffects?: string[];
  audioBed?: string;
  hostNotes?: string;
  
  // Music content
  musicTracks?: MusicTrack[];
  transitionDescription?: string;
  
  // Commercial content
  commercialAds?: CommercialAd[];
}

export interface ShowBlockRundown {
  id: string;
  blockTitle: string;
  generatedAt: string;
  totalDurationSeconds: number;
  targetDurationFormatted: string;
  stationConfig: RadioStationConfig;
  producerSummary: string;
  segments: RundownSegment[];
  /** RJ the scripts were written for (name + gender); the voice should match. */
  host?: { name: string; gender: "male" | "female" };
  /** Steps the Program Director agent took to build this block (tool calls + results). */
  agentTrace?: AgentTraceStep[];
  /** Set once the show is saved (Firestore, or memory when no database is configured). */
  saved?: { id: string; backend: "firestore" | "memory"; createdAt: string };
}

export interface AgentTraceStep {
  turn: number;
  tool: string;
  args: string;
  resultSummary: string;
  ok: boolean;
  ms: number;
  /** Validator errors when submit_rundown rejected the draft. */
  errors?: string[];
  /** Web sources returned by get_local_news. */
  sources?: Array<{ title?: string; url?: string }>;
}

/** Events streamed (NDJSON) by POST /api/generate-rundown/stream. */
export type AgentStreamEvent =
  | { type: "thinking"; turn: number }
  /** A tool call has started (steps for the same turn may run in parallel). */
  | { type: "tool_start"; turn: number; tool: string }
  | { type: "step"; step: AgentTraceStep }
  | { type: "done"; rundown: ShowBlockRundown; fallback?: boolean; error?: string };

export interface GenerateRequestPayload {
  rjHost?: { name: string; gender: "male" | "female" };
  stationName: string;
  city: string;
  rjPersona: string;
  realTimeTopic: string;
  currentWeather: string;
  musicGenre?: string;
  frequencyOrTagline?: string;
}
