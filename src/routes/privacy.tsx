import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Cloud, FileClock, ScrollText, ShieldCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import {
  DataLocationBadge,
  EvidenceNote,
  PageHeader,
  Panel,
  Stat,
} from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { actions, useKivora } from "@/lib/kivora/store";
import type { EngagementWeights } from "@/lib/kivora/types";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Center — Kivora" },
      {
        name: "description",
        content:
          "Local-only defaults, opt-in encrypted sync, PII redaction, retention policies, engagement scoring weights and a full local audit log.",
      },
      { property: "og:title", content: "Kivora Privacy Center" },
      {
        property: "og:description",
        content: "Nothing leaves the device unless you explicitly turn it on, per meeting.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrivacyPage,
});

const WEIGHT_LABELS: Array<{ key: keyof EngagementWeights; label: string; hint: string }> = [
  {
    key: "attendanceRetention",
    label: "Attendance retention",
    hint: "Share of possible attendee-minutes actually logged.",
  },
  {
    key: "explicitInteraction",
    label: "Explicit interaction",
    hint: "Chat, Q&A, polls, reactions, raised hands.",
  },
  {
    key: "resourceEngagement",
    label: "Resource / CTA engagement",
    hint: "Logged resource and CTA clicks.",
  },
  {
    key: "activeViewing",
    label: "Active-viewing signals",
    hint: "Only when an authorized platform supplies them.",
  },
  {
    key: "technicalQuality",
    label: "Technical-quality adjustment",
    hint: "Media and network issue penalty.",
  },
];

