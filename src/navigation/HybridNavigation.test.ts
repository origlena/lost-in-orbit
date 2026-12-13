/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_MAP_FILTER_CATEGORIES,
  ALL_NAVIGATION_MODES,
  DEFAULT_NAVIGATION_MODE,
  LandmarkRegistry,
  NavigationManager,
  NavigationMode,
  RouteGuidance,
  SignalNavigationSystem,
  createCanonicalNova7Landmarks,
  createCanonicalNova7SignalSources,
  getNavigationModeCapabilities,
  normalizeNavigationMode,
} from './index';
import { SettingsManager } from '../engine/SettingsManager';
import {
  createDefaultNavigationState,
  SerializedNavigationState,
} from '../gameplay/navigation/NavigationTypes';
import { AssistanceCoordinator } from '../gameplay/assistance/AssistanceCoordinator';
import { SAVE_SCHEMA_VERSION } from '../gameplay/persistence/PersistenceTypes';
import { validateSaveGameV8 } from '../gameplay/persistence/SaveValidator';
import { migrateSavePayload } from '../gameplay/persistence/SaveMigration';
import { createDefaultStoryState } from '../gameplay/story/CampaignData';
import { createDefaultOutpostState } from '../gameplay/outpost/OutpostTypes';
import { createDefaultUndergroundState } from '../gameplay/underground/UndergroundTypes';
import { createDefaultLaunchPrepState } from '../gameplay/launch/LaunchPrepTypes';
import { createDefaultSpaceflightState } from '../gameplay/spaceflight/SpaceflightSystem';
import { createDefaultAssistanceState } from '../gameplay/assistance/AssistanceTypes';
import { createDefaultResearchState } from '../gameplay/research/ResearchTypes';
import { createDefaultStoryCodexState } from '../gameplay/story/StoryCodex';

function makeFrame(overrides?: Partial<Parameters<NavigationManager['update']>[0]>) {
  return {
    dt: 0.1,
    elapsedTimeSec: 10,
    playerPos: { x: 0.5, y: 8, z: 1.5 },
    playerYaw: 0,
    isUnderground: false,
    chapterId: 'ch1_alone_on_nova7',
    chapterTitle: 'Alone on NOVA-7',
    activeObjectiveId: 'ch1_m1_diagnostic',
    activeObjectiveTitle: 'Run Suit Diagnostics at Landing Pod',
    oxygenPercent: 95,
    healthPercent: 100,
    inSafeZone: true,
    suitDiagnosticCompleted: false,
    outpostPowerRestored: false,
    commsRepaired: false,
    objectiveTarget: {
      id: 'landing_pod',
      label: 'Landing Pod',
      position: { x: 0.5, y: 8, z: -7.5 },
      layer: 'surface' as const,
      objectiveId: 'ch1_m1_diagnostic',
    },
    ...(overrides ?? {}),
  };
}

test('1-2. NavigationMode: defaults to hybrid with no permanent objective arrow and supports immersive/hybrid/assisted', () => {
  assert.equal(DEFAULT_NAVIGATION_MODE, 'hybrid');
  assert.deepEqual([...ALL_NAVIGATION_MODES], ['immersive', 'hybrid', 'assisted']);
  assert.equal(normalizeNavigationMode('invalid_mode'), 'hybrid');

  const imm = getNavigationModeCapabilities('immersive');
  const hyb = getNavigationModeCapabilities('hybrid');
  const ast = getNavigationModeCapabilities('assisted');

  assert.equal(imm.autoShowObjectiveDirection, false);
  assert.equal(imm.allowTemporaryGuidance, false);
  assert.equal(imm.maxHintLevel, 2);

  assert.equal(hyb.autoShowObjectiveDirection, false);
  assert.equal(hyb.allowTemporaryGuidance, true);
  assert.equal(hyb.maxHintLevel, 4);

  assert.equal(ast.autoShowObjectiveDirection, true);
  assert.equal(ast.allowTemporaryGuidance, true);

  const nav = new NavigationManager();
  assert.equal(nav.getMode(), 'hybrid');
  const hud = nav.update(makeFrame());
  assert.equal(hud.activeGuidance, null, 'Default Hybrid mode must not show permanent objective arrow');

  nav.setMode('assisted');
  const assistedHud = nav.update(makeFrame());
  assert.ok(assistedHud.activeGuidance, 'Assisted mode shows objective guidance');

  nav.setMode('hybrid');
  const backToHybrid = nav.update(makeFrame());
  assert.equal(backToHybrid.activeGuidance, null, 'Switching Assisted -> Hybrid clears auto objective arrow');
  nav.dispose();
});

