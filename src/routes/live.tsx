import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CircleStop, Gauge, Mic, Radio, Sparkles } from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import { EvidenceNote, PageHeader, Panel, Stat } from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useKivora } from "@/lib/kivora/store";
import { BACKEND_LABEL } from "@/lib/kivora/profiles";
import { formatTime } from "@/lib/kivora/engagement";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "Live Assist — local streaming transcription" },
      {
        name: "description",
        content:
          "Low-latency local streaming transcription with live questions, action-item candidates and topic shifts. Audio chunks never leave the device.",
      },
      { property: "og:title", content: "Kivora Live Assist" },
      {
        property: "og:description",
        content: "Adaptive local streaming so your call app is never starved of resources.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LivePage,
});

const SCRIPT: Array<{ speaker: string; text: string; cue?: "question" | "action" | "topic" }> = [
  {
    speaker: "Speaker 1",
    text: "Thanks for joining. Let's start with where the deployment pipeline stands today.",
    cue: "topic",
  },
  {
    speaker: "Speaker 2",
    text: "We're on the staging cluster now. Build times dropped to about four minutes.",
  },
  {
    speaker: "Speaker 1",
    text: "Does the new cache survive a node restart, or do we rebuild from scratch?",
    cue: "question",
  },
  {
    speaker: "Speaker 2",
    text: "It's persisted on a volume, so restarts reuse it. I'll document the volume layout this week.",
    cue: "action",
  },
  {
    speaker: "Speaker 3",
    text: "One concern: the rollback path isn't covered by automated tests yet.",
  },
  {
    speaker: "Speaker 1",
    text: "Let's move to pricing and packaging for the migration offer.",
    cue: "topic",
  },
  {
    speaker: "Speaker 2",
    text: "I'll send the revised migration quote by Thursday so legal has time to review.",
    cue: "action",
  },
  {
    speaker: "Speaker 3",
    text: "What happens to existing annual contracts if we change the tiers mid-term?",
    cue: "question",
  },
];

const CUE_LABEL = {
  question: "Question detected",
  action: "Action-item candidate",
  topic: "Topic shift",
} as const;

function LivePage() {
  const hardware = useKivora((s) => s.hardware);
  const backend = useKivora((s) => s.backend);
  const limits = useKivora((s) => s.limits);

  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [lines, setLines] = useState<typeof SCRIPT>([]);
  const [throttled, setThrottled] = useState(false);
  const [redact, setRedact] = useState(true);
  const cursor = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    const feed = window.setInterval(() => {
      const next = SCRIPT[cursor.current % SCRIPT.length];
      cursor.current += 1;
      if (next) setLines((prev) => [...prev, next]);
      setThrottled(Math.random() > 0.75);
    }, 2600);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(feed);
    };
  }, [running]);

  const cues = lines.filter((l) => l.cue);
  const latency = running ? (throttled ? 940 : 420) : 0;

  return (
    <AppShell>
      <PageHeader
        title="Live Assist"
        description="Short audio chunks are transcribed locally as the meeting happens. Nothing is streamed to a server."
        actions={
          running ? (
            <Button
              variant="destructive"
              onClick={() => {
                setRunning(false);
                setThrottled(false);
              }}
            >
              <CircleStop className="size-4" /> Stop session
            </Button>
          ) : (
            <Button
              onClick={() => {
                setRunning(true);
                setElapsed(0);
                setLines([]);
                cursor.current = 0;
              }}
            >
              <Radio className="size-4" /> Start local session
            </Button>
          )
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Session length"
          value={formatTime(elapsed)}
          hint={running ? "Streaming locally" : "Not running"}
          icon={Mic}
          tone={running ? "local" : "default"}
        />
        <Stat
          label="Chunk latency"
          value={latency ? `${latency} ms` : "—"}
          hint={throttled ? "Throttled to protect the call app" : "Within target window"}
          icon={Gauge}
        />
        <Stat
          label="Cues surfaced"
          value={String(cues.length)}
          hint="Questions, actions, topic shifts"
          icon={Sparkles}
          tone="primary"
        />
        <Stat
          label="Backend"
          value={backend === "cpu" ? "CPU" : "GPU"}
          hint={BACKEND_LABEL[backend]}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Live transcript"
          description="Partial results are refined as more audio arrives."
          action={
            running ? (
              <Badge variant="outline" className="text-local">
                <span className="mr-1.5 inline-block size-1.5 rounded-full bg-local" /> live
              </Badge>
            ) : null
          }
        >
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Start a session to see local streaming transcription. Kivora requests microphone or
              system-audio capture only while a session is running.
            </p>
          ) : (
            <ul className="grid gap-2">
              {lines.map((l, i) => (
                <li key={i} className="rounded-lg border border-border p-3">
                  <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="num text-primary">{formatTime(i * 3)}</span>
                    <span className="font-medium text-foreground">{l.speaker}</span>
                    {l.cue ? (
                      <Badge variant="secondary" className="text-[10px]">
                        {CUE_LABEL[l.cue]}
                      </Badge>
                    ) : null}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed">
                    {redact ? l.text.replace(/\b\d{4,}\b/g, "[redacted]") : l.text}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="grid content-start gap-5">
          <Panel
            title="Live cues"
            description="Candidates only — confirm before they become records."
          >
            {cues.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cues yet.</p>
            ) : (
              <ul className="grid gap-2">
                {cues.map((c, i) => (
                  <li key={i} className="rounded-lg border border-border p-2.5">
                    <Badge variant="outline" className="text-[10px]">
                      {CUE_LABEL[c.cue!]}
                    </Badge>
                    <p className="mt-1.5 text-xs leading-relaxed">{c.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Session settings">
            <div className="grid gap-3">
              <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <Label className="text-sm">On-device PII redaction</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Masks identifiers in the live view and in anything stored.
                  </span>
                </span>
                <Switch checked={redact} onCheckedChange={setRedact} />
              </label>
              <div className="rounded-lg border border-border p-3 text-xs text-muted-foreground">
                <p className="text-sm text-foreground">Adaptive throttling</p>
                <p className="mt-0.5 text-[11px]">
                  Capped at {limits.gpuUtilizationLimit}% GPU and {limits.cpuThreads} of{" "}
                  {limits.maxCpuThreads} CPU threads. Kivora drops to a smaller model before it
                  competes with your call app.
                </p>
              </div>
            </div>
            <EvidenceNote>
              Live Assist runs on {hardware.cpuModel} using {BACKEND_LABEL[backend]}. Audio chunks
              are processed in memory and discarded once transcribed unless you save the session.
            </EvidenceNote>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
