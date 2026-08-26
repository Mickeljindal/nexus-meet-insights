/**
 * Live session domain shared by the content script, service worker and panel.
 *
 * Everything here is pure so the same reducer runs in all three contexts. The
 * service worker owns the authoritative copy and mirrors it to chrome.storage,
 * because MV3 suspends workers aggressively and in-memory state would be lost.
 */

import type {
  EngagementScore,
  EngagementWeights,
  EventType,
  Meeting,
  MeetingEvent,
  Participant,
} from "@/lib/kivora/types";
import { computeEngagementScore, DEFAULT_WEIGHTS } from "@/lib/kivora/engagement";

/** Where a transcript segment's text actually came from. */
export type TranscriptSource = "meet_captions" | "local_whisper";

export interface LiveTranscriptSegment {
  id: string;
  speaker: string;
  text: string;
  startMs: number;
  endMs: number;
  /** False while Meet is still revising the caption row. */
  final: boolean;
  source: TranscriptSource;
}

export type LiveEventType =
  | "participant_joined"
  | "participant_left"
  | "chat_sent"
  | "hand_raised"
  | "reaction_sent"
  | "screen_share_started"
  | "screen_share_ended";

export interface LiveEvent {
  id: string;
  type: LiveEventType;
  atMs: number;
  actor?: string;
  detail?: string;
}

export interface LiveParticipant {
  id: string;
  name: string;
  firstSeenMs: number;
  lastJoinedMs: number;
  /** Accumulated presence, excluding the currently open interval. */
  attendedMs: number;
  rejoinCount: number;
  present: boolean;
}

/**
 * What this session can actually observe. Surfaced in the UI so a zero is never
 * confused with "measured zero".
 */
export interface CaptureCapabilities {
  captionsEnabled: boolean;
  rosterObservable: boolean;
  chatObservable: boolean;
  handRaiseObservable: boolean;
  transcriptSource: TranscriptSource | "none";
}

export type SessionStatus = "idle" | "recording" | "paused" | "ended";

export interface CueEvidence {
  segmentId: string;
  speaker: string;
  atMs: number;
  quote: string;
}

export type CueKind = "question" | "action_item" | "decision" | "risk" | "topic_shift";

export interface Cue {
  id: string;
  kind: CueKind;
  title: string;
  owner?: string;
  dueDate?: string;
  confidence: number;
  evidence: CueEvidence;
  confirmed: boolean;
  dismissed: boolean;
}

export interface LiveSession {
  id: string;
  tabId: number;
  meetingCode: string;
  title: string;
  startedAtIso: string;
  startedAtMs: number;
  endedAtIso?: string;
  status: SessionStatus;
  segments: LiveTranscriptSegment[];
  events: LiveEvent[];
  participants: LiveParticipant[];
  cues: Cue[];
  capabilities: CaptureCapabilities;
}

export const EMPTY_CAPABILITIES: CaptureCapabilities = {
  captionsEnabled: false,
  rosterObservable: false,
  chatObservable: false,
  handRaiseObservable: false,
  transcriptSource: "none",
};

