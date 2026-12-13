/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CampaignChapterDefinition,
  CampaignChapterFeedback,
  CampaignChapterId,
  CampaignChapterState,
} from './CampaignTypes';
import type { CampaignRegistry } from './CampaignRegistry';

export interface ChapterTransitionRecord {
  chapterId: CampaignChapterId;
  fromState: CampaignChapterState;
  toState: CampaignChapterState;
  timestamp: number;
  reason: string;
}

export interface ChapterTransitionCallbacks {
  onChapterActivated?: (chapter: CampaignChapterDefinition, firstActivation: boolean) => void;
  onChapterCompleted?: (chapter: CampaignChapterDefinition) => void;
  onFeedback?: (feedback: CampaignChapterFeedback) => void;
}

/**
 * Coordinates idempotent chapter state transitions (`LOCKED -> UNLOCKED -> ACTIVE -> COMPLETED`),
 * transition audit logs, intro-seen state (preventing intro replay when restoring an interrupted
 * chapter), and chapter start/completion feedback events.
 */
export class ChapterTransitionManager {
  private readonly registry: CampaignRegistry;
  private readonly chapterStates = new Map<CampaignChapterId, CampaignChapterState>();
  private readonly completedChapterIds = new Set<CampaignChapterId>();
  private readonly introSeenChapterIds = new Set<CampaignChapterId>();
  private readonly transitions: ChapterTransitionRecord[] = [];
  private currentChapterId: CampaignChapterId;
  private callbacks: ChapterTransitionCallbacks;
  private feedbackCounter = 0;
  private lastFeedback: CampaignChapterFeedback | null = null;

  constructor(registry: CampaignRegistry, callbacks: ChapterTransitionCallbacks = {}) {
    this.registry = registry;
    this.callbacks = callbacks;
    this.currentChapterId = this.registry.getFirstChapter().id;
    this.reset();
  }

  public setCallbacks(callbacks: ChapterTransitionCallbacks): void {
    this.callbacks = callbacks;
  }

  public reset(): void {
    this.chapterStates.clear();
    this.completedChapterIds.clear();
    this.introSeenChapterIds.clear();
    this.transitions.length = 0;
    this.lastFeedback = null;

    const first = this.registry.getFirstChapter();
    for (const ch of this.registry.getAllChapters()) {
      this.chapterStates.set(ch.id, ch.id === first.id ? 'ACTIVE' : 'LOCKED');
    }
    this.currentChapterId = first.id;
  }

  public getCurrentChapterId(): CampaignChapterId {
    return this.currentChapterId;
  }

  public getChapterState(chapterId: CampaignChapterId): CampaignChapterState {
    return this.chapterStates.get(chapterId) ?? 'LOCKED';
  }

  public getCompletedChapterIds(): CampaignChapterId[] {
    return this.registry
      .getAllChapters()
      .filter((ch) => this.completedChapterIds.has(ch.id))
      .map((ch) => ch.id);
  }

  public getCompletedChapterSet(): ReadonlySet<CampaignChapterId> {
    return this.completedChapterIds;
  }

  public getIntroSeenChapterIds(): CampaignChapterId[] {
    return this.registry
      .getAllChapters()
      .filter((ch) => this.introSeenChapterIds.has(ch.id))
      .map((ch) => ch.id);
  }

  public hasSeenIntro(chapterId: CampaignChapterId): boolean {
    return this.introSeenChapterIds.has(chapterId);
  }

  public markIntroSeen(chapterId: CampaignChapterId): void {
    if (this.registry.hasChapter(chapterId)) {
      this.introSeenChapterIds.add(chapterId);
    }
  }

  public getLastFeedback(): CampaignChapterFeedback | null {
    return this.lastFeedback ? { ...this.lastFeedback } : null;
  }

  public clearFeedback(): void {
    this.lastFeedback = null;
  }

  public getTransitionCount(): number {
    return this.transitions.length;
  }

  public getRecentTransitions(limit = 16): readonly ChapterTransitionRecord[] {
    if (this.transitions.length <= limit) return [...this.transitions];
    return this.transitions.slice(this.transitions.length - limit);
  }

  public unlockChapter(
    chapterId: CampaignChapterId,
    reason = 'prerequisites_met',
    timestamp = Date.now()
  ): boolean {
    const ch = this.registry.getChapter(chapterId);
    if (!ch) return false;
    const prev = this.getChapterState(chapterId);
    if (prev !== 'LOCKED') return false;

    this.chapterStates.set(chapterId, 'UNLOCKED');
    this.recordTransition(chapterId, prev, 'UNLOCKED', timestamp, reason);
    return true;
  }

