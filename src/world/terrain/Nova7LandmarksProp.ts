import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { NOVA7_LANDMARK_COORDS } from './TerrainBiomeSystem';

export interface Nova7LandmarkInteractable {
  id: string;
  name: string;
  subtitle: string;
  position: Vec3;
  radius: number;
  researchEntryId?: string;
}

export interface Nova7LandmarksHandle {
  group: THREE.Group;
  colliders: StaticBoxCollider[];
  interactables: Nova7LandmarkInteractable[];
  raycastMeshes: THREE.Object3D[];
  update: (deltaTime: number) => void;
  dispose: () => void;
}

/**
 * Authored composite PBR 3D landmark structures grounded flush on NOVA-7's non-voxel
 * surface plateaus: Research Laboratory, Signal Ridge Relay Pylon, Communication Array,
 * and Abandoned Hangar.
 */
export function buildNova7Landmarks(
  getHeight: (x: number, z: number) => number | null,
  enableShadows: boolean
): Nova7LandmarksHandle {
  const group = new THREE.Group();
  group.name = 'nova7_surface_landmarks';

  const disposables: Array<{ dispose: () => void }> = [];
  const colliders: StaticBoxCollider[] = [];
  const interactables: Nova7LandmarkInteractable[] = [];
  const raycastMeshes: THREE.Object3D[] = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xd5dfe8,
    roughness: 0.45,
    metalness: 0.58,
  });
  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.62,
    metalness: 0.72,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.55,
    metalness: 0.28,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });
  disposables.push(hullMat, darkFrameMat, hazardMat, cyanGlowMat, amberGlowMat);

  const registerMesh = (mesh: THREE.Mesh, landmarkId: string, label: string) => {
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = enableShadows;
    mesh.userData.landmarkId = landmarkId;
    mesh.userData.landmarkName = label;
    raycastMeshes.push(mesh);
  };

  // ------------------------------------------------------------------
  // 1. RESEARCH LABORATORY (74, -86)
  // ------------------------------------------------------------------
  {
    const { x, z } = NOVA7_LANDMARK_COORDS.researchLaboratory;
    const y = getHeight(x, z) ?? 7.2;
    const lab = new THREE.Group();
    lab.name = 'landmark_research_laboratory';
    lab.position.set(x, y, z);

    const plinthGeo = new THREE.CylinderGeometry(7.8, 8.6, 0.7, 12);
    const domeGeo = new THREE.SphereGeometry(5.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const ribGeo = new THREE.TorusGeometry(5.25, 0.18, 8, 24, Math.PI);
    const windowStripGeo = new THREE.CylinderGeometry(5.32, 5.32, 0.42, 20, 1, true);
    const tankGeo = new THREE.CylinderGeometry(0.65, 0.65, 2.8, 12);
    const mastGeo = new THREE.CylinderGeometry(0.1, 0.15, 5.2, 8);
    disposables.push(plinthGeo, domeGeo, ribGeo, windowStripGeo, tankGeo, mastGeo);

    const plinth = new THREE.Mesh(plinthGeo, darkFrameMat);
    plinth.position.y = 0.25;
    registerMesh(plinth, 'research_laboratory', 'Helios-4 Research Laboratory');
    lab.add(plinth);

    const dome = new THREE.Mesh(domeGeo, hullMat);
    dome.position.y = 0.55;
    registerMesh(dome, 'research_laboratory', 'Helios-4 Research Laboratory');
    lab.add(dome);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, darkFrameMat);
      rib.position.y = 0.55;
      rib.rotation.y = (i * Math.PI) / 3;
      registerMesh(rib, 'research_laboratory', 'Helios-4 Research Laboratory');
      lab.add(rib);
    }

    const win = new THREE.Mesh(windowStripGeo, cyanGlowMat);
    win.position.y = 1.65;
    lab.add(win);

    for (let s = -1; s <= 1; s += 2) {
      const tank = new THREE.Mesh(tankGeo, hazardMat);
      tank.position.set(s * 6.0, 1.9, 1.8);
      registerMesh(tank, 'research_laboratory', 'Cryo Telemetry Manifold');
      lab.add(tank);
    }

    const mast = new THREE.Mesh(mastGeo, darkFrameMat);
    mast.position.set(-4.2, 3.1, -3.5);
    registerMesh(mast, 'research_laboratory', 'Lab Telemetry Spire');
    lab.add(mast);

    group.add(lab);
    colliders.push({
      minX: x - 6.8,
      minY: y - 0.5,
      minZ: z - 6.8,
      maxX: x + 6.8,
      maxY: y + 5.8,
      maxZ: z + 6.8,
    });
    interactables.push({
      id: 'research_laboratory',
      name: 'Research Laboratory',
      subtitle: 'Helios-Four Cryo-Geology Annex',
      position: { x, y: y + 2.0, z },
      radius: 10.5,
      researchEntryId: 'research_laboratory',
    });
  }

  // ------------------------------------------------------------------
  // 2. SIGNAL RIDGE RELAY PYLON (-42, -74)
  // ------------------------------------------------------------------
  let relayDishPivot: THREE.Group | null = null;
  {
    const { x, z } = NOVA7_LANDMARK_COORDS.signalRidgeRelay;
    const y = getHeight(x, z) ?? 10.6;
    const relay = new THREE.Group();
    relay.name = 'landmark_signal_ridge_relay';
    relay.position.set(x, y, z);

    const padGeo = new THREE.CylinderGeometry(3.4, 3.9, 0.55, 8);
    const legGeo = new THREE.CylinderGeometry(0.16, 0.26, 6.2, 8);
    const dishGeo = new THREE.SphereGeometry(1.45, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.36);
    const beaconGeo = new THREE.OctahedronGeometry(0.28, 0);
    disposables.push(padGeo, legGeo, dishGeo, beaconGeo);

    const pad = new THREE.Mesh(padGeo, darkFrameMat);
    pad.position.y = 0.2;
    registerMesh(pad, 'signal_ridge_relay', 'Signal Ridge Relay Pylon');
    relay.add(pad);

    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(legGeo, hullMat);
      leg.position.set(Math.cos(ang) * 1.15, 3.1, Math.sin(ang) * 1.15);
      leg.rotation.z = Math.cos(ang) * 0.24;
      leg.rotation.x = -Math.sin(ang) * 0.24;
      registerMesh(leg, 'signal_ridge_relay', 'Signal Ridge Relay Pylon');
      relay.add(leg);
    }

    relayDishPivot = new THREE.Group();
    relayDishPivot.position.set(0, 6.0, 0);
    const dish = new THREE.Mesh(dishGeo, hullMat);
    dish.rotation.x = Math.PI * 0.72;
    registerMesh(dish, 'signal_ridge_relay', 'Signal Ridge Relay Dish');
    relayDishPivot.add(dish);

    const beacon = new THREE.Mesh(beaconGeo, amberGlowMat);
    beacon.position.y = 1.05;
    relayDishPivot.add(beacon);
    relay.add(relayDishPivot);

    group.add(relay);
    colliders.push({
      minX: x - 3.4,
      minY: y - 0.5,
      minZ: z - 3.4,
      maxX: x + 3.4,
      maxY: y + 6.8,
      maxZ: z + 3.4,
    });
    interactables.push({
      id: 'signal_ridge_relay',
      name: 'Signal Ridge Relay',
      subtitle: 'High-Altitude Atmospheric Transponder',
      position: { x, y: y + 2.2, z },
      radius: 7.5,
      researchEntryId: 'signal_ridge_relay',
    });
  }

  // ------------------------------------------------------------------
  // 3. NORTHERN COMMUNICATION ARRAY (18, -138)
  // ------------------------------------------------------------------
  let commsDishGroup: THREE.Group | null = null;
  {
    const { x, z } = NOVA7_LANDMARK_COORDS.communicationArray;
    const y = getHeight(x, z) ?? 9.4;
    const arr = new THREE.Group();
    arr.name = 'landmark_communication_array';
    arr.position.set(x, y, z);

    const bunkerGeo = new THREE.BoxGeometry(9.0, 1.4, 7.2);
    const pylonGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.6, 10);
    const dishGeo = new THREE.SphereGeometry(2.8, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const feedGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8);
    const stripGeo = new THREE.BoxGeometry(5.2, 0.35, 0.25);
    disposables.push(bunkerGeo, pylonGeo, dishGeo, feedGeo, stripGeo);

    const bunker = new THREE.Mesh(bunkerGeo, darkFrameMat);
    bunker.position.y = 0.65;
    registerMesh(bunker, 'communication_array', 'Deep-Space Communication Array');
    arr.add(bunker);

    const strip = new THREE.Mesh(stripGeo, cyanGlowMat);
    strip.position.set(0, 0.9, 3.65);
    arr.add(strip);

    commsDishGroup = new THREE.Group();
    commsDishGroup.position.set(0, 4.4, 0);

    for (const side of [-2.4, 2.4]) {
      const pylon = new THREE.Mesh(pylonGeo, hullMat);
      pylon.position.set(side, 2.8, 0);
      registerMesh(pylon, 'communication_array', 'Array Support Pylon');
      arr.add(pylon);

      const dish = new THREE.Mesh(dishGeo, hullMat);
      dish.position.set(side, 0.6, 0);
      dish.rotation.x = -Math.PI * 0.65;
      registerMesh(dish, 'communication_array', 'Deep-Space Parabolic Dish');
      commsDishGroup.add(dish);

      const feed = new THREE.Mesh(feedGeo, hazardMat);
      feed.position.set(side, 1.85, 0.9);
      feed.rotation.x = Math.PI * 0.35;
      commsDishGroup.add(feed);
    }
    arr.add(commsDishGroup);

    group.add(arr);
    colliders.push({
      minX: x - 4.8,
      minY: y - 0.5,
      minZ: z - 4.0,
      maxX: x + 4.8,
      maxY: y + 6.8,
      maxZ: z + 4.0,
    });
    interactables.push({
      id: 'communication_array',
      name: 'Communication Array',
      subtitle: 'Deep-Space Telemetry Uplink Station',
      position: { x, y: y + 2.5, z },
      radius: 9.5,
      researchEntryId: 'communication_array',
    });
  }

  // ------------------------------------------------------------------
  // 4. ABANDONED HANGAR (84, 88)
  // ------------------------------------------------------------------
  let hangarBeaconMesh: THREE.Mesh | null = null;
  {
    const { x, z } = NOVA7_LANDMARK_COORDS.abandonedHangar;
    const y = getHeight(x, z) ?? 6.2;
    const hangar = new THREE.Group();
    hangar.name = 'landmark_abandoned_hangar';
    hangar.position.set(x, y, z);

    const apronGeo = new THREE.BoxGeometry(16, 0.45, 13);
    const archGeo = new THREE.TorusGeometry(6.2, 0.36, 8, 22, Math.PI);
    const wingGeo = new THREE.BoxGeometry(4.8, 0.32, 2.4);
    const crateGeo = new THREE.BoxGeometry(1.5, 1.15, 1.3);
    const strobeGeo = new THREE.SphereGeometry(0.24, 10, 8);
    disposables.push(apronGeo, archGeo, wingGeo, crateGeo, strobeGeo);

    const apron = new THREE.Mesh(apronGeo, darkFrameMat);
    apron.position.y = 0.15;
    registerMesh(apron, 'abandoned_hangar', 'Abandoned Hangar Apron');
    hangar.add(apron);

    for (const rz of [-4.6, -1.6, 1.6, 4.6]) {
      const arch = new THREE.Mesh(archGeo, hullMat);
      arch.position.set(0, 0.35, rz);
      if (rz === 4.6) {
        arch.rotation.z = 0.14; // Collapsed structural twist on front bay arch
      }
      registerMesh(arch, 'abandoned_hangar', 'Hangar Structural Rib');
      hangar.add(arch);
    }

    const wreckedWing = new THREE.Mesh(wingGeo, hazardMat);
    wreckedWing.position.set(-2.2, 0.72, 0.6);
    wreckedWing.rotation.set(0.12, 0.48, -0.18);
    registerMesh(wreckedWing, 'abandoned_hangar', 'Salvageable Shuttle Wing');
    hangar.add(wreckedWing);

    const cratePositions: Array<[number, number, number]> = [
      [3.6, 0.9, -2.5],
      [4.2, 0.9, 2.2],
      [-4.4, 0.9, -3.1],
    ];
    for (const [cx, cy, cz] of cratePositions) {
      const crate = new THREE.Mesh(crateGeo, darkFrameMat);
      crate.position.set(cx, cy, cz);
      registerMesh(crate, 'abandoned_hangar', 'Helios Cargo Container');
      hangar.add(crate);
    }

    hangarBeaconMesh = new THREE.Mesh(strobeGeo, amberGlowMat);
    hangarBeaconMesh.position.set(5.8, 1.75, 4.8);
    hangar.add(hangarBeaconMesh);

    group.add(hangar);
    colliders.push(
      {
        minX: x - 7.8,
        minY: y - 0.5,
        minZ: z - 6.5,
        maxX: x - 5.4,
        maxY: y + 6.4,
        maxZ: z + 6.5,
      },
      {
        minX: x + 5.4,
        minY: y - 0.5,
        minZ: z - 6.5,
        maxX: x + 7.8,
        maxY: y + 6.4,
        maxZ: z + 6.5,
      }
    );
    interactables.push({
      id: 'abandoned_hangar',
      name: 'Abandoned Hangar',
      subtitle: 'Collapsed Shuttle Bay & Salvage Apron',
      position: { x, y: y + 1.8, z },
      radius: 11.5,
      researchEntryId: 'abandoned_hangar',
    });
  }

  let elapsed = 0;

  return {
    group,
    colliders,
    interactables,
    raycastMeshes,
    update(deltaTime: number) {
      elapsed += deltaTime;
      if (relayDishPivot) {
        relayDishPivot.rotation.y += deltaTime * 0.45;
      }
      if (commsDishGroup) {
        commsDishGroup.rotation.y = Math.sin(elapsed * 0.25) * 0.35;
      }
      if (hangarBeaconMesh) {
        const pulse = 0.6 + 0.8 * Math.max(0, Math.sin(elapsed * 3.8));
        (hangarBeaconMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
      }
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
