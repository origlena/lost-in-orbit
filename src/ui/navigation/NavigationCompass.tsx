/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Compass, Radio, X } from 'lucide-react';
import type { HybridNavigationHudState } from '../../navigation/NavigationManager';
import type { NavigationGuidance } from '../../gameplay/navigation/NavigationGuidanceSystem';

interface NavigationCompassProps {
  hybridNavigation?: HybridNavigationHudState | null;
  guidance?: NavigationGuidance | null;
  onClearGuidance?: () => void;
  compact?: boolean;
}

const CARDINAL_MARKS: Array<{ deg: number; label: string; major: boolean }> = [
  { deg: 0, label: 'N', major: true },
  { deg: 45, label: 'NE', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 135, label: 'SE', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 225, label: 'SW', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 315, label: 'NW', major: false },
];

function wrapRelativeDeg(targetDeg: number, headingDeg: number): number {
  return ((targetDeg - headingDeg + 540) % 360) - 180;
}

export const NavigationCompass: React.FC<NavigationCompassProps> = ({
  hybridNavigation,
  guidance,
  onClearGuidance,
  compact = false,
}) => {
  const heading = hybridNavigation ? hybridNavigation.headingDegrees : 0;
  const sector = hybridNavigation
    ? hybridNavigation.compassSector
    : guidance?.cardinalDirection ?? 'N';
  const activeGuidance = hybridNavigation?.activeGuidance ?? null;
  const nearby = hybridNavigation?.nearbyLandmark ?? null;
  const signal = hybridNavigation?.signal ?? null;
  const mode = hybridNavigation?.mode ?? 'hybrid';

  const tapeWidthPx = compact ? 156 : 228;
  const pxPerDeg = tapeWidthPx / 150; // 150-degree field of view on compass ribbon

  const guidanceOffsetPx = activeGuidance
    ? Math.max(
        -(tapeWidthPx * 0.45),
        Math.min(tapeWidthPx * 0.45, activeGuidance.relativeAngleDegrees * pxPerDeg)
      )
    : null;

  const nearbyOffsetPx =
    !activeGuidance && nearby && Math.abs(nearby.relativeAngleDegrees) <= 72
      ? nearby.relativeAngleDegrees * pxPerDeg
      : null;

  const showSignalBar = Boolean(signal && signal.detected);
  const signalBars = signal ? Math.max(1, Math.min(5, Math.ceil(signal.intensity * 5))) : 0;

  return (
    <div
      data-testid="hud-compass"
      data-nav-mode={mode}
      data-has-guidance={activeGuidance ? 'true' : 'false'}
      className="hud-panel rounded-sm px-2.5 sm:px-3 py-1.5 border border-sky-400/30 flex flex-col items-center gap-1 pointer-events-none select-none"
    >
      {/* Top Row: Heading tape + live tabular degree readout */}
      <div className="flex items-center gap-2">
        <span className="font-mono-hud text-[10px] tracking-[0.08em] uppercase text-sky-300 font-semibold tabular-nums min-w-[34px] text-right">
          {String(heading).padStart(3, '0')}°
        </span>

        <div
          className="relative h-4 overflow-hidden border-x border-slate-700/70 bg-[#060b17]/80"
          style={{ width: `${tapeWidthPx}px` }}
          aria-label={`Compass heading ${heading} degrees ${sector}`}
        >
          {/* Center lubber hairline */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1px] bg-sky-400/50"
          />

          {/* Cardinal ticks */}
          {CARDINAL_MARKS.map((mark) => {
            const rel = wrapRelativeDeg(mark.deg, heading);
            if (Math.abs(rel) > 78) return null;
            const offset = rel * pxPerDeg;
            return (
              <span
                key={mark.label}
                className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 font-mono-hud leading-none ${
                  mark.major
                    ? 'text-[10px] font-bold text-slate-100'
                    : 'text-[9px] text-slate-400'
                }`}
                style={{ left: `${tapeWidthPx * 0.5 + offset}px` }}
              >
                {mark.label}
              </span>
            );
          })}

          {/* Subtle nearby discovered landmark pip (only when visible and not obscured by active guidance) */}
          {nearbyOffsetPx !== null && (
            <div
              aria-hidden="true"
              className="absolute bottom-0.5 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-sky-300/80"
              style={{ left: `${tapeWidthPx * 0.5 + nearbyOffsetPx}px` }}
            />
          )}

          {/* Optional temporary/assisted guidance chevron (NEVER shown in default idle Hybrid or Immersive mode) */}
          {guidanceOffsetPx !== null && (
            <div
              data-testid="hud-compass-guidance-pip"
              aria-hidden="true"
              className="absolute top-0.5 bottom-0.5 -translate-x-1/2 w-2 rounded-[1px] bg-[#f59e0b]"
              style={{ left: `${tapeWidthPx * 0.5 + guidanceOffsetPx}px` }}
            />
          )}
        </div>

        <span className="font-mono-hud text-[10px] tracking-[0.08em] uppercase text-slate-300 min-w-[22px]">
          {sector}
        </span>
      </div>

      {/* Compact Contextual Row: Active Guidance OR Nearby Landmark + Signal Telemetry */}
      {(activeGuidance || (!activeGuidance && nearby && !compact) || (showSignalBar && signal)) && (
        <div className="flex items-center justify-center gap-2 text-[10px] font-mono-hud max-w-[330px] leading-tight">
          {activeGuidance ? (
            <div
              data-testid="hud-active-guidance"
              className="flex items-center gap-1.5 text-amber-200 min-w-0"
            >
              <Compass className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate font-semibold max-w-[140px]">
                {activeGuidance.targetLabel}
              </span>
              <span className="text-amber-300 tabular-nums shrink-0">
                {activeGuidance.isSameLayer
                  ? `${activeGuidance.distanceMeters}m`
                  : activeGuidance.layer === 'underground'
                    ? 'BELOW'
                    : 'ABOVE'}
              </span>
              {activeGuidance.isTemporary && onClearGuidance && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-clear-guidance"
                  aria-label="Clear temporary guidance"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearGuidance();
                  }}
                  className="pointer-events-auto p-0.5 rounded-sm text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            nearby &&
            !compact && (
              <div
                data-testid="hud-nearby-landmark"
                className="flex items-center gap-1 text-slate-300 min-w-0"
              >
                <span className="text-sky-300/90 truncate max-w-[130px]">
                  {nearby.label}
                </span>
                <span className="text-slate-400 tabular-nums shrink-0">
                  {nearby.distanceMeters}m
                </span>
              </div>
            )
          )}

          {showSignalBar && signal && (activeGuidance || (nearby && !compact)) && (
            <span className="text-slate-600" aria-hidden="true">
              |
            </span>
          )}

          {showSignalBar && signal && (
            <div
              data-testid="hud-signal-indicator"
              className="flex items-center gap-1 text-cyan-200 shrink-0"
            >
              <Radio className="w-3 h-3 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="tabular-nums font-semibold text-cyan-300">
                {signal.frequencyMhz.toFixed(1)}
              </span>
              <span className="flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((bar) => (
                  <span
                    key={bar}
                    className={`w-[2.5px] rounded-[1px] ${
                      bar <= signalBars ? 'bg-cyan-300' : 'bg-slate-700'
                    }`}
                    style={{ height: `${3 + bar * 1.3}px` }}
                  />
                ))}
              </span>
              <span className="text-slate-300 uppercase">
                {signal.canRecordNow
                  ? 'Scan [X]'
                  : signal.directionalCue === 'below'
                    ? 'Below'
                    : signal.directionalCue === 'above'
                      ? 'Above'
                      : signal.compassSector ?? signal.rangeBand}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
