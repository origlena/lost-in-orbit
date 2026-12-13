import type { ReactNode } from 'react';

export interface UISectionHeaderProps {
  title: string;
  kicker?: string;
  subtitle?: string;
  action?: ReactNode;
  headingId?: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

/**
 * Clean expedition section header using natural title/uppercase display rules
 * without code-comment prefixes or decorative pulsing dots.
 */
export function UISectionHeader({
  title,
  kicker,
  subtitle,
  action,
  headingId,
  as = 'h2',
  className = '',
}: UISectionHeaderProps) {
  const HeadingTag = as;

  return (
    <div
      className={`flex items-start justify-between gap-3 pb-3 border-b border-[var(--lio-border-subtle)] ${className}`}
    >
      <div className="min-w-0 flex flex-col gap-0.5">
        {kicker && (
          <div className="lio-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--lio-accent-cyan)]">
            {kicker}
          </div>
        )}
        <HeadingTag
          id={headingId}
          className="font-display text-base sm:text-lg font-semibold tracking-[0.04em] text-[var(--lio-text-primary)] leading-snug break-words"
        >
          {title}
        </HeadingTag>
        {subtitle && (
          <p className="text-xs text-[var(--lio-text-secondary)] leading-relaxed break-words">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
