import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MATURITY_COPY, type Maturity } from "./maturity";
import { KivoraLogo } from "./KivoraLogo";
import { useAuth } from "@/lib/auth/client";

const NAV = [
  { to: "/how-it-works", label: "How it works" },
  { to: "/scoring", label: "Scoring" },
  { to: "/studio", label: "Live studio" },
  { to: "/pricing", label: "Pricing" },
  { to: "/architecture", label: "Privacy" },
] as const;

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="theme-light relative min-h-screen text-foreground"
      style={{ backgroundColor: "oklch(0.994 0.003 286)" }}
    >
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 lg:px-8">
          <Link to="/" className="shrink-0">
            <KivoraLogo className="h-11" />
          </Link>

          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-lg px-3 py-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-foreground [&.active]:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <AccountNav />
            <button
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className="grid size-9 place-items-center rounded-lg border border-border md:hidden"
            >
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {open ? (
          <nav className="border-t border-border/70 px-5 py-3 md:hidden">
            <ul className="grid gap-1">
              {[...NAV, { to: "/dashboard", label: "Open app" } as const].map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <main>{children}</main>

      <footer className="border-t border-border/70 bg-secondary/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.6fr_1fr_1fr] lg:px-8">
          <div>
            <KivoraLogo className="h-10" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Real-time delivery coaching from your expression, gesture and voice — processed
              entirely on your device. Read the room, then read yourself.
            </p>
          </div>

          <FooterCol
            title="Product"
            links={[
              ["/studio", "Live studio"],
              ["/how-it-works", "How it works"],
              ["/scoring", "Scoring"],
              ["/dashboard", "Open the app"],
            ]}
          />
          <FooterCol
            title="Trust"
            links={[
              ["/architecture", "Privacy & data"],
              ["/roadmap", "What's real"],
              ["/history", "Your history"],
            ]}
          />
        </div>

        <div className="border-t border-border/70">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 lg:px-8">
            <p className="text-[12px] text-muted-foreground">
              © {new Date().getFullYear()} Kivora. Independent project, not affiliated with Google
              or Zoom.
            </p>
            <p className="text-[12px] font-medium text-muted-foreground">
              On-device · No uploads · Consent-first
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Account-aware header actions: signed-out shows sign-in + CTA; signed-in shows Account (+ Admin). */
function AccountNav() {
  const { user } = useAuth();

  if (user) {
    return (
      <>
        {user.isAdmin ? (
          <Link
            to="/admin"
            className="hidden rounded-lg px-3 py-2 text-[13.5px] font-semibold text-primary transition-colors hover:text-primary/80 lg:block"
          >
            Admin
          </Link>
        ) : null}
        <Link
          to="/account"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-3 py-1.5 text-[13.5px] font-semibold transition-colors hover:bg-secondary"
        >
          <span className="grid size-6 place-items-center rounded-full bg-primary/12 text-[11px] font-bold uppercase text-primary">
            {user.email.charAt(0)}
          </span>
          Account
        </Link>
      </>
    );
  }

  return (
    <>
      <Link
        to="/signin"
        className="hidden rounded-lg px-3 py-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-foreground lg:block"
      >
        Sign in
      </Link>
      <Link
        to="/studio"
        className="hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:inline-flex"
      >
        Get started free <ArrowRight className="size-3.5" />
      </Link>
    </>
  );
}

function FooterCol({ title, links }: { title: string; links: Array<readonly [string, string]> }) {
  return (
    <div>
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <ul className="mt-3 grid gap-2">
        {links.map(([to, label]) => (
          <li key={to}>
            <Link to={to} className="text-[13px] text-muted-foreground hover:text-foreground">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------- primitives ------------------------------ */

export function Section({
  children,
  className,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("px-5 py-16 lg:px-8 lg:py-24", className)}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-primary">{children}</p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lede,
  align = "left",
}: {
  eyebrow?: string;
  title: string;
  lede?: string;
  align?: "left" | "center";
}) {
  return (
    <header className={cn("max-w-3xl", align === "center" && "mx-auto text-center")}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight lg:text-[2.6rem] lg:leading-[1.1]">
        {title}
      </h2>
      {lede ? (
        <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted-foreground lg:text-base">
          {lede}
        </p>
      ) : null}
    </header>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return <div className={cn("surface p-5 lg:p-6", className)}>{children}</div>;
}

export type { Maturity };

export function MaturityPill({
  level,
  className,
}: {
  level: Maturity;
  className?: string | undefined;
}) {
  const { label, cls } = MATURITY_COPY[level];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
        cls,
        className,
      )}
    >
      {label}
    </span>
  );
}

export function CodeFigure({ caption, children }: { caption?: string; children: React.ReactNode }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-[oklch(0.2_0.03_274)] shadow-panel">
      <pre className="num overflow-x-auto p-4 text-[11.5px] leading-relaxed text-[oklch(0.92_0.01_274)]">
        {children}
      </pre>
      {caption ? (
        <figcaption className="border-t border-white/10 px-4 py-2 text-[11px] text-[oklch(0.7_0.02_274)]">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function CtaRow({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <Link
        to="/studio"
        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-3.5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Try it free <ArrowRight className="size-4" />
      </Link>
      <Link
        to="/how-it-works"
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-6 py-3.5 text-[15px] font-semibold transition-colors hover:bg-secondary"
      >
        See how it works
      </Link>
    </div>
  );
}
