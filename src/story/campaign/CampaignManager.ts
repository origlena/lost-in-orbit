/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SerializedCreatureState } from '../../gameplay/creatures/CreatureTypes';
import type { SerializedLaunchPrepState } from '../../gameplay/launch/LaunchPrepTypes';
import type { SerializedOutpostState } from '../../gameplay/outpost/OutpostTypes';
import type { SerializedSpaceflightState } from '../../gameplay/spaceflight/SpaceflightTypes';
import type { SerializedStoryState } from '../../gameplay/story/StoryTypes';
import type { SerializedUndergroundState } from '../../gameplay/underground/UndergroundTypes';
import type {
  CampaignChapterDefinition,
  CampaignChapterFeedback,
  CampaignChapterHudItem,
  CampaignChapterId,
  CampaignChapterState,
  CampaignEventPayload,
  CampaignHudState,
  CampaignObjectiveHudItem,
  EvidenceInvestigationState,
  EvidenceRuntimeState,
  ORICampaignContext,
  SerializedCampaign20State,
} from './CampaignTypes';
import { CampaignRegistry, DEFAULT_CAMPAIGN_REGISTRY } from './CampaignRegistry';
import {
  CampaignGraphValidationResult,
  CampaignProgressionGraph,
} from './CampaignProgressionGraph';
import { CampaignObjectiveController } from './ChapterObjective';
import { ChapterUnlockEvaluator } from './ChapterUnlockEvaluator';
import { ChapterTransitionManager } from './ChapterTransitionManager';
import {
  mapLegacySaveToCampaign20,
  LegacyCampaignMappingInput,
} from './LegacyCampaignMapper';
import {
  CampaignDiagnostics,
  CampaignDiagnosticsSnapshot,
} from './CampaignDiagnostics';

export interface CampaignManagerCallbacks {
  onCodexUnlock?: (codexEntryId: string, context: { chapterId: CampaignChapterId; chapterTitle: string; reason: string }) => void;
  onChapterSummaryReady?: (chapter: CampaignChapterDefinition) => void;
  onEvidenceDiscovered?: (evidenceId: string, chapterId: CampaignChapterId) => void;
  onStateDirty?: (reason: string) => void;
}

const VALID_EVIDENCE_TRANSITIONS: Record<
  EvidenceInvestigationState,
  readonly EvidenceInvestigationState[]
> = {
  UNDISCOVERED: ['RECOVERED'],
  RECOVERED: ['ANALYZED', 'CONNECTED'],
  ANALYZED: ['CONNECTED'],
  CONNECTED: [],
};

/**
 * Authoritative Stage N2 Coordinator for LOST IN ORBIT's 4-Act, 20-Chapter Campaign.
 * Works alongside legacy StoryManager/CampaignData without breaking Chapters 1-5 or SaveGameV8.
 */
export class CampaignManager {
  public readonly registry: CampaignRegistry;
  public readonly graph: CampaignProgressionGraph;
  public readonly objectives: CampaignObjectiveController;
  public readonly evaluator: ChapterUnlockEvaluator;
  public readonly transitions: ChapterTransitionManager;
  public readonly diagnostics: CampaignDiagnostics;

  private readonly evidenceRuntimes = new Map<string, EvidenceRuntimeState>();
  private readonly storyFlags = new Set<string>();
  private readonly recentDiscoveries: string[] = [];
  private readonly listeners = new Set<(hud: CampaignHudState) => void>();

  private graphValidation: CampaignGraphValidationResult;
  private callbacks: CampaignManagerCallbacks;
  private legacyMapped = false;
  private disposed = false;

