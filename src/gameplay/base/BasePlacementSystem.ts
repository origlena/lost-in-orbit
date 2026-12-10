import { Vec3 } from '../../engine/types';
import { PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../../player/VoxelPhysics';
import { StaticBoxCollider } from '../../world/LandingPodProp';
import { chunkKey, worldToChunkCoord } from '../../world/VoxelCoordinates';
import { CHUNK_HEIGHT } from '../../world/VoxelTypes';
import { InventorySystem } from '../inventory/InventorySystem';
import { BaseRegistry, MAX_BASE_PLACEMENT_DISTANCE } from './BaseRegistry';
import {
  BasePlacementResult,
  BasePlacementValidation,
  BaseStructureDefinition,
  BaseStructureId,
  PlacedBaseStructure,
} from './BaseTypes';

export interface BaseWorldQuery {
  isChunkLoaded: (cx: number, cz: number) => boolean;
  isSolidVoxel: (wx: number, wy: number, wz: number) => boolean;
  getProtectedLandmarkColliders: () => StaticBoxCollider[];
}

export interface BasePlacementSink {
  getStructures: () => PlacedBaseStructure[];
  registerPlacedStructure: (
    type: BaseStructureId,
    origin: Vec3,
    rotationQuarterTurns: number,
    bounds: StaticBoxCollider,
    colliders: StaticBoxCollider[],
    occupiedCells: Vec3[],
    chunkKeys: string[]
  ) => PlacedBaseStructure;
}

function boxesOverlap(a: StaticBoxCollider, b: StaticBoxCollider): boolean {
  return (
    a.maxX > b.minX &&
    a.minX < b.maxX &&
    a.maxY > b.minY &&
    a.minY < b.maxY &&
    a.maxZ > b.minZ &&
    a.minZ < b.maxZ
  );
}

export function normalizeQuarterTurns(rot: number): number {
  return ((Math.floor(rot) % 4) + 4) % 4;
}

export function getRotatedFootprint(
  def: BaseStructureDefinition,
  rotationQuarterTurns: number
): { width: number; height: number; depth: number } {
  const r = normalizeQuarterTurns(rotationQuarterTurns);
  if (r === 1 || r === 3) {
    return {
      width: def.footprint.depth,
      height: def.footprint.height,
      depth: def.footprint.width,
    };
  }
  return { ...def.footprint };
}

/**
 * Generates exact physics colliders for a placed structure so walls/storage/solar block
 * movement cleanly while doorways and habitats preserve walkable openings.
 */
export function buildStructureColliders(
  def: BaseStructureDefinition,
  origin: Vec3,
  rotationQuarterTurns: number
): StaticBoxCollider[] {
  const rot = normalizeQuarterTurns(rotationQuarterTurns);
  const fp = getRotatedFootprint(def, rot);
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;

  if (def.id === BaseStructureId.BASE_FLOOR) {
    return [
      {
        minX: ox,
        maxX: ox + fp.width,
        minY: oy,
        maxY: oy + (def.walkableTopOffset ?? 0.22),
        minZ: oz,
        maxZ: oz + fp.depth,
      },
    ];
  }

  if (def.id === BaseStructureId.BASE_WALL) {
    const alongX = rot === 0 || rot === 2;
    const thickness = 0.28;
    if (alongX) {
      return [
        {
          minX: ox,
          maxX: ox + 1,
          minY: oy,
          maxY: oy + 2.0,
          minZ: oz + 0.5 - thickness / 2,
          maxZ: oz + 0.5 + thickness / 2,
        },
      ];
    }
    return [
      {
        minX: ox + 0.5 - thickness / 2,
        maxX: ox + 0.5 + thickness / 2,
        minY: oy,
        maxY: oy + 2.0,
        minZ: oz,
        maxZ: oz + 1,
      },
    ];
  }

  if (def.id === BaseStructureId.BASE_DOORWAY) {
    // Solid side jambs leaving a clear 0.72m-wide walkable central opening (> 2 * PLAYER_HALF_WIDTH = 0.64m)
    const alongX = rot === 0 || rot === 2;
    const thickness = 0.28;
    const jamb = 0.14;
    if (alongX) {
      return [
        {
          minX: ox,
          maxX: ox + jamb,
          minY: oy,
          maxY: oy + 2.0,
          minZ: oz + 0.5 - thickness / 2,
          maxZ: oz + 0.5 + thickness / 2,
        },
        {
          minX: ox + 1 - jamb,
          maxX: ox + 1,
          minY: oy,
          maxY: oy + 2.0,
          minZ: oz + 0.5 - thickness / 2,
          maxZ: oz + 0.5 + thickness / 2,
        },
      ];
    }
    return [
      {
        minX: ox + 0.5 - thickness / 2,
        maxX: ox + 0.5 + thickness / 2,
        minY: oy,
        maxY: oy + 2.0,
        minZ: oz,
        maxZ: oz + jamb,
      },
      {
        minX: ox + 0.5 - thickness / 2,
        maxX: ox + 0.5 + thickness / 2,
        minY: oy,
        maxY: oy + 2.0,
        minZ: oz + 1 - jamb,
        maxZ: oz + 1,
      },
    ];
  }

  if (def.id === BaseStructureId.STORAGE_CONTAINER) {
    return [
      {
        minX: ox + 0.08,
        maxX: ox + 0.92,
        minY: oy,
        maxY: oy + 0.92,
        minZ: oz + 0.08,
        maxZ: oz + 0.92,
      },
    ];
  }

  if (def.id === BaseStructureId.SOLAR_GENERATOR) {
    return [
      {
        minX: ox + 0.12,
        maxX: ox + 0.88,
        minY: oy,
        maxY: oy + 1.65,
        minZ: oz + 0.12,
        maxZ: oz + 0.88,
      },
    ];
  }

  if (def.id === BaseStructureId.FUEL_CELL_STATION) {
    return [
      {
        minX: ox + 0.1,
        maxX: ox + 0.9,
        minY: oy,
        maxY: oy + 1.85,
        minZ: oz + 0.1,
        maxZ: oz + 0.9,
      },
    ];
  }

  // Habitat Module (3x3x3): walkable interior with a 1.2m wide doorway on its rotated front face
  const t = 0.24;
  const h = 2.65;
  const floor: StaticBoxCollider = {
    minX: ox,
    maxX: ox + 3,
    minY: oy,
    maxY: oy + 0.16,
    minZ: oz,
    maxZ: oz + 3,
  };
  const roof: StaticBoxCollider = {
    minX: ox,
    maxX: ox + 3,
    minY: oy + h - 0.22,
    maxY: oy + h,
    minZ: oz,
    maxZ: oz + 3,
  };
  const northWall: StaticBoxCollider = {
    minX: ox,
    maxX: ox + 3,
    minY: oy,
    maxY: oy + h,
    minZ: oz,
    maxZ: oz + t,
  };
  const southWall: StaticBoxCollider = {
    minX: ox,
    maxX: ox + 3,
    minY: oy,
    maxY: oy + h,
    minZ: oz + 3 - t,
    maxZ: oz + 3,
  };
  const westWall: StaticBoxCollider = {
    minX: ox,
    maxX: ox + t,
    minY: oy,
    maxY: oy + h,
    minZ: oz,
    maxZ: oz + 3,
  };
  const eastWall: StaticBoxCollider = {
    minX: ox + 3 - t,
    maxX: ox + 3,
    minY: oy,
    maxY: oy + h,
    minZ: oz,
    maxZ: oz + 3,
  };

  // Front opening side panels depending on rotation:
  // rot 0 => opening faces +Z (south), rot 1 => +X (east), rot 2 => -Z (north), rot 3 => -X (west)
  if (rot === 0) {
    return [
      floor,
      roof,
      northWall,
      westWall,
      eastWall,
      { minX: ox, maxX: ox + 0.9, minY: oy, maxY: oy + h, minZ: oz + 3 - t, maxZ: oz + 3 },
      { minX: ox + 2.1, maxX: ox + 3, minY: oy, maxY: oy + h, minZ: oz + 3 - t, maxZ: oz + 3 },
    ];
  }
  if (rot === 1) {
    return [
      floor,
      roof,
      northWall,
      southWall,
      westWall,
      { minX: ox + 3 - t, maxX: ox + 3, minY: oy, maxY: oy + h, minZ: oz, maxZ: oz + 0.9 },
      { minX: ox + 3 - t, maxX: ox + 3, minY: oy, maxY: oy + h, minZ: oz + 2.1, maxZ: oz + 3 },
    ];
  }
  if (rot === 2) {
    return [
      floor,
      roof,
      southWall,
      westWall,
      eastWall,
      { minX: ox, maxX: ox + 0.9, minY: oy, maxY: oy + h, minZ: oz, maxZ: oz + t },
      { minX: ox + 2.1, maxX: ox + 3, minY: oy, maxY: oy + h, minZ: oz, maxZ: oz + t },
    ];
  }
  return [
    floor,
    roof,
    northWall,
    southWall,
    eastWall,
    { minX: ox, maxX: ox + t, minY: oy, maxY: oy + h, minZ: oz, maxZ: oz + 0.9 },
    { minX: ox, maxX: ox + t, minY: oy, maxY: oy + h, minZ: oz + 2.1, maxZ: oz + 3 },
  ];
}

/**
 * Pure base placement validator and atomic transaction executor.
 * Validates distance, chunk loading, terrain/floor support, voxel clearance, landmark protection,
 * structure overlap, player AABB overlap, and inventory resources before committing.
 */
export class BasePlacementSystem {
  public readonly registry: BaseRegistry;

  constructor(registry: BaseRegistry = new BaseRegistry()) {
    this.registry = registry;
  }

  public validatePlacement(
    structureId: BaseStructureId,
    rawOrigin: Vec3,
    rotationQuarterTurns: number,
    playerPos: Vec3,
    inventory: InventorySystem,
    world: BaseWorldQuery,
    existingStructures: PlacedBaseStructure[],
    maxDistance = MAX_BASE_PLACEMENT_DISTANCE
  ): BasePlacementValidation {
    const def = this.registry.getById(structureId);
    const origin: Vec3 = {
      x: Math.floor(rawOrigin.x),
      y: Math.floor(rawOrigin.y),
      z: Math.floor(rawOrigin.z),
    };
    const rot = normalizeQuarterTurns(rotationQuarterTurns);

    if (!def) {
      return {
        canPlace: false,
        geometryValid: false,
        hasResources: false,
        reason: 'Unknown base structure',
        origin,
        rotationQuarterTurns: rot,
        bounds: {
          minX: origin.x,
          maxX: origin.x + 1,
          minY: origin.y,
          maxY: origin.y + 1,
          minZ: origin.z,
          maxZ: origin.z + 1,
        },
        occupiedCells: [],
        chunkKeys: [],
      };
    }

    const fp = getRotatedFootprint(def, rot);
    const bounds: StaticBoxCollider = {
      minX: origin.x,
      maxX: origin.x + fp.width,
      minY: origin.y,
      maxY: origin.y + fp.height,
      minZ: origin.z,
      maxZ: origin.z + fp.depth,
    };

    const occupiedCells: Vec3[] = [];
    const chunkKeySet = new Set<string>();
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dz = 0; dz < fp.depth; dz++) {
        for (let dx = 0; dx < fp.width; dx++) {
          const cx = origin.x + dx;
          const cy = origin.y + dy;
          const cz = origin.z + dz;
          occupiedCells.push({ x: cx, y: cy, z: cz });
          chunkKeySet.add(
            chunkKey(worldToChunkCoord(cx), worldToChunkCoord(cz))
          );
        }
      }
    }
    const chunkKeys = Array.from(chunkKeySet);

    const hasResources = def.ingredients.every((ing) =>
      inventory.hasItem(ing.itemId, ing.quantity)
    );

    // 1. Check interaction distance to structure center
    const centerX = origin.x + fp.width * 0.5;
    const centerY = origin.y + fp.height * 0.5;
    const centerZ = origin.z + fp.depth * 0.5;
    const dist = Math.hypot(
      centerX - playerPos.x,
      centerY - (playerPos.y + 1.0),
      centerZ - playerPos.z
    );
    if (dist > maxDistance) {
      return {
        canPlace: false,
        geometryValid: false,
        hasResources,
        reason: 'Placement target is out of range',
        origin,
        rotationQuarterTurns: rot,
        bounds,
        occupiedCells,
        chunkKeys,
      };
    }

    // 2. Vertical build limits
    if (origin.y <= 0 || origin.y + fp.height >= CHUNK_HEIGHT) {
      return {
        canPlace: false,
        geometryValid: false,
        hasResources,
        reason: 'Outside vertical build limits',
        origin,
        rotationQuarterTurns: rot,
        bounds,
        occupiedCells,
        chunkKeys,
      };
    }

    // 3. Ensure every chunk touched by the footprint is loaded (cross-chunk safe)
    for (let dz = 0; dz < fp.depth; dz++) {
      for (let dx = 0; dx < fp.width; dx++) {
        const chX = worldToChunkCoord(origin.x + dx);
        const chZ = worldToChunkCoord(origin.z + dz);
        if (!world.isChunkLoaded(chX, chZ)) {
          return {
            canPlace: false,
            geometryValid: false,
            hasResources,
            reason: 'Terrain chunk not loaded',
            origin,
            rotationQuarterTurns: rot,
            bounds,
            occupiedCells,
            chunkKeys,
          };
        }
      }
    }

    // 4. Validate footprint interior clearance against solid terrain voxels
    for (let i = 0; i < occupiedCells.length; i++) {
      const cell = occupiedCells[i];
      if (world.isSolidVoxel(cell.x, cell.y, cell.z)) {
        return {
          canPlace: false,
          geometryValid: false,
          hasResources,
          reason: 'Obstructed by terrain',
          origin,
          rotationQuarterTurns: rot,
          bounds,
          occupiedCells,
          chunkKeys,
        };
      }
    }

    // 5. Validate solid support under every base footprint column (terrain voxel or existing Base Floor)
    for (let dz = 0; dz < fp.depth; dz++) {
      for (let dx = 0; dx < fp.width; dx++) {
        const wx = origin.x + dx;
        const wz = origin.z + dz;
        const hasVoxelSupport = world.isSolidVoxel(wx, origin.y - 1, wz);
        const hasFloorSupport = existingStructures.some(
          (s) =>
            s.type === BaseStructureId.BASE_FLOOR &&
            s.origin.x === wx &&
            s.origin.z === wz &&
            s.origin.y === origin.y - 1
        );
        if (!hasVoxelSupport && !hasFloorSupport) {
          return {
            canPlace: false,
            geometryValid: false,
            hasResources,
            reason: 'Requires flat solid ground or base floor',
            origin,
            rotationQuarterTurns: rot,
            bounds,
            occupiedCells,
            chunkKeys,
          };
        }
      }
    }

    // 6. Reject overlap with Landing Pod and Damaged Spacecraft landmarks
    const protectedColliders = world.getProtectedLandmarkColliders();
    for (let i = 0; i < protectedColliders.length; i++) {
      const c = protectedColliders[i];
      const expanded: StaticBoxCollider = {
        minX: c.minX - 0.15,
        maxX: c.maxX + 0.15,
        minY: c.minY - 0.15,
        maxY: c.maxY + 0.15,
        minZ: c.minZ - 0.15,
        maxZ: c.maxZ + 0.15,
      };
      if (boxesOverlap(bounds, expanded)) {
        return {
          canPlace: false,
          geometryValid: false,
          hasResources,
          reason: 'Cannot overlap Landing Pod or Spacecraft',
          origin,
          rotationQuarterTurns: rot,
          bounds,
          occupiedCells,
          chunkKeys,
        };
      }
    }

    // 7. Reject overlap with existing placed base structures
    for (let i = 0; i < existingStructures.length; i++) {
      const other = existingStructures[i];
      // Allow placing walls/storage/solar/habitat cleanly on top of a Base Floor at y-1
      if (boxesOverlap(bounds, other.bounds)) {
        return {
          canPlace: false,
          geometryValid: false,
          hasResources,
          reason: 'Space occupied by another structure',
          origin,
          rotationQuarterTurns: rot,
          bounds,
          occupiedCells,
          chunkKeys,
        };
      }
    }

    // 8. Reject overlap with the astronaut's collision AABB
    const eps = 0.01;
    const playerBox: StaticBoxCollider = {
      minX: playerPos.x - PLAYER_HALF_WIDTH + eps,
      maxX: playerPos.x + PLAYER_HALF_WIDTH - eps,
      minY: playerPos.y + eps,
      maxY: playerPos.y + PLAYER_HEIGHT - eps,
      minZ: playerPos.z - PLAYER_HALF_WIDTH + eps,
      maxZ: playerPos.z + PLAYER_HALF_WIDTH - eps,
    };
    if (boxesOverlap(bounds, playerBox)) {
      return {
        canPlace: false,
        geometryValid: false,
        hasResources,
        reason: 'Blocked by astronaut',
        origin,
        rotationQuarterTurns: rot,
        bounds,
        occupiedCells,
        chunkKeys,
      };
    }

    if (!hasResources) {
      return {
        canPlace: false,
        geometryValid: true,
        hasResources: false,
        reason: 'Missing required construction resources',
        origin,
        rotationQuarterTurns: rot,
        bounds,
        occupiedCells,
        chunkKeys,
      };
    }

    return {
      canPlace: true,
      geometryValid: true,
      hasResources: true,
      origin,
      rotationQuarterTurns: rot,
      bounds,
      occupiedCells,
      chunkKeys,
    };
  }

  /**
   * Executes an atomic base structure placement. Consumes exact ingredients ONLY after all
   * placement validations pass, rolling back cleanly on any inventory error.
   */
  public placeStructure(
    structureId: BaseStructureId,
    rawOrigin: Vec3,
    rotationQuarterTurns: number,
    playerPos: Vec3,
    inventory: InventorySystem,
    world: BaseWorldQuery,
    sink: BasePlacementSink
  ): BasePlacementResult {
    const def = this.registry.getById(structureId);
    if (!def) {
      return {
        ok: false,
        reason: 'Unknown base structure',
        message: 'Unknown base structure',
      };
    }

    const validation = this.validatePlacement(
      structureId,
      rawOrigin,
      rotationQuarterTurns,
      playerPos,
      inventory,
      world,
      sink.getStructures()
    );

    if (!validation.canPlace) {
      const reason = validation.reason ?? 'Cannot place structure here';
      return { ok: false, reason, message: reason };
    }

    // Atomic ingredient consumption with rollback backup
    const backup = inventory.serialize();
    for (const ing of def.ingredients) {
      const removed = inventory.removeItem(ing.itemId, ing.quantity);
      if (!removed.ok) {
        inventory.deserialize(backup);
        const reason = removed.reason ?? 'Missing construction materials';
        return { ok: false, reason, message: reason };
      }
    }

    const colliders = buildStructureColliders(
      def,
      validation.origin,
      validation.rotationQuarterTurns
    );
    const structure = sink.registerPlacedStructure(
      structureId,
      validation.origin,
      validation.rotationQuarterTurns,
      validation.bounds,
      colliders,
      validation.occupiedCells,
      validation.chunkKeys
    );

    return {
      ok: true,
      structure,
      message: `Constructed ${def.name}`,
    };
  }
}
