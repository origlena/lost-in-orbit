import { OxygenWarningLevel } from '../gameplay/survival/OxygenSystem';

interface FirstPersonVisorOverlayProps {
  oxygenWarning: OxygenWarningLevel;
  inSafeZone: boolean;
}

/**
 * Subtle peripheral helmet visor rim, glass specular curve, and low-oxygen rim feedback
 * rendered ONLY in First-Person gameplay mode. Leaves the center viewport completely clear
 * and avoids heavy backdrop-filter blurs.
 */
export function FirstPersonVisorOverlay({
  oxygenWarning,
  inSafeZone,
}: FirstPersonVisorOverlayProps) {
  const isDanger =
    !inSafeZone &&
    (oxygenWarning === 'critical' || oxygenWarning === 'depleted');
  const isLow = !inSafeZone && oxygenWarning === 'low';

  const rimColor = isDanger
    ? 'rgba(239, 68, 68, 0.28)'
    : isLow
      ? 'rgba(245, 158, 11, 0.2)'
      : 'rgba(56, 189, 248, 0.12)';

  return (
    <div
      data-testid="fp-visor-overlay"
      aria-hidden="true"
      className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden"
    >
      {/* Subtle curved helmet periphery framing */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 88% at 50% 50%, rgba(5,8,20,0) 70%, rgba(5,10,24,0.34) 92%, rgba(2,5,14,0.72) 100%)',
        }}
      />

      {/* Faint visor glass reflection arc along upper edge & corner brackets */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1000 600"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M 110 26 Q 500 -4 890 26"
          stroke={rimColor}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M 180 584 Q 500 604 820 584"
          stroke={rimColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 32 135 Q 14 300 32 465"
          stroke={rimColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 968 135 Q 986 300 968 465"
          stroke={rimColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
