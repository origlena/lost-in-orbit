/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { KNOWN_WORLD_LOCATIONS, LocationDiscovery, SerializedNavigationState } from './NavigationTypes';

export class ExplorationTracker {
  private state: SerializedNavigationState;

  constructor(state: SerializedNavigationState) {
    this.state = state;
  }

  public recordPosition(pos: Vec3, isUnderground: boolean): boolean {
    const CHUNK_SIZE = 16;
    const cx = Math.floor(pos.x / CHUNK_SIZE);
    const cz = Math.floor(pos.z / CHUNK_SIZE);
    const key = `${cx},${cz}`;

    const list = isUnderground ? this.state.exploredUndergroundChunks : this.state.exploredSurfaceChunks;
    if (!list.includes(key)) {
      list.push(key);
    }

    // Check location discoveries based on proximity
    let newlyDiscovered = false;
    for (const loc of KNOWN_WORLD_LOCATIONS) {
      if (this.state.discoveredLocations[loc.id]) continue;

      const dx = pos.x - loc.position.x;
      const dy = pos.y - loc.position.y;
      const dz = pos.z - loc.position.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Discovery radius (e.g. 24 blocks)
      if (dist <= 24) {
        this.state.discoveredLocations[loc.id] = true;
        newlyDiscovered = true;
      }
    }

    return newlyDiscovered;
  }

  public discoverLocation(id: string): boolean {
    const loc = KNOWN_WORLD_LOCATIONS.find((l) => l.id === id);
    if (!loc) return false;
    if (!this.state.discoveredLocations[id]) {
      this.state.discoveredLocations[id] = true;
      return true;
    }
    return false;
  }

  public getAllLocations(): LocationDiscovery[] {
    const now = Date.now();
    return KNOWN_WORLD_LOCATIONS.map((l) => ({
      ...l,
      discovered: !!this.state.discoveredLocations[l.id],
      discoveredAt: this.state.discoveredLocations[l.id] ? now : undefined,
    }));
  }

  public isChunkExplored(cx: number, cz: number, isUnderground: boolean): boolean {
    const key = `${cx},${cz}`;
    const list = isUnderground ? this.state.exploredUndergroundChunks : this.state.exploredSurfaceChunks;
    return list.includes(key);
  }
}
