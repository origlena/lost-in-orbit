/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DEFAULT_CAMPAIGN_REGISTRY } from '../campaign/CampaignRegistry';
import type {
  CampaignChapterId,
  CampaignEventPayload,
} from '../campaign/CampaignTypes';
import type { CampaignManager } from '../campaign/CampaignManager';
import { CAMPAIGN_EVIDENCE_DEFINITIONS } from '../campaign/EvidenceContracts';
import { EvidenceAnalysisEngine } from './EvidenceAnalysisEngine';
import { EvidenceConnectionManager } from './EvidenceConnectionManager';
import {
  CURATED_CONNECTION_RULES,
  CURATED_DEDUCTION_DEFINITIONS,
  EVIDENCE_DOSSIER_DEFINITIONS,
  getEvidenceDossier,
} from './EvidenceRegistry';
import { buildInvestigationDiagnosticsSnapshot } from './InvestigationDiagnostics';
import { InvestigationDeductionEngine } from './InvestigationDeductionEngine';
import {
  createDefaultFrozenValleySurveyState,
  InvestigationProgressionManager,
} from './InvestigationProgressionManager';
import type {
  AnalysisActionType,
  EvidenceConnectionEdge,
  EvidenceRelationType,
  FrozenValleySurveyState,
  InvestigationJournalEntry,
  MysteryBoardDeductionHudView,
  MysteryBoardHudState,
  MysteryBoardNodeHudView,
  MysteryBoardNodeRuntime,
  OriInvestigationSummary,
  SerializedMysteryBoardState,
} from './MysteryBoardTypes';

export interface MysteryBoardManagerCallbacks {
  onCodexUnlock?: (
    codexEntryId: string,
    context: { chapterId: CampaignChapterId; chapterTitle: string; reason: string }
  ) => void;
  onCampaignTrigger?: (payload: CampaignEventPayload) => void;
  onStateDirty?: (reason: string) => void;
}

const VALID_RELATIONS = new Set<EvidenceRelationType>([
  'SUPPORTS',
  'CONFIRMS',
  'EXPLAINS',
  'LINKS_SIGNAL',
  'LOCATES_STRUCTURE',
  'CONTRADICTS',
]);

function clampBoardX(x: number): number {
  return Math.max(4, Math.min(96, Math.round(x * 10) / 10));
}

function clampBoardY(y: number): number {
  return Math.max(6, Math.min(94, Math.round(y * 10) / 10));
}

/**
 * Authoritative Stage N3 Mystery Board & Evidence Investigation Coordinator.
 * Integrates seamlessly with CampaignManager, StoryCodex, ORI, SaveGameV8, and HUD UI.
 */
export class MysteryBoardManager {
  private readonly analysisEngine = new EvidenceAnalysisEngine();
  private readonly connectionManager = new EvidenceConnectionManager();
  private readonly deductionEngine = new InvestigationDeductionEngine();
  private readonly progressionManager = new InvestigationProgressionManager();

  private readonly nodes = new Map<string, MysteryBoardNodeRuntime>();
  private readonly edges: EvidenceConnectionEdge[] = [];
  private readonly formulatedDeductionIds = new Set<string>();
  private readonly deductionTimestamps = new Map<string, number>();
  private readonly journal: InvestigationJournalEntry[] = [];
  private readonly listeners = new Set<(hud: MysteryBoardHudState) => void>();

  private frozenValleySurvey: FrozenValleySurveyState =
    createDefaultFrozenValleySurveyState();
  private selectedEvidenceId: string | null = null;
  private feedback: MysteryBoardHudState['feedback'] = null;
  private feedbackCounter = 0;
  private currentChapterId: CampaignChapterId = 'ch01_the_last_descent';
  private storyFlagsRef = new Set<string>();
  private callbacks: MysteryBoardManagerCallbacks;
  private disposed = false;

  constructor(callbacks?: MysteryBoardManagerCallbacks) {
    this.callbacks = callbacks ?? {};
    this.resetForNewGame();
  }

  public setCallbacks(callbacks: MysteryBoardManagerCallbacks): void {
    this.callbacks = callbacks;
  }

