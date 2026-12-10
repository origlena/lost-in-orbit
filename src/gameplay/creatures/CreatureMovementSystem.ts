/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { getCreatureDefinition } from './CreatureRegistry';
import { CreatureInstance, CreatureState, LocomotionType } from './CreatureTypes';

export class CreatureMovementSystem {
  public static updateMovement(
    creature: CreatureInstance,
    dt: number,
    playerPos: Vec3,
    getSurfaceY: (x: number, z: number) => number
  ): void {
    creature.animTime += dt;
    const def = getCreatureDefinition(creature.speciesId);

    // Handle burrow vertical depth interpolation
    if (creature.state === CreatureState.BURROW) {
      creature.burrowDepth = Math.min(1.2, creature.burrowDepth + dt * 1.8);
    } else {
      creature.burrowDepth = Math.max(0, creature.burrowDepth - dt * 1.5);
    }

    let moveSpeed = 0;
    if (creature.state === CreatureState.PATROL) {
      moveSpeed = def.baseSpeed * 0.7;
      // Smooth wandering turn
      creature.targetYaw += Math.sin(creature.animTime * 0.65) * 0.6 * dt;
    } else if (creature.state === CreatureState.INVESTIGATE) {
      moveSpeed = def.baseSpeed * 0.55;
      creature.targetYaw = Math.atan2(
        playerPos.x - creature.position.x,
        playerPos.z - creature.position.z
      );
    } else if (creature.state === CreatureState.FLEE) {
      moveSpeed = def.baseSpeed * 1.35;
      creature.targetYaw = Math.atan2(
        creature.position.x - playerPos.x,
        creature.position.z - playerPos.z
      );
    } else if (creature.state === CreatureState.DEFEND) {
      moveSpeed = 0;
      creature.targetYaw = Math.atan2(
        playerPos.x - creature.position.x,
        playerPos.z - creature.position.z
      );
    }

    // Smooth yaw interpolation
    let yawDiff = creature.targetYaw - creature.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    creature.yaw += yawDiff * Math.min(1, dt * 5.0);

    const vx = Math.sin(creature.yaw) * moveSpeed;
    const vz = Math.cos(creature.yaw) * moveSpeed;
    creature.velocity.x = vx;
    creature.velocity.z = vz;

    creature.position.x += vx * dt;
    creature.position.z += vz * dt;

    // Vertical placement based on locomotion
    const groundY = getSurfaceY(creature.position.x, creature.position.z);
    if (def.locomotion === LocomotionType.GROUND || def.locomotion === LocomotionType.SUBTERRANEAN) {
      if (creature.position.y > -2) {
        creature.position.y = groundY - creature.burrowDepth;
      } else {
        creature.position.y = creature.position.y;
      }
    } else if (def.locomotion === LocomotionType.FLOATING) {
      const hoverOffset = Math.sin(creature.animTime * 1.8) * 0.25;
      if (creature.speciesId === 'the_ancient') {
        creature.position.y = -26 + hoverOffset * 2.0;
      } else if (creature.position.y > -2) {
        creature.position.y = groundY + 1.6 + hoverOffset;
      }
    } else if (def.locomotion === LocomotionType.AERIAL) {
      const soarWave = Math.sin(creature.animTime * 0.7) * 1.2;
      const targetSkyY = Math.max(groundY + 16, 22) + soarWave;
      creature.position.y += (targetSkyY - creature.position.y) * Math.min(1, dt * 2.0);
    }
  }
}
