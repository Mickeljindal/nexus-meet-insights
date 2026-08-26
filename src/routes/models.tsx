import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Boxes, Download, HardDrive, RefreshCw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import { EvidenceNote, PageHeader, Panel, Stat } from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { actions, useKivora } from "@/lib/kivora/store";
import { BACKEND_LABEL } from "@/lib/kivora/profiles";
import type { ModelInstallation } from "@/lib/kivora/types";

export const Route = createFileRoute("/models")({
  head: () => ({
    meta: [
      { title: "Local models — Kivora" },
      {
        name: "description",
        content:
          "Manage locally installed transcription, diarization, VAD, embedding and LLM models with sizes, licenses, checksums and supported backends.",
      },
      { property: "og:title", content: "Local model management" },
      {
        property: "og:description",
        content:
          "Every model runs on this device. Licenses and checksums are shown before install.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ModelsPage,
});

const TASKS: Array<{ id: ModelInstallation["task"] | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "transcription", label: "Transcription" },
  { id: "diarization", label: "Diarization" },
  { id: "vad", label: "Voice activity" },
  { id: "llm", label: "LLM" },
  { id: "embedding", label: "Embeddings" },
];

function ModelsPage() {
  const models = useKivora((s) => s.models);
  const hardware = useKivora((s) => s.hardware);
  const backend = useKivora((s) => s.backend);
  const [task, setTask] = useState<ModelInstallation["task"] | "all">("all");

  const installed = models.filter((m) => m.installed);
  const diskUsed = useMemo(() => installed.reduce((sum, m) => sum + m.sizeGb, 0), [installed]);
  const updates = models.filter((m) => m.installed && m.updateAvailable);
  const rows = task === "all" ? models : models.filter((m) => m.task === task);

  return (
    <AppShell>
      <PageHeader
        title="Local models"
        description="Models are downloaded once, verified by checksum, and then run entirely on this device."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Installed models"
          value={String(installed.length)}
          hint={`${models.length} available in the catalog`}
          icon={Boxes}
        />
        <Stat
          label="Disk used"
          value={`${diskUsed.toFixed(2)} GB`}
          hint="Stored in the local model cache"
          icon={HardDrive}
          tone="local"
        />
        <Stat
          label="Updates available"
          value={String(updates.length)}
          hint="Applied manually, never silently"
          icon={RefreshCw}
        />
        <Stat
          label="Active backend"
          value={backend === "cpu" ? "CPU" : "GPU"}
          hint={BACKEND_LABEL[backend]}
        />
      </div>

      <Panel className="mb-5">
        <div className="flex flex-wrap gap-1.5">
          {TASKS.map((t) => (
            <Button
              key={t.id}
              size="sm"
              variant={task === t.id ? "secondary" : "ghost"}
              onClick={() => setTask(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4">
        {rows.map((m) => {
          const compatible = m.backends.includes(backend);
          return (
            <div key={m.id} className="surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold">{m.name}</h3>
                    <Badge variant="secondary" className="text-[10px]">
                      {m.task}
                    </Badge>
                    {m.installed ? (
                      <Badge variant="outline" className="text-local">
                        installed
                      </Badge>
                    ) : null}
                    {m.updateAvailable && m.installed ? (
                      <Badge variant="outline" className="text-warning">
                        update available
                      </Badge>
                    ) : null}
                    {!compatible ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        not supported on {backend}
                      </Badge>
                    ) : null}
                  </div>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-[11px] text-muted-foreground sm:grid-cols-2">
                    {[
                      ["Provider", m.provider],
                      ["Size", `${m.sizeGb} GB${m.quantization ? ` · ${m.quantization}` : ""}`],
                      ["License", m.license],
                      ["Source", m.source],
                      ["Checksum", m.checksum],
                      ["Backends", m.backends.join(", ")],
                    ].map(([k, v]) => (
                      <div key={k} className="flex gap-1.5">
                        <dt className="shrink-0">{k}:</dt>
                        <dd className="num break-all text-foreground/80">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="flex gap-2">
                  {m.installed && m.updateAvailable ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toast.success(`${m.name} updated locally.`)}
                    >
                      <RefreshCw className="size-3.5" /> Update
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant={m.installed ? "ghost" : "default"}
                    disabled={!m.installed && !compatible}
                    onClick={() => {
                      actions.toggleModel(m.id);
                      toast.success(
                        m.installed
                          ? `${m.name} deleted from the local cache.`
                          : `${m.name} installed locally (${m.sizeGb} GB).`,
                      );
                    }}
                  >
                    {m.installed ? (
                      <>
                        <Trash2 className="size-3.5" /> Delete
                      </>
                    ) : (
                      <>
                        <Download className="size-3.5" /> Install
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <EvidenceNote>
        This device reports {hardware.estimatedLlmCapability} and{" "}
        {hardware.estimatedTranscriptionSpeed}. Models that exceed available VRAM automatically fall
        back to CPU rather than failing.
      </EvidenceNote>
    </AppShell>
  );
}
