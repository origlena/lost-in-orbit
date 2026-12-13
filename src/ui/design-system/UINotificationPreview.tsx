import {
  AlertTriangle,
  Compass,
  Package,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';
import type { NotificationCategory } from './NotificationArchitecture';
import { NOTIFICATION_REGION_POLICIES } from './NotificationArchitecture';

export interface UINotificationPreviewProps {
  category: NotificationCategory;
  title: string;
  body?: string;
  metadata?: string;
  repeatCount?: number;
  onAcknowledge?: () => void;
  onInspect?: () => void;
  className?: string;
}

const CATEGORY_VISUALS: Record<
  NotificationCategory,
  {
    border: string;
    accentText: string;
    label: string;
    Icon: typeof Package;
  }
> = {
  toast: {
    border: 'border-[var(--lio-border-default)]',
    accentText: 'text-[var(--lio-text-secondary)]',
    label: 'Inventory & System',
    Icon: Package,
  },
  mission: {
    border: 'border-[var(--lio-accent-cyan-border)]',
    accentText: 'text-[var(--lio-accent-cyan)]',
    label: 'Mission Update',
    Icon: Compass,
  },
  discovery: {
    border: 'border-[var(--lio-status-safe-border)]',
    accentText: 'text-[var(--lio-status-safe)]',
    label: 'Expedition Discovery',
    Icon: Sparkles,
  },
  critical: {
    border: 'border-[var(--lio-status-critical-border)]',
    accentText: 'text-[var(--lio-status-critical)]',
    label: 'Critical Warning',
    Icon: AlertTriangle,
  },
  communication: {
    border: 'border-[var(--lio-accent-cyan-border)]',
    accentText: 'text-[var(--lio-accent-cyan)]',
    label: 'Transmission',
    Icon: Radio,
  },
  cinematic: {
    border: 'border-[var(--lio-border-strong)]',
    accentText: 'text-[var(--lio-status-caution)]',
    label: 'Chapter Transition',
    Icon: Compass,
  },
};

/**
 * Unified notification card implementing non-clipping text wrapping, semantic
 * ARIA live regions, and non-hue-only category icons across all 6 UI-3 tiers.
 */
export function UINotificationPreview({
  category,
  title,
  body,
  metadata,
  repeatCount = 1,
  onAcknowledge,
  onInspect,
  className = '',
}: UINotificationPreviewProps) {
  const policy = NOTIFICATION_REGION_POLICIES[category];
  const visual = CATEGORY_VISUALS[category];
  const Icon = visual.Icon;

  return (
    <div
      role={policy.ariaRole}
      aria-live={policy.ariaLive}
      data-notification-category={category}
      data-notification-region={policy.region}
      className={`pointer-events-auto w-full rounded-[var(--lio-radius-sm)] bg-[var(--lio-surface-elevated)] border ${visual.border} shadow-[var(--lio-shadow-hud)] px-3.5 py-2.5 flex items-start gap-3 ${className}`}
    >
      <Icon
        className={`w-4 h-4 mt-0.5 shrink-0 ${visual.accentText}`}
        aria-hidden="true"
      />

      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <span
            className={`lio-tabular text-[11px] font-medium uppercase tracking-[0.08em] ${visual.accentText}`}
          >
            {visual.label}
          </span>
          {metadata && (
            <span className="lio-tabular text-[11px] text-[var(--lio-text-muted)]">
              {metadata}
            </span>
          )}
        </div>

        <div className="font-display text-sm font-semibold text-[var(--lio-text-primary)] leading-snug break-words">
          {title}
          {repeatCount > 1 && (
            <span className="lio-tabular ml-2 text-xs text-[var(--lio-accent-cyan)]">
              ×{repeatCount}
            </span>
          )}
        </div>

        {body && (
          <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed break-words">
            {body}
          </p>
        )}

        {(onInspect || (category === 'critical' && onAcknowledge)) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onInspect && (
              <button
                type="button"
                onClick={onInspect}
                className="lio-focus-ring min-h-[36px] px-2.5 py-1 rounded-[var(--lio-radius-xs)] border border-[var(--lio-border-default)] hover:border-[var(--lio-accent-cyan-border)] text-xs text-[var(--lio-accent-cyan)] cursor-pointer"
              >
                Inspect Entry
              </button>
            )}
            {category === 'critical' && onAcknowledge && (
              <button
                type="button"
                onClick={onAcknowledge}
                className="lio-focus-ring min-h-[36px] px-2.5 py-1 rounded-[var(--lio-radius-xs)] border border-[var(--lio-status-critical-border)] bg-[var(--lio-status-critical-bg)] hover:bg-[var(--lio-status-critical)] text-xs font-medium text-[var(--lio-text-primary)] cursor-pointer"
              >
                Acknowledge Alert
              </button>
            )}
          </div>
        )}
      </div>

      {onAcknowledge && category !== 'critical' && (
        <button
          type="button"
          onClick={onAcknowledge}
          aria-label={`Dismiss ${title}`}
          className="lio-focus-ring min-w-[36px] min-h-[36px] -mr-1 -mt-0.5 inline-flex items-center justify-center rounded-[var(--lio-radius-xs)] text-[var(--lio-text-muted)] hover:text-[var(--lio-text-primary)] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
