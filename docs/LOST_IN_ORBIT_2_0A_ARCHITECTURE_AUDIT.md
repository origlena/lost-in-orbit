# LOST IN ORBIT 2.0A — ARCHITECTURE AUDIT & MIGRATION FOUNDATION

**Project:** LOST IN ORBIT — THE LONG WAY HOME  
**Stage:** 2.0A (Architecture Audit + Non-Voxel Migration Foundation)  
**Target Direction:** Cinematic stylized 3D sci-fi exploration and survival adventure (Three.js + TypeScript + React)  
**Scope Status:** Foundation & contracts only. Default active runtime remains `'voxel'` with zero disruption to Chapters 1–5, creatures, ORI, research, navigation, or `SaveGameV8`.

---

## 1. Repository State Verified

- **Rendering & Loop (`src/engine/`)**
  - `RenderSystem.ts`: Three.js `0.187.0` `WebGLRenderer` with `RoomEnvironment` PMREM reflections, `ACESFilmicToneMapping`, `SRGBColorSpace`, software-WebGL detection (`detectSoftwareWebGL()`), context loss recovery, and `ResizeObserver`.
  - `GameLoop.ts`: Clamped `dt <= 0.05s` simulation loop using `requestAnimationFrame` on GPU and WebGL2 `fenceSync` `afterDraw()` pacing on software WebGL.
  - `GameEngine.ts`: Monolithic top-level orchestrator owning simulation subsystems, input, audio, voice, persistence, scene rendering, and `WorldManager`.
  - `GameStateStore.ts`, `InputManager.ts`, `SettingsManager.ts`, `AudioSystem.ts`, `types.ts`: State snapshot store feeding React HUD (`HudSnapshot`), desktop/pointer-lock + mobile touch input, Web Audio synthesis, and user settings.
- **Voxel World (`src/world/`)**
  - `WorldManager.ts`: Scene graph owner (`worldGroup`), chunk streaming orchestration (`ChunkStreamer`), procedural chunk generation (`WorldGenerator`), sparse edits (`VoxelModificationStore`), chunk meshes + crystal `InstancedMesh`, landmarks (`LandingPodProp`, `DamagedSpacecraftProp`, `SilentOutpostProp`, `SubglacialComplexProp`), `BaseStructureRenderer`, `TargetBlockHighlight`, `PlacementPreviewProp`, and portable lights.
  - `ChunkStreamer.ts`: Pure TypeScript chunk loader/unloader (`CHUNK_SIZE = 16`, `CHUNK_HEIGHT = 32`), `getSurfaceY`, `isSolidAt`, `getBlock`, `mineTarget`, `placeBlockAtTarget`, `isProtectedVoxel`, `overlapsPlayer`.
  - `WorldGenerator.ts`: Deterministic 2D value-noise + FBM terrain height & column metadata (`sampleColumn` -> `regionId`, `surfaceY`, `dustFactor`, `crystalAffinity`) plus flat plateaus for Landing Pod (`0, -7`), Spacecraft (`10.5, -17.5`), and Outpost-04 (`16, -82`).
  - `VoxelRaycast.ts`: Amanatides & Woo 3D integer DDA raycaster (`MAX_INTERACTION_DISTANCE = 6.5`).
  - `VoxelModificationStore.ts`: Sparse map of integer `(wx, wy, wz) -> VoxelBlockType` overrides indexed per chunk.
  - `SkyEnvironment.ts` & `SpaceflightScene.ts` & `creatures/CreatureRenderer.ts`: Atmosphere/horizon/Saturn backdrop, Chapter 5 orbital deck, and procedural 3D creature meshes.
- **Player & Camera (`src/player/`)**
  - `VoxelPhysics.ts`: Pure AABB player physics consuming a minimal `WorldCollisionQuery` interface (`isSolidAt`, `getStaticColliders`, `getPlayableBounds`, `getMinSafeY`, `getRecoveryPosition`).
  - `PlayerController.ts`: Owns `PlayerState` and `AstronautCharacter`; currently coupled directly to `WorldManager` type and `world.getBlock(...)` for footstep surface detection.
  - `CameraController.ts`: Menu orbit, First-Person (with `FirstPersonHandsRig`), and Third-Person chase camera with exponential damping; currently coupled directly to `WorldManager` type for `world.raycastTerrainDistance(...)`.
- **Gameplay (`src/gameplay/`)**
  - Chapters 1–5 (`story/`, `outpost/`, `underground/`, `launch/`, `spaceflight/`), survival (`survival/`, `inventory/`, `crafting/`), modular base building (`base/`), ship repair (`ship/`), ORI assistance (`assistance/`), navigation (`navigation/`), research (`research/`), ecosystem (`creatures/`), and persistence (`persistence/`).
