import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  Gauge,
  Hand,
  Lock,
  MonitorSmartphone,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import {
  Card,
  CtaRow,
  Eyebrow,
  MarketingShell,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingShell";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kivora — real-time delivery coaching for every meeting" },
      {
        name: "description",
        content:
          "Kivora reads your expression, gesture and voice live and tells you how you're landing — with an early read in the first three minutes. Runs on your device. Nothing is recorded or uploaded.",
      },
      { property: "og:title", content: "Kivora — read the room, then read yourself" },
      {
        property: "og:description",
        content:
          "Private, on-device delivery coaching from face, voice and gesture, with a first-3-minutes read on how a conversation is trending.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <MarketingShell>
      <Hero />
      <TrustBar />
      <FeatureChannels />
      <FeatureEarlyRead />
      <FeatureLearns />
      <HowItWorks />
      <Privacy />
      <Voices />
      <Faq />
      <FinalCta />
    </MarketingShell>
  );
}

/* --------------------------------- hero --------------------------------- */

function Hero() {
  return (
    <div className="site-gradient relative overflow-hidden">
      <Section className="relative z-10 py-16 text-center lg:py-24">
        <div className="mx-auto max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-3.5 py-1.5 text-[12.5px] font-semibold text-primary">
            <Sparkles className="size-3.5" />
            Consent-first meeting intelligence
          </span>

          <h1 className="mx-auto mt-6 max-w-4xl text-balance text-[2.9rem] font-bold leading-[1.02] tracking-[-0.025em] text-foreground lg:text-[4.6rem]">
            Read the room. <span className="text-gradient">Then read yourself.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-pretty text-[18px] leading-relaxed text-muted-foreground">
            Kivora reads{" "}
            <em className="font-semibold not-italic text-foreground">observable participation</em> —
            with everyone's consent — and your own delivery, then tells you what's landing and which
            conversations are worth your time. On your device. No emotion guesswork, nothing
            recorded.
          </p>

          <div className="mt-9 flex justify-center">
            <CtaRow />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Check className="size-4 text-local" /> Everyone opts in — always
            </span>
            <span className="hidden h-4 w-px bg-border sm:block" />
            <span className="flex items-center gap-1.5">
              <Check className="size-4 text-local" /> No sign-up · nothing recorded
            </span>
          </div>
        </div>

        {/* Big product shot */}
        <div className="mx-auto mt-16 max-w-4xl">
          <ProductMock />
        </div>
      </Section>

      <IntegrationStrip />
    </div>
  );
}

