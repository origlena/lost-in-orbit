import * as THREE from 'three';
import { BaseRegistry } from '../gameplay/base/BaseRegistry';
import { getRotatedFootprint } from '../gameplay/base/BasePlacementSystem';
import { BaseStructureId, PlacedBaseStructure } from '../gameplay/base/BaseTypes';

interface StructureVisualEntry {
  group: THREE.Group;
  type: BaseStructureId;
  powerIndicatorMesh?: THREE.Mesh;
  safeZoneRing?: THREE.Mesh;
  scrubberRing?: THREE.Mesh;
}

/**
 * Renders player-constructed base structures in Three.js using shared geometries and PBR
 * materials. Synchronizes cleanly with BaseStructureManager and chunk streaming visibility.
 */
export class BaseStructureRenderer {
  public readonly group = new THREE.Group();

  private readonly registry: BaseRegistry;
  private readonly enableShadows: boolean;
  private readonly entries = new Map<string, StructureVisualEntry>();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Shared PBR materials
  private readonly alloyMat: THREE.MeshStandardMaterial;
  private readonly darkMetalMat: THREE.MeshStandardMaterial;
  private readonly deckGrateMat: THREE.MeshStandardMaterial;
  private readonly ceramicWallMat: THREE.MeshStandardMaterial;
  private readonly accentOrangeMat: THREE.MeshStandardMaterial;
  private readonly solarCellMat: THREE.MeshStandardMaterial;
  private readonly windowGlassMat: THREE.MeshStandardMaterial;
  private readonly poweredCyanMat: THREE.MeshStandardMaterial;
  private readonly unpoweredAmberMat: THREE.MeshStandardMaterial;
  private readonly safeRingMat: THREE.MeshBasicMaterial;

  // Shared reusable geometries
  private readonly floorDeckGeo: THREE.BoxGeometry;
  private readonly floorInlayGeo: THREE.BoxGeometry;
  private readonly wallBodyGeo: THREE.BoxGeometry;
  private readonly wallTrimGeo: THREE.BoxGeometry;
  private readonly doorJambGeo: THREE.BoxGeometry;
  private readonly doorLintelGeo: THREE.BoxGeometry;
  private readonly doorStripGeo: THREE.BoxGeometry;
  private readonly storageBodyGeo: THREE.BoxGeometry;
  private readonly storageLidGeo: THREE.BoxGeometry;
  private readonly storageLatchGeo: THREE.BoxGeometry;
  private readonly storageLedGeo: THREE.BoxGeometry;
  private readonly solarBaseGeo: THREE.CylinderGeometry;
  private readonly solarMastGeo: THREE.CylinderGeometry;
  private readonly solarPanelGeo: THREE.BoxGeometry;
  private readonly solarFrameGeo: THREE.BoxGeometry;
  private readonly habFloorGeo: THREE.BoxGeometry;
  private readonly habRoofGeo: THREE.BoxGeometry;
  private readonly habWallFullGeo: THREE.BoxGeometry;
  private readonly habFrontJambGeo: THREE.BoxGeometry;
  private readonly habFrontHeaderGeo: THREE.BoxGeometry;
  private readonly habWindowGeo: THREE.BoxGeometry;
  private readonly habStatusStripGeo: THREE.BoxGeometry;
  private readonly habScrubberGeo: THREE.CylinderGeometry;
  private readonly habScrubberRingGeo: THREE.TorusGeometry;
  private readonly habSafeRingGeo: THREE.RingGeometry;
  private readonly fuelBaseGeo: THREE.BoxGeometry;
  private readonly fuelTankGeo: THREE.CylinderGeometry;
  private readonly fuelManifoldGeo: THREE.BoxGeometry;
  private readonly fuelBadgeGeo: THREE.BoxGeometry;

  private elapsed = 0;

