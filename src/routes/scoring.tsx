import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ArrowRight, CircleSlash, Scale, Sigma, SlidersHorizontal } from "lucide-react";
import {
  Card,
  CodeFigure,
  Eyebrow,
  MarketingShell,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingShell";
import { ScoreRing } from "@/components/kivora/primitives";
import { computeEngagementScore, DEFAULT_WEIGHTS } from "@/lib/kivora/engagement";
import type {
  EngagementWeights,
  Meeting,
  MeetingEvent,
  Participant,
  EventType,
} from "@/lib/kivora/types";

export const Route = createFileRoute("/scoring")({
  head: () => ({
    meta: [
      { title: "Engagement scoring methodology — Kivora" },
      {
        name: "description",
        content:
          "How Kivora's non-biometric engagement activity score is calculated: five weighted components, event-derived inputs, weight renormalization for unobservable signals, and a worked example.",
      },
      { property: "og:title", content: "Engagement scoring, defined narrowly" },
      {
        property: "og:description",
        content:
          "A meeting-level activity score built only from logged events. No attention, emotion or individual performance modelling.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Scoring,
});

/* ---------------------- a real, recomputed worked example ---------------- */

/**
 * The figures on this page are produced by the same computeEngagementScore used
 * in the product, so published numbers cannot drift away from the shipped
 * implementation.
 */
function useWorkedExample(weights: EngagementWeights) {
  return useMemo(() => {
    const meeting = {
      id: "example",
      title: "Sprint 42 review",
      kind: "internal",
      account: "Example",
      startedAt: new Date().toISOString(),
      durationMinutes: 30,
      sourcePlatform: "Google Meet (live)",
      localFilePath: "(live)",
      dataLocation: "local_only",
      processingProfile: "live_assist",
      transcriptionModel: "Google Meet live captions",
      llmModel: "rule-based local extractor",
      language: "auto",
      diarizationEnabled: true,
      piiRedaction: false,
      embeddingsIndexed: false,
      encryptedAtRest: false,
      retentionPolicyId: "ret_standard",
      tags: [],
      attendeeCount: 4,
      summary: "",
      technicalHealth: 100,
      processing: { state: "completed", stage: "report", progress: 1 },
    } satisfies Meeting;

    // Four attendees, 30-minute meeting => 120 possible attendee-minutes.
    // Logged: 30 + 30 + 28 + 14 = 102.
    const attended = [30, 30, 28, 14];
    const participants: Participant[] = attended.map((minutes, i) => ({
      id: `p${i}`,
      meetingId: meeting.id,
      displayName: `Attendee ${i + 1}`,
      role: "Attendee",
      organization: "—",
      joinedAt: 0,
      leftAt: minutes * 60,
      attendedMinutes: minutes,
      rejoinCount: i === 3 ? 1 : 0,
    }));

    // Seven explicit interactions across four attendees.
    const interactions: EventType[] = [
      "chat_sent",
      "chat_sent",
      "chat_sent",
      "chat_sent",
      "hand_raised",
      "reaction_sent",
      "reaction_sent",
    ];
    const events: MeetingEvent[] = interactions.map((eventType, i) => ({
      id: `e${i}`,
      meetingId: meeting.id,
      eventType,
      timestamp: i * 120,
      sourcePlatform: "Google Meet",
      metadata: {},
      createdAt: Date.now(),
    }));

    return computeEngagementScore({
      meeting,
      participants,
      events,
      technicalEvents: [],
      weights,
    });
  }, [weights]);
}

/** Mirrors liveWeights() from the extension: excluded components redistribute. */
function meetWeights(): EngagementWeights {
  const excluded: Array<keyof EngagementWeights> = ["resourceEngagement", "activeViewing"];
  const keys = Object.keys(DEFAULT_WEIGHTS) as Array<keyof EngagementWeights>;
  const keptTotal = keys
    .filter((k) => !excluded.includes(k))
    .reduce((sum, k) => sum + DEFAULT_WEIGHTS[k], 0);
  const out = {} as EngagementWeights;
  for (const k of keys) out[k] = excluded.includes(k) ? 0 : DEFAULT_WEIGHTS[k] / keptTotal;
  return out;
}

function Scoring() {
  return (
    <MarketingShell>
      <Intro />
      <Components />
      <Formula />
      <Renormalization />
      <WorkedExample />
      <Refusals />
      <Tuning />
    </MarketingShell>
  );
}

/* --------------------------------- intro -------------------------------- */

function Intro() {
  return (
    <Section className="py-16 lg:py-20">
      <Eyebrow>Methodology</Eyebrow>
      <h1 className="mt-2.5 max-w-3xl text-balance text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
        Engagement activity, defined narrowly enough to defend
      </h1>
      <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">
        Kivora produces one number per meeting, between 0 and 100. It describes how much observable
        activity was logged during the call. It is not a measure of attention, interest, sentiment,
        effort or anyone's performance, and it is never computed per person.
      </p>
      <p className="mt-3.5 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground">
        Everything below is recomputed on this page by the same function the product uses, so these
        figures cannot drift out of sync with the implementation.
      </p>
    </Section>
  );
}

/* ------------------------------- components ------------------------------ */

function Components() {
  const rows = [
    {
      key: "attendanceRetention" as const,
      title: "Attendance retention",
      input: "Logged attendee-minutes ÷ possible attendee-minutes",
      note: "Presence accumulated as closed intervals, so drop-and-rejoin does not inflate the total.",
    },
    {
      key: "explicitInteraction" as const,
      title: "Explicit interaction",
      input: "Chat, Q&A, polls, reactions and raised hands per attendee",
      note: "Three explicit interactions per attendee is treated as fully interactive; the ratio is clamped at 1.",
    },
    {
      key: "resourceEngagement" as const,
      title: "Resource / CTA engagement",
      input: "Logged resource and call-to-action clicks per attendee",
      note: "Requires a platform that reports link clicks. Not observable in a Google Meet tab.",
    },
    {
      key: "activeViewing" as const,
      title: "Active-viewing signals",
      input: "Player-reported active-viewing ratio",
      note: "Only ever populated when an authorized platform supplies it. Never inferred from a camera.",
    },
    {
      key: "technicalQuality" as const,
      title: "Technical-quality adjustment",
      input: "1 − penalty from media and network events",
      note: "Low 0.05, medium 0.12, high 0.25 per event. Prevents a broken connection reading as disengagement.",
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Inputs"
        title="Five components, every one traceable to a counted event."
        lede="Each component normalizes to a 0–1 ratio, then contributes its weighted share of the 100 points."
      />

      <div className="mt-10 overflow-hidden rounded-xl border border-border">
        <div className="hidden border-b border-border bg-secondary/40 px-5 py-2.5 md:grid md:grid-cols-[1.1fr_1.2fr_0.4fr]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Component
          </p>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Raw input
          </p>
          <p className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Weight
          </p>
        </div>
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li
              key={row.key}
              className="grid gap-2 px-5 py-4 md:grid-cols-[1.1fr_1.2fr_0.4fr] md:gap-4"
            >
              <div>
                <p className="text-[13px] font-medium">{row.title}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground md:hidden">
                  {row.input}
                </p>
              </div>
              <p className="hidden text-[12px] leading-relaxed text-muted-foreground md:block">
                {row.input}
              </p>
              <p className="num text-[12px] text-muted-foreground md:text-right">
                {Math.round(DEFAULT_WEIGHTS[row.key] * 100)}%
              </p>
              <p className="text-[12px] leading-relaxed text-muted-foreground md:col-span-3">
                {row.note}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

/* -------------------------------- formula ------------------------------- */

function Formula() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading
            eyebrow="The maths"
            title="Small enough to check on paper."
            lede="No hidden terms, no learned parameters, no model weights. If you disagree with the result, you can point at the component responsible."
          />
          <div className="mt-6 grid gap-3">
            {[
              [
                "Clamping",
                "Every ratio is clamped to 0–1 before weighting, so one very chatty attendee cannot push a component past its ceiling.",
              ],
              [
                "Rounding",
                "Component points round to one decimal; the total rounds to a whole number and is clamped to 0–100.",
              ],
              [
                "No cross-terms",
                "Components never multiply each other. A change in one moves the total by at most its own weight.",
              ],
            ].map(([t, b]) => (
              <div key={t} className="rounded-lg border border-border p-4">
                <p className="text-[13px] font-medium">{t}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{b}</p>
              </div>
            ))}
          </div>
        </div>

        <CodeFigure caption="The whole scoring rule.">{`score = round( Σ  clamp01(rawᵢ) · weightᵢ · 100 )

where

  retention   = Σ attendedMinutes
                ────────────────────────────
                attendees × durationMinutes

  interaction = (chat + qa + polls + reactions + hands)
                ──────────────────────────────────────
                attendees × 3

  resource    = resourceClicks
                ─────────────────
                attendees × 0.6

  viewing     = platform-supplied ratio, else 0

  quality     = 1 − Σ severityCost(event)
                    low .05 · med .12 · high .25`}</CodeFigure>
      </div>
    </Section>
  );
}

/* ---------------------------- renormalization ---------------------------- */

function Renormalization() {
  const meet = meetWeights();
  const rows = (Object.keys(DEFAULT_WEIGHTS) as Array<keyof EngagementWeights>).map((key) => ({
    key,
    base: DEFAULT_WEIGHTS[key],
    live: meet[key],
  }));

  const LABEL: Record<keyof EngagementWeights, string> = {
    attendanceRetention: "Attendance retention",
    explicitInteraction: "Explicit interaction",
    resourceEngagement: "Resource / CTA",
    activeViewing: "Active viewing",
    technicalQuality: "Technical quality",
  };

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="The important correction"
        title="An unobservable signal is excluded, not scored as zero."
        lede="This is the single most consequential decision in the whole methodology. A Google Meet tab cannot report resource clicks or active-viewing ratios at all. If those components simply contributed zero, every real Meet call would silently forfeit 35 of 100 points and the score would be worthless as a comparison."
      />

      <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <SlidersHorizontal className="size-5 text-primary" />
          <h3 className="mt-3.5 text-sm font-semibold">Weights in a Meet session</h3>
          <ul className="mt-4 grid gap-3">
            {rows.map((row) => (
              <li key={row.key}>
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className={row.live === 0 ? "text-muted-foreground line-through" : ""}>
                    {LABEL[row.key]}
                  </span>
                  <span className="num text-xs text-muted-foreground">
                    {Math.round(row.base * 100)}%<span className="mx-1.5 text-primary">→</span>
                    {Math.round(row.live * 100)}%
                  </span>
                </div>
                <div className="mt-1.5 flex gap-1">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-muted-foreground/40"
                      style={{ width: `${row.base * 100}%` }}
                    />
                  </div>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full bg-primary" style={{ width: `${row.live * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="num mt-4 text-[11px] text-muted-foreground">
            kept total = {Math.round(rows.reduce((s, r) => s + r.live, 0) * 100)}%
          </p>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <Scale className="size-5 text-local" />
            <h3 className="mt-3.5 text-sm font-semibold">What the user sees</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              The panel lists the excluded components by name underneath the score, with the note
              that remaining weights were renormalized. The score stays comparable between calls on
              the same platform, and the reason it is not comparable across platforms is stated
              rather than hidden.
            </p>
          </Card>
          <Card>
            <CircleSlash className="size-5 text-warning" />
            <h3 className="mt-3.5 text-sm font-semibold">The trade-off, stated plainly</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Renormalizing means a Meet score and a webinar score are not measuring the same blend.
              That is a real limitation. The alternative — pretending an unmeasured signal was
              measured at zero — is worse, because it looks like data.
            </p>
          </Card>
        </div>
      </div>
    </Section>
  );
}

/* ----------------------------- worked example ---------------------------- */

function WorkedExample() {
  const base = useWorkedExample(DEFAULT_WEIGHTS);
  const live = useWorkedExample(meetWeights());

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Worked example"
        title="A 30-minute call with four attendees."
        lede="Three attendees stayed for effectively the whole call, one joined late and rejoined once. Seven explicit interactions were logged and no technical issues occurred. Here is the arithmetic, computed live."
      />

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Attendees", "4"],
          ["Possible attendee-minutes", "120"],
          ["Logged attendee-minutes", "102"],
          ["Explicit interactions", "7"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border p-4">
            <p className="text-[11px] text-muted-foreground">{k}</p>
            <p className="num mt-1 text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <ExampleCard
          title="Scored with default weights"
          subtitle="As a webinar platform supplying every signal would report it."
          score={base.score}
          rows={base.components.map((c) => ({
            label: c.label,
            raw: c.rawValue,
            points: c.points,
            max: Math.round(c.weight * 100),
            supplied: c.supplied,
          }))}
          footnote="Resource clicks and active-viewing signals contribute 0 of their 35 points here, because this example logged none."
        />
        <ExampleCard
          title="Scored as a Google Meet session"
          subtitle="Unobservable components excluded and weights renormalized."
          score={live.score}
          highlight
          rows={live.components
            .filter((c) => c.weight > 0)
            .map((c) => ({
              label: c.label,
              raw: c.rawValue,
              points: c.points,
              max: Math.round(c.weight * 100),
              supplied: c.supplied,
            }))}
          footnote="The same meeting, honestly scored against what Meet can actually report."
        />
      </div>

      <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
        The gap between those two numbers is the entire argument for renormalization. Nothing about
        the meeting changed; only the set of signals the platform could report did. Publishing the
        left-hand number for a Meet call would misrepresent a perfectly healthy meeting as a
        mediocre one.
      </p>
    </Section>
  );
}

function ExampleCard({
  title,
  subtitle,
  score,
  rows,
  footnote,
  highlight,
}: {
  title: string;
  subtitle: string;
  score: number;
  rows: Array<{ label: string; raw: number; points: number; max: number; supplied: boolean }>;
  footnote: string;
  highlight?: boolean;
}) {
  return (
    <Card className={highlight ? "border-primary/40" : undefined}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{subtitle}</p>
        </div>
        <ScoreRing score={score} size={72} />
      </div>

      <ul className="mt-5 grid gap-2.5">
        {rows.map((row) => (
          <li key={row.label}>
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <span className={row.supplied ? "" : "text-muted-foreground"}>{row.label}</span>
              <span className="num text-muted-foreground">
                {(row.raw * 100).toFixed(0)}% × {row.max} ={" "}
                <span className="text-foreground">{row.points}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div
                className={row.supplied ? "h-full bg-primary" : "h-full bg-muted-foreground/40"}
                style={{ width: `${row.raw * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
        <Sigma className="mt-0.5 size-3.5 shrink-0 text-primary" />
        {footnote}
      </p>
    </Card>
  );
}

/* ------------------------------- refusals -------------------------------- */

function Refusals() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="surface p-6 lg:p-8">
        <Eyebrow>Out of scope by design</Eyebrow>
        <h2 className="mt-2.5 text-balance text-2xl font-semibold tracking-tight lg:text-3xl">
          What this score is not, and will not become.
        </h2>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {[
            [
              "Not an attention metric",
              "Nothing here observes gaze, posture, facial expression or whether a window had focus.",
            ],
            [
              "Not a sentiment metric",
              "No tone, voice-stress or emotion inference. Only counted events.",
            ],
            [
              "Not a person score",
              "The score is meeting-level. There is no per-attendee ranking, and adding one would break the model's premise.",
            ],
            [
              "Not a performance review input",
              "A quiet meeting is not a bad meeting. Interaction counts describe format, not effort.",
            ],
            [
              "Not biometric",
              "No template of a face, voice or body is created, stored or compared at any point.",
            ],
            [
              "Not cross-platform comparable",
              "Different platforms expose different signals. Comparing a Meet score with a webinar score compares two different blends.",
            ],
          ].map(([t, b]) => (
            <div key={t} className="flex gap-2.5 rounded-lg border border-border p-4">
              <CircleSlash className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div>
                <p className="text-[13px] font-medium">{t}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{b}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl text-[12px] leading-relaxed text-muted-foreground">
          Emotion-inference and biometric-categorisation systems in workplace contexts are subject
          to tightening restrictions in several jurisdictions. Kivora avoids that category entirely
          by construction rather than by configuration, but how you deploy any meeting tool —
          including notice and consent for participants — is your own compliance decision and worth
          proper advice.
        </p>
      </div>
    </Section>
  );
}

/* -------------------------------- tuning -------------------------------- */

function Tuning() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <SectionHeading
          eyebrow="Yours to change"
          title="The weights are a starting point, not a verdict."
          lede="Every component weight is adjustable in the Privacy Center, and the score recomputes immediately across all your meetings. A training team that cares about Q&A volume and a sales team that cares about retention should not be forced to share one definition."
        />
        <Link
          to="/privacy"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm transition-colors hover:bg-secondary/60"
        >
          Adjust the weights <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </Section>
  );
}
