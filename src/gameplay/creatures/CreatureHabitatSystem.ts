/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { HabitatZone, SpeciesId } from './CreatureTypes';

export const HABITAT_SPECIES_MAPPING: Record<HabitatZone, SpeciesId[]> = {
  [HabitatZone.EQUATORIAL_BASIN]: [
    SpeciesId.FROST_CRAWLER,
    SpeciesId.BURROWER,
    SpeciesId.GLIMMER,
    SpeciesId.AETHER_DRIFTER,
  ],
  [HabitatZone.CRYSTAL_FIELDS]: [
    SpeciesId.GLIMMER,
    SpeciesId.CRYSTAL_GUARDIAN,
    SpeciesId.AETHER_DRIFTER,
  ],
  [HabitatZone.FROZEN_CAVES]: [
    SpeciesId.ECHO_STALKER,
    SpeciesId.GLIMMER,
    SpeciesId.BURROWER,
  ],
  [HabitatZone.SUBGLACIAL_ABYSS]: [
    SpeciesId.THE_ANCIENT,
    SpeciesId.ECHO_STALKER,
  ],
  [HabitatZone.HIGH_CLIFFS]: [
    SpeciesId.SKY_RAY,
    SpeciesId.AETHER_DRIFTER,
    SpeciesId.FROST_CRAWLER,
  ],
};

export class CreatureHabitatSystem {
  public static classifyZone(pos: Vec3): HabitatZone {
    if (pos.y <= -18) {
      return HabitatZone.SUBGLACIAL_ABYSS;
    }
    if (pos.y < 0) {
      return HabitatZone.FROZEN_CAVES;
    }

    if (pos.x <= -32 && pos.z <= -45) {
      return HabitatZone.HIGH_CLIFFS;
    }
    const distFromOrigin = Math.hypot(pos.x, pos.z);
    if (pos.y >= 10.5 || distFromOrigin >= 95) {
      return HabitatZone.HIGH_CLIFFS;
    }
    if (distFromOrigin >= 35 && (pos.x > 25 || pos.z < -25)) {
      return HabitatZone.CRYSTAL_FIELDS;
    }
    return HabitatZone.EQUATORIAL_BASIN;
  }

  public static isSafeZoneExcluded(pos: Vec3): boolean {
    // Exclude Landing Pod & immediate central crash plateau (0.5, y, -7.5) and spawn (0.5, y, 1.5)
    const distFromOrigin = Math.hypot(pos.x, pos.z);
    if (distFromOrigin < 16) {
      return true;
    }

    // Exclude Aethelgard-IV spacecraft pad (10.5, y, -17.5)
    const distFromShip = Math.hypot(pos.x - 10.5, pos.z - -17.5);
    if (distFromShip < 14) {
      return true;
    }

    return false;
  }
}
