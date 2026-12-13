/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { LandmarkLayer, LandmarkRecord } from './LandmarkRegistry';
import { SignalReading, degreesToCompassSector } from './SignalNavigationSystem';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';
import { getNavigationModeCapabilities, NavigationMode } from './NavigationMode';

export type HintEscalationLevel = 1 | 2 | 3 | 4;

export const HINT_LEVEL_LABELS: Record<HintEscalationLevel, string> = {
  1: 'Observation',
  2: 'Suggestion',
  3: 'Directional Clue',
  4: 'Clear Assistance',
};

export interface HintContextInput {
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
  /** Landmarks that exist in the world (system strictly checks discovery state before revealing names) */
  landmarks: LandmarkRecord[];
  /** Optional real target coordinate for the current chapter objective (used only at Level 3/4) */
  objectiveTarget?: {
    id: string;
    label: string;
    position: Vec3;
    layer: LandmarkLayer;
  } | null;
  nowSec: number;
}

export interface ContextualHintResult {
  id: string;
  level: HintEscalationLevel;
  levelLabel: string;
  topic: 'SURVIVAL' | 'SIGNAL' | 'EXPLORATION' | 'OBJECTIVE' | 'LANDMARK';
  text: string;
  canEscalateFurther: boolean;
  nextLevel: HintEscalationLevel | null;
  /** Optional target that the player may choose to activate as temporary guidance (Level 3-4) */
  suggestedGuidanceTarget: {
    id: string;
    label: string;
    position: Vec3;
    layer: LandmarkLayer;
  } | null;
  /** True if this hint had to wait on cooldown and returned a concise reminder instead of spamming */
  cooldownActive: boolean;
}

interface HintHistoryEntry {
  hintId: string;
  topicKey: string;
  level: HintEscalationLevel;
  timestampSec: number;
}

/**
 * 4-Level Progressive Contextual Hint System:
 * - Level 1 (Observation): Subtle environmental or sensory cue from real world state.
 * - Level 2 (Suggestion): Practical investigative next step (e.g., scan ridge, check console).
 * - Level 3 (Directional Clue): Broad compass direction & range band toward verified real target.
 * - Level 4 (Clear Assistance): Direct actionable guidance with option to activate temporary waypoint.
 *
 * Anti-repetition & cooldown rules prevent ORI from nagging or repeating identical lines.
 */
export class HybridContextualHintSystem {
  private readonly config: NavigationConfig;
  private readonly history: HintHistoryEntry[] = [];
  private readonly lastShownByHintId = new Map<string, number>();
  private currentTopicKey: string | null = null;
  private currentLevel: HintEscalationLevel = 1;

  constructor(config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG) {
    this.config = config;
  }

  /**
   * Resets escalation back to Level 1 when the player moves to a new objective/topic.
   */
  public resetEscalation(): void {
    this.currentTopicKey = null;
    this.currentLevel = 1;
  }

  public getHistory(): readonly HintHistoryEntry[] {
    return this.history;
  }

  public getShownHintIds(): string[] {
    return Array.from(this.lastShownByHintId.keys());
  }

  public restoreShownHintIds(ids?: string[], nowSec = 0): void {
    this.lastShownByHintId.clear();
    if (!ids || !Array.isArray(ids)) return;
    for (const id of ids) {
      if (typeof id === 'string' && id.length > 0) {
        this.lastShownByHintId.set(id, nowSec - this.config.hintRepeatCooldownSec);
      }
    }
  }

