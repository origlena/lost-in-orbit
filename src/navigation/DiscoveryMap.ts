/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import {
  DiscoveryState,
  LandmarkCategory,
  LandmarkLayer,
  LandmarkRecord,
  LandmarkRegistry,
} from './LandmarkRegistry';
import { HybridExplorationTracker } from './ExplorationTracker';
import { DEFAULT_NAVIGATION_CONFIG, NavigationConfig } from './NavigationConfig';

export type MapFilterCategory =
  | 'landmarks'
  | 'research_facilities'
  | 'signal_anomalies'
  | 'creature_observations'
  | 'survival_resources'
  | 'story_discoveries'
  | 'player_markers';

export const ALL_MAP_FILTER_CATEGORIES: readonly MapFilterCategory[] = [
  'landmarks',
  'research_facilities',
  'signal_anomalies',
  'creature_observations',
  'survival_resources',
  'story_discoveries',
  'player_markers',
] as const;

export type MapFilterState = Record<MapFilterCategory, boolean>;

export function createDefaultMapFilters(): MapFilterState {
  return {
    landmarks: true,
    research_facilities: true,
    signal_anomalies: true,
    creature_observations: true,
    survival_resources: true,
    story_discoveries: true,
    player_markers: true,
  };
}

export interface PlayerMapMarker {
  id: string;
  label: string;
  position: Vec3;
  layer: LandmarkLayer;
  createdAt: number;
}

export interface MapObservationPin {
  id: string;
  label: string;
  filterCategory: Exclude<MapFilterCategory, 'player_markers'>;
  position: Vec3;
  layer: LandmarkLayer;
  subtitle?: string;
}

export interface SurveyedTerrainCell {
  key: string;
  sectorX: number;
  sectorZ: number;
  worldX: number;
  worldZ: number;
  size: number;
  elevation: number;
  biome: string;
}

export interface MapDisplayMarker {
  id: string;
  label: string;
  subtitle?: string;
  filterCategory: MapFilterCategory;
  landmarkCategory?: LandmarkCategory;
  discoveryState?: DiscoveryState;
  position: Vec3;
  layer: LandmarkLayer;
  isPlayerMarker: boolean;
  isActiveGuidanceTarget: boolean;
}

export interface MapViewportState {
  centerX: number;
  centerZ: number;
  zoom: number;
}

export type TerrainElevationSampler = (
  x: number,
  z: number
) => { height: number; biome?: string } | null;

export interface DiscoveryMapSnapshot {
  layer: LandmarkLayer;
  filters: MapFilterState;
  markers: MapDisplayMarker[];
  surveyedCells: SurveyedTerrainCell[];
  playerMarkers: PlayerMapMarker[];
  counts: {
    surveyedSectors: number;
    visibleLandmarks: number;
    discoveredLandmarks: number;
    investigatedLandmarks: number;
    totalLandmarksOnLayer: number;
  };
}

export function landmarkCategoryToMapFilter(
  category: LandmarkCategory
): Exclude<MapFilterCategory, 'player_markers'> {
  switch (category) {
    case 'research_building':
    case 'comm_antenna':
    case 'subglacial_structure':
      return 'research_facilities';
    case 'environmental_anomaly':
      return 'signal_anomalies';
    case 'crystal_formation':
      return 'survival_resources';
    case 'wreckage':
      return 'story_discoveries';
    case 'terrain_formation':
    case 'cliff_ridge':
    case 'cave_entrance':
    default:
      return 'landmarks';
  }
}

/**
 * Discovery-driven Exploration Map data manager.
 * Guarantees:
 * - Single shared world coordinate system.
 * - Strict fog-of-war: UNKNOWN landmarks and unsurveyed terrain are NEVER included.
 * - Real terrain elevation sampling cached per surveyed sector.
 * - 7 independent filter categories and persistent custom player markers.
 */
export class DiscoveryMap {
  private readonly registry: LandmarkRegistry;
  private readonly exploration: HybridExplorationTracker;
  private readonly config: NavigationConfig;
  private readonly filters: MapFilterState = createDefaultMapFilters();
  private readonly playerMarkers: PlayerMapMarker[] = [];
  private readonly dynamicObservations = new Map<string, MapObservationPin>();
  private readonly terrainCellCache = new Map<string, SurveyedTerrainCell>();
  private elevationSampler: TerrainElevationSampler | null = null;
  private markerCounter = 0;

  constructor(
    registry: LandmarkRegistry,
    exploration: HybridExplorationTracker,
    config: NavigationConfig = DEFAULT_NAVIGATION_CONFIG
  ) {
    this.registry = registry;
    this.exploration = exploration;
    this.config = config;
  }

  public setElevationSampler(sampler: TerrainElevationSampler | null): void {
    this.elevationSampler = sampler;
    this.terrainCellCache.clear();
  }

