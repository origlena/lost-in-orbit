import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type UIActionButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'caution'
  | 'danger';

export interface UIActionButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: UIActionButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  shortcut?: string;
}

const VARIANT_CLASSES: Record<UIActionButtonVariant, string> = {
  primary:
    'bg-[var(--lio-accent-cyan)] hover:bg-[var(--lio-accent-cyan-hover)] text-[var(--lio-text-inverse)] border border-[var(--lio-accent-cyan)] font-semibold',
  secondary:
    'bg-[var(--lio-surface-elevated)] hover:bg-[var(--lio-bg-charcoal)] text-[var(--lio-text-primary)] border border-[var(--lio-border-default)] hover:border-[var(--lio-accent-cyan-border)]',
  ghost:
    'bg-transparent hover:bg-[var(--lio-bg-charcoal)] text-[var(--lio-text-secondary)] hover:text-[var(--lio-text-primary)] border border-transparent hover:border-[var(--lio-border-subtle)]',
  caution:
    'bg-[var(--lio-status-caution)] hover:brightness-110 text-[var(--lio-text-inverse)] border border-[var(--lio-status-caution)] font-semibold',
  danger:
    'bg-[var(--lio-status-critical-bg)] hover:bg-[var(--lio-status-critical)] text-[var(--lio-text-primary)] border border-[var(--lio-status-critical-border)]',
};

const SIZE_CLASSES: Record<NonNullable<UIActionButtonProps['size']>, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-sm',
};

/**
 * Primary and secondary expedition action button. Enforces single-line control
 * labels, accessible touch targets, and crisp focus states.
 */
export function UIActionButton({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  shortcut,
  disabled = false,
  className = '',
  type = 'button',
  ...rest
}: UIActionButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`lio-focus-ring inline-flex items-center justify-center gap-2 rounded-[var(--lio-radius-sm)] font-display tracking-[0.04em] whitespace-nowrap shrink-0 transition-colors duration-[var(--lio-duration-fast)] ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        disabled
          ? 'opacity-45 cursor-not-allowed pointer-events-none'
          : 'cursor-pointer active:scale-[0.98]'
      } ${className}`}
      {...rest}
    >
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{children}</span>
      {shortcut && (
        <span className="lio-tabular text-[11px] opacity-75 px-1.5 py-0.5 rounded-[var(--lio-radius-xs)] border border-current/25 leading-none">
          {shortcut}
        </span>
      )}
    </button>
  );
}
