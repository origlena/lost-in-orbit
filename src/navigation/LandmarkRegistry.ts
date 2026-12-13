/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { NOVA7_LANDMARK_COORDS } from '../world/terrain/TerrainBiomeSystem';

/**
 * 9 canonical NOVA-7 landmark categories covering natural terrain, human facilities,
 * subterranean spaces, and environmental mysteries.
 */
export type LandmarkCategory =
  | 'terrain_formation'
  | 'cliff_ridge'
  | 'crystal_formation'
  | 'research_building'
  | 'comm_antenna'
  | 'wreckage'
  | 'cave_entrance'
  | 'subglacial_structure'
  | 'environmental_anomaly';

/**
 * Progressive 4-stage discovery lifecycle.
 * - UNKNOWN: Never seen, scanned, or reached. MUST NEVER be revealed on the exploration map.
 * - SURVEYED: Distant silhouette spotted, scanned from afar, or detected on broad horizon survey.
 * - DISCOVERED: Reached or directly observed by the astronaut.
 * - INVESTIGATED: Thoroughly scanned, inspected, powered, or logged via evidence/terminals.
 */
export type DiscoveryState =
  | 'UNKNOWN'
  | 'SURVEYED'
  | 'DISCOVERED'
  | 'INVESTIGATED';

export const DISCOVERY_STATE_RANK: Record<DiscoveryState, number> = {
  UNKNOWN: 0,
  SURVEYED: 1,
  DISCOVERED: 2,
  INVESTIGATED: 3,
};

export type LandmarkLayer = 'surface' | 'underground';

export interface LandmarkDefinition {
  id: string;
  name: string;
  /** Subtle descriptor shown when only SURVEYED (before full identification) */
  surveyedLabel: string;
  category: LandmarkCategory;
  layer: LandmarkLayer;
  position: Vec3;
  /** Distance from which silhouette/survey can register SURVEYED */
  surveyRadius: number;
  /** Distance at which physical proximity registers DISCOVERED */
  discoveryRadius: number;
  /** Optional chapter association for story-aware contextual hints */
  chapterHintTag?: string;
  /** Optional associated research codex entry id */
  codexEntryId?: string;
  /** Optional associated signal source id */
  signalId?: string;
  /** Short lore/environmental description shown after discovery */
  description: string;
  /** Whether landmark is tied to a streamed terrain chunk and can unregister when unloaded */
  temporaryChunkKey?: string;
  /** Whether landmark starts known/discovered at crash-site awakening */
  initiallyDiscovered?: boolean;
}

export interface LandmarkRecord extends LandmarkDefinition {
  state: DiscoveryState;
  discoveredAt: number | null;
  investigatedAt: number | null;
}

export interface LandmarkStateTransition {
  landmark: LandmarkRecord;
  previousState: DiscoveryState;
  nextState: DiscoveryState;
}

/**
 * Canonical NOVA-7 landmarks anchored strictly to actual world coordinates
 * from TerrainBiomeSystem (NOVA7_LANDMARK_COORDS), OutpostSystem, and UndergroundSystem.
 */
