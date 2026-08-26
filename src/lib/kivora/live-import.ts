/**
 * Ingests a live session captured by the Kivora browser extension.
 *
 * The payload arrives through the clipboard, so it is untrusted input and is
 * validated structurally before anything touches the store. The app owns this
 * schema; the extension is just one possible producer of it.
 */

import { z } from "zod";
import type {
  DataRetentionPolicy,
  Meeting,
  MeetingEvent,
  MeetingInsight,
  Participant,
  TranscriptSegment,
  EventType,
  InsightKind,
} from "./types";

const transcriptSourceSchema = z.enum(["meet_captions", "local_whisper", "none"]);

const segmentSchema = z.object({
  id: z.string().min(1),
  speaker: z.string(),
  text: z.string(),
  startMs: z.number().finite().nonnegative(),
  endMs: z.number().finite().nonnegative(),
  final: z.boolean(),
  source: z.enum(["meet_captions", "local_whisper"]),
});

const eventSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "participant_joined",
    "participant_left",
    "chat_sent",
    "hand_raised",
    "reaction_sent",
    "screen_share_started",
    "screen_share_ended",
  ]),
  atMs: z.number().finite().nonnegative(),
  actor: z.string().optional(),
  detail: z.string().optional(),
});

const participantSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  firstSeenMs: z.number().finite(),
  lastJoinedMs: z.number().finite(),
  attendedMs: z.number().finite().nonnegative(),
  rejoinCount: z.number().finite().nonnegative(),
  present: z.boolean(),
});

const cueSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["question", "action_item", "decision", "risk", "topic_shift"]),
  title: z.string(),
  owner: z.string().optional(),
  dueDate: z.string().optional(),
  confidence: z.number().finite(),
  evidence: z.object({
    segmentId: z.string(),
    speaker: z.string(),
    atMs: z.number().finite().nonnegative(),
    quote: z.string(),
  }),
  confirmed: z.boolean(),
  dismissed: z.boolean(),
});

export const liveSessionSchema = z.object({
  id: z.string().min(1),
  meetingCode: z.string(),
  title: z.string(),
  startedAtIso: z.string(),
  startedAtMs: z.number().finite(),
  endedAtIso: z.string().optional(),
  status: z.enum(["idle", "recording", "paused", "ended"]),
  segments: z.array(segmentSchema),
  events: z.array(eventSchema),
  participants: z.array(participantSchema),
  cues: z.array(cueSchema),
  capabilities: z.object({
    captionsEnabled: z.boolean(),
    rosterObservable: z.boolean(),
    chatObservable: z.boolean(),
    handRaiseObservable: z.boolean(),
    transcriptSource: transcriptSourceSchema,
  }),
});

export type LiveSessionPayload = z.infer<typeof liveSessionSchema>;

export interface ParsedLiveSession {
  meeting: Meeting;
  participants: Participant[];
  events: MeetingEvent[];
  transcript: TranscriptSegment[];
  insights: MeetingInsight[];
  retentionPolicy?: DataRetentionPolicy;
}

const EVENT_MAP: Record<LiveSessionPayload["events"][number]["type"], EventType> = {
  participant_joined: "attendee_joined",
  participant_left: "attendee_left",
  chat_sent: "chat_sent",
  hand_raised: "hand_raised",
  reaction_sent: "reaction_sent",
  screen_share_started: "screen_share_started",
  screen_share_ended: "screen_share_ended",
};

const INSIGHT_MAP: Record<LiveSessionPayload["cues"][number]["kind"], InsightKind> = {
  question: "question",
  action_item: "action_item",
  decision: "decision",
  risk: "risk",
  topic_shift: "topic",
};

/** Parses and validates a raw JSON string. Returns a typed error instead of throwing. */
export function parseLiveSessionJson(
  raw: string,
): { ok: true; payload: LiveSessionPayload } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That is not valid JSON. Copy the session again from the panel." };
  }
  const result = liveSessionSchema.safeParse(json);
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first?.path.join(".") ?? "payload";
    return {
      ok: false,
      error: `This JSON is not a Kivora live session (${path}: ${first?.message ?? "invalid"}).`,
    };
  }
  return { ok: true, payload: result.data };
}

