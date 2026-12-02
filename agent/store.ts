// Persistence for Awaaz.fm: station state (sponsor bookings + song rotation) and generated shows.
// Uses Cloud Firestore when configured (FIRESTORE_PROJECT_ID, or automatically on Cloud Run);
// otherwise keeps everything in memory so local development works without credentials.
//
// Firestore layout:
//   stations/{stationId}  { sponsorBookings[], lastBlockSongIds[], bookingDay, updatedAt }
//   shows/{autoId}        { rundown, stationName, city, hostName, totalDurationSeconds, createdAt }

import type { Firestore } from "@google-cloud/firestore";
import type { ShowBlockRundown } from "../src/types";

export interface SponsorBooking {
  adId: string;
  spotsBookedToday: number;
  spotsAiredToday: number;
  priority: "high" | "normal";
  dayparts: Array<"morning" | "afternoon" | "evening" | "night">;
}

export interface StationState {
  sponsorBookings: SponsorBooking[];
  /** Songs aired in the previous show block — the rotation rule forbids immediate repeats. */
  lastBlockSongIds: string[];
  /** Pakistan date (YYYY-MM-DD) the "aired today" counts belong to. */
  bookingDay: string;
}

export interface SavedShowSummary {
  id: string;
  blockTitle: string;
  stationName: string;
  city: string;
  hostName?: string;
  totalDurationSeconds: number;
  createdAt: string;
}

const DEFAULT_BOOKINGS: SponsorBooking[] = [
  { adId: "ad-tapal", spotsBookedToday: 8, spotsAiredToday: 0, priority: "high", dayparts: ["morning", "evening"] },
  { adId: "ad-easypaisa", spotsBookedToday: 6, spotsAiredToday: 0, priority: "high", dayparts: ["morning", "afternoon", "evening"] },
  { adId: "ad-meezan", spotsBookedToday: 4, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "afternoon"] },
  { adId: "ad-foodpanda", spotsBookedToday: 6, spotsAiredToday: 0, priority: "normal", dayparts: ["afternoon", "evening", "night"] },
  { adId: "ad-shan", spotsBookedToday: 4, spotsAiredToday: 0, priority: "normal", dayparts: ["afternoon", "evening"] },
  { adId: "ad-zong", spotsBookedToday: 5, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "afternoon", "evening", "night"] },
  { adId: "ad-bykea", spotsBookedToday: 5, spotsAiredToday: 0, priority: "normal", dayparts: ["morning", "evening", "night"] },
];

const STATION_ID = "default";

export const pakistanDay = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const freshState = (): StationState => ({
  sponsorBookings: DEFAULT_BOOKINGS.map(b => ({ ...b })),
  lastBlockSongIds: [],
  bookingDay: pakistanDay(),
});

/** A new day in Pakistan: the day's spots start again; rotation history carries over. */
function rollDay(state: StationState): StationState {
  const today = pakistanDay();
  if (state.bookingDay === today) return state;
  return { ...state, bookingDay: today, sponsorBookings: state.sponsorBookings.map(b => ({ ...b, spotsAiredToday: 0 })) };
}

// ---------------------------------------------------------------------------
// Backend selection
// ---------------------------------------------------------------------------

let db: Firestore | null = null;
let backendError: string | null = null;
// Read lazily: server.ts loads .env after its imports are evaluated.
const projectIdFromEnv = () => process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
const wantFirestore = () =>
  process.env.FIRESTORE_ENABLED !== "false" && Boolean(projectIdFromEnv() || process.env.K_SERVICE);

async function firestore(): Promise<Firestore | null> {
  if (!wantFirestore() || backendError) return null;
  if (!db) {
    const projectId = projectIdFromEnv();
    const { Firestore } = await import("@google-cloud/firestore");
    db = new Firestore({
      ...(projectId ? { projectId } : {}),
      ...(process.env.FIRESTORE_DATABASE_ID ? { databaseId: process.env.FIRESTORE_DATABASE_ID } : {}),
      ignoreUndefinedProperties: true,
    });
  }
  return db;
}

/**
 * Firestore call failed. Configuration problems (no credentials, no permission, database
 * missing) switch to in-memory storage for the rest of the process; anything else is logged
 * and only this call uses memory.
 */