export function createCanonicalNova7Landmarks(): LandmarkDefinition[] {
  return [
    {
      id: 'landing_pod',
      name: 'Landing Pod',
      surveyedLabel: 'Descent Capsule',
      category: 'wreckage',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.landingPod.x,
        y: 8,
        z: NOVA7_LANDMARK_COORDS.landingPod.z,
      },
      surveyRadius: 48,
      discoveryRadius: 18,
      chapterHintTag: 'ch1_alone_on_nova7',
      codexEntryId: 'res_landing_pod',
      description:
        'Emergency descent vessel equipped with suit oxygen recharge and diagnostic telemetry.',
      initiallyDiscovered: true,
    },
    {
      id: 'damaged_spacecraft',
      name: 'Aethelgard-IV Wreckage',
      surveyedLabel: 'Downed Hull Silhouette',
      category: 'wreckage',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.damagedSpacecraft.x,
        y: 8,
        z: NOVA7_LANDMARK_COORDS.damagedSpacecraft.z,
      },
      surveyRadius: 56,
      discoveryRadius: 20,
      chapterHintTag: 'ch1_alone_on_nova7',
      codexEntryId: 'res_landing_pod',
      description:
        'Stranded orbital research vessel resting in the crash basin. Hull, power core, and life support require repair.',
    },
    {
      id: 'outpost_04',
      name: 'Outpost-04',
      surveyedLabel: 'Northern Structure',
      category: 'research_building',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.outpost04.x,
        y: 10,
        z: NOVA7_LANDMARK_COORDS.outpost04.z,
      },
      surveyRadius: 74,
      discoveryRadius: 26,
      chapterHintTag: 'ch2_silent_outpost',
      codexEntryId: 'res_outpost_comms',
      signalId: 'sig_outpost_04_relay',
      description:
        'Abandoned Helios-Four surface research outpost built on a northern basalt ridge.',
    },
    {
      id: 'communication_array',
      name: 'Communication Array',
      surveyedLabel: 'High Mast Silhouettes',
      category: 'comm_antenna',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.communicationArray.x,
        y: 12,
        z: NOVA7_LANDMARK_COORDS.communicationArray.z,
      },
      surveyRadius: 86,
      discoveryRadius: 24,
      chapterHintTag: 'ch2_silent_outpost',
      codexEntryId: 'res_outpost_comms',
      signalId: 'sig_142_8_primary',
      description:
        'Long-range phased antenna tower overlooking the northern ridge, tuned near 142.8 MHz.',
    },
    {
      id: 'research_laboratory',
      name: 'Helios Research Lab',
      surveyedLabel: 'Pressurized Dome',
      category: 'research_building',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.researchLaboratory.x,
        y: 10,
        z: NOVA7_LANDMARK_COORDS.researchLaboratory.z,
      },
      surveyRadius: 72,
      discoveryRadius: 24,
      chapterHintTag: 'ch2_silent_outpost',
      codexEntryId: 'res_helios_log',
      description:
        'Eastern analytical wing dedicated to mineral crystallography and sub-glacial acoustic monitoring.',
    },
    {
      id: 'signal_ridge_relay',
      name: 'Signal Ridge Relay',
      surveyedLabel: 'Western Ridge Spire',
      category: 'cliff_ridge',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.signalRidgeRelay.x,
        y: 14,
        z: NOVA7_LANDMARK_COORDS.signalRidgeRelay.z,
      },
      surveyRadius: 82,
      discoveryRadius: 24,
      chapterHintTag: 'ch2_silent_outpost',
      signalId: 'sig_ridge_harmonic',
      description:
        'High-elevation basalt ridge holding a weathered repeater mast that captures stray harmonic reflections.',
    },
    {
      id: 'crystal_fields',
      name: 'Aether Crystal Fields',
      surveyedLabel: 'Luminous Mineral Basin',
      category: 'crystal_formation',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.x,
        y: 9,
        z: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.z,
      },
      surveyRadius: 76,
      discoveryRadius: 28,
      chapterHintTag: 'ch1_alone_on_nova7',
      codexEntryId: 'res_crystal',
      signalId: 'sig_crystal_resonance',
      description:
        'Eastern basin dense with naturally resonant Aether Crystal spires emitting faint harmonic interference.',
    },
    {
      id: 'frozen_cave_entrance',
      name: 'Frozen Valley Cavern',
      surveyedLabel: 'Glacial Fissure',
      category: 'cave_entrance',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.x,
        y: 8,
        z: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.z,
      },
      surveyRadius: 64,
      discoveryRadius: 22,
      chapterHintTag: 'ch3_beneath_the_ice',
      description:
        'Deep glacial fissure cutting into the western frozen valley shelf, exhaling sub-surface thermal vapor.',
    },
    {
      id: 'abandoned_hangar',
      name: 'Southern Equipment Hangar',
      surveyedLabel: 'Collapsed Truss Frame',
      category: 'research_building',
      layer: 'surface',
      position: {
        x: NOVA7_LANDMARK_COORDS.abandonedHangar.x,
        y: 9,
        z: NOVA7_LANDMARK_COORDS.abandonedHangar.z,
      },
      surveyRadius: 78,
      discoveryRadius: 24,
      chapterHintTag: 'ch4_last_hope',
      description:
        'Weathered cargo staging hangar in the southeastern sector housing salvaged transport hardware.',
    },
    {
      id: 'glacial_ridge_north',
      name: 'Northern Glacial Escarpment',
      surveyedLabel: 'High Ice Ridge',
      category: 'terrain_formation',
      layer: 'surface',
      position: {
        x: -24,
        y: 16,
        z: -112,
      },
      surveyRadius: 88,
      discoveryRadius: 28,
      description:
        'Sheer stratified ice wall framing the northern horizon, serving as a natural compass bearing across the basin.',
    },
    {
      id: 'subglacial_sector_b',
      name: 'Sector-B Access Shaft',
      surveyedLabel: 'Sub-Glacial Shaft',
      category: 'subglacial_structure',
      layer: 'underground',
      position: {
        x: 9.5,
        y: -18,
        z: -86.5,
      },
      surveyRadius: 36,
      discoveryRadius: 16,
      chapterHintTag: 'ch3_beneath_the_ice',
      description:
        'Vertical drill elevator descending beneath Outpost-04 into the buried Helios-Four cavern network.',
    },
    {
      id: 'subglacial_monitoring_chamber',
      name: 'Deep Monitoring Chamber',
      surveyedLabel: 'Acoustic Resonance Vault',
      category: 'environmental_anomaly',
      layer: 'underground',
      position: {
        x: 9.75,
        y: -18,
        z: -153,
      },
      surveyRadius: 34,
      discoveryRadius: 18,
      chapterHintTag: 'ch3_beneath_the_ice',
      codexEntryId: 'res_signal_142',
      signalId: 'sig_142_8_subglacial_core',
      description:
        'Deep acoustic chamber positioned directly above the origin of the repeating 142.8 MHz sub-glacial signal.',
    },
    {
      id: 'subglacial_archive_vault',
      name: 'Archive Vault',
      surveyedLabel: 'Sealed Storage Alcove',
      category: 'subglacial_structure',
      layer: 'underground',
      position: {
        x: 22.4,
        y: -18,
        z: -156.5,
      },
      surveyRadius: 28,
      discoveryRadius: 14,
      chapterHintTag: 'ch3_beneath_the_ice',
      codexEntryId: 'res_helios_log',
      description:
        'Reinforced Helios-Four vault containing the Lost Navigation Core and final expedition records.',
    },
  ];
}

