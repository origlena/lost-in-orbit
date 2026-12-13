import type { HTMLAttributes, ReactNode } from 'react';

export type UIPanelVariant =
  | 'hud'
  | 'surface'
  | 'elevated'
  | 'inset'
  | 'caution'
  | 'critical'
  | 'safe';

export type UIPanelPadding = 'none' | 'sm' | 'md' | 'lg';

export interface UIPanelProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: UIPanelVariant;
  padding?: UIPanelPadding;
  interactive?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<UIPanelVariant, string> = {
  hud: 'bg-[var(--lio-surface-hud)] border border-[var(--lio-border-default)] shadow-[var(--lio-shadow-hud)]',
  surface:
    'bg-[var(--lio-bg-graphite)] border border-[var(--lio-border-subtle)]',
  elevated:
    'bg-[var(--lio-surface-elevated)] border border-[var(--lio-border-strong)] shadow-[var(--lio-shadow-modal)]',
  inset:
    'bg-[var(--lio-surface-inset)] border border-[var(--lio-border-subtle)]',
  caution:
    'bg-[var(--lio-surface-elevated)] border border-[var(--lio-status-caution-border)]',
  critical:
    'bg-[var(--lio-surface-elevated)] border border-[var(--lio-status-critical-border)]',
  safe: 'bg-[var(--lio-surface-elevated)] border border-[var(--lio-status-safe-border)]',
};

const PADDING_CLASSES: Record<UIPanelPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5 sm:p-6',
};

/**
 * Restrained expedition equipment panel using crisp 1px structural borders,
 * deep graphite surfaces, and zero backdrop-filter blur over WebGL.
 */
export function UIPanel({
  children,
  variant = 'hud',
  padding = 'md',
  interactive = false,
  className = '',
  ...rest
}: UIPanelProps) {
  return (
    <div
      className={`rounded-[var(--lio-radius-sm)] text-[var(--lio-text-primary)] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${
        interactive ? 'pointer-events-auto' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
