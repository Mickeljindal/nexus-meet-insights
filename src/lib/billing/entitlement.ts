/**
 * Local "demo Pro" flag.
 *
 * This is ONLY used when there's no database/Stripe configured (e.g. local dev),
 * so the paywall UX can be exercised without a backend. When MySQL + Stripe are
 * configured, the real plan comes from the server (see auth/client.ts). Never
 * treat this as a security boundary.
 */
const KEY = "kivora.demo_pro.v1";

export function localDemoPro(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setLocalDemoPro(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}
