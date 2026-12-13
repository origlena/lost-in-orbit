/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { ResearchDatabase } from './ResearchDatabase';
import { INITIAL_RESEARCH_ENTRIES, ResearchEntry } from './ResearchTypes';

import { SpeciesId } from '../creatures/CreatureTypes';

export interface ScanTargetCandidate {
  kind: 'block' | 'structure' | 'prop' | 'creature' | 'resource_node' | 'landmark';
  coords: Vec3;
  blockType?: VoxelBlockType;
  entityId?: string;
  speciesId?: SpeciesId;
}

export interface ScanResult {
  ok: boolean;
  error?: 'NO_TARGET_IN_RANGE' | 'OUT_OF_RANGE' | 'UNSUPPORTED_TARGET';
  alreadyScanned?: boolean;
  newlyDiscovered?: boolean;
  entry?: ResearchEntry;
  message: string;
}

export const SCAN_MAX_DISTANCE = 8.0;

export class ResearchScanner {
  private database: ResearchDatabase;

  constructor(database: ResearchDatabase) {
    this.database = database;
  }

  public scan(
    playerPos: Vec3,
    target: ScanTargetCandidate | null,
    landingPodPos?: Vec3,
    outpostPos?: Vec3,
    spacecraftPos?: Vec3
  ): ScanResult {
    if (!target) {
      // Check if player is standing near significant structures even without a direct crosshair block target
      if (landingPodPos) {
        const d = this.dist(playerPos, landingPodPos);
        if (d <= SCAN_MAX_DISTANCE) {
          return this.processScanEntry('res_landing_pod');
        }
      }
      if (outpostPos) {
        const d = this.dist(playerPos, outpostPos);
        if (d <= SCAN_MAX_DISTANCE) {
          return this.processScanEntry('res_outpost_comms');
        }
      }
      return {
        ok: false,
        error: 'NO_TARGET_IN_RANGE',
        message: 'No scannable target within range. Point scanner at a deposit or structure (Max 8m).',
      };
    }

    const distance = this.dist(playerPos, target.coords);
    if (distance > SCAN_MAX_DISTANCE) {
      return {
        ok: false,
        error: 'OUT_OF_RANGE',
        message: `Target out of scanner range (${Math.round(distance)}m > ${SCAN_MAX_DISTANCE}m limit).`,
      };
    }

    // Match candidate target against research entries
    let entryIdToScan: string | null = null;

    if ((target.kind === 'block' || target.kind === 'resource_node') && target.blockType !== undefined) {
      if (target.blockType === VoxelBlockType.CRYSTAL_ORE) {
        entryIdToScan = 'res_crystal';
      } else if (target.blockType === VoxelBlockType.ALLOY_PLATE) {
        entryIdToScan = 'res_landing_pod';
      } else if (
        target.blockType === VoxelBlockType.BASALT ||
        target.blockType === VoxelBlockType.REGOLITH ||
        target.blockType === VoxelBlockType.OBSIDIAN ||
        target.blockType === VoxelBlockType.CRATER_DUST
      ) {
        entryIdToScan = 'res_iron_ore';
      }
    } else if (target.kind === 'creature' && target.speciesId) {
      entryIdToScan = `res_${target.speciesId}`;
    } else if (
      target.kind === 'prop' ||
      target.kind === 'structure' ||
      target.kind === 'landmark'
    ) {
      const eid = (target.entityId ?? '').toLowerCase();
      if (
        eid.includes('pod') ||
        eid.includes('ship') ||
        eid.includes('spacecraft') ||
        eid.includes('hangar') ||
        eid.includes('salvage')
      ) {
        entryIdToScan = 'res_landing_pod';
      } else if (
        eid.includes('outpost') ||
        eid.includes('comms') ||
        eid.includes('research_lab') ||
        eid.includes('signal_ridge')
      ) {
        entryIdToScan = 'res_outpost_comms';
      } else if (
        eid.includes('crystal') ||
        eid.includes('frozen_cave') ||
        eid.includes('ancient') ||
        eid.includes('monolith')
      ) {
        entryIdToScan = 'res_crystal';
      }
    }

    if (!entryIdToScan) {
      // Check proximity fallback
      if (landingPodPos && this.dist(playerPos, landingPodPos) <= SCAN_MAX_DISTANCE) {
        entryIdToScan = 'res_landing_pod';
      } else if (outpostPos && this.dist(playerPos, outpostPos) <= SCAN_MAX_DISTANCE) {
        entryIdToScan = 'res_outpost_comms';
      }
    }

    if (!entryIdToScan) {
      return {
        ok: false,
        error: 'UNSUPPORTED_TARGET',
        message: 'Target signature does not match any cataloged research category.',
      };
    }

    return this.processScanEntry(entryIdToScan);
  }

  private processScanEntry(entryId: string): ScanResult {
    const entryDef = INITIAL_RESEARCH_ENTRIES.find((e) => e.id === entryId);
    if (!entryDef) {
      return {
        ok: false,
        error: 'UNSUPPORTED_TARGET',
        message: 'Research entry definition not found.',
      };
    }

    const alreadyScanned = this.database.isUnlocked(entryId);
    if (alreadyScanned) {
      const entry: ResearchEntry = {
        ...entryDef,
        discovered: true,
      };
      return {
        ok: true,
        alreadyScanned: true,
        newlyDiscovered: false,
        entry,
        message: `Analysis confirmed: [${entryDef.title}] is already cataloged in Research Database.`,
      };
    }

    const newlyDiscovered = this.database.unlockEntry(entryId);
    const entry: ResearchEntry = {
      ...entryDef,
      discovered: true,
      discoveredAt: Date.now(),
    };

    return {
      ok: true,
      alreadyScanned: false,
      newlyDiscovered,
      entry,
      message: `SCAN COMPLETE: New Scientific Entry Discovered [${entryDef.title}]!`,
    };
  }

  private dist(a: Vec3, b: Vec3): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}