test('3. Navigation mode persists via SettingsManager across sessions', () => {
  const backing = new Map<string, string>();
  const storage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  const mgr1 = new SettingsManager(storage, 'test-nav-settings');
  assert.equal(mgr1.getSettings().navigationMode, 'hybrid');

  mgr1.updateSettings({ navigationMode: 'immersive' });
  assert.equal(mgr1.getSettings().navigationMode, 'immersive');

  const mgr2 = new SettingsManager(storage, 'test-nav-settings');
  assert.equal(mgr2.getSettings().navigationMode, 'immersive');

  mgr2.resetDefaults();
  assert.equal(mgr2.getSettings().navigationMode, 'hybrid');
});

test('4-6. LandmarkRegistry: registers canonical landmarks, prevents duplicates, and unregisters temporary chunk landmarks', () => {
  const registry = new LandmarkRegistry(createCanonicalNova7Landmarks());
  assert.ok(registry.has('landing_pod'));
  assert.ok(registry.has('outpost_04'));
  assert.ok(registry.has('communication_array'));
  assert.ok(registry.has('subglacial_monitoring_chamber'));

  // Duplicate prevention
  const dupOk = registry.register({
    id: 'outpost_04',
    name: 'Duplicate Outpost',
    surveyedLabel: 'Dup',
    category: 'research_building',
    layer: 'surface',
    position: { x: 0, y: 0, z: 0 },
    surveyRadius: 30,
    discoveryRadius: 10,
    description: 'Should not overwrite',
  });
  assert.equal(dupOk, false);
  assert.equal(registry.get('outpost_04')?.name, 'Outpost-04');

  // Temporary streamed chunk landmark registration & cleanup
  const tempOk = registry.register({
    id: 'temp_ridge_spire_2_-1',
    name: 'Glacial Spire',
    surveyedLabel: 'Ice Spire',
    category: 'terrain_formation',
    layer: 'surface',
    position: { x: 180, y: 15, z: -90 },
    surveyRadius: 50,
    discoveryRadius: 15,
    description: 'Dynamic chunk formation',
    temporaryChunkKey: '2,-1',
  });
  assert.equal(tempOk, true);
  assert.ok(registry.has('temp_ridge_spire_2_-1'));

  const removedCount = registry.unregisterChunkLandmarks('2,-1');
  assert.equal(removedCount, 1);
  assert.equal(registry.has('temp_ridge_spire_2_-1'), false);
  assert.equal(registry.has('outpost_04'), true, 'Permanent landmarks remain intact');
});

