import { VoxelChunk } from './VoxelChunk';
import { CHUNK_HEIGHT, CHUNK_SIZE, VoxelBlockType } from './VoxelTypes';

/**
 * Deterministic 2D hash returning [0, 1). Zero Math.random() usage.
 */
function hash2D(ix: number, iz: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iz, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}

function fbm2D(x: number, z: number, seed: number): number {
  let value = 0;
  let amplitude = 0.55;
  let frequency = 1;
  let maxAmp = 0;
  for (let i = 0; i < 3; i++) {
    value +=
      valueNoise2D(x * frequency, z * frequency, seed + i * 97) * amplitude;
    maxAmp += amplitude;
    amplitude *= 0.48;
    frequency *= 2.05;
  }
  return value / maxAmp;
}

export interface TerrainConfig {
  seed: number;
  baseHeight: number;
}

/**
 * Architectural extension point for future biome, cave, and ore distribution passes.
 */
export interface TerrainColumnSample {
  regionId: 'landing_basin' | 'crater_plains' | 'basalt_highlands';
  surfaceY: number;
  dustFactor: number;
  crystalAffinity: number;
}

export const DEFAULT_TERRAIN_CONFIG: TerrainConfig = {
  seed: 44209,
  baseHeight: 6,
};

// Curated alien crystal outcrop coordinates around the initial landing crater basin
const SPAWN_CRYSTAL_CLUSTERS: Array<{ x: number; z: number; radius: number }> = [
  { x: 11, z: -10, radius: 2.2 },
  { x: -13, z: -12, radius: 2.0 },
  { x: -15, z: 6, radius: 2.1 },
  { x: 14, z: 9, radius: 2.3 },
  { x: 3, z: -20, radius: 1.9 },
];

/**
 * Deterministic infinite exoplanet terrain generator keyed strictly by seed + integer (wx, wz).
 * Preserves the Phase 0 landing crater basin around origin while seamlessly extending
 * rolling crater plains, terraced basalt mesas, and crystalline outcrops across infinite chunks.
 */
export class WorldGenerator {
  private readonly config: TerrainConfig;

  constructor(config: Partial<TerrainConfig> = {}) {
    this.config = { ...DEFAULT_TERRAIN_CONFIG, ...config };
  }

  public getSeed(): number {
    return this.config.seed;
  }

  public setSeed(seed: number): void {
    if (!Number.isFinite(seed)) return;
    this.config.seed = Math.floor(seed);
  }