  /**
   * Generates a contextual hint based strictly on live world state.
   * Calling `requestHint` repeatedly for the same topic escalates Level 1 -> 2 -> 3 -> 4
   * (capped by active NavigationMode).
   */
  public requestHint(
    ctx: HintContextInput,
    options?: { forceLevel?: HintEscalationLevel; escalate?: boolean }
  ): ContextualHintResult {
    const caps = getNavigationModeCapabilities(ctx.mode);
    const topicKey = this.resolveTopicKey(ctx);

    let level: HintEscalationLevel;
    if (options?.forceLevel) {
      level = Math.min(options.forceLevel, caps.maxHintLevel) as HintEscalationLevel;
    } else if (topicKey === this.currentTopicKey && options?.escalate !== false) {
      level = Math.min(this.currentLevel + 1, caps.maxHintLevel) as HintEscalationLevel;
    } else {
      level = 1;
    }

    const candidate = this.buildHintForTopic(topicKey, level, ctx, caps.maxHintLevel);
    const lastShown = this.lastShownByHintId.get(candidate.id);
    const onCooldown =
      lastShown !== undefined &&
      ctx.nowSec - lastShown < this.config.hintRepeatCooldownSec &&
      level === caps.maxHintLevel;

    this.currentTopicKey = topicKey;
    this.currentLevel = level;
    this.lastShownByHintId.set(candidate.id, ctx.nowSec);
    this.history.unshift({
      hintId: candidate.id,
      topicKey,
      level,
      timestampSec: ctx.nowSec,
    });
    if (this.history.length > 32) {
      this.history.length = 32;
    }

    if (onCooldown) {
      return {
        ...candidate,
        cooldownActive: true,
        text: `${candidate.text} (No newer telemetry since last check.)`,
      };
    }

    return {
      ...candidate,
      cooldownActive: false,
    };
  }

  private resolveTopicKey(ctx: HintContextInput): string {
    if (ctx.oxygenPercent <= 32 && !ctx.inSafeZone) {
      return 'survival_oxygen';
    }
    if (ctx.healthPercent <= 40) {
      return 'survival_health';
    }
    if (
      ctx.suitDiagnosticCompleted &&
      ctx.signalReading.detected &&
      !ctx.signalReading.alreadyRecorded &&
      ctx.signalReading.intensity >= 0.28
    ) {
      return `signal_${ctx.signalReading.sourceId ?? 'carrier'}`;
    }
    if (ctx.activeObjectiveId) {
      return `objective_${ctx.activeObjectiveId}`;
    }
    if (ctx.signalReading.detected && !ctx.signalReading.alreadyRecorded) {
      return `signal_${ctx.signalReading.sourceId ?? 'carrier'}`;
    }
    return `chapter_${ctx.chapterId}`;
  }

