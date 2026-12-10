import { Vec3 } from '../engine/types';
import { ChunkCoord, worldToChunkCoord } from './VoxelCoordinates';
import { CHUNK_HEIGHT, isBlockSolid, VoxelBlockType } from './VoxelTypes';

export const MAX_INTERACTION_DISTANCE = 6.5;

export interface VoxelRaycastQuery {
  isChunkLoaded: (cx: number, cz: number) => boolean;
  getBlock: (wx: number, wy: number, wz: number) => VoxelBlockType;
  isProtectedVoxel?: (wx: number, wy: number, wz: number) => boolean;
}

export interface VoxelTargetHit {
  voxelPos: Vec3;
  chunkCoord: ChunkCoord;
  normal: Vec3;
  placePos: Vec3;
  placeChunkCoord: ChunkCoord;
  blockType: VoxelBlockType;
  /** Distance from the player's eye/interaction origin to the hit point. */
  distance: number;
  /** True when the block cannot be mined (bedrock or protected spacecraft foundation). */
  isProtected: boolean;
}

/**
 * Fast exact 3D grid DDA (Amanatides & Woo) voxel raycaster.
 * Supports both First-Person and Third-Person targeting by casting from the active camera center
 * while measuring interaction reach relative to `playerEyePos` and skipping hits behind the player.
 */
export function raycastVoxelFromCamera(
  cameraPos: Vec3,
  cameraDir: Vec3,
  playerEyePos: Vec3,
  maxInteractionDistance: number,
  query: VoxelRaycastQuery
): VoxelTargetHit | null {
  const dirLen = Math.hypot(cameraDir.x, cameraDir.y, cameraDir.z);
  if (dirLen < 1e-6) return null;

  const dx = cameraDir.x / dirLen;
  const dy = cameraDir.y / dirLen;
  const dz = cameraDir.z / dirLen;

  // Project player eye onto camera ray so Third-Person rays reach `maxInteractionDistance` past the astronaut
  const camToPlayerX = playerEyePos.x - cameraPos.x;
  const camToPlayerY = playerEyePos.y - cameraPos.y;
  const camToPlayerZ = playerEyePos.z - cameraPos.z;
  const playerProjection =
    camToPlayerX * dx + camToPlayerY * dy + camToPlayerZ * dz;
  const minRayT = Math.max(0.05, playerProjection - 0.35);
  const maxRayT = Math.max(0, playerProjection) + maxInteractionDistance + 1.0;

  let vx = Math.floor(cameraPos.x);
  let vy = Math.floor(cameraPos.y);
  let vz = Math.floor(cameraPos.z);

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX =
    stepX > 0
      ? (vx + 1 - cameraPos.x) * tDeltaX
      : stepX < 0
        ? (cameraPos.x - vx) * tDeltaX
        : Infinity;
  let tMaxY =
    stepY > 0
      ? (vy + 1 - cameraPos.y) * tDeltaY
      : stepY < 0
        ? (cameraPos.y - vy) * tDeltaY
        : Infinity;
  let tMaxZ =
    stepZ > 0
      ? (vz + 1 - cameraPos.z) * tDeltaZ
      : stepZ < 0
        ? (cameraPos.z - vz) * tDeltaZ
        : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  const maxSteps = Math.ceil(maxRayT * 3) + 8;

  for (let step = 0; step < maxSteps; step++) {
    if (t > maxRayT) break;

    if (vy >= 0 && vy < CHUNK_HEIGHT) {
      const cx = worldToChunkCoord(vx);
      const cz = worldToChunkCoord(vz);
      if (!query.isChunkLoaded(cx, cz)) {
        // Never target blocks in unloaded or unavailable chunks
        if (t >= minRayT) return null;
      } else {
        const block = query.getBlock(vx, vy, vz);
        if (isBlockSolid(block) && t >= minRayT) {
          const hitX = cameraPos.x + dx * t;
          const hitY = cameraPos.y + dy * t;
          const hitZ = cameraPos.z + dz * t;
          const playerDist = Math.hypot(
            hitX - playerEyePos.x,
            hitY - playerEyePos.y,
            hitZ - playerEyePos.z
          );
          if (playerDist > maxInteractionDistance) {
            return null;
          }

          // If ray started inside a solid voxel on step 0, approximate outward normal
          if (nx === 0 && ny === 0 && nz === 0) {
            ny = 1;
          }

          const placeX = vx + nx;
          const placeY = vy + ny;
          const placeZ = vz + nz;

          const isProtected =
            vy === 0 || (query.isProtectedVoxel?.(vx, vy, vz) ?? false);

          return {
            voxelPos: { x: vx, y: vy, z: vz },
            chunkCoord: { x: cx, z: cz },
            normal: { x: nx, y: ny, z: nz },
            placePos: { x: placeX, y: placeY, z: placeZ },
            placeChunkCoord: {
              x: worldToChunkCoord(placeX),
              z: worldToChunkCoord(placeZ),
            },
            blockType: block,
            distance: playerDist,
            isProtected,
          };
        }
      }
    }

    // Advance DDA to next voxel boundary
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      t = tMaxX;
      vx += stepX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      t = tMaxY;
      vy += stepY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      t = tMaxZ;
      vz += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }

  return null;
}
