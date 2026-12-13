/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CampaignChapterId } from './CampaignTypes';
import type { CampaignRegistry } from './CampaignRegistry';

export interface CampaignGraphValidationIssue {
  severity: 'error' | 'warning';
  code:
    | 'INVALID_CHAPTER_COUNT'
    | 'INVALID_CHAPTER_NUMBERING'
    | 'MISSING_ACT_REFERENCE'
    | 'MISSING_CHAPTER_REFERENCE'
    | 'MISSING_EVIDENCE_REFERENCE'
    | 'MISSING_CODEX_REFERENCE'
    | 'MISSING_LANDMARK_REFERENCE'
    | 'OBJECTIVE_CHAPTER_MISMATCH'
    | 'EMPTY_MAIN_OBJECTIVES'
    | 'OPTIONAL_IN_MAIN_LIST'
    | 'REQUIRED_IN_OPTIONAL_LIST'
    | 'MISSING_COMPLETION_CONDITION'
    | 'CIRCULAR_DEPENDENCY'
    | 'UNREACHABLE_CHAPTER'
    | 'OPTIONAL_BLOCKS_PROGRESSION'
    | 'INVALID_EVIDENCE_RELATION';
  message: string;
  chapterId?: string;
  entityId?: string;
}

export interface CampaignGraphValidationResult {
  valid: boolean;
  chapterCount: number;
  actCount: number;
  objectiveCount: number;
  evidenceCount: number;
  reachableChapterIds: CampaignChapterId[];
  issues: CampaignGraphValidationIssue[];
}

export interface CampaignGraphValidationOptions {
  expectedChapterCount?: number;
  validCodexIds?: ReadonlySet<string>;
  validLandmarkIds?: ReadonlySet<string>;
}

/**
 * Validates the 20-chapter campaign progression graph for structural integrity:
 * - Exact chapter count and contiguous numbering 1..N
 * - Valid act, predecessor/successor chapter, evidence, optional Codex, and optional Landmark refs
 * - Non-empty main objectives and proper required/optional classification
 * - No circular mandatory dependencies (DFS cycle check)
 * - Every chapter reachable from Chapter 01 strictly via mandatory prerequisites
 * - Optional discoveries never listed as mandatory chapter prerequisites or completion blockers
 */
export class CampaignProgressionGraph {
  private readonly registry: CampaignRegistry;
  private readonly forwardEdges = new Map<CampaignChapterId, CampaignChapterId[]>();
  private readonly prerequisiteEdges = new Map<CampaignChapterId, CampaignChapterId[]>();

  constructor(registry: CampaignRegistry) {
    this.registry = registry;
    this.buildAdjacency();
  }

  private buildAdjacency(): void {
    this.forwardEdges.clear();
    this.prerequisiteEdges.clear();

    for (const chapter of this.registry.getAllChapters()) {
      this.forwardEdges.set(chapter.id, [...chapter.nextChapterIds]);
      this.prerequisiteEdges.set(chapter.id, [...chapter.unlockCondition.requiredChapterIds]);
    }
  }

  public getPrerequisites(chapterId: CampaignChapterId): readonly CampaignChapterId[] {
    return this.prerequisiteEdges.get(chapterId) ?? [];
  }

  public getSuccessors(chapterId: CampaignChapterId): readonly CampaignChapterId[] {
    return this.forwardEdges.get(chapterId) ?? [];
  }

