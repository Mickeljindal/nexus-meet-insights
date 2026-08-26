/**
 * Session insights engine.
 *
 * Turns a recorded delivery timeline into a short list of specific, timestamped,
 * plain-language takeaways — the difference between "here are some numbers" and
 * "here is what to do differently next time". Everything is a pure function over
 * the recorded samples, so it is fully testable without a camera and never
 * fabricates a moment that isn't in the data.
 */

import type { MeetingTypeId } from "./meeting-types";
import { MEETING_TYPE_BY_ID } from "./meeting-types";
import type { RecordedSample, RecordedSession } from "./sessions-store";

export interface SessionInsight {
  id: string;
  tone: "good" | "watch" | "tip";
  title: string;
  detail: string;
  /** Optional moment the insight points at, in seconds. */
  atSec?: number;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Fraction of samples in a stretch where the selector is below `threshold`. */
function fractionBelow(
  samples: RecordedSample[],
  sel: (s: RecordedSample) => number,
  threshold: number,
): number {
  if (samples.length === 0) return 0;
  return samples.filter((s) => sel(s) < threshold).length / samples.length;
}

/** Finds the sharpest sustained drop in a series, returning its midpoint time. */
function sharpestDrop(
  samples: RecordedSample[],
  sel: (s: RecordedSample) => number,
  windowSec = 12,
): { dropAt: number; magnitude: number } | null {
  if (samples.length < windowSec * 2) return null;
  let worst = 0;
  let at = -1;
  for (let i = windowSec; i < samples.length; i += 1) {
    const before = mean(samples.slice(i - windowSec, i).map(sel));
    const after = mean(samples.slice(i, Math.min(samples.length, i + windowSec)).map(sel));
    const drop = before - after;
    if (drop > worst) {
      worst = drop;
      at = samples[i]!.t;
    }
  }
  return at >= 0 && worst > 0.12 ? { dropAt: at, magnitude: worst } : null;
}

export function analyzeSession(session: RecordedSession): SessionInsight[] {
  const s = session.samples;
  const insights: SessionInsight[] = [];
  if (s.length < 8) {
    insights.push({
      id: "too-short",
      tone: "tip",
      title: "Session was very short",
      detail: "Run for at least a minute or two so Kivora has enough to read a pattern.",
    });
    return insights;
  }

  const dur = s[s.length - 1]!.t;
  const opening = s.filter((x) => x.t <= Math.min(60, dur / 3));
  const rest = s.filter((x) => x.t > Math.min(60, dur / 3));

  // Opening strength — first impressions dominate these conversations.
  const openMean = mean(opening.map((x) => x.early));
  const restMean = mean(rest.map((x) => x.early));
  if (openMean >= 0.55 && openMean >= restMean - 0.02) {
    insights.push({
      id: "strong-open",
      tone: "good",
      title: "Strong open",
      detail: `Your first ${fmt(opening[opening.length - 1]!.t)} read well. Openings anchor how the rest is received — you set a good tone.`,
    });
  } else if (openMean < 0.45) {
    insights.push({
      id: "slow-open",
      tone: "watch",
      title: "Slow start",
      detail:
        "Your early read was low. The first minute carries disproportionate weight — lead with warmth and energy before getting into detail.",
    });
  }

  // Trajectory across the session.
  if (restMean - openMean > 0.08) {
    insights.push({
      id: "built",
      tone: "good",
      title: "You built momentum",
      detail: "Your read climbed as the conversation went on — you warmed into it.",
    });
  } else if (openMean - restMean > 0.08) {
    insights.push({
      id: "faded",
      tone: "watch",
      title: "You faded after the open",
      detail: `You started well but dropped off around ${fmt(Math.min(60, dur / 3))}. Watch for the point your energy dips and re-engage there.`,
      atSec: Math.min(60, Math.round(dur / 3)),
    });
  }

  // Sharpest momentum drop.
  const drop = sharpestDrop(s, (x) => x.early);
  if (drop) {
    insights.push({
      id: "drop-moment",
      tone: "watch",
      title: `Momentum dipped around ${fmt(drop.dropAt)}`,
      detail:
        "This is the clearest place your delivery weakened. Rewatch that moment — it's usually a rushed answer or a lost thread.",
      atSec: drop.dropAt,
    });
  }

  // Monotone — measured only over the parts where you actually spoke.
  const spoke = s.filter((x) => x.energy > 0.12);
  if (spoke.length >= 8) {
    const flat = fractionBelow(spoke, (x) => x.vocalVariety, 0.25);
    if (flat > 0.55) {
      insights.push({
        id: "monotone",
        tone: "watch",
        title: `Fairly flat voice for ${Math.round(flat * 100)}% of your speaking`,
        detail:
          "A monotone voice is the fastest way to lose a room. Vary your pitch, and land key points a little slower and lower.",
      });
    } else if (flat < 0.2) {
      insights.push({
        id: "expressive-voice",
        tone: "good",
        title: "Expressive, varied voice",
        detail: "Your pitch moved naturally — that keeps people listening.",
      });
    }
  } else if (spoke.length < s.length * 0.15) {
    insights.push({
      id: "quiet",
      tone: "tip",
      title: "You spoke very little",
      detail:
        "Kivora reads voice best when you're talking. If you were listening most of the time, the vocal read here is limited.",
    });
  }

  // Talk / listen balance. Winning sales calls run ~43% talk / 57% listen
  // (Gong's analysis of 326k calls); talking past ~65% correlates with losing.
  const talkRatio = s.length > 0 ? spoke.length / s.length : 0;
  const salesLike =
    session.typeId === "sales" || session.typeId === "deal" || session.typeId === "negotiation";
  if (spoke.length >= 8) {
    const pct = Math.round(talkRatio * 100);
    if (salesLike && talkRatio > 0.65) {
      insights.push({
        id: "talk-ratio-high",
        tone: "watch",
        title: `You spoke about ${pct}% of the time`,
        detail:
          "Top sales calls sit near 43% talking, 57% listening. You're dominating the airtime — ask a question and leave the silence for them to fill.",
      });
    } else if (salesLike && talkRatio >= 0.34 && talkRatio <= 0.55) {
      insights.push({
        id: "talk-ratio-good",
        tone: "good",
        title: `Balanced airtime (${pct}% talking)`,
        detail: "That's close to the 43/57 talk-to-listen ratio that tracks with winning calls.",
      });
    } else if (talkRatio > 0.82) {
      insights.push({
        id: "talk-ratio-mono",
        tone: "tip",
        title: `You did almost all the talking (${pct}%)`,
        detail:
          "Even outside sales, more back-and-forth keeps people engaged. Build in pauses for them.",
      });
    }
  }

  // Sustained low attention (gaze drifting / eyes down).
  const lowAttn = fractionBelow(s, (x) => x.attention, 0.5);
  if (lowAttn > 0.4) {
    insights.push({
      id: "gaze",
      tone: "watch",
      title: "Your gaze wandered a lot",
      detail: `Your attention read was low for about ${Math.round(lowAttn * 100)}% of the session. On camera, looking away reads as disengagement — return to the lens.`,
    });
  }

  // Flat face throughout.
  if (mean(s.map((x) => x.expressiveness)) < 0.12) {
    insights.push({
      id: "flat-face",
      tone: "watch",
      title: "Low facial expressiveness",
      detail:
        "Your face stayed fairly still. A little more animation — nods, brow, a smile at the right beat — makes you far more engaging.",
    });
  }

  // A per-context suggestion to close on.
  const type = MEETING_TYPE_BY_ID.get(session.typeId as MeetingTypeId);
  if (type) {
    insights.push({
      id: "next-time",
      tone: "tip",
      title: `For a ${type.label.toLowerCase()}, aim for this`,
      detail: type.goal,
    });
  }

  return insights;
}

/** One-line headline for the review screen. */
export function sessionHeadline(session: RecordedSession): string {
  const trend =
    session.earlyTrend === "rising"
      ? "and it kept improving"
      : session.earlyTrend === "falling"
        ? "but it tailed off"
        : "and held steady";
  const level =
    session.earlyReadAvg >= 0.58
      ? "You came across well"
      : session.earlyReadAvg >= 0.45
        ? "You came across reasonably"
        : "Your delivery had room to grow";
  return `${level} in the first few minutes ${trend}.`;
}
