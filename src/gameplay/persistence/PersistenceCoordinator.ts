import {
  AutosaveConfig,
  AutosaveManager,
} from './AutosaveManager';
import { IndexedDBPersistenceDatabase } from './PersistenceDatabase';
import {
  PersistenceBackend,
  PersistenceHudState,
  PRIMARY_SAVE_SLOT_ID,
  SaveCommitResult,
  SaveGame,
  SaveLoadResult,
  SaveSlotSummary,
} from './PersistenceTypes';
import { buildSaveSlotSummary, SaveRepository } from './SaveRepository';
import {
  RestoreExecutionResult,
  RestoreProgressCallback,
  restoreWorldFromSave,
  SaveRestoreTargets,
} from './SaveRestorer';
import { assessSaveForNonVoxelMigration } from './SaveMigrationPolicy';
import {
  captureWorldSnapshot,
  generateNewWorldSeed,
  generateSaveId,
  SaveSnapshotSource,
} from './SaveSerializer';

type PersistenceStateListener = (state: PersistenceHudState) => void;

export interface PersistenceCoordinatorOptions {
  backend?: PersistenceBackend;
  slotId?: string;
  autosaveConfig?: Partial<AutosaveConfig>;
  isNonVoxelRuntime?: boolean;
}

/**
 * High-level persistence coordinator decoupling IndexedDB storage, snapshot serialization,
 * validation/recovery, controlled world restoration, and autosaving from GameEngine and React UI.
 */
export class PersistenceCoordinator {
  public readonly repository: SaveRepository;
  public readonly autosave: AutosaveManager;

  private readonly slotId: string;
  private readonly snapshotSource: SaveSnapshotSource;
  private readonly restoreTargets: SaveRestoreTargets;
  private readonly canAutosaveCheck: () => boolean;
  private readonly isNonVoxelRuntime: boolean;
  private readonly listeners = new Set<PersistenceStateListener>();

  private activeSaveId: string = generateSaveId();
  private activeCreatedAt: number = Date.now();
  private activeRevision = 0;

  private state: PersistenceHudState = {
    storageAvailable: true,
    status: 'idle',
    hasSave: false,
    saveSummary: null,
    lastSavedAt: null,
    isRestoring: false,
    errorMessage: null,
    recoveryNotice: null,
  };

  constructor(
    snapshotSource: SaveSnapshotSource,
    restoreTargets: SaveRestoreTargets,
    canAutosaveCheck: () => boolean,
    options: PersistenceCoordinatorOptions = {}
  ) {
    const backend = options.backend ?? new IndexedDBPersistenceDatabase();
    this.slotId = options.slotId ?? PRIMARY_SAVE_SLOT_ID;
    this.snapshotSource = snapshotSource;
    this.restoreTargets = restoreTargets;
    this.canAutosaveCheck = canAutosaveCheck;
    this.isNonVoxelRuntime = options.isNonVoxelRuntime ?? true;
    this.repository = new SaveRepository(backend);

    this.autosave = new AutosaveManager(
      {
        canAutosave: () => this.canAutosaveCheck() && this.state.storageAvailable,
        isRestoring: () => this.state.isRestoring,
        executeSave: (reason) => this.commitCurrentWorld(reason),
      },
      options.autosaveConfig
    );
  }

