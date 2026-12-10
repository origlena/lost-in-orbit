import { Vec3 } from '../../engine/types';

export interface CraftingStationDefinition {
  id: string;
  name: string;
  position: Vec3;
  interactionRadius: number;
  active: boolean;
}

/**
 * Spatial registry for functional crafting workstations (anchored initially to the Landing Pod's
 * external EVA fabrication terminal, extensible for future craftable/placeable workbenches).
 */
export class CraftingStationManager {
  private readonly stations = new Map<string, CraftingStationDefinition>();

  public registerStation(station: CraftingStationDefinition): void {
    this.stations.set(station.id, {
      ...station,
      position: { ...station.position },
    });
  }

  public removeStation(id: string): void {
    this.stations.delete(id);
  }

  public getStations(): CraftingStationDefinition[] {
    return Array.from(this.stations.values());
  }

  /**
   * Returns the nearest active workstation within interaction range of `playerPos`, or null.
   */
  public getAccessibleStation(playerPos: Vec3): CraftingStationDefinition | null {
    let best: CraftingStationDefinition | null = null;
    let bestDistSq = Infinity;

    for (const station of this.stations.values()) {
      if (!station.active) continue;
      const dx = playerPos.x - station.position.x;
      const dy = playerPos.y - station.position.y;
      const dz = playerPos.z - station.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const rSq = station.interactionRadius * station.interactionRadius;
      if (distSq <= rSq && distSq < bestDistSq) {
        bestDistSq = distSq;
        best = station;
      }
    }

    return best;
  }

  public isNearWorkstation(playerPos: Vec3): boolean {
    return this.getAccessibleStation(playerPos) !== null;
  }
}
