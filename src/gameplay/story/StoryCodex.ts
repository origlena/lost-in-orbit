/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface StoryCodexEntry {
  id: string;
  category: 'CHARACTERS' | 'EXPEDITIONS' | 'LOCATIONS' | 'RESEARCH' | 'SIGNALS' | 'EVENTS';
  title: string;
  summary: string;
  details: string;
  unlocked: boolean;
}

export const INITIAL_STORY_CODEX_ENTRIES: Omit<StoryCodexEntry, 'unlocked'>[] = [
  {
    id: 'codex_nova7',
    category: 'LOCATIONS',
    title: 'Planet NOVA-7',
    summary: 'A desolate, ice-crusted exoplanet marked by volatile atmospheric storms and subterranean thermal anomalies.',
    details: 'NOVA-7 was cataloged during the Outer Rim Survey of 2138. Surface atmospheric pressure is 0.4 atm with heavy radiation belts requiring hardened suit telemetry.',
  },
  {
    id: 'codex_helios_four',
    category: 'EXPEDITIONS',
    title: 'The Helios-Four Mission',
    summary: 'A federal research expedition sent to NOVA-7 to investigate subsurface crystal resonance and sub-glacial thermal vents.',
    details: 'Helios-Four established Outpost-04 before communications abruptly ceased following the activation of an unknown sub-glacial vault.',
  },
  {
    id: 'codex_vance',
    category: 'CHARACTERS',
    title: 'Dr. Evelyn Vance',
    summary: 'Lead engineer and scientific director of the Helios-Four research initiative.',
    details: 'Dr. Vance left behind encrypted access protocols and data fragments warning subsequent explorers of the 142.8 MHz anomalous signal source.',
  },
  {
    id: 'codex_signal_142',
    category: 'SIGNALS',
    title: 'The 142.8 MHz Transmission',
    summary: 'A repeating artificial signal discovered via the Outpost-04 communication array.',
    details: 'Analysis confirms the transmission carries structured navigational data and warning telemetry from beneath the northern ice shelf.',
  },
  {
    id: 'codex_nav_core',
    category: 'RESEARCH',
    title: 'The Lost Navigation Core',
    summary: 'Advanced quantum navigation archive recovered from the Sub-Glacial Research Complex.',
    details: 'Contains pre-calculated Sol-Earth jump coordinates and automated flight telemetry necessary to restore spacecraft launch readiness.',
  },
];

export interface SerializedStoryCodexState {
  unlockedCodexIds: string[];
}

export function createDefaultStoryCodexState(): SerializedStoryCodexState {
  return {
    unlockedCodexIds: ['codex_nova7', 'codex_helios_four'],
  };
}
