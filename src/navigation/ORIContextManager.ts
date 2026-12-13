/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { DiscoveryState, LandmarkRecord } from './LandmarkRegistry';
import { SignalReading } from './SignalNavigationSystem';
import { ActiveGuidance } from './RouteGuidance';
import { NavigationMode } from './NavigationMode';
import type { ORICampaignContext } from '../story/campaign/CampaignTypes';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';

export interface ORIWorldContext {
  mode: NavigationMode;
  playerPos: Vec3;
  isUnderground: boolean;
  chapterId: string;
  chapterTitle: string;
  activeObjectiveId: string | null;
  activeObjectiveTitle: string | null;
  oxygenPercent: number;
  healthPercent: number;
  inSafeZone: boolean;
  suitDiagnosticCompleted: boolean;
  outpostPowerRestored: boolean;
  commsRepaired: boolean;
  signalReading: SignalReading;
  activeGuidance: ActiveGuidance | null;
  visibleLandmarks: LandmarkRecord[];
  allLandmarks: LandmarkRecord[];
  recordedSignalCount: number;
  surveyedSectorCount: number;
  nowSec: number;
  campaignContext?: ORICampaignContext;
}

export interface ORIObservation {
  id: string;
  category: 'EXPLORATION' | 'SIGNAL' | 'SURVIVAL' | 'OBJECTIVE';
  text: string;
}

/**
 * Feeds verified live navigation, landmark, signal, and survival telemetry to ORI
 * and produces grounded, non-repetitive contextual observations and query replies.
 * Never fabricates undiscovered locations or spoils UNKNOWN landmarks.
 */
export class ORIContextManager {
  private readonly config: NavigationConfig;
  private readonly emittedObservationIds = new Set<string>();
  private lastObservationSec = -999;

  constructor(config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG) {
    this.config = config;
  }

  /**
   * Generates a subtle, one-time ORI observation when a landmark transitions state
   * or a new signal anomaly is first detected (respecting cooldowns and Immersive mode).
   */
  public evaluateLandmarkTransition(
    landmark: LandmarkRecord,
    nextState: DiscoveryState,
    mode: NavigationMode,
    nowSec: number
  ): ORIObservation | null {
    if (mode === 'immersive') return null;

    const obsId = `ori_lm_${landmark.id}_${nextState}`;
    if (this.emittedObservationIds.has(obsId)) return null;
    if (nowSec - this.lastObservationSec < this.config.oriObservationCooldownSec) {
      return null;
    }

    let text: string | null = null;
    if (nextState === 'SURVEYED') {
      text = `Horizon scan registered a silhouette: ${landmark.surveyedLabel}. Logged on your Exploration Map.`;
    } else if (nextState === 'DISCOVERED') {
      text = `Location confirmed: ${landmark.name}. ${landmark.description}`;
    } else if (nextState === 'INVESTIGATED') {
      text = `Investigation logged for ${landmark.name}. Telemetry cross-referenced with your expedition record.`;
    }

    if (!text) return null;
    this.emittedObservationIds.add(obsId);
    this.lastObservationSec = nowSec;
    return {
      id: obsId,
      category: 'EXPLORATION',
      text,
    };
  }

