/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { AssetManager } from '../../assets/AssetManager';
import { CreatureInstance, SpeciesId } from '../../gameplay/creatures/CreatureTypes';
import {
  CreatureVisualInstance,
  CreatureVisualInstanceDiagnostics,
  CreatureVisualLoadOptions,
} from './CreatureVisualInstance';

export interface CreatureRendererDiagnostics {
  activeCount: number;
  loadedGlbCount: number;
  fallbackCount: number;
  loadingCount: number;
  errorFallbackCount: number;
  speciesPresent: SpeciesId[];
  instances: CreatureVisualInstanceDiagnostics[];
}

/**
 * Production 3D creature presentation layer for NOVA-7 (Stage 2.0C.3).
 *
 * Strictly decoupled from authoritative creature AI/physics (`CreatureManager`):
 * consumes active `CreatureInstance[]` snapshots, instantiates cached/cloned
 * rigged GLB models via `AssetManager`, drives species-specific animations via
 * `CreatureAnimationStateMachine` + `AnimationController`, and disposes
 * despawned creature rigs cleanly with zero per-frame allocations.
 */
export class CreatureRenderer {
  public readonly group = new THREE.Group();
  private readonly rigs = new Map<string, CreatureVisualInstance>();
  private readonly activeIds = new Set<string>();
  private readonly assetManager?: AssetManager;
  private readonly defaultLoadOptions?: CreatureVisualLoadOptions;

  constructor(
    scene: THREE.Scene,
    assetManager?: AssetManager,
    defaultLoadOptions?: CreatureVisualLoadOptions
  ) {
    this.group.name = 'AlienCreaturesRoot';
    this.assetManager = assetManager;
    this.defaultLoadOptions = defaultLoadOptions;
    scene.add(this.group);
  }

  public update(creatures: CreatureInstance[], dt = 0.016): void {
    this.activeIds.clear();

    for (let i = 0; i < creatures.length; i++) {
      const creature = creatures[i];
      this.activeIds.add(creature.id);
      let rig = this.rigs.get(creature.id);

      if (!rig) {
        rig = new CreatureVisualInstance(
          creature,
          this.assetManager,
          this.defaultLoadOptions
        );
        this.rigs.set(creature.id, rig);
        this.group.add(rig.root);
      }

      rig.update(creature, dt);
    }

    // Despawn and deterministically dispose rigs no longer in active simulation
    for (const [id, rig] of this.rigs.entries()) {
      if (!this.activeIds.has(id)) {
        rig.dispose();
        this.rigs.delete(id);
      }
    }
  }

  public getVisualInstance(id: string): CreatureVisualInstance | undefined {
    return this.rigs.get(id);
  }

  public getActiveRigCount(): number {
    return this.rigs.size;
  }

  public async waitForAllActiveLoads(): Promise<void> {
    const pending: Array<Promise<boolean>> = [];
    for (const rig of this.rigs.values()) {
      const p = rig.getLoadPromise();
      if (p) pending.push(p);
    }
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
  }

  public getDiagnostics(): CreatureRendererDiagnostics {
    const instances: CreatureVisualInstanceDiagnostics[] = [];
    const speciesSet = new Set<SpeciesId>();
    let loadedGlbCount = 0;
    let fallbackCount = 0;
    let loadingCount = 0;
    let errorFallbackCount = 0;

    for (const rig of this.rigs.values()) {
      const diag = rig.getDiagnostics();
      instances.push(diag);
      speciesSet.add(diag.speciesId);
      if (diag.loadStatus === 'loaded_glb') {
        loadedGlbCount++;
      } else {
        fallbackCount++;
        if (diag.loadStatus === 'loading') loadingCount++;
        if (diag.loadStatus === 'fallback_on_error') errorFallbackCount++;
      }
    }

    return {
      activeCount: instances.length,
      loadedGlbCount,
      fallbackCount,
      loadingCount,
      errorFallbackCount,
      speciesPresent: Array.from(speciesSet),
      instances,
    };
  }

  public dispose(): void {
    for (const rig of this.rigs.values()) {
      rig.dispose();
    }
    this.rigs.clear();
    this.activeIds.clear();
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}
