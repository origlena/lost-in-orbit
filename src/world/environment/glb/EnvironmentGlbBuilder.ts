/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  buildCommAntennaWreckageGlb,
  buildCrystalClusterSmallGlb,
  buildCrystalFormationMediumGlb,
  buildCrystalStructureLargeGlb,
  buildOutpostModuleSegmentGlb,
  buildResearchContainerGlb,
  buildUtilityModuleSmallGlb,
} from './CrystalAndPropBuilders';
import {
  buildFrostCliffFormationGlb,
  buildIceBoulderLargeGlb,
  buildIcePillarJaggedGlb,
  buildRockClusterSmallGlb,
  buildWeatheredRockMediumGlb,
} from './NaturalFormationBuilders';

export interface GeneratedEnvironmentAssetBinary {
  assetId: string;
  filename: string;
  glbBytes: Uint8Array;
}

const ENVIRONMENT_GLB_BUILDERS: ReadonlyArray<{
  assetId: string;
  filename: string;
  build: () => Uint8Array;
}> = [
  { assetId: 'env_ice_boulder_large', filename: 'env_ice_boulder_large.glb', build: buildIceBoulderLargeGlb },
  { assetId: 'env_weathered_rock_medium', filename: 'env_weathered_rock_medium.glb', build: buildWeatheredRockMediumGlb },
  { assetId: 'env_rock_cluster_small', filename: 'env_rock_cluster_small.glb', build: buildRockClusterSmallGlb },
  { assetId: 'env_ice_pillar_jagged', filename: 'env_ice_pillar_jagged.glb', build: buildIcePillarJaggedGlb },
  { assetId: 'env_frost_cliff_formation', filename: 'env_frost_cliff_formation.glb', build: buildFrostCliffFormationGlb },
  { assetId: 'env_crystal_cluster_small', filename: 'env_crystal_cluster_small.glb', build: buildCrystalClusterSmallGlb },
  { assetId: 'env_crystal_formation_medium', filename: 'env_crystal_formation_medium.glb', build: buildCrystalFormationMediumGlb },
  { assetId: 'env_crystal_structure_large', filename: 'env_crystal_structure_large.glb', build: buildCrystalStructureLargeGlb },
  { assetId: 'env_research_container', filename: 'env_research_container.glb', build: buildResearchContainerGlb },
  { assetId: 'env_comm_antenna_wreckage', filename: 'env_comm_antenna_wreckage.glb', build: buildCommAntennaWreckageGlb },
  { assetId: 'env_outpost_module_segment', filename: 'env_outpost_module_segment.glb', build: buildOutpostModuleSegmentGlb },
  { assetId: 'env_utility_module_small', filename: 'env_utility_module_small.glb', build: buildUtilityModuleSmallGlb },
];

export function buildAllEnvironmentGlbs(): GeneratedEnvironmentAssetBinary[] {
  return ENVIRONMENT_GLB_BUILDERS.map((entry) => ({
    assetId: entry.assetId,
    filename: entry.filename,
    glbBytes: entry.build(),
  }));
}

export function buildEnvironmentGlbById(assetId: string): Uint8Array {
  const entry = ENVIRONMENT_GLB_BUILDERS.find((e) => e.assetId === assetId);
  if (!entry) {
    throw new Error(`No environment GLB builder registered for '${assetId}'.`);
  }
  return entry.build();
}
