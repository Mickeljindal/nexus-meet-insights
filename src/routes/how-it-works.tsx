import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Bug,
  Clock,
  Database,
  FileCheck2,
  Puzzle,
  Radio,
  Repeat,
  ScanSearch,
  Split,
  TerminalSquare,
  Users,
} from "lucide-react";
import {
  Card,
  CodeFigure,
  CtaRow,
  Eyebrow,
  MarketingShell,
  MaturityPill,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingShell";
import { PIPELINE_STAGES } from "@/lib/kivora/store";
import { BACKEND_PRIORITY, BACKEND_LABEL } from "@/lib/kivora/profiles";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Kivora works — architecture and extraction internals" },
      {
        name: "description",
        content:
          "A full technical walkthrough: how Kivora reads Google Meet captions, finalizes partial results, extracts cues with deterministic rules, keeps time consistent, and survives MV3 service-worker suspension.",
      },
      { property: "og:title", content: "How Kivora works" },
      {
        property: "og:description",
        content:
          "Caption observation, partial-result finalization, rule-based extraction, MV3 persistence and validated handoff, explained in detail.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorks,
});

function HowItWorks() {
  return (
    <MarketingShell>
      <Intro />
      <SystemMap />
      <CaptureLayer />
      <PartialResults />
      <TimingModel />
      <RosterTruth />
      <Extraction />
      <Persistence />
      <Handoff />
      <Verification />
      <SimulatedEngine />
      <Closing />
    </MarketingShell>
  );
}

/* --------------------------------- intro -------------------------------- */

function Intro() {
  return (
    <Section className="py-16 lg:py-20">
      <Eyebrow>Technical walkthrough</Eyebrow>
      <h1 className="mt-2.5 max-w-3xl text-balance text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
        How Kivora actually works
      </h1>
      <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">
        This page is the engineering account, not a feature list. It covers what runs where, the
        parts that are genuinely hard, the design trade-offs behind them, and the bugs that only
        showed up once there was a test harness. Where something is simulated rather than
        implemented, it says so inline.
      </p>
      <CtaRow className="mt-7" />
    </Section>
  );
}

/* ------------------------------- system map ------------------------------ */