/**
 * Authoritative registry of all world landmarks (permanent + dynamic chunk-streamed).
 * Enforces duplicate-registration prevention, strict 4-state discovery progression,
 * and clean unregistration when temporary chunks unload.
 */
export class LandmarkRegistry {
  private readonly records = new Map<string, LandmarkRecord>();
  private readonly chunkIndex = new Map<string, Set<string>>();

  constructor(initialLandmarks?: LandmarkDefinition[]) {
    if (initialLandmarks) {
      for (const def of initialLandmarks) {
        this.register(def);
      }
    }
  }

  /**
   * Registers a landmark. Prevents duplicate registration by ID (returns false if ID already exists).
   */
  public register(def: LandmarkDefinition): boolean {
    if (!def.id || this.records.has(def.id)) {
      return false;
    }

    const initialState: DiscoveryState = def.initiallyDiscovered
      ? 'DISCOVERED'
      : 'UNKNOWN';

    const record: LandmarkRecord = {
      ...def,
      position: { ...def.position },
      state: initialState,
      discoveredAt: def.initiallyDiscovered ? Date.now() : null,
      investigatedAt: null,
    };

    this.records.set(def.id, record);

    if (def.temporaryChunkKey) {
      let set = this.chunkIndex.get(def.temporaryChunkKey);
      if (!set) {
        set = new Set<string>();
        this.chunkIndex.set(def.temporaryChunkKey, set);
      }
      set.add(def.id);
    }

    return true;
  }

  /**
   * Updates the world position of an existing landmark (e.g., once terrain height settles).
   */
  public updatePosition(id: string, position: Vec3): boolean {
    const rec = this.records.get(id);
    if (!rec) return false;
    rec.position.x = position.x;
    rec.position.y = position.y;
    rec.position.z = position.z;
    return true;
  }

  /**
   * Unregisters a landmark by ID (e.g., temporary chunk landmark cleanup).
   */
  public unregister(id: string): boolean {
    const rec = this.records.get(id);
    if (!rec) return false;
    if (rec.temporaryChunkKey) {
      const set = this.chunkIndex.get(rec.temporaryChunkKey);
      if (set) {
        set.delete(id);
        if (set.size === 0) {
          this.chunkIndex.delete(rec.temporaryChunkKey);
        }
      }
    }
    return this.records.delete(id);
  }

  /**
   * Unregisters all temporary landmarks associated with an unloaded terrain chunk.
   */
  public unregisterChunkLandmarks(chunkKey: string): number {
    const set = this.chunkIndex.get(chunkKey);
    if (!set || set.size === 0) return 0;
    let removed = 0;
    for (const id of set) {
      if (this.records.delete(id)) {
        removed++;
      }
    }
    this.chunkIndex.delete(chunkKey);
    return removed;
  }

  public has(id: string): boolean {
    return this.records.has(id);
  }

  public get(id: string): LandmarkRecord | undefined {
    return this.records.get(id);
  }

