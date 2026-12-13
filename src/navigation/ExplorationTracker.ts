/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import {
  DiscoveryState,
  LandmarkLayer,
  LandmarkRecord,
  LandmarkRegistry,
  LandmarkStateTransition,
} from './LandmarkRegistry';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';

export interface ExplorationUpdateResult {
  newlySurveyedSectors: string[];
  transitions: LandmarkStateTransition[];
}

export interface ExplorationSnapshot {
  surveyedSurfaceSectors: string[];
  surveyedUndergroundSectors: string[];
  totalSurveyedSectors: number;
}

/**
 * Tracks real astronaut spatial exploration across surface and underground layers,
 * advancing terrain sectors and registered landmarks from UNKNOWN -> SURVEYED -> DISCOVERED -> INVESTIGATED.
 * Never fabricates discoveries outside real player position, scans, or gameplay interactions.
 */
export class HybridExplorationTracker {
  private readonly registry: LandmarkRegistry;
  private readonly config: NavigationConfig;
  private readonly surveyedSurfaceSectors = new Set<string>();
  private readonly surveyedUndergroundSectors = new Set<string>();

  constructor(
    registry: LandmarkRegistry,
    config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG
  ) {
    this.registry = registry;
    this.config = config;
  }

  public getSectorKey(x: number, z: number): string {
    const size = this.config.sectorSizeMeters;
    const sx = Math.floor(x / size);
    const sz = Math.floor(z / size);
    return `${sx},${sz}`;
  }

  public isSectorSurveyed(x: number, z: number, layer: LandmarkLayer): boolean {
    const key = this.getSectorKey(x, z);
    return layer === 'underground'
      ? this.surveyedUndergroundSectors.has(key)
      : this.surveyedSurfaceSectors.has(key);
  }

  public isSectorKeySurveyed(key: string, layer: LandmarkLayer): boolean {
    return layer === 'underground'
      ? this.surveyedUndergroundSectors.has(key)
      : this.surveyedSurfaceSectors.has(key);
  }

  /**
   * Evaluates real player movement to survey surrounding terrain sectors and update
   * nearby landmark discovery states (UNKNOWN -> SURVEYED -> DISCOVERED).
   * Respects layer separation so underground structures are never discovered from the surface.
   */
  public recordPlayerPosition(
    pos: Vec3,
    isUnderground: boolean,
    outResult?: ExplorationUpdateResult
  ): ExplorationUpdateResult {
    const result: ExplorationUpdateResult = outResult ?? {
      newlySurveyedSectors: [],
      transitions: [],
    };
    result.newlySurveyedSectors.length = 0;
    result.transitions.length = 0;

    const layer: LandmarkLayer = isUnderground ? 'underground' : 'surface';
    const sectorSet = isUnderground
      ? this.surveyedUndergroundSectors
      : this.surveyedSurfaceSectors;

    const size = this.config.sectorSizeMeters;
    const radius = isUnderground
      ? Math.min(20, this.config.surveyRadiusMeters)
      : this.config.surveyRadiusMeters;
    const cellRadius = Math.max(1, Math.ceil(radius / size));
    const centerSx = Math.floor(pos.x / size);
    const centerSz = Math.floor(pos.z / size);
    const radiusSq = radius * radius;

    for (let dz = -cellRadius; dz <= cellRadius; dz++) {
      for (let dx = -cellRadius; dx <= cellRadius; dx++) {
        const sx = centerSx + dx;
        const sz = centerSz + dz;
        const cellCenterX = (sx + 0.5) * size;
        const cellCenterZ = (sz + 0.5) * size;
        const ddx = cellCenterX - pos.x;
        const ddz = cellCenterZ - pos.z;
        if (ddx * ddx + ddz * ddz <= radiusSq) {
          const key = `${sx},${sz}`;
          if (!sectorSet.has(key)) {
            sectorSet.add(key);
            result.newlySurveyedSectors.push(key);
          }
        }
      }
    }

    const landmarks = this.registry.getAll();
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.layer !== layer) continue;

      const ddx = lm.position.x - pos.x;
      const ddz = lm.position.z - pos.z;
      const distSq = ddx * ddx + ddz * ddz;

