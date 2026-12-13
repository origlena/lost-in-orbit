import { ShipRegistry } from '../ship/ShipRegistry';
import { CHAPTER_BY_ID, MISSION_BY_ID } from '../story/CampaignData';
import { verifyEnvelopeIntegrity } from './PersistenceDatabase';
import {
  PersistenceBackend,
  SaveCommitResult,
  SaveGame,
  SaveLoadResult,
  SaveSlotSummary,
} from './PersistenceTypes';
import { migrateSavePayload } from './SaveMigration';
import { validateSaveGameV5 } from './SaveValidator';

const TOTAL_SHIP_SYSTEMS = new ShipRegistry().getAll().length;

export function buildSaveSlotSummary(
  save: SaveGame,
  recoveredFromBackup = false
): SaveSlotSummary {
  const chapter = CHAPTER_BY_ID[save.story.currentChapterId];
  const mission = save.story.currentMissionId
    ? MISSION_BY_ID[save.story.currentMissionId]
    : null;
  const campaignCompleted =
    Boolean(save.spaceflight?.campaignCompleted) ||
    Boolean(save.story.metrics?.ch5CampaignCompleted) ||
    save.story.chapterCompletedIds.includes('ch5_long_way_home');
  return {
    slotId: save.metadata.slotId,
    saveId: save.metadata.saveId,
    seed: save.metadata.seed,
    createdAt: save.metadata.createdAt,
    updatedAt: save.metadata.updatedAt,
    revision: save.metadata.revision,
    schemaVersion: save.schemaVersion,
    repairedSystemsCount: save.spaceship.repairedSystems.length,
    totalSystemsCount: TOTAL_SHIP_SYSTEMS,
    structureCount: save.baseStructures.length,
    modificationCount: save.voxelModifications.length,
    recoveredFromBackup,
    chapterNumber: chapter?.number ?? 1,
    chapterTitle: chapter?.title ?? 'Alone on NOVA-7',
    missionTitle: campaignCompleted
      ? 'Campaign Complete · The Long Way Home'
      : mission
        ? mission.title
        : save.story.chapterCompletedIds.includes(save.story.currentChapterId)
          ? `Chapter ${chapter?.number ?? 1} Complete`
          : undefined,
    inSpaceflight: Boolean(save.spaceflight?.inSpaceflight),
    campaignCompleted,
  };
}

/**
 * High-level persistence repository wrapping PersistenceBackend with strict pre-write
 * validation, checksum verification, schema migration, and non-destructive backup recovery.
 */
export class SaveRepository {
  private readonly db: PersistenceBackend;

  constructor(db: PersistenceBackend) {
    this.db = db;
  }

  public async isStorageAvailable(): Promise<boolean> {
    return this.db.isAvailable();
  }

