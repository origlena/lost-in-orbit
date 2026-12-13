/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { LandmarkLayer } from './LandmarkRegistry';
import { NOVA7_LANDMARK_COORDS } from '../world/terrain/TerrainBiomeSystem';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';

export type SignalDirectionalCue =
  | 'none'
  | 'ahead'
  | 'left'
  | 'right'
  | 'behind'
  | 'below'
  | 'above'
  | 'strong_local';

export interface SignalSourceDefinition {
  id: string;
  label: string;
  frequencyMhz: number;
  position: Vec3;
  layer: LandmarkLayer;
  /** Maximum range (m) at which the scanner / suit receiver can detect the faint carrier */
  detectionRange: number;
  /** Range (m) within which player can triangulate and record the signal pattern */
  recordRange: number;
  /** Associated landmark id (if any) */
  landmarkId?: string;
  /** Environmental interference factor (0..0.6) */
  baseInterference: number;
  /** Whether the source is currently broadcasting */
  active: boolean;
  /** Short scientific description revealed once recorded */
  patternSummary: string;
}

export interface SignalReading {
  detected: boolean;
  sourceId: string | null;
  sourceLabel: string | null;
  frequencyMhz: number;
  /** 0..1 signal carrier strength */
  intensity: number;
  /** 0..1 harmonic lock stability */
  stability: number;
  /** 0..1 environmental interference (crystal static / terrain occlusion) */
  interference: number;
  /** Broad directional cue relative to player facing (never an instant GPS pin) */
  directionalCue: SignalDirectionalCue;
  /** Broad compass sector (e.g. "N", "NE") when signal is directional */
  compassSector: string | null;
  /** Approximate distance band label (never exact meters until locally confirmed) */
  rangeBand: 'none' | 'distant' | 'approaching' | 'close' | 'source';
  /** Whether this source's pattern has already been recorded via scanner */
  alreadyRecorded: boolean;
  /** Whether player is close enough to capture/record with ResearchScanner */
  canRecordNow: boolean;
}

export interface RecordedSignalPattern {
  sourceId: string;
  label: string;
  frequencyMhz: number;
  recordedAt: number;
  summary: string;
  position: Vec3;
  layer: LandmarkLayer;
  landmarkId?: string;
}

export interface SignalScanOutcome {
  recorded: boolean;
  alreadyRecorded: boolean;
  sourceId: string | null;
  pattern: RecordedSignalPattern | null;
  reading: SignalReading;
  message: string;
}

export function createCanonicalNova7SignalSources(): SignalSourceDefinition[] {
  return [
    {
      id: 'sig_outpost_04_relay',
      label: 'Outpost-04 Repeater Beacon',
      frequencyMhz: 142.8,
      position: {
        x: NOVA7_LANDMARK_COORDS.outpost04.x,
        y: 10,
        z: NOVA7_LANDMARK_COORDS.outpost04.z,
      },
      layer: 'surface',
      detectionRange: 115,
      recordRange: 20,
      landmarkId: 'outpost_04',
      baseInterference: 0.14,
      active: true,
      patternSummary:
        'Low-power repeating telemetry ping routed from Outpost-04 relay hardware on 142.8 MHz.',
    },
    {
      id: 'sig_142_8_primary',
      label: '142.8 MHz Harmonic Carrier',
      frequencyMhz: 142.8,
      position: {
        x: NOVA7_LANDMARK_COORDS.communicationArray.x,
        y: 12,
        z: NOVA7_LANDMARK_COORDS.communicationArray.z,
      },
      layer: 'surface',
      detectionRange: 145,
      recordRange: 22,
      landmarkId: 'communication_array',
      baseInterference: 0.18,
      active: true,
      patternSummary:
        'Structured harmonic pulse locked to the Communication Array ridge, echoing upward from beneath the ice shelf.',
    },
    {
      id: 'sig_ridge_harmonic',
      label: 'Western Ridge Echo',
      frequencyMhz: 142.6,
      position: {
        x: NOVA7_LANDMARK_COORDS.signalRidgeRelay.x,
        y: 14,
        z: NOVA7_LANDMARK_COORDS.signalRidgeRelay.z,
      },
      layer: 'surface',
      detectionRange: 92,
      recordRange: 20,
      landmarkId: 'signal_ridge_relay',
      baseInterference: 0.24,
      active: true,
      patternSummary:
        'Reflected harmonic sideband bouncing off the Signal Ridge repeater mast.',
    },
    {
      id: 'sig_crystal_resonance',
      label: 'Aether Crystal Resonance',
      frequencyMhz: 138.4,
      position: {
        x: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.x,
        y: 9,
        z: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.z,
      },
      layer: 'surface',
      detectionRange: 85,
      recordRange: 22,
      landmarkId: 'crystal_fields',
      baseInterference: 0.32,
      active: true,
      patternSummary:
        'Natural piezoelectric interference emitted by dense Aether Crystal spires in the eastern basin.',
    },
    {
      id: 'sig_142_8_subglacial_core',
      label: 'Sub-Glacial 142.8 MHz Origin',
      frequencyMhz: 142.8,
      position: {
        x: 9.75,
        y: -18,
        z: -153,
      },
      layer: 'underground',
      detectionRange: 95,
      recordRange: 20,
      landmarkId: 'subglacial_monitoring_chamber',
      baseInterference: 0.1,
      active: true,
      patternSummary:
        'Primary encrypted 142.8 MHz harmonic transmission rising from beneath the Deep Monitoring Chamber.',
    },
  ];
}

