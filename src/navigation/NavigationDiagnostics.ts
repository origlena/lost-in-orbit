/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NavigationMode } from './NavigationMode';
import { SignalReading } from './SignalNavigationSystem';
import { ActiveGuidance } from './RouteGuidance';
import { LandmarkLayer } from './LandmarkRegistry';

export interface NavigationDiagnosticsSnapshot {
  mode: NavigationMode;
  activeLayer: LandmarkLayer;
  landmarks: {
    total: number;
    unknown: number;
    surveyed: number;
    discovered: number;
    investigated: number;
  };
  surveyedSectors: {
    surface: number;
    underground: number;
  };
  playerMarkerCount: number;
  recordedSignalCount: number;
  signalDetected: boolean;
  signalFrequencyMhz: number;
  signalIntensity: number;
  signalRangeBand: SignalReading['rangeBand'];
  hasActiveGuidance: boolean;
  activeGuidanceKind: ActiveGuidance['kind'] | null;
  activeGuidanceTarget: string | null;
  activeGuidanceTemporary: boolean;
  hintRequestCount: number;
  updateCount: number;
  lastUpdateMs: number;
  disposed: boolean;
}

export class NavigationDiagnostics {
  private updateCount = 0;
  private lastUpdateMs = 0;

  public recordUpdateTiming(durationMs: number): void {
    this.updateCount++;
    this.lastUpdateMs = Number(durationMs.toFixed(3));
  }

  public getTiming(): { updateCount: number; lastUpdateMs: number } {
    return {
      updateCount: this.updateCount,
      lastUpdateMs: this.lastUpdateMs,
    };
  }

  public reset(): void {
    this.updateCount = 0;
    this.lastUpdateMs = 0;
  }
}
