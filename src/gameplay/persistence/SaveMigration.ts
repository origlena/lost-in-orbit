import { CameraMode } from '../../engine/types';
import { createDefaultAssistanceState } from '../assistance/AssistanceTypes';
import { createDefaultLaunchPrepState } from '../launch/LaunchPrepTypes';
import { createDefaultNavigationState } from '../navigation/NavigationTypes';
import { createDefaultOutpostState } from '../outpost/OutpostTypes';
import { createDefaultResearchState } from '../research/ResearchTypes';
import { createDefaultSpaceflightState } from '../spaceflight/SpaceflightSystem';
import { createDefaultStoryCodexState, createDefaultStoryCodexState as _c1 } from '../story/StoryCodex';
import { createDefaultStoryState } from '../story/CampaignData';
import { createDefaultUndergroundState } from '../underground/UndergroundTypes';
import { createDefaultCreatureState } from '../creatures/CreatureTypes';
import {
  GAME_VERSION,
  MigrationResult,
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGame,
} from './PersistenceTypes';
import { validateSaveGameV8 } from './SaveValidator';

type SchemaMigrationStep = (payload: Record<string, unknown>) => Record<string, unknown>;

/**
 * Ordered migration registry keyed by source schema version (`fromVersion -> fromVersion + 1`).
 * Each step operates on a deep clone and never mutates the original stored object.
 */
