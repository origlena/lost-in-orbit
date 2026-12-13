import { getTerrainChunkKey } from './TerrainChunkConfig';
import { TerrainChunkCoord } from './TerrainChunkTypes';
import {
  getChunkChebyshevDistance,
  getContinuousChunkDistance,
} from './TerrainLODSelector';
import {
  isValidLifecycleTransition,
  TerrainChunkLifecycleState,
  TerrainLODLevel,
  TerrainStreamingConfig,
} from './TerrainStreamingConfig';

export interface TerrainStreamingJob {
  key: string;
  coord: TerrainChunkCoord;
  targetLOD: TerrainLODLevel;
  priority: number;
  urgent: boolean;
  isLODTransition: boolean;
  enqueuedAtSec: number;
  attempts: number;
  nextEligibleAtSec: number;
  canceled: boolean;
}

export interface StreamingPriorityContext {
  playerChunk: TerrainChunkCoord;
  playerWorldX: number;
  playerWorldZ: number;
  velocityX: number;
  velocityZ: number;
  cameraForwardX: number;
  cameraForwardZ: number;
  chunkWidth: number;
  chunkDepth: number;
}

/**
 * Pure priority score for a chunk build/upgrade job. Higher score runs first.
 * Ordering guarantees:
 * 1. Immediate collision/gameplay neighborhood (3x3 around player) always highest priority.
 * 2. Urgent physics/surface fallback requests boosted to top of queue.
 * 3. Closer chunks beat farther chunks.
 * 4. Chunks ahead of player velocity vector beat chunks behind.
 * 5. Subtle camera-forward bias breaks ties naturally.
 */
export function computeStreamingJobPriority(
  coord: TerrainChunkCoord,
  targetLOD: TerrainLODLevel,
  urgent: boolean,
  ctx: StreamingPriorityContext
): number {
  const intDist = getChunkChebyshevDistance(coord, ctx.playerChunk);
  const dx = coord.cx * ctx.chunkWidth - ctx.playerWorldX;
  const dz = coord.cz * ctx.chunkDepth - ctx.playerWorldZ;
  const distMeters = Math.hypot(dx, dz);
  const invDist = distMeters > 1e-4 ? 1 / distMeters : 0;
  const dirX = dx * invDist;
  const dirZ = dz * invDist;

  let score = 0;

  // Tier 1: Urgent collision or immediate 3x3 gameplay neighborhood
  if (urgent) {
    score += 100_000;
  }
  if (intDist === 0) {
    score += 50_000;
  } else if (intDist <= 1) {
    score += 20_000;
  }

  // Tier 2: Distance falloff (closer chunks always strongly preferred)
  score += Math.max(0, 10_000 - intDist * 1_500 - distMeters * 2.5);

  // Tier 3: LOD tier preference (HIGH > MEDIUM > LOW)
  if (targetLOD === TerrainLODLevel.HIGH) score += 600;
  else if (targetLOD === TerrainLODLevel.MEDIUM) score += 250;

  // Tier 4: Movement velocity directional bias
  const speed = Math.hypot(ctx.velocityX, ctx.velocityZ);
  if (speed > 0.25 && distMeters > 1e-3) {
    const vDot = (ctx.velocityX * dirX + ctx.velocityZ * dirZ) / speed;
    score += vDot * 450;
  }

  // Tier 5: Camera forward bias
  const camLen = Math.hypot(ctx.cameraForwardX, ctx.cameraForwardZ);
  if (camLen > 1e-3 && distMeters > 1e-3) {
    const cDot = (ctx.cameraForwardX * dirX + ctx.cameraForwardZ * dirZ) / camLen;
    score += cDot * 180;
  }

  return score;
}

/**
 * Bounded prioritized streaming scheduler with explicit chunk lifecycle tracking,
 * job deduplication, cancellation, controlled retries with cooldown, and per-frame
 * build budgeting.
 */
export class TerrainStreamingScheduler {
  private readonly config: TerrainStreamingConfig;
  private readonly states = new Map<string, TerrainChunkLifecycleState>();
  private readonly queue = new Map<string, TerrainStreamingJob>();
  private readonly failureAttempts = new Map<string, number>();
  private readonly retryAfterSec = new Map<string, number>();

  private nowSec = 0;
  private totalCanceledJobs = 0;
  private totalFailedJobs = 0;

  constructor(config: TerrainStreamingConfig) {
    this.config = config;
  }

  public advanceTime(dt: number): void {
    if (Number.isFinite(dt) && dt > 0) {
      this.nowSec += dt;
    }
  }

