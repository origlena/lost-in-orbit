import { Radio, Mic, Cpu, Volume2, X } from 'lucide-react';
import {
  ORI_STATE_VISUAL_SPECS,
  type OriOperationalState,
} from './ImmersionVisualSpecs';

export interface UICommunicationIndicatorProps {
  state: OriOperationalState;
  speaker?: string;
  channel?: string;
  message?: string;
  variant?: 'compact' | 'expanded';
  onDismiss?: () => void;
  className?: string;
}

const STATE_ICON: Record<OriOperationalState, typeof Radio> = {
  online: Radio,
  listening: Mic,
  processing: Cpu,
  speaking: Volume2,
};

/**
 * Diegetic ORI communication component supporting all 4 operational states
 * (online, listening, processing, speaking), waveform bar display, and compact
 * vs expanded story dialogue presentation.
 */
export function UICommunicationIndicator({
  state,
  speaker = 'ORI',
  channel = 'Suit Telemetry Link · 142.8 MHz',
  message,
  variant = 'expanded',
  onDismiss,
  className = '',
}: UICommunicationIndicatorProps) {
  const spec = ORI_STATE_VISUAL_SPECS[state];
  const Icon = STATE_ICON[state];

  const toneColor =
    spec.tone === 'caution'
      ? 'text-[var(--lio-status-caution)]'
      : spec.tone === 'accent'
        ? 'text-[var(--lio-accent-cyan)]'
        : 'text-[var(--lio-text-secondary)]';

  const barBg =
    spec.tone === 'caution'
      ? 'bg-[var(--lio-status-caution)]'
      : spec.tone === 'accent'
        ? 'bg-[var(--lio-accent-cyan)]'
        : 'bg-[var(--lio-text-muted)]';

  const waveform = (
    <span
      aria-hidden="true"
      className="inline-flex items-end gap-[2px] h-3.5 shrink-0"
    >
      {spec.waveformBars.map((ratio, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-[1px] ${barBg}`}
          style={{ height: `${Math.round(ratio * 14)}px` }}
        />
      ))}
    </span>
  );

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-ori-state={state}
        className={`pointer-events-auto inline-flex items-center gap-2.5 px-3 py-2 rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-hud)] border border-[var(--lio-border-default)] ${className}`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${toneColor}`} aria-hidden="true" />
        <span className="font-display text-xs font-semibold text-[var(--lio-text-primary)]">
          {speaker}
        </span>
        <span className={`lio-tabular text-[11px] ${toneColor}`}>
          {spec.label}
        </span>
        {waveform}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-ori-state={state}
      className={`pointer-events-auto w-full rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-elevated)] border border-[var(--lio-accent-cyan-border)] shadow-[var(--lio-shadow-hud)] px-4 py-3 flex flex-col gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${toneColor}`} aria-hidden="true" />
          <span className="font-display text-xs font-semibold tracking-[0.06em] uppercase text-[var(--lio-text-primary)]">
            {speaker}
          </span>
          <span aria-hidden="true" className="text-[var(--lio-text-muted)]">
            ·
          </span>
          <span className={`lio-tabular text-[11px] ${toneColor}`}>
            {spec.label}
          </span>
          {waveform}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline lio-tabular text-[11px] text-[var(--lio-text-muted)]">
            {channel}
          </span>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss ORI transmission"
              className="lio-focus-ring min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-[var(--lio-radius-xs)] text-[var(--lio-text-muted)] hover:text-[var(--lio-text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {message && (
        <p className="text-sm text-[var(--lio-text-primary)] leading-relaxed break-words">
          {message}
        </p>
      )}
    </div>
  );
}