let idCounter = 0;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}`;
}

export function createSession(input: {
  tabId: number;
  meetingCode: string;
  title: string;
}): LiveSession {
  const now = Date.now();
  return {
    id: nextId("live"),
    tabId: input.tabId,
    meetingCode: input.meetingCode,
    title: input.title,
    startedAtIso: new Date(now).toISOString(),
    startedAtMs: now,
    status: "recording",
    segments: [],
    events: [],
    participants: [],
    cues: [],
    capabilities: { ...EMPTY_CAPABILITIES },
  };
}

/* ------------------------------- reducers ------------------------------- */

/**
 * Upserts a caption row. Meet rewrites a row in place while the speaker is
 * still talking, so a segment is matched by id and replaced rather than
 * appended, which would otherwise produce a stuttering duplicate transcript.
 */
export function upsertSegment(session: LiveSession, segment: LiveTranscriptSegment): LiveSession {
  const index = session.segments.findIndex((s) => s.id === segment.id);
  if (index === -1) {
    return { ...session, segments: [...session.segments, segment] };
  }
  const segments = session.segments.slice();
  segments[index] = segment;
  return { ...session, segments };
}

export function appendEvent(session: LiveSession, event: LiveEvent): LiveSession {
  return { ...session, events: [...session.events, event] };
}

export function appendCues(session: LiveSession, cues: Cue[]): LiveSession {
  if (cues.length === 0) return session;
  const seen = new Set(session.cues.map((c) => `${c.kind}:${c.title.toLowerCase()}`));
  const fresh = cues.filter((c) => !seen.has(`${c.kind}:${c.title.toLowerCase()}`));
  if (fresh.length === 0) return session;
  return { ...session, cues: [...session.cues, ...fresh] };
}

export function setCueState(
  session: LiveSession,
  cueId: string,
  patch: Partial<Pick<Cue, "confirmed" | "dismissed">>,
): LiveSession {
  return {
    ...session,
    cues: session.cues.map((c) => (c.id === cueId ? { ...c, ...patch } : c)),
  };
}

/**
 * Reconciles the roster against the tiles currently visible in the Meet DOM.
 * Anyone who disappears is marked absent and their presence interval is closed;
 * anyone who reappears counts as a rejoin rather than a new attendee.
 */
export function reconcileRoster(
  session: LiveSession,
  present: Array<{ id: string; name: string }>,
  atMs: number,
): { session: LiveSession; events: LiveEvent[] } {
  const presentIds = new Set(present.map((p) => p.id));
  const byId = new Map(session.participants.map((p) => [p.id, p]));
  const events: LiveEvent[] = [];
  const next: LiveParticipant[] = [];

  for (const incoming of present) {
    const existing = byId.get(incoming.id);
    if (!existing) {
      next.push({
        id: incoming.id,
        name: incoming.name,
        firstSeenMs: atMs,
        lastJoinedMs: atMs,
        attendedMs: 0,
        rejoinCount: 0,
        present: true,
      });
      events.push({
        id: nextId("evt"),
        type: "participant_joined",
        atMs,
        actor: incoming.name,
      });
      continue;
    }
    if (!existing.present) {
      next.push({
        ...existing,
        name: incoming.name || existing.name,
        present: true,
        lastJoinedMs: atMs,
        rejoinCount: existing.rejoinCount + 1,
      });
      events.push({
        id: nextId("evt"),
        type: "participant_joined",
        atMs,
        actor: incoming.name,
        detail: "rejoined",
      });
      continue;
    }
    next.push({ ...existing, name: incoming.name || existing.name });
  }

  for (const existing of session.participants) {
    if (presentIds.has(existing.id)) continue;
    if (existing.present) {
      next.push({
        ...existing,
        present: false,
        attendedMs: existing.attendedMs + Math.max(0, atMs - existing.lastJoinedMs),
      });
      events.push({
        id: nextId("evt"),
        type: "participant_left",
        atMs,
        actor: existing.name,
      });
    } else {
      next.push(existing);
    }
  }

  return {
    session: { ...session, participants: next, events: [...session.events, ...events] },
    events,
  };
}

export function endSession(session: LiveSession, atMs: number): LiveSession {
  return {
    ...session,
    status: "ended",
    endedAtIso: new Date(atMs).toISOString(),
    participants: session.participants.map((p) =>
      p.present
        ? {
            ...p,
            present: false,
            attendedMs: p.attendedMs + Math.max(0, atMs - p.lastJoinedMs),
          }
        : p,
    ),
  };
}

/** Presence in ms including the currently open interval. */
export function attendedMsAt(p: LiveParticipant, nowMs: number): number {
  return p.present ? p.attendedMs + Math.max(0, nowMs - p.lastJoinedMs) : p.attendedMs;
}

export function durationMinutes(session: LiveSession, nowMs: number): number {
  const end =
    session.status === "ended" && session.endedAtIso
      ? new Date(session.endedAtIso).getTime()
      : nowMs;
  return Math.max(1, Math.round((end - session.startedAtMs) / 60_000));
}

/* --------------------------- engagement adapter -------------------------- */

const EVENT_TYPE_MAP: Record<LiveEventType, EventType> = {
  participant_joined: "attendee_joined",
  participant_left: "attendee_left",
  chat_sent: "chat_sent",
  hand_raised: "hand_raised",
  reaction_sent: "reaction_sent",
  screen_share_started: "screen_share_started",
  screen_share_ended: "screen_share_ended",
};

/** Engagement components that a Google Meet tab simply cannot observe. */
export const UNOBSERVABLE_IN_MEET: Array<keyof EngagementWeights> = [
  "resourceEngagement",
  "activeViewing",
];

/**
 * Redistributes weight away from components Meet cannot supply.
 *
 * Without this the score would silently lose the 35 points assigned to
 * resource clicks and active-viewing signals, making every real meeting look
 * disengaged. Renormalizing keeps the score a fair 0-100 over what is actually
 * measurable, and the excluded components are listed in the UI.
 */
export function liveWeights(base: EngagementWeights = DEFAULT_WEIGHTS): EngagementWeights {
  const excluded = new Set<keyof EngagementWeights>(UNOBSERVABLE_IN_MEET);
  const keys = Object.keys(base) as Array<keyof EngagementWeights>;
  const kept = keys.filter((k) => !excluded.has(k));
  const keptTotal = kept.reduce((sum, k) => sum + base[k], 0);
  const result = {} as EngagementWeights;
  for (const k of keys) {
    result[k] = excluded.has(k) || keptTotal === 0 ? 0 : base[k] / keptTotal;
  }
  return result;
}

/**
 * Projects the live session onto the Kivora domain shapes so the existing,
 * already-reviewed scoring function is reused verbatim rather than duplicated.
 */
export function toKivoraShapes(
  session: LiveSession,
  nowMs: number,
): { meeting: Meeting; participants: Participant[]; events: MeetingEvent[] } {
  const minutes = durationMinutes(session, nowMs);

  const meeting: Meeting = {
    id: session.id,
    title: session.title,
    kind: "internal",
    account: "Google Meet",
    startedAt: session.startedAtIso,
    durationMinutes: minutes,
    sourcePlatform: "Google Meet (live)",
    localFilePath: "(live session — no recording written)",
    dataLocation: "local_only",
    processingProfile: "live_assist",
    transcriptionModel:
      session.capabilities.transcriptSource === "meet_captions"
        ? "Google Meet live captions"
        : session.capabilities.transcriptSource === "local_whisper"
          ? "whisper (on-device, WebGPU)"
          : "none",
    llmModel: "rule-based local extractor",
    language: "auto",
    diarizationEnabled: session.capabilities.transcriptSource === "meet_captions",
    piiRedaction: false,
    embeddingsIndexed: false,
    encryptedAtRest: false,
    retentionPolicyId: "ret_standard",
    tags: ["live", "google-meet"],
    attendeeCount: session.participants.length,
    summary: "",
    technicalHealth: 100,
    processing: { state: "running", stage: "transcribe", progress: 0.5 },
  };

  const participants: Participant[] = session.participants.map((p) => ({
    id: p.id,
    meetingId: session.id,
    displayName: p.name,
    role: "Attendee",
    organization: "—",
    speakerLabel: p.name,
    joinedAt: Math.round((p.firstSeenMs - session.startedAtMs) / 1000),
    leftAt: Math.round((nowMs - session.startedAtMs) / 1000),
    attendedMinutes: Math.round(attendedMsAt(p, nowMs) / 60_000),
    rejoinCount: p.rejoinCount,
  }));

  const events: MeetingEvent[] = session.events.map((e) => ({
    id: e.id,
    meetingId: session.id,
    eventType: EVENT_TYPE_MAP[e.type],
    timestamp: Math.round(e.atMs / 1000),
    sourcePlatform: "Google Meet",
    metadata: e.detail ? { detail: e.detail } : {},
    createdAt: session.startedAtMs + e.atMs,
  }));

  return { meeting, participants, events };
}

export function scoreLiveSession(
  session: LiveSession,
  nowMs: number,
  base?: EngagementWeights,
): EngagementScore {
  const { meeting, participants, events } = toKivoraShapes(session, nowMs);
  return computeEngagementScore({
    meeting,
    participants,
    events,
    technicalEvents: [],
    weights: liveWeights(base),
  });
}
