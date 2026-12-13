import { InputSnapshot, PlayerState, StaticBoxCollider, Vec3 } from '../engine/types';
import {
  classifyTerrainSlope,
  DEFAULT_TERRAIN_PHYSICS_CONFIG,
  depenetrateStaticCollidersXZ,
  HorizontalPushResult,
  resolveCollisionShapeXZ,
  TerrainCollisionShape,
  TerrainPhysicsConfig,
  TerrainSlopeClassification,
} from '../world/terrain/TerrainPhysics';

export interface TerrainSurfaceQuery {
  inBounds: boolean;
  height: number | null;
  normal: Vec3;
}

export interface WorldCollisionQuery {
  isSolidAt: (bx: number, by: number, bz: number) => boolean;
  getStaticColliders: () => StaticBoxCollider[];
  getPlayableBounds: () => { minX: number; maxX: number; minZ: number; maxZ: number };
  getMinSafeY?: (x: number, z: number) => number;
  getRecoveryPosition?: (x: number, z: number) => Vec3;
  getSurfaceHeightAt?: (x: number, z: number) => number | null;
  getTerrainSurfaceAt?: (
    x: number,
    z: number,
    out?: TerrainSurfaceQuery
  ) => TerrainSurfaceQuery;
  getTerrainPhysicsConfig?: () => Readonly<TerrainPhysicsConfig>;
  getTerrainCollisionShapes?: () => readonly TerrainCollisionShape[];
  /**
   * Returns true when (x, y, z) lies inside a 3D shaft or cave volume under exterior terrain
   * so surface heightfield clamping/walls yield to underground floor & ceiling colliders.
   */
  shouldSuppressSurfaceCollision?: (x: number, y: number, z: number) => boolean;
}

export interface PhysicsStepResult {
  landed: boolean;
  impactSpeed: number;
  jumped: boolean;
  distanceMovedXZ: number;
}

export const PLAYER_HALF_WIDTH = 0.32;
export const PLAYER_HEIGHT = 1.75;
export const PLAYER_EYE_HEIGHT = 1.54;

export const PHYSICS_CONFIG = {
  walkSpeed: 5.4,
  sprintSpeed: 8.2,
  gravity: -19.5,
  maxFallSpeed: -32,
  jumpSpeed: 8.25,
  groundAccel: 38,
  airAccel: 14,
  groundFriction: 13,
  airDrag: 2.2,
  coyoteTime: 0.1,
  jumpBufferTime: 0.12,
  lookSensitivity: 0.0024,
  maxPitch: (82 * Math.PI) / 180,
};

export interface PhysicsAuxState {
  coyoteTimer: number;
  jumpBufferTimer: number;
  onSteepSlope?: boolean;
}

// Pre-allocated scratch structs to guarantee zero GC inside the 60Hz terrain physics step
const _curSurface: TerrainSurfaceQuery = {
  inBounds: false,
  height: null,
  normal: { x: 0, y: 1, z: 0 },
};
const _candSurface: TerrainSurfaceQuery = {
  inBounds: false,
  height: null,
  normal: { x: 0, y: 1, z: 0 },
};
const _projSurface: TerrainSurfaceQuery = {
  inBounds: false,
  height: null,
  normal: { x: 0, y: 1, z: 0 },
};
const _finalSurface: TerrainSurfaceQuery = {
  inBounds: false,
  height: null,
  normal: { x: 0, y: 1, z: 0 },
};

