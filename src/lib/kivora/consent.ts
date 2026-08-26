/**
 * Consent is the load-bearing part of any multi-person analysis: nobody is
 * measured unless they have been told plainly what happens and have agreed.
 *
 * This module records consent locally (no server, no identity) and gates the
 * capture engine. The rule enforced everywhere: no consent record -> no camera,
 * no microphone, no analysis.
 */

export interface ConsentRecord {
  granted: boolean;
  atIso: string;
  /** Version of the disclosure the user agreed to, so re-consent can be forced. */
  version: string;
}

export const CONSENT_VERSION = "2026-02-observable-participation-v1";
const KEY = "kivora.consent.v1";

/** What the user is actually agreeing to — kept in one place so UI and record match. */
export const CONSENT_DISCLOSURE = {
  title: "Before we start — here's exactly what Kivora does",
  does: [
    "Uses this device's camera and microphone only while a session is running.",
    "Measures observable participation: whether you're looking at the screen, how much you speak, general expressiveness and vocal energy.",
    "Runs entirely on this device, in your browser.",
  ],
  doesNot: [
    "Does not detect, infer or label your emotions or state of mind.",
    "Does not record or upload any video, audio or images.",
    "Does not create or store a biometric identity of you.",
    "Does not rank you against other people or judge your worth.",
  ],
  note: "Only anonymous participation metrics are computed, and you can decline and still take part in the meeting normally.",
} as const;

function read(): ConsentRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ConsentRecord;
  } catch {
    return null;
  }
}

/** True only if a current-version consent has been explicitly granted. */
export function hasConsent(): boolean {
  const r = read();
  return !!r && r.granted && r.version === CONSENT_VERSION;
}

export function grantConsent(): ConsentRecord {
  const record: ConsentRecord = {
    granted: true,
    atIso: new Date().toISOString(),
    version: CONSENT_VERSION,
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    /* storage blocked; consent still applies for this session in-memory via caller */
  }
  return record;
}

export function revokeConsent(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
