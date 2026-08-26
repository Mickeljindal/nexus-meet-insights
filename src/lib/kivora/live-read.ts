/**
 * Turns raw model output into readable, honest delivery signals.
 *
 * Everything here is a pure function so it can be reasoned about and, later,
 * tested without a camera. The guiding rule: these are observations about
 * expression and voice dynamics, not claims about what a person feels. The
 * labels are deliberately about *delivery* ("warmth", "composure") rather than
 * inner emotion.
 */

export interface Blendshape {
  categoryName: string;
  score: number;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Averages the named blendshapes, treating a missing one as zero. */
function pick(map: Map<string, number>, ...names: string[]): number {
  if (names.length === 0) return 0;
  let sum = 0;
  for (const name of names) sum += map.get(name) ?? 0;
  return sum / names.length;
}

export interface FaceSignals {
  present: boolean;
  /** Smiling / positive affect in the delivery. */
  warmth: number;
  /** Eyes open and oriented forward. */
  attention: number;
  /** Absence of brow-furrow, jaw-clench and lip-press. High = relaxed. */
  composure: number;
  /** Overall facial movement. Low = flat, high = animated. */
  expressiveness: number;
  /** Human-readable dominant expression, e.g. "Smiling", "Focused". */
  expression: string;
}

export const EMPTY_FACE: FaceSignals = {
  present: false,
  warmth: 0,
  attention: 0,
  composure: 0,
  expressiveness: 0,
  expression: "—",
};

/** Average resting blendshape scores, captured during neutral calibration. */
export type FaceBaseline = Record<string, number>;

/**
 * Builds a baseline from blendshape frames collected while the user holds a
 * neutral face. Everything downstream measures *deviation* from this, so a
 * person with naturally low brows or a resting half-smile reads as neutral
 * rather than permanently "tense" or "warm".
 */
export function buildBaseline(frames: Blendshape[][]): FaceBaseline {
  const sum = new Map<string, number>();
  let count = 0;
  for (const frame of frames) {
    if (frame.length === 0) continue;
    count += 1;
    for (const b of frame) sum.set(b.categoryName, (sum.get(b.categoryName) ?? 0) + b.score);
  }
  const out: FaceBaseline = {};
  if (count === 0) return out;
  for (const [name, total] of sum) out[name] = total / count;
  return out;
}

/**
 * Reads discriminative delivery signals from face blendshapes.
 *
 * Two things make this reliable rather than saturated: values are deviations
 * from the calibrated neutral baseline (so resting face reads ~0), and each
 * signal has a gain tuned so an ordinary expression swings the meter across
 * most of its range instead of the tiny movement the raw scores produce.
 */
export function readFace(
  blendshapes: Blendshape[] | undefined,
  baseline?: FaceBaseline,
): FaceSignals {
  if (!blendshapes || blendshapes.length === 0) return EMPTY_FACE;
  const m = new Map(blendshapes.map((b) => [b.categoryName, b.score]));

  const raw = (name: string) => m.get(name) ?? 0;
  const base = (name: string) => baseline?.[name] ?? 0;
  /** Positive deviation from neutral, averaged over the given shapes. */
  const dev = (...names: string[]) => {
    let s = 0;
    for (const n of names) s += Math.max(0, raw(n) - base(n));
    return s / names.length;
  };
  const amp = (x: number, gain: number) => clamp01(x * gain);

  const smile = dev("mouthSmileLeft", "mouthSmileRight");
  const frown = dev("mouthFrownLeft", "mouthFrownRight");
  const cheek = dev("cheekSquintLeft", "cheekSquintRight");
  const jaw = dev("jawOpen");
  const browUp = dev("browInnerUp", "browOuterUpLeft", "browOuterUpRight");
  const browDown = dev("browDownLeft", "browDownRight");
  const eyeWide = dev("eyeWideLeft", "eyeWideRight");
  const squint = dev("eyeSquintLeft", "eyeSquintRight");
  const lipPress = dev("mouthPressLeft", "mouthPressRight");
  const pucker = dev("mouthPucker");
  const sneer = dev("noseSneerLeft", "noseSneerRight");

  // Gaze and eye-closure use raw values (absolute, not baseline-relative).
  const blink = pick(m, "eyeBlinkLeft", "eyeBlinkRight");
  const lookAway = pick(
    m,
    "eyeLookOutLeft",
    "eyeLookOutRight",
    "eyeLookDownLeft",
    "eyeLookDownRight",
  );

  const warmth = amp(smile + cheek * 0.4 - frown * 0.9, 2.2);
  const expressiveness = amp(
    smile * 0.7 + jaw * 0.7 + browUp * 0.9 + eyeWide * 0.6 + pucker * 0.5,
    1.7,
  );
  const tension = amp(browDown * 1.1 + lipPress * 0.9 + squint * 0.7 + sneer * 0.8, 1.6);
  const composure = clamp01(1 - tension);
  const attention = clamp01(1 - blink * 1.6 - lookAway * 1.7);

  const expression = classifyExpression({
    smile,
    frown,
    jaw,
    browUp,
    browDown,
    eyeWide,
    squint,
    pucker,
  });

  return { present: true, warmth, attention, composure, expressiveness, expression };
}

function classifyExpression(x: {
  smile: number;
  frown: number;
  jaw: number;
  browUp: number;
  browDown: number;
  eyeWide: number;
  squint: number;
  pucker: number;
}): string {
  if (x.smile > 0.28 && x.jaw > 0.28) return "Laughing";
  if (x.browUp > 0.3 && (x.eyeWide > 0.18 || x.jaw > 0.22)) return "Surprised";
  if (x.smile > 0.16) return "Smiling";
  if (x.browDown > 0.22) return "Focused";
  if (x.frown > 0.16 || x.pucker > 0.28) return "Skeptical";
  if (x.squint > 0.3) return "Squinting";
  if (x.jaw > 0.3) return "Speaking";
  return "Neutral";
}

/* --------------------------------- voice -------------------------------- */

export interface VoiceSignals {
  /** Speaking loudly enough to be present, 0..1. */
  energy: number;
  /** Estimated fundamental frequency in Hz, or 0 when silent/unvoiced. */
  pitchHz: number;
  /** Whether the person is currently speaking. */
  speaking: boolean;
  /** Pitch variation over recent speech, 0 = monotone, 1 = very expressive. */
  vocalVariety: number;
}

export const EMPTY_VOICE: VoiceSignals = {
  energy: 0,
  pitchHz: 0,
  speaking: false,
  vocalVariety: 0,
};

/**
 * Tracks pitch variation over a rolling window of recent voiced frames.
 *
 * Monotone delivery is one of the strongest disengagement signals there is, and
 * a single instantaneous pitch says nothing about it — variety only exists over
 * time. This keeps the last few seconds of voiced pitches and reports their
 * spread as a 0..1 "vocal variety", using coefficient of variation so it is
 * comparable across low and high voices.
 */
export class PitchTracker {
  private readonly window: number[] = [];
  constructor(private readonly capacity = 60) {}

