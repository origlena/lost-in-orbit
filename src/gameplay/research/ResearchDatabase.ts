/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { INITIAL_RESEARCH_ENTRIES, ResearchEntry, SerializedResearchState } from './ResearchTypes';

export class ResearchDatabase {
  private state: SerializedResearchState;

  constructor(state: SerializedResearchState) {
    this.state = state;
  }

  public getEntries(): ResearchEntry[] {
    const now = Date.now();
    return INITIAL_RESEARCH_ENTRIES.map((entry) => {
      const discovered = !!this.state.databaseEntries[entry.id];
      return {
        ...entry,
        discovered,
        discoveredAt: discovered ? now : undefined,
      };
    });
  }

  public unlockEntry(id: string): boolean {
    const found = INITIAL_RESEARCH_ENTRIES.some((e) => e.id === id);
    if (!found) return false;
    if (!this.state.databaseEntries[id]) {
      this.state.databaseEntries[id] = true;
      if (!this.state.scannedTargetIds.includes(id)) {
        this.state.scannedTargetIds.push(id);
      }
      return true;
    }
    return false;
  }

  public isUnlocked(id: string): boolean {
    return !!this.state.databaseEntries[id];
  }
}
