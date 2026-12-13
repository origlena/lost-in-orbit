import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { ItemId } from '../../gameplay/inventory/ItemTypes';
import { VoxelBlockType } from '../VoxelTypes';
import { MAX_INTERACTION_DISTANCE } from '../VoxelRaycast';

export type ResourceNodeKind =
  | 'aether_crystal'
  | 'basalt'
  | 'regolith'
  | 'obsidian'
  | 'crater_dust'
  | 'salvage_alloy';

export interface ResourceNodeDefinition {
  kind: ResourceNodeKind;
  displayName: string;
  itemId: ItemId;
  blockType: VoxelBlockType;
  quantity: number;
  researchEntryId?: string;
}

export const RESOURCE_NODE_CATALOG: Record<ResourceNodeKind, ResourceNodeDefinition> = {
  aether_crystal: {
    kind: 'aether_crystal',
    displayName: 'Aether Crystal Cluster',
    itemId: ItemId.AETHER_CRYSTAL,
    blockType: VoxelBlockType.CRYSTAL_ORE,
    quantity: 2,
    researchEntryId: 'res_crystal',
  },
  basalt: {
    kind: 'basalt',
    displayName: 'Lunar Basalt Outcrop',
    itemId: ItemId.BASALT_BLOCK,
    blockType: VoxelBlockType.BASALT,
    quantity: 2,
    researchEntryId: 'res_iron_ore',
  },
  regolith: {
    kind: 'regolith',
    displayName: 'Regolith Shelf',
    itemId: ItemId.REGOLITH_BLOCK,
    blockType: VoxelBlockType.REGOLITH,
    quantity: 2,
  },
  obsidian: {
    kind: 'obsidian',
    displayName: 'Exo-Obsidian Vein',
    itemId: ItemId.OBSIDIAN_BLOCK,
    blockType: VoxelBlockType.OBSIDIAN,
    quantity: 2,
  },
  crater_dust: {
    kind: 'crater_dust',
    displayName: 'Crater Dust Mound',
    itemId: ItemId.CRATER_DUST_BLOCK,
    blockType: VoxelBlockType.CRATER_DUST,
    quantity: 2,
  },
  salvage_alloy: {
    kind: 'salvage_alloy',
    displayName: 'Salvage Alloy Debris',
    itemId: ItemId.ALLOY_PLATE_BLOCK,
    blockType: VoxelBlockType.ALLOY_PLATE,
    quantity: 2,
  },
};

export interface WorldResourceNode {
  id: string;
  kind: ResourceNodeKind;
  definition: ResourceNodeDefinition;
  position: Vec3;
  scale: number;
  depleted: boolean;
  respawnRemaining: number;
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
}

export interface ResourceNodeHit {
  node: WorldResourceNode;
  distance: number;
  point: Vec3;
  normal: Vec3;
}

export interface ResourceHarvestResult {
  ok: boolean;
  nodeId: string;
  kind: ResourceNodeKind;
  blockType: VoxelBlockType;
  itemId: ItemId;
  quantity: number;
  displayName: string;
  worldPosition: Vec3;
}

interface ResourceNodeBlueprint {
  id: string;
  kind: ResourceNodeKind;
  x: number;
  z: number;
  fixedY?: number;
  scale?: number;
  rotY?: number;
}

const NODE_RESPAWN_SECONDS = 48;

