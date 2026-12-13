/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SpeciesId } from '../CreatureTypes';
import {
  buildBurrowerGlb,
  buildCrystalGuardianGlb,
  buildFrostCrawlerGlb,
  buildGlimmerGlb,
} from './SurfaceCreatureBuilders';
import {
  buildAetherDrifterGlb,
  buildEchoStalkerGlb,
  buildSkyRayGlb,
  buildTheAncientGlb,
} from './CavernAndAerialCreatureBuilders';

export function buildCreatureGlb(speciesId: SpeciesId): ArrayBuffer {
  switch (speciesId) {
    case SpeciesId.GLIMMER:
      return buildGlimmerGlb();
    case SpeciesId.FROST_CRAWLER:
      return buildFrostCrawlerGlb();
    case SpeciesId.ECHO_STALKER:
      return buildEchoStalkerGlb();
    case SpeciesId.CRYSTAL_GUARDIAN:
      return buildCrystalGuardianGlb();
    case SpeciesId.AETHER_DRIFTER:
      return buildAetherDrifterGlb();
    case SpeciesId.BURROWER:
      return buildBurrowerGlb();
    case SpeciesId.SKY_RAY:
      return buildSkyRayGlb();
    case SpeciesId.THE_ANCIENT:
      return buildTheAncientGlb();
  }
}
