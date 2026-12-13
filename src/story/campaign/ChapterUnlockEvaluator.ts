/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CampaignChapterId,
  EvidenceInvestigationState,
} from './CampaignTypes';
import type { CampaignRegistry } from './CampaignRegistry';
import type { CampaignObjectiveController } from './ChapterObjective';

export interface ChapterEvaluationContext {
  completedChapterIds: ReadonlySet<CampaignChapterId>;
  storyFlags: ReadonlySet<string>;
  evidenceStates: ReadonlyMap<string, EvidenceInvestigationState>;
  objectives: CampaignObjectiveController;
}

export interface ChapterUnlockCheck {
  canUnlock: boolean;
  missingChapterIds: CampaignChapterId[];
  missingStoryFlags: string[];
}

export interface ChapterCompletionCheck {
  isComplete: boolean;
  missingMainObjectiveIds: string[];
  missingEvidenceIds: string[];
  missingStoryFlags: string[];
}

/**
 * Pure deterministic evaluator for chapter unlock and completion conditions.
 * Optional discoveries and optional evidence NEVER block chapter unlocks or completions.
 */
export class ChapterUnlockEvaluator {
  private readonly registry: CampaignRegistry;

  constructor(registry: CampaignRegistry) {
    this.registry = registry;
  }

  public canUnlockChapter(
    chapterId: CampaignChapterId,
    ctx: ChapterEvaluationContext
  ): ChapterUnlockCheck {
    const chapter = this.registry.getChapter(chapterId);
    if (!chapter) {
      return {
        canUnlock: false,
        missingChapterIds: [],
        missingStoryFlags: [],
      };
    }

    const missingChapterIds: CampaignChapterId[] = [];
    for (const reqId of chapter.unlockCondition.requiredChapterIds) {
      if (!ctx.completedChapterIds.has(reqId)) {
        missingChapterIds.push(reqId);
      }
    }

    const missingStoryFlags: string[] = [];
    for (const flag of chapter.unlockCondition.requiredStoryFlags ?? []) {
      if (!ctx.storyFlags.has(flag)) {
        missingStoryFlags.push(flag);
      }
    }

    return {
      canUnlock: missingChapterIds.length === 0 && missingStoryFlags.length === 0,
      missingChapterIds,
      missingStoryFlags,
    };
  }

  public evaluateChapterCompletion(
    chapterId: CampaignChapterId,
    ctx: ChapterEvaluationContext
  ): ChapterCompletionCheck {
    const chapter = this.registry.getChapter(chapterId);
    if (!chapter) {
      return {
        isComplete: false,
        missingMainObjectiveIds: [],
        missingEvidenceIds: [],
        missingStoryFlags: [],
      };
    }

    const missingMainObjectiveIds: string[] = [];
    if (chapter.completionCondition.requireAllMainObjectives) {
      for (const obj of chapter.mainObjectives) {
        const rt = ctx.objectives.getRuntime(obj.id);
        if (!rt || rt.state !== 'COMPLETED') {
          missingMainObjectiveIds.push(obj.id);
        }
      }
    }

    const missingEvidenceIds: string[] = [];
    for (const evId of chapter.completionCondition.requiredEvidenceIds ?? []) {
      const evState = ctx.evidenceStates.get(evId) ?? 'UNDISCOVERED';
      if (evState === 'UNDISCOVERED') {
        missingEvidenceIds.push(evId);
      }
    }

    const missingStoryFlags: string[] = [];
    for (const flag of chapter.completionCondition.requiredStoryFlags ?? []) {
      if (!ctx.storyFlags.has(flag)) {
        missingStoryFlags.push(flag);
      }
    }

    return {
      isComplete:
        missingMainObjectiveIds.length === 0 &&
        missingEvidenceIds.length === 0 &&
        missingStoryFlags.length === 0,
      missingMainObjectiveIds,
      missingEvidenceIds,
      missingStoryFlags,
    };
  }
}
