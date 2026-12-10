import { Vec3 } from '../../engine/types';

export interface BreathableSafeZone {
  id: string;
  name: string;
  center: Vec3;
  /** Horizontal breathable radius in meters. */
  radius: number;
  /** Vertical tolerance above/below center Y in meters. */
  verticalRange: number;
  active: boolean;
  providesRefill: boolean;
}

export interface SafeZoneQueryResult {
  inSafeZone: boolean;
  providesRefill: boolean;
  zone: BreathableSafeZone | null;
  distanceToNearest: number;
}

/**
 * Independent breathable safe-zone detection system.
 * Intentionally decoupled from spacecraft collision bounds (`StaticBoxCollider`)
 * so life-support envelopes can be larger, powered/unpowered, or expanded by future habitats.
 */
export class SafeZoneManager {
  private readonly zones = new Map<string, BreathableSafeZone>();

  public registerZone(zone: BreathableSafeZone): void {
    this.zones.set(zone.id, {
      ...zone,
      center: { ...zone.center },
    });
  }

  public removeZone(id: string): void {
    this.zones.delete(id);
  }

  public setZoneActive(id: string, active: boolean): void {
    const zone = this.zones.get(id);
    if (zone) {
      zone.active = active;
    }
  }

  public getZones(): BreathableSafeZone[] {
    return Array.from(this.zones.values());
  }

  public evaluatePosition(pos: Vec3): SafeZoneQueryResult {
    let activeZone: BreathableSafeZone | null = null;
    let providesRefill = false;
    let nearestDist = Infinity;

    for (const zone of this.zones.values()) {
      if (!zone.active) continue;
      const dx = pos.x - zone.center.x;
      const dz = pos.z - zone.center.z;
      const horizDist = Math.hypot(dx, dz);
      const dy = Math.abs(pos.y - zone.center.y);

      if (horizDist < nearestDist) {
        nearestDist = horizDist;
      }

      if (horizDist <= zone.radius && dy <= zone.verticalRange) {
        activeZone = zone;
        if (zone.providesRefill) {
          providesRefill = true;
        }
      }
    }

    return {
      inSafeZone: activeZone !== null,
      providesRefill,
      zone: activeZone,
      distanceToNearest: Number.isFinite(nearestDist) ? nearestDist : 0,
    };
  }
}
