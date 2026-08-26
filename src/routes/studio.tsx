import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  CircleStop,
  Hand,
  Loader2,
  Mic,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Video,
} from "lucide-react";
import { MarketingShell, Section, Eyebrow } from "@/components/marketing/MarketingShell";
import { ScoreRing } from "@/components/kivora/primitives";
import { cn } from "@/lib/utils";
import {
  deriveCues,
  EMPTY_FACE,
  EMPTY_HANDS,
  EMPTY_VOICE,
  presenceScore,
  readEnergy,
  readFace,
  readPitch,
  Smoother,
  PitchTracker,
  buildBaseline,
  type Blendshape,
  type FaceBaseline,
  type DeliveryState,
  type FaceSignals,
  type HandSignals,
  type LiveCue,
  type VoiceSignals,
} from "@/lib/kivora/live-read";
import { earlyReadScore, MEETING_TYPES, type MeetingType } from "@/lib/kivora/meeting-types";
import { analyzeSession, sessionHeadline } from "@/lib/kivora/insights";
import { ConsentGate } from "@/components/kivora/ConsentGate";
import { grantConsent, hasConsent } from "@/lib/kivora/consent";
import { PaywallGate } from "@/components/kivora/PaywallGate";
import {
  addFeedback,
  buildSession,
  earlyVerdict,
  saveSession,
  type EarlyVerdict,
  type Outcome,
  type RecordedSample,
  type RecordedSession,
} from "@/lib/kivora/sessions-store";

