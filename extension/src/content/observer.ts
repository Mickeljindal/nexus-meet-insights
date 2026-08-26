/**
 * Content script: watches a Google Meet tab and streams normalized observations
 * to the service worker.
 *
 * Timing note: every timestamp leaving this file is absolute epoch ms. The
 * service worker owns the session clock and rebases them, so a reload of the
 * content script cannot shift the transcript timeline.
 */

import type { ContentMessage } from "../lib/messages";
import type { CaptureCapabilities, LiveTranscriptSegment } from "../lib/live-session";
import {
  captionsEnabled,
  findCaptionContainer,
  isInCall,
  isSomeonePresenting,
  parseCaptionRows,
  readChatMessageCount,
  readMeetingCode,
  readMeetingTitle,
  readRaisedHands,
  readRoster,
  type CaptionRow,
} from "./meet-dom";

const CAPTION_POLL_MS = 350;
const SIGNAL_POLL_MS = 4_000;
/** A caption row is treated as complete after this much silence. */
const FINALIZE_AFTER_MS = 2_500;
/** Meet virtualizes tiles, so absence must persist before it counts as leaving. */
const ABSENCE_GRACE_MS = 45_000;

interface RowState {
  segmentId: string;
  speaker: string;
  text: string;
  startedAtMs: number;
  lastChangeMs: number;
  finalized: boolean;
  sent: string;
}

const rowStates = new WeakMap<HTMLElement, RowState>();
const trackedRows = new Set<HTMLElement>();

const knownParticipants = new Map<string, string>();
const missingSince = new Map<string, number>();

let joined = false;
let seq = 0;
let lastChatCount: number | null = null;
let raisedHands = new Set<string>();
let presenting = false;
let capabilities: CaptureCapabilities = {
  captionsEnabled: false,
  rosterObservable: false,
  chatObservable: false,
  handRaiseObservable: false,
  transcriptSource: "none",
};

function send(message: ContentMessage): void {
  try {
    void chrome.runtime.sendMessage(message).catch(() => {
      /* worker asleep or panel closed; observations resume on next tick */
    });
  } catch {
    /* extension context invalidated during reload */
  }
}

function segmentId(): string {
  seq += 1;
  return `seg_${Date.now().toString(36)}_${seq.toString(36)}`;
}

function emitSegment(state: RowState, final: boolean): void {
  const segment: LiveTranscriptSegment = {
    id: state.segmentId,
    speaker: state.speaker,
    text: state.text,
    startMs: state.startedAtMs,
    endMs: final ? state.lastChangeMs : Date.now(),
    final,
    source: "meet_captions",
  };
  send({ type: "meet/segment", segment });
  state.sent = state.text;
}

function finalize(row: HTMLElement): void {
  const state = rowStates.get(row);
  trackedRows.delete(row);
  if (!state || state.finalized) return;
  state.finalized = true;
  if (state.text.length > 0) emitSegment(state, true);
}

function pollCaptions(): void {
  const container = findCaptionContainer();
  const now = Date.now();

  if (!container) {
    for (const row of Array.from(trackedRows)) finalize(row);
    return;
  }

  let rows: CaptionRow[] = [];
  try {
    rows = parseCaptionRows(container);
  } catch {
    return;
  }

  const current = new Set<HTMLElement>();

  for (const row of rows) {
    current.add(row.element);
    let state = rowStates.get(row.element);

    if (!state) {
      state = {
        segmentId: segmentId(),
        speaker: row.speaker,
        text: row.text,
        startedAtMs: now,
        lastChangeMs: now,
        finalized: false,
        sent: "",
      };
      rowStates.set(row.element, state);
      trackedRows.add(row.element);
      emitSegment(state, false);
      continue;
    }

    trackedRows.add(row.element);

    // Meet sometimes reuses a row element for the next speaker. Treat a speaker
    // change as a boundary so two utterances never merge into one segment.
    if (row.speaker !== state.speaker && row.speaker !== "Unknown speaker") {
      finalize(row.element);
      const fresh: RowState = {
        segmentId: segmentId(),
        speaker: row.speaker,
        text: row.text,
        startedAtMs: now,
        lastChangeMs: now,
        finalized: false,
        sent: "",
      };
      rowStates.set(row.element, fresh);
      trackedRows.add(row.element);
      emitSegment(fresh, false);
      continue;
    }

    if (row.text !== state.text) {
      state.text = row.text;
      state.lastChangeMs = now;
      state.finalized = false;
      if (state.text !== state.sent) emitSegment(state, false);
    }
  }

  // Rows removed from the DOM, or gone quiet, are complete.
  for (const row of Array.from(trackedRows)) {
    if (!current.has(row) || !container.contains(row)) {
      finalize(row);
      continue;
    }
    const state = rowStates.get(row);
    if (state && !state.finalized && now - state.lastChangeMs > FINALIZE_AFTER_MS) {
      state.finalized = true;
      emitSegment(state, true);
      trackedRows.delete(row);
    }
  }
}

