import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface UIIconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  label: string;
  active?: boolean;
  tone?: 'default' | 'accent' | 'caution' | 'critical';
  size?: 'sm' | 'md';
}

const TONE_CLASSES: Record<
  NonNullable<UIIconButtonProps['tone']>,
  { idle: string; active: string }
> = {
  default: {
    idle: 'bg-[var(--lio-surface-elevated)] border-[var(--lio-border-default)] text-[var(--lio-text-secondary)] hover:text-[var(--lio-text-primary)] hover:border-[var(--lio-border-strong)]',
    active:
      'bg-[var(--lio-accent-cyan-dim)] border-[var(--lio-accent-cyan-border)] text-[var(--lio-accent-cyan)]',
  },
  accent: {
    idle: 'bg-[var(--lio-surface-elevated)] border-[var(--lio-accent-cyan-border)] text-[var(--lio-accent-cyan)] hover:bg-[var(--lio-accent-cyan-dim)]',
    active:
      'bg-[var(--lio-accent-cyan)] border-[var(--lio-accent-cyan)] text-[var(--lio-text-inverse)]',
  },
  caution: {
    idle: 'bg-[var(--lio-surface-elevated)] border-[var(--lio-status-caution-border)] text-[var(--lio-status-caution)] hover:bg-[var(--lio-status-caution-bg)]',
    active:
      'bg-[var(--lio-status-caution)] border-[var(--lio-status-caution)] text-[var(--lio-text-inverse)]',
  },
  critical: {
    idle: 'bg-[var(--lio-surface-elevated)] border-[var(--lio-status-critical-border)] text-[var(--lio-status-critical)] hover:bg-[var(--lio-status-critical-bg)]',
    active:
      'bg-[var(--lio-status-critical)] border-[var(--lio-status-critical)] text-[var(--lio-text-primary)]',
  },
};

/**
 * Touch-accessible icon button meeting >= 44px mobile touch targets and clear
 * keyboard focus visibility.
 */
export function UIIconButton({
  icon,
  label,
  active = false,
  tone = 'default',
  size = 'md',
  disabled = false,
  className = '',
  type = 'button',
  ...rest
}: UIIconButtonProps) {
  const sizeClass =
    size === 'sm' ? 'min-w-[40px] min-h-[40px] p-2' : 'min-w-[44px] min-h-[44px] p-2.5';
  const palette = TONE_CLASSES[tone];

  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={active || undefined}
      title={rest.title ?? label}
      disabled={disabled}
      className={`lio-focus-ring inline-flex items-center justify-center rounded-[var(--lio-radius-sm)] border transition-colors duration-[var(--lio-duration-fast)] shrink-0 ${sizeClass} ${
        active ? palette.active : palette.idle
      } ${
        disabled
          ? 'opacity-45 cursor-not-allowed pointer-events-none'
          : 'cursor-pointer active:scale-[0.97]'
      } ${className}`}
      {...rest}
    >
      {icon}
    </button>
  );
}