  constructor(options?: {
    registry?: CampaignRegistry;
    validCodexIds?: ReadonlySet<string>;
    validLandmarkIds?: ReadonlySet<string>;
    callbacks?: CampaignManagerCallbacks;
  }) {
    this.registry = options?.registry ?? DEFAULT_CAMPAIGN_REGISTRY;
    this.graph = new CampaignProgressionGraph(this.registry);
    this.objectives = new CampaignObjectiveController(this.registry);
    this.evaluator = new ChapterUnlockEvaluator(this.registry);
    this.diagnostics = new CampaignDiagnostics();
    this.callbacks = options?.callbacks ?? {};

    this.transitions = new ChapterTransitionManager(this.registry, {
      onChapterActivated: (chapter, firstActivation) => {
        if (firstActivation) {
          for (const codexId of chapter.codexEntryIds) {
            this.callbacks.onCodexUnlock?.(codexId, {
              chapterId: chapter.id,
              chapterTitle: chapter.title,
              reason: `Reached Chapter ${chapter.number}: ${chapter.title}`,
            });
          }
        }
      },
      onChapterCompleted: (chapter) => {
        for (const codexId of chapter.codexEntryIds) {
          this.callbacks.onCodexUnlock?.(codexId, {
            chapterId: chapter.id,
            chapterTitle: chapter.title,
            reason: `Completed Chapter ${chapter.number}: ${chapter.title}`,
          });
        }
        this.callbacks.onChapterSummaryReady?.(chapter);
      },
    });

    this.graphValidation = this.graph.validate({
      expectedChapterCount: this.registry.getAllChapters().length,
      validCodexIds: options?.validCodexIds,
      validLandmarkIds: options?.validLandmarkIds,
    });

    this.resetForNewCampaign();
  }

  public setCallbacks(callbacks: CampaignManagerCallbacks): void {
    this.callbacks = callbacks;
  }

  public revalidateGraph(options?: {
    validCodexIds?: ReadonlySet<string>;
    validLandmarkIds?: ReadonlySet<string>;
  }): CampaignGraphValidationResult {
    this.graphValidation = this.graph.validate({
      expectedChapterCount: this.registry.getAllChapters().length,
      validCodexIds: options?.validCodexIds,
      validLandmarkIds: options?.validLandmarkIds,
    });
    return this.graphValidation;
  }

  public getGraphValidation(): CampaignGraphValidationResult {
    return this.graphValidation;
  }

