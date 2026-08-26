import { cn } from "@/lib/utils";

/** Shared right-facing face-profile path (64x64 space), used by the hero art. */
export const FACE_PATH =
  "M31 13C23 13 18 19 18 28C18 32 19 36 21 40C22 43 23 47 27 48C30 49 33 48 34 45C34.6 43.2 34 41 35.2 40C36.4 39 34 38 34 37C36 36 39.2 36 40.4 34C41.4 32.6 39 31 38 30C40 28 42 26 41 22C40 16 37 13 31 13Z";

/**
 * The official Kivora logo (horizontal lockup, mark + wordmark), served from
 * public/kivora-logo.png. Sized by height so the aspect ratio is preserved.
 */
export function KivoraLogo({ className }: { className?: string }) {
  return (
    <img
      src="/kivora-logo.png"
      alt="Kivora"
      className={cn("h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}
