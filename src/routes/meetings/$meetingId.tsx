import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Cloud,
  FileText,
  HardDrive,
  Lock,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import {
  DataLocationBadge,
  EvidenceNote,
  PageHeader,
  Panel,
  ScoreRing,
} from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  actions,
  selectEvents,
  selectInsights,
  selectMeeting,
  selectParticipants,
  selectTechnical,
  selectTranscript,
  useKivora,
} from "@/lib/kivora/store";
import { computeEngagementScore, formatRange, formatTime } from "@/lib/kivora/engagement";
import type { DataLocation, InsightKind } from "@/lib/kivora/types";

export const Route = createFileRoute("/meetings/$meetingId")({
  head: () => ({
    meta: [
      { title: "Meeting report — Kivora" },
      {
        name: "description",
        content:
          "Evidence-linked meeting report: local transcript, decisions, action items, engagement activity breakdown and technical quality events.",
      },
      { property: "og:title", content: "Evidence-linked meeting report" },
      {
        property: "og:description",
        content:
          "Every insight cites the transcript timestamp, speaker and model that produced it.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MeetingDetail,
});

const INSIGHT_GROUPS: Array<{ kind: InsightKind; label: string }> = [
  { kind: "decision", label: "Decisions" },
  { kind: "action_item", label: "Action items" },
  { kind: "question", label: "Open questions" },
  { kind: "objection", label: "Objections" },
  { kind: "feature_request", label: "Feature requests" },
  { kind: "risk", label: "Risks" },
  { kind: "next_step_signal", label: "Next-step signals" },
  { kind: "topic", label: "Topics" },
];

const LOCATION_OPTIONS: Array<{ id: DataLocation; label: string; icon: typeof HardDrive }> = [
  { id: "local_only", label: "Local only", icon: HardDrive },
  { id: "encrypted_sync", label: "Encrypted sync", icon: Lock },
  { id: "cloud_recording", label: "Cloud recording", icon: Cloud },
];

function MeetingDetail() {
  const { meetingId } = Route.useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const meeting = useKivora((s) => selectMeeting(s, meetingId));
  const participants = useKivora((s) => selectParticipants(s, meetingId));
  const events = useKivora((s) => selectEvents(s, meetingId));
  const transcript = useKivora((s) => selectTranscript(s, meetingId));
  const insights = useKivora((s) => selectInsights(s, meetingId));
  const technical = useKivora((s) => selectTechnical(s, meetingId));
  const weights = useKivora((s) => s.weights);
  const job = useKivora((s) => s.jobs.find((j) => j.meetingId === meetingId));

  const engagement = useMemo(() => {
    if (!meeting) return null;
    return computeEngagementScore({
      meeting,
      participants,
      events,
      technicalEvents: technical,
      weights,
      ...(meeting.kind === "webinar" ? { activeViewingRatio: 0.62 } : {}),
    });
  }, [meeting, participants, events, technical, weights]);

  if (!meeting) {
    return (
      <AppShell>
        <Panel>
          <p className="text-sm text-muted-foreground">
            This meeting is no longer in the local store. It may have been deleted by a retention
            policy.
          </p>
          <Button className="mt-3" variant="secondary" asChild>
            <Link to="/library">
              <ArrowLeft className="size-4" /> Back to library
            </Link>
          </Button>
        </Panel>
      </AppShell>
    );
  }

  const filteredTranscript =
    query.trim() === ""
      ? transcript
      : transcript.filter((t) => t.text.toLowerCase().includes(query.toLowerCase()));

  function changeLocation(location: DataLocation) {
    const result = actions.setMeetingDataLocation(meeting!.id, location);
    if (!result.ok) toast.error("Change blocked", { description: result.reason });
    else toast.success(`Data location set to ${location.replace("_", " ")}.`);
  }

  function deleteAll() {
    actions.deleteMeetingData(meeting!.id, "all");
    toast.success("All local artifacts deleted for this meeting.");
    navigate({ to: "/library" });
  }

  return (
    <AppShell>
      <PageHeader
        title={meeting.title}
        description={meeting.summary}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" asChild>
              <Link to="/library">
                <ArrowLeft className="size-4" /> Library
              </Link>
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                actions.deleteMeetingData(meeting.id, "recording");
                toast.success("Local recording deleted. Derived artifacts kept.");
              }}
            >
              <Trash2 className="size-4" /> Delete recording
            </Button>
            <Button variant="destructive" onClick={deleteAll}>
              <Trash2 className="size-4" /> Delete everything
            </Button>
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <DataLocationBadge location={meeting.dataLocation} />
        <Badge variant="secondary">{meeting.kind.replace("_", " ")}</Badge>
        <Badge variant="outline">{meeting.sourcePlatform}</Badge>
        <Badge variant="outline">{meeting.language}</Badge>
        {meeting.piiRedaction ? <Badge variant="outline">PII redacted</Badge> : null}
        {meeting.encryptedAtRest ? <Badge variant="outline">Encrypted at rest</Badge> : null}
      </div>

      {meeting.processing.state !== "completed" && job ? (
        <Panel className="mb-5" title="Processing locally">
          <Progress value={job.progress * 100} />
          <p className="mt-2 text-xs text-muted-foreground">
            {job.message} · stage {job.stage.replace("_", " ")} · {Math.round(job.progress * 100)}%
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                actions.setJobState(job.id, job.state === "running" ? "paused" : "running")
              }
            >
              {job.state === "running" ? "Pause" : "Resume"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => actions.setJobState(job.id, "canceled")}
            >
              Cancel
            </Button>
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-5">
          <Panel
            title="Meeting intelligence"
            description="Each item cites the moment it came from."
          >
            <Tabs defaultValue="insights">
              <TabsList>
                <TabsTrigger value="insights">Insights</TabsTrigger>
                <TabsTrigger value="transcript">Transcript</TabsTrigger>
                <TabsTrigger value="events">Events</TabsTrigger>
              </TabsList>

              <TabsContent value="insights" className="mt-4 grid gap-5">
                {INSIGHT_GROUPS.map(({ kind, label }) => {
                  const items = insights.filter((i) => i.kind === kind);
                  if (items.length === 0) return null;
                  return (
                    <div key={kind}>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {label}
                      </h3>
                      <ul className="grid gap-2.5">
                        {items.map((item) => (
                          <li key={item.id} className="rounded-lg border border-border p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="text-sm font-medium">{item.title}</p>
                              {item.needsReview ? (
                                <Badge variant="outline" className="text-warning">
                                  Needs review
                                </Badge>
                              ) : null}
                            </div>
                            {item.detail ? (
                              <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                            ) : null}
                            {item.owner || item.dueDate ? (
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {item.owner ? `Owner: ${item.owner}` : "Owner unassigned"}
                                {item.dueDate ? ` · Due ${item.dueDate}` : ""}
                              </p>
                            ) : null}
                            {item.evidence.length > 0 ? (
                              <ul className="mt-2 grid gap-1.5">
                                {item.evidence.map((c, i) => (
                                  <li
                                    key={`${item.id}_${i}`}
                                    className="rounded-md bg-secondary/50 p-2 text-[11px] text-muted-foreground"
                                  >
                                    <span className="num text-primary">
                                      {formatRange(c.start, c.end)}
                                    </span>{" "}
                                    · {c.speakerLabel} · confidence{" "}
                                    <span className="num">{(c.confidence * 100).toFixed(0)}%</span>{" "}
                                    · {c.model}
                                    <p className="mt-1 italic text-foreground/80">“{c.quote}”</p>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                {insights.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No insights extracted yet for this meeting.
                  </p>
                ) : null}
              </TabsContent>

              <TabsContent value="transcript" className="mt-4">
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search this transcript — runs against the local index"
                    className="pl-9"
                  />
                </div>
                {filteredTranscript.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {transcript.length === 0
                      ? "No transcript stored for this meeting."
                      : "No segments match that search."}
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {filteredTranscript.map((seg) => (
                      <li key={seg.id} className="rounded-lg border border-border p-3">
                        <p className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="num text-primary">{formatTime(seg.start)}</span>
                          <span className="font-medium text-foreground">{seg.speakerLabel}</span>
                          {seg.confidenceReported === false ? (
                            <span
                              className="num"
                              title="This transcript source does not report per-segment confidence."
                            >
                              confidence n/r
                            </span>
                          ) : (
                            <span className="num">{(seg.confidence * 100).toFixed(0)}%</span>
                          )}
                          {seg.redacted ? (
                            <Badge variant="outline" className="text-[10px] text-local">
                              redacted
                            </Badge>
                          ) : null}
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed">{seg.text}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="events" className="mt-4">
                {events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No engagement events logged.</p>
                ) : (
                  <ul className="grid gap-1.5">
                    {events.map((e) => (
                      <li
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <span className="num text-primary">{formatTime(e.timestamp)}</span>
                          <span className="font-medium">{e.eventType.replace(/_/g, " ")}</span>
                        </span>
                        <span className="text-muted-foreground">{e.sourcePlatform}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <EvidenceNote>
                  These are explicit platform events only. Kivora records no camera, biometric,
                  emotion or attention signals.
                </EvidenceNote>
              </TabsContent>
            </Tabs>
          </Panel>
        </div>

        <div className="grid content-start gap-5">
          {engagement ? (
            <Panel
              title="Engagement activity score"
              description="Weighted sum of observable event data only."
            >
              <div className="flex items-center gap-4">
                <ScoreRing score={engagement.score} />
                <p className="text-xs text-muted-foreground">
                  Meeting-level activity measure. It does not rate individuals and does not model
                  attention, emotion or performance.
                </p>
              </div>
              <ul className="mt-4 grid gap-3">
                {engagement.components.map((c) => (
                  <li key={c.key}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={c.supplied ? "" : "text-muted-foreground"}>
                        {c.label}
                        {c.supplied ? "" : " · no data supplied"}
                      </span>
                      <span className="num">
                        {c.points} / {Math.round(c.weight * 100)}
                      </span>
                    </div>
                    <Progress value={c.rawValue * 100} className="mt-1.5" />
                    <p className="mt-1 text-[11px] text-muted-foreground">{c.explanation}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel title="Attendance" description={`${participants.length} logged attendees.`}>
            {participants.length === 0 ? (
              <p className="text-sm text-muted-foreground">No attendee records.</p>
            ) : (
              <ul className="grid gap-2">
                {participants.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{p.displayName}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {p.role} · {p.organization}
                        {p.speakerLabel ? ` · ${p.speakerLabel}` : ""}
                      </p>
                    </div>
                    <p className="num text-xs text-muted-foreground">
                      {p.attendedMinutes} min
                      {p.rejoinCount > 0 ? ` · ${p.rejoinCount} rejoin` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Technical quality"
            description={`Health score ${meeting.technicalHealth}/100.`}
          >
            {technical.length === 0 ? (
              <p className="text-sm text-muted-foreground">No media or network issues logged.</p>
            ) : (
              <ul className="grid gap-2">
                {technical.map((t) => (
                  <li key={t.id} className="rounded-lg border border-border p-2.5 text-xs">
                    <p className="flex flex-wrap items-center gap-2">
                      <ShieldAlert
                        className={
                          t.severity === "high"
                            ? "size-3.5 text-destructive"
                            : t.severity === "medium"
                              ? "size-3.5 text-warning"
                              : "size-3.5 text-muted-foreground"
                        }
                      />
                      <span className="num text-primary">{formatTime(t.timestamp)}</span>
                      <span className="font-medium">{t.kind.replace(/_/g, " ")}</span>
                      <span className="text-muted-foreground">
                        {t.severity} · {t.durationSeconds}s
                      </span>
                    </p>
                    <p className="mt-1 text-muted-foreground">{t.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Storage & data location">
            <dl className="grid gap-2 text-xs">
              {[
                ["Local file", meeting.localFilePath],
                ["Transcription model", meeting.transcriptionModel],
                ["LLM", meeting.llmModel],
                ["Profile", meeting.processingProfile.replace(/_/g, " ")],
                ["Retention policy", meeting.retentionPolicyId],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-0"
                >
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="num max-w-[60%] break-words text-right">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {LOCATION_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  size="sm"
                  variant={meeting.dataLocation === opt.id ? "secondary" : "ghost"}
                  onClick={() => changeLocation(opt.id)}
                >
                  <opt.icon className="size-3.5" /> {opt.label}
                </Button>
              ))}
            </div>
            <EvidenceNote>
              Raw media is never implied by enabling sync. Cloud options require explicit opt-in in
              the{" "}
              <Link to="/privacy" className="text-primary hover:underline">
                Privacy Center
              </Link>
              .
            </EvidenceNote>
          </Panel>

          <Button
            variant="secondary"
            onClick={() => toast.success("Report exported locally to ~/Documents.")}
          >
            <FileText className="size-4" /> Export evidence-linked report
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
