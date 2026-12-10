import {
  PersistenceBackend,
  PersistenceErrorCode,
  SaveBackupRecord,
  SaveCommitResult,
  SaveGame,
  SaveMetadataRecord,
  SaveRecordEnvelope,
} from './PersistenceTypes';

export const PERSISTENCE_DB_NAME = 'LostInOrbitPersistenceDB';
export const PERSISTENCE_DB_VERSION = 1;

export const STORE_SAVE_SLOTS = 'saveSlots';
export const STORE_SAVE_BACKUPS = 'saveBackups';
export const STORE_METADATA = 'metadata';

/**
 * Deterministic fast integrity hash over serialized save payload JSON.
 * Used to detect truncated writes or bit-level storage corruption before trusting a record.
 */
export function computeSaveChecksum(payload: unknown): string {
  const json = JSON.stringify(payload);
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x9e3779b9 >>> 0;
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

export function isEnvelopeRecord(raw: unknown): raw is SaveRecordEnvelope {
  if (!raw || typeof raw !== 'object') return false;
  const rec = raw as Partial<SaveRecordEnvelope>;
  return (
    typeof rec.slotId === 'string' &&
    typeof rec.checksum === 'string' &&
    typeof rec.savedAt === 'number' &&
    rec.payload !== undefined &&
    rec.payload !== null &&
    typeof rec.payload === 'object'
  );
}

export function verifyEnvelopeIntegrity(raw: unknown): {
  ok: boolean;
  payload?: unknown;
  reason?: string;
} {
  if (!isEnvelopeRecord(raw)) {
    return { ok: false, reason: 'Save record envelope is malformed' };
  }
  const actual = computeSaveChecksum(raw.payload);
  if (actual !== raw.checksum) {
    return {
      ok: false,
      reason: 'Save checksum mismatch (data corruption detected)',
    };
  }
  return { ok: true, payload: raw.payload };
}

function classifyIndexedDBError(err: unknown): {
  code: PersistenceErrorCode;
  message: string;
} {
  if (err && typeof err === 'object') {
    const name = String((err as { name?: unknown }).name ?? '');
    const msg = String((err as { message?: unknown }).message ?? '');
    if (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      msg.toLowerCase().includes('quota')
    ) {
      return {
        code: 'QUOTA_EXCEEDED',
        message: 'Browser storage quota exceeded. Free browser storage and retry.',
      };
    }
    if (name === 'AbortError') {
      return {
        code: 'TRANSACTION_ABORTED',
        message: 'Save transaction was aborted before completion.',
      };
    }
    if (name === 'SecurityError' || name === 'InvalidStateError') {
      return {
        code: 'UNAVAILABLE',
        message: 'IndexedDB storage is blocked or unavailable in this browser context.',
      };
    }
    if (msg) {
      return { code: 'UNKNOWN', message: msg };
    }
  }
  return { code: 'UNKNOWN', message: 'Unexpected persistence storage failure.' };
}

/**
 * Browser IndexedDB backend implementing atomic multi-store commits, backup rotation,
 * quota error handling, and graceful fallback when IndexedDB is unavailable.
 */
export class IndexedDBPersistenceDatabase implements PersistenceBackend {
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private dbInstance: IDBDatabase | null = null;

  constructor(dbName = PERSISTENCE_DB_NAME) {
    this.dbName = dbName;
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.dbInstance) {
      return Promise.resolve(this.dbInstance);
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      return Promise.reject(
        Object.assign(new Error('IndexedDB is unavailable'), {
          name: 'SecurityError',
        })
      );
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = indexedDB.open(this.dbName, PERSISTENCE_DB_VERSION);
      } catch (err) {
        this.dbPromise = null;
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SAVE_SLOTS)) {
          db.createObjectStore(STORE_SAVE_SLOTS, { keyPath: 'slotId' });
        }
        if (!db.objectStoreNames.contains(STORE_SAVE_BACKUPS)) {
          db.createObjectStore(STORE_SAVE_BACKUPS, { keyPath: 'slotId' });
        }
        if (!db.objectStoreNames.contains(STORE_METADATA)) {
          db.createObjectStore(STORE_METADATA, { keyPath: 'key' });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        this.dbInstance = db;
        db.onversionchange = () => {
          db.close();
          this.dbInstance = null;
          this.dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('Failed to open IndexedDB database'));
      };

      req.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('IndexedDB open request was blocked by another tab'));
      };
    });

    return this.dbPromise;
  }

  public async isAvailable(): Promise<boolean> {
    try {
      await this.openDatabase();
      return true;
    } catch {
      return false;
    }
  }

  public async commitSaveAtomic(
    slotId: string,
    payload: SaveGame
  ): Promise<SaveCommitResult> {
    let db: IDBDatabase;
    try {
      db = await this.openDatabase();
    } catch (err) {
      const classified = classifyIndexedDBError(err);
      return {
        ok: false,
        errorCode: classified.code,
        errorMessage: classified.message,
      };
    }

    const savedAt = payload.metadata.updatedAt;
    const envelope: SaveRecordEnvelope = {
      slotId,
      checksum: computeSaveChecksum(payload),
      savedAt,
      payload,
    };

    return new Promise<SaveCommitResult>((resolve) => {
      let settled = false;
      const finish = (res: SaveCommitResult) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };

      let tx: IDBTransaction;
      try {
        tx = db.transaction(
          [STORE_SAVE_SLOTS, STORE_SAVE_BACKUPS, STORE_METADATA],
          'readwrite'
        );
      } catch (err) {
        const classified = classifyIndexedDBError(err);
        finish({
          ok: false,
          errorCode: classified.code,
          errorMessage: classified.message,
        });
        return;
      }

      const slotsStore = tx.objectStore(STORE_SAVE_SLOTS);
      const backupsStore = tx.objectStore(STORE_SAVE_BACKUPS);
      const metaStore = tx.objectStore(STORE_METADATA);

      // Step 1: Read previous primary save to rotate into saveBackups ONLY if intact
      const getPrevReq = slotsStore.get(slotId);
      getPrevReq.onsuccess = () => {
        const prev = getPrevReq.result as unknown;
        if (prev && verifyEnvelopeIntegrity(prev).ok) {
          const prevEnv = prev as SaveRecordEnvelope;
          const backup: SaveBackupRecord = {
            slotId,
            backupId: `${slotId}-rev-${prevEnv.payload.metadata.revision}-${prevEnv.savedAt}`,
            savedAt: prevEnv.savedAt,
            checksum: prevEnv.checksum,
            payload: prevEnv.payload,
          };
          backupsStore.put(backup);
        }

        // Step 2: Write new primary save envelope
        slotsStore.put(envelope);

        // Step 3: Update metadata store atomically inside the exact same transaction
        const metaActive: SaveMetadataRecord = {
          key: 'lastActiveSlotId',
          value: slotId,
          updatedAt: savedAt,
        };
        const metaLastSaved: SaveMetadataRecord = {
          key: 'lastCommitTimestamp',
          value: savedAt,
          updatedAt: savedAt,
        };
        metaStore.put(metaActive);
        metaStore.put(metaLastSaved);
      };

      tx.oncomplete = () => {
        finish({
          ok: true,
          savedAt,
          revision: payload.metadata.revision,
        });
      };

      tx.onabort = () => {
        const classified = classifyIndexedDBError(
          tx.error ?? new Error('Transaction aborted')
        );
        finish({
          ok: false,
          errorCode: classified.code,
          errorMessage: classified.message,
        });
      };

      tx.onerror = () => {
        const classified = classifyIndexedDBError(
          tx.error ?? new Error('Transaction error')
        );
        finish({
          ok: false,
          errorCode: classified.code,
          errorMessage: classified.message,
        });
      };
    });
  }

  public async archivePrimaryAndReset(
    slotId: string,
    freshPayload: SaveGame
  ): Promise<SaveCommitResult> {
    // Same atomic transaction: rotates previous intact save into saveBackups and writes new world
    return this.commitSaveAtomic(slotId, freshPayload);
  }

  public async readPrimaryRaw(slotId: string): Promise<unknown | null> {
    const db = await this.openDatabase();
    return new Promise<unknown | null>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVE_SLOTS], 'readonly');
      const req = tx.objectStore(STORE_SAVE_SLOTS).get(slotId);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read primary save'));
    });
  }

  public async readBackupRaw(slotId: string): Promise<unknown | null> {
    const db = await this.openDatabase();
    return new Promise<unknown | null>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVE_BACKUPS], 'readonly');
      const req = tx.objectStore(STORE_SAVE_BACKUPS).get(slotId);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read backup save'));
    });
  }

  public async listPrimaryRaw(): Promise<unknown[]> {
    const db = await this.openDatabase();
    return new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVE_SLOTS], 'readonly');
      const req = tx.objectStore(STORE_SAVE_SLOTS).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error('Failed to list save slots'));
    });
  }

  public async deleteSlot(slotId: string): Promise<void> {
    const db = await this.openDatabase();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_SAVE_SLOTS, STORE_SAVE_BACKUPS], 'readwrite');
      tx.objectStore(STORE_SAVE_SLOTS).delete(slotId);
      tx.objectStore(STORE_SAVE_BACKUPS).delete(slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete save slot'));
      tx.onabort = () => reject(tx.error ?? new Error('Delete transaction aborted'));
    });
  }

  public close(): void {
    if (this.dbInstance) {
      this.dbInstance.close();
      this.dbInstance = null;
      this.dbPromise = null;
    }
  }
}