function pollSignals(): void {
  const now = Date.now();

  const roster = readRoster();
  if (roster.observable) {
    const seenIds = new Set<string>();
    for (const entry of roster.entries) {
      seenIds.add(entry.id);
      knownParticipants.set(entry.id, entry.name);
      missingSince.delete(entry.id);
    }
    for (const id of knownParticipants.keys()) {
      if (!seenIds.has(id) && !missingSince.has(id)) missingSince.set(id, now);
    }

    const present: Array<{ id: string; name: string }> = [];
    for (const [id, name] of knownParticipants) {
      const since = missingSince.get(id);
      if (since !== undefined && now - since > ABSENCE_GRACE_MS) continue;
      present.push({ id, name });
    }
    send({ type: "meet/roster", present });
  }

  const chat = readChatMessageCount();
  if (chat.observable) {
    if (lastChatCount === null) {
      lastChatCount = chat.count;
    } else if (chat.count > lastChatCount) {
      const delta = chat.count - lastChatCount;
      for (let i = 0; i < delta; i += 1) {
        send({ type: "meet/event", event: { type: "chat_sent", atMs: now } });
      }
      lastChatCount = chat.count;
    } else if (chat.count < lastChatCount) {
      lastChatCount = chat.count;
    }
  }

  const hands = readRaisedHands();
  if (hands.observable) {
    const next = new Set(hands.names);
    for (const name of next) {
      if (!raisedHands.has(name)) {
        send({ type: "meet/event", event: { type: "hand_raised", atMs: now, actor: name } });
      }
    }
    raisedHands = next;
  }

  const nowPresenting = isSomeonePresenting();
  if (nowPresenting !== presenting) {
    presenting = nowPresenting;
    send({
      type: "meet/event",
      event: { type: nowPresenting ? "screen_share_started" : "screen_share_ended", atMs: now },
    });
  }

  const nextCapabilities: CaptureCapabilities = {
    captionsEnabled: captionsEnabled(),
    rosterObservable: roster.observable,
    chatObservable: chat.observable,
    handRaiseObservable: hands.observable,
    transcriptSource: captionsEnabled() ? "meet_captions" : "none",
  };
  if (JSON.stringify(nextCapabilities) !== JSON.stringify(capabilities)) {
    capabilities = nextCapabilities;
    send({ type: "meet/capabilities", capabilities });
  }
}

function tick(): void {
  const inCall = isInCall();

  if (inCall && !joined) {
    joined = true;
    capabilities = {
      captionsEnabled: captionsEnabled(),
      rosterObservable: false,
      chatObservable: false,
      handRaiseObservable: false,
      transcriptSource: captionsEnabled() ? "meet_captions" : "none",
    };
    send({
      type: "meet/joined",
      meetingCode: readMeetingCode(),
      title: readMeetingTitle(),
      capabilities,
    });
    pollSignals();
    return;
  }

  if (!inCall) {
    if (joined) {
      joined = false;
      for (const row of Array.from(trackedRows)) finalize(row);
      send({ type: "meet/left" });
    }
    return;
  }

  pollCaptions();
}

const captionTimer = window.setInterval(tick, CAPTION_POLL_MS);
const signalTimer = window.setInterval(() => {
  if (joined) pollSignals();
}, SIGNAL_POLL_MS);

window.addEventListener("pagehide", () => {
  window.clearInterval(captionTimer);
  window.clearInterval(signalTimer);
  if (joined) {
    for (const row of Array.from(trackedRows)) finalize(row);
    send({ type: "meet/left" });
  }
});

// Let the panel ask a freshly-opened tab to re-announce itself.
chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, respond) => {
  if (message?.type === "worker/ping-content") {
    if (joined) {
      send({
        type: "meet/joined",
        meetingCode: readMeetingCode(),
        title: readMeetingTitle(),
        capabilities,
      });
      pollSignals();
    }
    respond({ joined });
    return true;
  }
  return undefined;
});

tick();
