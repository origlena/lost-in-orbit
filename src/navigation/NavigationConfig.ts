/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DEFAULT_NAVIGATION_MODE, NavigationMode } from './NavigationMode';

export interface NavigationConfig {
  defaultMode: NavigationMode;
  /** World meters per map sector cell used to record surveyed terrain */
  sectorSizeMeters: number;
  /** Radius (m) around player where terrain sectors become surveyed */
  surveyRadiusMeters: number;
  /** Default radius (m) at which a landmark transitions UNKNOWN -> SURVEYED via line-of-sight/horizon scan */
  defaultSurveyedRadius: number;
  /** Default radius (m) at which a landmark transitions SURVEYED -> DISCOVERED upon arrival */
  defaultDiscoveryRadius: number;
  /** Default radius (m) at which scanning or interacting marks landmark INVESTIGATED */
  defaultInvestigationRadius: number;
  /** Distance (m) at which a temporary guidance waypoint considers the player arrived and clears */
  temporaryGuidanceArrivalRadius: number;
  /** Maximum active duration (seconds) for a temporary guidance hint in Hybrid mode before fading */
  temporaryGuidanceMaxDurationSec: number;
  /** Maximum walkable slope (rise/run) allowed when evaluating safe surface route hints */
  maxSafeRouteSlope: number;
  /** Primary canonical mysterious harmonic frequency in MHz */
  primarySignalFrequencyMhz: number;
  /** Cooldown (seconds) before repeating the same contextual hint ID */
  hintRepeatCooldownSec: number;
  /** Minimum interval (seconds) between unsolicited ORI contextual observations */
  oriObservationCooldownSec: number;
  /** Map zoom limits */
  mapMinZoom: number;
  mapMaxZoom: number;
  mapDefaultZoom: number;
  /** Maximum custom player map markers */
  maxPlayerMarkers: number;
}

export const DEFAULT_NAVIGATION_CONFIG: Readonly<NavigationConfig> = Object.freeze({
  defaultMode: DEFAULT_NAVIGATION_MODE,
  sectorSizeMeters: 16,
  surveyRadiusMeters: 34,
  defaultSurveyedRadius: 68,
  defaultDiscoveryRadius: 24,
  defaultInvestigationRadius: 12,
  temporaryGuidanceArrivalRadius: 11,
  temporaryGuidanceMaxDurationSec: 90,
  maxSafeRouteSlope: 0.72,
  primarySignalFrequencyMhz: 142.8,
  hintRepeatCooldownSec: 45,
  oriObservationCooldownSec: 30,
  mapMinZoom: 0.55,
  mapMaxZoom: 3.0,
  mapDefaultZoom: 1.0,
  maxPlayerMarkers: 16,
});

export function createNavigationConfig(
  overrides?: Partial<NavigationConfig>
): NavigationConfig {
  return {
    ...DEFAULT_NAVIGATION_CONFIG,
    ...(overrides ?? {}),
  };
}