const COMPASS_SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function degreesToCompassSector(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_SECTORS[idx];
}

/**
 * Fictional sci-fi signal navigation & investigation system for NOVA-7.
 * Evaluates live signal strength, stability, interference, and broad directional cues
 * relative to astronaut position and orientation — without giving instant GPS spoilers.
 */
export class SignalNavigationSystem {
  private readonly sources = new Map<string, SignalSourceDefinition>();
  private readonly recordedPatterns = new Map<string, RecordedSignalPattern>();
  private readonly config: NavigationConfig;
  private lastReading: SignalReading;

  constructor(
    initialSources?: SignalSourceDefinition[],
    config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG
  ) {
    this.config = config;
    this.lastReading = this.createEmptyReading();
    if (initialSources) {
      for (const src of initialSources) {
        this.registerSource(src);
      }
    }
  }

  public registerSource(def: SignalSourceDefinition): boolean {
    if (!def.id || this.sources.has(def.id)) return false;
    this.sources.set(def.id, { ...def, position: { ...def.position } });
    return true;
  }

  public unregisterSource(id: string): boolean {
    return this.sources.delete(id);
  }

  public setSourceActive(id: string, active: boolean): boolean {
    const src = this.sources.get(id);
    if (!src) return false;
    src.active = active;
    return true;
  }

  public updateSourcePosition(id: string, position: Vec3): boolean {
    const src = this.sources.get(id);
    if (!src) return false;
    src.position.x = position.x;
    src.position.y = position.y;
    src.position.z = position.z;
    return true;
  }

  public getSources(): SignalSourceDefinition[] {
    return Array.from(this.sources.values());
  }

  public getRecordedPatterns(): RecordedSignalPattern[] {
    return Array.from(this.recordedPatterns.values());
  }

  public getRecordedSignalIds(): string[] {
    return Array.from(this.recordedPatterns.keys());
  }

  public isSignalRecorded(sourceId: string): boolean {
    return this.recordedPatterns.has(sourceId);
  }

  public restoreRecordedSignalIds(ids?: string[]): void {
    this.recordedPatterns.clear();
    if (!ids || !Array.isArray(ids)) return;
    for (const id of ids) {
      const src = this.sources.get(id);
      if (src) {
        this.recordedPatterns.set(id, {
          sourceId: src.id,
          label: src.label,
          frequencyMhz: src.frequencyMhz,
          recordedAt: Date.now(),
          summary: src.patternSummary,
          position: { ...src.position },
          layer: src.layer,
          landmarkId: src.landmarkId,
        });
      }
    }
  }

  public getLastReading(): SignalReading {
    return this.lastReading;
  }