export const Route = createFileRoute("/studio")({
  head: () => ({
    meta: [
      { title: "Live studio — try Kivora with your camera" },
      {
        name: "description",
        content:
          "Pick your meeting type, turn on your camera, and get an early read on how it's trending — with a feedback loop that learns your patterns, all in your browser.",
      },
      { property: "og:title", content: "Kivora live studio" },
      {
        property: "og:description",
        content:
          "Real, on-device Emotion AI with a first-3-minutes read and a local learning loop.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

type Phase = "setup" | "loading" | "calibrate" | "running" | "review" | "error";

const MODEL_WASM = "/mediapipe/wasm";
const FACE_MODEL = "/mediapipe/face_landmarker.task";
const HAND_MODEL = "/mediapipe/hand_landmarker.task";
const EARLY_WINDOW_SEC = 180;

function Studio() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [error, setError] = useState<string | null>(null);
  const [showConsent, setShowConsent] = useState(false);
  const [selectedType, setSelectedType] = useState<MeetingType>(MEETING_TYPES[0]!);

  const [face, setFace] = useState<FaceSignals>(EMPTY_FACE);
  const [voice, setVoice] = useState<VoiceSignals>(EMPTY_VOICE);
  const [hands, setHands] = useState<HandSignals>(EMPTY_HANDS);
  const [presence, setPresence] = useState(0);
  const [cues, setCues] = useState<LiveCue[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [earlyRead, setEarlyRead] = useState(0);
  const [verdict, setVerdict] = useState<EarlyVerdict | null>(null);
  const [review, setReview] = useState<RecordedSession | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const faceRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const lastVideoTime = useRef(-1);
  const pitchTracker = useRef(new PitchTracker());
  const lastHandCentroid = useRef<{ x: number; y: number } | null>(null);
  const lastUiTick = useRef(0);
  const lastSampleTime = useRef(0);
  const startMsRef = useRef(0);
  const samplesRef = useRef<RecordedSample[]>([]);
  const cueCooldown = useRef<Map<string, number>>(new Map());
  const prevState = useRef<DeliveryState | null>(null);
  const typeRef = useRef<MeetingType>(selectedType);
  typeRef.current = selectedType;

  // Calibration: capture a neutral baseline before reading.
  const phaseRef = useRef<Phase>("setup");
  phaseRef.current = phase;
  const baselineRef = useRef<FaceBaseline | null>(null);
  const calibFramesRef = useRef<Blendshape[][]>([]);
  const calibEndRef = useRef(0);
  const [calibCountdown, setCalibCountdown] = useState(3);

  const sm = useRef({
    warmth: new Smoother(0.25),
    attention: new Smoother(0.25),
    composure: new Smoother(0.25),
    expressiveness: new Smoother(0.3),
    energy: new Smoother(0.2),
    motion: new Smoother(0.25),
    early: new Smoother(0.1),
  });

  const teardownCamera = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    faceRef.current?.close?.();
    handRef.current?.close?.();
    faceRef.current = null;
    handRef.current = null;
    void audioCtxRef.current?.close?.().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
    lastVideoTime.current = -1;
    lastHandCentroid.current = null;
    prevState.current = null;
  }, []);

  useEffect(() => teardownCamera, [teardownCamera]);

  const start = useCallback(async () => {
    setError(null);
    setPhase("loading");
    try {
      const { FaceLandmarker, HandLandmarker, FilesetResolver } =
        await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(MODEL_WASM);
      const [faceLandmarker, handLandmarker] = await Promise.all([
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        }),
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: HAND_MODEL },
          runningMode: "VIDEO",
          numHands: 2,
        }),
      ]);
      faceRef.current = faceLandmarker;
      handRef.current = handLandmarker;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Video element unavailable.");
      video.srcObject = stream;
      await video.play();

      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtor();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;

      // Reset recording state for a fresh session.
      samplesRef.current = [];
      pitchTracker.current.reset();
      cueCooldown.current.clear();
      prevState.current = null;
      setCues([]);
      setElapsed(0);

      // Calibrate a neutral baseline first, so signals measure deviation.
      baselineRef.current = null;
      calibFramesRef.current = [];
      calibEndRef.current = performance.now() + 3000;
      setCalibCountdown(3);
      phaseRef.current = "calibrate";
      setPhase("calibrate");
      loop();
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera and microphone access was blocked. Allow it in the browser and try again."
          : err instanceof Error
            ? err.message
            : "Could not start the camera.";
      setError(message);
      setPhase("error");
      teardownCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teardownCamera]);

  const endSession = useCallback(() => {
    const session = buildSession({
      typeId: typeRef.current.id,
      typeLabel: typeRef.current.label,
      startedAtMs: Date.now() - (performance.now() - startMsRef.current),
      samples: samplesRef.current,
    });
    saveSession(session);
    teardownCamera();
    setReview(session);
    setPhase("review");
  }, [teardownCamera]);

  function loop() {
    const video = videoRef.current;
    const faceLandmarker = faceRef.current;
    const analyser = analyserRef.current;
    if (!video || !faceLandmarker || !analyser) return;

    const now = performance.now();
    let faceSignals = EMPTY_FACE;
    let handSignals = EMPTY_HANDS;
    let categories: Blendshape[] | undefined;

    if (video.currentTime !== lastVideoTime.current && video.readyState >= 2) {
      lastVideoTime.current = video.currentTime;
      try {
        const faceResult = faceLandmarker.detectForVideo(video, now);
        categories = faceResult?.faceBlendshapes?.[0]?.categories;
        faceSignals = readFace(categories, baselineRef.current ?? undefined);
        const handResult = handRef.current?.detectForVideo(video, now);
        handSignals = readHands(handResult, lastHandCentroid, sm.current.motion);
      } catch {
        /* transient detect failure */
      }
    }

    // Calibration phase: collect neutral frames, then start reading.
    if (phaseRef.current === "calibrate") {
      if (categories && categories.length > 0) calibFramesRef.current.push(categories);
      const remaining = Math.max(0, Math.ceil((calibEndRef.current - now) / 1000));
      setCalibCountdown(remaining);
      if (now >= calibEndRef.current) {
        baselineRef.current = buildBaseline(calibFramesRef.current);
        startMsRef.current = now;
        lastSampleTime.current = 0;
        samplesRef.current = [];
        phaseRef.current = "running";
        setPhase("running");
      }
      rafRef.current = requestAnimationFrame(loop);
      return;
    }

    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    const energy = sm.current.energy.push(readEnergy(buf));
    const sampleRate = audioCtxRef.current?.sampleRate ?? 48000;
    const pitchHz = energy > 0.12 ? readPitch(buf, sampleRate) : 0;
    const vocalVariety = pitchTracker.current.push(pitchHz);
    const voiceSignals: VoiceSignals = {
      energy,
      pitchHz,
      speaking: energy > 0.12,
      vocalVariety,
    };

    const smoothedFace: FaceSignals = faceSignals.present
      ? {
          present: true,
          warmth: sm.current.warmth.push(faceSignals.warmth),
          attention: sm.current.attention.push(faceSignals.attention),
          composure: sm.current.composure.push(faceSignals.composure),
          expressiveness: sm.current.expressiveness.push(faceSignals.expressiveness),
          expression: faceSignals.expression,
        }
      : EMPTY_FACE;

    const state: DeliveryState = { face: smoothedFace, voice: voiceSignals, hands: handSignals };
    const early = sm.current.early.push(earlyReadScore(state, typeRef.current));
    const tSec = (now - startMsRef.current) / 1000;

    // Record a downsampled snapshot about once per second.
    if (tSec - lastSampleTime.current >= 1) {
      lastSampleTime.current = tSec;
      samplesRef.current.push({
        t: Math.round(tSec),
        presence: presenceScore(state) / 100,
        warmth: smoothedFace.warmth,
        attention: smoothedFace.attention,
        composure: smoothedFace.composure,
        expressiveness: smoothedFace.expressiveness,
        energy: voiceSignals.energy,
        handMotion: handSignals.motion,
        vocalVariety: voiceSignals.vocalVariety,
        early,
      });
    }

    if (now - lastUiTick.current > 100) {
      lastUiTick.current = now;
      setFace(smoothedFace);
      setVoice(voiceSignals);
      setHands(handSignals);
      setPresence(presenceScore(state));
      setElapsed(Math.floor(tSec));
      setEarlyRead(early);

      // Verdict from the running early-window average, not the twitchy instant.
      const earlySamples = samplesRef.current.filter((s) => s.t <= EARLY_WINDOW_SEC);
      if (earlySamples.length >= 8) {
        const avg = earlySamples.reduce((a, s) => a + s.early, 0) / earlySamples.length;
        setVerdict(earlyVerdict(avg, typeRef.current.id));
      }

      const fresh = deriveCues(prevState.current, state).filter((c) => {
        const last = cueCooldown.current.get(c.id) ?? 0;
        if (now - last < 6000) return false;
        cueCooldown.current.set(c.id, now);
        return true;
      });
      if (fresh.length > 0) setCues((prev) => [...fresh, ...prev].slice(0, 8));
      prevState.current = state;
    }

    rafRef.current = requestAnimationFrame(loop);
  }

  // Consent is required before the camera or mic is ever touched.
  function requestStart() {
    if (hasConsent()) {
      void start();
    } else {
      setShowConsent(true);
    }
  }

  return (
    <MarketingShell>
      <ConsentGate
        open={showConsent}
        onAccept={() => {
          grantConsent();
          setShowConsent(false);
          void start();
        }}
        onDecline={() => setShowConsent(false)}
      />
      <Section className="py-12 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Live studio</Eyebrow>
            <h1 className="mt-2.5 max-w-2xl text-balance text-3xl font-semibold tracking-tight lg:text-4xl">
              {phase === "review" ? "How that went" : "Read the first three minutes."}
            </h1>
            <p className="mt-3.5 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground">
              Pick the kind of conversation, turn on your camera, and Kivora gives you an early read
              on how it's trending — then learns your patterns from the feedback you leave. Every
              model runs in this tab; nothing is recorded or uploaded.
            </p>
          </div>
          <Link
            to="/history"
            className="rounded-lg border border-border px-3 py-2 text-[13px] transition-colors hover:bg-secondary/60"
          >
            Your history & learning
          </Link>
        </div>

        {phase === "setup" || phase === "error" ? (
          <SetupView
            selected={selectedType}
            onSelect={setSelectedType}
            onStart={requestStart}
            error={error}
          />
        ) : null}

        {phase === "loading" || phase === "calibrate" || phase === "running" ? (
          <LiveView
            videoRef={videoRef}
            phase={phase}
            type={selectedType}
            face={face}
            voice={voice}
            hands={hands}
            presence={presence}
            elapsed={elapsed}
            earlyRead={earlyRead}
            verdict={verdict}
            cues={cues}
            calibCountdown={calibCountdown}
            onEnd={endSession}
          />
        ) : null}

        {phase === "review" && review ? (
          <ReviewView
            session={review}
            onDone={() => {
              setReview(null);
              setVerdict(null);
              setPhase("setup");
            }}
          />
        ) : null}
      </Section>
    </MarketingShell>
  );
}

