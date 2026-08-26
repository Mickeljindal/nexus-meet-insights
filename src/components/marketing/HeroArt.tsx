import { FACE_PATH } from "./KivoraLogo";

/**
 * The hero illustration: a right-facing profile rendered as nested topographic
 * outlines, with a live waveform threading through it and sensed accent points
 * on brow, eye and mouth. Hand-built vector art so the page has a real graphic
 * centrepiece instead of another flat card.
 */
export function HeroArt({ className }: { className?: string }) {
  const cx = 31;
  const cy = 31;
  const ink = "oklch(0.23 0.018 62)";
  const indigo = "oklch(0.51 0.2 279)";
  const coral = "oklch(0.66 0.17 34)";
  const teal = "oklch(0.56 0.11 190)";

  const ring = (scale: number, stroke: string, width: number, opacity: number) => (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})`}>
      <path
        d={FACE_PATH}
        fill="none"
        stroke={stroke}
        strokeWidth={width / scale}
        opacity={opacity}
      />
    </g>
  );

  return (
    <svg viewBox="0 0 64 72" className={className} fill="none" aria-hidden="true">
      {/* warm blob backdrop */}
      <ellipse cx="33" cy="30" rx="27" ry="28" fill="var(--coral-soft)" opacity="0.55" />
      <ellipse cx="24" cy="24" rx="15" ry="15" fill={indigo} opacity="0.08" />

      {/* topographic nested profiles */}
      {ring(1.34, coral, 1, 0.35)}
      {ring(1.17, indigo, 1.1, 0.5)}
      {ring(1, ink, 1.6, 1)}

      {/* filled face with subtle two-tone */}
      <path d={FACE_PATH} fill={indigo} opacity="0.1" />

      {/* sensed points */}
      <g>
        <circle cx="33" cy="26" r="1.7" fill={coral} />
        <circle cx="34.5" cy="37" r="1.4" fill={teal} />
        <circle cx="27" cy="21" r="1.1" fill={indigo} />
        <path
          d="M33 26 L46 20"
          stroke={coral}
          strokeWidth="0.5"
          strokeDasharray="1 1.4"
          opacity="0.7"
        />
        <path
          d="M34.5 37 L47 41"
          stroke={teal}
          strokeWidth="0.5"
          strokeDasharray="1 1.4"
          opacity="0.7"
        />
      </g>

      {/* waveform threading below */}
      <g stroke={teal} strokeWidth="1.4" strokeLinecap="round" fill="none">
        <path d="M6 62 Q10 62 12 62" opacity="0.5" />
        <path
          d="M6 62 h4 l2 -7 l2 12 l2 -18 l2 22 l2 -14 l2 9 l2 -5 l2 3 h4 l2 -9 l2 14 l2 -6 h6"
          transform="translate(0 0)"
        />
      </g>

      {/* corner scan ticks */}
      <g stroke={ink} strokeWidth="1.2" strokeLinecap="round" opacity="0.55">
        <path d="M8 12 v-5 h5" />
        <path d="M56 12 v-5 h-5" />
      </g>
    </svg>
  );
}
