import type { ReactNode } from 'react';

export type UIProgressTone = 'accent' | 'safe' | 'caution' | 'critical';

export interface UIProgressIndicatorProps {
  label: string;
  value: number;
  max?: number;
  unit?: string;
  tone?: UIProgressTone;
  segments?: number;
  icon?: ReactNode;
  valueLabel?: string;
  className?: string;
}

const TONE_FILL: Record<UIProgressTone, string> = {
  accent: 'bg-[var(--lio-accent-cyan)]',
  safe: 'bg-[var(--lio-status-safe)]',
  caution: 'bg-[var(--lio-status-caution)]',
  critical: 'bg-[var(--lio-status-critical)]',
};

const TONE_TEXT: Record<UIProgressTone, string> = {
  accent: 'text-[var(--lio-accent-cyan)]',
  safe: 'text-[var(--lio-status-safe)]',
  caution: 'text-[var(--lio-status-caution)]',
  critical: 'text-[var(--lio-status-critical)]',
};

/**
 * Precision expedition telemetry progress bar supporting continuous or
 * Dead-Space-inspired segmented suit bars with tabular numeric readouts.
 */
export function UIProgressIndicator({
  label,
  value,
  max = 100,
  unit = '',
  tone = 'accent',
  segments,
  icon,
  valueLabel,
  className = '',
}: UIProgressIndicatorProps) {
  const safeMax = max > 0 ? max : 100;
  const ratio = Math.max(0, Math.min(1, value / safeMax));
  const percent = Math.round(ratio * 100);
  const displayValue =
    valueLabel ?? `${Math.round(value)}${unit ? unit : ''}`;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[var(--lio-text-secondary)] font-medium">
          {icon && (
            <span className={`shrink-0 ${TONE_TEXT[tone]}`} aria-hidden="true">
              {icon}
            </span>
          )}
          <span>{label}</span>
        </span>
        <span className={`lio-tabular text-xs font-semibold ${TONE_TEXT[tone]}`}>
          {displayValue}
        </span>
      </div>

      {segments && segments > 1 ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.round(value)}
          aria-valuemin={0}
          aria-valuemax={safeMax}
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: segments }, (_, index) => {
            const threshold = (index + 1) / segments;
            const filled = ratio >= threshold - 0.5 / segments && ratio > 0;
            return (
              <span
                key={index}
                className={`h-2 rounded-[var(--lio-radius-xs)] border border-[var(--lio-border-subtle)] ${
                  filled ? TONE_FILL[tone] : 'bg-[var(--lio-surface-inset)]'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full rounded-[var(--lio-radius-xs)] bg-[var(--lio-surface-inset)] border border-[var(--lio-border-subtle)] overflow-hidden"
        >
          <div
            className={`h-full origin-left transition-transform duration-[var(--lio-duration-normal)] ease-[var(--lio-ease-standard)] ${TONE_FILL[tone]}`}
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
      )}
    </div>
  );
}
