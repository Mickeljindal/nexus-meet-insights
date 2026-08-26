/**
 * Rule-based cue extraction. Runs entirely on-device with no model and no
 * network, so it works offline and adds no latency to the caption stream.
 *
 * Everything it produces is a *candidate*: the panel requires confirmation
 * before a cue becomes part of the meeting record, because these rules will
 * happily misread a hypothetical ("if we shipped Friday...") as a commitment.
 */

import type { Cue, CueKind, LiveTranscriptSegment } from "./live-session";
import { nextId } from "./live-session";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Phrases that mean the sentence is not a commitment. */
const HYPOTHETICAL = /\b(if|would|could|might|maybe|perhaps|suppose|hypothetically|in theory)\b/i;

/** Polite delegation, which is grammatically a question but semantically a task. */
const DELEGATED_REQUEST = /^(?:can|could|would|will)\s+you\b|\bplease\b/i;

const QUESTION_LEAD =
  /^(what|why|how|when|where|who|which|whose|is|are|was|were|do|does|did|can|could|should|would|will|have|has|had|any)\b/i;

const ACTION_PATTERNS: Array<{ re: RegExp; ownerFrom: "speaker" | "match"; weight: number }> = [
  { re: /\b(i'?ll|i will|i'?m going to|i can)\s+(.{4,120})/i, ownerFrom: "speaker", weight: 0.82 },
  {
    re: /\b(we'?ll|we will|we need to|we should)\s+(.{4,120})/i,
    ownerFrom: "speaker",
    weight: 0.6,
  },
  { re: /\b(can|could|would)\s+you\s+(.{4,120})/i, ownerFrom: "match", weight: 0.66 },
  { re: /\b(please)\s+(.{4,120})/i, ownerFrom: "match", weight: 0.58 },
  {
    re: /\b(action item|todo|to-do|follow up|follow-up)\b[:\s]*(.{4,120})/i,
    ownerFrom: "speaker",
    weight: 0.88,
  },
  {
    re: /\b([A-Z][a-z]+)\s+(?:will|is going to|agreed to)\s+(.{4,120})/,
    ownerFrom: "match",
    weight: 0.74,
  },
];

const DECISION_PATTERNS: RegExp[] = [
  /\b(we (?:have )?decided|we'?ve decided|decision is|we agreed|it'?s agreed|we'?re going with|let'?s go with|we'?ll go with|final(?:ly)? settled on)\b(.{0,120})/i,
  /\b(?:so )?(?:we'?re|we are) (?:going to )?(?:stick|sticking) with\b(.{0,120})/i,
];

const RISK_PATTERNS: RegExp[] = [
  /\b(concern|concerned|risk|risky|blocker|blocked|worried|worry|bottleneck)\b(.{0,120})/i,
  /\b(?:the )?(?:issue|problem)\s+is\b(.{0,120})/i,
  /\b(isn'?t|is not|aren'?t|are not)\s+(?:yet\s+)?(?:covered|tested|done|ready|documented)\b(.{0,120})/i,
];

const TOPIC_PATTERNS: RegExp[] = [
  /\b(let'?s (?:move on|move|switch|turn|jump) (?:on )?to|moving on to|next (?:topic|item|up)|shall we move to|let'?s talk about|let'?s discuss)\b(.{0,120})/i,
  /\b(?:that (?:covers|wraps)|wrapping up)\b.{0,40}\b(?:so )?(?:now|next)\b(.{0,120})/i,
];

/** Pulls a due date out of natural phrasing like "by Thursday" or "end of week". */
export function extractDueDate(text: string): string | undefined {
  const lower = text.toLowerCase();

  const weekday = WEEKDAYS.find((d) =>
    new RegExp(`\\b(?:by|on|before|this|next)\\s+${d}\\b`).test(lower),
  );
  if (weekday) return weekday.charAt(0).toUpperCase() + weekday.slice(1);

  if (/\btomorrow\b/.test(lower)) return "Tomorrow";
  if (/\btoday\b|\beod\b|\bend of (?:the )?day\b/.test(lower)) return "Today";
  if (/\bnext week\b/.test(lower)) return "Next week";
  if (/\bthis week\b|\beow\b|\bend of (?:the )?week\b/.test(lower)) return "End of week";
  if (/\bnext month\b/.test(lower)) return "Next month";
  if (/\bend of (?:the )?(?:month|quarter)\b/.test(lower)) return "End of period";

  const numeric = lower.match(/\bby\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/);
  if (numeric?.[1]) return `Day ${numeric[1]}`;

  return undefined;
}

/** Finds a roster name mentioned in the text, so "can you" gets a real owner. */
function findMentionedName(text: string, roster: string[]): string | undefined {
  const lower = text.toLowerCase();
  let best: string | undefined;
  for (const name of roster) {
    const first = name.split(/\s+/)[0];
    if (!first || first.length < 3) continue;
    if (new RegExp(`\\b${escapeRegExp(first.toLowerCase())}\\b`).test(lower)) {
      if (!best || name.length > best.length) best = name;
    }
  }
  return best;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tidy(fragment: string): string {
  const cleaned = fragment
    .replace(/\s+/g, " ")
    .replace(/^[\s,:;.\-–—]+/, "")
    .replace(/[\s,:;.\-–—]+$/, "")
    .trim();
  if (cleaned.length === 0) return cleaned;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Splits a caption blob into sentence-ish units so one row can yield several cues. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\s*\n+\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function makeCue(
  kind: CueKind,
  title: string,
  confidence: number,
  segment: LiveTranscriptSegment,
  extra?: { owner?: string; dueDate?: string },
): Cue {
  const cue: Cue = {
    id: nextId("cue"),
    kind,
    title,
    confidence: Math.round(confidence * 100) / 100,
    evidence: {
      segmentId: segment.id,
      speaker: segment.speaker,
      atMs: segment.startMs,
      quote: segment.text,
    },
    confirmed: false,
    dismissed: false,
  };
  if (extra?.owner) cue.owner = extra.owner;
  if (extra?.dueDate) cue.dueDate = extra.dueDate;
  return cue;
}

/**
 * Extracts cue candidates from one finalized transcript segment.
 * Partial segments are skipped by the caller — re-running on every keystroke of
 * a growing caption would produce a flood of near-duplicate cues.
 */
export function extractCues(segment: LiveTranscriptSegment, roster: string[] = []): Cue[] {
  const cues: Cue[] = [];
  if (!segment.final) return cues;

  for (const raw of splitSentences(segment.text)) {
    const sentence = raw.trim();
    if (sentence.length < 8) continue;
    const hypothetical = HYPOTHETICAL.test(sentence);

    // English delegates work in question form ("Can you send that?"), so a
    // trailing question mark alone must not route it away from the action rules.
    const delegated = DELEGATED_REQUEST.test(sentence);

    if (!delegated && (sentence.endsWith("?") || QUESTION_LEAD.test(sentence))) {
      if (sentence.split(/\s+/).length >= 3) {
        cues.push(
          makeCue("question", tidy(sentence), sentence.endsWith("?") ? 0.9 : 0.55, segment),
        );
        // A genuine question is rarely also a commitment; skip the other rules.
        continue;
      }
    }

    for (const pattern of TOPIC_PATTERNS) {
      const m = sentence.match(pattern);
      if (m) {
        const topic = tidy(m[2] ?? m[1] ?? "");
        if (topic.length >= 3) {
          cues.push(makeCue("topic_shift", topic, 0.7, segment));
        }
        break;
      }
    }

    for (const pattern of DECISION_PATTERNS) {
      const m = sentence.match(pattern);
      if (m) {
        cues.push(makeCue("decision", tidy(sentence), hypothetical ? 0.45 : 0.8, segment));
        break;
      }
    }

    for (const pattern of RISK_PATTERNS) {
      const m = sentence.match(pattern);
      if (m) {
        cues.push(makeCue("risk", tidy(sentence), hypothetical ? 0.4 : 0.68, segment));
        break;
      }
    }

    for (const { re, ownerFrom, weight } of ACTION_PATTERNS) {
      const m = sentence.match(re);
      if (!m) continue;
      const body = tidy(m[2] ?? "");
      if (body.length < 4) continue;
      const owner =
        ownerFrom === "speaker"
          ? segment.speaker
          : (findMentionedName(sentence, roster) ?? undefined);
      const dueDate = extractDueDate(sentence);
      const cue = makeCue("action_item", body, hypothetical ? weight * 0.55 : weight, segment, {
        ...(owner ? { owner } : {}),
        ...(dueDate ? { dueDate } : {}),
      });
      cues.push(cue);
      break;
    }
  }

  return cues;
}

export const CUE_LABEL: Record<CueKind, string> = {
  question: "Question",
  action_item: "Action item",
  decision: "Decision",
  risk: "Risk / concern",
  topic_shift: "Topic shift",
};
