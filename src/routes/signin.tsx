import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { MarketingShell, Section } from "@/components/marketing/MarketingShell";
import { toast } from "sonner";
import { signIn, signUp } from "@/lib/auth/auth";
import { useRefreshAuth } from "@/lib/auth/client";

export const Route = createFileRoute("/signin")({
  head: () => ({
    meta: [
      { title: "Sign in — Kivora" },
      { name: "description", content: "Sign in or create your Kivora account." },
    ],
  }),
  component: SignIn,
});

function SignIn() {
  const navigate = useNavigate();
  const refreshAuth = useRefreshAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const fn = mode === "signin" ? signIn : signUp;
      await fn({ data: { email, password } });
      await refreshAuth();
      toast.success(mode === "signin" ? "Welcome back" : "Account created");
      void navigate({ to: "/pricing" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <MarketingShell>
      <Section className="py-16 lg:py-24">
        <div className="mx-auto max-w-md">
          <div className="surface p-7">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              <h1 className="text-lg font-semibold">
                {mode === "signin" ? "Sign in to Kivora" : "Create your account"}
              </h1>
            </div>
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              {mode === "signin"
                ? "Welcome back — pick up where you left off."
                : "Free to start. Upgrade to Pro whenever you're ready."}
            </p>

            <form onSubmit={submit} className="mt-6 grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-[12px] font-medium text-muted-foreground">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-lg border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary/50"
                  placeholder="you@company.com"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-[12px] font-medium text-muted-foreground">Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-lg border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary/50"
                  placeholder="At least 8 characters"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    {mode === "signin" ? "Sign in" : "Create account"}
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </form>

            <button
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="mt-4 text-center text-[13px] text-muted-foreground hover:text-foreground"
            >
              {mode === "signin"
                ? "New here? Create an account"
                : "Already have an account? Sign in"}
            </button>
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
            Your password is hashed with scrypt and never stored in plain text. Sessions are
            http-only cookies.
          </p>
        </div>
      </Section>
    </MarketingShell>
  );
}
