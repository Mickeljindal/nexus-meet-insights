import { createFileRoute } from "@tanstack/react-router";
import { Cpu, Gauge, HardDrive, MemoryStick, Zap } from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import { EvidenceNote, PageHeader, Panel, Stat } from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { actions, PIPELINE_STAGES, useKivora } from "@/lib/kivora/store";
import { BACKEND_LABEL, PROFILES } from "@/lib/kivora/profiles";

export const Route = createFileRoute("/device")({
  head: () => ({
    meta: [
      { title: "Device & performance — Kivora" },
      {
        name: "description",
        content:
          "Detected hardware, inference backend selection, CPU/GPU/RAM caps, battery and thermal awareness, and the local processing queue.",
      },
      { property: "og:title", content: "Device & performance controls" },
      {
        property: "og:description",
        content: "Cap how much of your machine local inference is allowed to use.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DevicePage,
});

function DevicePage() {
  const hardware = useKivora((s) => s.hardware);
  const backend = useKivora((s) => s.backend);
  const limits = useKivora((s) => s.limits);
  const resource = useKivora((s) => s.resource);
  const jobs = useKivora((s) => s.jobs);
  const activeProfile = useKivora((s) => s.activeProfile);

  return (
    <AppShell>
      <PageHeader
        title="Device & performance"
        description="Kivora detects what this machine can do, then stays inside the limits you set here."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="CPU in use"
          value={`${resource.cpu}%`}
          hint={`${limits.cpuThreads} of ${limits.maxCpuThreads} threads allowed`}
          icon={Cpu}
        />
        <Stat
          label="GPU in use"
          value={`${resource.gpu}%`}
          hint={`Capped at ${limits.gpuUtilizationLimit}%`}
          icon={Zap}
          tone="primary"
        />
        <Stat
          label="RAM in use"
          value={`${resource.ramGb.toFixed(1)} GB`}
          hint={`Cap ${limits.ramCapGb} GB of ${hardware.ramTotalGb} GB`}
          icon={MemoryStick}
        />
        <Stat
          label="Inference latency"
          value={resource.latencyMs ? `${resource.latencyMs} ms` : "idle"}
          hint={BACKEND_LABEL[backend]}
          icon={Gauge}
          tone="local"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <div className="grid content-start gap-5">
          <Panel
            title="Detected hardware"
            description={`Detection source: ${hardware.detectionSource}.`}
          >
            <dl className="grid gap-2 text-sm">
              {[
                ["Device", hardware.deviceName],
                ["OS", hardware.os],
                ["CPU", `${hardware.cpuModel} · ${hardware.cpuCores} cores`],
                ["GPU", `${hardware.gpuModel} · ${hardware.vramGb} GB`],
                ["RAM", `${hardware.ramAvailableGb} of ${hardware.ramTotalGb} GB free`],
                ["Transcription speed", hardware.estimatedTranscriptionSpeed],
                ["LLM capability", hardware.estimatedLlmCapability],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-0"
                >
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="num max-w-[62%] text-right text-xs">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel
            title="Inference backend"
            description="Highest-priority available backend is picked automatically; CPU is always a valid fallback."
          >
            <div className="grid gap-2">
              {hardware.availableBackends.map((b) => (
                <button
                  key={b}
                  onClick={() => {
                    actions.setBackend(b);
                    toast.success(`Backend set to ${BACKEND_LABEL[b]}.`);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                    backend === b
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <span>{BACKEND_LABEL[b]}</span>
                  {backend === b ? (
                    <Badge variant="outline" className="text-primary">
                      active
                    </Badge>
                  ) : null}
                </button>
              ))}
            </div>
          </Panel>

          <Panel
            title="Processing profile"
            description="Applied to new jobs. Existing jobs keep the profile they started with."
          >
            <div className="grid gap-2">
              {PROFILES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    actions.setProfile(p.id);
                    toast.success(`Profile set to ${p.name}.`);
                  }}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    activeProfile === p.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{p.name}</span>
                    {p.recommended ? (
                      <Badge variant="secondary" className="text-[10px]">
                        recommended
                      </Badge>
                    ) : null}
                    {p.requiresApproval ? (
                      <Badge variant="outline" className="text-[10px] text-warning">
                        opt-in
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{p.tagline}</p>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <div className="grid content-start gap-5">
          <Panel title="Resource caps" description="Local inference never exceeds these limits.">
            <div className="grid gap-5">
              <div>
                <div className="flex items-center justify-between">
                  <Label>CPU threads</Label>
                  <span className="num text-xs text-muted-foreground">
                    {limits.cpuThreads} / {limits.maxCpuThreads}
                  </span>
                </div>
                <Slider
                  className="mt-2.5"
                  min={1}
                  max={limits.maxCpuThreads}
                  step={1}
                  value={[limits.cpuThreads]}
                  onValueChange={([v]) => actions.setLimits({ cpuThreads: v ?? limits.cpuThreads })}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>GPU utilization limit</Label>
                  <span className="num text-xs text-muted-foreground">
                    {limits.gpuUtilizationLimit}%
                  </span>
                </div>
                <Slider
                  className="mt-2.5"
                  min={10}
                  max={100}
                  step={5}
                  value={[limits.gpuUtilizationLimit]}
                  onValueChange={([v]) =>
                    actions.setLimits({ gpuUtilizationLimit: v ?? limits.gpuUtilizationLimit })
                  }
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>RAM cap</Label>
                  <span className="num text-xs text-muted-foreground">
                    {limits.ramCapGb} of {hardware.ramTotalGb} GB
                  </span>
                </div>
                <Slider
                  className="mt-2.5"
                  min={4}
                  max={hardware.ramTotalGb}
                  step={1}
                  value={[limits.ramCapGb]}
                  onValueChange={([v]) => actions.setLimits({ ramCapGb: v ?? limits.ramCapGb })}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>Disk safety margin</Label>
                  <span className="num text-xs text-muted-foreground">
                    {limits.diskSafetyGb} GB
                  </span>
                </div>
                <Slider
                  className="mt-2.5"
                  min={5}
                  max={100}
                  step={5}
                  value={[limits.diskSafetyGb]}
                  onValueChange={([v]) =>
                    actions.setLimits({ diskSafetyGb: v ?? limits.diskSafetyGb })
                  }
                />
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              {[
                [
                  "Pause heavy inference on battery",
                  limits.batteryPause,
                  (v: boolean) => actions.setLimits({ batteryPause: v }),
                  "Jobs resume automatically when power is connected.",
                ],
                [
                  "Thermal-aware throttling",
                  limits.thermalAware,
                  (v: boolean) => actions.setLimits({ thermalAware: v }),
                  "Steps down model size before the machine gets hot.",
                ],
                [
                  "Process only while idle",
                  limits.idleOnly,
                  (v: boolean) => actions.setLimits({ idleOnly: v }),
                  "Background jobs wait until you stop using the machine.",
                ],
                [
                  "Overnight schedule window",
                  limits.scheduleWindow.enabled,
                  (v: boolean) =>
                    actions.setLimits({ scheduleWindow: { ...limits.scheduleWindow, enabled: v } }),
                  `Runs between ${limits.scheduleWindow.start} and ${limits.scheduleWindow.end}.`,
                ],
              ].map(([label, value, setter, hint]) => (
                <label
                  key={label as string}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <span>
                    <span className="block text-sm">{label as string}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {hint as string}
                    </span>
                  </span>
                  <Switch
                    checked={value as boolean}
                    onCheckedChange={setter as (b: boolean) => void}
                  />
                </label>
              ))}
            </div>
          </Panel>

          <Panel
            title="Local processing queue"
            description="Completed stages are never re-run after a pause or restart."
          >
            {jobs.length === 0 ? (
              <p className="text-sm text-muted-foreground">The queue is empty.</p>
            ) : (
              <ul className="grid gap-3">
                {jobs.map((job) => (
                  <li key={job.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium">{job.meetingTitle}</p>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {job.state} · {job.priority.replace("_", " ")}
                      </Badge>
                    </div>
                    <Progress value={job.progress * 100} className="mt-2.5" />
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {job.message} · {job.completedStages.length} of {PIPELINE_STAGES.length}{" "}
                      stages
                    </p>
                    {job.state === "running" || job.state === "paused" ? (
                      <div className="mt-2.5 flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            actions.setJobState(
                              job.id,
                              job.state === "running" ? "paused" : "running",
                            )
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
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <EvidenceNote>
              <HardDrive className="mr-1 inline size-3.5 text-local" />
              Pipeline stages: {PIPELINE_STAGES.map((s) => s.stage.replace("_", " ")).join(" → ")}.
            </EvidenceNote>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
