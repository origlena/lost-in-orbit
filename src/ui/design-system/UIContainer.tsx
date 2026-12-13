import type { CSSProperties, ReactNode } from 'react';
import type { HudCustomizationSettings } from './HudCustomizationContract';
import { computeHudCssVars } from './HudCustomizationContract';

export interface UIContainerProps {
  children: ReactNode;
  variant?: 'hud' | 'page' | 'modal';
  customization?: HudCustomizationSettings;
  safeArea?: boolean;
  className?: string;
  style?: CSSProperties;
  'data-testid'?: string;
}

/**
 * Top-level safe-area and HUD customization aware layout shell.
 * Applies scale/opacity variables and accessibility data attributes cleanly
 * without introducing backdrop filters or interfering with WebGL input.
 */
export function UIContainer({
  children,
  variant = 'hud',
  customization,
  safeArea = true,
  className = '',
  style,
  'data-testid': testId,
}: UIContainerProps) {
  const customVars = customization ? computeHudCssVars(customization) : {};
  const mergedStyle: CSSProperties = {
    ...(customVars as CSSProperties),
    ...(customization && variant === 'hud'
      ? {
          opacity: customization.hudVisible ? customization.hudOpacity : 0,
        }
      : undefined),
    ...style,
  };

  const baseClass =
    variant === 'hud'
      ? 'fixed inset-0 pointer-events-none select-none flex flex-col justify-between'
      : variant === 'modal'
        ? 'fixed inset-0 pointer-events-auto flex items-center justify-center'
        : 'relative w-full min-h-full';

  return (
    <div
      data-testid={testId}
      data-lio-reduced-motion={customization?.reducedMotion ? 'true' : undefined}
      data-lio-high-contrast={
        customization?.highContrastMode ? 'true' : undefined
      }
      className={`${baseClass} ${safeArea ? 'lio-safe-pad' : ''} ${className}`}
      style={mergedStyle}
    >
      {children}
    </div>
  );
}
