import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { SkyEnvironment } from '../SkyEnvironment';
import { TerrainChunkManager } from './chunks/TerrainChunkManager';
import {
  buildNova7Landmarks,
  Nova7LandmarksHandle,
} from './Nova7LandmarksProp';

export interface TerrainPrototypeSceneHandle {
  group: THREE.Group;
  terrainMesh: THREE.Mesh | null;
  staticColliders: StaticBoxCollider[];
  landmarks: Nova7LandmarksHandle | null;
  skyEnvironment: SkyEnvironment | null;
  setSpaceflightAtmosphere: (spaceflight: boolean, scene: THREE.Scene) => void;
  setUndergroundAtmosphere: (underground: boolean, scene: THREE.Scene) => void;
  setCryoParticleScale: (scale: number) => void;
  update: (deltaTime: number, focusPos?: Vec3) => void;
  dispose: (scene: THREE.Scene) => void;
}

const MAX_CRYO_PARTICLES = 240;

/**
 * Builds the NOVA-7 3x3 multi-chunk surface atmosphere & environmental props:
 * - Uses full SkyEnvironment (ringed gas giant, starfield, 3-point exoplanet lighting) in browser
 *   and falls back cleanly in Node headless tests.
 * - Mounts deterministic crystal spires + NOVA-7 outer facilities (Research Lab, Signal Ridge Relay,
 *   Communication Array, Abandoned Hangar) grounded flush onto multi-chunk terrain heights.
 * - Updates pre-allocated wind-blown atmospheric cryo-dust particles around the player focus.
 */