function fallBack(err: any) {
  const message = err?.message || String(err);
  const permanent = [5, 7, 16].includes(err?.code) || /default credentials|Could not load|not found|NOT_FOUND/i.test(message);
  if (permanent && !backendError) {
    backendError = message;
    console.warn(`[store] Firestore unavailable, using in-memory storage: ${message}`);
  } else if (!permanent) {
    console.warn(`[store] Firestore call failed, using memory for this request: ${message}`);
  }
}

export function storeStatus() {
  return {
    backend: wantFirestore() && !backendError ? "firestore" : "memory",
    projectId: projectIdFromEnv() || (process.env.K_SERVICE ? "(Cloud Run default)" : null),
    error: backendError,
  };
}

// ---------------------------------------------------------------------------
// Station state
// ---------------------------------------------------------------------------

let memoryState: StationState = freshState();

export async function loadStationState(): Promise<StationState> {
  const fs = await firestore();
  if (fs) {
    try {
      const snap = await fs.collection("stations").doc(STATION_ID).get();
      return rollDay(snap.exists ? (snap.data() as StationState) : freshState());
    } catch (err) {
      fallBack(err);
    }
  }
  memoryState = rollDay(memoryState);
  return structuredClone(memoryState);
}

/** Atomically read → change → write the station state (safe when two shows finish at once). */
export async function updateStationState(change: (state: StationState) => StationState): Promise<StationState> {
  const fs = await firestore();
  if (fs) {
    try {
      const ref = fs.collection("stations").doc(STATION_ID);
      return await fs.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const next = change(rollDay(snap.exists ? (snap.data() as StationState) : freshState()));
        tx.set(ref, { ...next, updatedAt: new Date().toISOString() });
        return next;
      });
    } catch (err) {
      fallBack(err);
    }
  }
  memoryState = change(rollDay(memoryState));
  return structuredClone(memoryState);
}

// ---------------------------------------------------------------------------
// Shows
// ---------------------------------------------------------------------------

const memoryShows: Array<{ id: string; rundown: ShowBlockRundown; createdAt: string }> = [];

const summarize = (id: string, rundown: ShowBlockRundown, createdAt: string): SavedShowSummary => ({
  id,
  blockTitle: rundown.blockTitle,
  stationName: rundown.stationConfig?.stationName,
  city: rundown.stationConfig?.city,
  hostName: rundown.host?.name,
  totalDurationSeconds: rundown.totalDurationSeconds,
  createdAt,
});

/** Saves a generated show; returns its id. */
export async function saveShow(rundown: ShowBlockRundown): Promise<string> {
  const createdAt = new Date().toISOString();
  const fs = await firestore();
  if (fs) {
    try {
      const ref = await fs.collection("shows").add({
        rundown: JSON.parse(JSON.stringify(rundown)), // plain data only
        stationName: rundown.stationConfig?.stationName,
        city: rundown.stationConfig?.city,
        hostName: rundown.host?.name ?? null,
        totalDurationSeconds: rundown.totalDurationSeconds,
        createdAt,
      });
      return ref.id;
    } catch (err) {
      fallBack(err);
    }
  }
  const id = `mem-${Date.now()}`;
  memoryShows.unshift({ id, rundown, createdAt });
  memoryShows.splice(20);
  return id;
}

export async function listShows(limit = 10): Promise<SavedShowSummary[]> {
  const fs = await firestore();
  if (fs) {
    try {
      const snap = await fs.collection("shows").orderBy("createdAt", "desc").limit(limit).get();
      return snap.docs.map(d => summarize(d.id, d.get("rundown"), d.get("createdAt")));
    } catch (err) {
      fallBack(err);
    }
  }
  return memoryShows.slice(0, limit).map(s => summarize(s.id, s.rundown, s.createdAt));
}

export async function getShow(id?: string): Promise<{ id: string; rundown: ShowBlockRundown; createdAt: string } | null> {
  const fs = await firestore();
  if (fs) {
    try {
      if (id) {
        const d = await fs.collection("shows").doc(id).get();
        return d.exists ? { id: d.id, rundown: d.get("rundown"), createdAt: d.get("createdAt") } : null;
      }
      const snap = await fs.collection("shows").orderBy("createdAt", "desc").limit(1).get();
      const d = snap.docs[0];
      return d ? { id: d.id, rundown: d.get("rundown"), createdAt: d.get("createdAt") } : null;
    } catch (err) {
      fallBack(err);
    }
  }
  const found = id ? memoryShows.find(s => s.id === id) : memoryShows[0];
  return found ? { ...found } : null;
}
