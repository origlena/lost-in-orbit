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
  {
    id: 'codex_crystal_network',
    category: 'RESEARCH',
    title: 'NOVA-7 Crystalline Resonance Network',
    summary: 'Aether Crystal formations across NOVA-7 respond directly to 142.8 MHz electromagnetic oscillations.',
    details: 'Field measurements show crystalline lattices in the eastern basin act as natural acoustic and electromagnetic conduits linking surface ridges to the subglacial strata.',
  },
  {
    id: 'codex_frozen_caves',
    category: 'LOCATIONS',
    title: 'Frozen Valley & Ice Caverns',
    summary: 'Subsurface glacial fissures carrying amplified acoustic echoes and signs of Helios-Four surveys.',
    details: 'Caverns west of Outpost-04 preserve abandoned expedition survey equipment and acoustic signatures tied to deeper artificial chambers.',
  },
  {
    id: 'codex_subglacial_facility',
    category: 'LOCATIONS',
    title: 'Sub-Glacial Research Complex (-18m)',
    summary: 'Multi-wing Helios-Four facility sealed beneath Sector-B of Outpost-04.',
    details: 'Housing Cryo Storage, Geo Lab, Restricted Observation, and the Deep Monitoring Chamber, the facility anchored Helios-Four’s study of subglacial harmonic emissions.',
  },
  {
    id: 'codex_the_ancient',
    category: 'EVENTS',
    title: 'The Ancient',
    summary: 'A rare, colossal subglacial organism deeply coupled with NOVA-7’s crystalline ecosystem.',
    details: 'Biological telemetry indicates The Ancient operates in symbiotic resonance with NOVA-7’s crystalline substrates rather than aggression, shedding new light on the 142.8 MHz phenomenon.',
  },
  {
    id: 'codex_return_voyage',
    category: 'EVENTS',
    title: 'Return Trajectory & Orbital Resolution',
    summary: 'Synthesis of the Saturn Escape Corridor 04-A calculations and deep-space 142.8 MHz harmonic resolution.',
    details: 'Integrating the recovered Navigation Core into Aethelgard-IV and resolving the quarantine recall drift in orbit clears the final course back toward Earth.',
  },
];

export interface StoryCodexDiscoveryContext {
  chapterId: string;
  chapterTitle: string;
  reason: string;
}

export interface StoryCodexChapterSummary {
  chapterId: string;
  chapterNumber: number;
  title: string;
  endingSummary: string;
}

export interface SerializedStoryCodexState {
  unlockedCodexIds: string[];
  entryContexts?: Record<string, StoryCodexDiscoveryContext>;
  chapterSummaries?: Record<string, StoryCodexChapterSummary>;
}

export function createDefaultStoryCodexState(): SerializedStoryCodexState {
  return {
    unlockedCodexIds: ['codex_nova7', 'codex_helios_four'],
    entryContexts: {
      codex_nova7: {
        chapterId: 'ch01_the_last_descent',
        chapterTitle: 'The Last Descent',
        reason: 'Orbital entry dossier',
      },
      codex_helios_four: {
        chapterId: 'ch01_the_last_descent',
        chapterTitle: 'The Last Descent',
        reason: 'Expedition background archive',
      },
    },
    chapterSummaries: {},
  };
}

export function unlockCodexEntry(
  state: SerializedStoryCodexState,
  codexId: string,
  context?: StoryCodexDiscoveryContext
): boolean {
  const valid = INITIAL_STORY_CODEX_ENTRIES.some((entry) => entry.id === codexId);
  if (!valid) return false;

  let changed = false;
  if (!state.unlockedCodexIds.includes(codexId)) {
    state.unlockedCodexIds.push(codexId);
    changed = true;
  }

  if (context) {
    if (!state.entryContexts) {
      state.entryContexts = {};
    }
    if (!state.entryContexts[codexId]) {
      state.entryContexts[codexId] = { ...context };
      changed = true;
    }
  }

  return changed;
}

export function registerCodexChapterSummary(
  state: SerializedStoryCodexState,
  summary: StoryCodexChapterSummary
): boolean {
  if (!state.chapterSummaries) {
    state.chapterSummaries = {};
  }
  const existing = state.chapterSummaries[summary.chapterId];
  if (
    existing &&
    existing.endingSummary === summary.endingSummary &&
    existing.title === summary.title
  ) {
    return false;
  }
  state.chapterSummaries[summary.chapterId] = { ...summary };
  return true;
}