export function createTerrainPrototypeScene(
  scene: THREE.Scene,
  chunkManager: TerrainChunkManager,
  enableShadows: boolean
): TerrainPrototypeSceneHandle {
  const group = new THREE.Group();
  group.name = 'nova7_terrain_prototype_scene';

  const disposables: Array<{ dispose: () => void }> = [];
  const staticColliders: StaticBoxCollider[] = [];

  const prevBackground = scene.background;
  const prevFog = scene.fog;

  let skyEnvironment: SkyEnvironment | null = null;
  let fallbackSun: THREE.DirectionalLight | null = null;

  if (typeof document !== 'undefined') {
    skyEnvironment = new SkyEnvironment(scene, enableShadows);
  } else {
    scene.background = new THREE.Color(0x070d1e);
    scene.fog = new THREE.FogExp2(0x111c38, 0.0105);

    const skyGeo = new THREE.SphereGeometry(360, 20, 12);
    const skyMat = new THREE.MeshBasicMaterial({
      color: 0x132444,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    group.add(skyDome);
    disposables.push(skyGeo, skyMat);

    const ambientLight = new THREE.AmbientLight(0xa4c2e6, 0.36);
    group.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight(0x7ca6e8, 0x241c36, 0.9);
    hemiLight.position.set(0, 60, 0);
    group.add(hemiLight);
    fallbackSun = new THREE.DirectionalLight(0xffe2be, 2.2);
    fallbackSun.position.set(34, 42, -38);
    group.add(fallbackSun);
  }

  // Mount deterministic multi-chunk terrain group
  chunkManager.initialize(group);

  // Decorative environmental crystal outcrops grounded across NOVA-7 regions
  const iceSpireGeo = new THREE.ConeGeometry(0.65, 2.8, 6);
  iceSpireGeo.translate(0, 1.4, 0);
  const iceSpireMat = new THREE.MeshStandardMaterial({
    color: 0x8fd6ff,
    roughness: 0.3,
    metalness: 0.08,
    emissive: 0x0e7490,
    emissiveIntensity: 0.48,
  });
  const plinthGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c73,
    roughness: 0.86,
    metalness: 0.12,
  });
  disposables.push(iceSpireGeo, iceSpireMat, plinthGeo, plinthMat);

  const spireSpots: Array<{ x: number; z: number; scale: number; rotY: number }> = [
    // Landing Basin rim outcrops
    { x: -16, z: -14, scale: 1.15, rotY: 0.4 },
    { x: 22, z: -18, scale: 1.35, rotY: 1.2 },
    { x: -20, z: 14, scale: 1.0, rotY: 2.1 },
    { x: 24, z: 14, scale: 1.25, rotY: 0.9 },
    // Crystal Fields eastern spires
    { x: 64, z: 10, scale: 1.6, rotY: 0.7 },
    { x: 82, z: 24, scale: 1.9, rotY: 1.6 },
    { x: 92, z: 4, scale: 1.45, rotY: 2.3 },
    { x: 70, z: -10, scale: 1.35, rotY: 0.2 },
    // Outer glacial ridges
    { x: -8, z: -112, scale: 1.45, rotY: 0.7 },
    { x: 108, z: -104, scale: 1.3, rotY: 1.8 },
    { x: -116, z: 106, scale: 1.4, rotY: 2.5 },
  ];

  for (let i = 0; i < spireSpots.length; i++) {
    const spot = spireSpots[i];
    const sample = chunkManager.sampleSurface(spot.x, spot.z);
    if (!sample.inBounds || sample.height === null) continue;

    const cluster = new THREE.Group();
    cluster.position.set(spot.x, sample.height - 0.15, spot.z);
    cluster.rotation.y = spot.rotY;

    const rockBase = new THREE.Mesh(plinthGeo, plinthMat);
    rockBase.scale.set(1.25 * spot.scale, 0.55 * spot.scale, 1.15 * spot.scale);
    rockBase.position.y = 0.2 * spot.scale;
    rockBase.castShadow = enableShadows;
    rockBase.receiveShadow = enableShadows;
    cluster.add(rockBase);

    const mainSpire = new THREE.Mesh(iceSpireGeo, iceSpireMat);
    mainSpire.scale.setScalar(spot.scale);
    mainSpire.rotation.z = 0.08;
    mainSpire.castShadow = enableShadows;
    cluster.add(mainSpire);

    const sideSpire = new THREE.Mesh(iceSpireGeo, iceSpireMat);
    sideSpire.scale.setScalar(spot.scale * 0.62);
    sideSpire.position.set(0.55 * spot.scale, 0, 0.25 * spot.scale);
    sideSpire.rotation.z = -0.26;
    sideSpire.castShadow = enableShadows;
    cluster.add(sideSpire);

    group.add(cluster);

    const r = 1.28 * spot.scale;
    staticColliders.push({
      minX: spot.x - r,
      minY: sample.height - 0.85,
      minZ: spot.z - r,
      maxX: spot.x + r,
      maxY: sample.height + 2.5 * spot.scale,
      maxZ: spot.z + r,
    });
  }

  // Survey marker beacon near spawn plateau edge
  const beaconX = 4.5;
  const beaconZ = -7.5;
  const beaconGround = chunkManager.sampleSurface(beaconX, beaconZ);
  const beaconBaseGeo = new THREE.CylinderGeometry(0.45, 0.62, 0.35, 8);
  const beaconMastGeo = new THREE.CylinderGeometry(0.09, 0.13, 1.9, 8);
  const beaconOrbGeo = new THREE.OctahedronGeometry(0.24, 0);
  const beaconMetalMat = new THREE.MeshStandardMaterial({
    color: 0xb7c7d8,
    roughness: 0.42,
    metalness: 0.65,
  });
  const beaconGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.1,
  });
  disposables.push(
    beaconBaseGeo,
    beaconMastGeo,
    beaconOrbGeo,
    beaconMetalMat,
    beaconGlowMat
  );

  let beaconOrb: THREE.Mesh | null = null;
  if (beaconGround.inBounds && beaconGround.height !== null) {
    const beaconGroup = new THREE.Group();
    beaconGroup.position.set(beaconX, beaconGround.height, beaconZ);

    const base = new THREE.Mesh(beaconBaseGeo, beaconMetalMat);
    base.position.y = 0.175;
    base.castShadow = enableShadows;
    beaconGroup.add(base);

    const mast = new THREE.Mesh(beaconMastGeo, beaconMetalMat);
    mast.position.y = 1.1;
    mast.castShadow = enableShadows;
    beaconGroup.add(mast);

    beaconOrb = new THREE.Mesh(beaconOrbGeo, beaconGlowMat);
    beaconOrb.position.y = 2.25;
    beaconGroup.add(beaconOrb);

    group.add(beaconGroup);
    staticColliders.push({
      minX: beaconX - 0.62,
      minY: beaconGround.height - 0.3,
      minZ: beaconZ - 0.62,
      maxX: beaconX + 0.62,
      maxY: beaconGround.height + 2.4,
      maxZ: beaconZ + 0.62,
    });
  }

  // Authored PBR facility landmarks (mounted for full NOVA-7 scale worlds)
  let landmarks: Nova7LandmarksHandle | null = null;
  if (chunkManager.config.chunkWidth >= 100) {
    landmarks = buildNova7Landmarks(
      (x, z) => chunkManager.getSurfaceHeightAt(x, z),
      enableShadows
    );
    group.add(landmarks.group);
    staticColliders.push(...landmarks.colliders);
  }

  // Wind-drifting atmospheric cryo-dust particles (pre-allocated Float32Array, zero GC)
  const particlePositions = new Float32Array(MAX_CRYO_PARTICLES * 3);
  const particleSpeeds = new Float32Array(MAX_CRYO_PARTICLES);
  let pSeed = 31337;
  const pRand = () => {
    pSeed = (Math.imul(pSeed, 1664525) + 1013904223) >>> 0;
    return pSeed / 4294967296;
  };
  for (let i = 0; i < MAX_CRYO_PARTICLES; i++) {
    particlePositions[i * 3] = (pRand() - 0.5) * 44;
    particlePositions[i * 3 + 1] = pRand() * 14;
    particlePositions[i * 3 + 2] = (pRand() - 0.5) * 44;
    particleSpeeds[i] = 0.65 + pRand() * 1.1;
  }
  const particleGeo = new THREE.BufferGeometry();
  const particleAttr = new THREE.BufferAttribute(particlePositions, 3);
  particleGeo.setAttribute('position', particleAttr);
  particleGeo.setDrawRange(0, MAX_CRYO_PARTICLES);

  const particleMat = new THREE.PointsMaterial({
    color: 0xcfe8ff,
    size: 0.14,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const cryoParticles = new THREE.Points(particleGeo, particleMat);
  cryoParticles.name = 'nova7_cryo_dust_particles';
  cryoParticles.frustumCulled = false;
  group.add(cryoParticles);
  disposables.push(particleGeo, particleMat);

  scene.add(group);
  const camVec = new THREE.Vector3();
  let undergroundMode = false;
  let spaceflightMode = false;

  return {
    group,
    terrainMesh: chunkManager.getChunk(0, 0)?.mesh ?? null,
    staticColliders,
    landmarks,
    skyEnvironment,
    setSpaceflightAtmosphere(active: boolean, targetScene: THREE.Scene) {
      spaceflightMode = active;
      cryoParticles.visible = !active && !undergroundMode;
      skyEnvironment?.setSpaceflightAtmosphere(active, targetScene);
    },
    setUndergroundAtmosphere(active: boolean, targetScene: THREE.Scene) {
      undergroundMode = active;
      cryoParticles.visible = !active && !spaceflightMode;
      skyEnvironment?.setUndergroundAtmosphere(active, targetScene);
    },
    setCryoParticleScale(scale: number) {
      const clamped = Math.max(0, Math.min(1, scale));
      particleGeo.setDrawRange(0, Math.round(MAX_CRYO_PARTICLES * clamped));
    },
    update(deltaTime: number, focusPos?: Vec3) {
      const fx = focusPos?.x ?? 0;
      const fy = focusPos?.y ?? 6;
      const fz = focusPos?.z ?? 0;

      if (skyEnvironment) {
        camVec.set(fx, fy, fz);
        skyEnvironment.update(deltaTime, camVec);
        if (!spaceflightMode && !undergroundMode) {
          skyEnvironment.sunLight.target.position.set(fx, fy, fz);
          skyEnvironment.sunLight.position.set(fx + 34, fy + 42, fz - 38);
          skyEnvironment.sunLight.target.updateMatrixWorld();
        }
      }

      if (beaconOrb) {
        beaconOrb.rotation.y += deltaTime * 1.1;
        beaconOrb.position.y = 2.25 + Math.sin(performance.now() * 0.0024) * 0.06;
      }

      if (landmarks) {
        landmarks.update(deltaTime);
      }

      if (cryoParticles.visible) {
        const dt = Math.min(0.05, deltaTime);
        for (let i = 0; i < MAX_CRYO_PARTICLES; i++) {
          const sp = particleSpeeds[i];
          let px = particlePositions[i * 3] + sp * 1.35 * dt;
          let py = particlePositions[i * 3 + 1] - sp * 0.18 * dt;
          let pz = particlePositions[i * 3 + 2] + sp * 0.45 * dt;

          if (px - fx > 22) px -= 44;
          else if (px - fx < -22) px += 44;
          if (pz - fz > 22) pz -= 44;
          else if (pz - fz < -22) pz += 44;
          if (py < fy - 3) py = fy + 11;
          else if (py > fy + 12) py = fy - 1;

          particlePositions[i * 3] = px;
          particlePositions[i * 3 + 1] = py;
          particlePositions[i * 3 + 2] = pz;
        }
        particleAttr.needsUpdate = true;
      }
    },
    dispose(targetScene: THREE.Scene) {
      landmarks?.dispose();
      skyEnvironment?.dispose(targetScene);
      targetScene.remove(group);
      targetScene.background = prevBackground;
      targetScene.fog = prevFog;
      for (let i = 0; i < disposables.length; i++) {
        disposables[i].dispose();
      }
      disposables.length = 0;
    },
  };
}
