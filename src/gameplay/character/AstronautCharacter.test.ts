import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { AnimationController } from '../../assets/AnimationController';
import { AssetManager } from '../../assets/AssetManager';
import { buildCorruptGlbBuffer, buildPipelineProbeGlb } from '../../assets/TestAssetFixtures';
import { AudioSystem } from '../../engine/AudioSystem';
import { CameraMode, GameState, InputSnapshot, PlayerState } from '../../engine/types';
import { SAVE_SCHEMA_VERSION } from '../persistence/PersistenceTypes';
import { CameraController } from '../../player/CameraController';
import { PlayerController, PlayerWorldQuery } from '../../player/PlayerController';
import { TerrainWorldRuntime } from '../../world/terrain/TerrainWorldRuntime';
import { AstronautAnimationStateMachine } from './AstronautAnimationState';
import { AstronautCharacter } from './AstronautCharacter';
import {
  ASTRONAUT_MODEL_ASSET_ID,
  ASTRONAUT_MODEL_URL,
} from './AstronautCharacterConfig';
import {
  ASTRONAUT_BONE_NAMES,
  ASTRONAUT_SOCKET_NAMES,
  buildNova7AstronautGlb,
} from './AstronautGlbBuilder';
import { validateAstronautRig } from './AstronautSkeletonValidator';

function makeGlbFetch(glbBuffer: ArrayBuffer, status = 200): typeof fetch {
  return (async () =>
    new Response(glbBuffer.slice(0), {
      status,
      headers: {
        'content-type': 'model/gltf-binary',
        'content-length': String(glbBuffer.byteLength),
      },
    })) as typeof fetch;
}

function makePlayerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'test-player',
    position: { x: 2, y: 6, z: 3 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0.25,
    pitch: 0.1,
    bodyYaw: 0.25,
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
    ...overrides,
  };
}

function createFlatSlopeWorld(slopeSlopeZ = 0): PlayerWorldQuery {
  const getH = (_x: number, z: number) => 6 + z * slopeSlopeZ;
  return {
    isSolidAt: () => false,
    getStaticColliders: () => [],
    getPlayableBounds: () => ({ minX: -500, maxX: 500, minZ: -500, maxZ: 500 }),
    getSurfaceHeightAt: (x, z) => getH(x, z),
    getTerrainSurfaceAt: (x, z, out) => {
      const h = getH(x, z);
      const ny = 1 / Math.hypot(1, slopeSlopeZ);
      const nz = -slopeSlopeZ * ny;
      if (out) {
        out.inBounds = true;
        out.height = h;
        out.normal.x = 0;
        out.normal.y = ny;
        out.normal.z = nz;
        return out;
      }
      return { inBounds: true, height: h, normal: { x: 0, y: ny, z: nz } };
    },
    getSurfaceAt: (x, z) => {
      const ny = 1 / Math.hypot(1, slopeSlopeZ);
      const nz = -slopeSlopeZ * ny;
      const slopeDegrees = Math.atan(Math.abs(slopeSlopeZ)) * (180 / Math.PI);
      return {
        x,
        z,
        height: getH(x, z),
        surfaceType: 'regolith',
        slopeDegrees,
        normal: { x: 0, y: ny, z: nz },
        isWalkable: true,
        biome: 'glacial_basin',
      };
    },
  };
}

// =========================================================================
// SECTION A — PRODUCTION GLB INITIALIZATION, RIG VALIDATION & FALLBACKS
// =========================================================================