- **UI (`src/ui/`, `src/App.tsx`)**
  - React 19 UI consuming `HudSnapshot` and engine action callbacks cleanly (`GameHUD.tsx`, modals, `EnhancedPlanetaryMap.tsx`, `TouchControls.tsx`).

---

## 2. World Dependency & Coupling Matrix

| System / File | Current World Dependency | Coupling Risk | Required Adaptation |
|---|---|---|---|
| `WorldManager`, `ChunkStreamer`, `VoxelChunk`, `VoxelMesher`, `VoxelRaycast`, `VoxelCoordinates`, `VoxelModificationStore`, `TargetBlockHighlight`, `PlacementPreviewProp` | Entirely voxel-grid (`16x32x16`, integer `VoxelBlockType`, 3D DDA) | **High (Deep)** | Isolate behind `VoxelWorldAdapter` (`IWorldRuntime`) in Stage 2.0A; keep running while `'terrain'` runtime is built in 2.0B. |
| `GameEngine.ts` | Directly instantiates `WorldManager`, calls `world.streamer`, `world.generator`, `world.modifications`, `world.raycastTarget`, landmarks | **High (Deep)** | Introduce `WorldRuntimeManager` in 2.0A as authoritative runtime owner; incrementally route surface/raycast/object queries through `IWorldRuntime`. |
| `SurvivalCoordinator.ts` | Imports `ChunkStreamer` (`bindWorldEvents`), `VoxelTargetHit`, `VoxelActionResult` | **High (Deep)** | Replace direct `ChunkStreamer` binding with event/resource-node abstraction in 2.0B/2.0C while keeping voxel mining path intact for `'voxel'` mode. |
| `BasePlacementSystem.ts` & `BaseStructureManager.ts` | Uses `worldToChunkCoord`, `isChunkLoaded`, integer voxel support (`origin.y - 1`), `CHUNK_HEIGHT`, `StaticBoxCollider` | **High (Deep)** | Decouple `BaseWorldQuery` from chunk grid (`isZoneLoaded`, continuous `sampleSupportSurface(x, z)`) in 2.0B/2.0C; keep prefab/modular footprint snap. |
| `PersistenceTypes.ts` (`SaveGameV8`), `SaveSerializer.ts`, `SaveValidator.ts`, `SaveRestorer.ts` | Stores `voxelModifications: VoxelModificationRecord[]`; `SaveRestorer` checks `isChunkLoaded`, `isSolidAt`, `getSurfaceY` | **High (Deep)** | Keep `SaveGameV8` untouched in 2.0A; implement non-destructive `SaveMigrationPolicy` & backup-first future V9 conversion in 2.0B/2.0C. |
| `VoxelPhysics.ts` | Already abstracted behind `WorldCollisionQuery` (`isSolidAt` + AABB colliders + bounds), though `isSolidAt` assumes unit integer blocks | **Medium (Partial)** | Extend/adapt terrain contact sampling (`getSurfaceAt` height + slope normal + AABB/mesh colliders) in 2.0B while preserving `WorldCollisionQuery` for `'voxel'`. |
| `PlayerController.ts` | Imports `WorldManager` directly; uses `getSurfaceY` and `getBlock` for footstep surface | **Medium (Partial)** | Narrow parameter type to `PlayerWorldQuery` (`WorldCollisionQuery` + `getSurfaceY` + optional `getSurfaceTypeAt` / `getBlock`) in 2.0A. |
| `CameraController.ts` | Imports `WorldManager` directly; calls `world.raycastTerrainDistance` | **Medium (Partial)** | Narrow parameter type to `CameraWorldQuery` (`raycastTerrainDistance`) in 2.0A; route via `IWorldRuntime.raycastDistance` in 2.0B. |
| `ResearchScanner.ts` & `StoryManager.ts` & `ResourceDropResolver.ts` & `ItemRegistry.ts` | Imports `VoxelBlockType` enum (`CRYSTAL_ORE`, `BASALT`, `REGOLITH`, `OBSIDIAN`) for scan targets, drops, and story metrics | **Medium (Partial)** | Map resource nodes / terrain surface tags (`WorldSurfaceType`) alongside legacy `VoxelBlockType` in 2.0B/2.0C without breaking quests. |
| `ExplorationTracker.ts` | Uses world XZ coordinates for location discovery, plus hardcoded `CHUNK_SIZE = 16` string keys for fog-of-war | **Low (Partial)** | Rename/generalize grid cell keys cleanly (`16m` exploration sector cells remain coordinate-compatible!). |
| `GameStateStore.ts`, `engine/types.ts`, `ui/ItemIcon.tsx` | `TargetBlockHud` and `HOTBAR_BLOCKS` reference `VoxelBlockType` | **Low (Partial)** | Generalize target inspect HUD for non-voxel targets in 2.0B/2.0C while keeping voxel hotbar fallback. |
| `CreatureManager`, `CreatureSpawnSystem`, `CreatureMovementSystem`, `CreatureStateMachine`, `CreatureHabitatSystem` | Accepts pure `(x, z) => number` height callback only | **None (Independent)** | Pass `runtime.getSurfaceAt(x, z)?.height ?? 6` when switching runtimes. |
| `NavigationGuidanceSystem`, `WaypointSystem`, `ShipRepairSystem`, `OutpostSystem`, `UndergroundSystem`, `LaunchPrepSystem`, `SpaceflightSystem`, `AssistanceCoordinator`, `ObjectiveTracker`, `React HUD & Modals` | Pure world-space XYZ coordinates, store snapshots, or decoupled domain logic | **None (Independent)** | Preserve verbatim; no renderer coupling. |