/**
 * Deterministic transactional in-memory backend mirroring IndexedDBPersistenceDatabase.
 * Used for automated unit & integration tests (including atomic rollback, quota errors,
 * unavailability, and raw corruption injection) in headless Node.js.
 */
export class InMemoryPersistenceDatabase implements PersistenceBackend {
  private readonly saveSlots = new Map<string, unknown>();
  private readonly saveBackups = new Map<string, unknown>();
  private readonly metadata = new Map<string, SaveMetadataRecord>();

  public available = true;
  public failNextCommitWith: PersistenceErrorCode | null = null;
  public commitDelayMs = 0;
  public commitCount = 0;

  public async isAvailable(): Promise<boolean> {
    return this.available;
  }

  public async commitSaveAtomic(
    slotId: string,
    payload: SaveGame
  ): Promise<SaveCommitResult> {
    if (!this.available) {
      return {
        ok: false,
        errorCode: 'UNAVAILABLE',
        errorMessage: 'IndexedDB storage is unavailable.',
      };
    }

    if (this.commitDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.commitDelayMs));
    }

    // Clone current state for true atomic rollback on simulated failure
    const prevSlot = this.saveSlots.has(slotId)
      ? structuredClone(this.saveSlots.get(slotId))
      : undefined;
    const prevBackup = this.saveBackups.has(slotId)
      ? structuredClone(this.saveBackups.get(slotId))
      : undefined;

    if (this.failNextCommitWith) {
      const code = this.failNextCommitWith;
      this.failNextCommitWith = null;
      // Restore untouched prior records
      if (prevSlot !== undefined) this.saveSlots.set(slotId, prevSlot);
      if (prevBackup !== undefined) this.saveBackups.set(slotId, prevBackup);
      return {
        ok: false,
        errorCode: code,
        errorMessage:
          code === 'QUOTA_EXCEEDED'
            ? 'Browser storage quota exceeded.'
            : 'Simulated atomic transaction failure.',
      };
    }

    const clonedPayload = structuredClone(payload);
    const savedAt = clonedPayload.metadata.updatedAt;
    const envelope: SaveRecordEnvelope = {
      slotId,
      checksum: computeSaveChecksum(clonedPayload),
      savedAt,
      payload: clonedPayload,
    };

    const existing = this.saveSlots.get(slotId);
    if (existing && verifyEnvelopeIntegrity(existing).ok) {
      const prevEnv = existing as SaveRecordEnvelope;
      const backup: SaveBackupRecord = {
        slotId,
        backupId: `${slotId}-rev-${prevEnv.payload.metadata.revision}-${prevEnv.savedAt}`,
        savedAt: prevEnv.savedAt,
        checksum: prevEnv.checksum,
        payload: structuredClone(prevEnv.payload),
      };
      this.saveBackups.set(slotId, backup);
    }

    this.saveSlots.set(slotId, envelope);
    this.metadata.set('lastActiveSlotId', {
      key: 'lastActiveSlotId',
      value: slotId,
      updatedAt: savedAt,
    });
    this.metadata.set('lastCommitTimestamp', {
      key: 'lastCommitTimestamp',
      value: savedAt,
      updatedAt: savedAt,
    });

    this.commitCount++;
    return {
      ok: true,
      savedAt,
      revision: clonedPayload.metadata.revision,
    };
  }

  public async archivePrimaryAndReset(
    slotId: string,
    freshPayload: SaveGame
  ): Promise<SaveCommitResult> {
    return this.commitSaveAtomic(slotId, freshPayload);
  }

  public async readPrimaryRaw(slotId: string): Promise<unknown | null> {
    if (!this.available) throw new Error('Database unavailable');
    const val = this.saveSlots.get(slotId);
    return val !== undefined ? structuredClone(val) : null;
  }

  public async readBackupRaw(slotId: string): Promise<unknown | null> {
    if (!this.available) throw new Error('Database unavailable');
    const val = this.saveBackups.get(slotId);
    return val !== undefined ? structuredClone(val) : null;
  }

  public async listPrimaryRaw(): Promise<unknown[]> {
    if (!this.available) throw new Error('Database unavailable');
    return Array.from(this.saveSlots.values()).map((v) => structuredClone(v));
  }

  public async deleteSlot(slotId: string): Promise<void> {
    this.saveSlots.delete(slotId);
    this.saveBackups.delete(slotId);
  }

  public injectRawPrimary(slotId: string, raw: unknown): void {
    this.saveSlots.set(slotId, raw);
  }

  public injectRawBackup(slotId: string, raw: unknown): void {
    this.saveBackups.set(slotId, raw);
  }

  public getMetadata(key: string): SaveMetadataRecord | undefined {
    return this.metadata.get(key);
  }

  public close(): void {
    // No-op for in-memory test database
  }
}
