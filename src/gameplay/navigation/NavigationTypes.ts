/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import type { DiscoveryState } from '../../navigation/LandmarkRegistry';
import type { PlayerMapMarker } from '../../navigation/DiscoveryMap';

export interface Waypoint {
  id: string;
  name: string;
  position: Vec3;
  layer: 'surface' | 'underground' | 'space';
  isCustom: boolean;
  color?: string;
}

export interface LocationDiscovery {
  id: string;
  name: string;
  description: string;
  position: Vec3;
  layer: 'surface' | 'underground' | 'space';
  discovered: boolean;
  discoveredAt?: number;
  category: 'BASE' | 'OUTPOST' | 'FACILITY' | 'VESSEL' | 'ANOMALY';
}

export interface SerializedNavigationState {
  waypoints: Waypoint[];
  activeWaypointId: string | null;
  discoveredLocations: Record<string, boolean>;
  exploredSurfaceChunks: string[]; // "cx,cz"
  exploredUndergroundChunks: string[]; // "cx,cz"
  /** Optional Stage N1 Hybrid Navigation fields (backward-compatible with SaveGameV8) */
  landmarkStates?: Record<string, DiscoveryState>;
  surveyedSurfaceSectors?: string[];
  surveyedUndergroundSectors?: string[];
  recordedSignalIds?: string[];
  playerMarkers?: PlayerMapMarker[];
  shownHintIds?: string[];
}

export const KNOWN_WORLD_LOCATIONS: Omit<LocationDiscovery, 'discovered' | 'discoveredAt'>[] = [
  {
    id: 'landing_pod',
    name: 'Landing Pod',
    description: 'Initial crash-landing pod with basic survival storage and life support telemetry.',
    position: { x: 0, y: 16, z: 0 },
    layer: 'surface',
    category: 'VESSEL',
  },
  {
    id: 'damaged_spacecraft',
    name: 'Aethelgard-IV Spacecraft',
    description: 'Main exploration vessel awaiting power core and navigation repairs.',
    position: { x: 18, y: 16, z: -25 },
    layer: 'surface',
    category: 'VESSEL',
  },
  {
    id: 'player_base',
    name: 'Player Outpost Base',
    description: 'Constructed habitat modules, power grid, and storage terminal.',
    position: { x: 5, y: 16, z: 10 },
    layer: 'surface',
    category: 'BASE',
  },
  {
    id: 'outpost_04',
    name: 'Outpost-04',
    description: 'Automated surface research station with comms array and encrypted Sector-B bulkhead.',
    position: { x: 120, y: 16, z: -180 },
    layer: 'surface',
    category: 'OUTPOST',
  },
  {
    id: 'sector_b_bulkhead',
    name: 'Sector-B Bulkhead',
    description: 'Sealed sub-glacial access airlock requiring Research Data Core decryption.',
    position: { x: 125, y: 15, z: -195 },
    layer: 'surface',
    category: 'FACILITY',
  },
  {
    id: 'sub_glacial_facility',
    name: 'Sub-Glacial Research Complex',
    description: 'Deep ice research laboratory beneath NOVA-7.',
    position: { x: 130, y: -18, z: -210 },
    layer: 'underground',
    category: 'FACILITY',
  },
  {
    id: 'deep_ice_monitoring',
    name: 'Deep Ice Monitoring Chamber',
    description: 'Cryogenic stability lab and deep signal analysis terminals.',
    position: { x: 150, y: -22, z: -250 },
    layer: 'underground',
    category: 'FACILITY',
  },
  {
    id: 'navigation_archive_vault',
    name: 'Navigation Archive Vault',
    description: 'Secure vault housing the Lost Navigation Core and Sol-Earth return route data.',
    position: { x: 180, y: -25, z: -300 },
    layer: 'underground',
    category: 'FACILITY',
  },
];

export function createDefaultNavigationState(): SerializedNavigationState {
  const discovered: Record<string, boolean> = {
    landing_pod: true,
    player_base: true,
  };
  return {
    waypoints: [
      {
        id: 'landing_pod_wp',
        name: 'Landing Pod',
        position: { x: 0, y: 16, z: 0 },
        layer: 'surface',
        isCustom: false,
      },
    ],
    activeWaypointId: 'landing_pod_wp',
    discoveredLocations: discovered,
    exploredSurfaceChunks: ['0,0', '1,0', '0,-1', '1,-1'],
    exploredUndergroundChunks: [],
  };
}