  public onChange(listener: (hud: MysteryBoardHudState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public resetForNewGame(): void {
    if (this.disposed) return;
    this.nodes.clear();
    this.edges.length = 0;
    this.formulatedDeductionIds.clear();
    this.deductionTimestamps.clear();
    this.journal.length = 0;
    this.frozenValleySurvey = createDefaultFrozenValleySurveyState();
    this.selectedEvidenceId = null;
    this.feedback = null;
    this.currentChapterId = 'ch01_the_last_descent';
    this.storyFlagsRef.clear();

    for (const def of CAMPAIGN_EVIDENCE_DEFINITIONS) {
      const dossier = getEvidenceDossier(def.id);
      this.nodes.set(def.id, {
        evidenceId: def.id,
        status: 'UNDISCOVERED',
        position: dossier
          ? { ...dossier.defaultPosition }
          : { x: 50, y: 50 },
        recoveredAt: null,
        analyzedAt: null,
        connectedAt: null,
        discoveredChapterId: null,
        completedAnalyses: [],
        pinned: false,
      });
    }

    this.notifyListeners();
  }

  public syncFromCampaign(
    campaign: CampaignManager,
    options?: { silent?: boolean }
  ): boolean {
    if (this.disposed) return false;
    let changed = false;
    const prevChapter = this.currentChapterId;
    this.currentChapterId = campaign.getCurrentChapter().id;
    if (prevChapter !== this.currentChapterId) {
      changed = true;
    }

    // Track story flags referenced by dossiers & campaign events
    const exportedFlags = campaign.exportState().storyFlags;
    this.storyFlagsRef = new Set(exportedFlags);

    // Sync evidence recoveries from CampaignManager
    for (const def of CAMPAIGN_EVIDENCE_DEFINITIONS) {
      const campaignStatus = campaign.getEvidenceState(def.id);
      const node = this.nodes.get(def.id);
      if (!node) continue;

      if (campaignStatus !== 'UNDISCOVERED' && node.status === 'UNDISCOVERED') {
        node.status = campaignStatus;
        node.recoveredAt = node.recoveredAt ?? Date.now();
        node.discoveredChapterId =
          node.discoveredChapterId ?? campaign.getCurrentChapter().id;
        if (!this.selectedEvidenceId) {
          this.selectedEvidenceId = def.id;
        }
        if (!options?.silent) {
          this.pushJournalEntry({
            kind: 'RECOVERY',
            title: `Evidence Recovered: ${def.title}`,
            summary: def.description,
            chapterId: node.discoveredChapterId,
          });
        }
        changed = true;
      } else if (
        campaignStatus === 'ANALYZED' &&
        node.status === 'RECOVERED'
      ) {
        node.status = 'ANALYZED';
        node.analyzedAt = node.analyzedAt ?? Date.now();
        changed = true;
      } else if (
        campaignStatus === 'CONNECTED' &&
        (node.status === 'RECOVERED' || node.status === 'ANALYZED')
      ) {
        node.status = 'CONNECTED';
        node.connectedAt = node.connectedAt ?? Date.now();
        changed = true;
      }
    }

    // Hydrate Frozen Valley progression if cavern was already cleared or valley already completed
    const c09Cavern = campaign.objectives.getRuntime('c09_obj_enter_frozen_caves');
    if (c09Cavern?.state === 'COMPLETED' && !this.frozenValleySurvey.cavesOrRelayScanned) {
      this.frozenValleySurvey.cavesOrRelayScanned = true;
      changed = true;
    }
    const c10Survey = campaign.objectives.getRuntime('c10_obj_survey_frozen_valley');
    if (c10Survey?.state === 'COMPLETED') {
      if (
        !this.frozenValleySurvey.cavesOrRelayScanned ||
        !this.frozenValleySurvey.escarpmentReached ||
        !this.frozenValleySurvey.beaconTriangulated
      ) {
        this.frozenValleySurvey.cavesOrRelayScanned = true;
        this.frozenValleySurvey.escarpmentReached = true;
        this.frozenValleySurvey.beaconTriangulated = true;
        this.frozenValleySurvey.completedAt =
          this.frozenValleySurvey.completedAt ?? Date.now();
        changed = true;
      }
    }

    if (changed) {
      this.notifyListeners();
    }
    return changed;
  }

  public handleCampaignEvidenceDiscovered(
    evidenceId: string,
    chapterId: CampaignChapterId
  ): boolean {
    if (this.disposed) return false;
    const def = DEFAULT_CAMPAIGN_REGISTRY.getEvidence(evidenceId);
    const node = this.nodes.get(evidenceId);
    if (!def || !node) return false;

    if (node.status === 'UNDISCOVERED') {
      node.status = 'RECOVERED';
      node.recoveredAt = Date.now();
      node.discoveredChapterId = chapterId;
      this.selectedEvidenceId = evidenceId;
      this.pushJournalEntry({
        kind: 'RECOVERY',
        title: `Evidence Recovered: ${def.title}`,
        summary: def.description,
        chapterId,
      });
      this.pushFeedback('info', `Mystery Board logged: ${def.title}`);
      this.callbacks.onStateDirty?.(`mystery-recovered-${evidenceId}`);
      this.notifyListeners();
      return true;
    }
    return false;
  }

  public performAnalysis(
    evidenceId: string,
    actionType?: AnalysisActionType,
    campaign?: CampaignManager
  ): { ok: boolean; reason?: string } {
    if (this.disposed) return { ok: false, reason: 'Investigation system disposed.' };
    if (campaign) {
      this.storyFlagsRef = new Set(campaign.exportState().storyFlags);
    }

    const dossier = getEvidenceDossier(evidenceId);
    if (!dossier) {
      return { ok: false, reason: 'Evidence dossier definition not found.' };
    }

    const resolvedAction = actionType ?? dossier.analysisActionType;
    const outcome = this.analysisEngine.performAnalysis(
      evidenceId,
      resolvedAction,
      this.nodes,
      this.storyFlagsRef
    );

    if (!outcome.ok) {
      if (outcome.reason) {
        this.pushFeedback('warning', outcome.reason);
        this.notifyListeners();
      }
      return { ok: false, reason: outcome.reason };
    }

    const def = DEFAULT_CAMPAIGN_REGISTRY.getEvidence(evidenceId);
    if (campaign) {
      campaign.advanceEvidenceState(evidenceId, 'ANALYZED', this.currentChapterId);
    }

    this.pushJournalEntry({
      kind: 'ANALYSIS',
      title: `Analysis Complete: ${def?.title ?? evidenceId}`,
      summary: dossier.scientificAnalysis,
      chapterId: this.currentChapterId,
    });
    this.pushFeedback('success', `Analyzed: ${def?.title ?? evidenceId}`);
    this.callbacks.onStateDirty?.(`mystery-analyzed-${evidenceId}`);
    this.notifyListeners();
    return { ok: true };
  }

  public attemptConnection(
    fromId: string,
    toId: string,
    relationType: EvidenceRelationType,
    campaign?: CampaignManager
  ): { ok: boolean; reason?: string; edge?: EvidenceConnectionEdge } {
    if (this.disposed) return { ok: false, reason: 'Investigation system disposed.' };
    if (!VALID_RELATIONS.has(relationType)) {
      return { ok: false, reason: 'Invalid relationship classification.' };
    }

    const outcome = this.connectionManager.attemptConnection(
      fromId,
      toId,
      relationType,
      this.nodes,
      this.edges
    );

    if (!outcome.ok || !outcome.edge) {
      if (outcome.reason) {
        this.pushFeedback('warning', outcome.reason);
        this.notifyListeners();
      }
      return { ok: false, reason: outcome.reason };
    }

    this.edges.push(outcome.edge);

    if (campaign) {
      for (const nodeId of outcome.promotedNodeIds) {
        campaign.advanceEvidenceState(nodeId, 'CONNECTED', this.currentChapterId);
      }
    }

    this.pushJournalEntry({
      kind: 'CONNECTION',
      title: 'Evidence Connection Verified',
      summary: outcome.edge.explanation,
      chapterId: this.currentChapterId,
    });
    this.pushFeedback('success', 'Connection linked on Mystery Board.');
    this.callbacks.onStateDirty?.(`mystery-edge-${outcome.edge.id}`);
    this.notifyListeners();
    return { ok: true, edge: outcome.edge };
  }

  public formulateDeduction(
    deductionId: string,
    campaign?: CampaignManager
  ): { ok: boolean; reason?: string } {
    if (this.disposed) return { ok: false, reason: 'Investigation system disposed.' };

    const outcome = this.deductionEngine.formulateDeduction(
      deductionId,
      this.nodes,
      this.formulatedDeductionIds
    );

    if (!outcome.ok || !outcome.definition) {
      if (outcome.reason) {
        this.pushFeedback('warning', outcome.reason);
        this.notifyListeners();
      }
      return { ok: false, reason: outcome.reason };
    }

    const def = outcome.definition;
    this.deductionTimestamps.set(def.id, outcome.formulatedAt ?? Date.now());

    this.pushJournalEntry({
      kind: 'DEDUCTION',
      title: `Deduction Verified: ${def.title}`,
      summary: def.verifiedConclusion,
      chapterId: this.currentChapterId,
    });
    this.pushFeedback('success', `Deduction synthesized: ${def.title}`);

    if (def.unlocksCodexEntryId) {
      const ch = DEFAULT_CAMPAIGN_REGISTRY.getChapter(this.currentChapterId);
      this.callbacks.onCodexUnlock?.(def.unlocksCodexEntryId, {
        chapterId: this.currentChapterId,
        chapterTitle: ch?.title ?? 'NOVA-7 Investigation',
        reason: `Mystery Board Deduction: ${def.title}`,
      });
    }

    if (def.triggersCampaignEvent) {
      const payload: CampaignEventPayload = {
        trigger: def.triggersCampaignEvent.trigger,
        storyFlag: def.triggersCampaignEvent.storyFlag,
        landmarkId: def.triggersCampaignEvent.landmarkId,
      };
      if (campaign) {
        campaign.recordEvent(payload);
        this.syncFromCampaign(campaign, { silent: false });
      }
      this.callbacks.onCampaignTrigger?.(payload);
    }

    this.callbacks.onStateDirty?.(`mystery-deduction-${def.id}`);
    this.notifyListeners();
    return { ok: true };
  }

  /**
   * Step 1 of the Frozen Valley multi-step field workflow:
   * Scanning Frozen Cave acoustics or Signal Ridge Relay propagation.
   */
  public recordFrozenValleyStep1CavernOrRelay(sourceLabel = 'Cavern/Relay Sweep'): boolean {
    if (this.disposed || this.frozenValleySurvey.cavesOrRelayScanned) return false;
    this.frozenValleySurvey.cavesOrRelayScanned = true;
    this.pushJournalEntry({
      kind: 'FIELD_SURVEY',
      title: 'Frozen Valley Survey [1/3] · Acoustic Bearing Logged',
      summary: `${sourceLabel} traced subsurface resonance toward the Northern Glacial Escarpment.`,
      chapterId: this.currentChapterId,
    });
    this.pushFeedback('info', 'Frozen Valley Survey [1/3]: Subsurface bearing logged.');
    this.callbacks.onStateDirty?.('mystery-valley-step1');
    this.notifyListeners();
    return true;
  }

  /**
   * Step 2 of the Frozen Valley multi-step field workflow:
   * Arriving at or scouting the Northern Glacial Escarpment (`glacial_ridge_north`).
   * Does NOT complete `frozen_valley_surveyed` on arrival alone.
   */
  public recordFrozenValleyStep2Escarpment(): boolean {
    if (this.disposed || this.frozenValleySurvey.escarpmentReached) return false;
    this.frozenValleySurvey.escarpmentReached = true;
    this.pushJournalEntry({
      kind: 'FIELD_SURVEY',
      title: 'Frozen Valley Survey [2/3] · Northern Escarpment Reached',
      summary:
        'Located Helios-Four survey marker atop Glacial Ridge North. Scan the beacon [X] or verify vectors in Mystery Board [Y] to triangulate Sector-B.',
      chapterId: this.currentChapterId,
    });
    this.pushFeedback(
      'info',
      'Frozen Valley Survey [2/3]: Scan survey beacon [X] to complete triangulation.'
    );
    this.callbacks.onStateDirty?.('mystery-valley-step2');
    this.notifyListeners();
    return true;
  }

  /**
   * Step 3 of the Frozen Valley multi-step field workflow:
   * Requires both earlier steps (or auto-acknowledges if player scanned relay + stands at escarpment)
   * and fires `frozen_valley_surveyed` once triangulated.
   */
  public completeFrozenValleyStep3Triangulation(
    campaign?: CampaignManager,
    method: 'field_scan' | 'board_synthesis' = 'field_scan'
  ): { ok: boolean; reason?: string } {
    if (this.disposed) return { ok: false, reason: 'Disposed.' };
    if (this.frozenValleySurvey.beaconTriangulated) {
      return { ok: false, reason: 'Frozen Valley survey triangulation is already complete.' };
    }
    if (!this.frozenValleySurvey.cavesOrRelayScanned) {
      const msg =
        'Frozen Valley triangulation requires Step 1/3 first: sweep Frozen Valley Caves or Signal Relay Ridge [X].';
      this.pushFeedback('warning', msg);
      this.notifyListeners();
      return { ok: false, reason: msg };
    }
    if (!this.frozenValleySurvey.escarpmentReached) {
      const msg =
        'Frozen Valley triangulation requires Step 2/3 first: reach the Northern Glacial Escarpment field beacon.';
      this.pushFeedback('warning', msg);
      this.notifyListeners();
      return { ok: false, reason: msg };
    }

    this.frozenValleySurvey.beaconTriangulated = true;
    this.frozenValleySurvey.completedAt = Date.now();

    const methodText =
      method === 'field_scan'
        ? 'Escarpment field beacon scan'
        : 'Mystery Board valley vector synthesis';

    this.pushJournalEntry({
      kind: 'FIELD_SURVEY',
      title: 'Frozen Valley Survey [3/3] · Sector-B Alignment Confirmed',
      summary: `${methodText} triangulated all seismic and acoustic survey lines directly onto Outpost-04’s Sector-B drill shaft.`,
      chapterId: this.currentChapterId,
    });
    this.pushFeedback(
      'success',
      'Frozen Valley Survey Complete [3/3]: Subglacial Sector-B shaft confirmed.'
    );

    const payload: CampaignEventPayload = {
      trigger: 'frozen_valley_surveyed',
      landmarkId: 'glacial_ridge_north',
      storyFlag: 'frozen_valley_triangulated',
    };
    if (campaign) {
      campaign.recordEvent(payload);
      this.syncFromCampaign(campaign, { silent: false });
    }
    this.callbacks.onCampaignTrigger?.(payload);
    this.callbacks.onStateDirty?.('mystery-valley-step3');
    this.notifyListeners();
    return { ok: true };
  }

  public selectEvidence(evidenceId: string | null): void {
    if (this.disposed) return;
    if (evidenceId !== null && !this.nodes.has(evidenceId)) return;
    if (this.selectedEvidenceId === evidenceId) return;
    this.selectedEvidenceId = evidenceId;
    this.notifyListeners();
  }

  public moveNode(evidenceId: string, x: number, y: number): boolean {
    if (this.disposed) return false;
    const node = this.nodes.get(evidenceId);
    if (!node) return false;
    const nx = clampBoardX(x);
    const ny = clampBoardY(y);
    if (node.position.x === nx && node.position.y === ny) return false;
    node.position = { x: nx, y: ny };
    this.callbacks.onStateDirty?.(`mystery-move-${evidenceId}`);
    this.notifyListeners();
    return true;
  }

  public togglePinEvidence(evidenceId: string): boolean {
    if (this.disposed) return false;
    const node = this.nodes.get(evidenceId);
    if (!node || node.status === 'UNDISCOVERED') return false;
    node.pinned = !node.pinned;
    this.callbacks.onStateDirty?.(`mystery-pin-${evidenceId}`);
    this.notifyListeners();
    return true;
  }

  public resetBoardLayout(): void {
    if (this.disposed) return;
    for (const dossier of EVIDENCE_DOSSIER_DEFINITIONS) {
      const node = this.nodes.get(dossier.id);
      if (node) {
        node.position = { ...dossier.defaultPosition };
      }
    }
    this.callbacks.onStateDirty?.('mystery-reset-layout');
    this.notifyListeners();
  }

  public getNodeStatus(evidenceId: string): MysteryBoardNodeRuntime['status'] {
    return this.nodes.get(evidenceId)?.status ?? 'UNDISCOVERED';
  }

  public getEdgeCount(): number {
    return this.edges.length;
  }

  public getFormulatedDeductionIds(): string[] {
    return Array.from(this.formulatedDeductionIds);
  }

  public getFrozenValleySurvey(): FrozenValleySurveyState {
    return { ...this.frozenValleySurvey };
  }

  /**
   * Returns verified non-spoiler evidence & deduction cross-references for an UNLOCKED Codex entry.
   */
  public getConnectedCodexInsights(codexEntryId: string): {
    evidenceTitles: string[];
    deductionConclusions: string[];
  } {
    const evidenceTitles: string[] = [];
    for (const def of CAMPAIGN_EVIDENCE_DEFINITIONS) {
      if (def.codexEntryId !== codexEntryId) continue;
      const node = this.nodes.get(def.id);
      if (node && node.status !== 'UNDISCOVERED') {
        evidenceTitles.push(def.title);
      }
    }

    const deductionConclusions: string[] = [];
    for (const ded of CURATED_DEDUCTION_DEFINITIONS) {
      if (ded.unlocksCodexEntryId !== codexEntryId) continue;
      if (this.formulatedDeductionIds.has(ded.id)) {
        deductionConclusions.push(ded.verifiedConclusion);
      }
    }

    return { evidenceTitles, deductionConclusions };
  }

  public buildOriInvestigationSummary(): OriInvestigationSummary {
    let recoveredCount = 0;
    let analyzedCount = 0;
    let connectedCount = 0;
    const unAnalysedEvidenceTitles: string[] = [];

    for (const node of this.nodes.values()) {
      if (node.status !== 'UNDISCOVERED') {
        recoveredCount++;
      }
      if (node.status === 'ANALYZED' || node.status === 'CONNECTED') {
        analyzedCount++;
      }
      if (node.status === 'CONNECTED') {
        connectedCount++;
      }
      if (node.status === 'RECOVERED') {
        const def = DEFAULT_CAMPAIGN_REGISTRY.getEvidence(node.evidenceId);
        if (def) unAnalysedEvidenceTitles.push(def.title);
      }
    }

    const readyDefs = this.deductionEngine.getReadyDeductions(
      this.nodes,
      this.formulatedDeductionIds
    );
    const leads = this.progressionManager.buildActiveLeads({
      currentChapterId: this.currentChapterId,
      nodes: this.nodes,
      formulatedDeductionIds: this.formulatedDeductionIds,
      frozenValleySurvey: this.frozenValleySurvey,
      readyDeductionIds: readyDefs.map((d) => d.id),
    });

    return {
      recoveredCount,
      analyzedCount,
      connectedCount,
      totalEvidenceCount: this.nodes.size,
      formulatedDeductionCount: this.formulatedDeductionIds.size,
      readyDeductionTitles: readyDefs.map((d) => d.title),
      unAnalysedEvidenceTitles,
      activeLeadTitle: leads[0]?.title ?? null,
      activeLeadNextStep: leads[0]?.nextStepAction ?? null,
      frozenValleyStepCount:
        this.progressionManager.getFrozenValleyCompletedStepsCount(
          this.frozenValleySurvey
        ),
    };
  }

  public getHudState(): MysteryBoardHudState {
    const readyDefs = this.deductionEngine.getReadyDeductions(
      this.nodes,
      this.formulatedDeductionIds
    );
    const readyIds = readyDefs.map((d) => d.id);

    let recoveredCount = 0;
    let analyzedCount = 0;
    let connectedCount = 0;

    const hudNodes: MysteryBoardNodeHudView[] = CAMPAIGN_EVIDENCE_DEFINITIONS.map(
      (evDef) => {
        const node = this.nodes.get(evDef.id)!;
        const dossier = getEvidenceDossier(evDef.id)!;
        const ch = DEFAULT_CAMPAIGN_REGISTRY.getChapter(evDef.discoveryChapterId);
        const isUndiscovered = node.status === 'UNDISCOVERED';
        const isAnalyzedOrMore =
          node.status === 'ANALYZED' || node.status === 'CONNECTED';

        if (!isUndiscovered) recoveredCount++;
        if (isAnalyzedOrMore) analyzedCount++;
        if (node.status === 'CONNECTED') connectedCount++;

        const evalRes = this.analysisEngine.evaluateEligibility(
          node,
          this.nodes,
          this.storyFlagsRef
        );

        const connectedEdgeIds = this.edges
          .filter((e) => e.fromId === evDef.id || e.toId === evDef.id)
          .map((e) => e.id);

        // Recommend only recovered/analyzed counterpart evidence (NEVER leak locked targets!)
        const recommendedTargets: MysteryBoardNodeHudView['recommendedTargets'][number][] =
          [];
        if (!isUndiscovered) {
          for (const rule of CURATED_CONNECTION_RULES) {
            const otherId =
              rule.fromId === evDef.id
                ? rule.toId
                : rule.toId === evDef.id
                  ? rule.fromId
                  : null;
            if (!otherId) continue;
            const otherNode = this.nodes.get(otherId);
            if (!otherNode || otherNode.status === 'UNDISCOVERED') continue;
            const otherDef = DEFAULT_CAMPAIGN_REGISTRY.getEvidence(otherId);
            const otherDossier = getEvidenceDossier(otherId);
            recommendedTargets.push({
              targetId: otherId,
              targetCode: otherDossier?.code ?? 'EV',
              targetTitle: otherDef?.title ?? otherId,
              alreadyConnected: this.connectionManager.hasEdgeBetween(
                evDef.id,
                otherId,
                this.edges
              ),
            });
          }
        }

        return {
          id: evDef.id,
          code: dossier.code,
          category: evDef.category,
          status: node.status,
          position: { ...node.position },
          pinned: node.pinned,
          discoveredChapterId: node.discoveredChapterId,
          discoveryChapterNumber: ch?.number ?? 1,
          codexEntryId: evDef.codexEntryId ?? null,
          displayTitle: isUndiscovered ? dossier.classificationLabel : evDef.title,
          displaySource: isUndiscovered
            ? `Unverified Sector (Chapter ${ch?.number ?? '?'})`
            : evDef.sourceLocation,
          displayDescription: isUndiscovered
            ? dossier.redactedSummary
            : evDef.description,
          rawTelemetry: isUndiscovered ? [] : [...dossier.rawTelemetry],
          analysisActionType: dossier.analysisActionType,
          analysisActionLabel: dossier.analysisActionLabel,
          canAnalyze: evalRes.canAnalyze,
          analysisBlockedReason: evalRes.blockedReason,
          completedAnalyses: [...node.completedAnalyses],
          scientificAnalysis: isAnalyzedOrMore ? dossier.scientificAnalysis : null,
          keyFindings: isAnalyzedOrMore ? [...dossier.keyFindings] : [],
          narrativeImplications: isAnalyzedOrMore
            ? dossier.narrativeImplications
            : null,
          connectedEdgeIds,
          recommendedTargets,
        };
      }
    );

    const hudDeductions: MysteryBoardDeductionHudView[] =
      CURATED_DEDUCTION_DEFINITIONS.map((def) => {
        const status = this.deductionEngine.evaluateDeductionStatus(
          def,
          this.nodes,
          this.formulatedDeductionIds
        );
        return {
          id: def.id,
          code: def.code,
          title: def.title,
          actNumber: def.actNumber,
          status,
          optional: def.optional,
          hypothesis:
            status === 'LOCKED'
              ? 'Recover and analyze supporting evidence dossiers to unlock this investigative synthesis.'
              : def.hypothesis,
          verifiedConclusion:
            status === 'FORMULATED' ? def.verifiedConclusion : null,
          requiredEvidence: def.requiredEvidenceIds.map((evId) => {
            const node = this.nodes.get(evId);
            const dossier = getEvidenceDossier(evId);
            const evDef = DEFAULT_CAMPAIGN_REGISTRY.getEvidence(evId);
            const recovered = Boolean(node && node.status !== 'UNDISCOVERED');
            const ready = Boolean(
              node && (node.status === 'ANALYZED' || node.status === 'CONNECTED')
            );
            return {
              id: evId,
              code: dossier?.code ?? 'EV',
              title: recovered
                ? evDef?.title ?? evId
                : dossier?.classificationLabel ?? 'Classified Record',
              ready,
            };
          }),
          formulatedAt: this.deductionTimestamps.get(def.id) ?? null,
        };
      });

    const leads = this.progressionManager.buildActiveLeads({
      currentChapterId: this.currentChapterId,
      nodes: this.nodes,
      formulatedDeductionIds: this.formulatedDeductionIds,
      frozenValleySurvey: this.frozenValleySurvey,
      readyDeductionIds: readyIds,
    });

    return {
      nodes: hudNodes,
      edges: this.edges.map((e) => ({ ...e })),
      deductions: hudDeductions,
      leads,
      frozenValleySurvey: { ...this.frozenValleySurvey },
      journal: this.journal.map((j) => ({ ...j })),
      selectedEvidenceId: this.selectedEvidenceId,
      stats: {
        recoveredCount,
        analyzedCount,
        connectedCount,
        totalEvidenceCount: hudNodes.length,
        deductionCount: this.formulatedDeductionIds.size,
        totalDeductionCount: CURATED_DEDUCTION_DEFINITIONS.length,
      },
      feedback: this.feedback ? { ...this.feedback } : null,
    };
  }

  public getDiagnosticsSnapshot() {
    return buildInvestigationDiagnosticsSnapshot(
      this.currentChapterId,
      this.getHudState()
    );
  }

  public exportState(): SerializedMysteryBoardState {
    const serializedNodes: SerializedMysteryBoardState['nodes'] = {};
    for (const [id, node] of this.nodes.entries()) {
      serializedNodes[id] = {
        status: node.status,
        position: { ...node.position },
        recoveredAt: node.recoveredAt,
        analyzedAt: node.analyzedAt,
        connectedAt: node.connectedAt,
        discoveredChapterId: node.discoveredChapterId,
        completedAnalyses: [...node.completedAnalyses],
        pinned: node.pinned,
      };
    }

    const deductionTimestamps: Record<string, number> = {};
    for (const [k, v] of this.deductionTimestamps.entries()) {
      deductionTimestamps[k] = v;
    }

    return {
      version: 1,
      nodes: serializedNodes,
      edges: this.edges.map((e) => ({ ...e })),
      formulatedDeductionIds: Array.from(this.formulatedDeductionIds),
      deductionTimestamps,
      frozenValleySurvey: { ...this.frozenValleySurvey },
      journal: this.journal.slice(0, 60).map((j) => ({ ...j })),
      selectedEvidenceId: this.selectedEvidenceId,
    };
  }

  public restoreState(
    saved?: SerializedMysteryBoardState,
    campaign?: CampaignManager
  ): void {
    if (this.disposed) return;
    this.resetForNewGame();

    if (saved && saved.version === 1) {
      for (const [id, savedNode] of Object.entries(saved.nodes ?? {})) {
        const node = this.nodes.get(id);
        if (!node) continue;
        node.status = savedNode.status;
        node.position = {
          x: clampBoardX(savedNode.position.x),
          y: clampBoardY(savedNode.position.y),
        };
        node.recoveredAt = savedNode.recoveredAt ?? null;
        node.analyzedAt = savedNode.analyzedAt ?? null;
        node.connectedAt = savedNode.connectedAt ?? null;
        node.discoveredChapterId = savedNode.discoveredChapterId ?? null;
        node.completedAnalyses = Array.isArray(savedNode.completedAnalyses)
          ? [...savedNode.completedAnalyses]
          : [];
        node.pinned = Boolean(savedNode.pinned);
      }

      if (Array.isArray(saved.edges)) {
        for (const edge of saved.edges) {
          if (
            edge &&
            this.nodes.has(edge.fromId) &&
            this.nodes.has(edge.toId) &&
            !this.connectionManager.hasEdgeBetween(edge.fromId, edge.toId, this.edges)
          ) {
            this.edges.push({ ...edge });
          }
        }
      }

      if (Array.isArray(saved.formulatedDeductionIds)) {
        for (const dedId of saved.formulatedDeductionIds) {
          if (CURATED_DEDUCTION_DEFINITIONS.some((d) => d.id === dedId)) {
            this.formulatedDeductionIds.add(dedId);
          }
        }
      }

      for (const [dedId, ts] of Object.entries(saved.deductionTimestamps ?? {})) {
        if (typeof ts === 'number' && Number.isFinite(ts)) {
          this.deductionTimestamps.set(dedId, ts);
        }
      }

      if (saved.frozenValleySurvey) {
        this.frozenValleySurvey = {
          cavesOrRelayScanned: Boolean(saved.frozenValleySurvey.cavesOrRelayScanned),
          escarpmentReached: Boolean(saved.frozenValleySurvey.escarpmentReached),
          beaconTriangulated: Boolean(saved.frozenValleySurvey.beaconTriangulated),
          completedAt: saved.frozenValleySurvey.completedAt ?? null,
        };
      }

      if (Array.isArray(saved.journal)) {
        for (const entry of saved.journal.slice(0, 60)) {
          this.journal.push({ ...entry });
        }
      }

      if (saved.selectedEvidenceId && this.nodes.has(saved.selectedEvidenceId)) {
        this.selectedEvidenceId = saved.selectedEvidenceId;
      }
    }

    // Reconcile against CampaignManager cleanly (hydrates legacy saves without silent notification spam)
    if (campaign) {
      this.syncFromCampaign(campaign, { silent: Boolean(saved) });
    }

    this.notifyListeners();
  }

  public dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }

  private pushJournalEntry(
    entry: Omit<InvestigationJournalEntry, 'id' | 'timestamp'>
  ): void {
    this.journal.unshift({
      id: `inv_${Date.now()}_${this.journal.length}`,
      timestamp: Date.now(),
      ...entry,
    });
    if (this.journal.length > 60) {
      this.journal.length = 60;
    }
  }

  private pushFeedback(kind: 'info' | 'success' | 'warning', text: string): void {
    this.feedbackCounter++;
    this.feedback = {
      id: this.feedbackCounter,
      kind,
      text,
    };
  }

  private notifyListeners(): void {
    if (this.listeners.size === 0) return;
    const hud = this.getHudState();
    for (const listener of this.listeners) {
      listener(hud);
    }
  }
}

export function createDefaultMysteryBoardHudState(): MysteryBoardHudState {
  const manager = new MysteryBoardManager();
  return manager.getHudState();
}

