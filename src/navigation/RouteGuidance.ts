/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { LandmarkLayer } from './LandmarkRegistry';
import { TerrainElevationSampler } from './DiscoveryMap';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';
import { getNavigationModeCapabilities, NavigationMode } from './NavigationMode';
import { degreesToCompassSector } from './SignalNavigationSystem';

export type GuidanceKind =
  | 'directional_hint'
  | 'general_direction'
  | 'temporary_waypoint'
  | 'safe_surface_hint';

export interface ActiveGuidance {
  id: string;
  targetId: string;
  targetLabel: string;
  kind: GuidanceKind;
  targetPosition: Vec3;
  /** Optional intermediate safe point when terrain ahead has a steep cliff/wall */
  safeDetourPosition: Vec3 | null;
  layer: LandmarkLayer;
  /** Associated objective id so completing the objective automatically clears this guidance */
  associatedObjectiveId: string | null;
  /** Whether guidance was explicitly requested by the player (temporary) or auto-assisted */
  isTemporary: boolean;
  /** Seconds remaining before temporary guidance gently clears (null = until arrival/clear) */
  remainingSeconds: number | null;
  /** Current computed bearing in degrees (0 = North, 90 = East) */
  bearingDegrees: number;
  /** Relative angle to player facing (-180..+180) */
  relativeAngleDegrees: number;
  /** Compass sector string ("N", "NE", etc.) */
  compassSector: string;
  /** Horizontal distance in meters */
  distanceMeters: number;
  /** Whether target is on the same elevation layer */
  isSameLayer: boolean;
  /** Honest human-readable guidance status (never claims impossible pathing) */
  advisoryText: string;
  /** True if direct terrain line had a steep obstruction and was redirected or downgraded */
  terrainObstructed: boolean;
}

export interface RequestGuidanceParams {
  targetId: string;
  targetLabel: string;
  targetPosition: Vec3;
  layer: LandmarkLayer;
  kind?: GuidanceKind;
  associatedObjectiveId?: string | null;
  playerPosition: Vec3;
  playerYaw: number;
  isUnderground: boolean;
  mode: NavigationMode;
  isTemporary?: boolean;
}

/**
 * Optional, respectful Route & Directional Guidance engine.
 * - Never activates permanent arrows in Hybrid or Immersive mode.
 * - Samples real terrain elevation to avoid directing the player straight into vertical cliffs.
 * - Falls back honestly to general directional cues when terrain is obstructed or across layers.
 * - Clears automatically upon arrival, timeout, or objective completion.
 */
export class RouteGuidance {
  private readonly config: NavigationConfig;
  private elevationSampler: TerrainElevationSampler | null = null;
  private active: ActiveGuidance | null = null;
  private lastObjectiveId: string | null = null;
  private counter = 0;

  constructor(config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG) {
    this.config = config;
  }

  public setElevationSampler(sampler: TerrainElevationSampler | null): void {
    this.elevationSampler = sampler;
  }

  public getActiveGuidance(): ActiveGuidance | null {
    return this.active;
  }

  public clearGuidance(): void {
    this.active = null;
  }

  /**
   * Automatically clears active guidance when the tracked objective completes or changes.
   */
  public notifyObjectiveChanged(currentObjectiveId: string | null): boolean {
    const previous = this.lastObjectiveId;
    this.lastObjectiveId = currentObjectiveId;
    if (!this.active) return false;

    if (
      this.active.associatedObjectiveId &&
      currentObjectiveId !== this.active.associatedObjectiveId
    ) {
      this.active = null;
      return true;
    }

    if (
      previous &&
      currentObjectiveId &&
      previous !== currentObjectiveId &&
      this.active.isTemporary &&
      this.active.associatedObjectiveId === previous
    ) {
      this.active = null;
      return true;
    }

    return false;
  }