  private buildHintForTopic(
    topicKey: string,
    level: HintEscalationLevel,
    ctx: HintContextInput,
    maxLevel: HintEscalationLevel
  ): Omit<ContextualHintResult, 'cooldownActive'> {
    const canEscalateFurther = level < maxLevel;
    const nextLevel = canEscalateFurther
      ? ((level + 1) as HintEscalationLevel)
      : null;

    // 1. Survival: Low Oxygen
    if (topicKey === 'survival_oxygen') {
      const pod = ctx.landmarks.find(
        (l) => l.id === 'landing_pod' && l.state !== 'UNKNOWN'
      );
      const sector = pod
        ? this.sectorBetween(ctx.playerPos, pod.position)
        : 'toward shelter';
      const dist = pod ? Math.round(this.dist2D(ctx.playerPos, pod.position)) : null;

      const texts: Record<HintEscalationLevel, string> = {
        1: `Suit reserve is down to ${Math.round(ctx.oxygenPercent)}%. The ambient atmosphere cannot sustain breathing.`,
        2: 'Return to a pressurized safe zone such as the Landing Pod or a powered Habitat Module to refill oxygen.',
        3: `Safe life-support telemetry registers ${sector}${dist !== null ? ` (~${dist}m)` : ''}.`,
        4: pod
          ? `Head ${sector} (${dist}m) directly to the ${pod.name} to replenish oxygen immediately.`
          : 'Open Cargo [E] to check oxygen tanks or return immediately to your nearest powered shelter.',
      };
      return {
        id: `hint_${topicKey}_l${level}`,
        level,
        levelLabel: HINT_LEVEL_LABELS[level],
        topic: 'SURVIVAL',
        text: texts[level],
        canEscalateFurther,
        nextLevel,
        suggestedGuidanceTarget:
          level >= 3 && pod
            ? {
                id: pod.id,
                label: pod.name,
                position: { ...pod.position },
                layer: pod.layer,
              }
            : null,
      };
    }

    // 2. Survival: Low Health
    if (topicKey === 'survival_health') {
      const texts: Record<HintEscalationLevel, string> = {
        1: `Suit integrity telemetry reports hull trauma (${Math.round(ctx.healthPercent)}% health).`,
        2: 'Step back from hazards or territorial fauna and recover inside a safe zone.',
        3: 'Return to the Landing Pod or a powered Habitat where environmental hazards cannot reach you.',
        4: 'Move into your nearest safe zone and open Cargo [E] to verify suit integrity and supplies.',
      };
      return {
        id: `hint_${topicKey}_l${level}`,
        level,
        levelLabel: HINT_LEVEL_LABELS[level],
        topic: 'SURVIVAL',
        text: texts[level],
        canEscalateFurther,
        nextLevel,
        suggestedGuidanceTarget: null,
      };
    }

    // 3. Live Signal Investigation (142.8 MHz / environmental anomaly)
    if (topicKey.startsWith('signal_') && ctx.signalReading.detected) {
      const sig = ctx.signalReading;
      const freq = `${sig.frequencyMhz.toFixed(1)} MHz`;
      const sector = sig.compassSector ?? 'nearby';
      const strengthPct = Math.round(sig.intensity * 100);
      const linkedLandmark = ctx.landmarks.find(
        (l) => l.signalId === sig.sourceId && l.state !== 'UNKNOWN'
      );

      const texts: Record<HintEscalationLevel, string> = {
        1: `My receiver is catching an intermittent ${freq} carrier through the glacial static.`,
        2: sig.canRecordNow
          ? `The ${freq} signal is peaking right here. Trigger your Research Scanner [X] to log its waveform.`
          : `Watch the signal strength readout as you sweep the horizon; moving toward stronger stability will isolate the ${freq} source.`,
        3:
          sig.directionalCue === 'below'
            ? `The ${freq} carrier is resonating beneath the ice shelf (${strengthPct}% reception). Look for subterranean access.`
            : `Strongest ${freq} reception lies toward the ${sector} sector (${strengthPct}% strength, ${sig.rangeBand} range).`,
        4: sig.canRecordNow
          ? `Activate your Research Scanner [X] now to capture the ${freq} signal pattern.`
          : `Advance ${sector} until the ${freq} signal peaks, then use Research Scanner [X] to record the pattern.`,
      };

      return {
        id: `hint_${topicKey}_l${level}`,
        level,
        levelLabel: HINT_LEVEL_LABELS[level],
        topic: 'SIGNAL',
        text: texts[level],
        canEscalateFurther,
        nextLevel,
        suggestedGuidanceTarget:
          level >= 3 && linkedLandmark
            ? {
                id: linkedLandmark.id,
                label:
                  linkedLandmark.state === 'SURVEYED'
                    ? linkedLandmark.surveyedLabel
                    : linkedLandmark.name,
                position: { ...linkedLandmark.position },
                layer: linkedLandmark.layer,
              }
            : null,
      };
    }

    // 4. Objective / Chapter Contextual Progression (strictly grounded in real world state)
    const objTarget = ctx.objectiveTarget ?? null;
    const objTitle = ctx.activeObjectiveTitle ?? ctx.chapterTitle;
    const targetSector = objTarget
      ? this.sectorBetween(ctx.playerPos, objTarget.position)
      : null;
    const targetDist = objTarget
      ? Math.round(this.dist2D(ctx.playerPos, objTarget.position))
      : null;
    const targetRangeBand =
      targetDist === null
        ? ''
        : targetDist < 30
          ? 'close range'
          : targetDist < 90
            ? 'medium range'
            : 'far across the basin';

    // Check if the objective target corresponds to an already-known landmark so we don't spoil unknown names at Level 1-2
    const matchingLandmark = objTarget
      ? ctx.landmarks.find((l) => l.id === objTarget.id)
      : undefined;
    const safeTargetName =
      matchingLandmark && matchingLandmark.state === 'UNKNOWN'
        ? matchingLandmark.surveyedLabel
        : objTarget?.label ?? 'the objective site';

    const obsText = this.buildObservationForChapter(ctx);
    const sugText = this.buildSuggestionForChapter(ctx, objTitle);
    const dirText =
      objTarget && targetSector
        ? objTarget.layer !== (ctx.isUnderground ? 'underground' : 'surface')
          ? `Your objective (${safeTargetName}) lies on the ${objTarget.layer} level near the ${targetSector} sector.`
          : `Horizon bearings place ${safeTargetName} toward the ${targetSector} sector (${targetRangeBand}).`
        : `Scan surrounding formations [X] and consult your Exploration Map [N] to trace surveyed sectors.`;
    const clearText =
      objTarget && targetSector
        ? `Objective: ${objTitle}. Head ${targetSector} (~${targetDist}m) toward ${objTarget.label}. You can activate temporary compass guidance if needed.`
        : `Current focus: ${objTitle}. Open Exploration Map [N] or scan nearby landmarks [X] to log your next clue.`;

    const texts: Record<HintEscalationLevel, string> = {
      1: obsText,
      2: sugText,
      3: dirText,
      4: clearText,
    };

    return {
      id: `hint_${topicKey}_l${level}`,
      level,
      levelLabel: HINT_LEVEL_LABELS[level],
      topic: 'OBJECTIVE',
      text: texts[level],
      canEscalateFurther,
      nextLevel,
      suggestedGuidanceTarget:
        level >= 3 && objTarget
          ? {
              id: objTarget.id,
              label:
                level === 4 || (matchingLandmark && matchingLandmark.state !== 'UNKNOWN')
                  ? objTarget.label
                  : safeTargetName,
              position: { ...objTarget.position },
              layer: objTarget.layer,
            }
          : null,
    };
  }

