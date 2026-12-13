import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { NOVA7_FROZEN_CAVE_PORTAL } from './TerrainBiomeSystem';
import { Nova7LandmarkInteractable } from './Nova7LandmarksProp';

export interface SubglacialCavernHandle {
  group: THREE.Group;
  colliders: StaticBoxCollider[];
  interactables: Nova7LandmarkInteractable[];
  raycastMeshes: THREE.Object3D[];
  isInsideCaveVolume: (x: number, y: number, z: number) => boolean;
  isPointInFrozenCaveZone: (x: number, z: number) => boolean;
  getZoneAt: (
    x: number,
    y: number,
    z: number
  ) => 'frozen_caves' | 'crystal_network' | 'ancient_chamber' | null;
  update: (deltaTime: number) => void;
  dispose: () => void;
}

/**
 * Enclosed 3D Frozen Cave -> Crystal Network -> Ancient Chamber built beneath NOVA-7's
 * Frozen Valley terrain ridge at (-56, 4.6, 22), extending West (-X) with real
 * ceiling/wall/floor colliders, stepped entrance ramp (0.10m treads for smooth walkability),
 * bioluminescent crystal clusters, and the Ancient Monolith chamber.
 */
export function buildSubglacialCavern(
  groundYAtPortal: number,
  enableShadows: boolean
): SubglacialCavernHandle {
  const group = new THREE.Group();
  group.name = 'nova7_frozen_cavern_3d';

  const disposables: Array<{ dispose: () => void }> = [];
  const colliders: StaticBoxCollider[] = [];
  const interactables: Nova7LandmarkInteractable[] = [];
  const raycastMeshes: THREE.Object3D[] = [];

  const px = NOVA7_FROZEN_CAVE_PORTAL.x; // -56
  const pz = NOVA7_FROZEN_CAVE_PORTAL.z; // 22
  const entryFloorY = Number.isFinite(groundYAtPortal)
    ? groundYAtPortal
    : NOVA7_FROZEN_CAVE_PORTAL.surfaceY; // ~4.6
  const caveFloorY = entryFloorY - 6.0; // ~-1.4
  const rampRunSteps = 60;
  const rampStartX = px - 2.0; // -58
  const rampStepRun = 0.24; // 60 * 0.24 = 14.4m run -> ends at -72.4
  const rampEndX = rampStartX - rampRunSteps * rampStepRun;

  // Materials
  const basaltRockMat = new THREE.MeshStandardMaterial({
    color: 0x1e2636,
    roughness: 0.88,
    metalness: 0.14,
  });
  const cavernIceMat = new THREE.MeshStandardMaterial({
    color: 0x4b7ea6,
    emissive: 0x0b2a47,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.12,
  });
  const crystalGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.55,
    roughness: 0.18,
    metalness: 0.2,
  });
  const ancientObsidianMat = new THREE.MeshStandardMaterial({
    color: 0x111524,
    roughness: 0.28,
    metalness: 0.72,
  });
  const ancientGoldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xd97706,
    emissiveIntensity: 1.45,
    roughness: 0.24,
    metalness: 0.4,
  });
  const flareMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  disposables.push(
    basaltRockMat,
    cavernIceMat,
    crystalGlowMat,
    ancientObsidianMat,
    ancientGoldGlowMat,
    flareMat
  );

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const addBoxColliderMesh = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    tagId?: string,
    tagLabel?: string
  ) => {
    const geo = trackGeo(new THREE.BoxGeometry(sx, sy, sz));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = true;
    if (tagId && tagLabel) {
      mesh.userData.landmarkId = tagId;
      mesh.userData.landmarkName = tagLabel;
      raycastMeshes.push(mesh);
    }
    group.add(mesh);

    colliders.push({
      minX: cx - sx * 0.5,
      minY: cy - sy * 0.5,
      minZ: cz - sz * 0.5,
      maxX: cx + sx * 0.5,
      maxY: cy + sy * 0.5,
      maxZ: cz + sz * 0.5,
    });
    return mesh;
  };

  // ------------------------------------------------------------------
  // 1. FROZEN CAVE ARCHWAY PORTAL (-57, 4.6, 22)
  // ------------------------------------------------------------------
  const jambH = 5.4;
  addBoxColliderMesh(px - 2.6, entryFloorY + jambH * 0.5 - 0.5, pz - 4.1, 4.4, jambH, 1.8, basaltRockMat);
  addBoxColliderMesh(px - 2.6, entryFloorY + jambH * 0.5 - 0.5, pz + 4.1, 4.4, jambH, 1.8, basaltRockMat);
  // Portal lintel arch overhang (clear headroom 4.2m above entry floor)
  addBoxColliderMesh(px - 3.0, entryFloorY + 4.7, pz, 5.2, 1.6, 10.0, cavernIceMat, 'frozen_caves', 'Frozen Cave Entrance');

  // Portal beacon flares flanking mouth
  const flareGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 8));
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(flareGeo, flareMat);
    post.position.set(px - 0.5, entryFloorY + 0.45, pz + s * 3.1);
    group.add(post);
  }

  // ------------------------------------------------------------------
  // 2. STEPPED DESCENT TUNNEL (smooth 0.10m treads from entryFloorY -> caveFloorY)
  // ------------------------------------------------------------------
  const tunnelHalfW = 3.2;
  const wallT = 1.6;
  const totalDrop = entryFloorY - caveFloorY; // 6.0m
  const stepDrop = totalDrop / rampRunSteps; // 0.10m <= stepAllowance (0.12m)

  for (let i = 0; i < rampRunSteps; i++) {
    const treadCenterX = rampStartX - (i + 0.5) * rampStepRun;
    const treadTopY = entryFloorY - (i + 1) * stepDrop;
    const slabThickness = 0.8;
    // Collider-only tread step (no 60 draw calls; one visual sloped floor below)
    colliders.push({
      minX: treadCenterX - rampStepRun * 0.6,
      minY: treadTopY - slabThickness,
      minZ: pz - tunnelHalfW,
      maxX: treadCenterX + rampStepRun * 0.6,
      maxY: treadTopY,
      maxZ: pz + tunnelHalfW,
    });
  }

  // Visual inclined floor ramp matching the stepped collider path
  const rampDx = rampStartX - rampEndX;
  const rampLen = Math.hypot(rampDx, totalDrop);
  const rampAngle = Math.atan2(totalDrop, rampDx);
  const rampVisGeo = trackGeo(new THREE.BoxGeometry(rampLen + 0.4, 0.65, tunnelHalfW * 2));
  const rampVis = new THREE.Mesh(rampVisGeo, cavernIceMat);
  rampVis.position.set(
    (rampStartX + rampEndX) * 0.5,
    (entryFloorY + caveFloorY) * 0.5 - 0.35,
    pz
  );
  rampVis.rotation.z = rampAngle;
  rampVis.receiveShadow = true;
  group.add(rampVis);

  // Tunnel side walls & sloping ceiling shell
  const tunnelSpan = rampStartX - rampEndX + 2.0;
  const tunnelMidX = (rampStartX + rampEndX) * 0.5;
  const tunnelMidY = (entryFloorY + caveFloorY) * 0.5;
  addBoxColliderMesh(
    tunnelMidX,
    tunnelMidY + 1.2,
    pz - tunnelHalfW - wallT * 0.5,
    tunnelSpan,
    10.5,
    wallT,
    basaltRockMat
  );
  addBoxColliderMesh(
    tunnelMidX,
    tunnelMidY + 1.2,
    pz + tunnelHalfW + wallT * 0.5,
    tunnelSpan,
    10.5,
    wallT,
    basaltRockMat
  );
  // Sloped tunnel roof
  const roofGeo = trackGeo(new THREE.BoxGeometry(rampLen + 2.0, 1.4, tunnelHalfW * 2 + wallT * 2));
  const tunnelRoof = new THREE.Mesh(roofGeo, basaltRockMat);
  tunnelRoof.position.set(tunnelMidX, tunnelMidY + 4.9, pz);
  tunnelRoof.rotation.z = rampAngle;
  group.add(tunnelRoof);
  colliders.push({
    minX: rampEndX - 1.0,
    minY: entryFloorY + 4.0,
    minZ: pz - tunnelHalfW - 1.0,
    maxX: rampStartX + 1.0,
    maxY: entryFloorY + 6.0,
    maxZ: pz + tunnelHalfW + 1.0,
  });

  // ------------------------------------------------------------------
  // 3. CRYSTAL NETWORK CAVERN (x: -72.4 .. -94.4, z: 12 .. 32)
  // ------------------------------------------------------------------
  const cryMinX = rampEndX - 22.0; // -94.4
  const cryMaxX = rampEndX; // -72.4
  const cryCenterX = (cryMinX + cryMaxX) * 0.5;
  const cryHalfZ = 9.5;
  const cryCeilY = caveFloorY + 5.6;

  // Main cavern floor + ceiling
  addBoxColliderMesh(cryCenterX, caveFloorY - 0.5, pz, 22.4, 1.0, cryHalfZ * 2 + 2.0, basaltRockMat);
  addBoxColliderMesh(cryCenterX, cryCeilY + 0.8, pz, 22.4, 1.6, cryHalfZ * 2 + 2.0, basaltRockMat);

  // North & South cavern walls
  addBoxColliderMesh(cryCenterX, caveFloorY + 2.8, pz - cryHalfZ - 0.8, 22.4, 6.2, 1.6, cavernIceMat);
  addBoxColliderMesh(cryCenterX, caveFloorY + 2.8, pz + cryHalfZ + 0.8, 22.4, 6.2, 1.6, cavernIceMat);

  // East end walls framing tunnel opening
  addBoxColliderMesh(cryMaxX + 0.8, caveFloorY + 2.8, pz - 6.35, 1.6, 6.2, 6.3, basaltRockMat);
  addBoxColliderMesh(cryMaxX + 0.8, caveFloorY + 2.8, pz + 6.35, 1.6, 6.2, 6.3, basaltRockMat);

  // Glowing Crystal Network spires along cave ribs
  const spireGeo = trackGeo(new THREE.ConeGeometry(0.45, 2.4, 5));
  spireGeo.translate(0, 1.2, 0);
  const crySpots: Array<[number, number, number, number]> = [
    [cryCenterX + 6, pz - 7.5, 1.1, 0.3],
    [cryCenterX + 1, pz + 7.6, 1.35, -0.35],
    [cryCenterX - 5, pz - 7.8, 1.5, 0.25],
    [cryCenterX - 8, pz + 7.4, 1.2, -0.28],
    [cryCenterX - 2, pz - 3.6, 0.95, 0.14],
  ];
  for (const [cx, cz, sc, tilt] of crySpots) {
    const spire = new THREE.Mesh(spireGeo, crystalGlowMat);
    spire.position.set(cx, caveFloorY, cz);
    spire.scale.setScalar(sc);
    spire.rotation.x = tilt;
    spire.userData.landmarkId = 'crystal_network';
    spire.userData.landmarkName = 'Subglacial Crystal Network';
    raycastMeshes.push(spire);
    group.add(spire);
  }

  // ------------------------------------------------------------------
  // 4. ANCIENT CHAMBER (x: -94.4 .. -112.4, z: 14 .. 30)
  // ------------------------------------------------------------------
  const ancMinX = cryMinX - 18.0; // -112.4
  const ancMaxX = cryMinX; // -94.4
  const ancCenterX = (ancMinX + ancMaxX) * 0.5;
  const ancHalfZ = 8.0;
  const ancCeilY = caveFloorY + 6.4;

  // Floor & high vaulted ceiling
  addBoxColliderMesh(ancCenterX, caveFloorY - 0.5, pz, 18.2, 1.0, ancHalfZ * 2 + 2.0, ancientObsidianMat);
  addBoxColliderMesh(ancCenterX, ancCeilY + 0.8, pz, 18.2, 1.6, ancHalfZ * 2 + 2.0, basaltRockMat);

  // West back wall + North/South walls + divider archway walls
  addBoxColliderMesh(ancMinX - 0.8, caveFloorY + 3.2, pz, 1.6, 7.0, ancHalfZ * 2 + 2.0, ancientObsidianMat);
  addBoxColliderMesh(ancCenterX, caveFloorY + 3.2, pz - ancHalfZ - 0.8, 18.2, 7.0, 1.6, ancientObsidianMat);
  addBoxColliderMesh(ancCenterX, caveFloorY + 3.2, pz + ancHalfZ + 0.8, 18.2, 7.0, 1.6, ancientObsidianMat);
  addBoxColliderMesh(ancMaxX, caveFloorY + 3.2, pz - 5.9, 1.2, 7.0, 4.2, ancientObsidianMat);
  addBoxColliderMesh(ancMaxX, caveFloorY + 3.2, pz + 5.9, 1.2, 7.0, 4.2, ancientObsidianMat);

  // Ancient stepped dais + floating resonant obelisk centerpiece
  addBoxColliderMesh(ancCenterX - 1.0, caveFloorY + 0.18, pz, 5.2, 0.36, 5.2, basaltRockMat);
  const daisRingGeo = trackGeo(new THREE.TorusGeometry(2.6, 0.14, 8, 28));
  daisRingGeo.rotateX(Math.PI * 0.5);
  const daisRing = new THREE.Mesh(daisRingGeo, ancientGoldGlowMat);
  daisRing.position.set(ancCenterX - 1.0, caveFloorY + 0.4, pz);
  group.add(daisRing);

  const obeliskPivot = new THREE.Group();
  obeliskPivot.position.set(ancCenterX - 1.0, caveFloorY + 2.75, pz);
  const obeliskGeo = trackGeo(new THREE.OctahedronGeometry(1.15, 0));
  obeliskGeo.scale(0.65, 1.75, 0.65);
  const obeliskMesh = new THREE.Mesh(obeliskGeo, ancientObsidianMat);
  obeliskMesh.userData.landmarkId = 'ancient_chamber';
  obeliskMesh.userData.landmarkName = 'Ancient Resonance Monolith';
  raycastMeshes.push(obeliskMesh);
  obeliskPivot.add(obeliskMesh);

  const haloGeo = trackGeo(new THREE.TorusGeometry(1.55, 0.07, 8, 24));
  const haloMesh = new THREE.Mesh(haloGeo, ancientGoldGlowMat);
  haloMesh.rotation.x = Math.PI * 0.35;
  obeliskPivot.add(haloMesh);
  group.add(obeliskPivot);

  colliders.push({
    minX: ancCenterX - 2.0,
    minY: caveFloorY + 0.36,
    minZ: pz - 1.0,
    maxX: ancCenterX,
    maxY: caveFloorY + 4.8,
    maxZ: pz + 1.0,
  });

  // Interior lighting (2 unshadowed PointLights covering Crystal Network & Ancient Chamber)
  const crystalLight = new THREE.PointLight(0x38bdf8, 8.5, 28, 1.5);
  crystalLight.position.set(cryCenterX, caveFloorY + 4.2, pz);
  group.add(crystalLight);

  const ancientLight = new THREE.PointLight(0xf59e0b, 7.5, 26, 1.5);
  ancientLight.position.set(ancCenterX - 1.0, caveFloorY + 4.8, pz);
  group.add(ancientLight);

  interactables.push(
    {
      id: 'frozen_caves',
      name: 'Frozen Cave Entrance',
      subtitle: 'Subglacial Tunnel Descending Westward',
      position: { x: px - 2.0, y: entryFloorY + 1.2, z: pz },
      radius: 7.0,
      researchEntryId: 'frozen_caves',
    },
    {
      id: 'crystal_network',
      name: 'Crystal Network',
      subtitle: 'Bioluminescent Piezo-Lattice Cavern',
      position: { x: cryCenterX, y: caveFloorY + 1.5, z: pz },
      radius: 10.5,
      researchEntryId: 'crystal_network',
    },
    {
      id: 'ancient_chamber',
      name: 'Ancient Chamber',
      subtitle: 'Pre-Human Obsidian Harmonic Vault',
      position: { x: ancCenterX - 1.0, y: caveFloorY + 1.8, z: pz },
      radius: 9.5,
      researchEntryId: 'ancient_chamber',
    }
  );

  const isInsideCaveVolume = (x: number, y: number, z: number): boolean => {
    // Portal mouth & descent tunnel threshold
    if (
      x <= px - 0.6 &&
      x >= rampEndX - 0.5 &&
      z >= pz - 3.9 &&
      z <= pz + 3.9 &&
      y <= entryFloorY + 4.4
    ) {
      return true;
    }
    // Crystal Network + Ancient Chamber enclosed cavern volume
    if (
      x <= rampEndX &&
      x >= ancMinX - 1.2 &&
      z >= pz - cryHalfZ - 0.4 &&
      z <= pz + cryHalfZ + 0.4 &&
      y <= ancCeilY + 0.5
    ) {
      return true;
    }
    return false;
  };

  const isPointInFrozenCaveZone = (x: number, z: number): boolean => {
    return (
      x <= px - 0.6 &&
      x >= ancMinX - 1.2 &&
      z >= pz - cryHalfZ - 0.4 &&
      z <= pz + cryHalfZ + 0.4
    );
  };

  const getZoneAt = (
    x: number,
    y: number,
    z: number
  ): 'frozen_caves' | 'crystal_network' | 'ancient_chamber' | null => {
    if (!isInsideCaveVolume(x, y, z)) return null;
    if (x <= ancMaxX) return 'ancient_chamber';
    if (x <= rampEndX) return 'crystal_network';
    return 'frozen_caves';
  };

  let elapsed = 0;

  return {
    group,
    colliders,
    interactables,
    raycastMeshes,
    isInsideCaveVolume,
    isPointInFrozenCaveZone,
    getZoneAt,
    update(deltaTime: number) {
      elapsed += deltaTime;
      obeliskPivot.rotation.y += deltaTime * 0.55;
      obeliskPivot.position.y = caveFloorY + 2.75 + Math.sin(elapsed * 1.8) * 0.14;
      haloMesh.rotation.z += deltaTime * 0.7;
    },
    dispose() {
      group.parent?.remove(group);
      for (const d of disposables) {
        d.dispose();
      }
      disposables.length = 0;
    },
  };
}