const MIGRATION_STEPS: Record<number, SchemaMigrationStep> = {
  // Legacy v0 -> v1 migration supporting early pre-release save structures safely
  0: (v0: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v0.metadata && typeof v0.metadata === 'object'
        ? { ...(v0.metadata as Record<string, unknown>) }
        : {};
    const player =
      v0.player && typeof v0.player === 'object'
        ? { ...(v0.player as Record<string, unknown>) }
        : {};

    const now = Date.now();
    const migratedMeta = {
      saveId: typeof meta.saveId === 'string' && meta.saveId ? meta.saveId : 'migrated-world',
      slotId: typeof meta.slotId === 'string' && meta.slotId ? meta.slotId : PRIMARY_SAVE_SLOT_ID,
      schemaVersion: 1,
      gameVersion:
        typeof meta.gameVersion === 'string' && meta.gameVersion
          ? meta.gameVersion
          : GAME_VERSION,
      seed: meta.seed,
      createdAt: typeof meta.createdAt === 'number' ? meta.createdAt : now,
      updatedAt: typeof meta.updatedAt === 'number' ? meta.updatedAt : now,
      revision: typeof meta.revision === 'number' && meta.revision >= 1 ? meta.revision : 1,
    };

    const migratedPlayer = {
      ...player,
      bodyYaw: typeof player.bodyYaw === 'number' ? player.bodyYaw : player.yaw,
      cameraMode:
        player.cameraMode === CameraMode.FIRST_PERSON ||
        player.cameraMode === CameraMode.THIRD_PERSON
          ? player.cameraMode
          : CameraMode.THIRD_PERSON,
      hasMinedOrCraftedComponents:
        typeof player.hasMinedOrCraftedComponents === 'boolean'
          ? player.hasMinedOrCraftedComponents
          : false,
    };

    return {
      ...v0,
      schemaVersion: 1,
      metadata: migratedMeta,
      player: migratedPlayer,
      portableLights: Array.isArray(v0.portableLights) ? v0.portableLights : [],
      spaceship:
        v0.spaceship && typeof v0.spaceship === 'object'
          ? v0.spaceship
          : { repairedSystems: [] },
      baseStructures: Array.isArray(v0.baseStructures) ? v0.baseStructures : [],
      storageContainers: Array.isArray(v0.storageContainers)
        ? v0.storageContainers
        : [],
    };
  },

  // Phase 4 v1 -> Story Mode v2 migration: preserves 100% of world, player, inventory,
  // voxel edits, portable lights, spaceship repairs, base structures & storage containers,
  // and attaches a safe default Story Mode state (skipping re-running prologue on legacy worlds).
  1: (v1: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v1.metadata && typeof v1.metadata === 'object'
        ? { ...(v1.metadata as Record<string, unknown>) }
        : {};
    const baseStructures = Array.isArray(v1.baseStructures) ? v1.baseStructures : [];
    const spaceship =
      v1.spaceship && typeof v1.spaceship === 'object'
        ? (v1.spaceship as { repairedSystems?: unknown })
        : {};
    const repairedCount = Array.isArray(spaceship.repairedSystems)
      ? spaceship.repairedSystems.length
      : 0;

    const story = createDefaultStoryState({ cinematicCompleted: true });
    story.metrics.baseStructuresBuilt = baseStructures.length;
    story.metrics.shipSystemsRepaired = repairedCount;
    if (repairedCount > 0) {
      story.metrics.spacecraftInspected = true;
    }

    return {
      ...v1,
      schemaVersion: 2,
      metadata: {
        ...meta,
        schemaVersion: 2,
      },
      story,
    };
  },

  // Story Mode Chapter 1 v2 -> Chapter 2 v3 migration:
  // Preserves 100% of world, player, inventory, voxel edits, ship repairs, base structures,
  // storage containers, and Chapter 1 story state while adding Chapter 2 metrics and default Outpost state.
  2: (v2: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v2.metadata && typeof v2.metadata === 'object'
        ? { ...(v2.metadata as Record<string, unknown>) }
        : {};
    const defaultStory = createDefaultStoryState({ cinematicCompleted: true });
    const rawStory =
      v2.story && typeof v2.story === 'object'
        ? { ...(v2.story as Record<string, unknown>) }
        : { ...defaultStory };
    const rawMetrics =
      rawStory.metrics && typeof rawStory.metrics === 'object'
        ? { ...(rawStory.metrics as Record<string, unknown>) }
        : {};

    const mergedStory = {
      ...defaultStory,
      ...rawStory,
      metrics: {
        ...defaultStory.metrics,
        ...rawMetrics,
      },
    };

    const existingOutpost =
      v2.outpost && typeof v2.outpost === 'object'
        ? { ...createDefaultOutpostState(), ...(v2.outpost as Record<string, unknown>) }
        : createDefaultOutpostState();

    return {
      ...v2,
      schemaVersion: 3,
      metadata: {
        ...meta,
        schemaVersion: 3,
      },
      story: mergedStory,
      outpost: existingOutpost,
    };
  },

  // Story Mode Chapter 2 v3 -> Chapter 3 v4 migration:
  // Preserves 100% of world, player, inventory, voxel edits, ship repairs, base structures,
  // storage containers, Chapter 1-2 story progress, and Outpost-04 state while adding
  // Chapter 3 metrics, Sector-B bulkhead flags, and default Sub-Glacial Complex state.
  3: (v3: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v3.metadata && typeof v3.metadata === 'object'
        ? { ...(v3.metadata as Record<string, unknown>) }
        : {};
    const defaultStory = createDefaultStoryState({ cinematicCompleted: true });
    const rawStory =
      v3.story && typeof v3.story === 'object'
        ? { ...(v3.story as Record<string, unknown>) }
        : { ...defaultStory };
    const rawMetrics =
      rawStory.metrics && typeof rawStory.metrics === 'object'
        ? { ...(rawStory.metrics as Record<string, unknown>) }
        : {};

    const mergedStory = {
      ...defaultStory,
      ...rawStory,
      metrics: {
        ...defaultStory.metrics,
        ...rawMetrics,
      },
    };

    const existingOutpost =
      v3.outpost && typeof v3.outpost === 'object'
        ? { ...createDefaultOutpostState(), ...(v3.outpost as Record<string, unknown>) }
        : createDefaultOutpostState();

    const existingUnderground =
      v3.underground && typeof v3.underground === 'object'
        ? {
            ...createDefaultUndergroundState(),
            ...(v3.underground as Record<string, unknown>),
          }
        : createDefaultUndergroundState();

    return {
      ...v3,
      schemaVersion: 4,
      metadata: {
        ...meta,
        schemaVersion: 4,
      },
      story: mergedStory,
      outpost: existingOutpost,
      underground: existingUnderground,
    };
  },

  // Story Mode Chapter 3 v4 -> Chapter 4 v5 migration:
  // Preserves 100% of prior world, player, inventory, voxel edits, ship repairs, base structures,
  // storage containers, story progress, Outpost-04 & Sub-Glacial complex state while adding
  // Chapter 4 metrics and default LaunchPrepState.
  4: (v4: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v4.metadata && typeof v4.metadata === 'object'
        ? { ...(v4.metadata as Record<string, unknown>) }
        : {};
    const defaultStory = createDefaultStoryState({ cinematicCompleted: true });
    const rawStory =
      v4.story && typeof v4.story === 'object'
        ? { ...(v4.story as Record<string, unknown>) }
        : { ...defaultStory };
    const rawMetrics =
      rawStory.metrics && typeof rawStory.metrics === 'object'
        ? { ...(rawStory.metrics as Record<string, unknown>) }
        : {};

    const mergedStory = {
      ...defaultStory,
      ...rawStory,
      metrics: {
        ...defaultStory.metrics,
        ...rawMetrics,
      },
    };

    const existingOutpost =
      v4.outpost && typeof v4.outpost === 'object'
        ? { ...createDefaultOutpostState(), ...(v4.outpost as Record<string, unknown>) }
        : createDefaultOutpostState();

    const existingUnderground =
      v4.underground && typeof v4.underground === 'object'
        ? {
            ...createDefaultUndergroundState(),
            ...(v4.underground as Record<string, unknown>),
          }
        : createDefaultUndergroundState();

    const existingLaunchPrep =
      v4.launchPrep && typeof v4.launchPrep === 'object'
        ? {
            ...createDefaultLaunchPrepState(),
            ...(v4.launchPrep as Record<string, unknown>),
          }
        : createDefaultLaunchPrepState();

    return {
      ...v4,
      schemaVersion: 5,
      metadata: {
        ...meta,
        schemaVersion: 5,
      },
      story: mergedStory,
      outpost: existingOutpost,
      underground: existingUnderground,
      launchPrep: existingLaunchPrep,
    };
  },

  // Story Mode Chapter 4 v5 -> Chapter 5 v6 migration:
  // Preserves 100% of prior world, player, inventory, voxel edits, ship repairs, base structures,
  // storage containers, story progress, Outpost-04, Sub-Glacial complex & LaunchPrepState while adding
  // Chapter 5 metrics and default SpaceflightState. Also transitions completed Chapter 4 saves
  // directly into Chapter 5 Mission 5.1 (ch5_m1_departure).
  5: (v5: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v5.metadata && typeof v5.metadata === 'object'
        ? { ...(v5.metadata as Record<string, unknown>) }
        : {};
    const defaultStory = createDefaultStoryState({ cinematicCompleted: true });
    const rawStory =
      v5.story && typeof v5.story === 'object'
        ? { ...(v5.story as Record<string, unknown>) }
        : { ...defaultStory };
    const rawMetrics =
      rawStory.metrics && typeof rawStory.metrics === 'object'
        ? { ...(rawStory.metrics as Record<string, unknown>) }
        : {};

    const chapterCompletedIds = Array.isArray(rawStory.chapterCompletedIds)
      ? [...(rawStory.chapterCompletedIds as string[])]
      : [];
    const ch4Completed = chapterCompletedIds.includes('ch4_last_hope');

    const mergedStory: Record<string, unknown> = {
      ...defaultStory,
      ...rawStory,
      metrics: {
        ...defaultStory.metrics,
        ...rawMetrics,
      },
    };

    if (
      ch4Completed &&
      !chapterCompletedIds.includes('ch5_long_way_home') &&
      (mergedStory.currentChapterId === 'ch4_last_hope' ||
        mergedStory.currentMissionId === null)
    ) {
      mergedStory.currentChapterId = 'ch5_long_way_home';
      mergedStory.currentMissionId = 'ch5_m1_departure';
    }

    const existingOutpost =
      v5.outpost && typeof v5.outpost === 'object'
        ? { ...createDefaultOutpostState(), ...(v5.outpost as Record<string, unknown>) }
        : createDefaultOutpostState();

    const existingUnderground =
      v5.underground && typeof v5.underground === 'object'
        ? {
            ...createDefaultUndergroundState(),
            ...(v5.underground as Record<string, unknown>),
          }
        : createDefaultUndergroundState();

    const existingLaunchPrep =
      v5.launchPrep && typeof v5.launchPrep === 'object'
        ? {
            ...createDefaultLaunchPrepState(),
            ...(v5.launchPrep as Record<string, unknown>),
          }
        : createDefaultLaunchPrepState();

    const existingSpaceflight =
      v5.spaceflight && typeof v5.spaceflight === 'object'
        ? {
            ...createDefaultSpaceflightState(),
            ...(v5.spaceflight as Record<string, unknown>),
          }
        : createDefaultSpaceflightState();

    return {
      ...v5,
      schemaVersion: 6,
      metadata: {
        ...meta,
        schemaVersion: 6,
      },
      story: mergedStory,
      outpost: existingOutpost,
      underground: existingUnderground,
      launchPrep: existingLaunchPrep,
      spaceflight: existingSpaceflight,
    };
  },

  // Chapter 5 v6 -> Stage 7 v7 migration:
  // Preserves all prior states while attaching default assistance, navigation, research, and storyCodex states.
  6: (v6: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v6.metadata && typeof v6.metadata === 'object'
        ? { ...(v6.metadata as Record<string, unknown>) }
        : {};

    const existingAssistance =
      v6.assistance && typeof v6.assistance === 'object'
        ? { ...createDefaultAssistanceState(), ...(v6.assistance as Record<string, unknown>) }
        : createDefaultAssistanceState();

    const existingNavigation =
      v6.navigation && typeof v6.navigation === 'object'
        ? { ...createDefaultNavigationState(), ...(v6.navigation as Record<string, unknown>) }
        : createDefaultNavigationState();

    const existingResearch =
      v6.research && typeof v6.research === 'object'
        ? { ...createDefaultResearchState(), ...(v6.research as Record<string, unknown>) }
        : createDefaultResearchState();

    const existingCodex =
      v6.storyCodex && typeof v6.storyCodex === 'object'
        ? { ...createDefaultStoryCodexState(), ...(v6.storyCodex as Record<string, unknown>) }
        : createDefaultStoryCodexState();

    return {
      ...v6,
      schemaVersion: 7,
      metadata: {
        ...meta,
        schemaVersion: 7,
      },
      assistance: existingAssistance,
      navigation: existingNavigation,
      research: existingResearch,
      storyCodex: existingCodex,
    };
  },

  // Stage 7 v7 -> Stage 8 v8 migration:
  // Preserves all prior states while attaching default creature ecosystem state.
  7: (v7: Record<string, unknown>): Record<string, unknown> => {
    const meta =
      v7.metadata && typeof v7.metadata === 'object'
        ? { ...(v7.metadata as Record<string, unknown>) }
        : {};

    const existingCreatures =
      v7.creatures && typeof v7.creatures === 'object'
        ? { ...createDefaultCreatureState(), ...(v7.creatures as Record<string, unknown>) }
        : createDefaultCreatureState();

    return {
      ...v7,
      schemaVersion: 8,
      metadata: {
        ...meta,
        schemaVersion: 8,
      },
      creatures: existingCreatures,
    };
  },
};

