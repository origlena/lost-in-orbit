import * as THREE from 'three';
import { TerrainPrototypeConfig } from '../TerrainConfig';
import { TerrainHeightfieldData } from '../TerrainGenerator';
import { TerrainChunkEdgeStitch } from './TerrainLODSelector';
import {
  TerrainChunkLifecycleState,
  TerrainLODLevel,
} from './TerrainStreamingConfig';
import { TerrainStreamingStats } from './TerrainStreamingStats';

export interface TerrainChunkCoord {
  cx: number;
  cz: number;
}

export interface TerrainChunkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
}

export interface TerrainChunkConfig {
  chunkWidth: number;
  chunkDepth: number;
  resolution: number;
  gridRadius: number;
  seed: number;
  terrainConfig: TerrainPrototypeConfig;
}

export interface TerrainChunkConfigInput {
  chunkWidth?: number;
  chunkDepth?: number;
  resolution?: number;
  gridRadius?: number;
  seed?: number;
  terrainConfig?: Partial<TerrainPrototypeConfig>;
}

export interface TerrainChunkData {
  key: string;
  coord: TerrainChunkCoord;
  bounds: TerrainChunkBounds;
  heightfield: TerrainHeightfieldData;
  geometry: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  lod: TerrainLODLevel;
  lifecycleState: TerrainChunkLifecycleState;
  edgeStitch: TerrainChunkEdgeStitch;
  memoryBytes: number;
  lastBuildMs: number;
}

export interface TerrainDebugChunkEntry {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  lod: TerrainLODLevel;
  lifecycleState: TerrainChunkLifecycleState;
  edgeStitch: TerrainChunkEdgeStitch;
  memoryBytes: number;
}

export interface TerrainDebugChunksInfo {
  enabled: boolean;
  debugLOD: boolean;
  debugStreaming: boolean;
  chunkCount: number;
  chunkWidth: number;
  chunkDepth: number;
  worldBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  chunks: ReadonlyArray<TerrainDebugChunkEntry>;
  streaming: TerrainStreamingStats;
}
