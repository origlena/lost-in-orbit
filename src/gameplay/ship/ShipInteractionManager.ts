import { Vec3 } from '../../engine/types';
import { SPACECRAFT_INTERACTION_RADIUS } from './ShipRegistry';

export interface ShipProximityCheck {
  inRange: boolean;
  distance: number;
}

/**
 * Pure proximity/target evaluator for interacting with the damaged orbital spacecraft.
 * Ensures repairs and inspection are strictly distance-gated to the spacecraft landmark.
 */
export class ShipInteractionManager {
  private shipAnchor: Vec3 | null = null;
  private readonly maxInteractionRadius: number;

  constructor(maxInteractionRadius = SPACECRAFT_INTERACTION_RADIUS) {
    this.maxInteractionRadius = maxInteractionRadius;
  }

  public setShipAnchor(anchor: Vec3): void {
    this.shipAnchor = { ...anchor };
  }

  public getShipAnchor(): Vec3 | null {
    return this.shipAnchor ? { ...this.shipAnchor } : null;
  }

  public evaluateProximity(playerPos: Vec3): ShipProximityCheck {
    if (!this.shipAnchor) {
      return { inRange: false, distance: Infinity };
    }
    const dx = playerPos.x - this.shipAnchor.x;
    const dy = playerPos.y - this.shipAnchor.y;
    const dz = playerPos.z - this.shipAnchor.z;
    const horizDist = Math.hypot(dx, dz);
    const inRange =
      horizDist <= this.maxInteractionRadius && Math.abs(dy) <= 4.5;
    return {
      inRange,
      distance: Math.round(horizDist * 10) / 10,
    };
  }
}