test('7-8. 4-State Discovery Progression (UNKNOWN -> SURVEYED -> DISCOVERED -> INVESTIGATED) and strict UNKNOWN map hiding', () => {
  const nav = new NavigationManager();

  // Outpost-04 starts UNKNOWN and must NOT appear on DiscoveryMap
  assert.equal(nav.landmarks.get('outpost_04')?.state, 'UNKNOWN');
  const initialMap = nav.buildMapSnapshot('surface');
  assert.equal(
    initialMap.markers.some((m) => m.id === 'outpost_04'),
    false,
    'UNKNOWN landmark must never appear on Exploration Map'
  );

  // Move to survey distance (~55m south of Outpost-04 at 16, -82)
  nav.update(makeFrame({ playerPos: { x: 16, y: 10, z: -28 }, elapsedTimeSec: 15 }));
  assert.equal(nav.landmarks.get('outpost_04')?.state, 'SURVEYED');
  const surveyedMap = nav.buildMapSnapshot('surface');
  const surveyedMarker = surveyedMap.markers.find((m) => m.id === 'outpost_04');
  assert.ok(surveyedMarker, 'SURVEYED landmark appears as subtle silhouette');
  assert.equal(surveyedMarker.label, 'Northern Structure');
  assert.equal(surveyedMarker.discoveryState, 'SURVEYED');

  // Approach Outpost-04 within discovery radius -> DISCOVERED
  nav.update(makeFrame({ playerPos: { x: 16, y: 10, z: -78 }, elapsedTimeSec: 25 }));
  assert.equal(nav.landmarks.get('outpost_04')?.state, 'DISCOVERED');
  const discMarker = nav
    .buildMapSnapshot('surface')
    .markers.find((m) => m.id === 'outpost_04');
  assert.equal(discMarker?.label, 'Outpost-04');

  // Scan near Outpost-04 -> INVESTIGATED
  nav.handleScannerPulse({ x: 16, y: 10, z: -80 }, 0, false, 'outpost_04');
  assert.equal(nav.landmarks.get('outpost_04')?.state, 'INVESTIGATED');

  // Monotonic: cannot regress back to SURVEYED
  const regressed = nav.landmarks.setDiscoveryState('outpost_04', 'SURVEYED');
  assert.equal(regressed, null);
  assert.equal(nav.landmarks.get('outpost_04')?.state, 'INVESTIGATED');
  nav.dispose();
});

test('9-10. DiscoveryMap supports all 7 filters, real elevation sampling, coordinate transforms, and player markers', () => {
  const nav = new NavigationManager();
  nav.setElevationSampler((x, z) => ({ height: 8 + Math.sin(x * 0.05) * 4, biome: 'basin' }));
  nav.update(makeFrame({ playerPos: { x: 0.5, y: 8, z: -7.5 } }));

  // Verify surveyed cells carry sampled elevations
  const snap = nav.buildMapSnapshot('surface');
  assert.ok(snap.surveyedCells.length > 0);
  assert.equal(ALL_MAP_FILTER_CATEGORIES.length, 7);

  // Add a player marker + fauna pin + resource pin
  const pm = nav.addPlayerMarker('Ice Cache', { x: 24, y: 9, z: -12 }, 'surface');
  assert.ok(pm);
  nav.recordDiscoveryPin({
    id: 'fauna_glimmer',
    label: 'Glimmer Flock',
    filterCategory: 'creature_observations',
    position: { x: 30, y: 9, z: 5 },
    layer: 'surface',
  });
  nav.recordDiscoveryPin({
    id: 'res_crystal_vein',
    label: 'Aether Crystal Vein',
    filterCategory: 'survival_resources',
    position: { x: 32, y: 9, z: -10 },
    layer: 'surface',
  });

  assert.ok(nav.buildMapSnapshot('surface').markers.some((m) => m.id === pm.id));
  assert.ok(nav.buildMapSnapshot('surface').markers.some((m) => m.id === 'fauna_glimmer'));

  // Toggle player_markers filter off -> marker hides cleanly
  nav.toggleMapFilter('player_markers');
  assert.equal(nav.buildMapSnapshot('surface').markers.some((m) => m.id === pm.id), false);
  nav.toggleMapFilter('player_markers');
  assert.equal(nav.buildMapSnapshot('surface').markers.some((m) => m.id === pm.id), true);

  // World <-> Canvas projection roundtrip
  const vp = { centerX: 10, centerZ: -20, zoom: 1.5 };
  const px = nav.map.worldToCanvas(42, -55, vp, 600, 460);
  const worldBack = nav.map.canvasToWorld(px.x, px.y, vp, 600, 460);
  assert.ok(Math.abs(worldBack.x - 42) < 0.01);
  assert.ok(Math.abs(worldBack.z - -55) < 0.01);

  // Remove player marker
  assert.equal(nav.removePlayerMarker(pm.id), true);
  assert.equal(nav.buildMapSnapshot('surface').markers.some((m) => m.id === pm.id), false);
  nav.dispose();
});