  /**
   * Evaluates live signal reception at the astronaut's position and facing yaw.
   * Zero-allocation hot path when writing into the internal cached reading object.
   */
  public evaluate(
    playerPos: Vec3,
    playerYaw: number,
    isUnderground: boolean,
    timeSec = 0
  ): SignalReading {
    const activeLayer: LandmarkLayer = isUnderground ? 'underground' : 'surface';
    let bestSrc: SignalSourceDefinition | null = null;
    let bestIntensity = 0;
    let bestDist = Infinity;

    for (const src of this.sources.values()) {
      if (!src.active) continue;
      // Cross-layer attenuation: underground 142.8 MHz leaks only faintly to surface right above it
      const sameLayer = src.layer === activeLayer;
      const dx = src.position.x - playerPos.x;
      const dz = src.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz);

      const effectiveRange = sameLayer ? src.detectionRange : src.detectionRange * 0.35;
      if (dist > effectiveRange) continue;

      const normalizedDist = Math.max(0, 1 - dist / effectiveRange);
      // Non-linear propagation curve so approaching produces perceptible signal growth
      let intensity = Math.pow(normalizedDist, 1.35);
      if (!sameLayer) intensity *= 0.45;
      // Prefer unrecorded primary signals slightly when intensities tie
      const priorityBoost = this.recordedPatterns.has(src.id) ? 0.92 : 1.0;

      if (intensity * priorityBoost > bestIntensity) {
        bestIntensity = intensity * priorityBoost;
        bestSrc = src;
        bestDist = dist;
      }
    }

    if (!bestSrc || bestIntensity < 0.04) {
      this.lastReading = this.createEmptyReading();
      return this.lastReading;
    }

    const dx = bestSrc.position.x - playerPos.x;
    const dz = bestSrc.position.z - playerPos.z;
    // World bearing: 0° = North (-Z), 90° = East (+X), 180° = South (+Z), 270° = West (-X)
    const targetRad = Math.atan2(dx, -dz);
    const targetDeg = ((targetRad * 180) / Math.PI + 360) % 360;
    // Player heading convention matching NavigationGuidanceSystem: headingDeg = (-yaw * 180 / PI) mod 360
    const headingDeg = (((-playerYaw * 180) / Math.PI) % 360 + 360) % 360;

    let relDeg = ((targetDeg - headingDeg + 540) % 360) - 180;
    const facingAlignment = Math.cos((relDeg * Math.PI) / 180); // +1 ahead, -1 behind

    const sameLayer = bestSrc.layer === activeLayer;
    // Directional gain gives real tactile feedback when sweeping the scanner across the horizon
    const directionalFactor = sameLayer ? 0.78 + 0.22 * ((facingAlignment + 1) * 0.5) : 0.75;
    const clampedIntensity = Math.min(1, Math.max(0.05, bestIntensity * directionalFactor));

    // Gentle deterministic atmospheric scintillation (no Math.random jitter)
    const wave = 0.03 * Math.sin(timeSec * 1.9 + bestSrc.frequencyMhz);
    const interference = Math.min(
      0.95,
      Math.max(
        0.04,
        bestSrc.baseInterference + (1 - clampedIntensity) * 0.42 + (sameLayer ? 0 : 0.25) + wave
      )
    );
    const stability = Math.min(1, Math.max(0.08, 1 - interference * 0.85));

    let directionalCue: SignalDirectionalCue = 'none';
    if (!sameLayer) {
      directionalCue = bestSrc.layer === 'underground' ? 'below' : 'above';
    } else if (bestDist <= bestSrc.recordRange) {
      directionalCue = 'strong_local';
    } else if (Math.abs(relDeg) <= 32) {
      directionalCue = 'ahead';
    } else if (Math.abs(relDeg) >= 148) {
      directionalCue = 'behind';
    } else if (relDeg > 0) {
      directionalCue = 'right';
    } else {
      directionalCue = 'left';
    }

    let rangeBand: SignalReading['rangeBand'] = 'distant';
    if (bestDist <= bestSrc.recordRange && sameLayer) {
      rangeBand = 'source';
    } else if (clampedIntensity >= 0.65) {
      rangeBand = 'close';
    } else if (clampedIntensity >= 0.32) {
      rangeBand = 'approaching';
    }

