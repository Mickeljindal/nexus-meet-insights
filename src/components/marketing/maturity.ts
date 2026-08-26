/**
 * Shared capability-maturity vocabulary for the marketing pages.
 *
 * Kept out of the component module so React Fast Refresh keeps working, and so
 * there is exactly one definition of what "shipped" versus "simulated" means
 * across the site.
 */

export type Maturity = "shipped" | "simulated" | "planned";

export const MATURITY_COPY: Record<Maturity, { label: string; cls: string; hint: string }> = {
  shipped: {
    label: "Working today",
    cls: "bg-local/12 text-local ring-local/30",
    hint: "Implemented and covered by tests you can run.",
  },
  simulated: {
    label: "Simulated",
    cls: "bg-warning/12 text-warning ring-warning/30",
    hint: "The interface is real; the underlying engine is a seeded stand-in.",
  },
  planned: {
    label: "Planned",
    cls: "bg-secondary text-muted-foreground ring-border",
    hint: "Designed, not yet built.",
  },
};