test('11-12. SignalNavigationSystem detects 142.8 MHz carrier, reacts to position/facing, and records patterns on scan', () => {
  const sig = new SignalNavigationSystem(createCanonicalNova7SignalSources());

  // Far away in south where no signal reaches
  const silent = sig.evaluate({ x: -240, y: 8, z: 240 }, 0, false, 1);
  assert.equal(silent.detected, false);

  // Approach Outpost-04 (16, -82) from south facing North (yaw = 0) vs facing South (yaw = PI)
  const facingNorth = sig.evaluate({ x: 16, y: 10, z: -25 }, 0, false, 1);
  const facingSouth = sig.evaluate({ x: 16, y: 10, z: -25 }, Math.PI, false, 1);
  assert.equal(facingNorth.detected, true);
  assert.equal(facingNorth.frequencyMhz, 142.8);
  assert.equal(facingNorth.directionalCue, 'ahead');
  assert.equal(facingSouth.directionalCue, 'behind');
  assert.ok(
    facingNorth.intensity > facingSouth.intensity,
    'Directional gain should increase when facing the signal carrier'
  );

  // Move right onto the source -> strong_local and recordable via scanner
  const closeScan = sig.recordSignalScan({ x: 16, y: 10, z: -80 }, 0, false);
  assert.equal(closeScan.recorded, true);
  assert.ok(closeScan.pattern);
  assert.equal(sig.isSignalRecorded('sig_outpost_04_relay'), true);

  // Re-scanning confirms already recorded without duplicating
  const repeatScan = sig.recordSignalScan({ x: 16, y: 10, z: -80 }, 0, false);
  assert.equal(repeatScan.recorded, false);
  assert.equal(repeatScan.alreadyRecorded, true);
});

test('13-16. ContextualHintSystem escalates Levels 1->4, enforces cooldowns/Immersive cap, and grounds ORI context', () => {
  const nav = new NavigationManager();
  const assistance = new AssistanceCoordinator();
  nav.attachAssistanceCoordinator(assistance);

  nav.update(makeFrame({ elapsedTimeSec: 20 }));

  // Level 1 -> 2 -> 3 -> 4 progression in Hybrid mode
  const h1 = nav.requestContextualHint();
  const h2 = nav.requestContextualHint();
  const h3 = nav.requestContextualHint();
  const h4 = nav.requestContextualHint();

  assert.equal(h1?.level, 1);
  assert.equal(h2?.level, 2);
  assert.equal(h3?.level, 3);
  assert.equal(h4?.level, 4);
  assert.ok(h4?.suggestedGuidanceTarget, 'Level 4 hint offers optional temporary guidance target');

  // Anti-repetition cooldown when requesting Level 4 again immediately
  const h4Repeat = nav.requestContextualHint();
  assert.equal(h4Repeat?.level, 4);
  assert.equal(h4Repeat?.cooldownActive, true);

  // Immersive mode caps escalation at Level 2 (Observation -> Suggestion only)
  nav.setMode('immersive');
  nav.hints.resetEscalation();
  nav.update(makeFrame({ elapsedTimeSec: 120 }));
  const imm1 = nav.requestContextualHint();
  const imm2 = nav.requestContextualHint();
  const imm3 = nav.requestContextualHint();
  assert.equal(imm1?.level, 1);
  assert.equal(imm2?.level, 2);
  assert.equal(imm3?.level, 2, 'Immersive mode caps hints at Level 2');

  // ORI query never spoils UNKNOWN landmarks
  const mapAnswer = nav.askOriQuestion('What landmarks are on the map?');
  assert.equal(mapAnswer.includes('Archive Vault'), false);
  assert.ok(mapAnswer.includes('surveyed'));

  const oxygenAnswer = nav.askOriQuestion('How is my oxygen?');
  assert.ok(oxygenAnswer.includes('95%'));
  nav.dispose();
});

