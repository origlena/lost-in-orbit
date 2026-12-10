import { InputSnapshot, PlayerState } from '../engine/types';
import { StaticBoxCollider, Vec3 } from '../engine/types';

export interface WorldCollisionQuery {
  isSolidAt: (bx: number, by: number, bz: number) => boolean;
  getStaticColliders: () => StaticBoxCollider[];
  getPlayableBounds: () => { minX: number; maxX: number; minZ: number; maxZ: number };
  getMinSafeY?: (x: number, z: number) => number;
  getRecoveryPosition?: (x: number, z: number) => Vec3;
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

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Pure deterministic voxel character physics step.
 * Handles camera-relative WASD acceleration, gravity, coyote time, jump buffering,
 * variable jump cut, and axis-separated AABB collision against voxel terrain & landmarks.
 */
export function stepPlayerPhysics(
  state: PlayerState,
  aux: PhysicsAuxState,
  input: InputSnapshot,
  dt: number,
  world: WorldCollisionQuery
): PhysicsStepResult {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);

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

  // 2. Compute horizontal wish direction relative to yaw
  // Convention: yaw = 0 faces -Z; right = +X
  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = forwardX * input.moveForward + rightX * input.moveRight;
  let wishZ = forwardZ * input.moveForward + rightZ * input.moveRight;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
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
    if (hSpeed > maxSpeed) {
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
  } else {
    const decay = Math.exp(-damping * safeDt);
    state.velocity.x *= decay;
    state.velocity.z *= decay;
    if (Math.hypot(state.velocity.x, state.velocity.z) < 0.04) {
      state.velocity.x = 0;
      state.velocity.z = 0;
    }
  }

  // 3. Coyote time & jump input buffer
  if (state.grounded) {
    aux.coyoteTimer = PHYSICS_CONFIG.coyoteTime;
  } else {
    aux.coyoteTimer = Math.max(0, aux.coyoteTimer - safeDt);
  }

  if (input.jumpPressed) {
    aux.jumpBufferTimer = PHYSICS_CONFIG.jumpBufferTime;
  } else {
    aux.jumpBufferTimer = Math.max(0, aux.jumpBufferTimer - safeDt);
  }

  let jumped = false;
  if (aux.jumpBufferTimer > 0 && aux.coyoteTimer > 0) {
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

  // 5. Axis-separated AABB collision resolution
  const startX = state.position.x;
  const startZ = state.position.z;
  const wasGrounded = state.grounded;
  let landed = false;
  let impactSpeed = 0;

  // Resolve Y axis first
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
