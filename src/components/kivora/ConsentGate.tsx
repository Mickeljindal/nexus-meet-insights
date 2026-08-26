import { Check, ShieldCheck, X } from "lucide-react";
import { CONSENT_DISCLOSURE } from "@/lib/kivora/consent";

/**
 * A blocking, plain-language consent dialog. Analysis cannot begin until the
 * person reads what happens and explicitly accepts. Declining is a first-class
 * choice, not a dead end.
 */
export function ConsentGate({
  open,
  onAccept,
  onDecline,
}: {
  open: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-panel">
        <div className="flex items-start gap-3 border-b border-border p-5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold leading-snug">{CONSENT_DISCLOSURE.title}</h2>
            <p className="mt-1 text-[12px] text-muted-foreground">
              You're in control. This runs only if you say yes.
            </p>
          </div>
        </div>

        <div className="grid gap-4 p-5">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
              What it does
            </p>
            <ul className="mt-2 grid gap-1.5">
              {CONSENT_DISCLOSURE.does.map((line) => (
                <li key={line} className="flex gap-2 text-[13px] leading-relaxed">
                  <Check className="mt-0.5 size-4 shrink-0 text-local" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
              What it never does
            </p>
            <ul className="mt-2 grid gap-1.5">
              {CONSENT_DISCLOSURE.doesNot.map((line) => (
                <li
                  key={line}
                  className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground"
                >
                  <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="rounded-lg bg-secondary/60 p-3 text-[12px] leading-relaxed text-muted-foreground">
            {CONSENT_DISCLOSURE.note}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border p-5 sm:flex-row sm:justify-end">
          <button
            onClick={onDecline}
            className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
          >
            No thanks
          </button>
          <button
            onClick={onAccept}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            I understand — turn it on
          </button>
        </div>
      </div>
    </div>
  );
}