test('17-19. RouteGuidance checks terrain slope, isolates layers, auto-clears on arrival and objective completion', () => {
  const guidance = new RouteGuidance();

  // Steep vertical cliff wall at z = -25.. -35 along x = 0, gentle path to the east (x >= 14)
  guidance.setElevationSampler((x, z) => {
    const inCliff = Math.abs(x) < 10 && z < -20 && z > -40;
    return { height: inCliff ? 45 : 8 };
  });

  const active = guidance.requestGuidance({
    targetId: 'outpost_04',
    targetLabel: 'Outpost-04',
    targetPosition: { x: 0, y: 8, z: -60 },
    layer: 'surface',
    kind: 'temporary_waypoint',
    associatedObjectiveId: 'ch2_m1_follow_signal',
    playerPosition: { x: 0, y: 8, z: 0 },
    playerYaw: 0,
    isUnderground: false,
    mode: 'hybrid',
  });
  assert.ok(active);
  assert.equal(active.terrainObstructed, true);
  assert.ok(
    active.kind === 'safe_surface_hint' || active.kind === 'general_direction',
    'RouteGuidance must never route blindly through steep vertical walls'
  );

  // Objective completion clears temporary guidance automatically
  const clearedByObjective = guidance.notifyObjectiveChanged('ch2_m2_restore_power');
  assert.equal(clearedByObjective, true);
  assert.equal(guidance.getActiveGuidance(), null);

  // Arrival auto-clears temporary guidance
  guidance.setElevationSampler(() => ({ height: 8 }));
  const wp = guidance.requestGuidance({
    targetId: 'ship',
    targetLabel: 'Aethelgard-IV',
    targetPosition: { x: 10, y: 8, z: -15 },
    layer: 'surface',
    playerPosition: { x: 0, y: 8, z: 0 },
    playerYaw: 0,
    isUnderground: false,
    mode: 'hybrid',
  });
  assert.ok(wp);
  const arrived = guidance.update(0.1, { x: 10, y: 8, z: -12 }, 0, false, 'hybrid');
  assert.equal(arrived.cleared, true);
  assert.equal(arrived.reason, 'arrived');
  assert.equal(guidance.getActiveGuidance(), null);

  // Cross-layer guidance respects underground isolation
  const subGuide = guidance.requestGuidance({
    targetId: 'subglacial_monitoring_chamber',
    targetLabel: 'Deep Monitoring Chamber',
    targetPosition: { x: 9.75, y: -18, z: -153 },
    layer: 'underground',
    playerPosition: { x: 16, y: 10, z: -82 },
    playerYaw: 0,
    isUnderground: false,
    mode: 'hybrid',
  });
  assert.ok(subGuide);
  assert.equal(subGuide.isSameLayer, false);
  assert.equal(subGuide.kind, 'general_direction');
});