function PrivacyPage() {
  const privacy = useKivora((s) => s.privacy);
  const retention = useKivora((s) => s.retention);
  const audit = useKivora((s) => s.audit);
  const meetings = useKivora((s) => s.meetings);
  const weights = useKivora((s) => s.weights);

  const localOnly = meetings.filter((m) => m.dataLocation === "local_only").length;
  const synced = meetings.filter((m) => m.dataLocation !== "local_only").length;
  const weightTotal = Object.values(weights).reduce((a, b) => a + b, 0);

  return (
    <AppShell>
      <PageHeader
        title="Privacy Center"
        description="Kivora is local-first by default. Anything that would leave this device requires an explicit, per-meeting opt-in."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Local-only meetings"
          value={String(localOnly)}
          hint="Encrypted at rest on this device"
          icon={ShieldCheck}
          tone="local"
        />
        <Stat
          label="Meetings with sync on"
          value={String(synced)}
          hint="Derived insights only unless raw upload is approved"
          icon={Cloud}
        />
        <Stat
          label="Retention policies"
          value={String(retention.length)}
          hint="Auto-delete enforced locally"
          icon={FileClock}
        />
        <Stat
          label="Audit entries"
          value={String(audit.length)}
          hint="Stored locally, never uploaded"
          icon={ScrollText}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <div className="grid content-start gap-5">
          <Panel title="Data handling defaults">
            <div className="grid gap-3">
              <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <Label className="text-sm">Local-only by default</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    New meetings are stored on this device with no sync.
                  </span>
                </span>
                <Switch
                  checked={privacy.localOnlyDefault}
                  onCheckedChange={(v) => actions.setPrivacy({ localOnlyDefault: v })}
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <Label className="text-sm">On-device PII redaction by default</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Redacts configured identifiers before anything is written to disk.
                  </span>
                </span>
                <Switch
                  checked={privacy.piiRedactionDefault}
                  onCheckedChange={(v) => actions.setPrivacy({ piiRedactionDefault: v })}
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <Label className="text-sm">Encrypted sync of derived insights</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Client-side encrypted with a key you hold. Raw media is excluded.
                  </span>
                </span>
                <Switch
                  checked={privacy.cloudSyncEnabled}
                  onCheckedChange={(v) => {
                    actions.setPrivacy({ cloudSyncEnabled: v });
                    toast.success(
                      v ? "Encrypted sync enabled." : "Sync disabled. Raw upload also turned off.",
                    );
                  }}
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning/5 p-3">
                <span>
                  <Label className="text-sm">Allow raw recording upload</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Separate confirmation. Requires encrypted sync to be on first.
                  </span>
                </span>
                <Switch
                  checked={privacy.syncRawRecording}
                  disabled={!privacy.cloudSyncEnabled}
                  onCheckedChange={(v) => {
                    actions.setPrivacy({ syncRawRecording: v });
                    if (v)
                      toast.warning("Raw recording upload is now permitted for opted-in meetings.");
                  }}
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <Label className="text-sm">Anonymous crash + performance telemetry</Label>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    Off by default. Never includes meeting content or file paths.
                  </span>
                </span>
                <Switch
                  checked={privacy.telemetryEnabled}
                  onCheckedChange={(v) => actions.setPrivacy({ telemetryEnabled: v })}
                />
              </label>
            </div>

            {!privacy.cloudSyncEnabled ? (
              <EvidenceNote>
                <ShieldCheck className="mr-1 inline size-3.5 text-local" />
                Sync is off. Every transcript, insight and recording stays on this device.
              </EvidenceNote>
            ) : (
              <EvidenceNote>
                <AlertTriangle className="mr-1 inline size-3.5 text-warning" />
                Sync is on. Individual meetings still default to local only until you change their
                data location.
              </EvidenceNote>
            )}
          </Panel>

          <Panel
            title="Engagement scoring weights"
            description="The score measures logged activity. It never infers attention, emotion or individual performance."
          >
            <div className="grid gap-4">
              {WEIGHT_LABELS.map(({ key, label, hint }) => (
                <div key={key}>
                  <div className="flex items-center justify-between">
                    <Label>{label}</Label>
                    <span className="num text-xs text-muted-foreground">
                      {Math.round(weights[key] * 100)}%
                    </span>
                  </div>
                  <Slider
                    className="mt-2.5"
                    min={0}
                    max={100}
                    step={5}
                    value={[Math.round(weights[key] * 100)]}
                    onValueChange={([v]) =>
                      actions.setWeights({ [key]: (v ?? weights[key] * 100) / 100 })
                    }
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs">
              Total weight:{" "}
              <span
                className={
                  weightTotal > 1.001 || weightTotal < 0.999 ? "num text-warning" : "num text-local"
                }
              >
                {Math.round(weightTotal * 100)}%
              </span>
              {weightTotal > 1.001 || weightTotal < 0.999
                ? " — scores are still capped at 100, but weights no longer sum to 100%."
                : ""}
            </p>
          </Panel>
        </div>

        <div className="grid content-start gap-5">
          <Panel
            title="Retention policies"
            description="Enforced by the local agent, including while offline."
          >
            <ul className="grid gap-3">
              {retention.map((r) => (
                <li key={r.id} className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{r.name}</p>
                    {r.autoDelete ? (
                      <Badge variant="outline" className="text-local text-[10px]">
                        auto-delete
                      </Badge>
                    ) : null}
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                    {[
                      ["Recording", r.keepRecordingDays],
                      ["Transcript", r.keepTranscriptDays],
                      ["Insights", r.keepInsightsDays],
                    ].map(([k, v]) => (
                      <div key={k as string} className="rounded-md bg-secondary/50 py-1.5">
                        <dt className="text-[10px] text-muted-foreground">{k as string}</dt>
                        <dd className="num text-xs">{v as number}d</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="Per-meeting data location"
            description="Change any meeting from its own report page."
          >
            <ul className="grid gap-2">
              {meetings.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm">{m.title}</p>
                    <p className="num truncate text-[11px] text-muted-foreground">
                      {m.localFilePath}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <DataLocationBadge location={m.dataLocation} />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        actions.deleteMeetingData(m.id, "recording");
                        toast.success("Local recording deleted. Derived artifacts kept.");
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="Local audit log"
            description="Every privacy-relevant action, recorded on this device."
          >
            <ul className="grid gap-2">
              {audit.slice(0, 12).map((a) => (
                <li key={a.id} className="rounded-lg border border-border p-2.5 text-xs">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="num text-[11px] text-primary">
                      {new Date(a.at).toLocaleString()}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {a.action}
                    </Badge>
                  </p>
                  <p className="mt-1 font-medium">{a.target}</p>
                  <p className="mt-0.5 text-muted-foreground">{a.detail}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
