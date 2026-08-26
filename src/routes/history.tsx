import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Brain, ShieldCheck, Trash2, Video } from "lucide-react";
import { MarketingShell, Section, Eyebrow, Card } from "@/components/marketing/MarketingShell";
import { cn } from "@/lib/utils";
import { MEETING_TYPES } from "@/lib/kivora/meeting-types";
import { PaywallGate } from "@/components/kivora/PaywallGate";
import {
  clearAllSessions,
  deleteSession,
  getCalibration,
  useSessions,
  type Outcome,
} from "@/lib/kivora/sessions-store";
import { Sparkline } from "./studio";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Your history & learning — Kivora" },
      {
        name: "description",
        content:
          "Every session you've recorded, how the early read is calibrating to your own patterns per meeting type, and the outcomes you've logged. Stored only on your device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: History,
});

const OUTCOME_META: Record<Outcome, { label: string; cls: string }> = {
  fruitful: { label: "Fruitful", cls: "text-local" },
  mixed: { label: "Mixed", cls: "text-warning" },
  not: { label: "Not worth it", cls: "text-destructive" },
};

function History() {
  const sessions = useSessions();

  const perType = useMemo(
    () =>
      MEETING_TYPES.map((t) => ({ type: t, cal: getCalibration(t.id) })).filter(
        (x) => x.cal.total > 0,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessions],
  );

  const labeled = sessions.filter((s) => s.feedback).length;

  return (
    <MarketingShell>
      <Section className="py-12 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Your history & learning</Eyebrow>
            <h1 className="mt-2.5 text-balance text-3xl font-semibold tracking-tight lg:text-4xl">
              What Kivora has learned about you.
            </h1>
            <p className="mt-3.5 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground">
              This is your data, and only yours — it lives in this browser and has never been
              uploaded. As you log outcomes, the early read stops using a generic threshold and
              starts using the line between your own good and poor conversations.
            </p>
          </div>
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Video className="size-4" /> New session
          </Link>
        </div>

        {sessions.length === 0 ? (
          <Card className="mt-8 text-center">
            <Brain className="mx-auto size-7 text-primary" />
            <p className="mt-3 text-sm font-medium">Nothing recorded yet</p>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Run a session in the studio and leave feedback afterwards. After a few, this page
              shows how the early read is calibrating to you.
            </p>
            <Link
              to="/studio"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Video className="size-4" /> Start your first session
            </Link>
          </Card>
        ) : (
          <>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <SummaryStat label="Sessions" value={String(sessions.length)} />
              <SummaryStat label="Outcomes logged" value={String(labeled)} />
              <SummaryStat
                label="Types calibrated"
                value={String(perType.filter((x) => x.cal.learned).length)}
              />
            </div>

            <h2 className="mt-10 text-sm font-semibold">Calibration by meeting type</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              A type is "calibrated" once you've logged at least two fruitful and two not-worth-it
              outcomes, so the threshold reflects your reality rather than a default.
            </p>

            <PaywallGate
              className="mt-4"
              title="Personal calibration is a Pro feature"
              blurb="Unlock the learning loop — Kivora tunes the early read to your own patterns per meeting type as you log outcomes."
            >
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {perType.map(({ type, cal }) => (
                  <Card key={type.id}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{type.label}</p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
                          cal.learned
                            ? "bg-local/12 text-local ring-local/30"
                            : "bg-secondary text-muted-foreground ring-border",
                        )}
                      >
                        {cal.learned ? "calibrated" : "learning"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {cal.total} sessions · {cal.labeled} labelled
                    </p>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <MiniStat
                        label="Fruitful avg"
                        value={cal.fruitfulMean !== null ? Math.round(cal.fruitfulMean * 100) : "—"}
                        tone="text-local"
                      />
                      <MiniStat
                        label="Threshold"
                        value={Math.round(cal.threshold * 100)}
                        tone="text-primary"
                      />
                      <MiniStat
                        label="Not avg"
                        value={cal.notMean !== null ? Math.round(cal.notMean * 100) : "—"}
                        tone="text-destructive"
                      />
                    </div>

                    {!cal.learned ? (
                      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                        Log {cal.fruitfulMean === null ? "some fruitful" : "more"} and some
                        not-worth-it outcomes to sharpen this.
                      </p>
                    ) : (
                      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                        Meetings above {Math.round(cal.threshold * 100)} tend to go well for you
                        here.
                      </p>
                    )}
                  </Card>
                ))}
              </div>
            </PaywallGate>

            <div className="mt-10 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent sessions</h2>
              <button
                onClick={() => {
                  if (
                    confirm("Delete all recorded sessions from this device? This cannot be undone.")
                  ) {
                    clearAllSessions();
                  }
                }}
                className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" /> Clear all
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-border">
              <ul className="divide-y divide-border">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="grid gap-3 p-4 lg:grid-cols-[1fr_auto_auto_auto] lg:items-center lg:gap-6"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13px] font-medium">{s.typeLabel}</p>
                        <span className="num text-[10px] text-muted-foreground">
                          {new Date(s.startedAtIso).toLocaleString()}
                        </span>
                      </div>
                      <p className="num mt-0.5 text-[11px] text-muted-foreground">
                        {fmt(s.durationSec)} · early {Math.round(s.earlyReadAvg * 100)} ·{" "}
                        {s.earlyTrend}
                      </p>
                    </div>
                    <div className="w-28 text-primary">
                      <Sparkline values={s.samples.map((x) => x.early)} />
                    </div>
                    <div className="text-[12px]">
                      {s.feedback ? (
                        <span className={OUTCOME_META[s.feedback.outcome].cls}>
                          {OUTCOME_META[s.feedback.outcome].label} · {s.feedback.rating}★
                        </span>
                      ) : (
                        <span className="text-muted-foreground">no outcome</span>
                      )}
                    </div>
                    <button
                      onClick={() => deleteSession(s.id)}
                      aria-label="Delete session"
                      className="justify-self-end text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <p className="mt-8 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-local" />
          Everything on this page is stored in your browser's local storage. Clearing your browser
          data removes it. Kivora has no server copy.
        </p>
      </Section>
    </MarketingShell>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface p-5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="num mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string | number; tone: string }) {
  return (
    <div className="rounded-md bg-secondary/50 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={cn("num mt-0.5 text-sm font-semibold", tone)}>{value}</p>
    </div>
  );
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
