import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import {
  MarketingShell,
  Section,
  SectionHeading,
  Eyebrow,
} from "@/components/marketing/MarketingShell";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PLANS } from "@/lib/billing/plans";
import { setLocalDemoPro } from "@/lib/billing/entitlement";
import { useAuth, useIsPro, useRefreshAuth } from "@/lib/auth/client";
import { syncSubscription } from "@/lib/auth/auth";
import { createCheckoutSession } from "@/lib/billing/checkout";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Kivora" },
      {
        name: "description",
        content:
          "Start free with live delivery coaching. Upgrade to Pro for the first-3-minutes early read, session insights, unlimited history and the Google Meet extension.",
      },
      { property: "og:title", content: "Kivora pricing" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pricing,
});

function Pricing() {
  const isPro = useIsPro();
  const refreshAuth = useRefreshAuth();
  const [busy, setBusy] = useState(false);

  // Handle the return from Stripe Checkout.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("upgrade");
    if (status === "success") {
      void syncSubscription()
        .catch(() => {})
        .finally(() => void refreshAuth());
      toast.success("You're on Pro", {
        description: "Thanks for upgrading — everything's unlocked.",
      });
      window.history.replaceState({}, "", "/pricing");
    } else if (status === "cancel") {
      toast("Checkout canceled", { description: "No charge was made." });
      window.history.replaceState({}, "", "/pricing");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upgrade() {
    setBusy(true);
    try {
      const res = await createCheckoutSession({ data: { origin: window.location.origin } });
      if ("needsAuth" in res && res.needsAuth) {
        toast("Create an account first", { description: "Sign in to start your subscription." });
        window.location.href = "/signin";
        return;
      }
      if ("configured" in res && res.configured && res.url) {
        window.location.href = res.url;
        return;
      }
      // Stripe/DB not configured in this environment — demo the unlock locally.
      setLocalDemoPro(true);
      await refreshAuth();
      toast.success("Pro unlocked (demo mode)", {
        description: "Add MySQL + Stripe env to take real payments — see .env.example.",
      });
    } catch {
      toast.error("Could not start checkout. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const plan = isPro ? "pro" : "free";

  return (
    <MarketingShell>
      <Section className="py-16 text-center lg:py-24">
        <div className="mx-auto max-w-2xl">
          <Eyebrow>Pricing</Eyebrow>
          <h1 className="mt-3 text-balance text-4xl font-bold tracking-tight lg:text-5xl">
            Coaching is free. The intelligence is Pro.
          </h1>
          <p className="mt-4 text-pretty text-[17px] leading-relaxed text-muted-foreground">
            Try it live on yourself for nothing. Upgrade when you want the early read, the insights
            and the history that make it worth your time.
          </p>
        </div>

        <div className="mx-auto mt-14 grid max-w-4xl gap-5 md:grid-cols-2">
          {PLANS.map((p) => {
            const current = plan === p.id;
            return (
              <div
                key={p.id}
                className={cn(
                  "surface flex flex-col p-7 text-left",
                  p.featured && "ring-2 ring-primary",
                )}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{p.name}</h2>
                  {p.featured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                      <Sparkles className="size-3" /> Most popular
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[13px] text-muted-foreground">{p.tagline}</p>

                <div className="mt-5 flex items-end gap-1.5">
                  <span className="text-4xl font-bold tracking-tight">{p.priceLabel}</span>
                  <span className="mb-1 text-[13px] text-muted-foreground">{p.cadence}</span>
                </div>

                <ul className="mt-6 grid flex-1 gap-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2.5 text-[13.5px] leading-relaxed">
                      <Check className="mt-0.5 size-4 shrink-0 text-local" />
                      <span className="text-muted-foreground">{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-7">
                  {p.id === "free" ? (
                    <a
                      href="/studio"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-white px-5 py-3 text-sm font-semibold transition-colors hover:bg-secondary"
                    >
                      {current && plan === "free" ? "Your current plan" : p.cta}
                    </a>
                  ) : current ? (
                    <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-local/12 px-5 py-3 text-sm font-semibold text-local ring-1 ring-local/20">
                      <Check className="size-4" /> You're on Pro
                    </div>
                  ) : (
                    <button
                      onClick={upgrade}
                      disabled={busy}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                    >
                      {busy ? "Starting checkout…" : p.cta} <ArrowRight className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mx-auto mt-8 max-w-xl text-[12px] leading-relaxed text-muted-foreground">
          Secure payments by Stripe. Cancel anytime. Prices exclude tax where applicable.
        </p>
      </Section>
    </MarketingShell>
  );
}