  /**
   * Requests temporary or assisted guidance toward a real world coordinate.
   * Respects NavigationMode: rejected in `immersive` mode.
   */
  public requestGuidance(params: RequestGuidanceParams): ActiveGuidance | null {
    const caps = getNavigationModeCapabilities(params.mode);
    if (!caps.allowTemporaryGuidance && !caps.autoShowObjectiveDirection) {
      return null;
    }

    const isTemporary = params.isTemporary ?? params.mode !== 'assisted';
    const requestedKind: GuidanceKind = params.kind ?? 'temporary_waypoint';

    const evaluation = this.evaluateTerrainAndBearing(
      params.playerPosition,
      params.playerYaw,
      params.targetPosition,
      params.layer,
      params.isUnderground,
      requestedKind
    );

    this.counter++;
    this.active = {
      id: `guide_${this.counter}`,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      kind: evaluation.effectiveKind,
      targetPosition: { ...params.targetPosition },
      safeDetourPosition: evaluation.safeDetourPosition,
      layer: params.layer,
      associatedObjectiveId: params.associatedObjectiveId ?? null,
      isTemporary,
      remainingSeconds: isTemporary
        ? this.config.temporaryGuidanceMaxDurationSec
        : null,
      bearingDegrees: evaluation.bearingDegrees,
      relativeAngleDegrees: evaluation.relativeAngleDegrees,
      compassSector: evaluation.compassSector,
      distanceMeters: evaluation.distanceMeters,
      isSameLayer: evaluation.isSameLayer,
      advisoryText: evaluation.advisoryText,
      terrainObstructed: evaluation.terrainObstructed,
    };

    return this.active;
  }

  /**
   * Updates active guidance distance, bearing, arrival auto-clear, and timeout.
   * Returns true if guidance cleared during this tick.
   */
  public update(
    dt: number,
    playerPos: Vec3,
    playerYaw: number,
    isUnderground: boolean,
    mode: NavigationMode
  ): { cleared: boolean; reason: 'arrived' | 'expired' | 'mode_disabled' | null } {
    if (!this.active) {
      return { cleared: false, reason: null };
    }

    const caps = getNavigationModeCapabilities(mode);
    if (!caps.allowTemporaryGuidance && !caps.autoShowObjectiveDirection) {
      this.active = null;
      return { cleared: true, reason: 'mode_disabled' };
    }

    const evaluation = this.evaluateTerrainAndBearing(
      playerPos,
      playerYaw,
      this.active.targetPosition,
      this.active.layer,
      isUnderground,
      this.active.kind
    );

    this.active.bearingDegrees = evaluation.bearingDegrees;
    this.active.relativeAngleDegrees = evaluation.relativeAngleDegrees;
    this.active.compassSector = evaluation.compassSector;
    this.active.distanceMeters = evaluation.distanceMeters;
    this.active.isSameLayer = evaluation.isSameLayer;
    this.active.safeDetourPosition = evaluation.safeDetourPosition;
    this.active.terrainObstructed = evaluation.terrainObstructed;
    this.active.advisoryText = evaluation.advisoryText;

    // Auto-clear upon arrival when on the same layer
    if (
      this.active.isTemporary &&
      caps.autoClearTemporaryGuidance &&
      evaluation.isSameLayer &&
      evaluation.distanceMeters <= this.config.temporaryGuidanceArrivalRadius
    ) {
      this.active = null;
      return { cleared: true, reason: 'arrived' };
    }

    if (this.active.isTemporary && this.active.remainingSeconds !== null) {
      this.active.remainingSeconds = Math.max(0, this.active.remainingSeconds - dt);
      if (this.active.remainingSeconds <= 0) {
        this.active = null;
        return { cleared: true, reason: 'expired' };
      }
    }

    return { cleared: false, reason: null };
  }

