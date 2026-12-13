import { StaticBoxCollider, Vec3 } from '../../engine/types';

export interface TerrainPhysicsConfig {
  maxWalkableSlopeDegrees: number;
  maxSlideSlopeDegrees: number;
  slopeDetectionTolerance: number;
  groundSnapDistance: number;
  maximumStepHeight: number;
  slideAcceleration: number;
  maximumSlideSpeed: number;
  groundContactTolerance: number;
}

export const DEFAULT_TERRAIN_PHYSICS_CONFIG: Readonly<TerrainPhysicsConfig> = {
  maxWalkableSlopeDegrees: 38,
  maxSlideSlopeDegrees: 75,
  slopeDetectionTolerance: 0.75,
  groundSnapDistance: 0.35,
  maximumStepHeight: 0.45,
  slideAcceleration: 14.5,
  maximumSlideSpeed: 7.5,
  groundContactTolerance: 0.04,
};

export function normalizeTerrainPhysicsConfig(
  partial: Partial<TerrainPhysicsConfig> = {}
): TerrainPhysicsConfig {
  const merged = { ...DEFAULT_TERRAIN_PHYSICS_CONFIG, ...partial };
  const maxWalkable = Math.max(
    5,
    Math.min(
      80,
      Number.isFinite(merged.maxWalkableSlopeDegrees)
        ? merged.maxWalkableSlopeDegrees
        : DEFAULT_TERRAIN_PHYSICS_CONFIG.maxWalkableSlopeDegrees
    )
  );
  const maxSlide = Math.max(
    maxWalkable,
    Math.min(
      89,
      Number.isFinite(merged.maxSlideSlopeDegrees)
        ? merged.maxSlideSlopeDegrees
        : DEFAULT_TERRAIN_PHYSICS_CONFIG.maxSlideSlopeDegrees
    )
  );
  return {
    maxWalkableSlopeDegrees: maxWalkable,
    maxSlideSlopeDegrees: maxSlide,
    slopeDetectionTolerance: Math.max(
      0,
      Math.min(
        5,
        Number.isFinite(merged.slopeDetectionTolerance)
          ? merged.slopeDetectionTolerance
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.slopeDetectionTolerance
      )
    ),
    groundSnapDistance: Math.max(
      0,
      Math.min(
        1.2,
        Number.isFinite(merged.groundSnapDistance)
          ? merged.groundSnapDistance
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.groundSnapDistance
      )
    ),
    maximumStepHeight: Math.max(
      0.05,
      Math.min(
        1.2,
        Number.isFinite(merged.maximumStepHeight)
          ? merged.maximumStepHeight
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.maximumStepHeight
      )
    ),
    slideAcceleration: Math.max(
      0,
      Math.min(
        40,
        Number.isFinite(merged.slideAcceleration)
          ? merged.slideAcceleration
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.slideAcceleration
      )
    ),
    maximumSlideSpeed: Math.max(
      0.5,
      Math.min(
        20,
        Number.isFinite(merged.maximumSlideSpeed)
          ? merged.maximumSlideSpeed
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.maximumSlideSpeed
      )
    ),
    groundContactTolerance: Math.max(
      0.005,
      Math.min(
        0.25,
        Number.isFinite(merged.groundContactTolerance)
          ? merged.groundContactTolerance
          : DEFAULT_TERRAIN_PHYSICS_CONFIG.groundContactTolerance
      )
    ),
  };
}

export type TerrainSlopeKind = 'flat' | 'gentle' | 'moderate' | 'steep' | 'missing';

export interface TerrainSurfaceInput {
  inBounds: boolean;
  height: number | null;
  normal?: Vec3 | null;
}

export interface TerrainSlopeClassification {
  hasSurface: boolean;
  kind: TerrainSlopeKind;
  walkable: boolean;
  steep: boolean;
  verySteep: boolean;
  slopeDegrees: number;
  slopeY: number;
  normal: Vec3;
  downhillDirX: number;
  downhillDirZ: number;
}

