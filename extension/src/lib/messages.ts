/**
 * Message contract between the content script, service worker and side panel.
 *
 * Kept as a discriminated union so adding a case without handling it is a
 * compile error rather than a silently dropped message.
 */

import type {
  CaptureCapabilities,
  Cue,
  LiveEvent,
  LiveSession,
  LiveTranscriptSegment,
} from "./live-session";

/** content script -> service worker */
export type ContentMessage =
  | {
      type: "meet/joined";
      meetingCode: string;
      title: string;
      capabilities: CaptureCapabilities;
    }
  | { type: "meet/capabilities"; capabilities: CaptureCapabilities }
  | { type: "meet/segment"; segment: LiveTranscriptSegment }
  | { type: "meet/event"; event: Omit<LiveEvent, "id"> }
  | { type: "meet/roster"; present: Array<{ id: string; name: string }> }
  | { type: "meet/left" };

/** side panel -> service worker */
export type PanelMessage =
  | { type: "panel/subscribe" }
  | { type: "panel/pause" }
  | { type: "panel/resume" }
  | { type: "panel/end" }
  | { type: "panel/reset" }
  | { type: "panel/cue"; cueId: string; patch: Partial<Pick<Cue, "confirmed" | "dismissed">> }
  | { type: "panel/export" };

/** service worker -> side panel */
export type WorkerMessage =
  | { type: "worker/session"; session: LiveSession | null; nowMs: number }
  | { type: "worker/no-meet" }
  | { type: "worker/exported"; payload: string };

export type AnyMessage = ContentMessage | PanelMessage | WorkerMessage;

export const PANEL_PORT = "kivora-panel";