test('Section A1: Bundled public/assets/characters/astronaut_nova7.glb loads cleanly via AssetManager with full humanoid skeleton & sockets', async () => {
  const diskPath = path.resolve('public/assets/characters/astronaut_nova7.glb');
  assert.equal(fs.existsSync(diskPath), true, 'Expected astronaut_nova7.glb on disk');
  const fileBytes = fs.readFileSync(diskPath);
  const glbBuffer = fileBytes.buffer.slice(
    fileBytes.byteOffset,
    fileBytes.byteOffset + fileBytes.byteLength
  );

  const scene = new THREE.Scene();
  const assets = new AssetManager();
  assert.equal(assets.registry.hasModel(ASTRONAUT_MODEL_ASSET_ID), true);
  assert.equal(
    assets.registry.getModel(ASTRONAUT_MODEL_ASSET_ID)?.url,
    ASTRONAUT_MODEL_URL
  );

  const astronaut = new AstronautCharacter(true);
  scene.add(astronaut.root);
  assert.equal(astronaut.getDiagnostics().usingFallback, true);

  const res = await astronaut.loadFromAssetManager(assets, {
    fetchImpl: makeGlbFetch(glbBuffer),
  });
  assert.equal(res.ok, true);
  assert.equal(res.usedFallback, false);
  assert.ok(res.rigValidation?.valid);

  const diag = astronaut.getDiagnostics();
  assert.equal(diag.loaded, true);
  assert.equal(diag.usingFallback, false);
  assert.equal(diag.loadStatus, 'loaded_glb');
  assert.equal(diag.skinnedMeshCount, 7);
  assert.equal(diag.boneCount, ASTRONAUT_BONE_NAMES.length);
  assert.equal(diag.socketNames.length, ASTRONAUT_SOCKET_NAMES.length);
  assert.ok(diag.boundsHeightMeters >= 1.65 && diag.boundsHeightMeters <= 2.05);
  assert.ok(diag.availableClips.includes('Idle'));
  assert.ok(diag.availableClips.includes('Walk'));
  assert.ok(diag.availableClips.includes('Run'));
  assert.ok(diag.availableClips.includes('Jump'));
  assert.ok(diag.availableClips.includes('Fall'));
  assert.ok(diag.availableClips.includes('Land'));
  assert.ok(diag.availableClips.includes('Interact'));
  assert.ok(diag.availableClips.includes('Scanner'));
  assert.ok(diag.availableClips.includes('InjuredIdle'));
  assert.equal(res.rigValidation?.rootMotionHorizontalDetected, false);

  // Socket attachment check
  const marker = new THREE.Object3D();
  assert.equal(astronaut.attachToSocket('socket_scannerMount', marker), true);
  assert.equal(marker.parent?.name, 'socket_scannerMount');
  astronaut.detachFromSocket('socket_scannerMount', marker);

  astronaut.dispose(scene);
  assets.dispose();
});

test('Section A2: Missing asset (404) and corrupt/non-humanoid GLB fall back gracefully without crashing gameplay', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();

  // 1. Missing asset (404)
  const astro404 = new AstronautCharacter(false);
  scene.add(astro404.root);
  const res404 = await astro404.loadFromAssetManager(assets, {
    maxRetries: 0,
    fetchImpl: makeGlbFetch(new ArrayBuffer(0), 404),
  });
  assert.equal(res404.ok, false);
  assert.equal(res404.usedFallback, true);
  assert.equal(astro404.getDiagnostics().usingFallback, true);
  assert.equal(astro404.getDiagnostics().loadStatus, 'fallback_on_error');
  // Must continue syncing cleanly via fallback
  astro404.sync(makePlayerState({ isMoving: true, horizontalSpeed: 3.5 }), 1 / 60, 0.06, 6);
  astro404.dispose(scene);

  // 2. Corrupt GLB binary
  const astroCorrupt = new AstronautCharacter(false);
  scene.add(astroCorrupt.root);
  const resCorrupt = await astroCorrupt.loadFromAssetManager(assets, {
    url: '/assets/characters/corrupt_test.glb',
    maxRetries: 0,
    fetchImpl: makeGlbFetch(buildCorruptGlbBuffer()),
  });
  assert.equal(resCorrupt.ok, false);
  assert.equal(resCorrupt.usedFallback, true);
  assert.equal(astroCorrupt.getDiagnostics().usingFallback, true);
  astroCorrupt.dispose(scene);

  // 3. Valid GLB that is NOT a skinned humanoid rig (probe beacon) -> validator rejects & keeps fallback
  const astroNotRig = new AstronautCharacter(false);
  scene.add(astroNotRig.root);
  const resNotRig = await astroNotRig.loadFromAssetManager(assets, {
    url: '/assets/test/not_a_character.glb',
    maxRetries: 0,
    fetchImpl: makeGlbFetch(buildPipelineProbeGlb()),
  });
  assert.equal(resNotRig.ok, false);
  assert.equal(resNotRig.usedFallback, true);
  assert.ok(resNotRig.error?.includes('SkinnedMesh'));
  astroNotRig.dispose(scene);

  // Direct validator unit check on null
  const nullVal = validateAstronautRig(null, []);
  assert.equal(nullVal.valid, false);
  assets.dispose();
});

