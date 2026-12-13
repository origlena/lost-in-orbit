/**
 * LOST IN ORBIT — EXPEDITION INTERFACE DESIGN TOKENS (STAGE UI-1)
 *
 * Single TypeScript source of truth mirroring tokens.css so layout math,
 * preview tooling, and automated design-system tests share exact values.
 */

export const LIO_COLORS = {
  background: {
    void: '#06090f',
    graphite: '#0b1017',
    navy: '#0e1622',
    charcoal: '#131c28',
  },
  surface: {
    hud: 'rgba(11, 16, 23, 0.86)',
    elevated: 'rgba(16, 23, 33, 0.94)',
    inset: 'rgba(7, 11, 17, 0.92)',
    scrim: 'rgba(6, 9, 15, 0.84)',
  },
  accent: {
    cyan: '#67d4e8',
    cyanHover: '#8be2f2',
    cyanDim: 'rgba(103, 212, 232, 0.14)',
    cyanBorder: 'rgba(103, 212, 232, 0.42)',
  },
  text: {
    primary: '#eef3f8',
    secondary: '#a8b7c9',
    muted: '#6f8096',
    inverse: '#06090f',
  },
  status: {
    caution: '#e5a93c',
    cautionBg: 'rgba(229, 169, 60, 0.14)',
    cautionBorder: 'rgba(229, 169, 60, 0.48)',
    critical: '#d9534f',
    criticalBg: 'rgba(217, 83, 79, 0.16)',
    criticalBorder: 'rgba(217, 83, 79, 0.54)',
    safe: '#4db888',
    safeBg: 'rgba(77, 184, 136, 0.14)',
    safeBorder: 'rgba(77, 184, 136, 0.46)',
  },
  border: {
    subtle: 'rgba(168, 183, 201, 0.16)',
    default: 'rgba(168, 183, 201, 0.24)',
    strong: 'rgba(168, 183, 201, 0.38)',
    focus: '#67d4e8',
  },
} as const;

export const LIO_TYPOGRAPHY = {
  families: {
    display: "'Chakra Petch', system-ui, sans-serif",
    sans: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },
  scale: {
    displayXl: 'clamp(2rem, 4vw, 3.25rem)',
    displayLg: 'clamp(1.375rem, 2.2vw, 1.875rem)',
    title: '1.125rem',
    section: '0.875rem',
    body: '0.9375rem',
    bodySm: '0.8125rem',
    caption: '0.75rem',
    micro: '0.6875rem',
  },
} as const;

export const LIO_SPACING = {
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px',
} as const;

export const LIO_RADIUS = {
  xs: '2px',
  sm: '4px',
  md: '6px',
} as const;

export const LIO_ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;

export const LIO_MOTION = {
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  durationMs: {
    fast: 120,
    normal: 180,
    slow: 280,
  },
} as const;

export const LIO_Z_INDEX = {
  canvas: 0,
  visor: 10,
  hud: 20,
  notifications: 25,
  prompts: 30,
  modal: 40,
  overlay: 50,
  criticalTop: 60,
} as const;

export const LIO_BREAKPOINTS = {
  mobileSmallWidth: 360,
  mobilePortraitWidth: 390,
  tabletWidth: 768,
  desktopWidth: 1440,
  desktopWideWidth: 1920,
  landscapeShortHeight: 500,
} as const;

export const LIO_SAFE_AREA = {
  minEdgePaddingPx: 12,
  minTouchTargetPx: 44,
  minDesktopTargetPx: 40,
  topCssVar: '--lio-safe-top',
  rightCssVar: '--lio-safe-right',
  bottomCssVar: '--lio-safe-bottom',
  leftCssVar: '--lio-safe-left',
} as const;

export const LIO_CSS_VARIABLES = [
  '--lio-bg-void',
  '--lio-bg-graphite',
  '--lio-bg-navy',
  '--lio-bg-charcoal',
  '--lio-surface-hud',
  '--lio-surface-elevated',
  '--lio-surface-inset',
  '--lio-accent-cyan',
  '--lio-text-primary',
  '--lio-text-secondary',
  '--lio-text-muted',
  '--lio-status-caution',
  '--lio-status-critical',
  '--lio-status-safe',
  '--lio-border-subtle',
  '--lio-border-default',
  '--lio-border-strong',
  '--lio-border-focus',
  '--lio-font-display',
  '--lio-font-sans',
  '--lio-font-mono',
  '--lio-hud-scale',
  '--lio-hud-opacity',
  '--lio-safe-top',
  '--lio-safe-right',
  '--lio-safe-bottom',
  '--lio-safe-left',
] as const;