  public onChange(listener: (hud: CampaignHudState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public resetForNewCampaign(): void {
    if (this.disposed) return;
    this.objectives.reset();
    this.transitions.reset();
    this.diagnostics.clear();
    this.storyFlags.clear();
    this.recentDiscoveries.length = 0;
    this.legacyMapped = false;

    this.evidenceRuntimes.clear();
    for (const ev of this.registry.getAllEvidence()) {
      this.evidenceRuntimes.set(ev.id, {
        id: ev.id,
        state: 'UNDISCOVERED',
        discoveredAt: null,
        discoveredChapterId: null,
      });
    }

    const first = this.registry.getFirstChapter();
    this.objectives.activateChapterObjectives(first.id);
    this.notifyListeners();
  }

  public getCurrentChapter(): CampaignChapterDefinition {
    return (
      this.registry.getChapter(this.transitions.getCurrentChapterId()) ??
      this.registry.getFirstChapter()
    );
  }

  public getChapterState(chapterId: CampaignChapterId): CampaignChapterState {
    return this.transitions.getChapterState(chapterId);
  }

  public getEvidenceState(evidenceId: string): EvidenceInvestigationState {
    return this.evidenceRuntimes.get(evidenceId)?.state ?? 'UNDISCOVERED';
  }

  public advanceEvidenceState(
    evidenceId: string,
    nextState: Exclude<EvidenceInvestigationState, 'UNDISCOVERED'>,
    chapterId?: CampaignChapterId,
    timestamp = Date.now()
  ): boolean {
    if (this.disposed) return false;
    const def = this.registry.getEvidence(evidenceId);
    const rt = this.evidenceRuntimes.get(evidenceId);
    if (!def || !rt) return false;

    const allowed = VALID_EVIDENCE_TRANSITIONS[rt.state];
    if (!allowed.includes(nextState)) {
      return false;
    }

    const prevState = rt.state;
    rt.state = nextState;
    if (prevState === 'UNDISCOVERED') {
      rt.discoveredAt = timestamp;
      rt.discoveredChapterId = chapterId ?? this.transitions.getCurrentChapterId();
      this.pushRecentDiscovery(def.title);
      if (def.codexEntryId) {
        const ch = this.getCurrentChapter();
        this.callbacks.onCodexUnlock?.(def.codexEntryId, {
          chapterId: ch.id,
          chapterTitle: ch.title,
          reason: `Recovered Evidence: ${def.title}`,
        });
      }
      this.callbacks.onEvidenceDiscovered?.(
        def.id,
        rt.discoveredChapterId ?? this.transitions.getCurrentChapterId()
      );
    }

    this.evaluateProgressionLoop(timestamp);
    this.callbacks.onStateDirty?.(`campaign-evidence-${evidenceId}`);
    this.notifyListeners();
    return true;
  }

  public setStoryFlag(flag: string): boolean {
    if (this.disposed || !flag.trim()) return false;
    if (this.storyFlags.has(flag)) return false;
    this.storyFlags.add(flag);
    this.evaluateProgressionLoop(Date.now());
    this.callbacks.onStateDirty?.(`campaign-flag-${flag}`);
    this.notifyListeners();
    return true;
  }

  public hasStoryFlag(flag: string): boolean {
    return this.storyFlags.has(flag);
  }

  /**
   * Processes a genuine gameplay event through active & unlocked chapters,
   * updates evidence linked to the event trigger, and advances progression deterministically.
   */
  public recordEvent(payload: CampaignEventPayload): {
    changed: boolean;
    completedObjectiveIds: string[];
    unlockedEvidenceIds: string[];
    completedChapterIds: CampaignChapterId[];
  } {
    if (this.disposed) {
      return {
        changed: false,
        completedObjectiveIds: [],
        unlockedEvidenceIds: [],
        completedChapterIds: [],
      };
    }

    const timestamp = payload.timestamp ?? Date.now();
    let changed = false;
    if (payload.storyFlag && !this.storyFlags.has(payload.storyFlag)) {
      this.storyFlags.add(payload.storyFlag);
      changed = true;
    }

    // Chapters eligible to receive event updates: ACTIVE or UNLOCKED (never LOCKED)
    const eligible = new Set<CampaignChapterId>();
    for (const ch of this.registry.getAllChapters()) {
      const st = this.transitions.getChapterState(ch.id);
      if (st === 'ACTIVE' || st === 'UNLOCKED') {
        eligible.add(ch.id);
      }
    }

    const objResult = this.objectives.applyEvent(payload, eligible);
    if (objResult.changed) {
      changed = true;
    }

    // Unlock matching evidence records for eligible chapters (or if explicitly specified)
    const unlockedEvidenceIds: string[] = [];
    for (const ev of this.registry.getAllEvidence()) {
      const evRt = this.evidenceRuntimes.get(ev.id);
      if (!evRt || evRt.state !== 'UNDISCOVERED') continue;
      if (
        payload.evidenceId === ev.id ||
        (ev.unlockTrigger === payload.trigger &&
          (eligible.has(ev.discoveryChapterId) ||
            ev.relatedChapterIds.some((cid) => eligible.has(cid))))
      ) {
        if (this.unlockEvidenceInternal(ev.id, this.transitions.getCurrentChapterId(), timestamp)) {
          unlockedEvidenceIds.push(ev.id);
          changed = true;
        }
      }
    }

    const completedChapters = this.evaluateProgressionLoop(timestamp);
    if (completedChapters.length > 0) {
      changed = true;
    }

    if (changed) {
      this.diagnostics.recordEvent({
        trigger: payload.trigger,
        timestamp,
        completedObjectives: objResult.completedObjectiveIds,
        unlockedEvidence: unlockedEvidenceIds,
      });
      this.callbacks.onStateDirty?.(`campaign-event-${payload.trigger}`);
      this.notifyListeners();
    }

    return {
      changed,
      completedObjectiveIds: objResult.completedObjectiveIds,
      unlockedEvidenceIds,
      completedChapterIds: completedChapters,
    };
  }

  /**
   * Synchronizes the 20-chapter state against live legacy StoryManager + subsystem states
   * without generating duplicate notifications or corrupting already-completed milestones.
   */
  public syncFromLegacySystems(input: LegacyCampaignMappingInput): boolean {
    if (this.disposed) return false;
    const mapped = mapLegacySaveToCampaign20(input, this.registry);
    let changed = false;
    const timestamp = Date.now();

    // 1. Sync objective completions from verified legacy achievements
    for (const [objId, st] of Object.entries(mapped.objectiveStates)) {
      if (st.state === 'COMPLETED') {
        const res = this.objectives.completeObjectiveFromSystem(objId, timestamp);
        if (res.ok) {
          changed = true;
        }
      }
    }

    // 2. Sync verified evidence discoveries
    for (const [evId, evEntry] of Object.entries(mapped.evidenceStates)) {
      if (evEntry.state !== 'UNDISCOVERED') {
        if (
          this.unlockEvidenceInternal(
            evId,
            evEntry.discoveredChapterId ?? this.transitions.getCurrentChapterId(),
            timestamp
          )
        ) {
          changed = true;
        }
      }
    }

    for (const flag of mapped.storyFlags) {
      if (!this.storyFlags.has(flag)) {
        this.storyFlags.add(flag);
        changed = true;
      }
    }

    // 3. Re-evaluate completions and sequential unlocks cleanly
    const completedChapters = this.evaluateProgressionLoop(timestamp);
    if (completedChapters.length > 0) {
      changed = true;
    }

    if (changed) {
      this.callbacks.onStateDirty?.('campaign-legacy-sync');
      this.notifyListeners();
    }
    return changed;
  }

  /**
   * Builds a strictly spoiler-safe context slice for ORI.
   * Exposes ONLY current/completed chapters, active objectives, and already discovered evidence.
   */
  public buildOriCampaignContext(): ORICampaignContext {
    const current = this.getCurrentChapter();
    const act = this.registry.getAct(current.actId);
    const runtimes = this.objectives.getChapterObjectiveRuntimes(current.id);
    const activeMain = current.mainObjectives.find(
      (obj) =>
        runtimes.find((r) => r.id === obj.id)?.state !== 'COMPLETED' &&
        runtimes.find((r) => r.id === obj.id)?.state !== 'FAILED'
    );
    const completedObjectiveIds: string[] = [];
    for (const obj of this.registry.getAllObjectives()) {
      if (this.objectives.getRuntime(obj.id)?.state === 'COMPLETED') {
        completedObjectiveIds.push(obj.id);
      }
    }

    const unlockedEvidenceIds: string[] = [];
    for (const [id, rt] of this.evidenceRuntimes.entries()) {
      if (rt.state !== 'UNDISCOVERED') {
        unlockedEvidenceIds.push(id);
      }
    }

    return {
      currentActId: current.actId,
      currentActRoman: act?.romanNumeral ?? 'I',
      currentActTitle: act?.title ?? 'THE CRASH',
      currentChapterId: current.id,
      currentChapterNumber: current.number,
      currentChapterTitle: current.title,
      activeObjectiveId: activeMain?.id ?? null,
      activeObjectiveTitle: activeMain?.title ?? null,
      completedObjectiveIds,
      recentDiscoveries: [...this.recentDiscoveries],
      unlockedEvidenceIds,
      relevantLandmarkIds: [...current.landmarkIds],
      chapterDialogueRefs: [...current.oriDialogueRefs],
      completedChapterCount: this.transitions.getCompletedChapterIds().length,
      totalChapterCount: this.registry.getAllChapters().length,
    };
  }

  public getHudState(): CampaignHudState {
    const current = this.getCurrentChapter();
    const act = this.registry.getAct(current.actId);
    const allChapters = this.registry.getAllChapters();

    const activeObjectives: CampaignObjectiveHudItem[] = [
      ...current.mainObjectives,
      ...current.optionalDiscoveries,
    ].map((obj) => {
      const rt = this.objectives.getRuntime(obj.id);
      return {
        id: obj.id,
        title: obj.title,
        description: obj.description,
        category: obj.category,
        required: obj.required,
        state: rt?.state ?? 'ACTIVE',
        currentCount: rt?.currentCount ?? 0,
        targetCount: rt?.targetCount ?? Math.max(1, obj.targetCount),
        landmarkId: obj.landmarkId,
      };
    });

    const primaryObj =
      activeObjectives.find((o) => o.required && o.state !== 'COMPLETED' && o.state !== 'FAILED') ??
      activeObjectives.find((o) => o.required) ??
      null;

    const mainCounts = this.objectives.getMainObjectiveCounts(current.id);
    let unlockedEvidenceCount = 0;
    for (const rt of this.evidenceRuntimes.values()) {
      if (rt.state !== 'UNDISCOVERED') unlockedEvidenceCount++;
    }

    const chapters: CampaignChapterHudItem[] = allChapters.map((ch) => {
      const chAct = this.registry.getAct(ch.actId);
      const mainC = this.objectives.getMainObjectiveCounts(ch.id);
      const optC = this.objectives.getOptionalDiscoveryCounts(ch.id);
      return {
        id: ch.id,
        number: ch.number,
        title: ch.title,
        actId: ch.actId,
        actRoman: chAct?.romanNumeral ?? 'I',
        actTitle: chAct?.title ?? '',
        state: this.transitions.getChapterState(ch.id),
        implementationStatus: ch.implementationStatus,
        narrativeSummary: ch.narrativeSummary,
        endingBeat: ch.endingBeat,
        unlockDescription: ch.unlockCondition.description,
        mainObjectiveCompleted: mainC.completed,
        mainObjectiveTotal: mainC.total,
        optionalDiscoveryCompleted: optC.completed,
        optionalDiscoveryTotal: optC.total,
      };
    });

    const completedCount = this.transitions.getCompletedChapterIds().length;
    const recentFeedback: CampaignChapterFeedback | null = this.transitions.getLastFeedback();

    return {
      currentActId: current.actId,
      currentActNumber: act?.number ?? 1,
      currentActRoman: act?.romanNumeral ?? 'I',
      currentActTitle: act?.title ?? 'THE CRASH',
      currentChapterId: current.id,
      currentChapterNumber: current.number,
      currentChapterTitle: current.title,
      currentChapterSummary: current.narrativeSummary,
      currentChapterImplementationStatus: current.implementationStatus,
      completedChapterCount: completedCount,
      totalChapterCount: allChapters.length,
      activeObjectives,
      activePrimaryObjectiveTitle: primaryObj?.title ?? null,
      activePrimaryObjectiveDescription: primaryObj?.description ?? null,
      mainObjectivesCompleted: mainCounts.completed,
      mainObjectivesTotal: mainCounts.total,
      unlockedEvidenceCount,
      totalEvidenceCount: this.evidenceRuntimes.size,
      campaignCompleted: completedCount >= allChapters.length,
      recentFeedback,
      chapters,
    };
  }

  public getDiagnosticsSnapshot(): CampaignDiagnosticsSnapshot {
    const current = this.getCurrentChapter();
    const activeObjectiveIds: string[] = [];
    let completedObjectiveCount = 0;

    for (const obj of this.registry.getAllObjectives()) {
      const rt = this.objectives.getRuntime(obj.id);
      if (rt?.state === 'ACTIVE') activeObjectiveIds.push(obj.id);
      if (rt?.state === 'COMPLETED') completedObjectiveCount++;
    }

    const unlockedEvidenceIds: string[] = [];
    for (const [id, rt] of this.evidenceRuntimes.entries()) {
      if (rt.state !== 'UNDISCOVERED') unlockedEvidenceIds.push(id);
    }

    return {
      currentActId: current.actId,
      currentChapterId: current.id,
      currentChapterNumber: current.number,
      completedCount: this.transitions.getCompletedChapterIds().length,
      totalChapters: this.registry.getAllChapters().length,
      graphValid: this.graphValidation.valid,
      graphIssueCount: this.graphValidation.issues.length,
      activeObjectiveIds,
      completedObjectiveCount,
      unlockedEvidenceIds,
      transitionCount: this.transitions.getTransitionCount(),
      recentEventCount: this.diagnostics.getRecentEventCount(),
      legacyMapped: this.legacyMapped,
      disposed: this.disposed,
    };
  }

  public exportState(): SerializedCampaign20State {
    const tExport = this.transitions.exportStates();
    const evidenceStates: SerializedCampaign20State['evidenceStates'] = {};
    for (const [id, rt] of this.evidenceRuntimes.entries()) {
      if (rt.state !== 'UNDISCOVERED') {
        evidenceStates[id] = {
          state: rt.state,
          discoveredAt: rt.discoveredAt,
          discoveredChapterId: rt.discoveredChapterId,
        };
      }
    }

    return {
      version: 1,
      currentChapterId: tExport.currentChapterId,
      chapterStates: tExport.chapterStates,
      completedChapterIds: tExport.completedChapterIds,
      introSeenChapterIds: tExport.introSeenChapterIds,
      objectiveStates: this.objectives.exportStates(),
      evidenceStates,
      storyFlags: Array.from(this.storyFlags),
      recentDiscoveries: [...this.recentDiscoveries],
      legacyMapped: this.legacyMapped,
    };
  }

  public restoreState(
    saved?: SerializedCampaign20State,
    legacyContext?: LegacyCampaignMappingInput
  ): void {
    if (this.disposed) return;

    this.diagnostics.clear();
    this.storyFlags.clear();
    this.recentDiscoveries.length = 0;

    for (const ev of this.registry.getAllEvidence()) {
      this.evidenceRuntimes.set(ev.id, {
        id: ev.id,
        state: 'UNDISCOVERED',
        discoveredAt: null,
        discoveredChapterId: null,
      });
    }

    const source: SerializedCampaign20State | null = saved
      ? saved
      : legacyContext
        ? mapLegacySaveToCampaign20(legacyContext, this.registry)
        : null;

    if (!source) {
      this.resetForNewCampaign();
      return;
    }

    this.legacyMapped = Boolean(source.legacyMapped || (!saved && legacyContext));

    this.objectives.restoreStates(source.objectiveStates ?? {});

    for (const [evId, entry] of Object.entries(source.evidenceStates ?? {})) {
      const rt = this.evidenceRuntimes.get(evId);
      if (!rt) continue;
      if (
        entry.state === 'UNDISCOVERED' ||
        entry.state === 'RECOVERED' ||
        entry.state === 'ANALYZED' ||
        entry.state === 'CONNECTED'
      ) {
        rt.state = entry.state;
        rt.discoveredAt = typeof entry.discoveredAt === 'number' ? entry.discoveredAt : null;
        rt.discoveredChapterId =
          entry.discoveredChapterId && this.registry.hasChapter(entry.discoveredChapterId)
            ? entry.discoveredChapterId
            : null;
      }
    }

    for (const flag of source.storyFlags ?? []) {
      if (typeof flag === 'string' && flag.trim()) {
        this.storyFlags.add(flag);
      }
    }

    for (const disc of source.recentDiscoveries ?? []) {
      if (typeof disc === 'string' && disc.trim()) {
        this.pushRecentDiscovery(disc);
      }
    }

    this.transitions.restoreStates({
      currentChapterId: source.currentChapterId,
      chapterStates: source.chapterStates ?? {},
      completedChapterIds: source.completedChapterIds ?? [],
      introSeenChapterIds: source.introSeenChapterIds ?? [],
    });

    // Ensure objectives in active/unlocked chapters have appropriate non-locked states without overwriting COMPLETED/FAILED
    for (const ch of this.registry.getAllChapters()) {
      const st = this.transitions.getChapterState(ch.id);
      if (st === 'ACTIVE') {
        this.objectives.activateChapterObjectives(ch.id);
      } else if (st === 'UNLOCKED') {
        this.objectives.makeChapterObjectivesAvailable(ch.id);
      }
    }

    // Re-sync lightly with legacyContext if saved campaign20 lagged behind legacy Chapter 1-5 metrics
    if (saved && legacyContext) {
      this.syncFromLegacySystems(legacyContext);
      return;
    }

    this.notifyListeners();
  }

  public dispose(): void {
    this.disposed = true;
    this.listeners.clear();
    this.diagnostics.clear();
    this.transitions.clearFeedback();
  }

  private unlockEvidenceInternal(
    evidenceId: string,
    chapterId: CampaignChapterId,
    timestamp: number
  ): boolean {
    const def = this.registry.getEvidence(evidenceId);
    const rt = this.evidenceRuntimes.get(evidenceId);
    if (!def || !rt || rt.state !== 'UNDISCOVERED') return false;

    rt.state = 'RECOVERED';
    rt.discoveredAt = timestamp;
    rt.discoveredChapterId = chapterId;
    this.pushRecentDiscovery(def.title);

    if (def.codexEntryId) {
      const ch = this.registry.getChapter(chapterId) ?? this.getCurrentChapter();
      this.callbacks.onCodexUnlock?.(def.codexEntryId, {
        chapterId: ch.id,
        chapterTitle: ch.title,
        reason: `Recovered Evidence: ${def.title}`,
      });
    }
    this.callbacks.onEvidenceDiscovered?.(def.id, chapterId);
    return true;
  }

  private evaluateProgressionLoop(timestamp: number): CampaignChapterId[] {
    const newlyCompleted: CampaignChapterId[] = [];
    let progressMade = true;
    let safety = 0;

    while (progressMade && safety < 24) {
      progressMade = false;
      safety++;

      const evalCtx = {
        completedChapterIds: this.transitions.getCompletedChapterSet(),
        storyFlags: this.storyFlags,
        evidenceStates: this.getEvidenceStateMap(),
        objectives: this.objectives,
      };

      // 1. Evaluate active or unlocked chapters for completion
      for (const ch of this.registry.getAllChapters()) {
        const st = this.transitions.getChapterState(ch.id);
        if (st !== 'ACTIVE' && st !== 'UNLOCKED') continue;
        const check = this.evaluator.evaluateChapterCompletion(ch.id, evalCtx);
        if (check.isComplete) {
          if (this.transitions.completeChapter(ch.id, { timestamp })) {
            newlyCompleted.push(ch.id);
            progressMade = true;
          }
        }
      }

      // 2. Refresh unlocks across all LOCKED chapters
      const updatedCtx = {
        completedChapterIds: this.transitions.getCompletedChapterSet(),
        storyFlags: this.storyFlags,
        evidenceStates: this.getEvidenceStateMap(),
        objectives: this.objectives,
      };

      for (const ch of this.registry.getAllChapters()) {
        if (this.transitions.getChapterState(ch.id) !== 'LOCKED') continue;
        const unlockCheck = this.evaluator.canUnlockChapter(ch.id, updatedCtx);
        if (unlockCheck.canUnlock) {
          if (this.transitions.unlockChapter(ch.id, 'prerequisites_met', timestamp)) {
            this.objectives.makeChapterObjectivesAvailable(ch.id);
            progressMade = true;
          }
        }
      }

      // 3. Advance currentChapterId if current chapter completed and a successor is UNLOCKED
      const current = this.getCurrentChapter();
      if (this.transitions.getChapterState(current.id) === 'COMPLETED') {
        const nextCandidate =
          current.nextChapterIds.find(
            (id) => this.transitions.getChapterState(id) === 'UNLOCKED'
          ) ??
          this.registry
            .getAllChapters()
            .find((ch) => this.transitions.getChapterState(ch.id) === 'UNLOCKED')?.id;

        if (nextCandidate) {
          this.transitions.activateChapter(nextCandidate, {
            reason: `advanced_from_${current.id}`,
            timestamp,
          });
          this.objectives.activateChapterObjectives(nextCandidate);
          progressMade = true;
        }
      }
    }

    return newlyCompleted;
  }

  private getEvidenceStateMap(): ReadonlyMap<string, EvidenceInvestigationState> {
    const out = new Map<string, EvidenceInvestigationState>();
    for (const [id, rt] of this.evidenceRuntimes.entries()) {
      out.set(id, rt.state);
    }
    return out;
  }

  private pushRecentDiscovery(label: string): void {
    const trimmed = label.trim();
    if (!trimmed) return;
    if (this.recentDiscoveries.includes(trimmed)) return;
    this.recentDiscoveries.push(trimmed);
    if (this.recentDiscoveries.length > 8) {
      this.recentDiscoveries.splice(0, this.recentDiscoveries.length - 8);
    }
  }

  private notifyListeners(): void {
    if (this.listeners.size === 0) return;
    const hud = this.getHudState();
    for (const listener of this.listeners) {
      listener(hud);
    }
  }
}

export type LegacyMappingInputHelper = {
  story: SerializedStoryState;
  outpost?: SerializedOutpostState;
  underground?: SerializedUndergroundState;
  launchPrep?: SerializedLaunchPrepState;
  spaceflight?: SerializedSpaceflightState;
  creatures?: SerializedCreatureState;
};