  push(pitchHz: number): number {
    if (pitchHz > 0) {
      this.window.push(pitchHz);
      if (this.window.length > this.capacity) this.window.shift();
    }
    return this.variety();
  }

  variety(): number {
    if (this.window.length < 6) return 0;
    const m = this.window.reduce((a, b) => a + b, 0) / this.window.length;
    if (m <= 0) return 0;
    const variance =
      this.window.reduce((a, b) => a + (b - m) * (b - m), 0) / this.window.length;
    const cv = Math.sqrt(variance) / m;
    // A coefficient of variation around 0.18 is lively speech; 0.03 is flat.
    return clamp01((cv - 0.03) / (0.18 - 0.03));
  }

  reset() {
    this.window.length = 0;
  }
}

/** RMS loudness of a time-domain buffer, mapped to a friendly 0..1. */
export function readEnergy(timeDomain: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < timeDomain.length; i += 1) sum += timeDomain[i]! * timeDomain[i]!;
  const rms = Math.sqrt(sum / timeDomain.length);
  // -50 dBFS (~0.003) reads as silence, -12 dBFS (~0.25) as a strong voice.
  return clamp01((rms - 0.003) / (0.25 - 0.003));
}

/**
 * Autocorrelation pitch detector. Returns 0 when the frame is unvoiced, which
 * matters because reporting a confident pitch on silence would be noise.
 */
export function readPitch(timeDomain: Float32Array, sampleRate: number): number {
  const size = timeDomain.length;

  let rms = 0;
  for (let i = 0; i < size; i += 1) rms += timeDomain[i]! * timeDomain[i]!;
  rms = Math.sqrt(rms / size);
  if (rms < 0.01) return 0; // unvoiced / silence

  // Trim near-silent edges to sharpen the correlation.
  const threshold = 0.2;
  let start = 0;
  let end = size - 1;
  while (start < size / 2 && Math.abs(timeDomain[start]!) < threshold) start += 1;
  while (end > size / 2 && Math.abs(timeDomain[end]!) < threshold) end -= 1;
  const trimmed = timeDomain.slice(start, end);
  const n = trimmed.length;
  if (n < 2) return 0;

  const corr = new Float32Array(n);
  for (let lag = 0; lag < n; lag += 1) {
    let sum = 0;
    for (let i = 0; i < n - lag; i += 1) sum += trimmed[i]! * trimmed[i + lag]!;
    corr[lag] = sum;
  }

  // Walk past the initial downslope, then find the highest peak.
  let d = 0;
  while (d < n - 1 && corr[d + 1]! > corr[d]!) d += 1;
  let maxVal = -1;
  let maxLag = -1;
  for (let lag = d; lag < n; lag += 1) {
    if (corr[lag]! > maxVal) {
      maxVal = corr[lag]!;
      maxLag = lag;
    }
  }
  if (maxLag <= 0) return 0;

  const freq = sampleRate / maxLag;
  // Reject anything outside the plausible human vocal range.
  return freq >= 70 && freq <= 500 ? freq : 0;
}