// =========================================================================
// SECTION B — PHYSICS SEPARATION & GROUNDED SLOPE / CHUNK BEHAVIOR
// =========================================================================

test('Section B: Character visual controller never mutates authoritative physics PlayerState across idle, slope, jump, and chunk transitions', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();
  const world = createFlatSlopeWorld(0.12);
  const audio = new AudioSystem();
  const player = new PlayerController(scene, world, false);

  const loadRes = await player.initializeCharacterVisuals(assets, {
    fetchImpl: makeGlbFetch(buildNova7AstronautGlb()),
  });
  assert.equal(loadRes.ok, true);

  // Step physics across sloped terrain & a chunk boundary (x > 32)
  player.state.position.x = 31.8;
  player.state.position.z = 1.5;
  player.state.position.y = world.getSurfaceHeightAt!(31.8, 1.5)!;

  const forwardInput: InputSnapshot = {
    moveForward: 1,
    moveRight: 0,
    jumpPressed: false,
    jumpHeld: false,
    sprintHeld: true,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };

  for (let i = 0; i < 40; i++) {
    player.update(1 / 60, forwardInput, world, audio);
    assets.update(1 / 60);
  }
  assert.ok(player.state.position.x !== 31.8 || player.state.position.z < 1.5);
  assert.equal(player.character.getDiagnostics().animationState.logicalState, 'run');

  // Verify character.sync() and action triggers never alter PlayerState
  const snapshotBefore = structuredClone(player.state);
  player.character.triggerAction('scanner');
  player.character.triggerJumpSquash();
  player.character.setSurvivalStatus({ healthRatio: 0.25, oxygenWarning: 'critical' });
  player.character.sync(player.state, 1 / 60, 0, snapshotBefore.position.y);
  assert.deepEqual(player.state, snapshotBefore);

  player.dispose(scene);
  assets.dispose();
  audio.dispose();
});

// =========================================================================
// SECTION C — ANIMATION STATE MACHINE, HYSTERESIS & MISSING CLIP FALLBACK
// =========================================================================

