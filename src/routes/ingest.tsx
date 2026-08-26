import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ClipboardPaste, Download, Puzzle, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/kivora/AppShell";
import { EvidenceNote, PageHeader, Panel } from "@/components/kivora/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { actions } from "@/lib/kivora/store";
import { parseLiveSessionJson, toKivoraMeeting } from "@/lib/kivora/live-import";

export const Route = createFileRoute("/ingest")({
  head: () => ({
    meta: [
      { title: "Import a live session — Kivora" },
      {
        name: "description",
        content:
          "Bring a Google Meet session captured by the Kivora browser extension into the app as an evidence-linked meeting report.",
      },
      { property: "og:title", content: "Import a live Google Meet session" },
      {
        property: "og:description",
        content: "Turn a live-captured session into a browsable meeting report.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IngestPage,
});

function IngestPage() {
  const navigate = useNavigate();
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [autoTried, setAutoTried] = useState(false);

  const load = useCallback(
    (text: string) => {
      const result = parseLiveSessionJson(text);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      const parsed = toKivoraMeeting(result.payload);
      const id = actions.ingestLiveSession(parsed);
      toast.success("Live session imported", {
        description: `${parsed.transcript.length} transcript segments and ${parsed.insights.length} insights.`,
      });
      void navigate({ to: "/meetings/$meetingId", params: { meetingId: id } });
      return true;
    },
    [navigate],
  );

  const readClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError("The clipboard is empty. Copy the session from the extension panel first.");
        return false;
      }
      setRaw(text);
      return load(text);
    } catch {
      setError(
        "The browser blocked clipboard access. Paste the session JSON into the box below instead.",
      );
      return false;
    }
  }, [load]);

  // The extension opens this page right after copying the session, so try the
  // clipboard once automatically. A blocked read is expected, not an error.
  useEffect(() => {
    if (autoTried) return;
    setAutoTried(true);
    void (async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text.trim().startsWith("{")) {
          const result = parseLiveSessionJson(text);
          if (result.ok) load(text);
          else setRaw(text);
        }
      } catch {
        /* requires a user gesture; the button below handles it */
      }
    })();
  }, [autoTried, load]);

  return (
    <AppShell>
      <PageHeader
        title="Import a live session"
        description="Sessions captured by the Kivora extension in a Google Meet tab become full meeting reports here."
      />

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Panel
          title="Session JSON"
          description="Copied from the extension panel's “Open in Kivora” button."
        >
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void readClipboard()}>
              <ClipboardPaste className="size-4" /> Read from clipboard
            </Button>
            <Button
              variant="secondary"
              disabled={raw.trim().length === 0}
              onClick={() => load(raw)}
            >
              <Download className="size-4" /> Import pasted JSON
            </Button>
          </div>

          <Textarea
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setError(null);
            }}
            placeholder='{"id":"live_...","meetingCode":"abc-defg-hij", ...}'
            className="num mt-3 min-h-[220px] text-[11px]"
          />

          {error ? (
            <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <EvidenceNote>
            <ShieldCheck className="mr-1 inline size-3.5 text-local" />
            This JSON is validated against the live-session schema before anything is stored. The
            import happens entirely in this browser tab.
          </EvidenceNote>
        </Panel>

        <Panel title="How to capture a session" description="One-time setup for the extension.">
          <ol className="grid gap-2.5 text-xs text-muted-foreground">
            {[
              "Run bun run build:extension to produce the dist-extension folder.",
              "Open chrome://extensions, turn on Developer mode, then choose Load unpacked and select dist-extension.",
              "Join a Google Meet call and turn on captions with the CC button — captions are the transcript source.",
              "Click the Kivora toolbar icon to open the side panel. Cues appear as people speak.",
              "Confirm or dismiss cues during the call, then press Open in Kivora to land back here.",
            ].map((step, i) => (
              <li key={step} className="flex gap-2">
                <span className="num mt-0.5 shrink-0 rounded bg-secondary px-1.5 text-[10px]">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <EvidenceNote>
            <Puzzle className="mr-1 inline size-3.5 text-primary" />
            Meet captions are transcribed by Google, so a caption-sourced session is not fully
            local. The imported report labels its transcription source so this is never ambiguous.
          </EvidenceNote>
        </Panel>
      </div>
    </AppShell>
  );
}