  private buildObservationForChapter(ctx: HintContextInput): string {
    if (!ctx.suitDiagnosticCompleted) {
      return 'Your descent capsule sits nearby in the snow drift, still running auxiliary diagnostic power.';
    }
    if (ctx.chapterId === 'ch1_alone_on_nova7') {
      return 'Debris from Aethelgard-IV and exposed mineral veins cut across the surrounding crash basin.';
    }
    if (ctx.chapterId === 'ch2_silent_outpost') {
      return ctx.outpostPowerRestored
        ? 'Outpost-04 interior buses are humming again, though the external comms array still carries static.'
        : 'Man-made structures break the northern ridge skyline, accompanied by faint 142.8 MHz bursts.';
    }
    if (ctx.chapterId === 'ch3_beneath_the_ice') {
      return ctx.isUnderground
        ? 'The sub-glacial corridors amplify low-frequency vibrations deeper into the ice.'
        : 'Outpost-04 holds a vertical drill shaft descending into the sub-glacial cavern below.';
    }
    if (ctx.chapterId === 'ch4_last_hope') {
      return 'Aethelgard-IV rests on the basin floor awaiting final fuel synthesis and flight diagnostics.';
    }
    return `Scanning the ${ctx.chapterTitle} sector for structural silhouettes and harmonic anomalies.`;
  }

  private buildSuggestionForChapter(
    ctx: HintContextInput,
    objectiveTitle: string
  ): string {
    if (!ctx.suitDiagnosticCompleted) {
      return 'Approach the Landing Pod and interact [F] to run initial suit diagnostics and establish a safe anchor.';
    }
    if (ctx.chapterId === 'ch1_alone_on_nova7') {
      return `Focus on "${objectiveTitle}": harvest surface Basalt and Aether Crystal deposits, inspect the downed hull, or use Scan [X] on nearby formations.`;
    }
    if (ctx.chapterId === 'ch2_silent_outpost') {
      if (!ctx.outpostPowerRestored) {
        return 'Explore the northern ridge toward Outpost-04 and look for the auxiliary power junction to wake the facility.';
      }
      if (!ctx.commsRepaired) {
        return 'Recover Helios-Four logs inside Outpost-04 and inspect the external Communications Array to trace the 142.8 MHz carrier.';
      }
      return 'Review the decoded transmission and check the Sector-B elevator shaft inside Outpost-04.';
    }
    if (ctx.chapterId === 'ch3_beneath_the_ice') {
      return ctx.isUnderground
        ? 'Follow stable catwalks through the sub-glacial chambers, scan the Deep Monitoring acoustic source, and locate the Archive Vault.'
        : 'Enter Outpost-04 and descend via the Sector-B elevator shaft to investigate beneath the ice.';
    }
    return `Work toward "${objectiveTitle}" using Cargo [E] for crafting, Research Scanner [X] for telemetry, and Map [N] to review surveyed ground.`;
  }

  private dist2D(a: Vec3, b: Vec3): number {
    return Math.hypot(b.x - a.x, b.z - a.z);
  }

  private sectorBetween(from: Vec3, to: Vec3): string {
    const rad = Math.atan2(to.x - from.x, -(to.z - from.z));
    const deg = ((rad * 180) / Math.PI + 360) % 360;
    return degreesToCompassSector(deg);
  }
}