const STATIC_NODE_BLUEPRINTS: readonly ResourceNodeBlueprint[] = [
  // Landing Basin starter ring (easy 8m-28m walk around Pod & Spacecraft)
  { id: 'lb_regolith_1', kind: 'regolith', x: -7.5, z: 3.5, scale: 1.05, rotY: 0.3 },
  { id: 'lb_regolith_2', kind: 'regolith', x: 8.5, z: 5.0, scale: 0.95, rotY: 1.4 },
  { id: 'lb_basalt_1', kind: 'basalt', x: -9.5, z: -2.0, scale: 1.1, rotY: 0.7 },
  { id: 'lb_basalt_2', kind: 'basalt', x: 13.0, z: -3.5, scale: 1.0, rotY: 2.1 },
  { id: 'lb_crystal_1', kind: 'aether_crystal', x: -8.0, z: -12.5, scale: 1.15, rotY: 0.5 },
  { id: 'lb_crystal_2', kind: 'aether_crystal', x: 16.5, z: -10.0, scale: 1.1, rotY: 1.9 },
  { id: 'lb_crater_1', kind: 'crater_dust', x: -4.5, z: 10.0, scale: 1.05, rotY: 1.1 },
  { id: 'lb_crater_2', kind: 'crater_dust', x: 12.5, z: 10.5, scale: 1.0, rotY: 2.5 },
  { id: 'lb_obsidian_1', kind: 'obsidian', x: -17.5, z: -5.5, scale: 1.05, rotY: 0.8 },
  { id: 'lb_alloy_1', kind: 'salvage_alloy', x: 6.5, z: -14.5, scale: 1.0, rotY: 0.4 },
  { id: 'lb_alloy_2', kind: 'salvage_alloy', x: 17.5, z: -21.0, scale: 1.1, rotY: 1.7 },

  // Northern corridor & Outpost-04 trail
  { id: 'mid_basalt_1', kind: 'basalt', x: 10.0, z: -42.0, scale: 1.15, rotY: 0.9 },
  { id: 'mid_obsidian_1', kind: 'obsidian', x: -12.0, z: -52.0, scale: 1.15, rotY: 1.6 },
  { id: 'mid_crater_1', kind: 'crater_dust', x: 24.0, z: -58.0, scale: 1.1, rotY: 2.3 },
  { id: 'outpost_alloy_1', kind: 'salvage_alloy', x: 28.0, z: -74.0, scale: 1.15, rotY: 0.6 },
  { id: 'outpost_crystal_1', kind: 'aether_crystal', x: 4.0, z: -72.0, scale: 1.2, rotY: 2.8 },

  // Crystal Fields (East sector)
  { id: 'cf_crystal_1', kind: 'aether_crystal', x: 58.0, z: 8.0, scale: 1.35, rotY: 0.2 },
  { id: 'cf_crystal_2', kind: 'aether_crystal', x: 68.0, z: 22.0, scale: 1.4, rotY: 1.3 },
  { id: 'cf_crystal_3', kind: 'aether_crystal', x: 84.0, z: 14.0, scale: 1.3, rotY: 2.2 },
  { id: 'cf_obsidian_1', kind: 'obsidian', x: 72.0, z: 4.0, scale: 1.15, rotY: 0.9 },
  { id: 'cf_basalt_1', kind: 'basalt', x: 60.0, z: 30.0, scale: 1.1, rotY: 1.7 },

  // Frozen Valley & Frozen Cave entrance / Crystal Network interior
  { id: 'fv_basalt_1', kind: 'basalt', x: -46.0, z: 18.0, scale: 1.15, rotY: 0.5 },
  { id: 'fv_crystal_1', kind: 'aether_crystal', x: -50.0, z: 28.0, scale: 1.15, rotY: 2.0 },
  { id: 'cave_crystal_1', kind: 'aether_crystal', x: -79.0, z: 17.5, fixedY: -1.4, scale: 1.2, rotY: 0.4 },
  { id: 'cave_obsidian_1', kind: 'obsidian', x: -85.0, z: 26.5, fixedY: -1.4, scale: 1.15, rotY: 1.9 },

  // Signal Ridge, Research Laboratory, Comms Array, Abandoned Hangar
  { id: 'sr_obsidian_1', kind: 'obsidian', x: -36.0, z: -68.0, scale: 1.25, rotY: 0.3 },
  { id: 'sr_basalt_1', kind: 'basalt', x: -48.0, z: -80.0, scale: 1.25, rotY: 1.5 },
  { id: 'lab_crystal_1', kind: 'aether_crystal', x: 64.0, z: -80.0, scale: 1.2, rotY: 0.8 },
  { id: 'comms_alloy_1', kind: 'salvage_alloy', x: 26.0, z: -132.0, scale: 1.1, rotY: 1.2 },
  { id: 'hangar_alloy_1', kind: 'salvage_alloy', x: 76.0, z: 82.0, scale: 1.25, rotY: 0.7 },
  { id: 'hangar_alloy_2', kind: 'salvage_alloy', x: 92.0, z: 92.0, scale: 1.2, rotY: 2.1 },
  { id: 'hangar_crater_1', kind: 'crater_dust', x: 72.0, z: 96.0, scale: 1.1, rotY: 1.1 },
];

/**
 * Manages 3D harvestable mineral, crystal, rock, dust, and salvage resource nodes
 * placed deterministically across NOVA-7's continuous terrain and 3D caves.
 */
export class ResourceNodeManager {
  public readonly group = new THREE.Group();
  public readonly nodes: WorldResourceNode[] = [];
  public readonly colliders: StaticBoxCollider[] = [];

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitPool: THREE.Object3D[] = [];
  private readonly meshToNode = new Map<THREE.Object3D, WorldResourceNode>();
  private readonly nodeById = new Map<string, WorldResourceNode>();

