import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCheck,
  CircleStop,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { ScoreRing } from "@/components/kivora/primitives";
import { formatTime } from "@/lib/kivora/engagement";
import { cn } from "@/lib/utils";
import {
  attendedMsAt,
  scoreLiveSession,
  UNOBSERVABLE_IN_MEET,
  type Cue,
  type LiveSession,
} from "../lib/live-session";
import { CUE_LABEL } from "../lib/extract";
import { useLiveSession } from "./use-live-session";

const APP_ORIGIN = "http://localhost:8080";

type Tab = "cues" | "transcript" | "people";

export function Panel() {
  const api = useLiveSession();
  const [tab, setTab] = useState<Tab>("cues");

  if (api.noMeet || !api.session) {
    return <EmptyState connected={api.connected} />;
  }

  const session = api.session;

  return (
    <div className="app-gradient flex h-full flex-col text-foreground">
      <Header session={session} api={api} />
      <CaptureBanner session={session} />

      <div className="flex shrink-0 gap-1 border-b border-border px-3 py-2">
        {(
          [
            ["cues", `Cues ${session.cues.filter((c) => !c.dismissed).length}`],
            ["transcript", `Transcript ${session.segments.length}`],
            ["people", `People ${session.participants.length}`],
          ] as Array<[Tab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-md px-2.5 py-1 text-[11px] transition-colors",
              tab === id
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {tab === "cues" ? <CueList session={session} api={api} /> : null}
        {tab === "transcript" ? <TranscriptList session={session} /> : null}
        {tab === "people" ? <PeopleList session={session} nowMs={api.nowMs} /> : null}
      </div>

      <Footer session={session} api={api} />
    </div>
  );
}

/* ------------------------------- sections ------------------------------- */

function EmptyState({ connected }: { connected: boolean }) {
  return (
    <div className="app-gradient grid h-full place-items-center px-6 text-center text-foreground">
      <div>
        <ShieldCheck className="mx-auto size-7 text-local" />
        <p className="mt-3 text-sm font-medium">No active Google Meet</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Open or join a meeting at meet.google.com and this panel attaches automatically. It reads
          the meeting's own captions locally — no camera, no recording, nothing uploaded.
        </p>
        <p className="mt-3 text-[11px] text-muted-foreground">
          {connected ? "Connected to the local agent." : "Reconnecting to the local agent…"}
        </p>
      </div>
    </div>
  );
}

function Header({
  session,
  api,
}: {
  session: LiveSession;
  api: ReturnType<typeof useLiveSession>;
}) {
  const elapsed = Math.max(0, Math.round((api.nowMs - session.startedAtMs) / 1000));
  const score = useMemo(() => scoreLiveSession(session, api.nowMs), [session, api.nowMs]);
  const excluded = score.components.filter((c) => UNOBSERVABLE_IN_MEET.includes(c.key));

  return (
    <header className="shrink-0 border-b border-border px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{session.title}</p>
          <p className="num mt-0.5 text-[11px] text-muted-foreground">
            {session.meetingCode} · {formatTime(elapsed)}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
            session.status === "recording"
              ? "bg-local/12 text-local ring-local/30"
              : session.status === "paused"
                ? "bg-warning/12 text-warning ring-warning/30"
                : "bg-secondary text-muted-foreground ring-border",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              session.status === "recording"
                ? "bg-local"
                : session.status === "paused"
                  ? "bg-warning"
                  : "bg-muted-foreground",
            )}
          />
          {session.status}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <ScoreRing score={score.score} size={72} />
        <ul className="grid min-w-0 flex-1 gap-1">
          {score.components
            .filter((c) => c.weight > 0)
            .map((c) => (
              <li key={c.key} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-muted-foreground">{c.label}</span>
                <span className="num shrink-0">
                  {c.points}/{Math.round(c.weight * 100)}
                </span>
              </li>
            ))}
        </ul>
      </div>
      {excluded.length > 0 ? (
        <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
          Excluded, not observable in Meet: {excluded.map((c) => c.label).join(", ")}. Remaining
          weights were renormalized to 100.
        </p>
      ) : null}
    </header>
  );
}

/**
 * Captions are the transcript source, so a disabled caption track is the single
 * most common reason the panel looks broken. Say so explicitly.
 */
function CaptureBanner({ session }: { session: LiveSession }) {
  const c = session.capabilities;
  if (!c.captionsEnabled) {
    return (
      <div className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-2">
        <p className="flex items-start gap-2 text-[11px] leading-snug text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Captions are off, so there is no transcript to read. Turn on captions in Meet (CC
            button) and cues will start appearing.
          </span>
        </p>
      </div>
    );
  }

  const missing: string[] = [];
  if (!c.rosterObservable) missing.push("roster");
  if (!c.chatObservable) missing.push("chat");
  if (!c.handRaiseObservable) missing.push("hand raises");

  return (
    <div className="shrink-0 border-b border-border bg-secondary/40 px-3 py-2">
      <p className="text-[10px] leading-snug text-muted-foreground">
        Transcript source:{" "}
        <span className="text-warning">Google Meet captions (transcribed by Google)</span>. Cue
        extraction and scoring run locally in this browser.
        {missing.length > 0 ? ` Not currently visible: ${missing.join(", ")}.` : ""}
      </p>
    </div>
  );
}