function createScratchSlope(): TerrainSlopeClassification {
  return {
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
}

const _curSlope = createScratchSlope();
const _candSlope = createScratchSlope();
const _projSlope = createScratchSlope();
const _finalSlope = createScratchSlope();
const _pushRes: HorizontalPushResult = { x: 0, z: 0, hitX: false, hitZ: false };

function queryTerrainSurface(
  world: WorldCollisionQuery,
  x: number,
  z: number,
  out: TerrainSurfaceQuery
): TerrainSurfaceQuery {
  if (world.getTerrainSurfaceAt) {
    return world.getTerrainSurfaceAt(x, z, out);
  }
  const h = world.getSurfaceHeightAt ? world.getSurfaceHeightAt(x, z) : null;
  out.inBounds = h !== null && Number.isFinite(h);
  out.height = out.inBounds ? h : null;
  out.normal.x = 0;
  out.normal.y = 1;
  out.normal.z = 0;
  return out;
}

/**
 * Checks whether an AABB overlaps any solid voxel or static prop collider.
 */
export function overlapsWorld(
  x: number,
  y: number,
  z: number,
  halfW: number,
  height: number,
  world: WorldCollisionQuery
): boolean {
  const eps = 0.0005;
  const minX = x - halfW + eps;
  const maxX = x + halfW - eps;
  const minY = y + eps;
  const maxY = y + height - eps;
  const minZ = z - halfW + eps;
  const maxZ = z + halfW - eps;

  const bx0 = Math.floor(minX);
  const bx1 = Math.floor(maxX);
  const by0 = Math.floor(minY);
  const by1 = Math.floor(maxY);
  const bz0 = Math.floor(minZ);
  const bz1 = Math.floor(maxZ);

  for (let by = by0; by <= by1; by++) {
    for (let bz = bz0; bz <= bz1; bz++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        if (world.isSolidAt(bx, by, bz)) {
          return true;
        }
      }
    }
  }

  const colliders = world.getStaticColliders();
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      maxX > c.minX &&
      minX < c.maxX &&
      maxY > c.minY &&
      minY < c.maxY &&
      maxZ > c.minZ &&
      minZ < c.maxZ
    ) {
      return true;
    }
  }

  return false;
}

function overlapsStaticColliders(
  x: number,
  y: number,
  z: number,
  halfW: number,
  height: number,
  world: WorldCollisionQuery,
  stepAllowance = 0.0005
): boolean {
  const eps = 0.0005;
  const minX = x - halfW + eps;
  const maxX = x + halfW - eps;
  const minY = y + stepAllowance;
  const maxY = y + height - eps;
  const minZ = z - halfW + eps;
  const maxZ = z + halfW - eps;

  const colliders = world.getStaticColliders();
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      maxX > c.minX &&
      minX < c.maxX &&
      maxY > c.minY &&
      minY < c.maxY &&
      maxZ > c.minZ &&
      minZ < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

function getSupportingColliderTopY(
  x: number,
  y: number,
  z: number,
  nextY: number,
  halfW: number,
  colliders: readonly StaticBoxCollider[],
  stepHeight: number,
  contactTol: number
): number {
  let topY = -Infinity;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + halfW > c.minX &&
      x - halfW < c.maxX &&
      z + halfW > c.minZ &&
      z - halfW < c.maxZ &&
      y >= c.maxY - stepHeight &&
      nextY <= c.maxY + contactTol
    ) {
      if (c.maxY > topY) {
        topY = c.maxY;
      }
    }
  }
  return topY;
}

function resolveAxisStaticColliderPush(
  axisPos: number,
  prevAxisPos: number,
  otherAxisPos: number,
  y: number,
  halfW: number,
  height: number,
  colliders: readonly StaticBoxCollider[],
  isX: boolean,
  stepAllowance: number
): { pos: number; collided: boolean } {
  let pos = axisPos;
  let collided = false;
  const eps = 0.0005;
  const skin = 0.001;
  const minY = y + stepAllowance;
  const maxY = y + height - eps;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (maxY <= c.minY || minY >= c.maxY) continue;

    if (isX) {
      if (otherAxisPos + halfW - eps <= c.minZ || otherAxisPos - halfW + eps >= c.maxZ) {
        continue;
      }
      if (pos + halfW - eps > c.minX && pos - halfW + eps < c.maxX) {
        collided = true;
        if (prevAxisPos <= c.minX - halfW + 0.02) {
          pos = c.minX - halfW - skin;
        } else if (prevAxisPos >= c.maxX + halfW - 0.02) {
          pos = c.maxX + halfW + skin;
        } else {
          pos = prevAxisPos;
        }
      }
    } else {
      if (otherAxisPos + halfW - eps <= c.minX || otherAxisPos - halfW + eps >= c.maxX) {
        continue;
      }
      if (pos + halfW - eps > c.minZ && pos - halfW + eps < c.maxZ) {
        collided = true;
        if (prevAxisPos <= c.minZ - halfW + 0.02) {
          pos = c.minZ - halfW - skin;
        } else if (prevAxisPos >= c.maxZ + halfW - 0.02) {
          pos = c.maxZ + halfW + skin;
        } else {
          pos = prevAxisPos;
        }
      }
    }
  }

  return { pos, collided };
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Pure deterministic character physics step.
 * Handles camera-relative WASD acceleration, gravity, coyote time, jump buffering,
 * variable jump cut, continuous slope-aware terrain movement & sliding (Stage 2.0B.2),
 * and axis-separated AABB collision against voxel terrain & landmarks.
 */