  private readonly rockGeo: THREE.BufferGeometry;
  private readonly slabGeo: THREE.BufferGeometry;
  private readonly spireGeo: THREE.BufferGeometry;
  private readonly moundGeo: THREE.BufferGeometry;
  private readonly plateGeo: THREE.BufferGeometry;

  private readonly regolithMat: THREE.MeshStandardMaterial;
  private readonly basaltMat: THREE.MeshStandardMaterial;
  private readonly obsidianMat: THREE.MeshStandardMaterial;
  private readonly crystalMat: THREE.MeshStandardMaterial;
  private readonly craterMat: THREE.MeshStandardMaterial;
  private readonly alloyMat: THREE.MeshStandardMaterial;

  private readonly highlightRing: THREE.Mesh;
  private readonly crystalMeshes: THREE.Mesh[] = [];

  // Particle burst state (pre-allocated buffer, zero GC)
  private readonly burstGeo: THREE.BufferGeometry;
  private readonly burstPos: Float32Array;
  private readonly burstVel: Float32Array;
  private readonly burstPoints: THREE.Points;
  private burstTimer = 0;

  private elapsed = 0;

  constructor(
    getHeightAt: (x: number, z: number) => number | null,
    enableShadows: boolean,
    isSmallTestTile = false
  ) {
    this.group.name = 'nova7_resource_nodes';

    this.rockGeo = new THREE.DodecahedronGeometry(0.62, 0);
    this.slabGeo = new THREE.CylinderGeometry(0.72, 0.92, 0.52, 7);
    this.spireGeo = new THREE.ConeGeometry(0.28, 1.35, 5);
    this.spireGeo.translate(0, 0.675, 0);
    this.moundGeo = new THREE.SphereGeometry(0.72, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.plateGeo = new THREE.BoxGeometry(1.15, 0.18, 0.82);

    this.regolithMat = new THREE.MeshStandardMaterial({
      color: 0x62708f,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.basaltMat = new THREE.MeshStandardMaterial({
      color: 0x333c4d,
      roughness: 0.85,
      metalness: 0.16,
    });
    this.obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b38,
      emissive: 0x2e1065,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.45,
    });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0891b2,
      emissiveIntensity: 1.1,
      roughness: 0.18,
      metalness: 0.22,
    });
    this.craterMat = new THREE.MeshStandardMaterial({
      color: 0xb07556,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.alloyMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.38,
      metalness: 0.78,
    });

    const ringGeo = new THREE.RingGeometry(0.88, 1.06, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.visible = false;
    this.group.add(this.highlightRing);

    const burstCount = 24;
    this.burstPos = new Float32Array(burstCount * 3);
    this.burstVel = new Float32Array(burstCount * 3);
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    const burstMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.2,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, burstMat);
    this.burstPoints.visible = false;
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    this.disposables.push(
      this.rockGeo,
      this.slabGeo,
      this.spireGeo,
      this.moundGeo,
      this.plateGeo,
      this.regolithMat,
      this.basaltMat,
      this.obsidianMat,
      this.crystalMat,
      this.craterMat,
      this.alloyMat,
      ringGeo,
      ringMat,
      this.burstGeo,
      burstMat
    );

    const blueprints = isSmallTestTile
      ? STATIC_NODE_BLUEPRINTS.filter((b) => Math.abs(b.x) < 28 && Math.abs(b.z) < 28 && b.fixedY === undefined)
      : STATIC_NODE_BLUEPRINTS;