  public getTimeSec(): number {
    return this.nowSec;
  }

  public getLifecycleState(key: string): TerrainChunkLifecycleState {
    return this.states.get(key) ?? 'ABSENT';
  }

  public transitionState(
    key: string,
    next: TerrainChunkLifecycleState
  ): boolean {
    const prev = this.getLifecycleState(key);
    if (!isValidLifecycleTransition(prev, next)) {
      return false;
    }
    if (next === 'ABSENT') {
      this.states.delete(key);
    } else {
      this.states.set(key, next);
    }
    return true;
  }

  public markActive(key: string): void {
    const prev = this.getLifecycleState(key);
    if (prev === 'ABSENT' || prev === 'READY') {
      this.transitionState(key, 'ACTIVE');
    } else if (prev === 'GENERATING') {
      this.transitionState(key, 'READY');
      this.transitionState(key, 'ACTIVE');
    } else {
      this.states.set(key, 'ACTIVE');
    }
    this.queue.delete(key);
    this.failureAttempts.delete(key);
    this.retryAfterSec.delete(key);
  }

  public markUnloading(key: string): void {
    if (this.queue.delete(key)) {
      this.totalCanceledJobs++;
    }
    const prev = this.getLifecycleState(key);
    if (prev !== 'ABSENT') {
      this.states.set(key, 'UNLOADING');
    }
  }

  public markAbsent(key: string): void {
    this.queue.delete(key);
    this.states.delete(key);
    this.failureAttempts.delete(key);
    this.retryAfterSec.delete(key);
  }

  public isQueued(key: string): boolean {
    return this.queue.has(key);
  }

  public getQueuedCount(): number {
    return this.queue.size;
  }

  public getStateCounts(): {
    queued: number;
    generating: number;
    ready: number;
    active: number;
    unloading: number;
  } {
    let queued = 0;
    let generating = 0;
    let ready = 0;
    let active = 0;
    let unloading = 0;
    for (const st of this.states.values()) {
      if (st === 'QUEUED') queued++;
      else if (st === 'GENERATING') generating++;
      else if (st === 'READY') ready++;
      else if (st === 'ACTIVE') active++;
      else if (st === 'UNLOADING') unloading++;
    }
    return { queued, generating, ready, active, unloading };
  }

  public getTotalCanceledJobs(): number {
    return this.totalCanceledJobs;
  }

  public getTotalFailedJobs(): number {
    return this.totalFailedJobs;
  }

  /**
   * Deduplicating enqueue: updates priority / targetLOD in place if already queued.
   * Respects failure retry cooldown and maxQueuedJobs bound by evicting lowest-priority
   * non-urgent job when full.
   */
  public enqueue(
    coord: TerrainChunkCoord,
    targetLOD: TerrainLODLevel,
    priority: number,
    options: { urgent?: boolean; isLODTransition?: boolean } = {}
  ): boolean {
    const key = getTerrainChunkKey(coord.cx, coord.cz);
    const urgent = Boolean(options.urgent);
    const isLODTransition = Boolean(options.isLODTransition);
    const currentState = this.getLifecycleState(key);

    if (currentState === 'GENERATING' || currentState === 'UNLOADING') {
      return false;
    }

    const attempts = this.failureAttempts.get(key) ?? 0;
    if (attempts > this.config.maxRetriesPerChunk && !urgent) {
      return false;
    }

    const retryAt = this.retryAfterSec.get(key) ?? 0;
    if (!urgent && retryAt > this.nowSec) {
      return false;
    }

    const existing = this.queue.get(key);
    if (existing) {
      existing.targetLOD = targetLOD;
      existing.priority = Math.max(existing.priority, priority);
      existing.urgent = existing.urgent || urgent;
      existing.isLODTransition = existing.isLODTransition || isLODTransition;
      existing.canceled = false;
      if (urgent) existing.nextEligibleAtSec = 0;
      return true;
    }

    // Enforce bounded queue size by dropping lowest-priority non-urgent entry
    if (this.queue.size >= this.config.maxQueuedJobs) {
      let worstKey: string | null = null;
      let worstPriority = Infinity;
      for (const [k, job] of this.queue.entries()) {
        if (!job.urgent && job.priority < worstPriority) {
          worstPriority = job.priority;
          worstKey = k;
        }
      }
      if (worstKey !== null && priority > worstPriority) {
        this.cancelJob(worstKey);
      } else {
        return false;
      }
    }

    if (currentState === 'ABSENT') {
      this.transitionState(key, 'QUEUED');
    } else if (currentState === 'ACTIVE') {
      // Keep ACTIVE state visible while LOD rebuild job sits in queue, or allow QUEUED transition
      // Note: ACTIVE -> QUEUED is legal, and mesh remains visible until swap completes.
      this.transitionState(key, 'QUEUED');
    }

    this.queue.set(key, {
      key,
      coord: { cx: Math.trunc(coord.cx), cz: Math.trunc(coord.cz) },
      targetLOD,
      priority,
      urgent,
      isLODTransition,
      enqueuedAtSec: this.nowSec,
      attempts,
      nextEligibleAtSec: retryAt,
      canceled: false,
    });
    return true;
  }