  constructor(enableShadows: boolean, registry: BaseRegistry = new BaseRegistry()) {
    this.enableShadows = enableShadows;
    this.registry = registry;

    this.alloyMat = new THREE.MeshStandardMaterial({
      color: 0x8b9cb3,
      roughness: 0.36,
      metalness: 0.78,
    });
    this.darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.44,
      metalness: 0.72,
    });
    this.deckGrateMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.62,
      metalness: 0.55,
    });
    this.ceramicWallMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ef,
      roughness: 0.56,
      metalness: 0.16,
    });
    this.accentOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.45,
      metalness: 0.2,
    });
    this.solarCellMat = new THREE.MeshStandardMaterial({
      color: 0x0c2d5c,
      roughness: 0.18,
      metalness: 0.88,
      emissive: new THREE.Color(0x0369a1),
      emissiveIntensity: 0.25,
    });
    this.windowGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0f1f38,
      roughness: 0.12,
      metalness: 0.9,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.18,
    });
    this.poweredCyanMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.22,
      metalness: 0.2,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 1.85,
    });
    this.unpoweredAmberMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.35,
      metalness: 0.2,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.6,
    });
    this.safeRingMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Shared geometries
    this.floorDeckGeo = new THREE.BoxGeometry(0.98, 0.2, 0.98);
    this.floorInlayGeo = new THREE.BoxGeometry(0.76, 0.04, 0.76);

    this.wallBodyGeo = new THREE.BoxGeometry(1.0, 1.98, 0.26);
    this.wallTrimGeo = new THREE.BoxGeometry(1.0, 0.14, 0.3);

    this.doorJambGeo = new THREE.BoxGeometry(0.14, 2.0, 0.28);
    this.doorLintelGeo = new THREE.BoxGeometry(1.0, 0.16, 0.3);
    this.doorStripGeo = new THREE.BoxGeometry(0.62, 0.05, 0.32);

    this.storageBodyGeo = new THREE.BoxGeometry(0.84, 0.74, 0.84);
    this.storageLidGeo = new THREE.BoxGeometry(0.88, 0.16, 0.88);
    this.storageLatchGeo = new THREE.BoxGeometry(0.14, 0.22, 0.06);
    this.storageLedGeo = new THREE.BoxGeometry(0.28, 0.06, 0.04);

    this.solarBaseGeo = new THREE.CylinderGeometry(0.32, 0.4, 0.22, 8);
    this.solarMastGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.15, 8);
    this.solarPanelGeo = new THREE.BoxGeometry(0.92, 0.06, 0.84);
    this.solarFrameGeo = new THREE.BoxGeometry(0.98, 0.08, 0.9);

    this.habFloorGeo = new THREE.BoxGeometry(2.98, 0.16, 2.98);
    this.habRoofGeo = new THREE.BoxGeometry(3.04, 0.24, 3.04);
    this.habWallFullGeo = new THREE.BoxGeometry(2.98, 2.55, 0.24);
    this.habFrontJambGeo = new THREE.BoxGeometry(0.9, 2.55, 0.24);
    this.habFrontHeaderGeo = new THREE.BoxGeometry(1.24, 0.42, 0.28);
    this.habWindowGeo = new THREE.BoxGeometry(1.2, 0.72, 0.28);
    this.habStatusStripGeo = new THREE.BoxGeometry(1.16, 0.09, 0.32);
    this.habScrubberGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.25, 10);
    this.habScrubberRingGeo = new THREE.TorusGeometry(0.34, 0.04, 8, 18);
    this.habSafeRingGeo = new THREE.RingGeometry(6.34, 6.5, 56);
    this.fuelBaseGeo = new THREE.BoxGeometry(0.9, 0.24, 0.9);
    this.fuelTankGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.18, 10);
    this.fuelManifoldGeo = new THREE.BoxGeometry(0.68, 0.22, 0.36);
    this.fuelBadgeGeo = new THREE.BoxGeometry(0.42, 0.08, 0.06);

    this.disposables.push(
      this.alloyMat,
      this.darkMetalMat,
      this.deckGrateMat,
      this.ceramicWallMat,
      this.accentOrangeMat,
      this.solarCellMat,
      this.windowGlassMat,
      this.poweredCyanMat,
      this.unpoweredAmberMat,
      this.safeRingMat,
      this.floorDeckGeo,
      this.floorInlayGeo,
      this.wallBodyGeo,
      this.wallTrimGeo,
      this.doorJambGeo,
      this.doorLintelGeo,
      this.doorStripGeo,
      this.storageBodyGeo,
      this.storageLidGeo,
      this.storageLatchGeo,
      this.storageLedGeo,
      this.solarBaseGeo,
      this.solarMastGeo,
      this.solarPanelGeo,
      this.solarFrameGeo,
      this.habFloorGeo,
      this.habRoofGeo,
      this.habWallFullGeo,
      this.habFrontJambGeo,
      this.habFrontHeaderGeo,
      this.habWindowGeo,
      this.habStatusStripGeo,
      this.habScrubberGeo,
      this.habScrubberRingGeo,
      this.habSafeRingGeo,
      this.fuelBaseGeo,
      this.fuelTankGeo,
      this.fuelManifoldGeo,
      this.fuelBadgeGeo
    );
  }

  public syncStructures(structures: PlacedBaseStructure[]): void {
    const activeIds = new Set<string>();

    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      activeIds.add(s.id);

      let entry = this.entries.get(s.id);
      if (!entry) {
        entry = this.createVisualEntry(s);
        this.entries.set(s.id, entry);
        this.group.add(entry.group);
      }

      entry.group.visible = s.isChunkActive;

      if (entry.powerIndicatorMesh) {
        entry.powerIndicatorMesh.material = s.isPowered
          ? this.poweredCyanMat
          : this.unpoweredAmberMat;
      }
      if (entry.safeZoneRing) {
        entry.safeZoneRing.visible = s.isPowered && s.isChunkActive;
      }
    }

    for (const [id, entry] of Array.from(this.entries.entries())) {
      if (!activeIds.has(id)) {
        this.group.remove(entry.group);
        this.entries.delete(id);
      }
    }
  }

  private createVisualEntry(structure: PlacedBaseStructure): StructureVisualEntry {
    const def = this.registry.getById(structure.type);
    const fp = def
      ? getRotatedFootprint(def, structure.rotationQuarterTurns)
      : { width: 1, height: 1, depth: 1 };

    const root = new THREE.Group();
    root.position.set(
      structure.origin.x + fp.width * 0.5,
      structure.origin.y,
      structure.origin.z + fp.depth * 0.5
    );
    root.rotation.y = structure.rotationQuarterTurns * (Math.PI / 2);

    const entry: StructureVisualEntry = {
      group: root,
      type: structure.type,
    };

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      castShadow = this.enableShadows
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };

    switch (structure.type) {
      case BaseStructureId.BASE_FLOOR: {
        addPart(this.floorDeckGeo, this.alloyMat, 0, 0.1, 0, 0, 0, 0, false);
        addPart(this.floorInlayGeo, this.deckGrateMat, 0, 0.2, 0, 0, 0, 0, false);
        break;
      }

      case BaseStructureId.BASE_WALL: {
        addPart(this.wallBodyGeo, this.ceramicWallMat, 0, 1.0, 0);
        addPart(this.wallTrimGeo, this.darkMetalMat, 0, 0.08, 0);
        addPart(this.wallTrimGeo, this.darkMetalMat, 0, 1.93, 0);
        break;
      }

      case BaseStructureId.BASE_DOORWAY: {
        addPart(this.doorJambGeo, this.ceramicWallMat, -0.43, 1.0, 0);
        addPart(this.doorJambGeo, this.ceramicWallMat, 0.43, 1.0, 0);
        addPart(this.doorLintelGeo, this.darkMetalMat, 0, 1.92, 0);
        addPart(this.doorStripGeo, this.poweredCyanMat, 0, 1.84, 0, 0, 0, 0, false);
        break;
      }

      case BaseStructureId.STORAGE_CONTAINER: {
        addPart(this.storageBodyGeo, this.darkMetalMat, 0, 0.37, 0);
        addPart(this.storageLidGeo, this.alloyMat, 0, 0.82, 0);
        addPart(this.storageLatchGeo, this.accentOrangeMat, -0.22, 0.62, 0.43, 0, 0, 0, false);
        addPart(this.storageLatchGeo, this.accentOrangeMat, 0.22, 0.62, 0.43, 0, 0, 0, false);
        addPart(this.storageLedGeo, this.poweredCyanMat, 0, 0.72, 0.43, 0, 0, 0, false);
        break;
      }

      case BaseStructureId.SOLAR_GENERATOR: {
        addPart(this.solarBaseGeo, this.darkMetalMat, 0, 0.11, 0);
        addPart(this.solarMastGeo, this.alloyMat, 0, 0.78, 0);
        addPart(this.solarFrameGeo, this.alloyMat, 0, 1.42, 0, -0.36, 0, 0);
        addPart(this.solarPanelGeo, this.solarCellMat, 0, 1.46, 0.01, -0.36, 0, 0, false);
        entry.powerIndicatorMesh = addPart(
          this.storageLedGeo,
          this.poweredCyanMat,
          0,
          0.26,
          0.35,
          0,
          0,
          0,
          false
        );
        break;
      }

      case BaseStructureId.HABITAT_MODULE: {
        // Floor deck & insulated roof
        addPart(this.habFloorGeo, this.deckGrateMat, 0, 0.08, 0, 0, 0, 0, false);
        addPart(this.habRoofGeo, this.ceramicWallMat, 0, 2.54, 0);

        // Rear wall (-Z) with armored window
        addPart(this.habWallFullGeo, this.ceramicWallMat, 0, 1.32, -1.38);
        addPart(this.habWindowGeo, this.windowGlassMat, 0, 1.45, -1.38, 0, 0, 0, false);

        // Side walls (-X and +X) rotated 90 deg
        addPart(this.habWallFullGeo, this.ceramicWallMat, -1.38, 1.32, 0, 0, Math.PI / 2, 0);
        addPart(this.habWindowGeo, this.windowGlassMat, -1.38, 1.45, 0, 0, Math.PI / 2, 0, false);
        addPart(this.habWallFullGeo, this.ceramicWallMat, 1.38, 1.32, 0, 0, Math.PI / 2, 0);
        addPart(this.habWindowGeo, this.windowGlassMat, 1.38, 1.45, 0, 0, Math.PI / 2, 0, false);

        // Front bulkhead (+Z) with 1.2m wide walkable entrance
        addPart(this.habFrontJambGeo, this.ceramicWallMat, -1.05, 1.32, 1.38);
        addPart(this.habFrontJambGeo, this.ceramicWallMat, 1.05, 1.32, 1.38);
        addPart(this.habFrontHeaderGeo, this.darkMetalMat, 0, 2.38, 1.38);

        // Power / pressurization status light bar over the entrance
        entry.powerIndicatorMesh = addPart(
          this.habStatusStripGeo,
          structure.isPowered ? this.poweredCyanMat : this.unpoweredAmberMat,
          0,
          2.22,
          1.39,
          0,
          0,
          0,
          false
        );

        // Interior air scrubber core + rotating ring
        addPart(this.habScrubberGeo, this.darkMetalMat, -0.82, 0.72, -0.82, 0, 0, 0, false);
        entry.scrubberRing = addPart(
          this.habScrubberRingGeo,
          this.poweredCyanMat,
          -0.82,
          1.15,
          -0.82,
          Math.PI / 2,
          0,
          0,
          false
        );

        // 6.5m Breathable safe-zone ground ring (visible ONLY when powered)
        const ring = new THREE.Mesh(this.habSafeRingGeo, this.safeRingMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.045, 0);
        ring.visible = structure.isPowered;
        root.add(ring);
        entry.safeZoneRing = ring;
        break;
      }

      case BaseStructureId.FUEL_CELL_STATION: {
        // Armored base plinth
        addPart(this.fuelBaseGeo, this.darkMetalMat, 0, 0.12, 0);
        // Twin pressurized propellant cell cylinders
        addPart(this.fuelTankGeo, this.ceramicWallMat, -0.21, 0.83, 0);
        addPart(this.fuelTankGeo, this.ceramicWallMat, 0.21, 0.83, 0);
        // Upper transfer manifold & collar caps
        addPart(this.fuelManifoldGeo, this.alloyMat, 0, 1.5, 0);
        addPart(this.storageLatchGeo, this.accentOrangeMat, -0.21, 0.88, 0.2, 0, 0, 0, false);
        addPart(this.storageLatchGeo, this.accentOrangeMat, 0.21, 0.88, 0.2, 0, 0, 0, false);
        // Powered status telemetry bar
        entry.powerIndicatorMesh = addPart(
          this.fuelBadgeGeo,
          structure.isPowered ? this.poweredCyanMat : this.unpoweredAmberMat,
          0,
          1.64,
          0.19,
          0,
          0,
          0,
          false
        );
        break;
      }
    }

    return entry;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const entry of this.entries.values()) {
      if (entry.scrubberRing && entry.safeZoneRing?.visible) {
        entry.scrubberRing.rotation.z = this.elapsed * 1.5;
        entry.scrubberRing.material = this.poweredCyanMat;
      } else if (entry.scrubberRing) {
        entry.scrubberRing.material = this.unpoweredAmberMat;
      }
    }
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      this.group.remove(entry.group);
    }
    this.entries.clear();
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
