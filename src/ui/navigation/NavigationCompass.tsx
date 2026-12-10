/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { NavigationGuidance } from '../../gameplay/navigation/NavigationGuidanceSystem';

interface NavigationCompassProps {
  guidance: NavigationGuidance | null;
}

export const NavigationCompass: React.FC<NavigationCompassProps> = ({ guidance }) => {
  const clampedOffset = guidance
    ? Math.max(-72, Math.min(72, guidance.bearingDegrees * 0.8))
    : 0;

  return (
    <div
      data-testid="hud-compass"
      className="hud-panel rounded-sm px-3.5 py-1.5 border border-sky-400/35 flex flex-col items-center gap-1 pointer-events-none"
    >
      <div className="flex items-center gap-3 font-mono-hud text-[11px] tracking-[0.08em] uppercase">
        <span className="text-sky-300 font-semibold">
          {guidance ? guidance.cardinalDirection : 'N'}
        </span>
        {guidance && (
          <>
            <span className="text-slate-500">·</span>
            <span className="text-slate-100 truncate max-w-[200px]">
              {guidance.targetName}
            </span>
            <span className="text-amber-300 font-semibold">
              {guidance.distance}m
            </span>
          </>
        )}
      </div>
      {guidance && (
        <div className="w-40 h-1 bg-[#070c1a] rounded-full overflow-hidden border border-slate-700/70 relative">
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1px] bg-slate-500/50"
          />
          <div
            className="absolute top-0 bottom-0 w-2 rounded-full bg-[#f59e0b] transition-transform duration-75"
            style={{
              left: '50%',
              transform: `translateX(-50%) translateX(${clampedOffset}px)`,
            }}
          />
        </div>
      )}
    </div>
  );
};
