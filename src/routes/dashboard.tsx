import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Cpu,
  HardDrive,
  ListChecks,
  Radio,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import {
  DataLocationBadge,
  EvidenceNote,
  PageHeader,
  Panel,
  ScoreRing,
  Stat,
} from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useKivora } from "@/lib/kivora/store";
import { computeEngagementScore, formatRange } from "@/lib/kivora/engagement";
import { BACKEND_LABEL } from "@/lib/kivora/profiles";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Kivora meeting intelligence" },
      {
        name: "description",
        content:
          "Local-first meeting intelligence. Transcription, insights and non-biometric engagement activity scores processed entirely on your own device.",
      },
      { property: "og:title", content: "Kivora — local-first meeting intelligence" },
      {
        property: "og:description",
        content:
          "See engagement activity, decisions and action items from meetings processed on your own CPU and GPU.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const state = useKivora((s) => s);

  const rows = useMemo(
    () =>
      state.meetings.map((m) => {
        const participants = state.participants.filter((p) => p.meetingId === m.id);
        const events = state.events.filter((e) => e.meetingId === m.id);
        const technicalEvents = state.technicalEvents.filter((t) => t.meetingId === m.id);
        const engagement = computeEngagementScore({
          meeting: m,
          participants,
          events,
          technicalEvents,
          weights: state.weights,
          ...(m.kind === "webinar" ? { activeViewingRatio: 0.62 } : {}),
        });
        return { meeting: m, engagement };
      }),
    [state],
  );

  const completed = rows.filter((r) => r.meeting.processing.state === "completed");
  const avgScore =
    completed.length > 0
      ? Math.round(completed.reduce((s, r) => s + r.engagement.score, 0) / completed.length)
      : 0;
  const activeJobs = state.jobs.filter((j) => j.state === "running" || j.state === "paused");
  const openActions = state.insights.filter((i) => i.kind === "action_item");
  const localOnly = state.meetings.filter((m) => m.dataLocation === "local_only").length;

  const recentActions = openActions.slice(0, 4);
  const topMeeting = [...completed].sort((a, b) => b.engagement.score - a.engagement.score)[0];

  return (
    <AppShell>
      <PageHeader
        title="Dashboard"
        description="Everything below was produced by local inference on this device. No recording, transcript or derived insight was uploaded."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" asChild>
              <Link to="/live">
                <Radio className="size-4" /> Start Live Assist
              </Link>
            </Button>
            <Button asChild>
              <Link to="/import">
                <Upload className="size-4" /> Import recording
              </Link>
            </Button>
          </div>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Meetings processed"
          value={String(completed.length)}
          hint={`${state.meetings.length} total records in the local store`}
          icon={ListChecks}
        />
        <Stat
          label="Avg engagement activity"
          value={String(avgScore)}
          hint="Event-derived, non-biometric, 0–100"
          icon={CheckCircle2}
          tone="primary"
        />
        <Stat
          label="Local-only meetings"
          value={`${localOnly}/${state.meetings.length}`}
          hint="Stored on this device, encrypted at rest"
          icon={HardDrive}
          tone="local"
        />
        <Stat
          label="Active local jobs"
          value={String(activeJobs.length)}
          hint={`${BACKEND_LABEL[state.backend]}`}
          icon={Cpu}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">
          {activeJobs.length > 0 ? (
            <Panel
              title="Local processing queue"
              description="Jobs run on this device and resume from the last completed stage."
              action={
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/device">
                    Device settings <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              }
            >
              <ul className="grid gap-3">
                {activeJobs.map((job) => (
                  <li key={job.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium">{job.meetingTitle}</p>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {job.state} · {job.stage.replace("_", " ")}
                      </Badge>
                    </div>
                    <Progress value={job.progress * 100} className="mt-2.5" />
                    <p className="mt-1.5 text-[11px] text-muted-foreground">{job.message}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel
            title="Recent meetings"
            description="Engagement activity counts observable events only. It never infers attention or emotion."
            action={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/library">
                  Open library <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            }
          >
            <ul className="grid gap-3">
              {rows.slice(0, 5).map(({ meeting, engagement }) => (
                <li key={meeting.id}>
                  <Link
                    to="/meetings/$meetingId"
                    params={{ meetingId: meeting.id }}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border p-3 transition-colors hover:border-primary/40"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{meeting.title}</p>
                        <DataLocationBadge location={meeting.dataLocation} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {new Date(meeting.startedAt).toLocaleDateString()} ·{" "}
                        {meeting.durationMinutes} min · {meeting.attendeeCount} attendees ·{" "}
                        {meeting.sourcePlatform}
                      </p>
                    </div>
                    <div className="flex items-center gap-6 text-right">
                      <div>
                        <p className="text-[11px] text-muted-foreground">Engagement</p>
                        <p className="num text-lg font-semibold">{engagement.score}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Tech health</p>
                        <p className="num text-lg font-semibold">{meeting.technicalHealth}</p>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="Action items extracted locally"
            description="Every item links back to the transcript moment it came from."
          >
            {recentActions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No action items yet. Process a recording to extract them.
              </p>
            ) : (
              <ul className="grid gap-3">
                {recentActions.map((item) => {
                  const cite = item.evidence[0];
                  return (
                    <li key={item.id} className="rounded-lg border border-border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm font-medium">{item.title}</p>
                        {item.needsReview ? (
                          <Badge variant="outline" className="text-warning">
                            Needs review
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {item.owner ? `Owner: ${item.owner}` : "Owner unassigned"}
                        {item.dueDate ? ` · Due ${item.dueDate}` : ""}
                      </p>
                      {cite ? (
                        <Link
                          to="/meetings/$meetingId"
                          params={{ meetingId: item.meetingId }}
                          className="num mt-2 block text-[11px] text-primary hover:underline"
                        >
                          {formatRange(cite.start, cite.end)} · {cite.speakerLabel}
                        </Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-5">
          {topMeeting ? (
            <Panel title="Highest engagement activity" description={topMeeting.meeting.title}>
              <div className="flex items-center gap-4">
                <ScoreRing score={topMeeting.engagement.score} />
                <ul className="grid flex-1 gap-1.5">
                  {topMeeting.engagement.components.map((c) => (
                    <li key={c.key} className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          c.supplied ? "text-muted-foreground" : "text-muted-foreground/60"
                        }
                      >
                        {c.label}
                      </span>
                      <span className="num">{c.points}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <EvidenceNote>
                Components with no supplied data contribute zero points rather than being estimated.
              </EvidenceNote>
            </Panel>
          ) : null}

          <Panel title="This device">
            <dl className="grid gap-2 text-sm">
              {[
                ["Device", state.hardware.deviceName],
                ["OS", state.hardware.os],
                ["CPU", `${state.hardware.cpuModel} · ${state.hardware.cpuCores} cores`],
                ["GPU", state.hardware.gpuModel],
                ["RAM", `${state.hardware.ramAvailableGb} of ${state.hardware.ramTotalGb} GB free`],
                ["Backend", BACKEND_LABEL[state.backend]],
                ["Speed", state.hardware.estimatedTranscriptionSpeed],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0"
                >
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="num text-right text-xs">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex gap-2">
              <Button variant="secondary" size="sm" asChild>
                <Link to="/models">
                  <Boxes className="size-3.5" /> Models
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link to="/privacy">
                  <ShieldCheck className="size-3.5" /> Privacy
                </Link>
              </Button>
            </div>
          </Panel>

          <Panel title="Live resource use">
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["CPU", `${state.resource.cpu}%`],
                ["GPU", `${state.resource.gpu}%`],
                ["RAM", `${state.resource.ramGb.toFixed(1)} GB`],
                ["Latency", state.resource.latencyMs ? `${state.resource.latencyMs} ms` : "idle"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-secondary/50 p-3">
                  <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="num mt-0.5 text-base font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