  /**
   * Computes deterministic terrain metadata for any absolute integer world column (wx, wz).
   */
  public sampleColumn(wx: number, wz: number): TerrainColumnSample {
    const distFromOrigin = Math.hypot(wx, wz);
    const distFromPod = Math.hypot(wx, wz + 7);

    const dustFactor = valueNoise2D(
      wx * 0.12,
      wz * 0.12,
      this.config.seed + 511
    );
    const crystalAffinity = valueNoise2D(
      wx * 0.085,
      wz * 0.085,
      this.config.seed + 1709
    );

    const distFromShip = Math.hypot(wx - 10.5, wz + 17.5);

    // Clear, flat landing plateau around spawn (0, 0), damaged pod (0, -7), and spacecraft pad (10.5, -17.5)
    if (distFromOrigin < 4.5 || distFromPod < 4.2 || distFromShip < 5.6) {
      return {
        regionId: 'landing_basin',
        surfaceY: this.config.baseHeight,
        dustFactor,
        crystalAffinity: 0,
      };
    }

    // Deterministic elevated plateau for Chapter 2's Silent Outpost at (16, -82)
    // Top of surfaceY=6 block sits cleanly at world Y=7.0 (OUTPOST_PLATEAU_HEIGHT)
    const distFromOutpost = Math.hypot(wx - 16, wz + 82);
    if (distFromOutpost < 15.5) {
      return {
        regionId: 'basalt_highlands',
        surfaceY: this.config.baseHeight,
        dustFactor,
        crystalAffinity: 0,
      };
    }

    const noiseMain = fbm2D(wx * 0.055, wz * 0.055, this.config.seed);
    const noiseDetail = valueNoise2D(
      wx * 0.14,
      wz * 0.14,
      this.config.seed + 313
    );
    const macroRegion = fbm2D(
      wx * 0.018,
      wz * 0.018,
      this.config.seed + 2411
    );

    const plateauBlend = Math.min(
      1,
      Math.max(
        0,
        (Math.min(distFromOrigin, distFromPod, Math.max(0, distFromShip - 1.4)) -
          4.0) /
          5.0
      )
    );
    const outpostBlend = Math.min(
      1,
      Math.max(0, (distFromOutpost - 15.5) / 7.5)
    );

    // Rolling alien terrain with climbable 1-3 block terraces
    let height =
      this.config.baseHeight +
      plateauBlend *
        outpostBlend *
        ((noiseMain - 0.45) * 4.4 +
          (noiseDetail - 0.5) * 1.1 +
          (macroRegion - 0.48) * 5.0);

    // Phase 0 sculpted impact crater on the west flank (-12, -4)
    const westCraterDist = Math.hypot(wx + 12, wz + 4);
    if (westCraterDist < 6.8) {
      const t = westCraterDist / 6.8;
      if (t < 0.7) {
        height -= (1 - (t / 0.7) * (t / 0.7)) * 2.3;
      } else {
        const rimT = 1 - Math.abs((t - 0.85) / 0.15);
        height += Math.max(0, rimT) * 1.4;
      }
    }

    // Phase 0 elevated basalt mesa on the east flank (+13, -9)
    const eastMesaDist = Math.hypot(wx - 13, wz + 9);
    if (eastMesaDist < 6.5) {
      const t = 1 - eastMesaDist / 6.5;
      height += t * t * 3.4;
    }

    // Subtle ringed crater ridge around the initial landing basin (radius 20..30),
    // gently tapering back into open infinite crater plains beyond radius 32
    if (distFromOrigin > 19 && distFromOrigin < 36) {
      const bell = Math.sin(((distFromOrigin - 19) / 17) * Math.PI);
      const northOpenFactor = wz < -10 ? 0.35 : 0.95;
      const ridgeWave =
        0.6 +
        0.4 * valueNoise2D(wx * 0.11, wz * 0.11, this.config.seed + 777);
      height += bell * bell * 3.8 * northOpenFactor * ridgeWave;
    }

    // Deterministic distant impact craters on a tiled macro grid for infinite exploration
    if (distFromOrigin >= 30 && distFromOutpost > 22) {
      const cellSize = 36;
      const cellX = Math.floor(wx / cellSize);
      const cellZ = Math.floor(wz / cellSize);
      const hasCrater = hash2D(cellX, cellZ, this.config.seed + 4129) > 0.48;
      if (hasCrater) {
        const cx =
          cellX * cellSize +
          8 +
          hash2D(cellX, cellZ, this.config.seed + 4211) * (cellSize - 16);
        const cz =
          cellZ * cellSize +
          8 +
          hash2D(cellX, cellZ, this.config.seed + 4327) * (cellSize - 16);
        const radius =
          5.5 + hash2D(cellX, cellZ, this.config.seed + 4409) * 4.5;
        const d = Math.hypot(wx - cx, wz - cz);
        if (d < radius) {
          const t = d / radius;
          if (t < 0.72) {
            height -= (1 - (t / 0.72) * (t / 0.72)) * 2.6;
          } else {
            const rimT = 1 - Math.abs((t - 0.86) / 0.14);
            height += Math.max(0, rimT) * 1.4;
          }
        }
      }
    }

    const surfaceY = Math.max(3, Math.min(CHUNK_HEIGHT - 8, Math.round(height)));
    const regionId =
      distFromOrigin < 28
        ? 'landing_basin'
        : macroRegion > 0.58
          ? 'basalt_highlands'
          : 'crater_plains';

    return { regionId, surfaceY, dustFactor, crystalAffinity };
  }