function CueList({
  session,
  api,
}: {
  session: LiveSession;
  api: ReturnType<typeof useLiveSession>;
}) {
  const cues = session.cues
    .filter((c) => !c.dismissed)
    .slice()
    .reverse();
  if (cues.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No cues yet. Questions, action items, decisions, risks and topic shifts appear here as
        people speak.
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {cues.map((cue) => (
        <li
          key={cue.id}
          className={cn(
            "rounded-lg border p-2.5",
            cue.confirmed ? "border-local/40 bg-local/5" : "border-border",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {CUE_LABEL[cue.kind]}
            </span>
            <span className="num text-[10px] text-muted-foreground">
              {Math.round(cue.confidence * 100)}%
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed">{cue.title}</p>
          {cue.owner || cue.dueDate ? (
            <p className="mt-1 text-[10px] text-muted-foreground">
              {cue.owner ? `Owner: ${cue.owner}` : "Owner unassigned"}
              {cue.dueDate ? ` · Due ${cue.dueDate}` : ""}
            </p>
          ) : null}
          <p className="num mt-1 text-[10px] text-primary">
            {formatTime(cue.evidence.atMs / 1000)} · {cue.evidence.speaker}
          </p>
          <div className="mt-2 flex gap-1.5">
            <button
              onClick={() => api.setCue(cue.id, { confirmed: !cue.confirmed })}
              className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-[10px] hover:bg-secondary/70"
            >
              <CheckCheck className="size-3" />
              {cue.confirmed ? "Confirmed" : "Confirm"}
            </button>
            <button
              onClick={() => api.setCue(cue.id, { dismissed: true })}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] text-muted-foreground hover:bg-secondary/60"
            >
              <X className="size-3" /> Dismiss
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function TranscriptList({ session }: { session: LiveSession }) {
  const segments = session.segments.slice().reverse();
  if (segments.length === 0) {
    return <p className="text-xs text-muted-foreground">Waiting for captions…</p>;
  }
  return (
    <ul className="grid gap-2">
      {segments.map((s) => (
        <li key={s.id} className="rounded-lg border border-border p-2.5">
          <p className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="num text-primary">{formatTime(s.startMs / 1000)}</span>
            <span className="truncate font-medium text-foreground">{s.speaker}</span>
            {!s.final ? <span className="text-warning">live</span> : null}
          </p>
          <p className="mt-1 text-xs leading-relaxed">{s.text}</p>
        </li>
      ))}
    </ul>
  );
}

function PeopleList({ session, nowMs }: { session: LiveSession; nowMs: number }) {
  if (session.participants.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No participant tiles visible yet. Meet only exposes people who are rendered on screen, so
        this can undercount in large calls.
      </p>
    );
  }
  return (
    <ul className="grid gap-1.5">
      {session.participants.map((p) => (
        <li
          key={p.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-border p-2"
        >
          <span className="min-w-0">
            <span className="block truncate text-xs">{p.name}</span>
            <span className="text-[10px] text-muted-foreground">
              {p.present ? "present" : "left"}
              {p.rejoinCount > 0 ? ` · ${p.rejoinCount} rejoin` : ""}
            </span>
          </span>
          <span className="num shrink-0 text-[10px] text-muted-foreground">
            {Math.round(attendedMsAt(p, nowMs) / 60_000)}m
          </span>
        </li>
      ))}
    </ul>
  );
}

function Footer({
  session,
  api,
}: {
  session: LiveSession;
  api: ReturnType<typeof useLiveSession>;
}) {
  async function openInApp() {
    api.exportSession();
    try {
      await navigator.clipboard.writeText(JSON.stringify(session));
    } catch {
      /* clipboard blocked; the ingest page also accepts a manual paste */
    }
    await chrome.tabs.create({ url: `${APP_ORIGIN}/ingest` });
  }

  return (
    <footer className="shrink-0 border-t border-border px-3 py-2">
      <div className="flex flex-wrap gap-1.5">
        {session.status === "recording" ? (
          <FooterButton onClick={api.pause} icon={Pause} label="Pause" />
        ) : session.status === "paused" ? (
          <FooterButton onClick={api.resume} icon={Play} label="Resume" />
        ) : null}
        {session.status !== "ended" ? (
          <FooterButton onClick={api.end} icon={CircleStop} label="End" />
        ) : (
          <FooterButton onClick={api.reset} icon={RotateCcw} label="New" />
        )}
        <FooterButton onClick={openInApp} icon={ExternalLink} label="Open in Kivora" primary />
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">
        Nothing is uploaded by this extension. Data stays in browser storage until you export it.
      </p>
    </footer>
  );
}

function FooterButton({
  onClick,
  icon: Icon,
  label,
  primary,
}: {
  onClick: () => void;
  icon: typeof Pause;
  label: string;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors",
        primary
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "bg-secondary hover:bg-secondary/70",
      )}
    >
      <Icon className="size-3" /> {label}
    </button>
  );
}

export type { Cue };
