/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import { SerializedNavigationState, Waypoint } from './NavigationTypes';

export class WaypointSystem {
  private state: SerializedNavigationState;

  constructor(state: SerializedNavigationState) {
    this.state = state;
  }

  public getWaypoints(): Waypoint[] {
    return this.state.waypoints;
  }

  public getActiveWaypoint(): Waypoint | null {
    if (!this.state.activeWaypointId) return null;
    return this.state.waypoints.find((w) => w.id === this.state.activeWaypointId) || null;
  }

  public addCustomWaypoint(name: string, position: Vec3, layer: 'surface' | 'underground' | 'space'): Waypoint {
    const wp: Waypoint = {
      id: `wp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: name || 'Custom Waypoint',
      position: { ...position },
      layer,
      isCustom: true,
      color: '#00f2fe',
    };
    this.state.waypoints.push(wp);
    if (!this.state.activeWaypointId) {
      this.state.activeWaypointId = wp.id;
    }
    return wp;
  }

  public removeWaypoint(id: string): boolean {
    const idx = this.state.waypoints.findIndex((w) => w.id === id);
    if (idx < 0) return false;
    const wp = this.state.waypoints[idx];
    if (!wp.isCustom) return false; // do not remove built-in system waypoints
    this.state.waypoints.splice(idx, 1);
    if (this.state.activeWaypointId === id) {
      this.state.activeWaypointId = this.state.waypoints.length > 0 ? this.state.waypoints[0].id : null;
    }
    return true;
  }

  public setActiveWaypoint(id: string | null): boolean {
    if (id === null) {
      this.state.activeWaypointId = null;
      return true;
    }
    const exists = this.state.waypoints.some((w) => w.id === id);
    if (exists) {
      this.state.activeWaypointId = id;
      return true;
    }
    return false;
  }

  public updateWaypointName(id: string, newName: string): boolean {
    const wp = this.state.waypoints.find((w) => w.id === id);
    if (!wp || !wp.isCustom) return false;
    wp.name = newName;
    return true;
  }
}
