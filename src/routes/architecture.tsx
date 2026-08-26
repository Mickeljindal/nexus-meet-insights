import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Cloud,
  Database,
  FileClock,
  HardDrive,
  Lock,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import {
  Card,
  CodeFigure,
  Eyebrow,
  MarketingShell,
  MaturityPill,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingShell";
import { DATA_LOCATION_LABEL } from "@/lib/kivora/profiles";
import { seedRetention } from "@/lib/kivora/seed";

export const Route = createFileRoute("/architecture")({
  head: () => ({
    meta: [
      { title: "Data architecture — Kivora" },
      {
        name: "description",
        content:
          "Where Kivora's data lives, what crosses a network boundary and when, how the three data-location states work, and which guarantees are enforced today versus displayed.",
      },
      { property: "og:title", content: "Kivora data architecture" },
      {
        property: "og:description",
        content:
          "Three data-location states, per-meeting opt-in, retention policies and a local audit log — with an honest split between enforced and simulated.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Architecture,
});

function Architecture() {
  return (
    <MarketingShell>
      <Intro />
      <Boundaries />
      <DataLocations />
      <Retention />
      <Audit />
      <EnforcementGap />
      <Closing />
    </MarketingShell>
  );
}

function Intro() {
  return (
    <Section className="py-16 lg:py-20">
      <Eyebrow>Data architecture</Eyebrow>
      <h1 className="mt-2.5 max-w-3xl text-balance text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
        Where your meeting data sits, precisely
      </h1>
      <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">
        Privacy claims are only meaningful at the level of specific boundaries. This page lists
        every place data comes to rest, every point at which something could cross a network, and
        which of those controls are actually enforced in code today.
      </p>
    </Section>
  );
}

/* ------------------------------ boundaries ------------------------------- */

function Boundaries() {
  const rows = [
    {
      what: "Meeting audio and video",
      where: "Never touched",
      detail:
        "The extension does not request microphone, camera or tab-audio access, and no bot joins the call. There is no media stream to leak.",
      tone: "local" as const,
    },
    {
      what: "Caption text",
      where: "Google, then your browser",
      detail:
        "Meet's captions are produced by Google's cloud speech recognition before Kivora ever sees them. Kivora reads the rendered result from the page.",
      tone: "warning" as const,
    },
    {
      what: "Transcript, cues, roster, events",
      where: "Browser storage only",
      detail:
        "Held in chrome.storage.session while the call runs, and chrome.storage.local once exported. No server receives them.",
      tone: "local" as const,
    },
    {
      what: "Session export",
      where: "Your clipboard",
      detail:
        "The hand-off to the app goes through the clipboard and a local page. It does not traverse a network at all.",
      tone: "local" as const,
    },
    {
      what: "Telemetry and analytics",
      where: "Off",
      detail:
        "No usage reporting, no crash pings, no account. The extension requests no host permissions beyond meet.google.com.",
      tone: "local" as const,
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Boundaries"
        title="What crosses a network, and what does not."
        lede="One row here is amber, and it is the one that matters most."
      />

      <div className="mt-10 overflow-hidden rounded-xl border border-border">
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.what} className="grid gap-2 p-5 lg:grid-cols-[0.9fr_0.7fr_1.4fr] lg:gap-6">
              <p className="text-[13px] font-medium">{row.what}</p>
              <p
                className={`num text-[12px] ${
                  row.tone === "warning" ? "text-warning" : "text-local"
                }`}
              >
                {row.where}
              </p>
              <p className="text-[13px] leading-relaxed text-muted-foreground">{row.detail}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 rounded-xl border border-warning/30 bg-warning/8 p-5">
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-medium">Read the amber row carefully.</span> Because Kivora
            sources transcript text from Meet's caption track, the speech recognition happened on
            Google's infrastructure. If your requirement is that spoken content never reaches a
            third party, caption-sourced capture does not meet it, and no amount of local
            post-processing changes that. The on-device transcription path that would fix this is on
            the roadmap and clearly marked as unbuilt.
          </span>
        </p>
      </div>
    </Section>
  );
}

/* ----------------------------- data locations ---------------------------- */

function DataLocations() {
  const states = [
    {
      id: "local_only" as const,
      icon: HardDrive,
      tone: "text-local",
      ring: "border-local/30",
      what: "Everything stays on this device. The default for every new meeting.",
      rule: "No network egress of any kind.",
    },
    {
      id: "encrypted_sync" as const,
      icon: Lock,
      tone: "text-primary",
      ring: "border-primary/30",
      what: "Derived insights only — summary, cues, events. Raw media is excluded by construction.",
      rule: "Requires workspace sync to be enabled first.",
    },
    {
      id: "cloud_recording" as const,
      icon: Cloud,
      tone: "text-warning",
      ring: "border-warning/30",
      what: "The recording itself may leave the device.",
      rule: "Requires a second, separate confirmation. Enabling sync never implies this.",
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Data location"
        title="Three states, set per meeting, never inherited silently."
        lede="Data location is a property of an individual meeting rather than a global switch, and it is displayed as a badge everywhere that meeting appears — in the library, on the report, and in the Privacy Center."
      />

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {states.map((s) => (
          <Card key={s.id} className={s.ring}>
            <s.icon className={`size-5 ${s.tone}`} />
            <h3 className="mt-3.5 text-sm font-semibold">{DATA_LOCATION_LABEL[s.id]}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{s.what}</p>
            <p className="num mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
              {s.rule}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <CodeFigure caption="Escalation is refused unless each prerequisite was granted explicitly and separately.">{`setMeetingDataLocation(id, next)

  next ≠ local_only
    └─ privacy.cloudSyncEnabled === false
         → refuse: "Cloud sync is disabled in
                    the Privacy Center."

  next === cloud_recording
    └─ privacy.syncRawRecording === false
         → refuse: "Raw recording upload requires
                    a separate explicit
                    confirmation."

  otherwise
    ├─ update meeting
    └─ audit("cloudsync.changed", …)

// and disabling sync forces syncRawRecording
// back to false, so it can never be left armed`}</CodeFigure>

        <div className="grid content-start gap-4">
          <Card>
            <ShieldCheck className="size-5 text-local" />
            <h3 className="mt-3.5 text-sm font-semibold">Refusals are visible</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              A blocked escalation returns a reason that is surfaced to the user, rather than
              failing silently or quietly downgrading. You always know why a control did not take
              effect.
            </p>
          </Card>
          <Card>
            <Database className="size-5 text-primary" />
            <h3 className="mt-3.5 text-sm font-semibold">
              Live sessions are honest about encryption
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Sessions captured by the extension are marked{" "}
              <span className="num text-foreground">encryptedAtRest: false</span>, because browser
              extension storage is not encrypted at rest. Claiming otherwise on the report would be
              the easiest lie on this whole site to tell.
            </p>
          </Card>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------- retention ------------------------------- */

function Retention() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          eyebrow="Retention"
          title="Separate clocks for recordings, transcripts and insights."
          lede="The three artifacts have very different risk profiles, so they expire independently. A recording is the most sensitive and the least reused, which is why every shipped policy deletes it first."
        />
        <MaturityPill level="simulated" />
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {seedRetention.map((policy) => (
          <Card key={policy.id}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{policy.name}</h3>
              {policy.autoDelete ? <span className="num text-[10px] text-local">auto</span> : null}
            </div>
            <dl className="mt-4 grid gap-2">
              {[
                ["Recording", policy.keepRecordingDays],
                ["Transcript", policy.keepTranscriptDays],
                ["Insights", policy.keepInsightsDays],
              ].map(([label, days]) => (
                <div
                  key={label as string}
                  className="flex items-center justify-between gap-3 border-b border-border pb-2 text-[12px] last:border-0 last:pb-0"
                >
                  <dt className="text-muted-foreground">{label as string}</dt>
                  <dd className="num">{days as number} days</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>

      <p className="mt-5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
        Deletion is also available on demand at two granularities: drop the recording while keeping
        everything derived from it, or erase the meeting and every artifact — transcript, insights,
        events, participants and queued jobs — in one action. The second is genuinely destructive
        and is not reversible.
      </p>
    </Section>
  );
}

/* --------------------------------- audit -------------------------------- */

function Audit() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading
            eyebrow="Audit"
            title="A local log of every privacy-relevant action."
            lede="Consent, profile changes, sync changes, model installs, imports, exports and deletions all append an entry. The log lives on the device and is never uploaded, which is the only way it can be trusted as a record of what a tool did to your data."
          />
          <ul className="mt-6 grid gap-2.5">
            {[
              "Every entry records actor, action, target and a human-readable detail line.",
              "Sync changes record which meeting and which direction, not just that something changed.",
              "Retention deletions record which policy triggered them.",
              "Nothing in the log contains meeting content, only metadata about actions.",
            ].map((line) => (
              <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed">
                <ScrollText className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <CodeFigure caption="Representative entries from the local audit log.">{`2026-08-19T10:04:11Z  processing.completed
  Internal Product Sprint Review
  "Processed locally on Apple M3 Pro (Metal).
   No data left the device."

2026-08-18T15:02:40Z  export.report
  Kloudbean Product Demo — Acme Digital
  "PDF report exported to ~/Documents."

2026-08-12T17:20:02Z  cloudsync.enabled
  Scale Node.js Apps — Growth Webinar
  "Derived insights only; client-side
   encrypted with a customer-held key."

2026-08-10T08:11:55Z  retention.delete
  Recording: kb-onboarding-jul.mp4
  "Auto-deleted by policy 'Minimal
   footprint' after 7 days."`}</CodeFigure>
      </div>
    </Section>
  );
}

/* ---------------------------- enforcement gap ---------------------------- */

function EnforcementGap() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="surface overflow-hidden">
        <div className="border-b border-border p-6 lg:p-8">
          <Eyebrow>Enforced versus displayed</Eyebrow>
          <h2 className="mt-2.5 text-balance text-2xl font-semibold tracking-tight lg:text-3xl">
            Which of these controls actually bite today.
          </h2>
          <p className="mt-3 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground">
            A privacy page that lists controls without saying which are implemented is just a wish
            list. Here is the split.
          </p>
        </div>

        <div className="grid divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="p-6 lg:p-8">
            <MaturityPill level="shipped" />
            <ul className="mt-4 grid gap-2.5">
              {[
                "The extension requests no media access and no host permissions beyond meet.google.com.",
                "Session data never leaves browser storage unless you export it yourself.",
                "Data-location escalation refuses without the matching explicit opt-in, and disabling sync disarms raw upload.",
                "Every refusal returns a visible reason.",
                "Imported session JSON is schema-validated before it reaches the store.",
                "Live sessions are labelled as not encrypted at rest, and captions as cloud-transcribed.",
              ].map((item) => (
                <li key={item} className="text-[13px] leading-relaxed text-muted-foreground">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="p-6 lg:p-8">
            <MaturityPill level="simulated" />
            <ul className="mt-4 grid gap-2.5">
              {[
                "Encryption at rest for the meeting store — displayed, not performed.",
                "Retention policy expiry — the policies exist and are shown, but no scheduler enforces them yet.",
                "PII redaction — configurable in the UI, not applied to text.",
                "Client-side encrypted sync — there is no sync backend to encrypt against.",
                "The audit log persists only for the current app session.",
              ].map((item) => (
                <li key={item} className="text-[13px] leading-relaxed text-muted-foreground">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-warning">
              <FileClock className="mt-0.5 size-3.5 shrink-0" />
              Do not rely on the simulated row for a compliance obligation. Those guarantees need
              the desktop agent described on the roadmap.
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Closing() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <SectionHeading
          eyebrow="Next"
          title="See the whole capability matrix."
          lede="Every claim made across this site, listed against its current implementation status in one table."
        />
        <Link
          to="/roadmap"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Capability matrix <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </Section>
  );
}