  public getFilters(): MapFilterState {
    return { ...this.filters };
  }

  public setFilter(category: MapFilterCategory, enabled: boolean): MapFilterState {
    this.filters[category] = enabled;
    return this.getFilters();
  }

  public toggleFilter(category: MapFilterCategory): MapFilterState {
    this.filters[category] = !this.filters[category];
    return this.getFilters();
  }

  public resetFilters(): MapFilterState {
    const defaults = createDefaultMapFilters();
    for (const k of ALL_MAP_FILTER_CATEGORIES) {
      this.filters[k] = defaults[k];
    }
    return this.getFilters();
  }

  /**
   * Registers a real discovered observation (creature scan, resource node, recorded signal, story log).
   */
  public recordObservationPin(pin: MapObservationPin): void {
    this.dynamicObservations.set(pin.id, {
      ...pin,
      position: { ...pin.position },
    });
  }

  public removeObservationPin(id: string): boolean {
    return this.dynamicObservations.delete(id);
  }

  public addPlayerMarker(
    label: string,
    position: Vec3,
    layer: LandmarkLayer = 'surface'
  ): PlayerMapMarker | null {
    if (this.playerMarkers.length >= this.config.maxPlayerMarkers) {
      return null;
    }
    this.markerCounter++;
    const cleanLabel = label.trim() || `Field Marker ${this.markerCounter}`;
    const marker: PlayerMapMarker = {
      id: `pm_${Date.now().toString(36)}_${this.markerCounter}`,
      label: cleanLabel.slice(0, 32),
      position: { x: position.x, y: position.y, z: position.z },
      layer,
      createdAt: Date.now(),
    };
    this.playerMarkers.push(marker);
    return marker;
  }

  public removePlayerMarker(id: string): boolean {
    const idx = this.playerMarkers.findIndex((m) => m.id === id);
    if (idx === -1) return false;
    this.playerMarkers.splice(idx, 1);
    return true;
  }

  public renamePlayerMarker(id: string, label: string): boolean {
    const marker = this.playerMarkers.find((m) => m.id === id);
    if (!marker) return false;
    const trimmed = label.trim();
    if (!trimmed) return false;
    marker.label = trimmed.slice(0, 32);
    return true;
  }

  public getPlayerMarkers(layer?: LandmarkLayer): PlayerMapMarker[] {
    if (!layer) return this.playerMarkers.map((m) => ({ ...m, position: { ...m.position } }));
    return this.playerMarkers
      .filter((m) => m.layer === layer)
      .map((m) => ({ ...m, position: { ...m.position } }));
  }

  public restorePlayerMarkers(markers?: PlayerMapMarker[]): void {
    this.playerMarkers.length = 0;
    if (!markers || !Array.isArray(markers)) return;
    for (const m of markers) {
      if (
        m &&
        typeof m.id === 'string' &&
        typeof m.label === 'string' &&
        m.position &&
        Number.isFinite(m.position.x) &&
        Number.isFinite(m.position.z)
      ) {
        this.playerMarkers.push({
          id: m.id,
          label: m.label.slice(0, 32),
          position: {
            x: m.position.x,
            y: Number.isFinite(m.position.y) ? m.position.y : 0,
            z: m.position.z,
          },
          layer: m.layer === 'underground' ? 'underground' : 'surface',
          createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
        });
      }
      if (this.playerMarkers.length >= this.config.maxPlayerMarkers) break;
    }
  }