function endMs(payload: LiveSessionPayload): number {
  if (payload.endedAtIso) {
    const parsed = new Date(payload.endedAtIso).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  const lastSegment = payload.segments.reduce((max, s) => Math.max(max, s.endMs), 0);
  return payload.startedAtMs + lastSegment;
}

function buildSummary(payload: LiveSessionPayload, counts: Record<string, number>): string {
  const source =
    payload.capabilities.transcriptSource === "meet_captions"
      ? "Google Meet's caption service produced the transcript text; cue extraction and scoring ran locally in the browser"
      : payload.capabilities.transcriptSource === "local_whisper"
        ? "Transcription and extraction both ran on this device"
        : "No transcript source was active for this session";

  const confirmed = payload.cues.filter((c) => c.confirmed).length;
  const caveats: string[] = [];
  if (!payload.capabilities.rosterObservable) {
    caveats.push("the participant roster was not observable, so attendance figures are incomplete");
  }
  if (!payload.capabilities.chatObservable) {
    caveats.push("chat was not open, so chat activity was not counted");
  }

  return [
    `Live Google Meet session (${payload.meetingCode}) with ${payload.participants.length} observed attendees and ${payload.segments.length} transcript segments.`,
    `Extracted ${counts["action_item"] ?? 0} action items, ${counts["decision"] ?? 0} decisions, ${counts["question"] ?? 0} questions and ${counts["risk"] ?? 0} risks; ${confirmed} were confirmed during the call.`,
    `${source}.`,
    caveats.length > 0
      ? `Caveats: ${caveats.join("; ")}. Unobservable engagement components were excluded from the score rather than counted as zero.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Projects a validated live session onto the Kivora domain model. */
export function toKivoraMeeting(payload: LiveSessionPayload): ParsedLiveSession {
  const finishedAt = endMs(payload);
  const durationMinutes = Math.max(1, Math.round((finishedAt - payload.startedAtMs) / 60_000));
  const meetingId = payload.id;

  const participants: Participant[] = payload.participants.map((p) => ({
    id: p.id,
    meetingId,
    displayName: p.name,
    role: "Attendee",
    organization: "—",
    speakerLabel: p.name,
    joinedAt: Math.max(0, Math.round((p.firstSeenMs - payload.startedAtMs) / 1000)),
    leftAt: Math.round((finishedAt - payload.startedAtMs) / 1000),
    attendedMinutes: Math.round(p.attendedMs / 60_000),
    rejoinCount: p.rejoinCount,
  }));

  const events: MeetingEvent[] = payload.events.map((e) => ({
    id: e.id,
    meetingId,
    eventType: EVENT_MAP[e.type],
    timestamp: Math.round(e.atMs / 1000),
    sourcePlatform: "Google Meet",
    metadata: {
      ...(e.actor ? { actor: e.actor } : {}),
      ...(e.detail ? { detail: e.detail } : {}),
    },
    createdAt: payload.startedAtMs + e.atMs,
  }));

  const speakerToParticipant = new Map(payload.participants.map((p) => [p.name, p.id]));

  const transcript: TranscriptSegment[] = payload.segments
    .filter((s) => s.final && s.text.trim().length > 0)
    .map((s) => {
      const participantId = speakerToParticipant.get(s.speaker);
      return {
        id: s.id,
        meetingId,
        start: s.startMs / 1000,
        end: s.endMs / 1000,
        speakerLabel: s.speaker,
        ...(participantId ? { participantId } : {}),
        text: s.text,
        // Meet's caption stream carries no per-segment confidence value, so the
        // UI must show "not reported" rather than a fabricated percentage.
        confidence: 1,
        confidenceReported: s.source !== "meet_captions",
      };
    });

  const counts: Record<string, number> = {};
  const insights: MeetingInsight[] = payload.cues
    .filter((c) => !c.dismissed)
    .map((c) => {
      const kind = INSIGHT_MAP[c.kind];
      counts[kind] = (counts[kind] ?? 0) + 1;
      const segment = payload.segments.find((s) => s.id === c.evidence.segmentId);
      return {
        id: c.id,
        meetingId,
        kind,
        title: c.title,
        ...(c.owner ? { owner: c.owner } : {}),
        ...(c.dueDate ? { dueDate: c.dueDate } : {}),
        needsReview: !c.confirmed,
        evidence: [
          {
            start: c.evidence.atMs / 1000,
            end: (segment?.endMs ?? c.evidence.atMs) / 1000,
            speakerLabel: c.evidence.speaker,
            quote: c.evidence.quote,
            confidence: c.confidence,
            model: "rule-based local extractor",
          },
        ],
      };
    });

  const meeting: Meeting = {
    id: meetingId,
    title: payload.title,
    kind: "internal",
    account: "Google Meet",
    startedAt: payload.startedAtIso,
    durationMinutes,
    sourcePlatform: "Google Meet (live)",
    localFilePath: "(live session — no recording was written)",
    dataLocation: "local_only",
    processingProfile: "live_assist",
    transcriptionModel:
      payload.capabilities.transcriptSource === "meet_captions"
        ? "Google Meet live captions (cloud ASR)"
        : payload.capabilities.transcriptSource === "local_whisper"
          ? "whisper (on-device, WebGPU)"
          : "none",
    llmModel: "rule-based local extractor",
    language: "auto",
    diarizationEnabled: payload.capabilities.transcriptSource === "meet_captions",
    piiRedaction: false,
    embeddingsIndexed: false,
    encryptedAtRest: false,
    retentionPolicyId: "ret_standard",
    tags: ["live", "google-meet", payload.meetingCode],
    attendeeCount: payload.participants.length,
    summary: buildSummary(payload, counts),
    technicalHealth: 100,
    processing: { state: "completed", stage: "report", progress: 1 },
  };

  return { meeting, participants, events, transcript, insights };
}