function IntegrationStrip() {
  const works = ["Google Meet", "Zoom", "Microsoft Teams", "Webex", "Any browser tab"];
  return (
    <div className="relative z-10 border-t border-border/70 bg-white/50">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Works alongside the tools you already meet in
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          {works.map((w) => (
            <span key={w} className="text-[15px] font-semibold text-foreground/45">
              {w}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProductMock() {
  // Face tags float at generic spots — they read as per-participant annotations
  // over the call, not pixel-pinned to exact faces.
  const tags = [
    { label: "Attentive", dot: "bg-local", pos: "left-[6%] top-[12%]" },
    { label: "Speaking now", dot: "bg-primary", pos: "left-[52%] top-[9%]", active: true },
    { label: "Engaged", dot: "bg-[var(--gold)]", pos: "left-[30%] top-[44%]" },
  ];
  const roomMetrics = [
    { label: "Participation", value: 82, cls: "bg-primary" },
    { label: "Talk balance", value: 64, cls: "bg-local" },
    { label: "Attention", value: 88, cls: "bg-[var(--gold)]" },
  ];
  return (
    <div className="surface overflow-hidden text-left">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-border bg-secondary/60 px-4 py-3">
        <span className="size-3 rounded-full bg-[oklch(0.8_0.09_25)]" />
        <span className="size-3 rounded-full bg-[var(--gold)]" />
        <span className="size-3 rounded-full bg-local" />
        <span className="mx-auto flex items-center gap-1.5 rounded-md bg-white px-3 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-border">
          <span className="size-1.5 animate-pulse rounded-full bg-local" /> kivora · live meeting
        </span>
      </div>

      {/* the meeting, with a live analytics overlay */}
      <div className="relative aspect-[16/9] w-full">
        <img
          src="/hero-meeting.jpg"
          alt="A video meeting with Kivora reading participation live"
          className="size-full object-cover"
        />

        {/* consent + live status */}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-foreground ring-1 ring-black/5">
          <ShieldCheck className="size-3.5 text-local" /> Everyone opted in
        </span>
        <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white">
          <span className="size-1.5 animate-pulse rounded-full bg-[oklch(0.72_0.19_25)]" /> LIVE
          <span className="num opacity-70">14:22</span>
        </span>

        {/* per-participant tags */}
        {tags.map((t) => (
          <span
            key={t.label}
            className={cn(
              "absolute inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10.5px] font-semibold text-foreground ring-1 ring-black/5",
              t.pos,
              t.active && "ring-2 ring-primary",
            )}
          >
            <span className={cn("size-1.5 rounded-full", t.dot)} /> {t.label}
          </span>
        ))}

        {/* bottom HUD: room read */}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 bg-white/95 px-4 py-3">
          <div className="grid flex-1 grid-cols-3 gap-3">
            {roomMetrics.map((m) => (
              <div key={m.label}>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-medium text-muted-foreground">{m.label}</span>
                  <span className="num text-muted-foreground">{m.value}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("h-full rounded-full", m.cls)}
                    style={{ width: `${m.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-local/12 px-3 py-1.5 text-[12px] font-semibold text-local ring-1 ring-local/20">
            <TrendingUp className="size-3.5" /> Productive
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- trust bar ------------------------------- */

function TrustBar() {
  const items = [
    { icon: WifiOff, label: "100% on-device" },
    { icon: Lock, label: "No recordings stored" },
    { icon: MonitorSmartphone, label: "Works in any call" },
    { icon: Gauge, label: "Real-time, sub-second" },
  ];
  return (
    <div className="border-y border-border bg-secondary/40">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-8 sm:grid-cols-4 lg:px-8">
        {items.map((i) => (
          <div key={i.label} className="flex items-center gap-2.5">
            <i.icon className="size-5 text-primary" />
            <span className="text-[13px] font-medium">{i.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ feature: channels ------------------------ */

function FeatureChannels() {
  const rows = [
    {
      icon: ScanFace,
      title: "Expression",
      body: "Warmth, attention, composure and how animated you are — calibrated to your own neutral face so it reads change, not resting state.",
    },
    {
      icon: AudioLines,
      title: "Voice",
      body: "Energy, pace and pitch variation. It catches the monotone stretches that quietly lose a room, and the moments your conviction drops.",
    },
    {
      icon: Hand,
      title: "Gesture",
      body: "Whether your hands are reinforcing your point or gone still — the difference between animated and absent.",
    },
  ];
  return (
    <Section>
      <SectionHeading
        eyebrow="The whole signal"
        title="90% of a conversation isn't the words."
        lede="Transcripts keep the 10% that's easy to capture and lose the rest. Kivora reads the three channels that actually carry how you come across."
      />
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {rows.map((r) => (
          <Card key={r.title} className="transition-transform hover:-translate-y-1">
            <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <r.icon className="size-5" />
            </div>
            <h3 className="mt-5 text-base font-semibold">{r.title}</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{r.body}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

/* --------------------------- feature: early read ------------------------- */

function FeatureEarlyRead() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            eyebrow="First three minutes"
            title="Know if it's working before it's over."
            lede="Pick the type of conversation and Kivora gives you an early read on how it's trending — so you can course-correct in the moment instead of reviewing the wreckage afterwards."
          />
          <ul className="mt-6 grid gap-3">
            {[
              "A live, gentle verdict: promising, too close to call, or off track.",
              "Tuned per context — a negotiation rewards composure, a first meeting rewards warmth.",
              "In-the-moment cues when your energy dips or your gaze drifts.",
            ].map((line) => (
              <li key={line} className="flex gap-2.5 text-[14px] leading-relaxed">
                <Check className="mt-0.5 size-4 shrink-0 text-local" />
                <span className="text-muted-foreground">{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <Card className="lg:justify-self-end">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-local/10 px-2.5 py-1 text-[11px] font-medium text-local ring-1 ring-local/20">
              First 3 minutes
            </span>
            <span className="num text-[11px] text-muted-foreground">01:12 / 03:00</span>
          </div>
          <p className="mt-4 flex items-center gap-2 text-xl font-semibold text-local">
            <TrendingUp className="size-5" /> Trending promising
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            Your warmth and energy are above where your fruitful sales calls usually sit by now.
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-[68%] bg-local" />
          </div>
          <div className="mt-5 grid gap-2">
            {[
              ["00:41", "Nice open — warmth landed as approachable."],
              ["01:04", "Voice varied and steady. Keep this pace."],
            ].map(([t, note]) => (
              <div key={t} className="flex gap-3 rounded-lg border border-border p-2.5">
                <span className="num shrink-0 text-[11px] text-primary">{t}</span>
                <span className="text-[13px] text-muted-foreground">{note}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </Section>
  );
}

/* ----------------------------- feature: learns --------------------------- */

function FeatureLearns() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
        <Card className="order-2 lg:order-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Your calibration · Sales calls
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              ["Fruitful avg", "71", "text-local"],
              ["Your threshold", "58", "text-primary"],
              ["Off-track avg", "44", "text-destructive"],
            ].map(([label, val, tone]) => (
              <div key={label} className="rounded-lg bg-secondary/60 py-3">
                <p className={`num text-lg font-semibold ${tone}`}>{val}</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
            After 9 labelled calls, Kivora stopped guessing and started using the line between your
            own good and poor conversations.
          </p>
        </Card>

        <div className="order-1 lg:order-2">
          <SectionHeading
            eyebrow="Gets sharper over time"
            title="It learns you — on your machine."
            lede="After each conversation you log how it actually went. Kivora quietly calibrates to your patterns, so the early read stops being generic and starts being personal. Your data never leaves the device."
          />
          <ul className="mt-6 grid gap-3">
            {[
              "Transparent calibration you can read, not a black box.",
              "Per-conversation-type — your sales baseline isn't your interview baseline.",
              "Stored locally in your browser. No account, no server copy.",
            ].map((line) => (
              <li key={line} className="flex gap-2.5 text-[14px] leading-relaxed">
                <Check className="mt-0.5 size-4 shrink-0 text-local" />
                <span className="text-muted-foreground">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------ how it works ----------------------------- */

function HowItWorks() {
  const steps = [
    ["Pick the moment", "Sales call, 1:1, webinar, practice run — tell Kivora the context."],
    [
      "Everyone consents",
      "Each participant is shown, in plain words, exactly what's measured. Only those who accept are analyzed.",
    ],
    ["Watch it live", "Participation, delivery and an early read update in real time, on-device."],
    ["Log the outcome", "Say how it went. Kivora learns which patterns are worth your time."],
  ];
  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading eyebrow="How it works" title="Set up in under a minute." align="center" />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, body], i) => (
          <div key={title} className="relative">
            <div className="grid size-9 place-items-center rounded-full bg-foreground text-sm font-semibold text-background">
              {i + 1}
            </div>
            <h3 className="mt-4 text-[15px] font-semibold">{title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* -------------------------------- privacy -------------------------------- */

function Privacy() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="surface overflow-hidden">
        <div className="grid gap-8 p-8 lg:grid-cols-[1.1fr_1fr] lg:p-12">
          <div>
            <Eyebrow>Consent-first by design</Eyebrow>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight lg:text-4xl">
              Nobody is measured without saying yes.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              In a meeting, every participant is asked in plain language, on their own device, and
              only the people who accept are ever analyzed. Everything runs in the browser, frames
              are read in memory and discarded, and only anonymous participation metrics — never
              emotions, never a recording — are produced.
            </p>
            <Link
              to="/architecture"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              Read the data architecture <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid content-center gap-3">
            {(
              [
                { icon: ShieldCheck, label: "Everyone is asked first — and can decline" },
                { icon: WifiOff, label: "No video or audio is recorded or uploaded" },
                { icon: Lock, label: "Observable participation — not emotion or identity" },
              ] as const
            ).map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-3 rounded-xl border border-border bg-background p-4"
              >
                <item.icon className="size-5 shrink-0 text-local" />
                <span className="text-[14px] font-medium">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* -------------------------------- voices --------------------------------- */

function Voices() {
  const quotes = [
    [
      "“I finally saw why my demos lose people — I go monotone the second I hit pricing.”",
      "Account executive",
    ],
    [
      "“The 3-minute read is the whole thing. I fix the call while it's still happening.”",
      "Founder, early-stage SaaS",
    ],
    [
      "“It's the only one of these that isn't quietly recording everyone. That mattered to us.”",
      "People & ops lead",
    ],
  ];
  return (
    <Section className="pt-0 lg:pt-0">
      <SectionHeading
        eyebrow="Why delivery beats notes"
        title="What people notice first."
        align="center"
      />
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {quotes.map(([quote, who]) => (
          <Card key={who}>
            <div className="flex gap-0.5 text-warning">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="size-3.5 fill-warning" />
              ))}
            </div>
            <p className="mt-4 text-[15px] leading-relaxed">{quote}</p>
            <p className="mt-4 text-[12px] font-medium text-muted-foreground">— {who}</p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-center text-[11px] text-muted-foreground">
        Illustrative of the use cases Kivora is built for.
      </p>
    </Section>
  );
}

/* ---------------------------------- faq ---------------------------------- */

function Faq() {
  const faqs = [
    [
      "Does Kivora record my meetings?",
      "No. It analyzes your camera and mic in the browser in real time and discards the frames. Nothing is recorded, and nothing is uploaded.",
    ],
    [
      "Does it analyze other people in the meeting?",
      "Only people who explicitly opt in. Every participant is asked on their own device and can decline; anyone who declines is never analyzed. It measures observable participation — like talk-time and attention — never emotions, and it never ranks people.",
    ],
    [
      "Is this reading emotions?",
      "No. Kivora reports observable signals — expression activity, gaze, gesture, voice dynamics — not inner feelings or emotional states. It's a mirror for delivery and participation, not a mind-reader.",
    ],
    [
      "Do I need to install anything?",
      "You can use it in your browser, or add the Chrome extension to run it right inside Google Meet with the same consent-first flow.",
    ],
    [
      "Where is my data stored?",
      "In your browser's local storage, on your device. There is no server copy and no account required.",
    ],
  ];
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
        <SectionHeading eyebrow="FAQ" title="The questions everyone asks." />
        <div className="grid gap-3">
          {faqs.map(([q, a]) => (
            <details
              key={q}
              className="group rounded-xl border border-border bg-background p-4 [&_summary]:cursor-pointer"
            >
              <summary className="flex list-none items-center justify-between gap-3 text-[15px] font-medium">
                {q}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------- final cta ------------------------------- */

function FinalCta() {
  return (
    <Section className="pt-0 lg:pt-0">
      <div className="rounded-[1.75rem] bg-foreground px-8 py-14 text-center lg:px-14 lg:py-20">
        <div>
          <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight text-background lg:text-4xl">
            See how you actually come across.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-background/70">
            No sign-up, no download, nothing recorded. Turn on your camera and watch Kivora read
            your delivery in real time.
          </p>
          <div className="mt-8 flex justify-center">
            <Link
              to="/studio"
              className="inline-flex items-center gap-1.5 rounded-xl bg-background px-6 py-3.5 text-sm font-semibold text-foreground transition-transform hover:-translate-y-px"
            >
              Try the live studio <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </Section>
  );
}
