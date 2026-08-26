import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { useIsPro } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

/**
 * Gates a Pro-only feature. Free users see a locked panel with an upgrade CTA
 * instead of the content; Pro users see the content unchanged.
 */
export function PaywallGate({
  title,
  blurb,
  className,
  children,
}: {
  title: string;
  blurb: string;
  className?: string;
  children: React.ReactNode;
}) {
  const isPro = useIsPro();
  if (isPro) return <>{children}</>;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-secondary/40 p-6 text-center",
        className,
      )}
    >
      <div className="mx-auto grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
        <Lock className="size-5" />
      </div>
      <p className="mt-4 text-sm font-semibold">{title}</p>
      <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
        {blurb}
      </p>
      <Link
        to="/pricing"
        className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Upgrade to Pro
      </Link>
      <p className="mt-3 text-[11px] text-muted-foreground">Free while you're trying Kivora out.</p>
    </div>
  );
}