  /**
   * Validates a SaveGameV2 snapshot before committing atomically to IndexedDB.
   */
  public async commitSave(
    slotId: string,
    save: SaveGame
  ): Promise<SaveCommitResult> {
    const validation = validateSaveGameV5(save);
    if (!validation.valid) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: `Save validation failed: ${validation.errors[0] ?? 'Invalid data'}`,
      };
    }

    return this.db.commitSaveAtomic(slotId, save);
  }

  /**
   * Archives any intact prior world into saveBackups and writes a validated fresh world save.
   */
  public async archiveAndResetWorld(
    slotId: string,
    freshSave: SaveGame
  ): Promise<SaveCommitResult> {
    const validation = validateSaveGameV5(freshSave);
    if (!validation.valid) {
      return {
        ok: false,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: `New world save validation failed: ${validation.errors[0] ?? 'Invalid data'}`,
      };
    }

    return this.db.archivePrimaryAndReset(slotId, freshSave);
  }

  /**
   * Preserves an untouched read-only copy of a legacy voxel SaveGameV8 record in a
   * dedicated pre-migration backup slot before transitioning it to continuous terrain.
   */
  public async ensurePreMigrationBackup(
    slotId: string,
    legacySave: SaveGame
  ): Promise<{ created: boolean; ok: boolean; backupSlotId: string }> {
    const backupSlotId = `${slotId}-pre-nonvoxel-v8-backup`;
    try {
      const existing = await this.db.readPrimaryRaw(backupSlotId);
      if (existing !== null) {
        return { created: false, ok: true, backupSlotId };
      }
      const res = await this.commitSave(backupSlotId, legacySave);
      return { created: res.ok, ok: res.ok, backupSlotId };
    } catch {
      return { created: false, ok: false, backupSlotId };
    }
  }

  private decodeCandidate(raw: unknown): {
    ok: boolean;
    save?: SaveGame;
    migrated?: boolean;
    error?: string;
  } {
    const integrity = verifyEnvelopeIntegrity(raw);
    if (!integrity.ok) {
      return { ok: false, error: integrity.reason ?? 'Corrupt save envelope' };
    }
    const migrated = migrateSavePayload(integrity.payload);
    if (!migrated.ok || !migrated.save) {
      return {
        ok: false,
        error: migrated.errors[0] ?? 'Save payload failed validation',
      };
    }
    return {
      ok: true,
      save: migrated.save,
      migrated: migrated.migrated,
    };
  }

  /**
   * Loads a save slot with automatic non-destructive backup recovery.
   * Never silently overwrites or deletes a corrupt primary record.
   */
  public async loadSaveWithRecovery(slotId: string): Promise<SaveLoadResult> {
    const available = await this.db.isAvailable();
    if (!available) {
      return {
        status: 'unavailable',
        recoveredFromBackup: false,
        errorMessage:
          'Persistent storage (IndexedDB) is unavailable in this browser session.',
      };
    }

    let primaryRaw: unknown | null = null;
    try {
      primaryRaw = await this.db.readPrimaryRaw(slotId);
    } catch (err) {
      return {
        status: 'corrupt',
        recoveredFromBackup: false,
        errorMessage: `Failed to read saved world: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    if (primaryRaw !== null) {
      const decoded = this.decodeCandidate(primaryRaw);
      if (decoded.ok && decoded.save) {
        return {
          status: 'ok',
          save: decoded.save,
          migrated: decoded.migrated,
          recoveredFromBackup: false,
        };
      }

      // Primary is corrupted or unsupported — preserve it intact and attempt backup recovery
      const primaryErr = decoded.error ?? 'Primary save is corrupted';
      let backupRaw: unknown | null = null;
      try {
        backupRaw = await this.db.readBackupRaw(slotId);
      } catch {
        backupRaw = null;
      }

      if (backupRaw !== null) {
        const backupDecoded = this.decodeCandidate(backupRaw);
        if (backupDecoded.ok && backupDecoded.save) {
          return {
            status: 'recovered_from_backup',
            save: backupDecoded.save,
            migrated: backupDecoded.migrated,
            recoveredFromBackup: true,
            notice:
              'Primary save file was corrupted. Recovered your last verified backup save.',
          };
        }
      }

      return {
        status: 'corrupt',
        recoveredFromBackup: false,
        errorMessage: `Saved world could not be loaded (${primaryErr}) and no valid backup was found. Start a New World to continue.`,
      };
    }

    // Primary slot empty — check whether an orphaned valid backup exists
    let backupRaw: unknown | null = null;
    try {
      backupRaw = await this.db.readBackupRaw(slotId);
    } catch {
      backupRaw = null;
    }

    if (backupRaw !== null) {
      const backupDecoded = this.decodeCandidate(backupRaw);
      if (backupDecoded.ok && backupDecoded.save) {
        return {
          status: 'recovered_from_backup',
          save: backupDecoded.save,
          migrated: backupDecoded.migrated,
          recoveredFromBackup: true,
          notice: 'Primary save was missing. Recovered your last verified backup.',
        };
      }
    }

    return {
      status: 'empty',
      recoveredFromBackup: false,
    };
  }

  public async inspectSlotSummary(slotId: string): Promise<{
    available: boolean;
    hasSave: boolean;
    summary: SaveSlotSummary | null;
    recoveryNotice: string | null;
    errorMessage: string | null;
  }> {
    const result = await this.loadSaveWithRecovery(slotId);
    if (result.status === 'unavailable') {
      return {
        available: false,
        hasSave: false,
        summary: null,
        recoveryNotice: null,
        errorMessage: result.errorMessage ?? 'Persistent storage unavailable.',
      };
    }
    if (result.status === 'ok' && result.save) {
      return {
        available: true,
        hasSave: true,
        summary: buildSaveSlotSummary(result.save, false),
        recoveryNotice: null,
        errorMessage: null,
      };
    }
    if (result.status === 'recovered_from_backup' && result.save) {
      return {
        available: true,
        hasSave: true,
        summary: buildSaveSlotSummary(result.save, true),
        recoveryNotice: result.notice ?? 'Recovered from verified backup.',
        errorMessage: null,
      };
    }
    if (result.status === 'corrupt') {
      return {
        available: true,
        hasSave: false,
        summary: null,
        recoveryNotice: null,
        errorMessage: result.errorMessage ?? 'Saved world is corrupted.',
      };
    }
    return {
      available: true,
      hasSave: false,
      summary: null,
      recoveryNotice: null,
      errorMessage: null,
    };
  }

  public async deleteSlot(slotId: string): Promise<void> {
    await this.db.deleteSlot(slotId);
  }

  public close(): void {
    this.db.close();
  }
}