export type TerrainCollisionShape =
  | {
      kind: 'box';
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      minZ: number;
      maxZ: number;
    }
  | {
      kind: 'sphere';
      x: number;
      y: number;
      z: number;
      radius: number;
    }
  | {
      kind: 'capsule';
      x: number;
      minY: number;
      maxY: number;
      z: number;
      radius: number;
    };

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Validates and normalizes a sampled terrain normal against degenerate, NaN,
 * zero-length, or inverted vectors. Falls back safely to world up (0, 1, 0).
 */
export function validateSurfaceNormal(
  normal: Vec3 | null | undefined,
  out?: Vec3
): Vec3 {
  const target = out ?? { x: 0, y: 1, z: 0 };
  if (
    !normal ||
    !Number.isFinite(normal.x) ||
    !Number.isFinite(normal.y) ||
    !Number.isFinite(normal.z)
  ) {
    target.x = 0;
    target.y = 1;
    target.z = 0;
    return target;
  }

  const len = Math.hypot(normal.x, normal.y, normal.z);
  if (len <= 1e-5 || normal.y <= 0) {
    target.x = 0;
    target.y = 1;
    target.z = 0;
    return target;
  }

  target.x = normal.x / len;
  target.y = normal.y / len;
  target.z = normal.z / len;
  return target;
}

/**
 * Computes surface slope angle in degrees relative to world up (0, 1, 0).
 */
export function calculateSlopeAngleDegrees(normal: Vec3 | null | undefined): number {
  if (
    !normal ||
    !Number.isFinite(normal.x) ||
    !Number.isFinite(normal.y) ||
    !Number.isFinite(normal.z)
  ) {
    return 0;
  }
  const len = Math.hypot(normal.x, normal.y, normal.z);
  if (len <= 1e-5 || normal.y <= 0) {
    return 0;
  }
  const ny = Math.max(-1, Math.min(1, normal.y / len));
  return Math.acos(ny) * RAD_TO_DEG;
}

/**
 * Classifies sampled terrain into flat, gentle, moderate, steep, or missing.
 * Applies slopeDetectionTolerance hysteresis when transitioning out of a steep slope
 * to avoid flickering between grounded and sliding right at the threshold.
 */
export function classifyTerrainSlope(
  sample: TerrainSurfaceInput | null | undefined,
  config: TerrainPhysicsConfig = DEFAULT_TERRAIN_PHYSICS_CONFIG,
  wasOnSteepSlope = false,
  out?: TerrainSlopeClassification
): TerrainSlopeClassification {
  const target: TerrainSlopeClassification = out ?? {
    hasSurface: false,
    kind: 'missing',
    walkable: false,
    steep: false,
    verySteep: false,
    slopeDegrees: 0,
    slopeY: 1,
    normal: { x: 0, y: 1, z: 0 },
    downhillDirX: 0,
    downhillDirZ: 0,
  };

  if (
    !sample ||
    !sample.inBounds ||
    sample.height === null ||
    !Number.isFinite(sample.height)
  ) {
    target.hasSurface = false;
    target.kind = 'missing';
    target.walkable = false;
    target.steep = false;
    target.verySteep = false;
    target.slopeDegrees = 0;
    target.slopeY = 1;
    target.normal.x = 0;
    target.normal.y = 1;
    target.normal.z = 0;
    target.downhillDirX = 0;
    target.downhillDirZ = 0;
    return target;
  }

  validateSurfaceNormal(sample.normal, target.normal);
  const slopeY = Math.max(-1, Math.min(1, target.normal.y));
  const slopeDegrees = Math.acos(slopeY) * RAD_TO_DEG;

  const threshold = wasOnSteepSlope
    ? Math.max(0, config.maxWalkableSlopeDegrees - config.slopeDetectionTolerance)
    : config.maxWalkableSlopeDegrees + config.slopeDetectionTolerance * 0.25;

  const walkable = slopeDegrees <= threshold;
  const steep = !walkable;
  const verySteep = slopeDegrees > config.maxSlideSlopeDegrees;

  let kind: TerrainSlopeKind;
  if (steep) {
    kind = 'steep';
  } else if (slopeDegrees <= 5) {
    kind = 'flat';
  } else if (slopeDegrees <= 20) {
    kind = 'gentle';
  } else {
    kind = 'moderate';
  }

  const horizLen = Math.hypot(target.normal.x, target.normal.z);
  if (horizLen > 1e-4) {
    target.downhillDirX = target.normal.x / horizLen;
    target.downhillDirZ = target.normal.z / horizLen;
  } else {
    target.downhillDirX = 0;
    target.downhillDirZ = 0;
  }

  target.hasSurface = true;
  target.kind = kind;
  target.walkable = walkable;
  target.steep = steep;
  target.verySteep = verySteep;
  target.slopeDegrees = slopeDegrees;
  target.slopeY = slopeY;
  return target;
}

