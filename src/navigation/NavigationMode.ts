/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Three-tier player-selectable navigation assistance modes for LOST IN ORBIT.
 * - immersive: Minimalist exploration using natural landmarks, physical cues, compass heading, and scanner telemetry.
 * - hybrid (default): Cinematic exploration with optional contextual hints, discovery-based map, and temporary guidance on request.
 * - assisted: Stronger directional guidance and clearer objective assistance for accessibility while still respecting discovery states.
 */
export type NavigationMode = 'immersive' | 'hybrid' | 'assisted';

export const DEFAULT_NAVIGATION_MODE: NavigationMode = 'hybrid';

export const ALL_NAVIGATION_MODES: readonly NavigationMode[] = [
  'immersive',
  'hybrid',
  'assisted',
] as const;

export interface NavigationModeCapabilities {
  mode: NavigationMode;
  label: string;
  shortLabel: string;
  description: string;
  /** Whether compass shows cardinal ticks and live numeric heading */
  showCompassHeading: boolean;
  /** Whether subtle nearby discovered landmark names appear on compass */
  showNearbyLandmarkCue: boolean;
  /** Whether 142.8 MHz / anomaly signal strength indicator shows on HUD when detected */
  showSignalIndicator: boolean;
  /** Whether a permanent objective directional arrow is shown automatically (ONLY true in assisted) */
  autoShowObjectiveDirection: boolean;
  /** Whether temporary guidance / temporary waypoints can be requested */
  allowTemporaryGuidance: boolean;
  /** Whether temporary guidance automatically clears after reaching target or completing objective */
  autoClearTemporaryGuidance: boolean;
  /** Maximum contextual hint escalation level (1..4) */
  maxHintLevel: 1 | 2 | 3 | 4;
  /** Whether ORI offers subtle unsolicited environmental observations on new milestones */
  allowProactiveOriObservation: boolean;
}

export const NAVIGATION_MODE_CAPABILITIES: Record<
  NavigationMode,
  NavigationModeCapabilities
> = {
  immersive: {
    mode: 'immersive',
    label: 'Immersive Exploration',
    shortLabel: 'Immersive',
    description:
      'Minimal HUD. Navigate by natural landmarks, compass heading, and manual signal scanning with no automatic markers.',
    showCompassHeading: true,
    showNearbyLandmarkCue: false,
    showSignalIndicator: true,
    autoShowObjectiveDirection: false,
    allowTemporaryGuidance: false,
    autoClearTemporaryGuidance: true,
    maxHintLevel: 2,
    allowProactiveOriObservation: false,
  },
  hybrid: {
    mode: 'hybrid',
    label: 'Hybrid Exploration (Default)',
    shortLabel: 'Hybrid',
    description:
      'Curiosity-driven exploration with a discovery map, subtle signal cues, and optional temporary guidance when requested.',
    showCompassHeading: true,
    showNearbyLandmarkCue: true,
    showSignalIndicator: true,
    autoShowObjectiveDirection: false,
    allowTemporaryGuidance: true,
    autoClearTemporaryGuidance: true,
    maxHintLevel: 4,
    allowProactiveOriObservation: true,
  },
  assisted: {
    mode: 'assisted',
    label: 'Assisted Navigation',
    shortLabel: 'Assisted',
    description:
      'Clearer directional guidance on the compass and full progressive ORI assistance while preserving world discovery.',
    showCompassHeading: true,
    showNearbyLandmarkCue: true,
    showSignalIndicator: true,
    autoShowObjectiveDirection: true,
    allowTemporaryGuidance: true,
    autoClearTemporaryGuidance: true,
    maxHintLevel: 4,
    allowProactiveOriObservation: true,
  },
};

export function isValidNavigationMode(value: unknown): value is NavigationMode {
  return value === 'immersive' || value === 'hybrid' || value === 'assisted';
}

export function normalizeNavigationMode(value: unknown): NavigationMode {
  return isValidNavigationMode(value) ? value : DEFAULT_NAVIGATION_MODE;
}

export function getNavigationModeCapabilities(
  mode: NavigationMode
): NavigationModeCapabilities {
  return NAVIGATION_MODE_CAPABILITIES[normalizeNavigationMode(mode)];
}