test('20. SaveGameV8 backward compatibility: loads legacy SaveGameV8 and round-trips Stage N1 navigation data without schema bump', () => {
  assert.equal(SAVE_SCHEMA_VERSION, 8);

  // 1. Legacy SaveGameV8 migrated from V7 without Stage N1 optional fields
  const v7Payload = {
    schemaVersion: 7,
    metadata: {
      saveId: 'test-n1-compat',
      slotId: 'primary-world',
      schemaVersion: 7,
      gameVersion: '1.0.0',
      seed: 12345,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      revision: 1,
    },
    player: {
      position: { x: 0, y: 16, z: 0 },
      yaw: 0,
      pitch: 0,
      bodyYaw: 0,
      cameraMode: 'third-person',
      health: 100,
      maxHealth: 100,
      oxygen: 100,
      maxOxygen: 100,
      equipment: { oxygenTank: null, suitMod: null },
      hasMinedOrCraftedComponents: false,
    },
    inventory: {
      version: 1,
      hotbarSize: 6,
      backpackSize: 18,
      selectedHotbarSlot: 0,
      slots: new Array(24).fill(null).map(() => ({ itemId: null, quantity: 0 })),
    },
    voxelModifications: [],
    portableLights: [],
    spaceship: { repairedSystems: [] },
    baseStructures: [],
    storageContainers: [],
    story: createDefaultStoryState(),
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    assistance: createDefaultAssistanceState(),
    navigation: createDefaultNavigationState(),
    research: createDefaultResearchState(),
    storyCodex: createDefaultStoryCodexState(),
  };
  v7Payload.navigation.discoveredLocations['outpost_04'] = true;

  const migrated = migrateSavePayload(v7Payload);
  assert.equal(migrated.ok, true);
  assert.ok(migrated.save);
  const legacySave = migrated.save;
  const validatedLegacy = validateSaveGameV8(legacySave);
  assert.equal(validatedLegacy.valid, true);

  const nav = new NavigationManager();
  nav.restoreFromSerializedState(legacySave.navigation);
  assert.equal(
    nav.landmarks.get('outpost_04')?.state,
    'DISCOVERED',
    'Legacy discoveredLocations promote cleanly to DISCOVERED'
  );
  assert.equal(nav.landmarks.get('communication_array')?.state, 'UNKNOWN');

  // 2. Progress state, serialize back into SaveGameV8, validate, and reload
  nav.markLandmarkState('outpost_04', 'INVESTIGATED');
  nav.addPlayerMarker('Relay Camp', { x: 18, y: 10, z: -76 }, 'surface');
  nav.signals.recordSignalScan({ x: 16, y: 10, z: -80 }, 0, false);

  const updatedNavState: SerializedNavigationState = nav.writeToSerializedState(
    createDefaultNavigationState()
  );
  const updatedSave = {
    ...legacySave,
    navigation: updatedNavState,
  };
  const validatedUpdated = validateSaveGameV8(updatedSave);
  assert.equal(validatedUpdated.valid, true, 'Updated SaveGameV8 passes strict SaveValidator');

  const navReloaded = new NavigationManager();
  navReloaded.restoreFromSerializedState(updatedSave.navigation);
  assert.equal(navReloaded.landmarks.get('outpost_04')?.state, 'INVESTIGATED');
  assert.equal(navReloaded.signals.isSignalRecorded('sig_outpost_04_relay'), true);
  assert.equal(navReloaded.map.getPlayerMarkers().length, 1);
  assert.equal(navReloaded.map.getPlayerMarkers()[0].label, 'Relay Camp');

  nav.dispose();
  navReloaded.dispose();
});

test('21-24. Full integration, clean disposal, legacy voxel compatibility, and dynamic terrain streaming landmarks', () => {
  const nav = new NavigationManager({ initialMode: 'hybrid' });

  // Legacy voxel compatibility (null/stepped elevation sampler + anchored coords)
  nav.setElevationSampler(() => null);
  nav.landmarks.updatePosition('outpost_04', { x: 16, y: 16, z: -82 });
  const voxelHud = nav.update(makeFrame({ playerPos: { x: 0.5, y: 16, z: 1.5 } }));
  assert.equal(voxelHud.mode, 'hybrid');
  assert.equal(voxelHud.activeGuidance, null);

  // Terrain streaming compatibility: stream chunk in, survey, stream chunk out
  nav.setElevationSampler((x, z) => ({ height: 8 + (x + z) * 0.01, biome: 'ridge' }));
  nav.landmarks.register({
    id: 'streamed_crystal_arch_3_0',
    name: 'Crystal Arch',
    surveyedLabel: 'Luminous Arch',
    category: 'crystal_formation',
    layer: 'surface',
    position: { x: 240, y: 12, z: 10 },
    surveyRadius: 60,
    discoveryRadius: 20,
    description: 'Streamed outer-sector arch',
    temporaryChunkKey: '3,0',
  });
  nav.update(makeFrame({ playerPos: { x: 235, y: 12, z: 10 }, elapsedTimeSec: 40 }));
  assert.equal(nav.landmarks.get('streamed_crystal_arch_3_0')?.state, 'DISCOVERED');
  assert.equal(nav.landmarks.unregisterChunkLandmarks('3,0'), 1);
  assert.equal(nav.landmarks.has('streamed_crystal_arch_3_0'), false);

  // Diagnostics snapshot integrity
  const diag = nav.getDiagnosticsSnapshot();
  assert.equal(diag.mode, 'hybrid');
  assert.ok(diag.updateCount >= 2);
  assert.equal(diag.disposed, false);

  // Clean disposal
  nav.dispose();
  const postDispose = nav.getDiagnosticsSnapshot();
  assert.equal(postDispose.disposed, true);
  assert.equal(postDispose.landmarks.total, 0);
  assert.equal(postDispose.hasActiveGuidance, false);
});
