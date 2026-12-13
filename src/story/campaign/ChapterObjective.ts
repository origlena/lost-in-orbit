/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CampaignChapterId,
  CampaignEventPayload,
  CampaignObjectiveDefinition,
  CampaignObjectiveRuntime,
  CampaignObjectiveState,
} from './CampaignTypes';
import type { CampaignRegistry } from './CampaignRegistry';

export interface ObjectiveUpdateResult {
  changed: boolean;
  completedObjectiveIds: string[];
  updatedObjectiveIds: string[];
}

/**
 * Manages objective lifecycle (LOCKED -> AVAILABLE -> ACTIVE -> COMPLETED | FAILED)
 * strictly from verified gameplay events. Menu clicks cannot fabricate completions.
 */
export class CampaignObjectiveController {
  private readonly registry: CampaignRegistry;
  private readonly runtimes = new Map<string, CampaignObjectiveRuntime>();

  constructor(registry: CampaignRegistry) {
    this.registry = registry;
    this.reset();
  }

  public reset(): void {
    this.runtimes.clear();
    for (const obj of this.registry.getAllObjectives()) {
      this.runtimes.set(obj.id, {
        id: obj.id,
        chapterId: obj.chapterId,
        state: 'LOCKED',
        currentCount: 0,
        targetCount: Math.max(1, obj.targetCount),
        completedAt: null,
      });
    }
  }

  public getRuntime(objectiveId: string): CampaignObjectiveRuntime | undefined {
    const rt = this.runtimes.get(objectiveId);
    return rt ? { ...rt } : undefined;
  }

  public getChapterObjectiveRuntimes(chapterId: CampaignChapterId): CampaignObjectiveRuntime[] {
    return this.registry
      .getChapterObjectives(chapterId)
      .map((obj) => this.runtimes.get(obj.id))
      .filter((rt): rt is CampaignObjectiveRuntime => Boolean(rt))
      .map((rt) => ({ ...rt }));
  }