/* -------------------------------- setup --------------------------------- */

function SetupView({
  selected,
  onSelect,
  onStart,
  error,
}: {
  selected: MeetingType;
  onSelect: (t: MeetingType) => void;
  onStart: () => void;
  error: string | null;
}) {
  return (
    <div className="mt-8">
      <p className="text-sm font-semibold">What kind of conversation is this?</p>
      <p className="mt-1 text-[13px] text-muted-foreground">
        It tunes what "going well" means and which signals matter most.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MEETING_TYPES.map((t) => {
          const active = t.id === selected.id;
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t)}
              className={cn(
                "surface p-4 text-left transition-colors",
                active ? "border-primary/50 ring-1 ring-primary/40" : "hover:border-primary/30",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{t.label}</span>
                {t.sensitive ? (
                  <span className="rounded bg-warning/12 px-1.5 py-0.5 text-[9px] font-medium text-warning ring-1 ring-warning/30">
                    sensitive
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{t.blurb}</p>
            </button>
          );
        })}
      </div>

      <div className="surface mt-5 p-5">
        <p className="text-[13px]">
          <span className="font-medium">{selected.label}.</span>{" "}
          <span className="text-muted-foreground">{selected.goal}</span>
        </p>
        {selected.note ? (
          <p className="mt-2 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 text-[12px] leading-relaxed text-warning">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            {selected.note}
          </p>
        ) : null}
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={onStart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Video className="size-4" /> Start session
          </button>
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5 text-local" /> On-device only. Nothing is uploaded.
          </span>
        </div>
        {error ? (
          <p className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* --------------------------------- live --------------------------------- */

function LiveView({
  videoRef,
  phase,
  type,
  face,
  voice,
  hands,
  presence,
  elapsed,
  earlyRead,
  verdict,
  cues,
  calibCountdown,
  onEnd,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  phase: Phase;
  type: MeetingType;
  face: FaceSignals;
  voice: VoiceSignals;
  hands: HandSignals;
  presence: number;
  elapsed: number;
  earlyRead: number;
  verdict: EarlyVerdict | null;
  cues: LiveCue[];
  calibCountdown: number;
  onEnd: () => void;
}) {
  const inEarlyWindow = elapsed <= EARLY_WINDOW_SEC;

  return (
    <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="grid content-start gap-5">
        <div className="surface overflow-hidden">
          <div className="relative aspect-video bg-black">
            <VideoMount videoRef={videoRef} />
            {phase === "loading" ? (
              <div className="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Loading on-device models…
                </div>
              </div>
            ) : phase === "calibrate" ? (
              <div className="absolute inset-0 grid place-items-center bg-background/70 p-6 text-center backdrop-blur">
                <div>
                  <ScanFace className="mx-auto size-8 text-primary" />
                  <p className="mt-3 text-sm font-semibold">Hold a relaxed, neutral face</p>
                  <p className="mx-auto mt-1.5 max-w-xs text-xs text-muted-foreground">
                    This calibrates to your face so the readings measure how you change, not how you
                    rest.
                  </p>
                  <p className="num mt-4 text-4xl font-semibold text-primary">{calibCountdown}</p>
                </div>
              </div>
            ) : (
              <>
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-local/15 px-2.5 py-1 text-[11px] font-medium text-local ring-1 ring-local/40 backdrop-blur">
                  <span className="size-1.5 animate-pulse rounded-full bg-local" /> {type.label}
                </span>
                <span className="num absolute right-3 top-3 rounded-full bg-background/80 px-2.5 py-1 text-[11px] ring-1 ring-border backdrop-blur">
                  {fmt(elapsed)}
                </span>
                <button
                  onClick={onEnd}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-background/80 px-3 py-1.5 text-[12px] font-medium ring-1 ring-border backdrop-blur transition-colors hover:bg-background"
                >
                  <CircleStop className="size-3.5" /> End & review
                </button>
                {face.present ? (
                  <span className="absolute bottom-3 left-3 rounded-full bg-background/80 px-3 py-1 text-[11px] font-medium ring-1 ring-border backdrop-blur">
                    {face.expression}
                  </span>
                ) : (
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background/80 px-3 py-1 text-[11px] text-muted-foreground ring-1 ring-border backdrop-blur">
                    No face detected — move into frame
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <VerdictCard
          verdict={verdict}
          earlyRead={earlyRead}
          inEarlyWindow={inEarlyWindow}
          type={type}
        />

        <div className="surface p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <p className="text-sm font-semibold">Live coaching cues</p>
          </div>
          {cues.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              Cues appear as your delivery shifts — smile, look away, drop your energy, still your
              hands.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {cues.map((cue, i) => (
                <li
                  key={`${cue.id}-${i}`}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg border p-3 text-[13px] leading-relaxed",
                    cue.tone === "good"
                      ? "border-local/30 bg-local/5"
                      : cue.tone === "watch"
                        ? "border-warning/30 bg-warning/5"
                        : "border-border",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1 size-1.5 shrink-0 rounded-full",
                      cue.tone === "good"
                        ? "bg-local"
                        : cue.tone === "watch"
                          ? "bg-warning"
                          : "bg-muted-foreground",
                    )}
                  />
                  <span>{cue.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid content-start gap-4">
        <div className="surface flex items-center gap-4 p-5">
          <ScoreRing score={presence} size={84} />
          <div>
            <p className="text-sm font-semibold">Presence</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
              A live blend of how present, warm and composed your delivery reads.
            </p>
          </div>
        </div>

        <div className="surface p-5">
          <p className="text-xs font-semibold">Expression</p>
          <div className="mt-3 grid gap-2.5">
            <Meter label="Warmth" value={face.present ? face.warmth : 0} tone="primary" />
            <Meter label="Attention" value={face.present ? face.attention : 0} tone="local" />
            <Meter label="Composure" value={face.present ? face.composure : 0} tone="primary" />
            <Meter
              label="Expressiveness"
              value={face.present ? face.expressiveness : 0}
              tone="warning"
            />
          </div>
        </div>

        <div className="surface p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold">Voice</p>
            <span className="num text-[11px] text-muted-foreground">
              {voice.speaking && voice.pitchHz > 0 ? `${Math.round(voice.pitchHz)} Hz` : "—"}
            </span>
          </div>
          <div className="mt-3 grid gap-2.5">
            <Meter label="Energy" value={voice.energy} tone="local" />
            <Meter label="Vocal variety" value={voice.vocalVariety} tone="primary" />
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <AudioLines className="size-3.5" /> {voice.speaking ? "Speaking" : "Quiet"}
            </div>
          </div>
        </div>

        <div className="surface p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold">Hands</p>
            <span className="num text-[11px] text-muted-foreground">
              {hands.present ? `${hands.count} visible` : "none"}
            </span>
          </div>
          <div className="mt-3">
            <Meter label="Movement" value={hands.motion} tone="warning" />
          </div>
          <p className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <ScanFace className="size-3" /> Face
            </span>
            <span className="flex items-center gap-1">
              <Hand className="size-3" /> Hands
            </span>
            <span className="flex items-center gap-1">
              <Mic className="size-3" /> Voice
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Keeps the actual <video> in the DOM tree of the live view. */
function VideoMount({ videoRef }: { videoRef: React.RefObject<HTMLVideoElement | null> }) {
  return <video ref={videoRef} muted playsInline className="size-full -scale-x-100 object-cover" />;
}

function VerdictCard({
  verdict,
  earlyRead,
  inEarlyWindow,
  type,
}: {
  verdict: EarlyVerdict | null;
  earlyRead: number;
  inEarlyWindow: boolean;
  type: MeetingType;
}) {
  const meta = verdictMeta(verdict?.verdict ?? "learning");
  const cal = verdict?.calibration;

  return (
    <div className={cn("surface p-5", meta.ring)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <meta.icon className={cn("size-4", meta.text)} />
          <p className="text-sm font-semibold">
            {inEarlyWindow ? "First 3 minutes" : "Early read (locked)"}
          </p>
        </div>
        <span className={cn("num text-[11px]", meta.text)}>{Math.round(earlyRead * 100)}</span>
      </div>

      <p className={cn("mt-2 text-lg font-semibold", meta.text)}>{meta.title}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{meta.body}</p>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn("h-full", meta.bar)}
          style={{ width: `${Math.round(earlyRead * 100)}%` }}
        />
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        {cal && cal.learned
          ? `Calibrated from ${cal.labeled} of your ${type.label.toLowerCase()} sessions. Threshold ${Math.round(
              cal.threshold * 100,
            )}.`
          : `Learning your baseline — leave feedback after a few ${type.label.toLowerCase()} sessions and this becomes personal to you.`}
      </p>
    </div>
  );
}

/* -------------------------------- review -------------------------------- */

function ReviewView({ session, onDone }: { session: RecordedSession; onDone: () => void }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);

  const early = session.samples.filter((s) => s.t <= EARLY_WINDOW_SEC);
  const earlySeries = early.map((s) => s.early);
  const presenceSeries = session.samples.map((s) => s.presence);
  const insights = analyzeSession(session);
  const headline = sessionHeadline(session);

  function submit() {
    if (!outcome || rating === 0) return;
    const trimmed = notes.trim();
    addFeedback(session.id, {
      outcome,
      rating,
      ...(trimmed ? { notes: trimmed } : {}),
      atIso: new Date().toISOString(),
    });
    setSaved(true);
  }

  const trendIcon =
    session.earlyTrend === "rising"
      ? TrendingUp
      : session.earlyTrend === "falling"
        ? TrendingDown
        : null;

  return (
    <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_1fr]">
      <div className="grid content-start gap-5">
        <div className="surface p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">{session.typeLabel}</p>
            <span className="num text-[11px] text-muted-foreground">
              {fmt(session.durationSec)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <Stat label="Early read" value={`${Math.round(session.earlyReadAvg * 100)}`} />
            <Stat label="Trend" value={session.earlyTrend} icon={trendIcon} />
            <Stat label="Presence" value={`${Math.round(session.finalPresenceAvg * 100)}`} />
          </div>

          <div className="mt-5">
            <p className="text-[11px] text-muted-foreground">Early-read over the first minutes</p>
            <Sparkline values={earlySeries} className="mt-2 text-primary" />
          </div>
          <div className="mt-4">
            <p className="text-[11px] text-muted-foreground">Presence across the whole session</p>
            <Sparkline values={presenceSeries} className="mt-2 text-local" />
          </div>
        </div>

        <PaywallGate
          title="Session insights are a Pro feature"
          blurb="See exactly what stood out — timestamped takeaways, monotone stretches, talk balance and what to fix next time."
        >
          <div className="surface p-5">
            <p className="text-sm font-semibold">What stood out</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{headline}</p>
            <ul className="mt-4 grid gap-2.5">
              {insights.map((ins) => (
                <li
                  key={ins.id}
                  className={cn(
                    "rounded-lg border p-3",
                    ins.tone === "good"
                      ? "border-local/30 bg-local/5"
                      : ins.tone === "watch"
                        ? "border-warning/30 bg-warning/5"
                        : "border-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium">{ins.title}</p>
                    {ins.atSec !== undefined ? (
                      <span className="num text-[11px] text-primary">{fmt(ins.atSec)}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    {ins.detail}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </PaywallGate>
      </div>

      <div className="surface p-5">
        {saved ? (
          <div className="grid place-items-center py-8 text-center">
            <ShieldCheck className="size-7 text-local" />
            <p className="mt-3 text-sm font-semibold">Feedback saved locally</p>
            <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Kivora just got a little more calibrated to your {session.typeLabel.toLowerCase()}s.
              The more outcomes you log, the sharper the early read.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={onDone}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                New session
              </button>
              <Link
                to="/history"
                className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-secondary/60"
              >
                See your history
              </Link>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold">How did it actually go?</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Your honest outcome is what teaches Kivora. It stays on this device.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {(
                [
                  ["fruitful", "Fruitful", "border-local/40 bg-local/10 text-local"],
                  ["mixed", "Mixed", "border-warning/40 bg-warning/10 text-warning"],
                  [
                    "not",
                    "Not worth it",
                    "border-destructive/40 bg-destructive/10 text-destructive",
                  ],
                ] as Array<[Outcome, string, string]>
              ).map(([id, label, cls]) => (
                <button
                  key={id}
                  onClick={() => setOutcome(id)}
                  className={cn(
                    "rounded-lg border px-3 py-2.5 text-[13px] font-medium transition-colors",
                    outcome === id
                      ? cls
                      : "border-border text-muted-foreground hover:bg-secondary/60",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <p className="text-[12px] text-muted-foreground">Your rating</p>
              <div className="mt-2 flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                    <Star
                      className={cn(
                        "size-6 transition-colors",
                        n <= rating ? "fill-warning text-warning" : "text-muted-foreground",
                      )}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[12px] text-muted-foreground">
                What happened? What would you do differently? (optional)
              </p>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="They warmed up once I slowed down. Rushed the pricing."
                className="mt-2 w-full rounded-lg border border-border bg-secondary/40 p-3 text-[13px] outline-none focus:border-primary/50"
              />
            </div>

            <button
              onClick={submit}
              disabled={!outcome || rating === 0}
              className="mt-5 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save feedback & teach Kivora
            </button>
            <button
              onClick={onDone}
              className="mt-2 w-full rounded-lg border border-border px-4 py-2 text-[13px] text-muted-foreground hover:bg-secondary/60"
            >
              Skip
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* -------------------------------- shared -------------------------------- */

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof TrendingUp | null;
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="num mt-1 flex items-center gap-1 text-lg font-semibold capitalize">
        {Icon ? <Icon className="size-4 text-primary" /> : null}
        {value}
      </p>
    </div>
  );
}

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) {
    return <div className="h-10 rounded bg-secondary/50" />;
  }
  const w = 100;
  const h = 28;
  const max = Math.max(...values, 0.001);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={cn("h-10 w-full", className)}
    >
      <polyline
        points={pts}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Meter({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "primary" | "local" | "warning";
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="num text-muted-foreground">{pct}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn(
            "h-full transition-[width] duration-150",
            tone === "primary" ? "bg-primary" : tone === "local" ? "bg-local" : "bg-warning",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function verdictMeta(v: "promising" | "uncertain" | "unpromising" | "learning") {
  switch (v) {
    case "promising":
      return {
        icon: TrendingUp,
        text: "text-local",
        bar: "bg-local",
        ring: "border-local/40",
        title: "Trending promising",
        body: "Your delivery is reading well for this kind of conversation. Keep doing what you're doing.",
      };
    case "unpromising":
      return {
        icon: TrendingDown,
        text: "text-destructive",
        bar: "bg-destructive",
        ring: "border-destructive/40",
        title: "Not trending well yet",
        body: "The early signal is below your usual mark here. Small reset: warm up, slow down, re-engage.",
      };
    case "uncertain":
      return {
        icon: Sparkles,
        text: "text-warning",
        bar: "bg-warning",
        ring: "border-warning/40",
        title: "Too close to call",
        body: "It could go either way. The next couple of minutes matter — lift your energy and presence.",
      };
    default:
      return {
        icon: Sparkles,
        text: "text-muted-foreground",
        bar: "bg-muted-foreground",
        ring: "",
        title: "Learning your baseline",
        body: "Kivora needs a few labelled sessions of this type before it can call the outcome for you.",
      };
  }
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface HandResult {
  landmarks?: Array<Array<{ x: number; y: number }>>;
}

function readHands(
  result: HandResult | undefined,
  lastCentroid: React.MutableRefObject<{ x: number; y: number } | null>,
  motionSmoother: Smoother,
): HandSignals {
  const handsLm = result?.landmarks ?? [];
  if (handsLm.length === 0) {
    lastCentroid.current = null;
    return { count: 0, motion: motionSmoother.push(0), present: false };
  }
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const hand of handsLm) {
    for (const pt of hand) {
      sx += pt.x;
      sy += pt.y;
      n += 1;
    }
  }
  const centroid = { x: sx / n, y: sy / n };
  let motion = 0;
  if (lastCentroid.current) {
    const dx = centroid.x - lastCentroid.current.x;
    const dy = centroid.y - lastCentroid.current.y;
    motion = Math.min(1, Math.hypot(dx, dy) * 12);
  }
  lastCentroid.current = centroid;
  return { count: handsLm.length, motion: motionSmoother.push(motion), present: true };
}