  /**
   * Cancels a queued job safely without creating orphan states.
   */
  public cancelJob(key: string, hasActiveChunk = false): boolean {
    const job = this.queue.get(key);
    if (!job) return false;
    job.canceled = true;
    this.queue.delete(key);
    this.totalCanceledJobs++;

    if (hasActiveChunk) {
      this.states.set(key, 'ACTIVE');
    } else if (this.getLifecycleState(key) === 'QUEUED') {
      this.transitionState(key, 'ABSENT');
    }
    return true;
  }

  /**
   * Cancels queued jobs outside the active streaming radius and reprioritizes remaining ones.
   */
  public reprioritizeAndPrune(
    ctx: StreamingPriorityContext,
    desiredKeys: ReadonlySet<string>,
    hasActiveChunk: (key: string) => boolean
  ): void {
    const toCancel: string[] = [];
    for (const [key, job] of this.queue.entries()) {
      if (!desiredKeys.has(key) && !job.urgent) {
        toCancel.push(key);
        continue;
      }
      job.priority = computeStreamingJobPriority(
        job.coord,
        job.targetLOD,
        job.urgent,
        ctx
      );
    }
    for (let i = 0; i < toCancel.length; i++) {
      const k = toCancel[i];
      this.cancelJob(k, hasActiveChunk(k));
    }
  }

  /**
   * Pops up to `budget` highest-priority eligible jobs from the queue and transitions
   * each to `GENERATING`. Strictly bounded by `maxCount`.
   */
  public popBatch(maxCount: number): TerrainStreamingJob[] {
    const limit = Math.max(0, Math.min(maxCount, this.queue.size));
    if (limit === 0) return [];

    const eligible: TerrainStreamingJob[] = [];
    for (const job of this.queue.values()) {
      if (!job.canceled && job.nextEligibleAtSec <= this.nowSec) {
        eligible.push(job);
      }
    }
    if (eligible.length === 0) return [];

    eligible.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (a.coord.cz !== b.coord.cz) return a.coord.cz - b.coord.cz;
      return a.coord.cx - b.coord.cx;
    });

    const selected = eligible.slice(0, limit);
    for (let i = 0; i < selected.length; i++) {
      const job = selected[i];
      this.queue.delete(job.key);
      this.transitionState(job.key, 'GENERATING');
    }
    return selected;
  }

  /**
   * Records a controlled job failure and schedules a bounded retry after cooldown.
   */
  public handleJobFailure(
    job: TerrainStreamingJob,
    hasActiveChunk: boolean
  ): void {
    this.totalFailedJobs++;
    const nextAttempts = (this.failureAttempts.get(job.key) ?? 0) + 1;
    this.failureAttempts.set(job.key, nextAttempts);

    if (nextAttempts <= this.config.maxRetriesPerChunk) {
      const cooldown = this.config.retryCooldownSeconds * nextAttempts;
      this.retryAfterSec.set(job.key, this.nowSec + cooldown);
      if (hasActiveChunk) {
        this.states.set(job.key, 'ACTIVE');
      } else {
        this.transitionState(job.key, 'ABSENT');
      }
    } else {
      // Exhausted retries: revert cleanly so no chunk is stuck in GENERATING
      if (hasActiveChunk) {
        this.states.set(job.key, 'ACTIVE');
      } else {
        this.transitionState(job.key, 'ABSENT');
      }
    }
  }

  public getContinuousDistanceHelper(
    playerWorldX: number,
    playerWorldZ: number,
    coord: TerrainChunkCoord,
    chunkWidth: number,
    chunkDepth: number
  ): number {
    return getContinuousChunkDistance(
      playerWorldX,
      playerWorldZ,
      coord,
      {
        chunkWidth,
        chunkDepth,
        resolution: 112,
        gridRadius: 1,
        seed: 0,
        terrainConfig: {} as never,
      }
    );
  }

  public clear(): void {
    this.queue.clear();
    this.states.clear();
    this.failureAttempts.clear();
    this.retryAfterSec.clear();
  }
}