      const discR = lm.discoveryRadius || this.config.defaultDiscoveryRadius;
      const survR = lm.surveyRadius || this.config.defaultSurveyedRadius;

      if (distSq <= discR * discR) {
        const t = this.registry.setDiscoveryState(lm.id, 'DISCOVERED');
        if (t) result.transitions.push(t);
      } else if (distSq <= survR * survR) {
        const t = this.registry.setDiscoveryState(lm.id, 'SURVEYED');
        if (t) result.transitions.push(t);
      }
    }

    return result;
  }

  /**
   * Marks a landmark as INVESTIGATED (or DISCOVERED) when the player actively scans,
   * repairs, powers, or collects evidence at that real location.
   */
  public recordLandmarkInvestigation(
    landmarkId: string,
    targetState: Extract<DiscoveryState, 'SURVEYED' | 'DISCOVERED' | 'INVESTIGATED'> = 'INVESTIGATED'
  ): LandmarkStateTransition | null {
    return this.registry.setDiscoveryState(landmarkId, targetState);
  }

  /**
   * Checks if a scan performed at `scanPos` investigates any nearby landmark on the active layer.
   */
  public recordScanNearPosition(
    scanPos: Vec3,
    isUnderground: boolean,
    explicitLandmarkId?: string
  ): LandmarkStateTransition[] {
    const transitions: LandmarkStateTransition[] = [];
    if (explicitLandmarkId && this.registry.has(explicitLandmarkId)) {
      const t = this.registry.setDiscoveryState(explicitLandmarkId, 'INVESTIGATED');
      if (t) transitions.push(t);
    }

    const layer: LandmarkLayer = isUnderground ? 'underground' : 'surface';
    const invRadius = this.config.defaultInvestigationRadius;
    const invRadiusSq = invRadius * invRadius;
    const landmarks = this.registry.getAll();
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.layer !== layer) continue;
      const ddx = lm.position.x - scanPos.x;
      const ddz = lm.position.z - scanPos.z;
      if (ddx * ddx + ddz * ddz <= invRadiusSq) {
        const t = this.registry.setDiscoveryState(lm.id, 'INVESTIGATED');
        if (t) transitions.push(t);
      }
    }
    return transitions;
  }

  /**
   * Finds the nearest visible (SURVEYED / DISCOVERED / INVESTIGATED) landmark on the given layer.
   */
  public findNearestVisibleLandmark(
    pos: Vec3,
    layer: LandmarkLayer,
    maxDistance = 120
  ): { landmark: LandmarkRecord; distance: number } | null {
    let best: LandmarkRecord | null = null;
    let bestDistSq = maxDistance * maxDistance;

    const landmarks = this.registry.getAll();
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.layer !== layer || lm.state === 'UNKNOWN') continue;
      const ddx = lm.position.x - pos.x;
      const ddz = lm.position.z - pos.z;
      const dSq = ddx * ddx + ddz * ddz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = lm;
      }
    }

    return best ? { landmark: best, distance: Math.sqrt(bestDistSq) } : null;
  }

  public getSurveyedSectors(layer: LandmarkLayer): string[] {
    return Array.from(
      layer === 'underground'
        ? this.surveyedUndergroundSectors
        : this.surveyedSurfaceSectors
    );
  }

  public restoreSurveyedSectors(
    surfaceSectors?: string[],
    undergroundSectors?: string[]
  ): void {
    this.surveyedSurfaceSectors.clear();
    this.surveyedUndergroundSectors.clear();
    if (surfaceSectors) {
      for (const k of surfaceSectors) this.surveyedSurfaceSectors.add(k);
    }
    if (undergroundSectors) {
      for (const k of undergroundSectors) this.surveyedUndergroundSectors.add(k);
    }
  }

  public getSnapshot(): ExplorationSnapshot {
    const surface = Array.from(this.surveyedSurfaceSectors);
    const underground = Array.from(this.surveyedUndergroundSectors);
    return {
      surveyedSurfaceSectors: surface,
      surveyedUndergroundSectors: underground,
      totalSurveyedSectors: surface.length + underground.length,
    };
  }

  public clear(): void {
    this.surveyedSurfaceSectors.clear();
    this.surveyedUndergroundSectors.clear();
  }
}