export interface HorizontalPushResult {
  x: number;
  z: number;
  hitX: boolean;
  hitZ: boolean;
}

/**
 * Resolves a player's horizontal AABB footprint against an array of StaticBoxColliders
 * using minimum-penetration separation in XZ when vertically overlapping, allowing smooth
 * sliding along obstacle faces and preventing snagging/jitter near slopes.
 */
export function depenetrateStaticCollidersXZ(
  x: number,
  y: number,
  z: number,
  halfW: number,
  height: number,
  colliders: readonly StaticBoxCollider[],
  stepAllowance = 0.05,
  out?: HorizontalPushResult
): HorizontalPushResult {
  const res = out ?? { x, z, hitX: false, hitZ: false };
  res.x = x;
  res.z = z;
  res.hitX = false;
  res.hitZ = false;

  const minY = y + stepAllowance;
  const maxY = y + height - 0.01;
  const skin = 0.001;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (maxY <= c.minY || minY >= c.maxY) continue;

    const pMinX = res.x - halfW;
    const pMaxX = res.x + halfW;
    const pMinZ = res.z - halfW;
    const pMaxZ = res.z + halfW;

    if (pMaxX <= c.minX || pMinX >= c.maxX || pMaxZ <= c.minZ || pMinZ >= c.maxZ) {
      continue;
    }

    const pushLeft = c.minX - pMaxX; // negative
    const pushRight = c.maxX - pMinX; // positive
    const pushBack = c.minZ - pMaxZ; // negative
    const pushFront = c.maxZ - pMinZ; // positive

    const bestX = Math.abs(pushLeft) < Math.abs(pushRight) ? pushLeft - skin : pushRight + skin;
    const bestZ = Math.abs(pushBack) < Math.abs(pushFront) ? pushBack - skin : pushFront + skin;

    if (Math.abs(bestX) <= Math.abs(bestZ)) {
      res.x += bestX;
      res.hitX = true;
    } else {
      res.z += bestZ;
      res.hitZ = true;
    }
  }

  return res;
}

/**
 * Resolves horizontal overlap against a generic TerrainCollisionShape (box, sphere, or capsule).
 * Designed so future stages can mix cylindrical/spherical rock props with AABBs cleanly.
 */
export function resolveCollisionShapeXZ(
  x: number,
  y: number,
  z: number,
  halfW: number,
  height: number,
  shape: TerrainCollisionShape,
  stepAllowance = 0.05,
  out?: HorizontalPushResult
): HorizontalPushResult {
  const res = out ?? { x, z, hitX: false, hitZ: false };
  res.x = x;
  res.z = z;
  res.hitX = false;
  res.hitZ = false;

  if (shape.kind === 'box') {
    return depenetrateStaticCollidersXZ(
      x,
      y,
      z,
      halfW,
      height,
      [shape],
      stepAllowance,
      res
    );
  }

  const shapeMinY = shape.kind === 'sphere' ? shape.y - shape.radius : shape.minY;
  const shapeMaxY = shape.kind === 'sphere' ? shape.y + shape.radius : shape.maxY;
  const minY = y + stepAllowance;
  const maxY = y + height - 0.01;
  if (maxY <= shapeMinY || minY >= shapeMaxY) {
    return res;
  }

  const minDist = halfW + shape.radius;
  const dx = x - shape.x;
  const dz = z - shape.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return res;
  }

  const dist = Math.sqrt(distSq);
  const nx = dist > 1e-5 ? dx / dist : 1;
  const nz = dist > 1e-5 ? dz / dist : 0;
  const push = minDist - dist + 0.001;
  res.x = x + nx * push;
  res.z = z + nz * push;
  res.hitX = Math.abs(nx) > 0.25;
  res.hitZ = Math.abs(nz) > 0.25;
  return res;
}
