import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Check, CircleDashed, FlaskConical } from "lucide-react";
import {
  Card,
  CtaRow,
  Eyebrow,
  MarketingShell,
  MaturityPill,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingShell";
import { MATURITY_COPY, type Maturity } from "@/components/marketing/maturity";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/roadmap")({
  head: () => ({
    meta: [
      { title: "What's real — Kivora capability matrix" },
      {
        name: "description",
        content:
          "Every Kivora capability listed against its actual implementation status: working today, simulated interface, or planned. No feature is claimed without its status.",
      },
      { property: "og:title", content: "Kivora capability matrix" },
      {
        property: "og:description",
        content:
          "An honest ledger of what is implemented, what is a seeded stand-in, and what is still a design.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Roadmap,
});

interface Capability {
  area: string;
  name: string;
  level: Maturity;
  detail: string;
}

const CAPABILITIES: Capability[] = [
  /* ------------------------------ capture ------------------------------- */
  {
    area: "Capture",
    name: "Google Meet caption capture",
    level: "shipped",
    detail:
      "Reads the live caption track from the Meet page, handling in-place revisions and speaker changes. Covered by fixture tests.",
  },
  {
    area: "Capture",
    name: "Partial-result finalization",
    level: "shipped",
    detail:
      "Segments finalize after 2.5 s of silence or on DOM removal, so one utterance yields one stored segment.",
  },
  {
    area: "Capture",
    name: "Roster from participant tiles",
    level: "shipped",
    detail:
      "Join, leave and rejoin detection with a 45 s absence grace period to absorb tile virtualization. Undercounts in large calls, and reports when it cannot observe.",
  },
  {
    area: "Capture",
    name: "Chat, hand-raise and presentation events",
    level: "shipped",
    detail:
      "Detected when the relevant panel is open or the state is visible. Observability is reported separately from the count.",
  },
  {
    area: "Capture",
    name: "On-device transcription (Whisper via WebGPU)",
    level: "planned",
    detail:
      "Would remove the dependency on Google's caption service and make capture genuinely end-to-end local. Needs tab capture plus a quantized model.",
  },
  {
    area: "Capture",
    name: "Google Meet API integration",
    level: "planned",
    detail: "The only real fix for roster undercounting and the only route to poll and Q&A data.",
  },
  {
    area: "Capture",
    name: "Zoom and Microsoft Teams",
    level: "planned",
    detail:
      "The observer is deliberately isolated behind a probe layer, but no adapter exists yet.",
  },

  /* ---------------------------- intelligence ---------------------------- */
  {
    area: "Intelligence",
    name: "Rule-based cue extraction",
    level: "shipped",
    detail:
      "Questions, action items, decisions, risks and topic shifts from deterministic patterns, entirely on-device with no network call.",
  },
  {
    area: "Intelligence",
    name: "Owner and due-date resolution",
    level: "shipped",
    detail:
      "First-person commitments attribute to the speaker; delegated requests resolve against the roster. Weekday, relative and end-of-period dates are parsed.",
  },
  {
    area: "Intelligence",
    name: "Hypothetical discounting",
    level: "shipped",
    detail:
      "Conditional phrasing halves confidence so speculation is not recorded as a commitment.",
  },
  {
    area: "Intelligence",
    name: "Evidence citations",
    level: "shipped",
    detail:
      "Every cue stores segment id, speaker, offset, verbatim quote, rule confidence and extractor name.",
  },
  {
    area: "Intelligence",
    name: "Human confirm / dismiss loop",
    level: "shipped",
    detail: "Cues are candidates flagged needs-review until confirmed, and dismissals persist.",
  },
  {
    area: "Intelligence",
    name: "Local LLM refinement pass",
    level: "planned",
    detail:
      "Would catch paraphrase and commitments spread across turns, reading the rule output rather than replacing it.",
  },
  {
    area: "Intelligence",
    name: "Cross-meeting search and embeddings",
    level: "simulated",
    detail:
      "The interface exists and meetings are marked as indexed, but no embedding model or vector index is running.",
  },

  /* ------------------------------ scoring ------------------------------- */
  {
    area: "Scoring",
    name: "Non-biometric engagement score",
    level: "shipped",
    detail: "Five weighted components computed from logged events, clamped and rounded to 0–100.",
  },
  {
    area: "Scoring",
    name: "Weight renormalization",
    level: "shipped",
    detail:
      "Unobservable components are excluded and their weight redistributed, with the exclusions named in the UI.",
  },
  {
    area: "Scoring",
    name: "User-adjustable weights",
    level: "shipped",
    detail: "Adjustable in the Privacy Center, recomputing every meeting immediately.",
  },
  {
    area: "Scoring",
    name: "Technical-quality penalty",
    level: "shipped",
    detail:
      "Implemented in the scoring function, but live Meet sessions supply no media-quality events yet, so it contributes a full score in practice.",
  },

  /* ------------------------------ pipeline ------------------------------ */
  {
    area: "Local pipeline",
    name: "Nine-stage processing model",
    level: "simulated",
    detail:
      "Stage weighting, progress, pause and resume without redoing finished stages are all modelled. Progress is driven by a ticker, not by inference.",
  },
  {
    area: "Local pipeline",
    name: "Recording import and decode",
    level: "simulated",
    detail:
      "The import flow accepts a file and records its name, but no FFmpeg decode or audio extraction occurs.",
  },
  {
    area: "Local pipeline",
    name: "Hardware capability detection",
    level: "simulated",
    detail:
      "Reports a mocked profile and flags itself as mocked in the data model. No probing is performed.",
  },
  {
    area: "Local pipeline",
    name: "Backend selection ladder",
    level: "simulated",
    detail:
      "The selection logic and CPU fallback guarantee are implemented and tested; there is no inference runtime behind them.",
  },
  {
    area: "Local pipeline",
    name: "Model install and disk accounting",
    level: "simulated",
    detail:
      "Catalog, licences, checksums and sizes are real metadata; install and delete toggle state without downloading anything.",
  },
  {
    area: "Local pipeline",
    name: "Resource caps and battery awareness",
    level: "simulated",
    detail:
      "Caps are respected by the simulated ticker. Nothing enforces them against a real process.",
  },
  {
    area: "Local pipeline",
    name: "Desktop agent with native host",
    level: "planned",
    detail:
      "The component that would make the pipeline, encryption and retention real rather than displayed.",
  },

  /* ------------------------------- privacy ------------------------------ */
  {
    area: "Privacy",
    name: "Local-only default and per-meeting data location",
    level: "shipped",
    detail:
      "Three states with escalation refused unless the matching opt-in was granted, and visible reasons on refusal.",
  },
  {
    area: "Privacy",
    name: "No media access, no telemetry",
    level: "shipped",
    detail:
      "The extension requests only storage, sidePanel and tabs, plus one host permission for meet.google.com.",
  },
  {
    area: "Privacy",
    name: "Validated, idempotent import",
    level: "shipped",
    detail: "Clipboard JSON is schema-checked, and re-import replaces rather than duplicating.",
  },
  {
    area: "Privacy",
    name: "Encryption at rest",
    level: "simulated",
    detail:
      "Displayed on seeded meetings; live sessions correctly report false. No encryption is performed.",
  },
  {
    area: "Privacy",
    name: "Retention policy enforcement",
    level: "simulated",
    detail: "Policies are defined and shown, but no scheduler expires anything.",
  },
  {
    area: "Privacy",
    name: "On-device PII redaction",
    level: "simulated",
    detail:
      "Configurable everywhere and applied as a light mask in the live panel only. Not applied to stored text.",
  },
  {
    area: "Privacy",
    name: "Audit log",
    level: "simulated",
    detail: "Entries are appended for real actions but persist only for the current app session.",
  },
  {
    area: "Privacy",
    name: "Participant notice and consent flow",
    level: "planned",
    detail:
      "There is no in-meeting disclosure to other attendees. Worth resolving before anyone but you uses this.",
  },

  /* ------------------------------ platform ----------------------------- */
  {
    area: "Platform",
    name: "Fixture-based verification suite",
    level: "shipped",
    detail:
      "22 tests covering caption parsing, roster debouncing, extraction rules, renormalization and the JSON round-trip.",
  },
  {
    area: "Platform",
    name: "Durable session state across MV3 suspension",
    level: "shipped",
    detail:
      "Every mutation writes to chrome.storage.session; the panel reconnects automatically when the worker recycles.",
  },
  {
    area: "Platform",
    name: "Persistent app store",
    level: "planned",
    detail:
      "The app's meeting store is in memory, so imported meetings do not survive a page refresh.",
  },
  {
    area: "Platform",
    name: "Chrome Web Store distribution",
    level: "planned",
    detail: "Currently loaded unpacked from a local build.",
  },
];

const AREAS = [
  "All",
  "Capture",
  "Intelligence",
  "Scoring",
  "Local pipeline",
  "Privacy",
  "Platform",
];

function Roadmap() {
  const [area, setArea] = useState("All");
  const [level, setLevel] = useState<Maturity | "all">("all");

  const rows = useMemo(
    () =>
      CAPABILITIES.filter((c) => (area === "All" ? true : c.area === area)).filter((c) =>
        level === "all" ? true : c.level === level,
      ),
    [area, level],
  );

  const counts = useMemo(() => {
    const out: Record<Maturity, number> = { shipped: 0, simulated: 0, planned: 0 };
    for (const c of CAPABILITIES) out[c.level] += 1;
    return out;
  }, []);

  return (
    <MarketingShell>
      <Section className="py-16 lg:py-20">
        <Eyebrow>Capability matrix</Eyebrow>
        <h1 className="mt-2.5 max-w-3xl text-balance text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
          What's real, what's staged, what's still a plan
        </h1>
        <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">
          Kivora is two things at once: a working Google Meet extension, and a reference application
          for a local-processing desktop agent that does not exist yet. Blurring those together
          would be the fastest way to lose the trust this whole product is arguing for, so every
          capability is listed here with its status.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {(["shipped", "simulated", "planned"] as const).map((l) => {
            const Icon = l === "shipped" ? Check : l === "simulated" ? FlaskConical : CircleDashed;
            return (
              <button
                key={l}
                onClick={() => setLevel((cur) => (cur === l ? "all" : l))}
                className={cn(
                  "surface p-5 text-left transition-colors",
                  level === l && "border-primary/50",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <MaturityPill level={l} />
                  <span className="num text-xl font-semibold">{counts[l]}</span>
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
                  {MATURITY_COPY[l].hint}
                </p>
              </button>
            );
          })}
        </div>
      </Section>

      <Section className="pt-0 lg:pt-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {AREAS.map((a) => (
            <button
              key={a}
              onClick={() => setArea(a)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[12px] transition-colors",
                area === a
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
              )}
            >
              {a}
            </button>
          ))}
          {level !== "all" ? (
            <button
              onClick={() => setLevel("all")}
              className="rounded-lg border border-border px-3 py-1.5 text-[12px] text-muted-foreground hover:text-foreground"
            >
              Clear status filter
            </button>
          ) : null}
        </div>

        <div className="mt-5 overflow-hidden rounded-xl border border-border">
          <ul className="divide-y divide-border">
            {rows.map((c) => (
              <li
                key={`${c.area}-${c.name}`}
                className="grid gap-2 p-5 lg:grid-cols-[0.85fr_1.5fr_auto] lg:items-start lg:gap-6"
              >
                <div>
                  <p className="text-[13px] font-medium">{c.name}</p>
                  <p className="num mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {c.area}
                  </p>
                </div>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{c.detail}</p>
                <MaturityPill level={c.level} className="lg:justify-self-end" />
              </li>
            ))}
          </ul>
          {rows.length === 0 ? (
            <p className="p-5 text-[13px] text-muted-foreground">
              Nothing matches that combination.
            </p>
          ) : null}
        </div>
      </Section>

      <Section className="pt-0 lg:pt-0">
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <h2 className="text-sm font-semibold">If you only take one thing from this page</h2>
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
              The Meet extension is real and useful today: it will give you checkable action items,
              open questions and unresolved risks from a live call, with citations. The local-first
              desktop story — on-device transcription, local models, encryption at rest, enforced
              retention — is a design with a working interface in front of it, and nothing more than
              that yet.
            </p>
            <p className="mt-3.5 text-[13px] leading-relaxed text-muted-foreground">
              If your requirement is that spoken content never reaches a third party, wait for the
              on-device transcription path. If your requirement is meeting notes you can audit line
              by line, it is ready now.
            </p>
          </Card>
          <Card className="flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold">Start where it works</h2>
              <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
                Build the extension, load it unpacked, turn on captions and open the side panel.
              </p>
            </div>
            <CtaRow className="mt-5" />
          </Card>
        </div>

        <Link
          to="/how-it-works"
          className="mt-7 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          Back to the technical walkthrough <ArrowRight className="size-4" />
        </Link>
      </Section>
    </MarketingShell>
  );
}