    for (const bp of blueprints) {
      const y = bp.fixedY ?? getHeightAt(bp.x, bp.z);
      if (y === null || !Number.isFinite(y)) continue;
      this.spawnNode(bp, y, enableShadows);
    }
  }

  private spawnNode(
    bp: ResourceNodeBlueprint,
    y: number,
    enableShadows: boolean
  ): void {
    const def = RESOURCE_NODE_CATALOG[bp.kind];
    const scale = bp.scale ?? 1;
    const nodeGroup = new THREE.Group();
    nodeGroup.name = `resource_node_${bp.id}`;
    nodeGroup.position.set(bp.x, y, bp.z);
    nodeGroup.rotation.y = bp.rotY ?? 0;

    const hitMeshes: THREE.Object3D[] = [];
    const registerPart = (mesh: THREE.Mesh) => {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = true;
      mesh.userData.resourceNodeId = bp.id;
      hitMeshes.push(mesh);
      this.hitPool.push(mesh);
    };

    if (bp.kind === 'aether_crystal') {
      const plinth = new THREE.Mesh(this.slabGeo, this.basaltMat);
      plinth.scale.set(0.85 * scale, 0.55 * scale, 0.85 * scale);
      plinth.position.y = 0.14 * scale;
      registerPart(plinth);
      nodeGroup.add(plinth);

      const offsets: Array<[number, number, number, number]> = [
        [0, 0, 1.05, 0.08],
        [-0.36, 0.18, 0.72, -0.32],
        [0.34, -0.22, 0.78, 0.28],
      ];
      for (const [ox, oz, s, rz] of offsets) {
        const shard = new THREE.Mesh(this.spireGeo, this.crystalMat);
        shard.position.set(ox * scale, 0.18 * scale, oz * scale);
        shard.scale.setScalar(s * scale);
        shard.rotation.z = rz;
        registerPart(shard);
        nodeGroup.add(shard);
        this.crystalMeshes.push(shard);
      }
    } else if (bp.kind === 'basalt') {
      const main = new THREE.Mesh(this.rockGeo, this.basaltMat);
      main.position.y = 0.36 * scale;
      main.scale.set(1.15 * scale, 0.85 * scale, 0.95 * scale);
      registerPart(main);
      nodeGroup.add(main);

      const side = new THREE.Mesh(this.rockGeo, this.basaltMat);
      side.position.set(0.45 * scale, 0.25 * scale, 0.2 * scale);
      side.scale.set(0.65 * scale, 0.75 * scale, 0.65 * scale);
      registerPart(side);
      nodeGroup.add(side);
    } else if (bp.kind === 'regolith') {
      const shelf = new THREE.Mesh(this.slabGeo, this.regolithMat);
      shelf.position.y = 0.2 * scale;
      shelf.scale.set(1.1 * scale, 0.85 * scale, 1.0 * scale);
      registerPart(shelf);
      nodeGroup.add(shelf);

      const cap = new THREE.Mesh(this.rockGeo, this.regolithMat);
      cap.position.set(-0.22 * scale, 0.42 * scale, 0.1 * scale);
      cap.scale.set(0.7 * scale, 0.55 * scale, 0.7 * scale);
      registerPart(cap);
      nodeGroup.add(cap);
    } else if (bp.kind === 'obsidian') {
      const base = new THREE.Mesh(this.rockGeo, this.basaltMat);
      base.position.y = 0.25 * scale;
      base.scale.set(1.1 * scale, 0.6 * scale, 1.0 * scale);
      registerPart(base);
      nodeGroup.add(base);

      const shardA = new THREE.Mesh(this.spireGeo, this.obsidianMat);
      shardA.position.set(-0.15 * scale, 0.18 * scale, 0);
      shardA.scale.set(1.2 * scale, 0.9 * scale, 1.0 * scale);
      shardA.rotation.z = 0.22;
      registerPart(shardA);
      nodeGroup.add(shardA);

      const shardB = new THREE.Mesh(this.spireGeo, this.obsidianMat);
      shardB.position.set(0.28 * scale, 0.16 * scale, 0.15 * scale);
      shardB.scale.set(0.95 * scale, 0.75 * scale, 0.95 * scale);
      shardB.rotation.z = -0.3;
      registerPart(shardB);
      nodeGroup.add(shardB);
    } else if (bp.kind === 'crater_dust') {
      const mound = new THREE.Mesh(this.moundGeo, this.craterMat);
      mound.scale.set(1.2 * scale, 0.95 * scale, 1.1 * scale);
      registerPart(mound);
      nodeGroup.add(mound);
    } else {
      // salvage_alloy
      const plateA = new THREE.Mesh(this.plateGeo, this.alloyMat);
      plateA.position.set(0, 0.14 * scale, 0);
      plateA.rotation.set(0.18, 0.25, -0.14);
      plateA.scale.setScalar(scale);
      registerPart(plateA);
      nodeGroup.add(plateA);

      const strut = new THREE.Mesh(this.plateGeo, this.basaltMat);
      strut.position.set(0.25 * scale, 0.36 * scale, -0.1 * scale);
      strut.rotation.set(-0.35, -0.4, 0.35);
      strut.scale.set(0.72 * scale, 1.1 * scale, 0.45 * scale);
      registerPart(strut);
      nodeGroup.add(strut);
    }

    this.group.add(nodeGroup);

    const node: WorldResourceNode = {
      id: bp.id,
      kind: bp.kind,
      definition: def,
      position: { x: bp.x, y, z: bp.z },
      scale,
      depleted: false,
      respawnRemaining: 0,
      group: nodeGroup,
      hitMeshes,
    };

    for (const m of hitMeshes) {
      this.meshToNode.set(m, node);
    }
    this.nodes.push(node);
    this.nodeById.set(node.id, node);
  }

  public getNodeById(id: string): WorldResourceNode | null {
    return this.nodeById.get(id) ?? null;
  }

  public raycastNode(
    origin: Vec3,
    direction: Vec3,
    maxDistance = MAX_INTERACTION_DISTANCE
  ): ResourceNodeHit | null {
    const dir = new THREE.Vector3(direction.x, direction.y, direction.z);
    if (dir.lengthSq() < 1e-6) return null;
    dir.normalize();

    this.raycaster.set(new THREE.Vector3(origin.x, origin.y, origin.z), dir);
    this.raycaster.near = 0.2;
    this.raycaster.far = maxDistance;

    // Ensure world matrices are fresh even when called off-frame inside tests
    this.group.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects(this.hitPool, false);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const node = this.meshToNode.get(h.object);
      if (!node || node.depleted) continue;
      const nVec = h.face ? h.face.normal.clone() : new THREE.Vector3(0, 1, 0);
      return {
        node,
        distance: h.distance,
        point: { x: h.point.x, y: h.point.y, z: h.point.z },
        normal: { x: nVec.x, y: nVec.y, z: nVec.z },
      };
    }

    return null;
  }

  public harvestNode(nodeId: string): ResourceHarvestResult | null {
    const node = this.nodeById.get(nodeId);
    if (!node || node.depleted) return null;

    node.depleted = true;
    node.respawnRemaining = NODE_RESPAWN_SECONDS;
    node.group.visible = false;
    this.triggerBurst(node.position);

    return {
      ok: true,
      nodeId: node.id,
      kind: node.kind,
      blockType: node.definition.blockType,
      itemId: node.definition.itemId,
      quantity: node.definition.quantity,
      displayName: node.definition.displayName,
      worldPosition: { ...node.position },
    };
  }

  private triggerBurst(pos: Vec3): void {
    const count = this.burstPos.length / 3;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const spd = 1.4 + (i % 4) * 0.65;
      this.burstPos[i * 3] = pos.x;
      this.burstPos[i * 3 + 1] = pos.y + 0.45;
      this.burstPos[i * 3 + 2] = pos.z;
      this.burstVel[i * 3] = Math.cos(ang) * spd;
      this.burstVel[i * 3 + 1] = 2.4 + (i % 3) * 0.9;
      this.burstVel[i * 3 + 2] = Math.sin(ang) * spd;
    }
    this.burstTimer = 0.55;
    this.burstPoints.visible = true;
    (this.burstGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  public setTargetHighlight(hit: ResourceNodeHit | null): void {
    if (!hit || hit.node.depleted) {
      this.highlightRing.visible = false;
      return;
    }
    this.highlightRing.visible = true;
    this.highlightRing.position.set(
      hit.node.position.x,
      hit.node.position.y + 0.08,
      hit.node.position.z
    );
    this.highlightRing.scale.setScalar(hit.node.scale);
  }

  public update(deltaTime: number): void {
    this.elapsed += deltaTime;
    const pulse = 0.95 + Math.sin(this.elapsed * 2.4) * 0.25;
    this.crystalMat.emissiveIntensity = pulse;

    if (this.highlightRing.visible) {
      this.highlightRing.rotation.z += deltaTime * 0.9;
    }

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (!n.depleted) continue;
      n.respawnRemaining -= deltaTime;
      if (n.respawnRemaining <= 0) {
        n.depleted = false;
        n.respawnRemaining = 0;
        n.group.visible = true;
      }
    }

    if (this.burstTimer > 0) {
      this.burstTimer -= deltaTime;
      const count = this.burstPos.length / 3;
      const dt = Math.min(0.05, deltaTime);
      for (let i = 0; i < count; i++) {
        this.burstVel[i * 3 + 1] -= 9.5 * dt;
        this.burstPos[i * 3] += this.burstVel[i * 3] * dt;
        this.burstPos[i * 3 + 1] += this.burstVel[i * 3 + 1] * dt;
        this.burstPos[i * 3 + 2] += this.burstVel[i * 3 + 2] * dt;
      }
      (this.burstGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      if (this.burstTimer <= 0) {
        this.burstPoints.visible = false;
      }
    }
  }

  public dispose(): void {
    this.group.parent?.remove(this.group);
    this.hitPool.length = 0;
    this.meshToNode.clear();
    this.nodeById.clear();
    this.nodes.length = 0;
    this.crystalMeshes.length = 0;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
