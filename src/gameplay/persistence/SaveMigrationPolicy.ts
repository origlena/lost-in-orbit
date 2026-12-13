import { BaseStructureId } from '../base/BaseTypes';
import { SaveGameV8, SAVE_SCHEMA_VERSION, SerializedBaseStructure } from './PersistenceTypes';

export type TerrainPrefabKind =
  | 'modular_deck'
  | 'modular_wall'
  | 'modular_doorway'
  | 'storage_prop'
  | 'utility_generator'
  | 'habitat_prefab'
  | 'fuel_station_prefab';

export interface MigratedBaseStructurePlan {
  structureId: string;
  originalType: BaseStructureId;
  targetPrefab: TerrainPrefabKind;
  originXZ: { x: number; z: number };
  originalY: number;
  rotationQuarterTurns: number;
  snapToTargetTerrainSurface: boolean;
}

export interface ArchivedVoxelModificationSummary {
  totalEditsCount: number;
  minedCount: number;
  placedCount: number;
  preservedInBackup: true;
  retentionMode: 'archived_read_only';
}

export interface SaveMigrationAssessment {
  sourceSchemaVersion: number;
  targetSchemaVersionPolicy: 'preserve_v8_in_stage_2_0a' | 'future_v9_terrain_hybrid';
  requiresPreMigrationBackup: true;
  canMigrateLosslessly: boolean;
  preservedSubsystems: ReadonlyArray<string>;
  playerRelocationPolicy: {
    preserveYawPitch: true;
    regroundToSurfaceHeight: boolean;
    fallbackToLandingPodIfInvalid: true;
    originalPosition: { x: number; y: number; z: number };
  };
  baseStructures: MigratedBaseStructurePlan[];
  voxelModifications: ArchivedVoxelModificationSummary;
  warnings: string[];
}

export function classifyBaseStructurePrefab(
  type: BaseStructureId
): TerrainPrefabKind {
  switch (type) {
    case BaseStructureId.BASE_FLOOR:
      return 'modular_deck';
    case BaseStructureId.BASE_WALL:
      return 'modular_wall';
    case BaseStructureId.BASE_DOORWAY:
      return 'modular_doorway';
    case BaseStructureId.STORAGE_CONTAINER:
      return 'storage_prop';
    case BaseStructureId.SOLAR_GENERATOR:
      return 'utility_generator';
    case BaseStructureId.HABITAT_MODULE:
      return 'habitat_prefab';
    case BaseStructureId.FUEL_CELL_STATION:
      return 'fuel_station_prefab';
  }
}

/**
 * Non-destructive save migration assessment for planning future V8 -> non-voxel terrain transitions.
 * Never mutates the input SaveGameV8 payload or user storage; always mandates backup preservation
 * and read-only archival of unsupported voxel terrain edits.
 */
export function assessSaveForNonVoxelMigration(
  save: Readonly<SaveGameV8>
): SaveMigrationAssessment {
  const warnings: string[] = [];

  if (save.schemaVersion !== SAVE_SCHEMA_VERSION) {
    warnings.push(
      `Expected schemaVersion ${SAVE_SCHEMA_VERSION}, received ${save.schemaVersion}.`
    );
  }

  let minedCount = 0;
  let placedCount = 0;
  for (let i = 0; i < save.voxelModifications.length; i++) {
    if (save.voxelModifications[i].blockType === 0) {
      minedCount++;
    } else {
      placedCount++;
    }
  }

  if (save.voxelModifications.length > 0) {
    warnings.push(
      `${save.voxelModifications.length} voxel terrain edits cannot map 1:1 to a continuous terrain mesh and must be archived read-only.`
    );
  }

  const baseStructures: MigratedBaseStructurePlan[] = save.baseStructures.map(
    (s: SerializedBaseStructure) => ({
      structureId: s.id,
      originalType: s.type,
      targetPrefab: classifyBaseStructurePrefab(s.type),
      originXZ: { x: s.origin.x, z: s.origin.z },
      originalY: s.origin.y,
      rotationQuarterTurns: s.rotationQuarterTurns,
      snapToTargetTerrainSurface: true,
    })
  );

  const inSpaceflight = save.spaceflight?.inSpaceflight === true;

  return {
    sourceSchemaVersion: save.schemaVersion,
    targetSchemaVersionPolicy: 'preserve_v8_in_stage_2_0a',
    requiresPreMigrationBackup: true,
    canMigrateLosslessly: save.voxelModifications.length === 0,
    preservedSubsystems: [
      'metadata',
      'player_orientation_and_vitals',
      'inventory_and_equipment',
      'spaceship_repairs',
      'storage_containers',
      'portable_lights',
      'story_missions_and_journal',
      'outpost',
      'underground',
      'launchPrep',
      'spaceflight',
      'assistance',
      'navigation_waypoints_and_discoveries',
      'research_database',
      'story_codex',
      'creatures',
    ],
    playerRelocationPolicy: {
      preserveYawPitch: true,
      regroundToSurfaceHeight: !inSpaceflight,
      fallbackToLandingPodIfInvalid: true,
      originalPosition: {
        x: save.player.position.x,
        y: save.player.position.y,
        z: save.player.position.z,
      },
    },
    baseStructures,
    voxelModifications: {
      totalEditsCount: save.voxelModifications.length,
      minedCount,
      placedCount,
      preservedInBackup: true,
      retentionMode: 'archived_read_only',
    },
    warnings,
  };
}