  /**
   * Answers free-form player queries inside the ORI Companion panel using strictly
   * live world context (never reveals UNKNOWN landmarks).
   */
  public answerPlayerQuery(query: string, ctx: ORIWorldContext): string {
    const q = query.toLowerCase().trim();

    if (q.includes('signal') || q.includes('142') || q.includes('frequency') || q.includes('radio')) {
      if (ctx.signalReading.detected) {
        const freq = `${ctx.signalReading.frequencyMhz.toFixed(1)} MHz`;
        const pct = Math.round(ctx.signalReading.intensity * 100);
        const dir =
          ctx.signalReading.directionalCue === 'below'
            ? 'originating below the ice floor'
            : ctx.signalReading.compassSector
              ? `strongest toward the ${ctx.signalReading.compassSector} sector`
              : 'peaking locally';
        return `Active ${freq} reception at ${pct}% strength (${ctx.signalReading.rangeBand} range), ${dir}. ${
          ctx.signalReading.canRecordNow
            ? 'Use your Research Scanner [X] now to record the waveform.'
            : 'Follow rising signal stability to narrow down the source.'
        }`;
      }
      return `No live harmonic carrier is breaking through static in this sector (${ctx.recordedSignalCount} signal pattern${
        ctx.recordedSignalCount === 1 ? '' : 's'
      } recorded so far). Move toward higher ridges or research structures and scan [X].`;
    }

    if (q.includes('oxygen') || q.includes('o2') || q.includes('air') || q.includes('health') || q.includes('survive')) {
      return `Suit status: Oxygen ${Math.round(ctx.oxygenPercent)}%, Integrity ${Math.round(
        ctx.healthPercent
      )}%. ${
        ctx.inSafeZone
          ? 'You are currently inside a pressurized safe zone.'
          : 'You are exposed to the NOVA-7 atmosphere — keep track of your return path to the Landing Pod or a powered Habitat.'
      }`;
    }

    if (q.includes('map') || q.includes('landmark') || q.includes('where') || q.includes('explore')) {
      const discoveredCount = ctx.visibleLandmarks.filter(
        (l) => l.state === 'DISCOVERED' || l.state === 'INVESTIGATED'
      ).length;
      const surveyedOnly = ctx.visibleLandmarks.filter(
        (l) => l.state === 'SURVEYED'
      );
      const surveyedHint =
        surveyedOnly.length > 0
          ? ` Unconfirmed silhouettes on your map: ${surveyedOnly
              .slice(0, 2)
              .map((l) => l.surveyedLabel)
              .join(', ')}.`
          : '';
      return `You have surveyed ${ctx.surveyedSectorCount} terrain sectors and confirmed ${discoveredCount} landmark${
        discoveredCount === 1 ? '' : 's'
      }.${surveyedHint} Open Exploration Map [N] to filter layers or place custom markers.`;
    }

    if (q.includes('mode') || q.includes('compass') || q.includes('guide') || q.includes('waypoint')) {
      const activeText = ctx.activeGuidance
        ? ` Active guidance is currently tracking ${ctx.activeGuidance.targetLabel} (${ctx.activeGuidance.advisoryText}).`
        : ' No temporary guidance beacon is currently active.';
      return `Navigation mode is set to ${ctx.mode.toUpperCase()}.${activeText} You can switch between Immersive, Hybrid, and Assisted modes anytime in Settings or the Map.`;
    }

    if (
      q.includes('mystery') ||
      q.includes('investigat') ||
      q.includes('board') ||
      q.includes('deduction') ||
      q.includes('lead')
    ) {
      const inv = ctx.campaignContext?.investigation;
      if (inv) {
        const leadText = inv.activeLeadTitle
          ? ` Active lead: ${inv.activeLeadTitle}.`
          : '';
        const readyDed =
          inv.readyDeductionTitles.length > 0
            ? ` ${inv.readyDeductionTitles.length} hypothesis ready for synthesis.`
            : '';
        return `Mystery Board: ${inv.recoveredCount} dossiers recovered, ${inv.analyzedCount} analyzed, ${inv.connectedCount} linked.${leadText}${readyDed} Open Evidence Workbench [Y] to analyze data or link clues.`;
      }
      return 'The Mystery Board aggregates recovered dossiers, telemetry analyses, and logical connections. Press [Y] to open your Evidence Workbench.';
    }

    if (
      q.includes('chapter') ||
      q.includes('act') ||
      q.includes('story') ||
      q.includes('campaign') ||
      q.includes('evidence') ||
      q.includes('objective') ||
      q.includes('mission')
    ) {
      const cc = ctx.campaignContext;
      if (cc) {
        const objText = cc.activeObjectiveTitle
          ? `Current objective: ${cc.activeObjectiveTitle}.`
          : `All primary objectives for ${cc.currentChapterTitle} are recorded.`;
        const evCount = cc.unlockedEvidenceIds.length;
        const recent =
          cc.recentDiscoveries.length > 0
            ? ` Recent recovered records: ${cc.recentDiscoveries.slice(-2).join(', ')}.`
            : '';
        const invSummary = cc.investigation
          ? ` Mystery Board [Y]: ${cc.investigation.recoveredCount} recovered, ${cc.investigation.analyzedCount} analyzed, ${cc.investigation.formulatedDeductionCount} deductions.`
          : '';
        return `Expedition Log — Act ${cc.currentActRoman} (${cc.currentActTitle}), Chapter ${cc.currentChapterNumber} of ${cc.totalChapterCount}: ${cc.currentChapterTitle}. ${objText} ${evCount} evidence record${
          evCount === 1 ? '' : 's'
        } cataloged.${recent}${invSummary}`;
      }
    }

    // Default grounded summary
    const objSummary = ctx.activeObjectiveTitle
      ? `Current objective: ${ctx.activeObjectiveTitle}.`
      : `Active chapter: ${ctx.chapterTitle}.`;
    return `${objSummary} Ask for a Progressive Hint if you want a subtle observation or directional clue without spoiling unexplored terrain.`;
  }

  public hasEmittedObservation(id: string): boolean {
    return this.emittedObservationIds.has(id);
  }

  public clear(): void {
    this.emittedObservationIds.clear();
    this.lastObservationSec = -999;
  }
}
