import { SaveCommitResult } from './PersistenceTypes';

export interface AutosaveConfig {
  periodicIntervalMs: number;
  eventDebounceMs: number;
}

export const DEFAULT_AUTOSAVE_CONFIG: AutosaveConfig = {
  periodicIntervalMs: 60_000,
  eventDebounceMs: 2_500,
};

export interface AutosaveHost {
  canAutosave: () => boolean;
  isRestoring: () => boolean;
  executeSave: (reason: string) => Promise<SaveCommitResult>;
}

/**
 * Non-blocking autosave scheduler supporting:
 * - Periodic saves while PLAYING (default 60s)
 * - Event-triggered debounced saves on meaningful world/inventory mutations
 * - Dirty tracking (skips redundant commits when nothing changed)
 * - Single-flight write locking (never allows overlapping IndexedDB transactions)
 * - Immediate flush on Return to Menu, visibilitychange, or pagehide
 */
export class AutosaveManager {
  private readonly host: AutosaveHost;
  private readonly config: AutosaveConfig;

  private periodicTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  private dirty = false;
  private lastDirtyReason = 'periodic';
  private saveInFlight: Promise<SaveCommitResult> | null = null;
  private queuedTrailingSave = false;
  private disposed = false;

  constructor(host: AutosaveHost, config: Partial<AutosaveConfig> = {}) {
    this.host = host;
    this.config = { ...DEFAULT_AUTOSAVE_CONFIG, ...config };
  }

  public start(): void {
    if (this.disposed || this.periodicTimer !== null) return;
    this.periodicTimer = setInterval(() => {
      if (this.disposed) return;
      if (!this.dirty) return;
      if (this.host.isRestoring() || !this.host.canAutosave()) return;
      void this.triggerSave('periodic');
    }, this.config.periodicIntervalMs);
    if (
      this.periodicTimer &&
      typeof (this.periodicTimer as { unref?: () => void }).unref === 'function'
    ) {
      (this.periodicTimer as { unref: () => void }).unref();
    }
  }

  public stop(): void {
    if (this.periodicTimer !== null) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
    this.clearDebounce();
  }

  public isDirty(): boolean {
    return this.dirty;
  }

  public isSaving(): boolean {
    return this.saveInFlight !== null;
  }

  /**
   * Marks the world dirty and schedules a debounced autosave if eligible.
   * Ignored while restoration is running so restore never triggers a premature save.
   */
  public markDirty(reason: string, scheduleDebounced = true): void {
    if (this.disposed || this.host.isRestoring()) return;
    this.dirty = true;
    this.lastDirtyReason = reason;

    if (scheduleDebounced && this.host.canAutosave()) {
      this.clearDebounce();
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        if (this.disposed || !this.dirty) return;
        if (this.host.isRestoring() || !this.host.canAutosave()) return;
        void this.triggerSave(this.lastDirtyReason);
      }, this.config.eventDebounceMs);
    }
  }

  public clearDirty(): void {
    this.dirty = false;
    this.clearDebounce();
  }

  /**
   * Triggers an immediate single-flight save (e.g. Manual Save, Return to Menu, unload).
   * If a save is already running, waits for it and runs one clean follow-up if still dirty.
   */
  public async flushNow(
    reason: string,
    forceEvenIfClean = false
  ): Promise<SaveCommitResult> {
    if (this.disposed || this.host.isRestoring()) {
      return {
        ok: false,
        errorCode: 'UNKNOWN',
        errorMessage: 'Cannot save while world restoration is in progress.',
      };
    }

    this.clearDebounce();
    if (!forceEvenIfClean && !this.dirty) {
      return { ok: true };
    }

    return this.triggerSave(reason);
  }

  private async triggerSave(reason: string): Promise<SaveCommitResult> {
    if (this.saveInFlight) {
      this.queuedTrailingSave = true;
      const firstResult = await this.saveInFlight;
      if (this.queuedTrailingSave && !this.disposed && !this.host.isRestoring()) {
        this.queuedTrailingSave = false;
        return this.triggerSave(reason);
      }
      return firstResult;
    }

    // Clear dirty before async write so any mutation occurring DURING the async commit
    // cleanly re-marks dirty and schedules a follow-up save.
    this.dirty = false;

    const runPromise = (async (): Promise<SaveCommitResult> => {
      try {
        const res = await this.host.executeSave(reason);
        if (!res.ok) {
          // Preserve dirty state so next retry / autosave attempts again
          this.dirty = true;
        }
        return res;
      } catch (err) {
        this.dirty = true;
        return {
          ok: false,
          errorCode: 'UNKNOWN',
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    })();

    this.saveInFlight = runPromise;
    const result = await runPromise;
    this.saveInFlight = null;

    if (
      this.queuedTrailingSave &&
      !this.disposed &&
      !this.host.isRestoring() &&
      this.dirty
    ) {
      this.queuedTrailingSave = false;
      void this.triggerSave(this.lastDirtyReason);
    }

    return result;
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
  }
}