    const alreadyRecorded = this.recordedPatterns.has(bestSrc.id);
    const canRecordNow = sameLayer && bestDist <= bestSrc.recordRange;

    this.lastReading = {
      detected: true,
      sourceId: bestSrc.id,
      sourceLabel: alreadyRecorded || canRecordNow ? bestSrc.label : `${bestSrc.frequencyMhz.toFixed(1)} MHz Signal`,
      frequencyMhz: bestSrc.frequencyMhz,
      intensity: Number(clampedIntensity.toFixed(3)),
      stability: Number(stability.toFixed(3)),
      interference: Number(interference.toFixed(3)),
      directionalCue,
      compassSector: sameLayer ? degreesToCompassSector(targetDeg) : null,
      rangeBand,
      alreadyRecorded,
      canRecordNow,
    };

    return this.lastReading;
  }

  /**
   * Invoked when the player triggers the ResearchScanner.
   * If close to an active signal source, records its frequency signature and returns a confirmation.
   */
  public recordSignalScan(
    playerPos: Vec3,
    playerYaw: number,
    isUnderground: boolean
  ): SignalScanOutcome {
    const reading = this.evaluate(playerPos, playerYaw, isUnderground);
    if (!reading.detected || !reading.sourceId) {
      return {
        recorded: false,
        alreadyRecorded: false,
        sourceId: null,
        pattern: null,
        reading,
        message: 'No anomalous harmonic carrier detected in current sector.',
      };
    }

    const src = this.sources.get(reading.sourceId);
    if (!src) {
      return {
        recorded: false,
        alreadyRecorded: false,
        sourceId: null,
        pattern: null,
        reading,
        message: 'Signal carrier lost during scan.',
      };
    }

    if (!reading.canRecordNow) {
      const cueText =
        reading.directionalCue === 'below'
          ? 'beneath the glacial floor'
          : reading.directionalCue === 'above'
            ? 'above on the surface'
            : reading.compassSector
              ? `toward the ${reading.compassSector} sector`
              : 'nearby';
      return {
        recorded: false,
        alreadyRecorded: reading.alreadyRecorded,
        sourceId: src.id,
        pattern: null,
        reading,
        message: `${src.frequencyMhz.toFixed(1)} MHz carrier detected (${Math.round(
          reading.intensity * 100
        )}% strength) ${cueText}. Move closer to isolate pattern.`,
      };
    }

    if (this.recordedPatterns.has(src.id)) {
      const existing = this.recordedPatterns.get(src.id)!;
      return {
        recorded: false,
        alreadyRecorded: true,
        sourceId: src.id,
        pattern: existing,
        reading,
        message: `Signal confirmed: ${src.label} (${src.frequencyMhz.toFixed(1)} MHz) already logged.`,
      };
    }

    const pattern: RecordedSignalPattern = {
      sourceId: src.id,
      label: src.label,
      frequencyMhz: src.frequencyMhz,
      recordedAt: Date.now(),
      summary: src.patternSummary,
      position: { ...src.position },
      layer: src.layer,
      landmarkId: src.landmarkId,
    };
    this.recordedPatterns.set(src.id, pattern);
    // Refresh reading so alreadyRecorded reflects the capture immediately
    const updatedReading = this.evaluate(playerPos, playerYaw, isUnderground);

    return {
      recorded: true,
      alreadyRecorded: false,
      sourceId: src.id,
      pattern,
      reading: updatedReading,
      message: `Signal pattern logged: ${src.label} (${src.frequencyMhz.toFixed(1)} MHz).`,
    };
  }

  private createEmptyReading(): SignalReading {
    return {
      detected: false,
      sourceId: null,
      sourceLabel: null,
      frequencyMhz: this.config.primarySignalFrequencyMhz,
      intensity: 0,
      stability: 0,
      interference: 0,
      directionalCue: 'none',
      compassSector: null,
      rangeBand: 'none',
      alreadyRecorded: false,
      canRecordNow: false,
    };
  }

  public clear(): void {
    this.recordedPatterns.clear();
    this.lastReading = this.createEmptyReading();
  }
}