function SystemMap() {
  const contexts = [
    {
      icon: ScanSearch,
      name: "Content script",
      where: "Injected into meet.google.com",
      does: "Reads the page. Emits normalized observations. Holds no durable state and makes no decisions.",
      tone: "text-local",
    },
    {
      icon: Database,
      name: "Service worker",
      where: "Extension background",
      does: "Owns the authoritative session. Rebases timestamps, runs extraction, persists every mutation, broadcasts to the panel.",
      tone: "text-primary",
    },
    {
      icon: Radio,
      name: "Side panel",
      where: "Chrome side panel",
      does: "Pure view plus user intent. Renders transcript, cues and the live score; sends confirm, dismiss, pause and export.",
      tone: "text-warning",
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="System map"
        title="Three isolated contexts and one hand-off."
        lede="Chrome forces this separation, and it turns out to be the right shape anyway: the fragile part is small and stateless, and the part that must not lose data never touches the page."
      />

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {contexts.map((c) => (
          <Card key={c.name}>
            <c.icon className={`size-5 ${c.tone}`} />
            <h3 className="mt-3.5 text-sm font-semibold">{c.name}</h3>
            <p className="num mt-1 text-[10px] text-muted-foreground">{c.where}</p>
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">{c.does}</p>
          </Card>
        ))}
      </div>

      <CodeFigure caption="Message flow. The content script never writes storage; the panel never parses the DOM.">{`  meet.google.com tab
  ┌──────────────────────────────┐
  │  content script              │
  │  · caption poll    350 ms    │
  │  · signal poll     4 s       │
  └───────────┬──────────────────┘
              │  meet/joined · meet/segment · meet/event
              │  meet/roster · meet/capabilities · meet/left
              ▼
  ┌──────────────────────────────┐        ┌────────────────────────┐
  │  service worker              │◄──────►│  chrome.storage.session│
  │  · rebase clock              │        └────────────────────────┘
  │  · extractCues(final only)   │
  │  · reconcile roster          │        ┌────────────────────────┐
  │  · dedupe + append           │───────►│  chrome.storage.local  │
  └───────────┬──────────────────┘        │  (archive, 25 max)     │
              │  worker/session           └────────────────────────┘
              │  (named port broadcast)
              ▼
  ┌──────────────────────────────┐
  │  side panel                  │
  │  panel/confirm · panel/export│
  └───────────┬──────────────────┘
              │  clipboard JSON
              ▼
      web app  /ingest  ──►  zod validate  ──►  meeting report`}</CodeFigure>
    </Section>
  );
}

/* ------------------------------ capture layer ---------------------------- */

function CaptureLayer() {
  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Capture"
        title="Reading a page that does not want to be read."
        lede="Google Meet ships obfuscated, frequently-rotated class names. Any tool that pins itself to a class like .a4cQT is one deploy away from silently returning nothing, which is the worst possible failure for a notes product."
      />

      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-semibold">The probe ladder</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Every probe tries the most durable signal first and degrades from there. Structure
            outlives styling, so the fallbacks are shape-based rather than name-based.
          </p>
          <ol className="mt-4 grid gap-2.5">
            {[
              [
                "ARIA and roles",
                'role="region" with an aria-label containing “caption”. Accessibility contracts change far more slowly than CSS.',
              ],
              [
                "Stable data attributes",
                "data-participant-id on tiles, data-message-id on chat rows. These are functional, not cosmetic.",
              ],
              [
                "Structural shape",
                "“A caption row is an element containing an avatar image plus text.” Survives any rename.",
              ],
              [
                "Legacy selectors",
                "Known historical class names, tried last so an old Meet build still works.",
              ],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="num mt-0.5 shrink-0 rounded bg-secondary px-1.5 text-[10px]">
                  {i + 1}
                </span>
                <span className="text-[13px] leading-relaxed">
                  <span className="font-medium">{title}</span>
                  <span className="block text-muted-foreground">{body}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <Card>
          <h3 className="text-sm font-semibold">Failing loudly instead of quietly</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Each probe returns an <span className="num text-foreground">observable</span> flag
            alongside its data. A closed chat panel and an empty chat panel are different facts, and
            the UI is not allowed to confuse them.
          </p>
          <CodeFigure caption="Chat is reported as unobservable when the panel is closed, not as zero messages.">{`readChatMessageCount()
  // panel closed
  → { count: 0, observable: false }

  // panel open, nothing said yet
  → { count: 0, observable: true }`}</CodeFigure>
          <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
            That flag travels all the way into the score, where an unobservable component is
            excluded from the weighting rather than dragging the total down.
          </p>
        </Card>
      </div>

      <div className="mt-4 rounded-xl border border-warning/30 bg-warning/8 p-5">
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-medium">The honest caveat.</span> The transcript text is Google's,
            not ours. Kivora reads the caption track Meet already renders, which means Google's
            cloud speech recognition produced those words. Cue extraction and scoring run locally in
            your browser, but a caption-sourced session is not end-to-end local, and the panel says
            so in orange while the call is running.
          </span>
        </p>
      </div>
    </Section>
  );
}

/* ----------------------------- partial results --------------------------- */

function PartialResults() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <SectionHeading
            eyebrow="The hardest small problem"
            title="Live captions rewrite themselves as people talk."
            lede="Meet does not append finished sentences. It mutates the same row in place while a speaker continues, then eventually scrolls it away. Naively appending on every mutation produces a stuttering transcript full of half-duplicates."
          />

          <div className="mt-6 grid gap-3">
            {[
              {
                icon: Repeat,
                title: "Identity by element, not by text",
                body: "Each caption row is tracked in a WeakMap keyed on the DOM element itself. A revision updates the existing segment rather than creating a new one, and the WeakMap lets the entry be collected when Meet discards the node.",
              },
              {
                icon: Clock,
                title: "Two ways to finish",
                body: "A segment is finalized when its text has been unchanged for 2.5 seconds, or immediately when Meet removes the row from the DOM. Removal matters because Meet keeps only the last few rows on screen.",
              },
              {
                icon: Split,
                title: "Speaker change as a boundary",
                body: "Meet sometimes reuses a row element for the next speaker. A changed speaker name forces the current segment closed so two people's words never merge into one quote.",
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-3.5 rounded-lg border border-border p-4">
                <item.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="text-[13px] font-medium">{item.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
            Extraction only ever runs on finalized segments. Running it on partials would emit a
            fresh cue on almost every keystroke of a growing caption and bury the panel in
            near-duplicates.
          </p>
        </div>

        <CodeFigure caption="One utterance arriving as four mutations, collapsing into a single stored segment.">{`t=0.4s  row#7  "I'll send"                      partial
t=0.9s  row#7  "I'll send the revised"          partial
t=1.6s  row#7  "I'll send the revised migration" partial
t=2.3s  row#7  "I'll send the revised migration
                quote by Thursday."             partial
t=4.8s  row#7  ─ 2.5 s of silence ─             FINAL
                                                  │
                                                  ▼
                              upsertSegment(id: seg_m4f2a1)
                              extractCues(segment)
                                → action_item
                                  owner:   Dan Okafor
                                  dueDate: Thursday

stored segments: 1        (not 5)`}</CodeFigure>
      </div>
    </Section>
  );
}

/* ------------------------------ timing model ----------------------------- */

function TimingModel() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading
            eyebrow="Time"
            title="One clock, owned by one context."
            lede="Timestamps are the spine of an evidence-linked record. If they drift, every citation becomes slightly wrong in a way nobody notices."
          />
          <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
            The content script can be torn down and re-injected mid-call, for instance when Meet
            navigates internally. If it kept its own session-relative clock, that reload would shift
            the entire timeline. So it emits nothing but absolute epoch milliseconds, and the
            service worker — which owns the session start — rebases them on arrival.
          </p>
          <p className="mt-3.5 text-[13px] leading-relaxed text-muted-foreground">
            The result is that a mid-call reload costs you a few seconds of captions and nothing
            else. Offsets already recorded stay correct.
          </p>
        </div>

        <CodeFigure caption="Rebasing happens once, at the boundary where session identity is known.">{`// content script — no session context, absolute only
send({ type: "meet/segment", segment: {
  startMs: 1_763_512_004_120,   // Date.now()
  endMs:   1_763_512_008_460,
}})

// service worker — owns startedAtMs
const segment = {
  ...message.segment,
  startMs: max(0, startMs - session.startedAtMs),  // 5_000
  endMs:   max(0, endMs   - session.startedAtMs),  // 9_340
}

// panel renders 00:00:05 · Dan Okafor`}</CodeFigure>
      </div>
    </Section>
  );
}

/* ------------------------------ roster truth ----------------------------- */

function RosterTruth() {
  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Attendance"
        title="A missing tile does not mean somebody left."
        lede="Meet virtualizes participant tiles: in a large call, most attendees are not in the DOM at any given moment. Treating tile absence as a departure would generate a stream of fictional leave events."
      />

      <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <Users className="size-5 text-primary" />
          <h3 className="mt-3.5 text-sm font-semibold">Absence needs to persist</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            A participant must be continuously missing for 45 seconds before a leave event is
            emitted. Reappearing inside that window is a no-op; reappearing after it counts as a
            rejoin rather than a brand-new attendee, so retention maths stays sane.
          </p>
          <p className="mt-3.5 text-[13px] leading-relaxed text-muted-foreground">
            Presence is accumulated as closed intervals, so someone who joins, drops and returns
            reports real attended minutes instead of wall-clock time.
          </p>
        </Card>

        <Card className="border-warning/30">
          <AlertTriangle className="size-5 text-warning" />
          <h3 className="mt-3.5 text-sm font-semibold">The limit we cannot engineer away</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            In a large call the roster will undercount, because people who were never rendered were
            never visible to the extension. Kivora reports roster observability rather than
            presenting a confident low number, and the People tab explains the undercount in place.
          </p>
          <p className="mt-3.5 text-[13px] leading-relaxed text-muted-foreground">
            Fixing this properly needs the Google Meet API rather than the DOM, which is on the
            roadmap and not pretended to be here.
          </p>
        </Card>
      </div>
    </Section>
  );
}

/* ------------------------------- extraction ------------------------------ */

function Extraction() {
  const examples = [
    {
      said: "I'll send the revised migration quote by Thursday.",
      out: "action_item · owner Dan Okafor · due Thursday · 0.82",
      why: "First-person commitment, so the owner is the speaker. “by Thursday” parses to a weekday.",
    },
    {
      said: "Can you document the volume layout, Priya?",
      out: "action_item · owner Priya Raman · 0.66",
      why: "Grammatically a question, semantically a task. The owner resolves against the roster, not the speaker.",
    },
    {
      said: "Does the new cache survive a node restart?",
      out: "question · 0.90",
      why: "A genuine question. Deliberately not also filed as a commitment.",
    },
    {
      said: "If we decided to ship it, we'd need more tests.",
      out: "decision · 0.45  (discounted)",
      why: "Hypothetical framing halves the confidence so it never reads as a settled decision.",
    },
    {
      said: "Let's move on to pricing and packaging.",
      out: "topic_shift · “Pricing and packaging” · 0.70",
      why: "Segments the call so the report has structure without an LLM.",
    },
    {
      said: "My concern is the rollback path.",
      out: "risk · 0.68",
      why: "Surfaces unresolved worries that summaries routinely flatten away.",
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Extraction"
        title="Deterministic rules, not a language model."
        lede="Every cue comes from a regex ladder running on finalized sentences. That sounds less impressive than an LLM, and for this job it buys four things worth more than sophistication."
      />

      <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {[
          [
            "Zero latency",
            "Cues appear in the same tick the sentence completes. No round trip, no queue.",
          ],
          ["Zero cost", "No tokens, no API key, no rate limit, and it works offline."],
          ["Reproducible", "The same sentence always yields the same cue and the same confidence."],
          [
            "Auditable",
            "You can read the rule that fired. “The model thought so” is not an explanation.",
          ],
        ].map(([t, b]) => (
          <div key={t} className="rounded-lg border border-border p-4">
            <p className="text-[13px] font-medium">{t}</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{b}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 overflow-hidden rounded-xl border border-border">
        <div className="border-b border-border bg-secondary/40 px-4 py-2.5">
          <p className="text-xs font-semibold">Worked examples</p>
        </div>
        <ul className="divide-y divide-border">
          {examples.map((ex) => (
            <li key={ex.said} className="grid gap-2 p-4 lg:grid-cols-[1fr_1fr] lg:gap-6">
              <div>
                <p className="text-[13px] leading-relaxed">“{ex.said}”</p>
                <p className="num mt-1.5 text-[11px] text-primary">{ex.out}</p>
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">{ex.why}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <TerminalSquare className="size-5 text-primary" />
          <h3 className="mt-3.5 text-sm font-semibold">The ordering that matters</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            English delegates work in question form. “Can you send that?” ends in a question mark
            but is a task, so the delegated-request check runs <em>before</em> the question branch.
            Getting this backwards silently loses a large share of real action items — and it did,
            until the test harness caught it.
          </p>
        </Card>
        <Card>
          <Bug className="size-5 text-warning" />
          <h3 className="mt-3.5 text-sm font-semibold">Where rules fall short</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Rules miss paraphrase, sarcasm and commitments spread across several turns. That is why
            cues are candidates with a confirm step rather than facts, and why a local LLM pass over
            the rule output is the next thing on the roadmap rather than a replacement for it.
          </p>
        </Card>
      </div>
    </Section>
  );
}

/* ------------------------------ persistence ------------------------------ */

function Persistence() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <SectionHeading
            eyebrow="Durability"
            title="Chrome will kill the worker mid-meeting."
            lede="Manifest V3 suspends an idle service worker after roughly thirty seconds. Any design that keeps a live session in a module-level variable loses the meeting the first time captions go quiet."
          />
          <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
            So the in-memory map is treated purely as a cache. Every mutation writes the session
            back to <span className="num text-foreground">chrome.storage.session</span>, and any
            handler can rehydrate from storage on a cold start. The panel holds a named port and
            reconnects automatically when the worker is recycled, so a suspension is invisible in
            the UI.
          </p>
          <p className="mt-3.5 text-[13px] leading-relaxed text-muted-foreground">
            Session storage is memory-backed and cleared when the browser restarts, which is the
            right default for meeting content. Exported sessions go to
            <span className="num text-foreground"> chrome.storage.local</span> and are capped at the
            most recent 25 so the extension cannot grow without bound.
          </p>
        </div>

        <CodeFigure caption="A worker restart mid-call is recoverable because nothing important lived only in memory.">{`caption arrives
   │
   ├─ loadSession(tabId)
   │     cache hit? ── no ──► storage.session.get()
   │
   ├─ rebase clock, upsert segment, extract cues
   │
   └─ saveSession()
         ├─ cache.set(tabId, session)
         └─ storage.session.set({ "session:<tabId>": … })

worker suspended  ⇢  cache lost, storage intact
panel port drops  ⇢  auto-reconnect in 500 ms
next message      ⇢  rehydrate, continue`}</CodeFigure>
      </div>
    </Section>
  );
}

/* -------------------------------- handoff ------------------------------- */

function Handoff() {
  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Hand-off"
        title="The app does not trust the extension."
        lede="A finished session travels to the web app as JSON on the clipboard. Clipboard content is arbitrary user input, so the app validates it structurally before a single field reaches the store."
      />

      <div className="mt-10 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <CodeFigure caption="A zod schema is the contract. Malformed payloads produce a readable error, never a half-imported meeting.">{`parseLiveSessionJson(raw)
  │
  ├─ JSON.parse            ─┬─► "That is not valid JSON."
  │                         │
  ├─ liveSessionSchema      ─┴─► "…not a Kivora live session
  │  · segments[]                 (segments.0.startMs:
  │  · events[]                    Expected number)."
  │  · participants[]
  │  · cues[].evidence
  │  · capabilities
  │
  └─ toKivoraMeeting()
       ├─ Meeting            (summary discloses caveats)
       ├─ Participant[]      (attended minutes)
       ├─ MeetingEvent[]     (mapped to platform events)
       ├─ TranscriptSegment[] (confidenceReported: false)
       └─ MeetingInsight[]   (needsReview until confirmed)`}</CodeFigure>

        <div className="grid content-start gap-4">
          <Card>
            <FileCheck2 className="size-5 text-local" />
            <h3 className="mt-3.5 text-sm font-semibold">Confidence that admits ignorance</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Meet's caption stream carries no per-segment confidence value. Rather than writing a
              plausible-looking 95%, imported segments are flagged as not reporting confidence and
              the transcript view renders{" "}
              <span className="num text-foreground">confidence n/r</span> instead of a number.
            </p>
          </Card>
          <Card>
            <Puzzle className="size-5 text-primary" />
            <h3 className="mt-3.5 text-sm font-semibold">Re-import is idempotent</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Sessions key on their own id, so exporting again after confirming more cues replaces
              the existing report rather than creating a duplicate meeting.
            </p>
          </Card>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------ verification ----------------------------- */

function Verification() {
  const bugs = [
    {
      title: "Speaker name captured instead of speech",
      body: "Meet puts the avatar and name in one wrapper and the utterance in a sibling. Climbing to the first ancestor containing text returned only the name. The parser now climbs to the lowest ancestor holding at least two text leaves.",
    },
    {
      title: "Short replies swapped name and text",
      body: "Choosing the longest text block as the utterance broke on “Yes.” from someone with a long name. The speaker block is now excluded before picking the body.",
    },
    {
      title: "Half of hand raises missed",
      body: "Meet phrases the label both ways round. The pattern matched “raised their hand” but not “has their hand raised”, so those events silently vanished.",
    },
    {
      title: "Delegated tasks filed as questions",
      body: "“Can you send that?” was routed to the question branch and never reached the action rules, losing the owner and the due date.",
    },
  ];

  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Verification"
        title="A fixture that replays Meet's DOM, because we cannot join a call in CI."
        lede="The harness builds a structurally faithful caption tree with deliberately obfuscated class names, so any selector depending on styling fails the suite. Twenty-two tests cover caption parsing, roster debouncing, the extraction rules, weight renormalization and the full JSON round-trip."
      />

      <div className="mt-8 rounded-xl border border-border bg-secondary/30 px-5 py-4">
        <p className="num text-[12px] text-muted-foreground">
          bun test extension/test
          <span className="ml-3 text-local">22 pass · 0 fail · 55 expect() calls</span>
        </p>
      </div>

      <p className="mt-8 text-sm font-semibold">Four real bugs it caught on the first run</p>
      <div className="mt-3.5 grid gap-3 md:grid-cols-2">
        {bugs.map((bug, i) => (
          <div key={bug.title} className="rounded-lg border border-border p-4">
            <div className="flex items-center gap-2.5">
              <span className="num rounded bg-destructive/15 px-1.5 text-[10px] text-destructive">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="text-[13px] font-medium">{bug.title}</p>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{bug.body}</p>
          </div>
        ))}
      </div>

      <p className="mt-6 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
        None of these would have thrown an error in production. Each would have quietly degraded the
        output while the panel kept looking healthy, which is exactly the failure mode a scraping
        integration has to defend against.
      </p>
    </Section>
  );
}

/* --------------------------- simulated engine ---------------------------- */

function SimulatedEngine() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-6 lg:p-8">
          <div>
            <Eyebrow>The other half</Eyebrow>
            <h2 className="mt-2.5 text-balance text-2xl font-semibold tracking-tight lg:text-3xl">
              The local processing engine is a reference design.
            </h2>
          </div>
          <MaturityPill level="simulated" />
        </div>

        <div className="p-6 lg:p-8">
          <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
            The app ships a complete interface for a desktop agent that imports recordings and
            processes them entirely on your own hardware. The pipeline below is modelled end to end,
            including stage weighting, pause and resume without redoing finished stages, and
            resource caps. What it is not yet is real inference: stage progress is driven by a
            simulated ticker, and hardware detection reports a mocked profile. Treating that as
            shipped would undermine the point of the rest of this page.
          </p>

          <div className="mt-7 grid gap-2 md:grid-cols-3">
            {PIPELINE_STAGES.map((stage, i) => (
              <div key={stage.stage} className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[10px] text-primary">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="num text-[10px] text-muted-foreground">
                    {Math.round(stage.weight * 100)}%
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug">{stage.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold">Backend selection ladder</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                The design picks the highest-priority accelerator the machine actually exposes and
                always keeps CPU as a valid terminal fallback, so no configuration can leave the
                pipeline unable to run.
              </p>
              <ol className="mt-3.5 grid gap-1.5">
                {BACKEND_PRIORITY.map((backend, i) => (
                  <li
                    key={backend}
                    className="flex items-center gap-2.5 rounded-md border border-border px-3 py-1.5"
                  >
                    <span className="num text-[10px] text-muted-foreground">{i + 1}</span>
                    <span className="text-[12px]">{BACKEND_LABEL[backend]}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <p className="text-sm font-semibold">What would make it real</p>
              <ul className="mt-3.5 grid gap-2.5">
                {[
                  "chrome.tabCapture plus Whisper on WebGPU for genuinely on-device transcription, removing the dependency on Google's captions.",
                  "A quantized local LLM pass that reads the rule output and merges commitments spread across turns.",
                  "A native host process owning the encrypted store, so retention and encryption-at-rest are enforced rather than displayed.",
                  "Real capability probing to replace the mocked hardware profile.",
                ].map((item) => (
                  <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed">
                    <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* -------------------------------- closing ------------------------------- */

function Closing() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <SectionHeading
          eyebrow="Next"
          title="Two more pages worth your time."
          lede="The scoring methodology gets its own walkthrough with a worked calculation, and the capability matrix lists every claim on this site against its current status."
        />
        <div className="flex flex-wrap gap-3">
          <Link
            to="/scoring"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm transition-colors hover:bg-secondary/60"
          >
            Scoring methodology <ArrowRight className="size-3.5" />
          </Link>
          <Link
            to="/roadmap"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm transition-colors hover:bg-secondary/60"
          >
            Capability matrix <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </Section>
  );
}
