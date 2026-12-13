export {
  DEFAULT_TERRAIN_PROTOTYPE_CONFIG,
  normalizeTerrainConfig,
  type TerrainPrototypeConfig,
} from './TerrainConfig';
export {
  evaluateDeterministicTerrainHeight,
  generateTerrainHeightfield,
  sampleTerrainSurface,
  type TerrainHeightfieldData,
  type TerrainSurfaceQueryResult,
} from './TerrainGenerator';
export { buildTerrainGeometry } from './TerrainGeometryBuilder';
export { createIcyTerrainMaterial } from './TerrainMaterial';
export {
  calculateSlopeAngleDegrees,
  classifyTerrainSlope,
  DEFAULT_TERRAIN_PHYSICS_CONFIG,
  depenetrateStaticCollidersXZ,
  normalizeTerrainPhysicsConfig,
  resolveCollisionShapeXZ,
  validateSurfaceNormal,
  type HorizontalPushResult,
  type TerrainCollisionShape,
  type TerrainPhysicsConfig,
  type TerrainSlopeClassification,
  type TerrainSlopeKind,
  type TerrainSurfaceInput,
} from './TerrainPhysics';
export {
  createTerrainPrototypeScene,
  type TerrainPrototypeSceneHandle,
} from './TerrainPrototypeScene';
export {
  TerrainWorldRuntime,
  type TerrainWorldRuntimeOptions,
} from './TerrainWorldRuntime';
export {
  chunkLocalToWorld,
  DEFAULT_TERRAIN_CHUNK_CONFIG,
  getChunkBounds,
  getChunkCenterWorld,
  getChunkVertexLocalCoords,
  getChunkVertexWorldCoords,
  getGlobalGridWorldCoords,
  getTerrainChunkKey,
  normalizeTerrainChunkConfig,
  worldToChunkCoord,
  worldToChunkLocal,
} from './chunks/TerrainChunkConfig';
export {
  evaluateChunkGridHeight,
  generateTerrainChunkHeightfield,
  generateTerrainChunkHeightfieldForLOD,
  sampleAuthoritativeGlobalSurface,
} from './chunks/TerrainChunkGenerator';
export {
  buildStitchedTerrainIndices,
  buildTerrainChunkGeometry,
  updateTerrainChunkEdgeStitch,
} from './chunks/TerrainChunkGeometry';
export {
  TerrainChunkManager,
  type TerrainChunkManagerOptions,
  type TerrainStreamingUpdateOptions,
} from './chunks/TerrainChunkManager';
export {
  ALLOWED_LIFECYCLE_TRANSITIONS,
  DEFAULT_TERRAIN_STREAMING_CONFIG,
  getLODLatticeStep,
  getLODOrderIndex,
  getLODSegmentCount,
  isValidLifecycleTransition,
  normalizeTerrainStreamingConfig,
  TerrainLODLevel,
  type TerrainChunkLifecycleState,
  type TerrainStreamingConfig,
  type TerrainStreamingConfigInput,
} from './chunks/TerrainStreamingConfig';
export {
  computeChunkEdgeStitch,
  computeSingleEdgeStitchRatio,
  DEFAULT_EDGE_STITCH,
  edgeStitchEquals,
  getChunkChebyshevDistance,
  getContinuousChunkDistance,
  selectChunkLOD,
  shouldUnloadChunk,
  type EdgeStitchRatio,
  type TerrainChunkEdgeStitch,
} from './chunks/TerrainLODSelector';
export {
  computeStreamingJobPriority,
  TerrainStreamingScheduler,
  type StreamingPriorityContext,
  type TerrainStreamingJob,
} from './chunks/TerrainStreamingScheduler';
export {
  createEmptyTerrainStreamingStats,
  estimateGeometryMemoryBytes,
  formatLODCountSummary,
  formatStreamingSummary,
  getLODColorHex,
  StreamingTimingTracker,
  type TerrainStreamingStats,
} from './chunks/TerrainStreamingStats';
export type {
  TerrainChunkBounds,
  TerrainChunkConfig,
  TerrainChunkConfigInput,
  TerrainChunkCoord,
  TerrainChunkData,
  TerrainDebugChunkEntry,
  TerrainDebugChunksInfo,
} from './chunks/TerrainChunkTypes';