  public getAll(): LandmarkRecord[] {
    return Array.from(this.records.values());
  }

  public getByLayer(layer: LandmarkLayer): LandmarkRecord[] {
    const out: LandmarkRecord[] = [];
    for (const rec of this.records.values()) {
      if (rec.layer === layer) out.push(rec);
    }
    return out;
  }

  /**
   * Returns only landmarks that are at least SURVEYED (strictly excluding UNKNOWN).
   */
  public getVisibleOnMap(layer?: LandmarkLayer): LandmarkRecord[] {
    const out: LandmarkRecord[] = [];
    for (const rec of this.records.values()) {
      if (rec.state === 'UNKNOWN') continue;
      if (layer && rec.layer !== layer) continue;
      out.push(rec);
    }
    return out;
  }

  public getDiscovered(layer?: LandmarkLayer): LandmarkRecord[] {
    const out: LandmarkRecord[] = [];
    for (const rec of this.records.values()) {
      if (
        rec.state !== 'DISCOVERED' &&
        rec.state !== 'INVESTIGATED'
      ) {
        continue;
      }
      if (layer && rec.layer !== layer) continue;
      out.push(rec);
    }
    return out;
  }

  /**
   * Advances a landmark's discovery state monotonically:
   * UNKNOWN -> SURVEYED -> DISCOVERED -> INVESTIGATED.
   * Never regresses state unless forceReset is explicitly passed.
   */
  public setDiscoveryState(
    id: string,
    targetState: DiscoveryState,
    timestamp = Date.now()
  ): LandmarkStateTransition | null {
    const rec = this.records.get(id);
    if (!rec) return null;

    const currentRank = DISCOVERY_STATE_RANK[rec.state];
    const targetRank = DISCOVERY_STATE_RANK[targetState];
    if (targetRank <= currentRank) {
      return null;
    }

    const previousState = rec.state;
    rec.state = targetState;
    if (targetRank >= DISCOVERY_STATE_RANK.DISCOVERED && rec.discoveredAt === null) {
      rec.discoveredAt = timestamp;
    }
    if (targetState === 'INVESTIGATED' && rec.investigatedAt === null) {
      rec.investigatedAt = timestamp;
    }

    return {
      landmark: rec,
      previousState,
      nextState: targetState,
    };
  }

  /**
   * Restores discovery states from persisted SaveGameV8 data without breaking
   * unknown/new landmarks added in newer versions.
   */
  public restoreDiscoveryStates(
    savedStates: Record<string, DiscoveryState> | undefined,
    legacyDiscoveredIds?: string[]
  ): void {
    // Reset non-initial landmarks to UNKNOWN first
    for (const rec of this.records.values()) {
      rec.state = rec.initiallyDiscovered ? 'DISCOVERED' : 'UNKNOWN';
      rec.discoveredAt = rec.initiallyDiscovered ? Date.now() : null;
      rec.investigatedAt = null;
    }

    if (legacyDiscoveredIds) {
      for (const id of legacyDiscoveredIds) {
        if (this.records.has(id)) {
          this.setDiscoveryState(id, 'DISCOVERED');
        }
      }
    }

    if (savedStates) {
      for (const [id, state] of Object.entries(savedStates)) {
        if (
          this.records.has(id) &&
          (state === 'UNKNOWN' ||
            state === 'SURVEYED' ||
            state === 'DISCOVERED' ||
            state === 'INVESTIGATED')
        ) {
          this.setDiscoveryState(id, state);
        }
      }
    }
  }

  public serializeDiscoveryStates(): Record<string, DiscoveryState> {
    const out: Record<string, DiscoveryState> = {};
    for (const [id, rec] of this.records.entries()) {
      if (rec.state !== 'UNKNOWN') {
        out[id] = rec.state;
      }
    }
    return out;
  }

  public getCounts(): {
    total: number;
    unknown: number;
    surveyed: number;
    discovered: number;
    investigated: number;
  } {
    let unknown = 0;
    let surveyed = 0;
    let discovered = 0;
    let investigated = 0;
    for (const rec of this.records.values()) {
      if (rec.state === 'UNKNOWN') unknown++;
      else if (rec.state === 'SURVEYED') surveyed++;
      else if (rec.state === 'DISCOVERED') discovered++;
      else investigated++;
    }
    return {
      total: this.records.size,
      unknown,
      surveyed,
      discovered,
      investigated,
    };
  }

  public clear(): void {
    this.records.clear();
    this.chunkIndex.clear();
  }
}