  public onStateChange(listener: PersistenceStateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getState(): PersistenceHudState {
    return {
      ...this.state,
      saveSummary: this.state.saveSummary ? { ...this.state.saveSummary } : null,
    };
  }

  private updateState(patch: Partial<PersistenceHudState>): void {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    for (const l of this.listeners) {
      l(snap);
    }
  }

  /**
   * Checks IndexedDB availability and inspects existing save slots on startup.
   */
  public async initialize(): Promise<PersistenceHudState> {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const inspection = await Promise.race([
      this.repository.inspectSlotSummary(this.slotId).finally(() => {
        if (timeoutId !== null) clearTimeout(timeoutId);
      }),
      new Promise<{
        available: false;
        hasSave: false;
        summary: null;
        errorMessage: string;
        recoveryNotice: null;
      }>((resolve) => {
        timeoutId = setTimeout(() => {
          resolve({
            available: false,
            hasSave: false,
            summary: null,
            errorMessage: 'Browser storage check timed out — running in offline session mode.',
            recoveryNotice: null,
          });
        }, 8000);
      }),
    ]);
    if (!inspection.available) {
      this.updateState({
        storageAvailable: false,
        status: 'unavailable',
        hasSave: false,
        saveSummary: null,
        errorMessage: inspection.errorMessage,
        recoveryNotice: null,
      });
      return this.getState();
    }

    if (inspection.hasSave && inspection.summary) {
      this.activeSaveId = inspection.summary.saveId;
      this.activeCreatedAt = inspection.summary.createdAt;
      this.activeRevision = inspection.summary.revision;
      this.updateState({
        storageAvailable: true,
        status: 'idle',
        hasSave: true,
        saveSummary: inspection.summary,
        lastSavedAt: inspection.summary.updatedAt,
        errorMessage: null,
        recoveryNotice: inspection.recoveryNotice,
      });
    } else {
      this.updateState({
        storageAvailable: true,
        status: inspection.errorMessage ? 'error' : 'idle',
        hasSave: false,
        saveSummary: null,
        lastSavedAt: null,
        errorMessage: inspection.errorMessage,
        recoveryNotice: null,
      });
    }

    this.autosave.start();
    return this.getState();
  }

  public markDirty(reason: string, scheduleDebounced = true): void {
    this.autosave.markDirty(reason, scheduleDebounced);
  }

  public dismissNotice(): void {
    this.updateState({ errorMessage: null, recoveryNotice: null });
  }

  /**
   * Synchronously snapshots live simulation state and commits it atomically to IndexedDB.
   * Status transitions to 'saved' strictly AFTER transaction commit succeeds.
   */
  private async commitCurrentWorld(_reason: string): Promise<SaveCommitResult> {
    if (!this.state.storageAvailable) {
      const recovered = await this.repository.isStorageAvailable().catch(() => false);
      if (recovered) {
        this.updateState({ storageAvailable: true, status: 'idle', errorMessage: null });
        this.autosave.start();
      } else {
        const msg =
          'Persistent storage (IndexedDB) is unavailable in this browser session.';
        this.updateState({ status: 'unavailable', errorMessage: msg });
        return { ok: false, errorCode: 'UNAVAILABLE', errorMessage: msg };
      }
    }

    this.updateState({ status: 'saving', errorMessage: null });

    const now = Date.now();
    const nextRevision = this.activeRevision + 1;

    // Synchronous atomic capture at controlled boundary before async IDB write
    const snapshot: SaveGame = captureWorldSnapshot(this.snapshotSource, {
      saveId: this.activeSaveId,
      slotId: this.slotId,
      createdAt: this.activeCreatedAt,
      revision: nextRevision,
      now,
    });

    const commitRes = await this.repository.commitSave(this.slotId, snapshot);
    if (!commitRes.ok) {
      this.updateState({
        status: commitRes.errorCode === 'UNAVAILABLE' ? 'unavailable' : 'error',
        storageAvailable: commitRes.errorCode !== 'UNAVAILABLE',
        errorMessage:
          commitRes.errorMessage ?? 'Failed to save world progress.',
      });
      return commitRes;
    }

    this.activeRevision = nextRevision;
    const summary: SaveSlotSummary = buildSaveSlotSummary(snapshot, false);
    this.updateState({
      status: 'saved',
      hasSave: true,
      saveSummary: summary,
      lastSavedAt: snapshot.metadata.updatedAt,
      errorMessage: null,
    });

    return commitRes;
  }

  /**
   * Explicit manual save (e.g., Pause Menu "Save Game" button) or forced flush.
   */
  public async saveNow(
    reason = 'manual',
    forceEvenIfClean = true
  ): Promise<SaveCommitResult> {
    return this.autosave.flushNow(reason, forceEvenIfClean);
  }

  /**
   * Loads the primary save (with automatic backup recovery on corruption) and runs
   * the full deterministic restoration sequence.
   */
  public async continueSavedWorld(
    onProgress?: RestoreProgressCallback
  ): Promise<{
    ok: boolean;
    loadResult: SaveLoadResult;
    restoreResult?: RestoreExecutionResult;
  }> {
    this.autosave.clearDirty();
    this.updateState({
      isRestoring: true,
      status: 'loading',
      errorMessage: null,
    });
    onProgress?.(0.08, 'Reading saved world from IndexedDB...');

    const loadResult = await this.repository.loadSaveWithRecovery(this.slotId);
    if (
      (loadResult.status !== 'ok' &&
        loadResult.status !== 'recovered_from_backup') ||
      !loadResult.save
    ) {
      this.updateState({
        isRestoring: false,
        status: loadResult.status === 'unavailable' ? 'unavailable' : 'error',
        hasSave: false,
        errorMessage:
          loadResult.errorMessage ?? 'No valid saved world could be loaded.',
      });
      return { ok: false, loadResult };
    }

    const save = loadResult.save;
    let migrationNotice: string | null = null;
    if (this.isNonVoxelRuntime && save.voxelModifications.length > 0) {
      await this.repository.ensurePreMigrationBackup(this.slotId, save);
      const assessment = assessSaveForNonVoxelMigration(save);
      migrationNotice =
        `Legacy SaveGameV8 backed up (${assessment.voxelModifications.totalEditsCount} voxel terrain edits archived read-only; expedition & structures grounded onto NOVA-7 continuous terrain).`;
    }

    const restoreResult = restoreWorldFromSave(
      save,
      this.restoreTargets,
      onProgress
    );

    if (!restoreResult.ok) {
      this.updateState({
        isRestoring: false,
        status: 'error',
        errorMessage:
          restoreResult.errors[0] ?? 'Failed to restore world from save.',
      });
      return { ok: false, loadResult, restoreResult };
    }

    this.activeSaveId = save.metadata.saveId;
    this.activeCreatedAt = save.metadata.createdAt;
    this.activeRevision = save.metadata.revision;

    let notice = loadResult.notice ?? null;
    if (migrationNotice) {
      notice = notice ? `${notice} ${migrationNotice}` : migrationNotice;
    }
    if (restoreResult.safeSpawnFallbackUsed) {
      const spawnMsg =
        'Saved position was obstructed; relocated astronaut safely near the Landing Pod with all progress intact.';
      notice = notice ? `${notice} ${spawnMsg}` : spawnMsg;
    }

    const summary = buildSaveSlotSummary(save, loadResult.recoveredFromBackup);
    this.updateState({
      isRestoring: false,
      status: 'saved',
      hasSave: true,
      saveSummary: summary,
      lastSavedAt: save.metadata.updatedAt,
      errorMessage: null,
      recoveryNotice: notice,
    });

    // If backup was recovered, schema migrated, or safe spawn repositioned, mark dirty so next autosave persists v4 cleanly
    if (
      loadResult.recoveredFromBackup ||
      loadResult.migrated ||
      restoreResult.safeSpawnFallbackUsed
    ) {
      this.autosave.markDirty('post-recovery', true);
    }

    return { ok: true, loadResult, restoreResult };
  }

  /**
   * Starts a brand-new world with a fresh seed (or provided seed), resets all simulation
   * state cleanly, archives any previous intact save into saveBackups, and persists the new world.
   */
  public async startNewWorld(
    resetSimulationForNewSeed: (newSeed: number) => void,
    requestedSeed?: number
  ): Promise<{ seed: number; commitResult: SaveCommitResult }> {
    this.autosave.clearDirty();
    this.updateState({
      isRestoring: true,
      status: 'loading',
      errorMessage: null,
      recoveryNotice: null,
    });

    const previousSeed = this.snapshotSource.getWorldSeed();
    const nextSeed =
      requestedSeed !== undefined
        ? Math.floor(requestedSeed)
        : generateNewWorldSeed(previousSeed);

    resetSimulationForNewSeed(nextSeed);

    const now = Date.now();
    this.activeSaveId = generateSaveId(now);
    this.activeCreatedAt = now;
    this.activeRevision = 1;

    const freshSnapshot = captureWorldSnapshot(this.snapshotSource, {
      saveId: this.activeSaveId,
      slotId: this.slotId,
      createdAt: this.activeCreatedAt,
      revision: this.activeRevision,
      now,
    });

    this.updateState({ isRestoring: false });

    if (!this.state.storageAvailable) {
      const recovered = await this.repository.isStorageAvailable().catch(() => false);
      if (recovered) {
        this.updateState({ storageAvailable: true, status: 'idle', errorMessage: null });
        this.autosave.start();
      } else {
        return {
          seed: nextSeed,
          commitResult: {
            ok: false,
            errorCode: 'UNAVAILABLE',
            errorMessage: 'Playing in-memory only; IndexedDB storage is unavailable.',
          },
        };
      }
    }

    this.updateState({ status: 'saving' });
    const commitResult = await this.repository.archiveAndResetWorld(
      this.slotId,
      freshSnapshot
    );

    if (commitResult.ok) {
      this.updateState({
        status: 'saved',
        hasSave: true,
        saveSummary: buildSaveSlotSummary(freshSnapshot, false),
        lastSavedAt: freshSnapshot.metadata.updatedAt,
        errorMessage: null,
      });
    } else {
      this.updateState({
        status: 'error',
        errorMessage:
          commitResult.errorMessage ?? 'Could not persist initial new world save.',
      });
    }

    return { seed: nextSeed, commitResult };
  }

  public dispose(): void {
    this.autosave.dispose();
    this.repository.close();
    this.listeners.clear();
  }
}
