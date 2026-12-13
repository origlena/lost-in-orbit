import {
  AlertTriangle,
  CheckCircle2,
  OctagonAlert,
  Radio,
  ShieldOff,
} from 'lucide-react';

export type UIStatusTone =
  | 'safe'
  | 'accent'
  | 'caution'
  | 'critical'
  | 'offline';

export interface UIStatusIndicatorProps {
  label: string;
  tone?: UIStatusTone;
  detail?: string;
  className?: string;
}

const TONE_STYLES: Record<
  UIStatusTone,
  { colorClass: string; Icon: typeof CheckCircle2 }
> = {
  safe: { colorClass: 'text-[var(--lio-status-safe)]', Icon: CheckCircle2 },
  accent: { colorClass: 'text-[var(--lio-accent-cyan)]', Icon: Radio },
  caution: {
    colorClass: 'text-[var(--lio-status-caution)]',
    Icon: AlertTriangle,
  },
  critical: {
    colorClass: 'text-[var(--lio-status-critical)]',
    Icon: OctagonAlert,
  },
  offline: { colorClass: 'text-[var(--lio-text-muted)]', Icon: ShieldOff },
};

/**
 * Non-hue-only status readout pairing an explicit lucide-react icon and text
 * label (never a decorative dot or color-only signal).
 */
export function UIStatusIndicator({
  label,
  tone = 'accent',
  detail,
  className = '',
}: UIStatusIndicatorProps) {
  const { colorClass, Icon } = TONE_STYLES[tone];

  return (
    <div
      className={`inline-flex items-center gap-1.5 min-w-0 text-xs ${className}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${colorClass}`} aria-hidden="true" />
      <span className={`font-medium ${colorClass} whitespace-nowrap`}>
        {label}
      </span>
      {detail && (
        <>
          <span aria-hidden="true" className="text-[var(--lio-text-muted)]">
            ·
          </span>
          <span className="lio-tabular text-[11px] text-[var(--lio-text-secondary)] break-words">
            {detail}
          </span>
        </>
      )}
    </div>
  );
}
