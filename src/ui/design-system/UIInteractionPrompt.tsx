import {
  Hand,
  Search,
  Terminal,
  Wrench,
  ScanLine,
} from 'lucide-react';
import type { ContextualInteractionKind } from './ImmersionVisualSpecs';

export interface UIInteractionPromptProps {
  kind?: ContextualInteractionKind;
  actionLabel: string;
  targetName?: string;
  keyLabel?: string;
  distanceMeters?: number;
  touchMode?: boolean;
  onActivate?: () => void;
  className?: string;
}

const KIND_ICON: Record<ContextualInteractionKind, typeof Terminal> = {
  terminal: Terminal,
  scanner: ScanLine,
  repair: Wrench,
  pickup: Hand,
  investigation: Search,
};

/**
 * Restrained diegetic contextual interaction tag supporting keyboard and touch
 * activation without obstructing the central sightline.
 */
export function UIInteractionPrompt({
  kind = 'terminal',
  actionLabel,
  targetName,
  keyLabel = 'F',
  distanceMeters,
  touchMode = false,
  onActivate,
  className = '',
}: UIInteractionPromptProps) {
  const Icon = KIND_ICON[kind];

  return (
    <button
      type="button"
      onClick={onActivate}
      aria-label={
        targetName ? `${actionLabel}: ${targetName}` : actionLabel
      }
      className={`lio-focus-ring pointer-events-auto inline-flex items-center gap-2.5 min-h-[44px] px-3.5 py-2 rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-elevated)] border border-[var(--lio-border-strong)] hover:border-[var(--lio-accent-cyan-border)] text-left cursor-pointer transition-colors duration-[var(--lio-duration-fast)] max-w-full ${className}`}
    >
      <span className="inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-[var(--lio-radius-xs)] bg-[var(--lio-status-caution)] text-[var(--lio-text-inverse)] lio-tabular text-xs font-bold shrink-0">
        {touchMode ? 'TAP' : keyLabel}
      </span>

      <Icon
        className="w-4 h-4 text-[var(--lio-accent-cyan)] shrink-0"
        aria-hidden="true"
      />

      <span className="flex flex-col min-w-0">
        <span className="font-display text-xs font-semibold tracking-[0.04em] text-[var(--lio-text-primary)] leading-tight break-words">
          {actionLabel}
        </span>
        {targetName && (
          <span className="text-[11px] text-[var(--lio-text-secondary)] leading-tight break-words">
            {targetName}
          </span>
        )}
      </span>

      {typeof distanceMeters === 'number' && (
        <span className="lio-tabular text-[11px] text-[var(--lio-accent-cyan)] pl-1 shrink-0">
          {distanceMeters.toFixed(1)}m
        </span>
      )}
    </button>
  );
}