---

## 3. Camera & Player Readiness Audit (Phase G)

- **First-Person (`CameraMode.FIRST_PERSON`)**: Reads `player.position + PLAYER_EYE_HEIGHT`, `player.yaw`, `player.pitch` with breathing and head-bob offsets. Already terrain-mesh agnostic.
- **Third-Person (`CameraMode.THIRD_PERSON`)**: Over-the-shoulder offset (`desiredDistance = 4.6`, `shoulderOffset = 0.42`) calling `world.raycastTerrainDistance(_anchor, _rayDir, rawDist)`. In Stage 2.0A, `CameraController` is decoupled from the concrete `WorldManager` class via `CameraWorldQuery`, and `IWorldRuntime` exposes `raycastDistance(origin, direction, maxDistance)` so future smooth terrain + prop raycasts drop in without camera rewrites.
- **Menu Orbit (`GameState.MENU`)**: Smoothly orbits landing pad / astronaut / spacecraft landmarks; works identically over heightfield or GLB scenes.

---

## 4. Save Compatibility & Migration Policy (Phase E Summary)

- **Verified Schema**: `SAVE_SCHEMA_VERSION = 8` (`SaveGameV8`) in `src/gameplay/persistence/PersistenceTypes.ts`, with deterministic step-wise v0→v8 migration in `SaveMigration.ts`, checksums, and backup slot rotation in `PersistenceDatabase.ts`.
- **Stage 2.0A Guarantee**: Zero modifications to `SAVE_SCHEMA_VERSION`, `SaveValidator`, or user saves. Existing `SaveGameV8` files continue to load, save, and migrate cleanly.
- **Future Terrain Transition Policy (`SaveMigrationPolicy.ts`)**:
  1. Always rotate/retain an intact V8 backup before any future V8→V9 upgrade.
  2. Never delete user progress: preserve `story`, `inventory`, `spaceship`, `outpost`, `underground`, `launchPrep`, `spaceflight`, `assistance`, `navigation`, `research`, `storyCodex`, `creatures`, and `portableLights`.
  3. Re-ground player position onto valid target surface `height + safeOffset` (falling back to Landing Pod if out-of-bounds).
  4. Reclassify `baseStructures` using `BaseStructureId` prefab descriptors (`modular_deck`, `modular_wall`, `modular_doorway`, `storage_prop`, `utility_generator`, `habitat_prefab`, `fuel_station_prefab`) snapped to the new terrain surface height.
  5. Archive legacy `voxelModifications` non-destructively in a read-only archival metadata envelope instead of silently deleting player terrain history.

---

## 5. 3D Asset Pipeline Foundation (`src/assets/`)

- Uses Three.js `0.187.0` (`GLTFLoader` from `three/addons/loaders/GLTFLoader.js`, `THREE.TextureLoader`, `THREE.MeshStandardMaterial`).
- Modules: `AssetRegistry.ts`, `AssetCache.ts`, `TextureManager.ts`, `MaterialLibrary.ts`, `ModelLoader.ts`, `index.ts`.
- Enforces real error handling, async timeouts, reference-counted disposal, transform normalization, future `AnimationClip[]` metadata preservation, and zero fabricated URLs.
- `vite.config.ts` preserves `copy-unbundled-src-assets` while filtering `.ts`/`.tsx` source modules from production `dist/src/assets` copies.

---

## 6. Recommended Next Stage (Stage 2.0B)

1. Implement a prototype heightfield/triangulated `TerrainWorldRuntime` behind `IWorldRuntime` gated by `enableTerrainPrototype: true` (keeping `'voxel'` as default until parity).
2. Adapt `VoxelPhysics` (`WorldCollisionQuery`) to support continuous heightfield surface queries + slope clamping + static GLB collider boxes.
3. Introduce authored/hybrid GLB/procedural landmark & surface material upgrades using `src/assets/` (`ModelLoader`, `MaterialLibrary`, `AssetCache`), while keeping Chapters 1–5, creatures, ORI, and `SaveGameV8` regression-tested at every step.