  /**
   * Computes surface block top Y coordinate for any world (wx, wz).
   */
  public getColumnHeight(wx: number, wz: number): number {
    return this.sampleColumn(wx, wz).surfaceY;
  }

  private isInCrystalCluster(wx: number, wz: number, crystalAffinity: number): boolean {
    const distFromOrigin = Math.hypot(wx, wz);
    if (distFromOrigin < 26) {
      for (let i = 0; i < SPAWN_CRYSTAL_CLUSTERS.length; i++) {
        const c = SPAWN_CRYSTAL_CLUSTERS[i];
        if (Math.hypot(wx - c.x, wz - c.z) <= c.radius) {
          return true;
        }
      }
      return false;
    }
    return crystalAffinity > 0.84;
  }

  /**
   * Extension hook for future underground caves / subterranean voids.
   */
  protected isSubterraneanVoid(_wx: number, _wy: number, _wz: number): boolean {
    return false;
  }

  public generateChunk(chunkX: number, chunkZ: number): VoxelChunk {
    const chunk = new VoxelChunk(chunkX, chunkZ);
    const originX = chunkX * CHUNK_SIZE;
    const originZ = chunkZ * CHUNK_SIZE;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = originX + lx;
        const wz = originZ + lz;
        const sample = this.sampleColumn(wx, wz);
        const surfaceY = sample.surfaceY;

        const distFromPod = Math.hypot(wx, wz + 7);
        const distFromOrigin = Math.hypot(wx, wz);
        const inOutpostPad =
          wx >= 6 && wx <= 30 && wz >= -90 && wz <= -74;
        const inDrillShaft = wx >= 8 && wx <= 10 && wz >= -88 && wz <= -86;
        if (inDrillShaft) {
          continue;
        }
        const oreRoll = hash2D(wx, wz, this.config.seed + 991);
        const inCluster = this.isInCrystalCluster(wx, wz, sample.crystalAffinity);

        for (let y = 0; y <= surfaceY; y++) {
          if (y > 0 && y < surfaceY - 1 && this.isSubterraneanVoid(wx, y, wz)) {
            continue;
          }

          let block: VoxelBlockType;

          if (y === 0) {
            block = VoxelBlockType.OBSIDIAN;
          } else if (y === surfaceY) {
            if (
              distFromPod <= 2.6 ||
              (distFromOrigin <= 1.8 && Math.abs(wx) <= 1 && Math.abs(wz) <= 1) ||
              inOutpostPad
            ) {
              block = VoxelBlockType.ALLOY_PLATE;
            } else if (inCluster && oreRoll > 0.52) {
              block = VoxelBlockType.CRYSTAL_ORE;
            } else if (
              surfaceY >= this.config.baseHeight + 3 ||
              sample.regionId === 'basalt_highlands'
            ) {
              block =
                oreRoll > 0.65
                  ? VoxelBlockType.OBSIDIAN
                  : VoxelBlockType.BASALT;
            } else if (sample.dustFactor > 0.6) {
              block = VoxelBlockType.CRATER_DUST;
            } else {
              block = VoxelBlockType.REGOLITH;
            }
          } else if (y >= surfaceY - 2) {
            block = VoxelBlockType.BASALT;
          } else {
            block = y <= 2 ? VoxelBlockType.OBSIDIAN : VoxelBlockType.BASALT;
          }

          chunk.setBlock(lx, y, lz, block);
        }

        // Sculpted crystal spires strictly within crystal outcrops
        if (inCluster && surfaceY < CHUNK_HEIGHT - 4 && oreRoll > 0.8) {
          chunk.setBlock(lx, surfaceY + 1, lz, VoxelBlockType.CRYSTAL_ORE);
        }
      }
    }

    chunk.dirty = true;
    return chunk;
  }
}