  public activateChapter(
    chapterId: CampaignChapterId,
    options?: { emitFeedback?: boolean; reason?: string; timestamp?: number }
  ): boolean {
    const ch = this.registry.getChapter(chapterId);
    if (!ch) return false;
    const prev = this.getChapterState(chapterId);
    if (prev === 'COMPLETED') {
      return false;
    }

    const firstActivation = !this.introSeenChapterIds.has(chapterId);
    if (prev === 'ACTIVE' && this.currentChapterId === chapterId) {
      if (firstActivation && options?.emitFeedback !== false) {
        this.introSeenChapterIds.add(chapterId);
        this.callbacks.onChapterActivated?.(ch, true);
      }
      return false;
    }

    const timestamp = options?.timestamp ?? Date.now();
    this.currentChapterId = chapterId;
    this.chapterStates.set(chapterId, 'ACTIVE');
    this.recordTransition(
      chapterId,
      prev,
      'ACTIVE',
      timestamp,
      options?.reason ?? 'chapter_activated'
    );

    if (firstActivation) {
      this.introSeenChapterIds.add(chapterId);
      if (options?.emitFeedback !== false) {
        const act = this.registry.getAct(ch.actId);
        this.feedbackCounter++;
        this.lastFeedback = {
          id: this.feedbackCounter,
          chapterId: ch.id,
          chapterNumber: ch.number,
          chapterTitle: ch.title,
          actRoman: act?.romanNumeral ?? 'I',
          kind: 'chapter_started',
          summary: ch.narrativeSummary,
        };
        this.callbacks.onFeedback?.(this.lastFeedback);
      }
    }

    this.callbacks.onChapterActivated?.(ch, firstActivation);
    return true;
  }

  public completeChapter(
    chapterId: CampaignChapterId,
    options?: { emitFeedback?: boolean; reason?: string; timestamp?: number }
  ): boolean {
    const ch = this.registry.getChapter(chapterId);
    if (!ch) return false;
    if (this.completedChapterIds.has(chapterId)) {
      return false;
    }

    const prev = this.getChapterState(chapterId);
    const timestamp = options?.timestamp ?? Date.now();
    this.completedChapterIds.add(chapterId);
    this.introSeenChapterIds.add(chapterId);
    this.chapterStates.set(chapterId, 'COMPLETED');
    this.recordTransition(
      chapterId,
      prev,
      'COMPLETED',
      timestamp,
      options?.reason ?? 'completion_conditions_met'
    );

    if (options?.emitFeedback !== false) {
      const act = this.registry.getAct(ch.actId);
      this.feedbackCounter++;
      this.lastFeedback = {
        id: this.feedbackCounter,
        chapterId: ch.id,
        chapterNumber: ch.number,
        chapterTitle: ch.title,
        actRoman: act?.romanNumeral ?? 'I',
        kind: 'chapter_completed',
        summary: ch.completionCondition.endingSummary,
      };
      this.callbacks.onFeedback?.(this.lastFeedback);
    }

    this.callbacks.onChapterCompleted?.(ch);
    return true;
  }

  public exportStates(): {
    currentChapterId: CampaignChapterId;
    chapterStates: Partial<Record<CampaignChapterId, CampaignChapterState>>;
    completedChapterIds: CampaignChapterId[];
    introSeenChapterIds: CampaignChapterId[];
  } {
    const chapterStates: Partial<Record<CampaignChapterId, CampaignChapterState>> = {};
    for (const [id, st] of this.chapterStates.entries()) {
      chapterStates[id] = st;
    }
    return {
      currentChapterId: this.currentChapterId,
      chapterStates,
      completedChapterIds: this.getCompletedChapterIds(),
      introSeenChapterIds: this.getIntroSeenChapterIds(),
    };
  }

  public restoreStates(input: {
    currentChapterId: CampaignChapterId;
    chapterStates: Partial<Record<CampaignChapterId, CampaignChapterState>>;
    completedChapterIds: readonly CampaignChapterId[];
    introSeenChapterIds: readonly CampaignChapterId[];
  }): void {
    this.chapterStates.clear();
    this.completedChapterIds.clear();
    this.introSeenChapterIds.clear();
    this.transitions.length = 0;
    this.lastFeedback = null;

    for (const ch of this.registry.getAllChapters()) {
      const savedState = input.chapterStates[ch.id];
      if (
        savedState === 'LOCKED' ||
        savedState === 'UNLOCKED' ||
        savedState === 'ACTIVE' ||
        savedState === 'COMPLETED'
      ) {
        this.chapterStates.set(ch.id, savedState);
      } else {
        this.chapterStates.set(ch.id, 'LOCKED');
      }
    }

    for (const cid of input.completedChapterIds) {
      if (this.registry.hasChapter(cid)) {
        this.completedChapterIds.add(cid);
        this.chapterStates.set(cid, 'COMPLETED');
      }
    }

    for (const cid of input.introSeenChapterIds) {
      if (this.registry.hasChapter(cid)) {
        this.introSeenChapterIds.add(cid);
      }
    }

    const fallback = this.registry.getFirstChapter().id;
    this.currentChapterId = this.registry.hasChapter(input.currentChapterId)
      ? input.currentChapterId
      : fallback;

    if (this.getChapterState(this.currentChapterId) === 'LOCKED' || this.getChapterState(this.currentChapterId) === 'UNLOCKED') {
      this.chapterStates.set(this.currentChapterId, 'ACTIVE');
    }
  }

  private recordTransition(
    chapterId: CampaignChapterId,
    fromState: CampaignChapterState,
    toState: CampaignChapterState,
    timestamp: number,
    reason: string
  ): void {
    this.transitions.push({
      chapterId,
      fromState,
      toState,
      timestamp,
      reason,
    });
    if (this.transitions.length > 64) {
      this.transitions.splice(0, this.transitions.length - 64);
    }
  }
}
