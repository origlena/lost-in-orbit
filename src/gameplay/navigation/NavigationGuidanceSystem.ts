/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { Waypoint } from './NavigationTypes';

export interface NavigationGuidance {
  targetName: string;
  distance: number;
  bearingDegrees: number;
  cardinalDirection: string;
  isSameLayer: boolean;
  verticalDifference: number;
  statusText: string;
}

export function computeNavigationGuidance(
  playerPos: Vec3,
  playerYaw: number,
  activeWaypoint: Waypoint | null,
  isUnderground: boolean
): NavigationGuidance | null {
  if (!activeWaypoint) return null;

  const dx = activeWaypoint.position.x - playerPos.x;
  const dy = activeWaypoint.position.y - playerPos.y;
  const dz = activeWaypoint.position.z - playerPos.z;

  const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

  // Angle in radians from player to target (in XZ plane)
  const angleToTarget = Math.atan2(-dx, -dz);
  let bearingRad = angleToTarget - playerYaw;
  // normalize to -PI to PI
  while (bearingRad > Math.PI) bearingRad -= Math.PI * 2;
  while (bearingRad < -Math.PI) bearingRad += Math.PI * 2;

  const bearingDegrees = Math.round((bearingRad * 180) / Math.PI) || 0;

  // Cardinal direction from absolute angle
  const absAngle = (Math.atan2(dx, dz) * 180) / Math.PI + 180;
  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'];
  const cardinalIndex = Math.round(absAngle / 45) % 8;
  const cardinalDirection = cardinals[cardinalIndex];

  const targetLayer = activeWaypoint.layer;
  const currentLayerName = isUnderground ? 'underground' : 'surface';
  const isSameLayer = targetLayer === currentLayerName;
  const verticalDifference = Math.round(dy);

  let statusText = `${Math.round(distance)}m [${cardinalDirection}]`;
  if (!isSameLayer) {
    statusText += verticalDifference > 0 ? ' (Target Above)' : ' (Target Below)';
  }

  return {
    targetName: activeWaypoint.name,
    distance: Math.round(distance),
    bearingDegrees,
    cardinalDirection,
    isSameLayer,
    verticalDifference,
    statusText,
  };
}