/**
 * Safely migrates a raw save payload to SAVE_SCHEMA_VERSION, re-validating after completion.
 * Rejects unknown future versions cleanly without mutating or deleting stored data.
 */
export function migrateSavePayload(raw: unknown): MigrationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      migrated: false,
      errorCode: 'INVALID_PAYLOAD',
      errors: ['Save payload is not a valid object'],
    };
  }

  const record = raw as Record<string, unknown>;
  const rawVersion = record.schemaVersion;
  if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 0) {
    return {
      ok: false,
      migrated: false,
      errorCode: 'INVALID_PAYLOAD',
      errors: ['Save schemaVersion is missing or invalid'],
    };
  }

  if (rawVersion > SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      fromVersion: rawVersion,
      toVersion: SAVE_SCHEMA_VERSION,
      migrated: false,
      errorCode: 'UNSUPPORTED_FUTURE_VERSION',
      errors: [
        `Save schema version ${rawVersion} is newer than supported version ${SAVE_SCHEMA_VERSION}`,
      ],
    };
  }

  let working: Record<string, unknown>;
  try {
    working = structuredClone(record);
  } catch {
    return {
      ok: false,
      fromVersion: rawVersion,
      migrated: false,
      errorCode: 'INVALID_PAYLOAD',
      errors: ['Save payload could not be cloned safely'],
    };
  }

  let currentVersion = rawVersion;
  let didMigrate = false;

  while (currentVersion < SAVE_SCHEMA_VERSION) {
    const step = MIGRATION_STEPS[currentVersion];
    if (!step) {
      return {
        ok: false,
        fromVersion: rawVersion,
        toVersion: SAVE_SCHEMA_VERSION,
        migrated: false,
        errorCode: 'MIGRATION_FAILED',
        errors: [`No schema migration registered from v${currentVersion} to v${currentVersion + 1}`],
      };
    }
    try {
      working = step(working);
      currentVersion++;
      didMigrate = true;
    } catch (err) {
      return {
        ok: false,
        fromVersion: rawVersion,
        toVersion: SAVE_SCHEMA_VERSION,
        migrated: false,
        errorCode: 'MIGRATION_FAILED',
        errors: [
          `Migration failed at v${currentVersion}: ${err instanceof Error ? err.message : String(err)}`,
        ],
      };
    }
  }

  const validation = validateSaveGameV8(working);
  if (!validation.valid) {
    return {
      ok: false,
      fromVersion: rawVersion,
      toVersion: SAVE_SCHEMA_VERSION,
      migrated: didMigrate,
      errorCode: 'POST_MIGRATION_VALIDATION_FAILED',
      errors: validation.errors,
    };
  }

  return {
    ok: true,
    save: working as unknown as SaveGame,
    fromVersion: rawVersion,
    toVersion: SAVE_SCHEMA_VERSION,
    migrated: didMigrate,
    errors: [],
  };
}

