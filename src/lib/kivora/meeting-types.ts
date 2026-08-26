/**
 * Meeting-type presets.
 *
 * Each context weights the delivery signals differently, because what "going
 * well" looks like is not the same in a negotiation as on a first date. The
 * weights drive the early-read: a single 0..1 number that tracks how the
 * conversation is trending *for the person using Kivora on themselves*.
 *
 * Some contexts are marked sensitive. Kivora reads the consenting user's own
 * delivery; it is not a tool for scoring the other people in the call, and the
 * sensitive flag surfaces that reminder in the UI.
 */

import type { DeliveryState } from "./live-read";

export type SignalKey =
  "warmth" | "attention" | "composure" | "expressiveness" | "energy" | "handMotion";

export type MeetingTypeId =
  | "sales"
  | "introduction"
  | "negotiation"
  | "deal"
  | "interview"
  | "employee_1_1"
  | "dating"
  | "casual";

export interface MeetingType {
  id: MeetingTypeId;
  label: string;
  blurb: string;
  /** What a strong early read tends to look like in this context. */
  goal: string;
  weights: Record<SignalKey, number>;
  sensitive?: boolean;
  note?: string;
}

export const MEETING_TYPES: MeetingType[] = [
  {
    id: "sales",
    label: "Sales meeting",
    blurb: "Pitch, demo or discovery call.",
    goal: "Warmth and energy that stay up while they engage back.",
    weights: {
      warmth: 0.24,
      attention: 0.2,
      composure: 0.14,
      expressiveness: 0.2,
      energy: 0.2,
      handMotion: 0.02,
    },
  },
  {
    id: "introduction",
    label: "Intro / first meeting",
    blurb: "Meeting someone for the first time.",
    goal: "Openness and expressiveness that build quick rapport.",
    weights: {
      warmth: 0.3,
      attention: 0.22,
      composure: 0.1,
      expressiveness: 0.24,
      energy: 0.12,
      handMotion: 0.02,
    },
  },
  {
    id: "negotiation",
    label: "Negotiation",
    blurb: "Working toward terms with tension in the room.",
    goal: "Composure and a steady voice while staying warm enough.",
    weights: {
      warmth: 0.18,
      attention: 0.24,
      composure: 0.34,
      expressiveness: 0.06,
      energy: 0.16,
      handMotion: 0.02,
    },
  },
  {
    id: "deal",
    label: "Closing a deal",
    blurb: "Getting to a decision or signature.",
    goal: "Confident, composed delivery with conviction on the key points.",
    weights: {
      warmth: 0.2,
      attention: 0.24,
      composure: 0.3,
      expressiveness: 0.08,
      energy: 0.16,
      handMotion: 0.02,
    },
  },
  {
    id: "interview",
    label: "Interview (your side)",
    blurb: "Practising or steadying your own delivery as a candidate.",
    goal: "Composure and attentiveness with genuine warmth.",
    weights: {
      warmth: 0.18,
      attention: 0.26,
      composure: 0.3,
      expressiveness: 0.1,
      energy: 0.14,
      handMotion: 0.02,
    },
    sensitive: true,
    note: "Kivora reads your own delivery to help you prepare. It is not for evaluating a candidate you are interviewing.",
  },
  {
    id: "employee_1_1",
    label: "1:1 / team check-in",
    blurb: "A one-to-one with someone on your team.",
    goal: "Warm, present and composed — approachable, not rushed.",
    weights: {
      warmth: 0.26,
      attention: 0.26,
      composure: 0.24,
      expressiveness: 0.1,
      energy: 0.12,
      handMotion: 0.02,
    },
    sensitive: true,
    note: "This coaches how you show up in the conversation. It is not a tool for scoring or monitoring an employee.",
  },
  {
    id: "dating",
    label: "Date / personal",
    blurb: "A first date or a personal conversation.",
    goal: "Warmth and expressiveness with relaxed, matched energy.",
    weights: {
      warmth: 0.34,
      attention: 0.2,
      composure: 0.08,
      expressiveness: 0.26,
      energy: 0.1,
      handMotion: 0.02,
    },
    sensitive: true,
    note: "For reflecting on your own presence only. Please do not use Kivora to analyze another person without their knowledge and consent.",
  },
  {
    id: "casual",
    label: "Casual chat",
    blurb: "A relaxed, no-agenda conversation.",
    goal: "Easy warmth and natural expressiveness.",
    weights: {
      warmth: 0.3,
      attention: 0.18,
      composure: 0.1,
      expressiveness: 0.3,
      energy: 0.1,
      handMotion: 0.02,
    },
  },
];

export const MEETING_TYPE_BY_ID = new Map(MEETING_TYPES.map((t) => [t.id, t]));

/** Pulls the six weighted signals out of a live delivery state as 0..1 values. */
export function signalVector(state: DeliveryState): Record<SignalKey, number> {
  return {
    warmth: state.face.present ? state.face.warmth : 0,
    attention: state.face.present ? state.face.attention : 0,
    composure: state.face.present ? state.face.composure : 0,
    expressiveness: state.face.present ? state.face.expressiveness : 0,
    energy: state.voice.speaking ? state.voice.energy : state.voice.energy * 0.4,
    handMotion: state.hands.present ? state.hands.motion : 0,
  };
}

/** The context-weighted early-read score, 0..1. */
export function earlyReadScore(state: DeliveryState, type: MeetingType): number {
  const v = signalVector(state);
  let sum = 0;
  let wsum = 0;
  for (const key of Object.keys(type.weights) as SignalKey[]) {
    const w = type.weights[key];
    sum += v[key] * w;
    wsum += w;
  }
  return wsum > 0 ? sum / wsum : 0;
}