  private evaluateTerrainAndBearing(
    playerPos: Vec3,
    playerYaw: number,
    targetPos: Vec3,
    targetLayer: LandmarkLayer,
    isUnderground: boolean,
    requestedKind: GuidanceKind
  ): {
    effectiveKind: GuidanceKind;
    bearingDegrees: number;
    relativeAngleDegrees: number;
    compassSector: string;
    distanceMeters: number;
    isSameLayer: boolean;
    safeDetourPosition: Vec3 | null;
    terrainObstructed: boolean;
    advisoryText: string;
  } {
    const playerLayer: LandmarkLayer = isUnderground ? 'underground' : 'surface';
    const isSameLayer = playerLayer === targetLayer;

    const dx = targetPos.x - playerPos.x;
    const dz = targetPos.z - playerPos.z;
    const distanceMeters = Math.round(Math.hypot(dx, dz));

    let steerX = targetPos.x;
    let steerZ = targetPos.z;
    let safeDetourPosition: Vec3 | null = null;
    let terrainObstructed = false;
    let effectiveKind = requestedKind;

    // Surface slope check: never direct the player blindly over vertical cliffs or walls
    if (isSameLayer && playerLayer === 'surface' && this.elevationSampler && distanceMeters > 10) {
      const directSteep = this.isLineSteeplyObstructed(playerPos.x, playerPos.z, targetPos.x, targetPos.z);
      if (directSteep) {
        terrainObstructed = true;
        const detour = this.findGentlerLateralDetour(playerPos.x, playerPos.z, targetPos.x, targetPos.z);
        if (detour) {
          safeDetourPosition = detour;
          steerX = detour.x;
          steerZ = detour.z;
          effectiveKind = 'safe_surface_hint';
        } else {
          // Honest fallback: cannot confirm walkable direct path, provide general direction only
          effectiveKind = 'general_direction';
        }
      }
    } else if (!isSameLayer) {
      // Cross-layer: never route through solid rock/ice roof; provide vertical layer guidance
      terrainObstructed = true;
      effectiveKind = 'general_direction';
    }

    const sdx = steerX - playerPos.x;
    const sdz = steerZ - playerPos.z;
    const bearingRad = Math.atan2(sdx, -sdz);
    const bearingDegrees = Math.round(((bearingRad * 180) / Math.PI + 360) % 360);
    const headingDeg = (((-playerYaw * 180) / Math.PI) % 360 + 360) % 360;
    const relativeAngleDegrees = Math.round(((bearingDegrees - headingDeg + 540) % 360) - 180);
    const compassSector = degreesToCompassSector(bearingDegrees);

    let advisoryText: string;
    if (!isSameLayer) {
      advisoryText =
        targetLayer === 'underground'
          ? `Sub-glacial target below (${compassSector} sector) — locate Sector-B elevator access.`
          : `Surface target above (${compassSector} sector) — return via Sector-B elevator.`;
    } else if (safeDetourPosition) {
      advisoryText = `Steep ridge ahead — bear ${compassSector} along safer terrain (${distanceMeters}m to target).`;
    } else if (terrainObstructed) {
      advisoryText = `Rough terrain between you and target — general bearing ${compassSector} (~${distanceMeters}m).`;
    } else if (effectiveKind === 'directional_hint' || effectiveKind === 'general_direction') {
      const rangeWord =
        distanceMeters < 35 ? 'nearby' : distanceMeters < 95 ? 'mid-range' : 'distant';
      advisoryText = `General bearing ${compassSector} (${rangeWord}).`;
    } else {
      advisoryText = `Bearing ${compassSector} · ${distanceMeters}m`;
    }

    return {
      effectiveKind,
      bearingDegrees,
      relativeAngleDegrees,
      compassSector,
      distanceMeters,
      isSameLayer,
      safeDetourPosition,
      terrainObstructed,
      advisoryText,
    };
  }

  private isLineSteeplyObstructed(
    x0: number,
    z0: number,
    x1: number,
    z1: number
  ): boolean {
    if (!this.elevationSampler) return false;
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.min(8, Math.max(3, Math.floor(dist / 10)));
    const stepLen = dist / steps;
    let prev = this.elevationSampler(x0, z0);
    if (!prev) return false;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sz = z0 + (z1 - z0) * t;
      const cur = this.elevationSampler(sx, sz);
      if (!cur) return true;
      const slope = Math.abs(cur.height - prev.height) / Math.max(1, stepLen);
      if (slope > this.config.maxSafeRouteSlope) {
        return true;
      }
      prev = cur;
    }
    return false;
  }

  private findGentlerLateralDetour(
    x0: number,
    z0: number,
    x1: number,
    z1: number
  ): Vec3 | null {
    if (!this.elevationSampler) return null;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 12) return null;

    const nx = dx / dist;
    const nz = dz / dist;
    const px = -nz;
    const pz = nx;
    const probeDist = Math.min(28, dist * 0.5);
    const offsets = [16, -16, 28, -28];

    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      const cx = x0 + nx * probeDist + px * off;
      const cz = z0 + nz * probeDist + pz * off;
      if (!this.isLineSteeplyObstructed(x0, z0, cx, cz)) {
        const s = this.elevationSampler(cx, cz);
        if (s) {
          return { x: cx, y: s.height, z: cz };
        }
      }
    }
    return null;
  }
}