export function stepPlayerPhysics(
  state: PlayerState,
  aux: PhysicsAuxState,
  input: InputSnapshot,
  dt: number,
  world: WorldCollisionQuery
): PhysicsStepResult {
  const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;

  // Guard against any corrupted/NaN player coordinates before stepping
  if (
    !Number.isFinite(state.position.x) ||
    !Number.isFinite(state.position.y) ||
    !Number.isFinite(state.position.z) ||
    !Number.isFinite(state.velocity.x) ||
    !Number.isFinite(state.velocity.y) ||
    !Number.isFinite(state.velocity.z)
  ) {
    const recovery = world.getRecoveryPosition?.(0.5, 1.5) ?? { x: 0.5, y: 8, z: 1.5 };
    state.position.x = recovery.x;
    state.position.y = recovery.y;
    state.position.z = recovery.z;
    state.velocity.x = 0;
    state.velocity.y = 0;
    state.velocity.z = 0;
    state.grounded = false;
    aux.onSteepSlope = false;
  }

  // 1. Update camera yaw & pitch from mouse look deltas
  if (input.lookDeltaX !== 0 || input.lookDeltaY !== 0) {
    state.yaw = normalizeAngle(
      state.yaw - input.lookDeltaX * PHYSICS_CONFIG.lookSensitivity
    );
    state.pitch = Math.max(
      -PHYSICS_CONFIG.maxPitch,
      Math.min(
        PHYSICS_CONFIG.maxPitch,
        state.pitch - input.lookDeltaY * PHYSICS_CONFIG.lookSensitivity
      )
    );
  }

  const hasTerrainMode = Boolean(world.getTerrainSurfaceAt || world.getSurfaceHeightAt);
  const suppressCurSurface =
    hasTerrainMode &&
    Boolean(
      world.shouldSuppressSurfaceCollision?.(
        state.position.x,
        state.position.y,
        state.position.z
      )
    );
  const cfg = hasTerrainMode
    ? world.getTerrainPhysicsConfig?.() ?? DEFAULT_TERRAIN_PHYSICS_CONFIG
    : DEFAULT_TERRAIN_PHYSICS_CONFIG;
  const wasOnSteepSlope = Boolean(aux.onSteepSlope);
  if (hasTerrainMode && !suppressCurSurface) {
    queryTerrainSurface(world, state.position.x, state.position.z, _curSurface);
    classifyTerrainSlope(_curSurface, cfg, wasOnSteepSlope, _curSlope);
  } else {
    _curSurface.inBounds = false;
    _curSurface.height = null;
    classifyTerrainSlope(_curSurface, cfg, false, _curSlope);
  }

  // 2. Compute horizontal wish direction relative to yaw
  // Convention: yaw = 0 faces -Z; right = +X
  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = forwardX * input.moveForward + rightX * input.moveRight;
  let wishZ = forwardZ * input.moveForward + rightZ * input.moveRight;
  let wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // When sliding on a steep slope, strip uphill steering so player cannot fight or stall downhill slide
  if (wasOnSteepSlope && hasTerrainMode && _curSlope.hasSurface && _curSlope.steep && wishLen > 1e-4) {
    const downX = _curSlope.downhillDirX;
    const downZ = _curSlope.downhillDirZ;
    if (downX !== 0 || downZ !== 0) {
      const wishDotDown = wishX * downX + wishZ * downZ;
      if (wishDotDown < 0) {
        wishX -= wishDotDown * downX;
        wishZ -= wishDotDown * downZ;
        wishLen = Math.hypot(wishX, wishZ);
      }
    }
  }

  const maxSpeed = input.sprintHeld
    ? PHYSICS_CONFIG.sprintSpeed
    : PHYSICS_CONFIG.walkSpeed;

  const accel = state.grounded ? PHYSICS_CONFIG.groundAccel : PHYSICS_CONFIG.airAccel;
  const damping = state.grounded ? PHYSICS_CONFIG.groundFriction : PHYSICS_CONFIG.airDrag;

  if (wishLen > 1e-4) {
    state.velocity.x += wishX * accel * safeDt;
    state.velocity.z += wishZ * accel * safeDt;
    const hSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    if (hSpeed > maxSpeed && !wasOnSteepSlope) {
      const scale = maxSpeed / hSpeed;
      state.velocity.x *= scale;
      state.velocity.z *= scale;
    }

    // Smoothly orient astronaut visual body toward movement direction
    const targetBodyYaw = Math.atan2(-wishX, -wishZ);
    const diff = normalizeAngle(targetBodyYaw - state.bodyYaw);
    state.bodyYaw = normalizeAngle(
      state.bodyYaw + diff * (1 - Math.exp(-12 * safeDt))
    );
  } else if (!wasOnSteepSlope) {
    const decay = Math.exp(-damping * safeDt);
    state.velocity.x *= decay;
    state.velocity.z *= decay;
    if (Math.hypot(state.velocity.x, state.velocity.z) < 0.04) {
      state.velocity.x = 0;
      state.velocity.z = 0;
    }
  }

  // 3. Coyote time & jump input buffer (steep slopes never grant jump footing)
  if (state.grounded && !wasOnSteepSlope) {
    aux.coyoteTimer = PHYSICS_CONFIG.coyoteTime;
  } else {
    aux.coyoteTimer = wasOnSteepSlope
      ? 0
      : Math.max(0, aux.coyoteTimer - safeDt);
  }

  if (wasOnSteepSlope) {
    aux.jumpBufferTimer = 0;
  } else if (input.jumpPressed) {
    aux.jumpBufferTimer = PHYSICS_CONFIG.jumpBufferTime;
  } else {
    aux.jumpBufferTimer = Math.max(0, aux.jumpBufferTimer - safeDt);
  }

  let jumped = false;
  if (aux.jumpBufferTimer > 0 && aux.coyoteTimer > 0 && !wasOnSteepSlope) {
    state.velocity.y = PHYSICS_CONFIG.jumpSpeed;
    state.grounded = false;
    aux.coyoteTimer = 0;
    aux.jumpBufferTimer = 0;
    jumped = true;
  }

  // Variable jump height cut if Space released early while ascending
  if (!input.jumpHeld && state.velocity.y > PHYSICS_CONFIG.jumpSpeed * 0.45) {
    state.velocity.y *= 0.6;
  }

  // 4. Gravity integration
  state.velocity.y = Math.max(
    PHYSICS_CONFIG.maxFallSpeed,
    state.velocity.y + PHYSICS_CONFIG.gravity * safeDt
  );

  // 5. Collision resolution: continuous slope-aware terrain (when provided) vs discrete voxel grid
  const startX = state.position.x;
  const startZ = state.position.z;
  const wasGrounded = state.grounded;
  const wasSupported = wasGrounded || wasOnSteepSlope;
  let landed = false;
  let impactSpeed = 0;

  if (hasTerrainMode) {
    const colliders = world.getStaticColliders();
    const bounds = world.getPlayableBounds();

    // Inspect collider floor height under current position (_curSurface/_curSlope already sampled above)
    const curColliderTopY = getSupportingColliderTopY(
      startX,
      state.position.y,
      startZ,
      state.position.y,
      PLAYER_HALF_WIDTH,
      colliders,
      cfg.maximumStepHeight,
      cfg.groundContactTolerance
    );
    const curTerrainY =
      _curSurface.inBounds && _curSurface.height !== null ? _curSurface.height : -Infinity;
    const curFloorY = Math.max(curTerrainY, curColliderTopY);
    const standingOnCollider = curColliderTopY > curTerrainY + 0.002;

    // Stage C: Controlled steep-slope downhill sliding & uphill climb prevention
    if (wasOnSteepSlope && !jumped && !standingOnCollider && _curSlope.hasSurface && _curSlope.steep) {
      const downX = _curSlope.downhillDirX;
      const downZ = _curSlope.downhillDirZ;
      if (downX !== 0 || downZ !== 0) {
        // Prevent uphill climbing while sliding on steep terrain
        const velDotDown = state.velocity.x * downX + state.velocity.z * downZ;
        if (velDotDown < 0) {
          state.velocity.x -= velDotDown * downX;
          state.velocity.z -= velDotDown * downZ;
        }
        const slopeRad = (_curSlope.slopeDegrees * Math.PI) / 180;
        const slideFactor = Math.max(0.35, Math.sin(slopeRad));
        const slideAccel = cfg.slideAcceleration * slideFactor;
        state.velocity.x += downX * slideAccel * safeDt;
        state.velocity.z += downZ * slideAccel * safeDt;

        const slideSpd = Math.hypot(state.velocity.x, state.velocity.z);
        if (slideSpd > cfg.maximumSlideSpeed) {
          const cap = cfg.maximumSlideSpeed / slideSpd;
          state.velocity.x *= cap;
          state.velocity.z *= cap;
        }
      }
    }

    // Proposed horizontal step clamped cleanly to playable tile boundaries
    let candX = startX + state.velocity.x * safeDt;
    let candZ = startZ + state.velocity.z * safeDt;

    if (candX <= bounds.minX) {
      candX = bounds.minX;
      if (state.velocity.x < 0) state.velocity.x = 0;
    } else if (candX >= bounds.maxX) {
      candX = bounds.maxX;
      if (state.velocity.x > 0) state.velocity.x = 0;
    }
    if (candZ <= bounds.minZ) {
      candZ = bounds.minZ;
      if (state.velocity.z < 0) state.velocity.z = 0;
    } else if (candZ >= bounds.maxZ) {
      candZ = bounds.maxZ;
      if (state.velocity.z > 0) state.velocity.z = 0;
    }

    // Stage B/C: Prevent walking or air-stepping uphill onto steep non-walkable terrain
    const suppressCandSurface = Boolean(
      world.shouldSuppressSurfaceCollision?.(candX, state.position.y, candZ)
    );
    if (suppressCandSurface) {
      _candSurface.inBounds = false;
      _candSurface.height = null;
      classifyTerrainSlope(_candSurface, cfg, false, _candSlope);
    } else {
      queryTerrainSurface(world, candX, candZ, _candSurface);
      classifyTerrainSlope(_candSurface, cfg, wasOnSteepSlope, _candSlope);
    }
    if (_candSlope.hasSurface && _candSurface.height !== null) {
      const candColliderTop = getSupportingColliderTopY(
        candX,
        state.position.y,
        candZ,
        state.position.y,
        PLAYER_HALF_WIDTH,
        colliders,
        cfg.maximumStepHeight,
        cfg.groundContactTolerance
      );
      const steppingOntoCollider = candColliderTop > _candSurface.height + 0.002;
      if (!steppingOntoCollider) {
        const rise = Number.isFinite(curFloorY) ? _candSurface.height - curFloorY : 0;
        const intoSlope =
          state.velocity.x * _candSlope.normal.x + state.velocity.z * _candSlope.normal.z;
        const playerAtOrBelowWall =
          state.position.y <= _candSurface.height + cfg.groundContactTolerance;
        const hitSteepUphill =
          _candSlope.steep && (rise > 0.002 || intoSlope < -1e-4) && playerAtOrBelowWall;
        const hitSheerStep =
          wasGrounded && !jumped && rise > cfg.maximumStepHeight && playerAtOrBelowWall;

        if (hitSteepUphill || hitSheerStep) {
          // Project horizontal movement laterally along the ridge contour
          const snx = _candSlope.downhillDirX;
          const snz = _candSlope.downhillDirZ;
          if (snx !== 0 || snz !== 0) {
            const dot = state.velocity.x * snx + state.velocity.z * snz;
            if (dot < 0) {
              state.velocity.x -= dot * snx;
              state.velocity.z -= dot * snz;
            }
          } else {
            state.velocity.x = 0;
            state.velocity.z = 0;
          }

          let projX = Math.max(
            bounds.minX,
            Math.min(bounds.maxX, startX + state.velocity.x * safeDt)
          );
          let projZ = Math.max(
            bounds.minZ,
            Math.min(bounds.maxZ, startZ + state.velocity.z * safeDt)
          );

          queryTerrainSurface(world, projX, projZ, _projSurface);
          classifyTerrainSlope(_projSurface, cfg, wasOnSteepSlope, _projSlope);
          const projRise =
            _projSurface.height !== null && Number.isFinite(curFloorY)
              ? _projSurface.height - curFloorY
              : 0;
          if (
            !_projSlope.hasSurface ||
            (_projSlope.steep && projRise > 0.002) ||
            (wasGrounded && !jumped && projRise > cfg.maximumStepHeight)
          ) {
            projX = startX;
            projZ = startZ;
            state.velocity.x = 0;
            state.velocity.z = 0;
          }
          candX = projX;
          candZ = projZ;
        }
      }
    }

    // Stage E: Static environmental obstacle collision (axis-swept flush slide + depenetration)
    const stepAllowance = Math.min(0.12, cfg.maximumStepHeight * 0.25);
    const resX = resolveAxisStaticColliderPush(
      candX,
      startX,
      startZ,
      state.position.y,
      PLAYER_HALF_WIDTH,
      PLAYER_HEIGHT,
      colliders,
      true,
      stepAllowance
    );
    state.position.x = resX.pos;
    if (resX.collided) {
      state.velocity.x = 0;
    }

    const resZ = resolveAxisStaticColliderPush(
      candZ,
      startZ,
      state.position.x,
      state.position.y,
      PLAYER_HALF_WIDTH,
      PLAYER_HEIGHT,
      colliders,
      false,
      stepAllowance
    );
    state.position.z = resZ.pos;
    if (resZ.collided) {
      state.velocity.z = 0;
    }

    // Safety depenetration pass for corners/sliding against boxes & optional sphere/capsule shapes
    depenetrateStaticCollidersXZ(
      state.position.x,
      state.position.y,
      state.position.z,
      PLAYER_HALF_WIDTH,
      PLAYER_HEIGHT,
      colliders,
      stepAllowance,
      _pushRes
    );
    state.position.x = _pushRes.x;
    state.position.z = _pushRes.z;
    if (_pushRes.hitX) state.velocity.x = 0;
    if (_pushRes.hitZ) state.velocity.z = 0;

    const extraShapes = world.getTerrainCollisionShapes?.();
    if (extraShapes && extraShapes.length > 0) {
      for (let i = 0; i < extraShapes.length; i++) {
        resolveCollisionShapeXZ(
          state.position.x,
          state.position.y,
          state.position.z,
          PLAYER_HALF_WIDTH,
          PLAYER_HEIGHT,
          extraShapes[i],
          stepAllowance,
          _pushRes
        );
        state.position.x = _pushRes.x;
        state.position.z = _pushRes.z;
        if (_pushRes.hitX) state.velocity.x = 0;
        if (_pushRes.hitZ) state.velocity.z = 0;
      }
    }

    // Re-clamp cleanly inside playable bounds after obstacle push
    if (state.position.x <= bounds.minX) {
      state.position.x = bounds.minX;
      if (state.velocity.x < 0) state.velocity.x = 0;
    } else if (state.position.x >= bounds.maxX) {
      state.position.x = bounds.maxX;
      if (state.velocity.x > 0) state.velocity.x = 0;
    }
    if (state.position.z <= bounds.minZ) {
      state.position.z = bounds.minZ;
      if (state.velocity.z < 0) state.velocity.z = 0;
    } else if (state.position.z >= bounds.maxZ) {
      state.position.z = bounds.maxZ;
      if (state.velocity.z > 0) state.velocity.z = 0;
    }

    // Stage B/C/D: Final vertical terrain & collider resolution + ground snapping
    const suppressFinalSurface = Boolean(
      world.shouldSuppressSurfaceCollision?.(
        state.position.x,
        state.position.y,
        state.position.z
      )
    );
    if (suppressFinalSurface) {
      _finalSurface.inBounds = false;
      _finalSurface.height = null;
      classifyTerrainSlope(_finalSurface, cfg, false, _finalSlope);
    } else {
      queryTerrainSurface(world, state.position.x, state.position.z, _finalSurface);
      classifyTerrainSlope(_finalSurface, cfg, wasOnSteepSlope, _finalSlope);
    }

    const finalTerrainY =
      !suppressFinalSurface && _finalSurface.inBounds && _finalSurface.height !== null
        ? _finalSurface.height
        : -Infinity;
    const nextY = state.position.y + state.velocity.y * safeDt;
    const finalColliderTopY = getSupportingColliderTopY(
      state.position.x,
      state.position.y,
      state.position.z,
      nextY,
      PLAYER_HALF_WIDTH,
      colliders,
      cfg.maximumStepHeight,
      cfg.groundContactTolerance
    );

    const floorY = Math.max(finalTerrainY, finalColliderTopY);
    const isColliderFloor = finalColliderTopY > finalTerrainY + 0.002;
    const effectiveWalkable = isColliderFloor || _finalSlope.walkable;

    if (state.velocity.y <= 0 && Number.isFinite(floorY)) {
      const withinContact = nextY <= floorY + cfg.groundContactTolerance;
      const followDownhillSlope =
        wasGrounded &&
        !wasOnSteepSlope &&
        !jumped &&
        effectiveWalkable &&
        state.position.y >= floorY - cfg.maximumStepHeight &&
        state.position.y - floorY <= cfg.groundSnapDistance;
      const keepSlidingDownhill =
        wasOnSteepSlope &&
        !jumped &&
        !effectiveWalkable &&
        state.position.y >= floorY - cfg.maximumStepHeight &&
        state.position.y - floorY <= cfg.groundSnapDistance;

      if (withinContact || followDownhillSlope || keepSlidingDownhill) {
        if (!wasSupported) {
          landed = true;
          impactSpeed = Math.abs(state.velocity.y);
        }
        state.position.y = floorY;
        state.velocity.y = 0;
        if (effectiveWalkable) {
          state.grounded = true;
          aux.onSteepSlope = false;
        } else {
          state.grounded = false;
          aux.onSteepSlope = true;
          aux.coyoteTimer = 0;
        }
      } else {
        state.position.y = nextY;
        state.grounded = false;
        aux.onSteepSlope = false;
      }
    } else if (
      state.velocity.y > 0 &&
      overlapsStaticColliders(
        state.position.x,
        nextY,
        state.position.z,
        PLAYER_HALF_WIDTH,
        PLAYER_HEIGHT,
        world,
        stepAllowance
      )
    ) {
      state.velocity.y = 0;
      state.grounded = false;
      aux.onSteepSlope = false;
    } else {
      state.position.y = Number.isFinite(floorY) ? Math.max(floorY, nextY) : nextY;
      state.grounded = false;
      aux.onSteepSlope = false;
    }
  } else {
    // Legacy discrete voxel AABB collision resolution
    const nextY = state.position.y + state.velocity.y * safeDt;
    if (
      overlapsWorld(
        state.position.x,
        nextY,
        state.position.z,
        PLAYER_HALF_WIDTH,
        PLAYER_HEIGHT,
        world
      )
    ) {
      if (state.velocity.y < 0) {
        // Snap cleanly onto top of highest supporting voxel or static collider
        let resolvedY = -Infinity;
        const eps = 0.0005;
        const minX = state.position.x - PLAYER_HALF_WIDTH + eps;
        const maxX = state.position.x + PLAYER_HALF_WIDTH - eps;
        const minZ = state.position.z - PLAYER_HALF_WIDTH + eps;
        const maxZ = state.position.z + PLAYER_HALF_WIDTH - eps;
        const by0 = Math.floor(nextY + eps);
        const by1 = Math.floor(state.position.y + 0.1);
        for (let by = by0; by <= by1; by++) {
          for (let bz = Math.floor(minZ); bz <= Math.floor(maxZ); bz++) {
            for (let bx = Math.floor(minX); bx <= Math.floor(maxX); bx++) {
              if (world.isSolidAt(bx, by, bz)) {
                resolvedY = Math.max(resolvedY, by + 1);
              }
            }
          }
        }
        for (const c of world.getStaticColliders()) {
          if (
            state.position.x + PLAYER_HALF_WIDTH > c.minX &&
            state.position.x - PLAYER_HALF_WIDTH < c.maxX &&
            state.position.z + PLAYER_HALF_WIDTH > c.minZ &&
            state.position.z - PLAYER_HALF_WIDTH < c.maxZ &&
            state.position.y >= c.maxY - 0.55 &&
            nextY <= c.maxY + 0.05
          ) {
            resolvedY = Math.max(resolvedY, c.maxY);
          }
        }
        if (
          Number.isFinite(resolvedY) &&
          !overlapsWorld(
            state.position.x,
            resolvedY,
            state.position.z,
            PLAYER_HALF_WIDTH,
            PLAYER_HEIGHT,
            world
          )
        ) {
          state.position.y = resolvedY;
        }
        if (!wasGrounded) {
          landed = true;
          impactSpeed = Math.abs(state.velocity.y);
        }
        state.grounded = true;
        state.velocity.y = 0;
      } else if (state.velocity.y > 0) {
        // Ceiling bonk
        state.velocity.y = 0;
        state.grounded = false;
      }
    } else {
      state.position.y = nextY;
      state.grounded = false;
    }

    // Resolve X axis
    const bounds = world.getPlayableBounds();
    const nextX = Math.max(
      bounds.minX,
      Math.min(bounds.maxX, state.position.x + state.velocity.x * safeDt)
    );
    if (
      overlapsWorld(
        nextX,
        state.position.y,
        state.position.z,
        PLAYER_HALF_WIDTH,
        PLAYER_HEIGHT,
        world
      )
    ) {
      state.velocity.x = 0;
    } else {
      state.position.x = nextX;
    }

    // Resolve Z axis
    const nextZ = Math.max(
      bounds.minZ,
      Math.min(bounds.maxZ, state.position.z + state.velocity.z * safeDt)
    );
    if (
      overlapsWorld(
        state.position.x,
        state.position.y,
        nextZ,
        PLAYER_HALF_WIDTH,
        PLAYER_HEIGHT,
        world
      )
    ) {
      state.velocity.z = 0;
    } else {
      state.position.z = nextZ;
    }
  }

  // Safety floor recovery if player ever slips below active bedrock / sub-glacial floor
  const minSafeY =
    world.getMinSafeY?.(state.position.x, state.position.z) ?? 1;
  if (state.position.y < minSafeY) {
    const recovery =
      world.getRecoveryPosition?.(state.position.x, state.position.z) ?? {
        x: state.position.x,
        y: 8,
        z: state.position.z,
      };
    state.position.x = recovery.x;
    state.position.y = recovery.y;
    state.position.z = recovery.z;
    state.velocity.y = 0;
  }

  const distanceMovedXZ = Math.hypot(
    state.position.x - startX,
    state.position.z - startZ
  );
  state.horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
  state.isMoving = state.horizontalSpeed > 0.25;

  return {
    landed,
    impactSpeed,
    jumped,
    distanceMovedXZ,
  };
}