  /**
   * Builds the current discovery map snapshot for a specific layer.
   * Strictly omits UNKNOWN landmarks and unsurveyed terrain sectors.
   */
  public buildSnapshot(
    layer: LandmarkLayer,
    activeGuidanceTargetId: string | null = null
  ): DiscoveryMapSnapshot {
    const markers: MapDisplayMarker[] = [];
    const layerLandmarks = this.registry.getByLayer(layer);
    let visibleLandmarks = 0;
    let discoveredLandmarks = 0;
    let investigatedLandmarks = 0;

    for (let i = 0; i < layerLandmarks.length; i++) {
      const lm: LandmarkRecord = layerLandmarks[i];
      if (lm.state === 'UNKNOWN') continue;

      visibleLandmarks++;
      if (lm.state === 'DISCOVERED' || lm.state === 'INVESTIGATED') {
        discoveredLandmarks++;
      }
      if (lm.state === 'INVESTIGATED') {
        investigatedLandmarks++;
      }

      const filterCat = landmarkCategoryToMapFilter(lm.category);
      const passesFilter =
        this.filters[filterCat] ||
        (filterCat !== 'landmarks' && this.filters.landmarks && lm.category === 'cliff_ridge');

      if (!passesFilter) continue;

      markers.push({
        id: lm.id,
        label: lm.state === 'SURVEYED' ? lm.surveyedLabel : lm.name,
        subtitle:
          lm.state === 'SURVEYED'
            ? 'Surveyed silhouette — approach to confirm'
            : lm.description,
        filterCategory: filterCat,
        landmarkCategory: lm.category,
        discoveryState: lm.state,
        position: { ...lm.position },
        layer: lm.layer,
        isPlayerMarker: false,
        isActiveGuidanceTarget: activeGuidanceTargetId === lm.id,
      });
    }

    for (const pin of this.dynamicObservations.values()) {
      if (pin.layer !== layer) continue;
      if (!this.filters[pin.filterCategory]) continue;
      markers.push({
        id: pin.id,
        label: pin.label,
        subtitle: pin.subtitle,
        filterCategory: pin.filterCategory,
        position: { ...pin.position },
        layer: pin.layer,
        isPlayerMarker: false,
        isActiveGuidanceTarget: activeGuidanceTargetId === pin.id,
      });
    }

    if (this.filters.player_markers) {
      for (let i = 0; i < this.playerMarkers.length; i++) {
        const pm = this.playerMarkers[i];
        if (pm.layer !== layer) continue;
        markers.push({
          id: pm.id,
          label: pm.label,
          subtitle: 'Custom Astronaut Marker',
          filterCategory: 'player_markers',
          position: { ...pm.position },
          layer: pm.layer,
          isPlayerMarker: true,
          isActiveGuidanceTarget: activeGuidanceTargetId === pm.id,
        });
      }
    }

    const surveyedKeys = this.exploration.getSurveyedSectors(layer);
    const surveyedCells: SurveyedTerrainCell[] = [];
    const sectorSize = this.config.sectorSizeMeters;

    for (let i = 0; i < surveyedKeys.length; i++) {
      const key = surveyedKeys[i];
      const cacheKey = `${layer}:${key}`;
      let cell = this.terrainCellCache.get(cacheKey);
      if (!cell) {
        const [sxStr, szStr] = key.split(',');
        const sx = Number(sxStr);
        const sz = Number(szStr);
        if (!Number.isFinite(sx) || !Number.isFinite(sz)) continue;
        const worldX = (sx + 0.5) * sectorSize;
        const worldZ = (sz + 0.5) * sectorSize;
        let elevation = layer === 'underground' ? -18 : 8;
        let biome = layer === 'underground' ? 'subglacial' : 'basin';
        if (layer === 'surface' && this.elevationSampler) {
          const sample = this.elevationSampler(worldX, worldZ);
          if (sample) {
            elevation = sample.height;
            biome = sample.biome ?? 'basin';
          }
        }
        cell = {
          key,
          sectorX: sx,
          sectorZ: sz,
          worldX,
          worldZ,
          size: sectorSize,
          elevation,
          biome,
        };
        this.terrainCellCache.set(cacheKey, cell);
      }
      surveyedCells.push(cell);
    }

    return {
      layer,
      filters: this.getFilters(),
      markers,
      surveyedCells,
      playerMarkers: this.getPlayerMarkers(layer),
      counts: {
        surveyedSectors: surveyedCells.length,
        visibleLandmarks,
        discoveredLandmarks,
        investigatedLandmarks,
        totalLandmarksOnLayer: layerLandmarks.length,
      },
    };
  }

  /**
   * Projects world coordinates into normalized map canvas pixel space.
   */
  public worldToCanvas(
    worldX: number,
    worldZ: number,
    viewport: MapViewportState,
    canvasWidth: number,
    canvasHeight: number,
    pixelsPerMeter = 1.6
  ): { x: number; y: number } {
    const scale = pixelsPerMeter * viewport.zoom;
    return {
      x: canvasWidth * 0.5 + (worldX - viewport.centerX) * scale,
      y: canvasHeight * 0.5 + (worldZ - viewport.centerZ) * scale,
    };
  }

  /**
   * Inverse projection from canvas pixel coordinates to world XZ coordinates
   * so clicking/tapping on the map places markers at exact world locations.
   */
  public canvasToWorld(
    canvasX: number,
    canvasY: number,
    viewport: MapViewportState,
    canvasWidth: number,
    canvasHeight: number,
    pixelsPerMeter = 1.6
  ): { x: number; z: number } {
    const scale = Math.max(0.01, pixelsPerMeter * viewport.zoom);
    return {
      x: viewport.centerX + (canvasX - canvasWidth * 0.5) / scale,
      z: viewport.centerZ + (canvasY - canvasHeight * 0.5) / scale,
    };
  }

  public clampZoom(zoom: number): number {
    return Math.max(this.config.mapMinZoom, Math.min(this.config.mapMaxZoom, zoom));
  }

  public clear(): void {
    this.playerMarkers.length = 0;
    this.dynamicObservations.clear();
    this.terrainCellCache.clear();
  }
}
