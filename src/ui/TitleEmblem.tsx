interface TitleEmblemProps {
  compact?: boolean;
}

/**
 * Bespoke inline SVG orbital lockup matching the exoplanet survival aesthetic.
 */
export function TitleEmblem({ compact = false }: TitleEmblemProps) {
  return (
    <div className={compact ? 'flex items-center gap-3' : 'flex flex-col items-start gap-4'}>
      <svg
        width={compact ? 40 : 64}
        height={compact ? 40 : 64}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer orbital trajectory */}
        <ellipse
          cx="32"
          cy="32"
          rx="27"
          ry="11"
          transform="rotate(-24 32 32)"
          stroke="#F59E0B"
          strokeWidth="2"
          strokeOpacity="0.88"
        />
        {/* Inner telemetry arc */}
        <circle
          cx="32"
          cy="32"
          r="20"
          stroke="#94B3E6"
          strokeWidth="1.25"
          strokeDasharray="4 4"
          strokeOpacity="0.45"
        />
        {/* Exoplanet body */}
        <circle cx="32" cy="32" r="12" fill="#132245" stroke="#CBD8F5" strokeWidth="1.75" />
        {/* Lit crescent highlight */}
        <path
          d="M25 22.5A12 12 0 0 1 43.2 28.5A10.5 10.5 0 0 0 23.5 39A12 12 0 0 1 25 22.5Z"
          fill="#E2EBFF"
          fillOpacity="0.28"
        />
        {/* Stranded orbital satellite marker */}
        <circle cx="52" cy="23" r="3" fill="#F59E0B" />
      </svg>

      {compact ? (
        <span className="font-display text-lg font-bold tracking-[0.14em] text-slate-100 uppercase">
          Lost in Orbit
        </span>
      ) : (
        <div className="flex flex-col">
          <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-[0.06em] text-slate-50 leading-[0.98] hud-text-shadow">
            LOST IN ORBIT
          </h1>
          <div className="mt-3 h-[2px] w-28 bg-[#f59e0b]" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