/* --------------------------------- hands -------------------------------- */

export interface HandSignals {
  count: number;
  /** Gross hand motion since the last frame, mapped to 0..1. */
  motion: number;
  present: boolean;
}

export const EMPTY_HANDS: HandSignals = { count: 0, motion: 0, present: false };

/* --------------------------- rolling smoothing -------------------------- */

/**
 * Exponential smoothing so meters glide instead of jittering frame to frame.
 * A raw per-frame blendshape is far too twitchy to read.
 */
export class Smoother {
  private value = 0;
  private started = false;
  constructor(private readonly alpha = 0.15) {}
  push(next: number): number {
    if (!this.started) {
      this.value = next;
      this.started = true;
    } else {
      this.value = this.value + this.alpha * (next - this.value);
    }
    return this.value;
  }
  get current(): number {
    return this.value;
  }
}

/* ---------------------------------- cues -------------------------------- */

export interface DeliveryState {
  face: FaceSignals;
  voice: VoiceSignals;
  hands: HandSignals;
}

export interface LiveCue {
  id: string;
  tone: "good" | "watch" | "info";
  text: string;
}

/**
 * Generates gentle, in-the-moment coaching prompts from smoothed signals.
 * Deliberately sparse: a cue fires only when a signal crosses a threshold and
 * stays there, so the user gets a nudge, not a stream of chatter.
 */
export function deriveCues(prev: DeliveryState | null, now: DeliveryState): LiveCue[] {
  const cues: LiveCue[] = [];
  const crossed = (
    sel: (s: DeliveryState) => number,
    lo: number,
    hi: number,
    dir: "up" | "down",
  ) => {
    if (!prev) return false;
    const a = sel(prev);
    const b = sel(now);
    return dir === "down" ? a >= lo && b < lo : a <= hi && b > hi;
  };

  if (!now.face.present) {
    cues.push({
      id: "no-face",
      tone: "info",
      text: "Move into frame so I can read your expression.",
    });
    return cues;
  }

  if (crossed((s) => s.face.warmth, 0.15, 0.45, "up")) {
    cues.push({
      id: "warm-up",
      tone: "good",
      text: "That warmth reads well — it's landing as approachable.",
    });
  }
  if (crossed((s) => s.face.expressiveness, 0.12, 0.5, "down")) {
    cues.push({
      id: "flat",
      tone: "watch",
      text: "Your face has gone flat. Let a little more expression through.",
    });
  }
  if (crossed((s) => s.face.composure, 0.4, 0.5, "down")) {
    cues.push({
      id: "tense",
      tone: "watch",
      text: "Some tension in the brow and jaw — take a breath, unclench.",
    });
  }
  if (crossed((s) => s.face.attention, 0.4, 0.5, "down")) {
    cues.push({
      id: "gaze",
      tone: "watch",
      text: "Your gaze is drifting. Come back to the camera.",
    });
  }
  if (now.voice.speaking && crossed((s) => s.voice.energy, 0.25, 0.5, "down")) {
    cues.push({
      id: "quiet",
      tone: "watch",
      text: "Voice is dropping in energy — project a little more.",
    });
  }
  if (now.hands.present && crossed((s) => s.hands.motion, 0.08, 0.3, "down")) {
    cues.push({
      id: "still-hands",
      tone: "info",
      text: "Your hands have gone still. Use them to reinforce the point.",
    });
  }

  return cues;
}

/** A single blended 0..100 "presence" read, for the headline ring. */
export function presenceScore(s: DeliveryState): number {
  const parts = [
    s.face.present ? s.face.warmth * 0.9 + 0.1 : 0,
    s.face.attention,
    s.face.composure,
    s.face.expressiveness,
    s.voice.speaking ? s.voice.energy : 0.5,
  ];
  const weights = [0.22, 0.24, 0.2, 0.2, 0.14];
  const total = parts.reduce((sum, p, i) => sum + p * weights[i]!, 0);
  return Math.round(clamp01(total) * 100);
}