  public validate(options?: CampaignGraphValidationOptions): CampaignGraphValidationResult {
    const expectedCount = options?.expectedChapterCount ?? 20;
    const issues: CampaignGraphValidationIssue[] = [];
    const chapters = this.registry.getAllChapters();
    const acts = this.registry.getAllActs();
    const evidenceList = this.registry.getAllEvidence();

    if (chapters.length !== expectedCount) {
      issues.push({
        severity: 'error',
        code: 'INVALID_CHAPTER_COUNT',
        message: `Expected ${expectedCount} chapters, found ${chapters.length}.`,
      });
    }

    for (let n = 1; n <= expectedCount; n++) {
      if (!this.registry.getChapterByNumber(n)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_CHAPTER_NUMBERING',
          message: `Missing chapter number ${n} in contiguous sequence 1..${expectedCount}.`,
        });
      }
    }

    // Validate Act -> Chapter references
    for (const act of acts) {
      for (const chId of act.chapterIds) {
        const ch = this.registry.getChapter(chId);
        if (!ch) {
          issues.push({
            severity: 'error',
            code: 'MISSING_CHAPTER_REFERENCE',
            message: `Act ${act.id} references unknown chapter ${chId}.`,
            entityId: act.id,
          });
        } else if (ch.actId !== act.id) {
          issues.push({
            severity: 'error',
            code: 'MISSING_ACT_REFERENCE',
            message: `Chapter ${ch.id} belongs to ${ch.actId}, not ${act.id}.`,
            chapterId: ch.id,
          });
        }
      }
    }

    // Validate Chapters
    for (const ch of chapters) {
      if (!this.registry.getAct(ch.actId)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_ACT_REFERENCE',
          message: `Chapter ${ch.id} references unknown act ${ch.actId}.`,
          chapterId: ch.id,
        });
      }

      if (ch.mainObjectives.length === 0) {
        issues.push({
          severity: 'error',
          code: 'EMPTY_MAIN_OBJECTIVES',
          message: `Chapter ${ch.id} must define at least one required main objective.`,
          chapterId: ch.id,
        });
      }

      if (!ch.completionCondition || !ch.completionCondition.endingSummary.trim()) {
        issues.push({
          severity: 'error',
          code: 'MISSING_COMPLETION_CONDITION',
          message: `Chapter ${ch.id} is missing a completion condition or ending summary.`,
          chapterId: ch.id,
        });
      }

      for (const obj of ch.mainObjectives) {
        if (obj.chapterId !== ch.id) {
          issues.push({
            severity: 'error',
            code: 'OBJECTIVE_CHAPTER_MISMATCH',
            message: `Main objective ${obj.id} declares chapterId=${obj.chapterId} inside ${ch.id}.`,
            chapterId: ch.id,
            entityId: obj.id,
          });
        }
        if (!obj.required) {
          issues.push({
            severity: 'error',
            code: 'OPTIONAL_IN_MAIN_LIST',
            message: `Main objective ${obj.id} in ${ch.id} has required=false.`,
            chapterId: ch.id,
            entityId: obj.id,
          });
        }
        if (obj.requiredEvidenceId && !this.registry.getEvidence(obj.requiredEvidenceId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_EVIDENCE_REFERENCE',
            message: `Objective ${obj.id} references unknown evidence ${obj.requiredEvidenceId}.`,
            chapterId: ch.id,
            entityId: obj.id,
          });
        }
        if (options?.validLandmarkIds && obj.landmarkId && !options.validLandmarkIds.has(obj.landmarkId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_LANDMARK_REFERENCE',
            message: `Objective ${obj.id} references unknown landmark ${obj.landmarkId}.`,
            chapterId: ch.id,
            entityId: obj.id,
          });
        }
      }

      const optionalObjIds = new Set<string>();
      for (const opt of ch.optionalDiscoveries) {
        optionalObjIds.add(opt.id);
        if (opt.chapterId !== ch.id) {
          issues.push({
            severity: 'error',
            code: 'OBJECTIVE_CHAPTER_MISMATCH',
            message: `Optional discovery ${opt.id} declares chapterId=${opt.chapterId} inside ${ch.id}.`,
            chapterId: ch.id,
            entityId: opt.id,
          });
        }
        if (opt.required) {
          issues.push({
            severity: 'error',
            code: 'REQUIRED_IN_OPTIONAL_LIST',
            message: `Optional discovery ${opt.id} in ${ch.id} has required=true.`,
            chapterId: ch.id,
            entityId: opt.id,
          });
        }
      }

      // Ensure optional evidence is never required for completion
      const optionalEvidenceSet = new Set(ch.optionalEvidenceIds);
      for (const reqEvId of ch.completionCondition.requiredEvidenceIds ?? []) {
        if (optionalEvidenceSet.has(reqEvId)) {
          issues.push({
            severity: 'error',
            code: 'OPTIONAL_BLOCKS_PROGRESSION',
            message: `Chapter ${ch.id} lists optional evidence ${reqEvId} inside completionCondition.requiredEvidenceIds.`,
            chapterId: ch.id,
            entityId: reqEvId,
          });
        }
        if (!this.registry.getEvidence(reqEvId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_EVIDENCE_REFERENCE',
            message: `Chapter ${ch.id} completionCondition references unknown evidence ${reqEvId}.`,
            chapterId: ch.id,
            entityId: reqEvId,
          });
        }
      }

      // Ensure optional story flags are never required to unlock
      for (const reqFlag of ch.unlockCondition.requiredStoryFlags ?? []) {
        if (optionalObjIds.has(reqFlag)) {
          issues.push({
            severity: 'error',
            code: 'OPTIONAL_BLOCKS_PROGRESSION',
            message: `Chapter ${ch.id} unlockCondition depends on optional discovery ${reqFlag}.`,
            chapterId: ch.id,
            entityId: reqFlag,
          });
        }
      }

      for (const reqId of ch.unlockCondition.requiredChapterIds) {
        if (!this.registry.getChapter(reqId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_CHAPTER_REFERENCE',
            message: `Chapter ${ch.id} requires unknown predecessor ${reqId}.`,
            chapterId: ch.id,
            entityId: reqId,
          });
        }
      }
      for (const prevId of ch.previousChapterIds) {
        if (!this.registry.getChapter(prevId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_CHAPTER_REFERENCE',
            message: `Chapter ${ch.id} previousChapterIds references unknown chapter ${prevId}.`,
            chapterId: ch.id,
            entityId: prevId,
          });
        }
      }
      for (const nextId of ch.nextChapterIds) {
        if (!this.registry.getChapter(nextId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_CHAPTER_REFERENCE',
            message: `Chapter ${ch.id} nextChapterIds references unknown chapter ${nextId}.`,
            chapterId: ch.id,
            entityId: nextId,
          });
        }
      }

      for (const evId of [...ch.requiredEvidenceIds, ...ch.optionalEvidenceIds]) {
        if (!this.registry.getEvidence(evId)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_EVIDENCE_REFERENCE',
            message: `Chapter ${ch.id} references unknown evidence ${evId}.`,
            chapterId: ch.id,
            entityId: evId,
          });
        }
      }

      if (options?.validCodexIds) {
        for (const codexId of ch.codexEntryIds) {
          if (!options.validCodexIds.has(codexId)) {
            issues.push({
              severity: 'error',
              code: 'MISSING_CODEX_REFERENCE',
              message: `Chapter ${ch.id} references unknown Codex entry ${codexId}.`,
              chapterId: ch.id,
              entityId: codexId,
            });
          }
        }
      }

      if (options?.validLandmarkIds) {
        for (const landmarkId of ch.landmarkIds) {
          if (!options.validLandmarkIds.has(landmarkId)) {
            issues.push({
              severity: 'error',
              code: 'MISSING_LANDMARK_REFERENCE',
              message: `Chapter ${ch.id} references unknown landmark ${landmarkId}.`,
              chapterId: ch.id,
              entityId: landmarkId,
            });
          }
        }
      }
    }

    // Validate Evidence cross-references
    for (const ev of evidenceList) {
      if (!this.registry.getChapter(ev.discoveryChapterId)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_EVIDENCE_RELATION',
          message: `Evidence ${ev.id} references unknown discoveryChapterId ${ev.discoveryChapterId}.`,
          entityId: ev.id,
        });
      }
      for (const chId of ev.relatedChapterIds) {
        if (!this.registry.getChapter(chId)) {
          issues.push({
            severity: 'error',
            code: 'INVALID_EVIDENCE_RELATION',
            message: `Evidence ${ev.id} references unknown relatedChapterId ${chId}.`,
            entityId: ev.id,
          });
        }
      }
      for (const relEvId of ev.relatedEvidenceIds) {
        if (relEvId === ev.id || !this.registry.getEvidence(relEvId)) {
          issues.push({
            severity: 'error',
            code: 'INVALID_EVIDENCE_RELATION',
            message: `Evidence ${ev.id} references invalid relatedEvidenceId ${relEvId}.`,
            entityId: ev.id,
          });
        }
      }
      if (options?.validCodexIds && ev.codexEntryId && !options.validCodexIds.has(ev.codexEntryId)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_CODEX_REFERENCE',
          message: `Evidence ${ev.id} references unknown Codex entry ${ev.codexEntryId}.`,
          entityId: ev.id,
        });
      }
      if (options?.validLandmarkIds && ev.landmarkId && !options.validLandmarkIds.has(ev.landmarkId)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_LANDMARK_REFERENCE',
          message: `Evidence ${ev.id} references unknown landmark ${ev.landmarkId}.`,
          entityId: ev.id,
        });
      }
    }

    // Cycle detection on mandatory prerequisite DAG using 3-color DFS
    const visitState = new Map<CampaignChapterId, 0 | 1 | 2>();
    const dfsCycle = (nodeId: CampaignChapterId, stack: CampaignChapterId[]): void => {
      visitState.set(nodeId, 1);
      const prereqs = this.prerequisiteEdges.get(nodeId) ?? [];
      for (const pre of prereqs) {
        if (!this.registry.getChapter(pre)) continue;
        const st = visitState.get(pre) ?? 0;
        if (st === 1) {
          issues.push({
            severity: 'error',
            code: 'CIRCULAR_DEPENDENCY',
            message: `Circular mandatory prerequisite detected involving ${[...stack, nodeId, pre].join(' -> ')}.`,
            chapterId: nodeId,
          });
        } else if (st === 0) {
          dfsCycle(pre, [...stack, nodeId]);
        }
      }
      visitState.set(nodeId, 2);
    };

    for (const ch of chapters) {
      if ((visitState.get(ch.id) ?? 0) === 0) {
        dfsCycle(ch.id, []);
      }
    }

    // Reachability simulation from Chapter 01 strictly via mandatory prerequisites
    const reachable = new Set<CampaignChapterId>();
    const first = this.registry.getChapterByNumber(1);
    if (first && first.unlockCondition.requiredChapterIds.length === 0) {
      reachable.add(first.id);
    }

    let progressMade = true;
    while (progressMade) {
      progressMade = false;
      for (const ch of chapters) {
        if (reachable.has(ch.id)) continue;
        const prereqs = ch.unlockCondition.requiredChapterIds;
        if (prereqs.every((req) => reachable.has(req))) {
          reachable.add(ch.id);
          progressMade = true;
        }
      }
    }

    for (const ch of chapters) {
      if (!reachable.has(ch.id)) {
        issues.push({
          severity: 'error',
          code: 'UNREACHABLE_CHAPTER',
          message: `Chapter ${ch.id} cannot be reached from Chapter 01 via mandatory prerequisites.`,
          chapterId: ch.id,
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === 'error');
    return {
      valid: !hasErrors,
      chapterCount: chapters.length,
      actCount: acts.length,
      objectiveCount: this.registry.getAllObjectives().length,
      evidenceCount: evidenceList.length,
      reachableChapterIds: Array.from(reachable),
      issues,
    };
  }
}
