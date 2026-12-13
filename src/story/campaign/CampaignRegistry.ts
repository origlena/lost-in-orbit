/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChapterId as LegacyChapterId } from '../../gameplay/story/StoryTypes';
import type {
  CampaignActDefinition,
  CampaignActId,
  CampaignChapterDefinition,
  CampaignChapterId,
  CampaignObjectiveDefinition,
  EvidenceRecordDefinition,
} from './CampaignTypes';
import { CAMPAIGN_20_CHAPTERS, CAMPAIGN_ACTS } from './ChapterDefinition';
import { CAMPAIGN_EVIDENCE_DEFINITIONS } from './EvidenceContracts';

export interface CampaignRegistryOptions {
  acts?: readonly CampaignActDefinition[];
  chapters?: readonly CampaignChapterDefinition[];
  evidence?: readonly EvidenceRecordDefinition[];
}

/**
 * Authoritative in-memory registry for the 4-Act, 20-Chapter campaign.
 * Rejects duplicate act, chapter, objective, and evidence IDs at construction time.
 */
export class CampaignRegistry {
  private readonly acts: readonly CampaignActDefinition[];
  private readonly chapters: readonly CampaignChapterDefinition[];
  private readonly evidenceList: readonly EvidenceRecordDefinition[];

  private readonly actById = new Map<CampaignActId, CampaignActDefinition>();
  private readonly chapterById = new Map<CampaignChapterId, CampaignChapterDefinition>();
  private readonly chapterByNumber = new Map<number, CampaignChapterDefinition>();
  private readonly objectiveById = new Map<string, CampaignObjectiveDefinition>();
  private readonly evidenceById = new Map<string, EvidenceRecordDefinition>();

  constructor(options?: CampaignRegistryOptions) {
    this.acts = options?.acts ?? CAMPAIGN_ACTS;
    this.chapters = options?.chapters ?? CAMPAIGN_20_CHAPTERS;
    this.evidenceList = options?.evidence ?? CAMPAIGN_EVIDENCE_DEFINITIONS;

    for (const act of this.acts) {
      if (this.actById.has(act.id)) {
        throw new Error(`Duplicate campaign act ID detected: ${act.id}`);
      }
      this.actById.set(act.id, act);
    }

    for (const chapter of this.chapters) {
      if (this.chapterById.has(chapter.id)) {
        throw new Error(`Duplicate campaign chapter ID detected: ${chapter.id}`);
      }
      if (this.chapterByNumber.has(chapter.number)) {
        throw new Error(`Duplicate campaign chapter number detected: ${chapter.number}`);
      }
      this.chapterById.set(chapter.id, chapter);
      this.chapterByNumber.set(chapter.number, chapter);

      const allObjectives = [...chapter.mainObjectives, ...chapter.optionalDiscoveries];
      for (const obj of allObjectives) {
        if (this.objectiveById.has(obj.id)) {
          throw new Error(`Duplicate campaign objective ID detected: ${obj.id}`);
        }
        this.objectiveById.set(obj.id, obj);
      }
    }

    for (const ev of this.evidenceList) {
      if (this.evidenceById.has(ev.id)) {
        throw new Error(`Duplicate campaign evidence ID detected: ${ev.id}`);
      }
      this.evidenceById.set(ev.id, ev);
    }
  }

  public getAllActs(): readonly CampaignActDefinition[] {
    return this.acts;
  }

  public getAct(id: CampaignActId): CampaignActDefinition | undefined {
    return this.actById.get(id);
  }

  public getAllChapters(): readonly CampaignChapterDefinition[] {
    return this.chapters;
  }

  public getChapter(id: CampaignChapterId): CampaignChapterDefinition | undefined {
    return this.chapterById.get(id);
  }

  public getChapterByNumber(chapterNumber: number): CampaignChapterDefinition | undefined {
    return this.chapterByNumber.get(chapterNumber);
  }

  public getChaptersForAct(actId: CampaignActId): CampaignChapterDefinition[] {
    return this.chapters.filter((ch) => ch.actId === actId);
  }

  public getChaptersForLegacyChapter(legacyChapterId: LegacyChapterId): CampaignChapterDefinition[] {
    return this.chapters.filter((ch) => ch.legacyChapterId === legacyChapterId);
  }

  public hasChapter(id: string): id is CampaignChapterId {
    return this.chapterById.has(id as CampaignChapterId);
  }

  public getObjective(id: string): CampaignObjectiveDefinition | undefined {
    return this.objectiveById.get(id);
  }

  public getAllObjectives(): CampaignObjectiveDefinition[] {
    return Array.from(this.objectiveById.values());
  }

  public getChapterObjectives(chapterId: CampaignChapterId): CampaignObjectiveDefinition[] {
    const ch = this.chapterById.get(chapterId);
    if (!ch) return [];
    return [...ch.mainObjectives, ...ch.optionalDiscoveries];
  }

  public getAllEvidence(): readonly EvidenceRecordDefinition[] {
    return this.evidenceList;
  }

  public getEvidence(id: string): EvidenceRecordDefinition | undefined {
    return this.evidenceById.get(id);
  }

  public getEvidenceForChapter(chapterId: CampaignChapterId): EvidenceRecordDefinition[] {
    return this.evidenceList.filter(
      (ev) => ev.discoveryChapterId === chapterId || ev.relatedChapterIds.includes(chapterId)
    );
  }

  public getFirstChapter(): CampaignChapterDefinition {
    const first = this.chapterByNumber.get(1) ?? this.chapters[0];
    if (!first) {
      throw new Error('CampaignRegistry has no chapters defined.');
    }
    return first;
  }
}

export const DEFAULT_CAMPAIGN_REGISTRY = new CampaignRegistry();
