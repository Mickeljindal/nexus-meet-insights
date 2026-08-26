/**
 * Freemium plan definitions. The paid tier gates the "intelligence" — history,
 * the early-read prediction and session insights — while the live coaching
 * itself stays free, which is the natural try-before-you-buy surface.
 */

export type PlanId = "free" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  priceLabel: string;
  cadence: string;
  tagline: string;
  cta: string;
  featured?: boolean;
  features: string[];
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    priceLabel: "$0",
    cadence: "forever",
    tagline: "Everything you need to try it on yourself.",
    cta: "Start free",
    features: [
      "Live studio — real-time expression, voice & gesture",
      "Presence meter and live coaching cues",
      "Your last 3 sessions",
      "On-device, consent-first, nothing recorded",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceLabel: "$19",
    cadence: "per month",
    tagline: "The intelligence that makes it worth it.",
    cta: "Upgrade to Pro",
    featured: true,
    features: [
      "Everything in Free",
      "Unlimited session history",
      "The first-3-minutes early read & prediction",
      "Session insights and what-to-fix takeaways",
      "Personal calibration that learns your patterns",
      "Google Meet Chrome extension",
      "Export reports",
    ],
  },
];

export const PRO_PLAN = PLANS.find((p) => p.id === "pro")!;
