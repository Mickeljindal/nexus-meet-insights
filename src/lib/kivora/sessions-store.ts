/**
 * Local, opt-in store of recorded delivery sessions and the feedback loop that
 * lets the early-read improve over time.
 *
 * This is the honest version of "the model learns": every session and every
 * piece of feedback lives in this browser via localStorage. Nothing is
 * uploaded. Calibration is transparent statistics — the midpoint between the
 * average early-read of sessions you marked fruitful and those you did not —
 * not an opaque neural net. As you label more meetings of a type, the "likely
 * fruitful?" threshold for that type moves toward your own reality.
 */

import { useSyncExternalStore } from "react";
import type { MeetingTypeId } from "./meeting-types";

export interface RecordedSample {
  /** Seconds since session start. */
  t: number;
  presence: number;
  warmth: number;
  attention: number;
  composure: number;
  expressiveness: number;
  energy: number;
  handMotion: number;
  /** Pitch variation over recent speech, 0 = monotone, 1 = expressive. */
  vocalVariety: number;
  /** Context-weighted early-read at this instant, 0..1. */
  early: number;
}

export type Outcome = "fruitful" | "mixed" | "not";

export interface SessionFeedback {
  outcome: Outcome;
  /** 1..5 subjective quality. */
  rating: number;
  notes?: string;
  atIso: string;
}

export interface RecordedSession {
  id: string;
  typeId: MeetingTypeId;
  typeLabel: string;
  startedAtIso: string;
  durationSec: number;
  samples: RecordedSample[];
  /** Mean early-read across the first-3-minute window. */
  earlyReadAvg: number;
  earlyTrend: "rising" | "flat" | "falling";
  finalPresenceAvg: number;
  feedback?: SessionFeedback;
}

interface SessionsState {
  sessions: RecordedSession[];
}

const KEY = "kivora.sessions.v1";
const EARLY_WINDOW_SEC = 180;

function load(): SessionsState {
  if (typeof window === "undefined") return { sessions: [] };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { sessions: [] };
    const parsed = JSON.parse(raw) as SessionsState;
    if (!Array.isArray(parsed.sessions)) return { sessions: [] };
    return parsed;
  } catch {
    return { sessions: [] };
  }
}

let state: SessionsState = load();
const listeners = new Set<() => void>();

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked; keep in-memory copy */
  }
}

function set(next: SessionsState) {
  state = next;
  persist();
  listeners.forEach((l) => l());
}

export function useSessions(): RecordedSession[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state.sessions,
    () => state.sessions,
  );
}

export function getSessions(): RecordedSession[] {
  return state.sessions;
}

/* -------------------------------- helpers ------------------------------- */

function nextId(): string {
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Builds a session record from the raw samples captured during a session. */
export function buildSession(input: {
  typeId: MeetingTypeId;
  typeLabel: string;
  startedAtMs: number;
  samples: RecordedSample[];
}): RecordedSession {
  const { samples } = input;
  const early = samples.filter((s) => s.t <= EARLY_WINDOW_SEC);
  const earlyReadAvg = mean(early.map((s) => s.early));

  // Trend across the early window: compare the first third to the last third.
  let earlyTrend: RecordedSession["earlyTrend"] = "flat";
  if (early.length >= 6) {
    const third = Math.floor(early.length / 3);
    const head = mean(early.slice(0, third).map((s) => s.early));
    const tail = mean(early.slice(-third).map((s) => s.early));
    const delta = tail - head;
    earlyTrend = delta > 0.05 ? "rising" : delta < -0.05 ? "falling" : "flat";
  }

  const durationSec = samples.length ? Math.round(samples[samples.length - 1]!.t) : 0;

  return {
    id: nextId(),
    typeId: input.typeId,
    typeLabel: input.typeLabel,
    startedAtIso: new Date(input.startedAtMs).toISOString(),
    durationSec,
    samples,
    earlyReadAvg,
    earlyTrend,
    finalPresenceAvg: mean(samples.map((s) => s.presence)),
  };
}

export function saveSession(session: RecordedSession): string {
  set({ sessions: [session, ...state.sessions].slice(0, 200) });
  return session.id;
}

export function addFeedback(id: string, feedback: SessionFeedback) {
  set({
    sessions: state.sessions.map((s) => (s.id === id ? { ...s, feedback } : s)),
  });
}

export function deleteSession(id: string) {
  set({ sessions: state.sessions.filter((s) => s.id !== id) });
}

export function clearAllSessions() {
  set({ sessions: [] });
}

/* ------------------------------ calibration ----------------------------- */

export interface Calibration {
  /** Total sessions logged for this type. */
  total: number;
  /** Sessions with an outcome label. */
  labeled: number;
  fruitfulMean: number | null;
  notMean: number | null;
  /** Early-read value above which a meeting is called promising. */
  threshold: number;
  /** True once there is enough labeled data to trust the threshold. */
  learned: boolean;
}

const DEFAULT_THRESHOLD = 0.5;
const MIN_LABELED_EACH = 2;

/**
 * Per-type calibration from labeled history. The threshold is the midpoint
 * between the mean early-read of fruitful and non-fruitful sessions, so it
 * literally learns where *your* good meetings separate from your poor ones.
 */
export function getCalibration(typeId: MeetingTypeId): Calibration {
  const ofType = state.sessions.filter((s) => s.typeId === typeId);
  const labeled = ofType.filter((s) => s.feedback);
  const fruitful = labeled
    .filter((s) => s.feedback!.outcome === "fruitful")
    .map((s) => s.earlyReadAvg);
  const notFruitful = labeled
    .filter((s) => s.feedback!.outcome === "not")
    .map((s) => s.earlyReadAvg);

  const fruitfulMean = fruitful.length ? mean(fruitful) : null;
  const notMean = notFruitful.length ? mean(notFruitful) : null;

  let threshold = DEFAULT_THRESHOLD;
  let learned = false;
  if (fruitful.length >= MIN_LABELED_EACH && notFruitful.length >= MIN_LABELED_EACH) {
    threshold = (fruitfulMean! + notMean!) / 2;
    learned = true;
  } else if (fruitfulMean !== null) {
    // With only positive labels, nudge the threshold just below their average.
    threshold = Math.max(0.3, fruitfulMean - 0.1);
  }

  return {
    total: ofType.length,
    labeled: labeled.length,
    fruitfulMean,
    notMean,
    threshold,
    learned,
  };
}

export type Verdict = "promising" | "uncertain" | "unpromising" | "learning";

export interface EarlyVerdict {
  verdict: Verdict;
  /** How far above/below threshold, scaled to a rough confidence 0..1. */
  margin: number;
  calibration: Calibration;
}

/** Turns the current early-read into a human verdict against calibration. */
export function earlyVerdict(earlyRead: number, typeId: MeetingTypeId): EarlyVerdict {
  const calibration = getCalibration(typeId);
  const margin = earlyRead - calibration.threshold;

  let verdict: Verdict;
  if (!calibration.learned && calibration.labeled < MIN_LABELED_EACH) {
    // Not enough of the user's own data yet — use a neutral heuristic, and say so.
    verdict = earlyRead >= 0.58 ? "promising" : earlyRead <= 0.4 ? "unpromising" : "uncertain";
    if (calibration.labeled === 0) verdict = "learning";
  } else {
    verdict = margin > 0.06 ? "promising" : margin < -0.06 ? "unpromising" : "uncertain";
  }

  return { verdict, margin: Math.max(-1, Math.min(1, margin * 4)), calibration };
}
