import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, CreditCard, Loader2, LogOut, RefreshCw, Sparkles, Video } from "lucide-react";
import { MarketingShell, Section, Eyebrow } from "@/components/marketing/MarketingShell";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth, useIsPro, useRefreshAuth } from "@/lib/auth/client";
import { signOut, syncSubscription } from "@/lib/auth/auth";
import { createBillingPortalSession } from "@/lib/billing/portal";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [{ title: "Your account — Kivora" }, { name: "robots", content: "noindex" }],
  }),
  component: Account,
});

function Account() {
  const { user, isLoading } = useAuth();
  const isPro = useIsPro();
  const refreshAuth = useRefreshAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<null | "portal" | "signout" | "sync">(null);

  if (isLoading) {
    return (
      <MarketingShell>
        <Section className="py-24 text-center">
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
        </Section>
      </MarketingShell>
    );
  }

  if (!user) {
    return (
      <MarketingShell>
        <Section className="py-24 text-center">
          <h1 className="text-xl font-semibold">You're signed out</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to view your account.</p>
          <Link
            to="/signin"
            className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Sign in
          </Link>
        </Section>
      </MarketingShell>
    );
  }

  async function manageBilling() {
    setBusy("portal");
    try {
      const res = await createBillingPortalSession({ data: { origin: window.location.origin } });
      if ("configured" in res && res.configured && res.url) {
        window.location.href = res.url;
        return;
      }
      if ("noCustomer" in res) {
        toast("No billing history yet", { description: "Upgrade to Pro to set up billing." });
        return;
      }
      toast("Billing isn't configured in this environment.");
    } catch {
      toast.error("Couldn't open the billing portal.");
    } finally {
      setBusy(null);
    }
  }

  async function refreshStatus() {
    setBusy("sync");
    try {
      await syncSubscription();
      await refreshAuth();
      toast.success("Subscription status refreshed.");
    } catch {
      toast.error("Couldn't refresh status.");
    } finally {
      setBusy(null);
    }
  }

  async function doSignOut() {
    setBusy("signout");
    try {
      await signOut();
      await refreshAuth();
      toast.success("Signed out.");
      void navigate({ to: "/" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <MarketingShell>
      <Section className="py-12 lg:py-16">
        <Eyebrow>Your account</Eyebrow>
        <h1 className="mt-2.5 text-3xl font-bold tracking-tight">Account & subscription</h1>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_1fr]">
          {/* profile */}
          <div className="surface p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-full bg-primary/12 text-lg font-bold uppercase text-primary">
                {user.email.charAt(0)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.email}</p>
                <p className="text-[12px] text-muted-foreground">
                  {user.isAdmin ? "Administrator" : "Member"}
                </p>
              </div>
            </div>

            <button
              onClick={doSignOut}
              disabled={busy === "signout"}
              className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary disabled:opacity-60"
            >
              {busy === "signout" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              Sign out
            </button>
          </div>

          {/* plan */}
          <div className={cn("surface p-6", isPro && "ring-2 ring-primary")}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Your plan</p>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold uppercase",
                  isPro ? "bg-local/12 text-local" : "bg-secondary text-muted-foreground",
                )}
              >
                {isPro ? "Pro" : "Free"}
              </span>
            </div>

            {isPro ? (
              <>
                <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
                  You have full access — early read, session insights, unlimited history and the
                  Meet extension.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    onClick={manageBilling}
                    disabled={busy === "portal"}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                  >
                    {busy === "portal" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CreditCard className="size-4" />
                    )}
                    Manage billing
                  </button>
                  <button
                    onClick={refreshStatus}
                    disabled={busy === "sync"}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary disabled:opacity-60"
                  >
                    <RefreshCw className={cn("size-4", busy === "sync" && "animate-spin")} />{" "}
                    Refresh
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
                  You're on the free plan. Upgrade for the first-3-minutes early read, session
                  insights, unlimited history and the Google Meet extension.
                </p>
                <Link
                  to="/pricing"
                  className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <Sparkles className="size-4" /> Upgrade to Pro
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
          >
            <Video className="size-4" /> Open the live studio
          </Link>
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
          >
            Your history <ArrowRight className="size-4" />
          </Link>
        </div>
      </Section>
    </MarketingShell>
  );
}