test('Section C1: AstronautAnimationStateMachine resolves idle, walk, run, jump, fall, land, action overlays, and hysteresis accurately', () => {
  const root = new THREE.Group();
  const clipNames = ['Idle', 'Walk', 'Run', 'Jump', 'Fall', 'Land', 'Interact', 'Scanner', 'InjuredIdle'];
  const clips = clipNames.map(
    (name) =>
      new THREE.AnimationClip(name, 1.0, [
        new THREE.NumberKeyframeTrack('.position[y]', [0, 1], [0, 0.1]),
      ])
  );
  const ctrl = new AnimationController(root, clips);
  const sm = new AstronautAnimationStateMachine();
  sm.bindController(ctrl);

  assert.equal(sm.getState(), 'idle');
  assert.equal(sm.getResolvedClipName(), 'Idle');

  // Walk
  sm.update(0.1, {
    grounded: true,
    isMoving: true,
    horizontalSpeed: 4.5,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'walk');
  assert.equal(sm.getResolvedClipName(), 'Walk');

  // Hysteresis check: 5.8 m/s stays walk until >= 6.1 m/s
  sm.update(0.1, {
    grounded: true,
    isMoving: true,
    horizontalSpeed: 5.8,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'walk');

  // Enter run at 6.5 m/s
  sm.update(0.1, {
    grounded: true,
    isMoving: true,
    horizontalSpeed: 6.5,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'run');
  assert.equal(sm.getResolvedClipName(), 'Run');

  // Hysteresis on exit: 5.7 m/s holds run until below 5.55 m/s
  sm.update(0.1, {
    grounded: true,
    isMoving: true,
    horizontalSpeed: 5.7,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'run');

  // Jump -> Fall -> Land
  sm.triggerJump();
  sm.update(0.05, {
    grounded: false,
    isMoving: true,
    horizontalSpeed: 5.0,
    verticalVelocity: 7.5,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'jump');

  // Step past jumpLatchTimer while still airborne
  for (let i = 0; i < 6; i++) {
    sm.update(0.1, {
      grounded: false,
      isMoving: true,
      horizontalSpeed: 5.0,
      verticalVelocity: -4.2,
      isDead: false,
      healthRatio: 1,
      oxygenWarning: 'none',
    });
  }
  assert.equal(sm.getState(), 'fall');

  // Impact ground -> Land
  sm.triggerLand(5.2);
  sm.update(0.05, {
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'land');

  // Action overlays: Scanner & Interact
  sm.triggerAction('scanner');
  sm.update(0.05, {
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });
  assert.equal(sm.getState(), 'scanner');
  assert.equal(sm.getResolvedClipName(), 'Scanner');

  // Survival injured & oxygen warning when idle
  for (let i = 0; i < 10; i++) {
    sm.update(0.1, {
      grounded: true,
      isMoving: false,
      horizontalSpeed: 0,
      verticalVelocity: 0,
      isDead: false,
      healthRatio: 0.25,
      oxygenWarning: 'none',
    });
  }
  assert.equal(sm.getState(), 'injured_idle');
  assert.equal(sm.getResolvedClipName(), 'InjuredIdle');

  sm.update(0.1, {
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 0.8,
    oxygenWarning: 'critical',
  });
  assert.equal(sm.getState(), 'oxygen_warning');

  sm.update(0.1, {
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isDead: true,
    healthRatio: 0,
    oxygenWarning: 'depleted',
  });
  assert.equal(sm.getState(), 'dead');

  ctrl.dispose();
});

test('Section C2: Missing animation clips fall back gracefully with diagnostic warning and never fabricate nonexistent clips', () => {
  const root = new THREE.Group();
  const clips = [
    new THREE.AnimationClip('Idle', 1.0, [
      new THREE.NumberKeyframeTrack('.position[y]', [0, 1], [0, 0.05]),
    ]),
  ];
  const ctrl = new AnimationController(root, clips);
  const sm = new AstronautAnimationStateMachine();
  sm.bindController(ctrl);

  sm.update(0.1, {
    grounded: true,
    isMoving: true,
    horizontalSpeed: 7.0,
    verticalVelocity: 0,
    isDead: false,
    healthRatio: 1,
    oxygenWarning: 'none',
  });

  // Logical state is 'run', fallback clip resolved to real 'Idle' without fabricating 'Run'
  assert.equal(sm.getState(), 'run');
  assert.equal(sm.getResolvedClipName(), 'Idle');
  assert.equal(ctrl.hasClip('Run'), false);
  assert.ok(
    sm.getSnapshot().missingClipWarnings.some((w) => w.includes("'Run'"))
  );

  ctrl.dispose();
});

// =========================================================================
// SECTION D — CAMERA MODE TRANSITIONS (1P <-> 3P) WITHOUT RELOADING ASSET
// =========================================================================

test('Section D: First-person hides full body cleanly, Third-person shows full body, and toggling never reloads GLB', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();
  const astronaut = new AstronautCharacter(false);
  scene.add(astronaut.root);

  await astronaut.loadFromAssetManager(assets, {
    fetchImpl: makeGlbFetch(buildNova7AstronautGlb()),
  });
  const cacheMissesBeforeToggle = assets.getDiagnosticsSnapshot().totalCacheMisses;

  const camCtrl = new CameraController(16 / 9);
  camCtrl.setMode(CameraMode.FIRST_PERSON);
  const fpState = camCtrl.syncCharacterVisibility(GameState.PLAYING, (v) =>
    astronaut.setVisible(v)
  );
  assert.equal(fpState.fullBodyVisible, false);
  assert.equal(fpState.firstPersonHandsVisible, true);
  assert.equal(astronaut.isVisible(), false);

  camCtrl.setMode(CameraMode.THIRD_PERSON);
  const tpState = camCtrl.syncCharacterVisibility(GameState.PLAYING, (v) =>
    astronaut.setVisible(v)
  );
  assert.equal(tpState.fullBodyVisible, true);
  assert.equal(tpState.firstPersonHandsVisible, false);
  assert.equal(astronaut.isVisible(), true);

  // Rapidly toggle back and forth
  for (let i = 0; i < 6; i++) {
    camCtrl.setMode(i % 2 === 0 ? CameraMode.FIRST_PERSON : CameraMode.THIRD_PERSON);
    camCtrl.syncCharacterVisibility(GameState.PLAYING, (v) =>
      astronaut.setVisible(v)
    );
  }

  assert.equal(
    assets.getDiagnosticsSnapshot().totalCacheMisses,
    cacheMissesBeforeToggle
  );
  assert.equal(assets.models.getActiveInstanceCount(), 1);

  camCtrl.dispose();
  astronaut.dispose(scene);
  assets.dispose();
});

// =========================================================================
// SECTION E & F — DISPOSAL SAFETY & TERRAIN / SAVE REGRESSION CHECK
// =========================================================================

test('Section E & F: Astronaut disposal releases model instances & mixers cleanly; terrain runtime & SaveGameV8 remain intact', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();
  const terrain = new TerrainWorldRuntime(scene, { enableShadows: false });

  const astronaut = new AstronautCharacter(false);
  scene.add(astronaut.root);

  const loadRes = await astronaut.loadFromAssetManager(assets, {
    fetchImpl: makeGlbFetch(buildNova7AstronautGlb()),
  });
  assert.equal(loadRes.ok, true);
  assert.equal(assets.models.getActiveInstanceCount(), 1);
  assert.equal(assets.getDiagnosticsSnapshot().activeAnimationControllers, 1);

  const spawnY = terrain.getSurfaceHeightAt(0.5, 1.5)!;
  astronaut.sync(makePlayerState({ position: { x: 0.5, y: spawnY, z: 1.5 } }), 0.016, 0, spawnY);
  assert.equal(astronaut.root.position.y, spawnY);

  astronaut.dispose(scene);
  assets.update(0.016); // Prunes disposed controller cleanly
  assert.equal(scene.children.includes(astronaut.root), false);
  assert.equal(assets.models.getActiveInstanceCount(), 0);
  assert.equal(assets.getDiagnosticsSnapshot().activeAnimationControllers, 0);

  // Re-initialize a second character instance cleanly after disposal of the first
  const astronaut2 = new AstronautCharacter(false);
  scene.add(astronaut2.root);
  const loadRes2 = await astronaut2.loadFromAssetManager(assets, {
    fetchImpl: makeGlbFetch(buildNova7AstronautGlb()),
  });
  assert.equal(loadRes2.ok, true);
  assert.equal(assets.models.getActiveInstanceCount(), 1);

  assert.equal(SAVE_SCHEMA_VERSION, 8);

  astronaut2.dispose(scene);
  terrain.dispose();
  assets.dispose();
});