  /**
   * Unlocks all objectives for a chapter that is newly unlocked (marking them AVAILABLE
   * if currently LOCKED). Does not alter already ACTIVE or COMPLETED objectives.
   */
  public makeChapterObjectivesAvailable(chapterId: CampaignChapterId): boolean {
    let changed = false;
    for (const obj of this.registry.getChapterObjectives(chapterId)) {
      const rt = this.runtimes.get(obj.id);
      if (rt && rt.state === 'LOCKED') {
        rt.state = 'AVAILABLE';
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Activates all non-completed objectives for the active chapter.
   */
  public activateChapterObjectives(chapterId: CampaignChapterId): boolean {
    let changed = false;
    for (const obj of this.registry.getChapterObjectives(chapterId)) {
      const rt = this.runtimes.get(obj.id);
      if (rt && (rt.state === 'LOCKED' || rt.state === 'AVAILABLE')) {
        rt.state = 'ACTIVE';
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Applies a real gameplay event to matching objectives in eligible chapters.
   * Duplicate completions are strictly prevented.
   */
  public applyEvent(
    event: CampaignEventPayload,
    eligibleChapterIds: ReadonlySet<CampaignChapterId>
  ): ObjectiveUpdateResult {
    const completedObjectiveIds: string[] = [];
    const updatedObjectiveIds: string[] = [];
    const amount = Math.max(1, Math.floor(event.amount ?? 1));
    const timestamp = event.timestamp ?? Date.now();

    for (const obj of this.registry.getAllObjectives()) {
      if (!eligibleChapterIds.has(obj.chapterId)) continue;
      if (obj.trigger !== event.trigger) continue;
      if (!this.matchesTarget(obj, event)) continue;

      const rt = this.runtimes.get(obj.id);
      if (!rt) continue;
      if (rt.state === 'COMPLETED' || rt.state === 'FAILED') continue;
      if (rt.state === 'LOCKED') continue;

      const nextCount = Math.min(rt.targetCount, rt.currentCount + amount);
      if (nextCount === rt.currentCount && rt.state === 'ACTIVE') continue;

      rt.currentCount = nextCount;
      if (rt.state === 'AVAILABLE') {
        rt.state = 'ACTIVE';
      }
      updatedObjectiveIds.push(obj.id);

      if (rt.currentCount >= rt.targetCount) {
        rt.state = 'COMPLETED';
        rt.completedAt = timestamp;
        completedObjectiveIds.push(obj.id);
      }
    }

    return {
      changed: updatedObjectiveIds.length > 0 || completedObjectiveIds.length > 0,
      completedObjectiveIds,
      updatedObjectiveIds,
    };
  }

  /**
   * Marks a specific validated objective complete (used strictly by deterministic
   * legacy StoryManager mission synchronization or verified gameplay systems).
   * Rejects unknown objective IDs and prevents duplicate completion.
   */
  public completeObjectiveFromSystem(
    objectiveId: string,
    timestamp = Date.now()
  ): { ok: boolean; alreadyCompleted: boolean } {
    const def = this.registry.getObjective(objectiveId);
    const rt = this.runtimes.get(objectiveId);
    if (!def || !rt) {
      return { ok: false, alreadyCompleted: false };
    }
    if (rt.state === 'COMPLETED') {
      return { ok: false, alreadyCompleted: true };
    }
    rt.currentCount = rt.targetCount;
    rt.state = 'COMPLETED';
    rt.completedAt = timestamp;
    return { ok: true, alreadyCompleted: false };
  }

  public failObjective(objectiveId: string): boolean {
    const rt = this.runtimes.get(objectiveId);
    if (!rt || rt.state === 'COMPLETED' || rt.state === 'FAILED') {
      return false;
    }
    rt.state = 'FAILED';
    return true;
  }

  public areMainObjectivesComplete(chapterId: CampaignChapterId): boolean {
    const chapter = this.registry.getChapter(chapterId);
    if (!chapter || chapter.mainObjectives.length === 0) return false;
    return chapter.mainObjectives.every((obj) => this.runtimes.get(obj.id)?.state === 'COMPLETED');
  }

  public getMainObjectiveCounts(chapterId: CampaignChapterId): { completed: number; total: number } {
    const chapter = this.registry.getChapter(chapterId);
    if (!chapter) return { completed: 0, total: 0 };
    let completed = 0;
    for (const obj of chapter.mainObjectives) {
      if (this.runtimes.get(obj.id)?.state === 'COMPLETED') completed++;
    }
    return { completed, total: chapter.mainObjectives.length };
  }

  public getOptionalDiscoveryCounts(chapterId: CampaignChapterId): { completed: number; total: number } {
    const chapter = this.registry.getChapter(chapterId);
    if (!chapter) return { completed: 0, total: 0 };
    let completed = 0;
    for (const obj of chapter.optionalDiscoveries) {
      if (this.runtimes.get(obj.id)?.state === 'COMPLETED') completed++;
    }
    return { completed, total: chapter.optionalDiscoveries.length };
  }

  public exportStates(): Record<
    string,
    { state: CampaignObjectiveState; currentCount: number; completedAt: number | null }
  > {
    const out: Record<
      string,
      { state: CampaignObjectiveState; currentCount: number; completedAt: number | null }
    > = {};
    for (const [id, rt] of this.runtimes.entries()) {
      if (rt.state !== 'LOCKED' || rt.currentCount > 0) {
        out[id] = {
          state: rt.state,
          currentCount: rt.currentCount,
          completedAt: rt.completedAt,
        };
      }
    }
    return out;
  }

  public restoreStates(
    saved: Record<
      string,
      { state: CampaignObjectiveState; currentCount: number; completedAt: number | null }
    >
  ): void {
    this.reset();
    for (const [id, entry] of Object.entries(saved)) {
      const rt = this.runtimes.get(id);
      if (!rt) continue;
      if (
        entry.state === 'LOCKED' ||
        entry.state === 'AVAILABLE' ||
        entry.state === 'ACTIVE' ||
        entry.state === 'COMPLETED' ||
        entry.state === 'FAILED'
      ) {
        rt.state = entry.state;
        rt.currentCount = Math.max(0, Math.min(rt.targetCount, Math.floor(entry.currentCount ?? 0)));
        rt.completedAt = typeof entry.completedAt === 'number' ? entry.completedAt : null;
      }
    }
  }

  private matchesTarget(obj: CampaignObjectiveDefinition, event: CampaignEventPayload): boolean {
    if (!obj.targetMatchId) return true;
    return (
      event.entityId === obj.targetMatchId ||
      event.landmarkId === obj.targetMatchId ||
      event.evidenceId === obj.targetMatchId ||
      event.storyFlag === obj.targetMatchId
    );
  }
}
