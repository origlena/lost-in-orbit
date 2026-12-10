import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { InventorySystem } from '../inventory/InventorySystem';
import { ItemId } from '../inventory/ItemTypes';
import { OutpostSystem } from '../outpost/OutpostSystem';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import {
  createDefaultUndergroundState,
  SerializedUndergroundState,
  SHAFT_BOUNDS,
  SUBGLACIAL_COMPLEX_SAFE_ZONE_ID,
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
  SubglacialRoomZone,
  UNDERGROUND_LOG_IDS,
  UndergroundHudSnapshot,
  UndergroundInteractableTarget,
  UndergroundLogId,
  UndergroundTransactionResult,
  UnstableIceHazardZone,
} from './UndergroundTypes';

export interface UndergroundCallbacks {
  onStateChanged?: (snapshot: UndergroundHudSnapshot) => void;
  onElevatorStarted?: (target: 'top' | 'bottom') => void;
  onElevatorArrived?: (position: 'top' | 'bottom') => void;
  onDrillGalleryEntered?: () => void;
  onHazardCrackTriggered?: () => void;
  onHazardDamage?: (amount: number) => void;
  onComplexAccessActivated?: () => void;
  onLabPowerRestored?: () => void;
  onLogArchived?: (logId: UndergroundLogId, totalCount: number) => void;
  onNavComponentRecovered?: () => void;
  onDeepChamberEntered?: () => void;
  onSignalReceiverRepaired?: () => void;
  onDeepFrequencyAnalyzed?: () => void;
  onArchivePowerRestored?: () => void;
  onLostNavCoreRecovered?: () => void;
  onSurfaceReachedWithCore?: () => void;
  onSurfaceDebriefCompleted?: () => void;
}

const ELEVATOR_SPEED = 7.2; // ~3.47s full 25m transit
const HAZARD_GRACE_SECONDS = 0.75;
const HAZARD_TICK_SECONDS = 0.85;
const HAZARD_DAMAGE_PER_TICK = 12;

export const UNSTABLE_ICE_HAZARD_ZONES: readonly UnstableIceHazardZone[] = [
  {
    id: 'ice_fracture_1',
    label: 'Unstable Ice Fissure Alpha',
    bounds: {
      minX: 5.9,
      maxX: 9.7,
      minY: -18.5,
      maxY: -16.4,
      minZ: -97.8,
      maxZ: -94.2,
    },
  },
  {
    id: 'ice_fracture_2',
    label: 'Unstable Ice Fissure Beta',
    bounds: {
      minX: 5.9,
      maxX: 9.7,
      minY: -18.5,
      maxY: -16.4,
      minZ: -103.8,
      maxZ: -100.2,
    },
  },
  {
    id: 'ice_fracture_3',
    label: 'Unstable Ice Fissure Gamma',
    bounds: {
      minX: 5.9,
      maxX: 9.7,
      minY: -18.5,
      maxY: -16.4,
      minZ: -109.8,
      maxZ: -106.2,
    },
  },
];

export const SAFE_CATWALK_BOUNDS: StaticBoxCollider = {
  minX: 10.4,
  maxX: 13.1,
  minY: -18.2,
  maxY: -17.0,
  minZ: -112.0,
  maxZ: -92.0,
};

/**
 * Pure React-independent domain simulation for Chapter 3: Beneath the Ice.
 * Handles the industrial drill shaft elevator, unstable ice hazard zones + safe catwalk,
 * subterranean research wings, atomic item validation, idempotent key item recovery,
 * conditional life-support safe zone, and serialized Chapter 3 progression state.
 */
export class UndergroundSystem {
  private readonly safeZones: SafeZoneManager;
  private readonly outpost: OutpostSystem;
  private readonly callbacks: UndergroundCallbacks;

  private state: SerializedUndergroundState = createDefaultUndergroundState();
  private lastPlayerPos: Vec3 = { x: 0.5, y: 7, z: 1.5 };

  // Solid architectural walls/ceilings/floor + conditional door colliders
  private readonly staticWallColliders: StaticBoxCollider[];
  private readonly complexGateCollider: StaticBoxCollider;
  private readonly observationDoorCollider: StaticBoxCollider;
  private readonly deepChamberDoorCollider: StaticBoxCollider;
  private readonly archiveDoorCollider: StaticBoxCollider;

  // Ephemeral runtime hazard timers (reset cleanly on reload/reset)
  private inHazardNow = false;
  private hazardWarningShown = false;
  private hazardGraceRemaining = HAZARD_GRACE_SECONDS;
  private hazardDamageTimer = 0;

  constructor(
    safeZones: SafeZoneManager,
    outpost: OutpostSystem,
    callbacks: UndergroundCallbacks = {}
  ) {
    this.safeZones = safeZones;
    this.outpost = outpost;
    this.callbacks = callbacks;

    this.staticWallColliders = this.buildStaticWallColliders();
    this.complexGateCollider = {
      minX: 8.0,
      maxX: 11.0,
      minY: SUBGLACIAL_FLOOR_Y,
      maxY: SUBGLACIAL_FLOOR_Y + 4.2,
      minZ: -116.3,
      maxZ: -115.7,
    };
    this.observationDoorCollider = {
      minX: 12.2,
      maxX: 12.8,
      minY: SUBGLACIAL_FLOOR_Y,
      maxY: SUBGLACIAL_FLOOR_Y + 4.0,
      minZ: -136.0,
      maxZ: -132.4,
    };
    this.deepChamberDoorCollider = {
      minX: 8.0,
      maxX: 11.0,
      minY: SUBGLACIAL_FLOOR_Y,
      maxY: SUBGLACIAL_FLOOR_Y + 4.2,
      minZ: -142.3,
      maxZ: -141.7,
    };
    this.archiveDoorCollider = {
      minX: 16.0,
      maxX: 16.6,
      minY: SUBGLACIAL_FLOOR_Y,
      maxY: SUBGLACIAL_FLOOR_Y + 4.2,
      minZ: -159.5,
      maxZ: -155.5,
    };

    this.syncSafeZone();
  }

  public reset(): void {
    this.state = createDefaultUndergroundState();
    this.inHazardNow = false;
    this.hazardWarningShown = false;
    this.hazardGraceRemaining = HAZARD_GRACE_SECONDS;
    this.hazardDamageTimer = 0;
    this.syncSafeZone();
    this.emitChange();
  }

  public exportState(): SerializedUndergroundState {
    return {
      ...this.state,
      archivedLogIds: [...this.state.archivedLogIds],
      harvestedCrystalNodeIds: [...this.state.harvestedCrystalNodeIds],
    };
  }

  public restoreState(saved?: Partial<SerializedUndergroundState> | null): void {
    if (!saved) {
      this.reset();
      return;
    }

    const archived = Array.from(
      new Set(
        (saved.archivedLogIds ?? []).filter((id): id is UndergroundLogId =>
          UNDERGROUND_LOG_IDS.includes(id)
        )
      )
    );
    const crystalNodes = Array.from(
      new Set(
        (saved.harvestedCrystalNodeIds ?? []).filter(
          (id): id is string =>
            id === 'underground_crystal_node_1' ||
            id === 'underground_crystal_node_2'
        )
      )
    );

    const elevTarget: 'top' | 'bottom' =
      saved.elevatorTarget === 'bottom' || saved.elevatorPosition === 'bottom'
        ? 'bottom'
        : 'top';
    const rawY =
      typeof saved.elevatorY === 'number' && Number.isFinite(saved.elevatorY)
        ? Math.max(SUBGLACIAL_FLOOR_Y, Math.min(SUBGLACIAL_SURFACE_Y, saved.elevatorY))
        : elevTarget === 'bottom'
          ? SUBGLACIAL_FLOOR_Y
          : SUBGLACIAL_SURFACE_Y;
    const moving = Boolean(saved.elevatorMoving);
    const settledPos: 'top' | 'bottom' =
      !moving && Math.abs(rawY - SUBGLACIAL_FLOOR_Y) < 0.5
        ? 'bottom'
        : !moving && Math.abs(rawY - SUBGLACIAL_SURFACE_Y) < 0.5
          ? 'top'
          : elevTarget;

    const labPower = Boolean(saved.labPowerRestored);
    const navRecovered = Boolean(saved.navComponentRecovered);
    const freqAnalyzed = Boolean(saved.frequencyAnalyzed);
    const lostCore = Boolean(saved.lostNavCoreRecovered);

    this.state = {
      elevatorPosition: settledPos,
      elevatorY: moving
        ? rawY
        : settledPos === 'bottom'
          ? SUBGLACIAL_FLOOR_Y
          : SUBGLACIAL_SURFACE_Y,
      elevatorMoving: moving,
      elevatorTarget: elevTarget,
      drillGalleryEntered:
        Boolean(saved.drillGalleryEntered) ||
        Boolean(saved.complexAccessActivated),
      complexAccessActivated: Boolean(saved.complexAccessActivated),
      labPowerRestored: labPower,
      archivedLogIds: archived,
      harvestedCrystalNodeIds: crystalNodes,
      navComponentRecovered: navRecovered,
      deepChamberEntered: Boolean(saved.deepChamberEntered) || freqAnalyzed,
      signalReceiverInspected:
        Boolean(saved.signalReceiverInspected) ||
        Boolean(saved.signalReceiverRepaired),
      signalReceiverRepaired: Boolean(saved.signalReceiverRepaired) || freqAnalyzed,
      frequencyAnalyzed: freqAnalyzed,
      deepSignalDataRecovered: Boolean(saved.deepSignalDataRecovered) || freqAnalyzed,
      archivePowerRestored: Boolean(saved.archivePowerRestored) || lostCore,
      navComponentInserted: Boolean(saved.navComponentInserted) || lostCore,
      lostNavCoreRecovered: lostCore,
      returnedToSurfaceWithCore:
        Boolean(saved.returnedToSurfaceWithCore) ||
        Boolean(saved.surfaceDebriefCompleted),
      surfaceDebriefCompleted: Boolean(saved.surfaceDebriefCompleted),
    };

    this.inHazardNow = false;
    this.hazardWarningShown = false;
    this.hazardGraceRemaining = HAZARD_GRACE_SECONDS;
    this.hazardDamageTimer = 0;
    this.syncSafeZone();
    this.emitChange();
  }

  public getState(): Readonly<SerializedUndergroundState> {
    return this.state;
  }

  public isPlayerUnderground(pos: Vec3 = this.lastPlayerPos): boolean {
    return pos.y < SUBGLACIAL_SURFACE_Y - 1.5;
  }

  public isObservationUnlocked(): boolean {
    return this.state.labPowerRestored;
  }

  public isDeepMonitoringUnlocked(): boolean {
    return (
      this.state.labPowerRestored &&
      this.state.archivedLogIds.length >= UNDERGROUND_LOG_IDS.length &&
      this.state.navComponentRecovered
    );
  }

  public isNavigationArchiveUnlocked(): boolean {
    return this.state.frequencyAnalyzed;
  }

  public getMinSafeY(x: number, z: number): number {
    const unlocked = this.outpost.getState().sectorBUnlocked;
    if (!unlocked) return 1;
    const nearSubglacial =
      x >= -10 && x <= 36 && z >= -172 && z <= -78;
    return nearSubglacial ? SUBGLACIAL_FLOOR_Y - 10 : 1;
  }

  public getRecoveryPosition(x: number, z: number): Vec3 {
    const unlocked = this.outpost.getState().sectorBUnlocked;
    if (unlocked && x >= -10 && x <= 36 && z >= -172 && z <= -78) {
      return {
        x: SHAFT_BOUNDS.centerX,
        y: SUBGLACIAL_FLOOR_Y + 0.1,
        z: -86.5,
      };
    }
    return { x, y: 8, z };
  }

  public classifyRoom(pos: Vec3): SubglacialRoomZone {
    if (pos.y >= SUBGLACIAL_SURFACE_Y - 1.2) {
      return 'surface';
    }
    if (
      pos.x >= SHAFT_BOUNDS.minX - 0.5 &&
      pos.x <= SHAFT_BOUNDS.maxX + 0.5 &&
      pos.z >= SHAFT_BOUNDS.minZ - 0.3 &&
      pos.z <= SHAFT_BOUNDS.maxZ + 0.5 &&
      pos.y > SUBGLACIAL_FLOOR_Y + 3.2
    ) {
      return 'elevator_shaft';
    }
    if (pos.z >= -116.0) return 'drill_gallery';
    if (pos.x < 6.5) {
      return pos.z > -127.5 ? 'power_control' : 'cryo_storage';
    }
    if (pos.x <= 12.5 && pos.z >= -142.0) return 'central_corridor';
    if (pos.x > 12.5 && pos.z >= -142.0) {
      return pos.z > -127.5 ? 'geo_lab' : 'observation_chamber';
    }
    if (pos.x > 16.0 && pos.z < -142.0) return 'navigation_archive';
    return 'deep_monitoring';
  }

  public getHudSnapshot(
    playerPos: Vec3 = this.lastPlayerPos
  ): UndergroundHudSnapshot {
    this.lastPlayerPos = { ...playerPos };
    const room = this.classifyRoom(playerPos);
    return {
      ...this.state,
      archivedLogIds: [...this.state.archivedLogIds],
      harvestedCrystalNodeIds: [...this.state.harvestedCrystalNodeIds],
      currentRoom: room,
      inUnderground: room !== 'surface',
      inUnstableIceHazard: this.inHazardNow,
      hazardWarningActive: this.hazardWarningShown || this.inHazardNow,
      hazardGraceRemaining: Number(this.hazardGraceRemaining.toFixed(2)),
      archivedLogCount: this.state.archivedLogIds.length,
      totalLogCount: UNDERGROUND_LOG_IDS.length,
      elevatorAtTop:
        !this.state.elevatorMoving &&
        Math.abs(this.state.elevatorY - SUBGLACIAL_SURFACE_Y) < 0.05,
      elevatorAtBottom:
        !this.state.elevatorMoving &&
        Math.abs(this.state.elevatorY - SUBGLACIAL_FLOOR_Y) < 0.05,
    };
  }

  public getActiveColliders(): StaticBoxCollider[] {
    const list: StaticBoxCollider[] = [
      ...this.staticWallColliders,
      {
        minX: SHAFT_BOUNDS.minX,
        maxX: SHAFT_BOUNDS.maxX,
        minY: this.state.elevatorY - 0.45,
        maxY: this.state.elevatorY,
        minZ: SHAFT_BOUNDS.minZ,
        maxZ: SHAFT_BOUNDS.maxZ,
      },
    ];

    if (!this.state.complexAccessActivated) {
      list.push(this.complexGateCollider);
    }
    if (!this.isObservationUnlocked()) {
      list.push(this.observationDoorCollider);
    }
    if (!this.isDeepMonitoringUnlocked()) {
      list.push(this.deepChamberDoorCollider);
    }
    if (!this.isNavigationArchiveUnlocked()) {
      list.push(this.archiveDoorCollider);
    }

    return list;
  }

  public isPointInUnstableIceHazard(pos: Vec3): boolean {
    if (pos.y > SUBGLACIAL_FLOOR_Y + 1.8) return false;
    for (const z of UNSTABLE_ICE_HAZARD_ZONES) {
      const b = z.bounds;
      if (
        pos.x >= b.minX &&
        pos.x <= b.maxX &&
        pos.y >= b.minY &&
        pos.y <= b.maxY &&
        pos.z >= b.minZ &&
        pos.z <= b.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  public isPointOnSafeCatwalk(pos: Vec3): boolean {
    return (
      pos.y <= SUBGLACIAL_FLOOR_Y + 1.5 &&
      pos.x >= SAFE_CATWALK_BOUNDS.minX &&
      pos.x <= SAFE_CATWALK_BOUNDS.maxX &&
      pos.z >= SAFE_CATWALK_BOUNDS.minZ &&
      pos.z <= SAFE_CATWALK_BOUNDS.maxZ
    );
  }

  /**
   * Advances elevator vertical movement (returning `elevatorDeltaY` for smooth rider tracking),
   * room entry discoveries, unstable ice hazard timers, and surface return detection.
   */
  public update(dt: number, playerPos: Vec3): { elevatorDeltaY: number } {
    this.lastPlayerPos = { ...playerPos };
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    let elevatorDeltaY = 0;

    if (this.state.elevatorMoving) {
      const prevY = this.state.elevatorY;
      const targetY =
        this.state.elevatorTarget === 'bottom'
          ? SUBGLACIAL_FLOOR_Y
          : SUBGLACIAL_SURFACE_Y;
      const diff = targetY - prevY;
      const maxStep = ELEVATOR_SPEED * safeDt;
      if (Math.abs(diff) <= maxStep) {
        this.state.elevatorY = targetY;
        this.state.elevatorMoving = false;
        this.state.elevatorPosition = this.state.elevatorTarget;
        elevatorDeltaY = targetY - prevY;
        this.callbacks.onElevatorArrived?.(this.state.elevatorPosition);
        this.emitChange();
      } else {
        const step = Math.sign(diff) * maxStep;
        this.state.elevatorY = prevY + step;
        elevatorDeltaY = step;
      }
    }

    // Detect player descending into Drill Gallery
    if (
      !this.state.drillGalleryEntered &&
      playerPos.y <= SUBGLACIAL_FLOOR_Y + 2.5 &&
      playerPos.z <= -87.0
    ) {
      this.state.drillGalleryEntered = true;
      this.callbacks.onDrillGalleryEntered?.();
      this.emitChange();
    }

    // Detect player entering Deep Ice Monitoring Chamber
    if (
      !this.state.deepChamberEntered &&
      playerPos.y <= SUBGLACIAL_FLOOR_Y + 2.5 &&
      playerPos.z < -142.5
    ) {
      this.state.deepChamberEntered = true;
      this.callbacks.onDeepChamberEntered?.();
      this.emitChange();
    }

    // Detect player returning to NOVA-7 surface carrying Lost Navigation Core
    if (
      this.state.lostNavCoreRecovered &&
      !this.state.returnedToSurfaceWithCore &&
      playerPos.y >= SUBGLACIAL_SURFACE_Y - 0.6
    ) {
      this.state.returnedToSurfaceWithCore = true;
      this.callbacks.onSurfaceReachedWithCore?.();
      this.emitChange();
    }

    // Fair unstable ice hazard evaluation
    const inHazard = this.isPointInUnstableIceHazard(playerPos);
    if (inHazard) {
      if (!this.inHazardNow) {
        this.inHazardNow = true;
        this.hazardWarningShown = true;
        this.hazardGraceRemaining = HAZARD_GRACE_SECONDS;
        this.hazardDamageTimer = 0;
        this.callbacks.onHazardCrackTriggered?.();
        this.emitChange();
      } else if (this.hazardGraceRemaining > 0) {
        this.hazardGraceRemaining = Math.max(
          0,
          this.hazardGraceRemaining - safeDt
        );
      } else {
        this.hazardDamageTimer += safeDt;
        if (this.hazardDamageTimer >= HAZARD_TICK_SECONDS) {
          this.hazardDamageTimer -= HAZARD_TICK_SECONDS;
          this.callbacks.onHazardDamage?.(HAZARD_DAMAGE_PER_TICK);
        }
      }
    } else if (this.inHazardNow) {
      this.inHazardNow = false;
      this.hazardWarningShown = false;
      this.hazardGraceRemaining = HAZARD_GRACE_SECONDS;
      this.hazardDamageTimer = 0;
      this.emitChange();
    }

    return { elevatorDeltaY };
  }

  public isPlayerStandingOnElevator(
    playerPos: Vec3,
    prevElevatorY: number
  ): boolean {
    return (
      playerPos.x >= SHAFT_BOUNDS.minX - 0.2 &&
      playerPos.x <= SHAFT_BOUNDS.maxX + 0.2 &&
      playerPos.z >= SHAFT_BOUNDS.minZ - 0.2 &&
      playerPos.z <= SHAFT_BOUNDS.maxZ + 0.2 &&
      Math.abs(playerPos.y - prevElevatorY) <= 0.85
    );
  }

  public triggerElevatorRide(
    target?: 'top' | 'bottom'
  ): UndergroundTransactionResult {
    if (!this.outpost.getState().sectorBUnlocked) {
      return {
        ok: false,
        message: 'Drill shaft elevator offline — unlock Sector-B bulkhead first.',
      };
    }
    const nextTarget: 'top' | 'bottom' =
      target ??
      (this.state.elevatorY > (SUBGLACIAL_SURFACE_Y + SUBGLACIAL_FLOOR_Y) * 0.5
        ? 'bottom'
        : 'top');

    const destY =
      nextTarget === 'bottom' ? SUBGLACIAL_FLOOR_Y : SUBGLACIAL_SURFACE_Y;
    if (
      !this.state.elevatorMoving &&
      Math.abs(this.state.elevatorY - destY) < 0.05
    ) {
      this.state.elevatorPosition = nextTarget;
      return {
        ok: true,
        alreadyCompleted: true,
        message:
          nextTarget === 'bottom'
            ? 'Elevator is already at the Sub-Glacial Drill Gallery (-18m).'
            : 'Elevator is already docked at Sector-B Surface (+7m).',
      };
    }

    this.state.elevatorTarget = nextTarget;
    this.state.elevatorMoving = true;
    this.callbacks.onElevatorStarted?.(nextTarget);
    this.emitChange();
    return {
      ok: true,
      message:
        nextTarget === 'bottom'
          ? 'Engaging industrial drill hoist — descending 25m beneath NOVA-7...'
          : 'Ascending drill shaft elevator back to Sector-B surface...',
    };
  }

  public activateComplexAccessTerminal(): UndergroundTransactionResult {
    if (this.state.complexAccessActivated) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Sub-Glacial Research Complex gate is already open.',
      };
    }
    this.state.drillGalleryEntered = true;
    this.state.complexAccessActivated = true;
    this.callbacks.onComplexAccessActivated?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Complex Access Terminal authenticated — Research Complex airlock opened.',
    };
  }

  public restoreLabPower(): UndergroundTransactionResult {
    if (!this.state.complexAccessActivated) {
      return {
        ok: false,
        message: 'Unlock the Research Complex Access Gate before restoring Lab Power.',
      };
    }
    if (this.state.labPowerRestored) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Sub-Glacial Laboratory power grid is already online.',
      };
    }
    this.state.labPowerRestored = true;
    this.syncSafeZone();
    this.callbacks.onLabPowerRestored?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Laboratory emergency breaker restored! Cyan lighting, O₂ life support, Terminals 1–3, and Observation Chamber unlocked.',
    };
  }

  public collectLabLog(logId: UndergroundLogId): {
    ok: boolean;
    newlyCollected: boolean;
    allCollected: boolean;
    message: string;
  } {
    if (!this.state.labPowerRestored) {
      return {
        ok: false,
        newlyCollected: false,
        allCollected: false,
        message:
          'Terminal unpowered — restore Laboratory Power in the SW Power Control Room first.',
      };
    }
    if (!UNDERGROUND_LOG_IDS.includes(logId)) {
      return {
        ok: false,
        newlyCollected: false,
        allCollected: false,
        message: 'Invalid sub-glacial archive record.',
      };
    }
    const newlyCollected = !this.state.archivedLogIds.includes(logId);
    if (newlyCollected) {
      this.state.archivedLogIds.push(logId);
      this.callbacks.onLogArchived?.(logId, this.state.archivedLogIds.length);
      this.emitChange();
    }
    const allCollected =
      this.state.archivedLogIds.length >= UNDERGROUND_LOG_IDS.length;
    return {
      ok: true,
      newlyCollected,
      allCollected,
      message: newlyCollected
        ? `Sub-glacial research log archived (${this.state.archivedLogIds.length}/${UNDERGROUND_LOG_IDS.length}).`
        : 'Research log already stored in Mission Journal.',
    };
  }

  public harvestCrystalNode(
    nodeId: 'underground_crystal_node_1' | 'underground_crystal_node_2',
    inventory: InventorySystem
  ): UndergroundTransactionResult {
    if (this.state.harvestedCrystalNodeIds.includes(nodeId)) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Sub-Glacial Crystal vein has already been harvested.',
      };
    }
    const addRes = inventory.addItem(ItemId.SUBGLACIAL_CRYSTAL, 2);
    if (addRes.added < 2) {
      if (addRes.added > 0) {
        inventory.removeItem(ItemId.SUBGLACIAL_CRYSTAL, addRes.added);
      }
      return {
        ok: false,
        message: 'Inventory full — free one cargo slot to harvest Sub-Glacial Crystals.',
      };
    }
    this.state.harvestedCrystalNodeIds.push(nodeId);
    this.emitChange();
    return {
      ok: true,
      message: 'Harvested 2× Sub-Glacial Crystal.',
      grantedItem: { itemId: ItemId.SUBGLACIAL_CRYSTAL, quantity: 2 },
    };
  }

  public recoverNavComponent(
    inventory: InventorySystem
  ): UndergroundTransactionResult {
    if (!this.state.labPowerRestored) {
      return {
        ok: false,
        message: 'Restricted Observation locker unpowered — restore Lab Power first.',
      };
    }
    if (this.state.archivedLogIds.length < UNDERGROUND_LOG_IDS.length) {
      return {
        ok: false,
        message: `Decrypt all 3 research logs before unlocking this locker (${this.state.archivedLogIds.length}/3 archived).`,
      };
    }
    if (this.state.navComponentRecovered) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Navigation Component has already been recovered.',
      };
    }
    const addRes = inventory.addItem(ItemId.NAVIGATION_COMPONENT, 1);
    if (addRes.added < 1) {
      return {
        ok: false,
        message: 'Inventory full — clear one slot to recover the Navigation Component.',
      };
    }
    this.state.navComponentRecovered = true;
    this.callbacks.onNavComponentRecovered?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Recovered Navigation Component! Sector-C Deep Monitoring bulkhead unlocked.',
      grantedItem: { itemId: ItemId.NAVIGATION_COMPONENT, quantity: 1 },
    };
  }

  public inspectSignalReceiver(): { firstInspection: boolean; message: string } {
    const firstInspection = !this.state.signalReceiverInspected;
    this.state.deepChamberEntered = true;
    this.state.signalReceiverInspected = true;
    if (firstInspection) {
      this.emitChange();
    }
    return {
      firstInspection,
      message: this.state.signalReceiverRepaired
        ? 'Deep-Ice Signal Receiver synchronized and ready for harmonic frequency analysis.'
        : 'Harmonic transducer blown out. Restore using 1× Electronic Parts or 2× Sub-Glacial Crystals.',
    };
  }

  public repairSignalReceiver(
    inventory: InventorySystem,
    method: 'electronics' | 'crystals' | 'auto' = 'auto'
  ): UndergroundTransactionResult {
    this.state.deepChamberEntered = true;
    this.state.signalReceiverInspected = true;

    if (this.state.signalReceiverRepaired) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Deep-Ice Signal Receiver is already repaired.',
      };
    }

    const elecCount = inventory.getItemCount(ItemId.ELECTRONIC_COMPONENTS);
    const crystalCount = inventory.getItemCount(ItemId.SUBGLACIAL_CRYSTAL);

    let chosen: 'electronics' | 'crystals' | null = null;
    if (method === 'electronics') {
      if (elecCount >= 1) chosen = 'electronics';
    } else if (method === 'crystals') {
      if (crystalCount >= 2) chosen = 'crystals';
    } else {
      if (elecCount >= 1) chosen = 'electronics';
      else if (crystalCount >= 2) chosen = 'crystals';
    }

    if (!chosen) {
      return {
        ok: false,
        message:
          'Missing repair materials: needs 1× Electronic Parts or 2× Sub-Glacial Crystals (harvest veins in Cryo Storage or Monitoring Chamber).',
        missingItems:
          method === 'crystals'
            ? [
                {
                  itemId: ItemId.SUBGLACIAL_CRYSTAL,
                  required: 2,
                  available: crystalCount,
                },
              ]
            : [
                {
                  itemId: ItemId.ELECTRONIC_COMPONENTS,
                  required: 1,
                  available: elecCount,
                },
              ],
      };
    }

    const consumed =
      chosen === 'electronics'
        ? inventory.removeItem(ItemId.ELECTRONIC_COMPONENTS, 1)
        : inventory.removeItem(ItemId.SUBGLACIAL_CRYSTAL, 2);

    if (!consumed) {
      return {
        ok: false,
        message: 'Failed to install Deep-Ice Signal Receiver components.',
      };
    }

    this.state.signalReceiverRepaired = true;
    this.callbacks.onSignalReceiverRepaired?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Deep-Ice Signal Receiver restored! Proceed to the Harmonic Frequency Console to analyze 142.8 MHz.',
    };
  }

  public analyzeDeepFrequency(
    inventory: InventorySystem
  ): UndergroundTransactionResult {
    if (!this.state.signalReceiverRepaired) {
      return {
        ok: false,
        message: 'Restore the damaged Deep-Ice Signal Receiver before running analysis.',
      };
    }
    if (this.state.frequencyAnalyzed && this.state.deepSignalDataRecovered) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: '142.8 MHz harmonic analysis already recorded.',
      };
    }

    if (!this.state.deepSignalDataRecovered) {
      const addRes = inventory.addItem(ItemId.DEEP_SIGNAL_DATA, 1);
      if (addRes.added < 1) {
        return {
          ok: false,
          message: 'Inventory full — free 1 slot to archive Deep Signal Data.',
        };
      }
      this.state.deepSignalDataRecovered = true;
    }

    this.state.frequencyAnalyzed = true;
    this.callbacks.onDeepFrequencyAnalyzed?.();
    this.emitChange();

    return {
      ok: true,
      message:
        '142.8 MHz echo traced to spacecraft telemetry! Navigation Archive Vault unlocked.',
      grantedItem: { itemId: ItemId.DEEP_SIGNAL_DATA, quantity: 1 },
    };
  }

  public restoreArchivePower(): UndergroundTransactionResult {
    if (!this.state.frequencyAnalyzed) {
      return {
        ok: false,
        message: 'Unlock the Navigation Archive Vault by completing signal analysis first.',
      };
    }
    if (this.state.archivePowerRestored) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Navigation Archive Vault power relay is already online.',
      };
    }
    this.state.archivePowerRestored = true;
    this.callbacks.onArchivePowerRestored?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Navigation Archive Vault energized — Astrogation Core pedestal unlocked for component insertion.',
    };
  }

  public insertNavigationComponent(
    inventory: InventorySystem
  ): UndergroundTransactionResult {
    if (!this.state.archivePowerRestored) {
      return {
        ok: false,
        message: 'Restore Archive Vault power before interfacing with the pedestal.',
      };
    }
    if (this.state.navComponentInserted || this.state.lostNavCoreRecovered) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Navigation Component is already mounted in the vault pedestal.',
      };
    }
    const available = inventory.getItemCount(ItemId.NAVIGATION_COMPONENT);
    if (available < 1) {
      return {
        ok: false,
        message:
          'Missing Navigation Component — recover it from the Restricted Observation Chamber locker.',
        missingItems: [
          {
            itemId: ItemId.NAVIGATION_COMPONENT,
            required: 1,
            available,
          },
        ],
      };
    }
    if (!inventory.removeItem(ItemId.NAVIGATION_COMPONENT, 1)) {
      return {
        ok: false,
        message: 'Failed to mount Navigation Component.',
      };
    }
    this.state.navComponentInserted = true;
    this.emitChange();
    return {
      ok: true,
      message:
        'Navigation Component mounted — Astrogation Core cradle released for recovery.',
    };
  }

  public recoverLostNavigationCore(
    inventory: InventorySystem
  ): UndergroundTransactionResult {
    if (!this.state.archivePowerRestored) {
      return {
        ok: false,
        message: 'Archive Vault power is offline.',
      };
    }
    if (!this.state.navComponentInserted) {
      return {
        ok: false,
        message: 'Insert the Navigation Component into the cradle first.',
      };
    }
    if (this.state.lostNavCoreRecovered) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Lost Navigation Core has already been recovered.',
      };
    }
    const addRes = inventory.addItem(ItemId.LOST_NAVIGATION_CORE, 1);
    if (addRes.added < 1) {
      return {
        ok: false,
        message: 'Inventory full — clear 1 cargo slot to extract the Lost Navigation Core.',
      };
    }
    this.state.lostNavCoreRecovered = true;
    this.callbacks.onLostNavCoreRecovered?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Lost Navigation Core recovered! Return to the Drill Elevator and ascend to NOVA-7 surface.',
      grantedItem: { itemId: ItemId.LOST_NAVIGATION_CORE, quantity: 1 },
    };
  }

  public completeSurfaceDebrief(): UndergroundTransactionResult {
    if (!this.state.lostNavCoreRecovered) {
      return {
        ok: false,
        message: 'Recover the Lost Navigation Core before briefing ORI.',
      };
    }
    if (this.state.surfaceDebriefCompleted) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Surface ORI debrief already logged.',
      };
    }
    this.state.returnedToSurfaceWithCore = true;
    this.state.surfaceDebriefCompleted = true;
    this.callbacks.onSurfaceDebriefCompleted?.();
    this.emitChange();
    return {
      ok: true,
      message:
        'Chapter 3 Complete — Orbital Navigation Core secured for spacecraft integration.',
    };
  }

  public getInteractables(playerPos: Vec3): UndergroundInteractableTarget[] {
    const unlocked = this.outpost.getState().sectorBUnlocked;
    const atTop =
      !this.state.elevatorMoving &&
      Math.abs(this.state.elevatorY - SUBGLACIAL_SURFACE_Y) < 0.5;
    const atBottom =
      !this.state.elevatorMoving &&
      Math.abs(this.state.elevatorY - SUBGLACIAL_FLOOR_Y) < 0.5;

    const list: UndergroundInteractableTarget[] = [];

    if (unlocked) {
      // 1. Elevator platform onboard panel (tracks elevatorY!)
      list.push({
        kind: 'underground_elevator_platform',
        title: 'Drill Hoist Platform Console',
        actionLabel: this.state.elevatorMoving
          ? 'Elevator In Transit...'
          : this.state.elevatorY > -5
            ? 'Descend to Sub-Glacial Level (-18m)'
            : 'Ascend to Outpost-04 Surface (+7m)',
        hint: this.state.elevatorMoving
          ? `Depth ${this.state.elevatorY.toFixed(1)}m`
          : 'Press [F] on platform to travel between levels',
        position: { x: 8.65, y: this.state.elevatorY + 1.15, z: -86.5 },
        maxDistance: 2.8,
        locked: this.state.elevatorMoving,
      });

      // 2. Top Sector-B Landing Call Console
      list.push({
        kind: 'underground_elevator_top',
        title: 'Sector-B Hoist Call Console',
        actionLabel: this.state.elevatorMoving
          ? 'Hoist Moving...'
          : atTop
            ? 'Send Elevator Down'
            : 'Call Elevator to Surface',
        hint: atTop
          ? 'Platform docked at Sector-B (+7m)'
          : 'Summon lift back to Sector-B vestibule',
        position: { x: 11.75, y: SUBGLACIAL_SURFACE_Y + 1.15, z: -84.25 },
        maxDistance: 3.4,
      });

      // 3. Bottom Gallery Call Console
      list.push({
        kind: 'underground_elevator_bottom',
        title: 'Lower Shaft Call Console',
        actionLabel: this.state.elevatorMoving
          ? 'Hoist Moving...'
          : atBottom
            ? 'Send Elevator Up'
            : 'Call Elevator to Gallery (-18m)',
        hint: atBottom
          ? 'Platform docked at Drill Gallery (-18m)'
          : 'Summon lift from surface',
        position: { x: 11.75, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -88.8 },
        maxDistance: 3.4,
      });
    }

    // 4. Complex Access Terminal (North end of Drill Gallery)
    list.push({
      kind: 'underground_complex_access',
      title: 'Complex Access Terminal',
      actionLabel: this.state.complexAccessActivated
        ? 'Research Complex Open'
        : 'Unlock Research Complex Gate',
      hint: this.state.complexAccessActivated
        ? 'Airlock security override active'
        : 'Engage bulkhead release into Sub-Glacial Complex',
      position: { x: 11.8, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -114.6 },
      maxDistance: 3.8,
      completed: this.state.complexAccessActivated,
    });

    // 5. Power Control Room Breaker
    list.push({
      kind: 'underground_lab_power',
      title: 'Sub-Glacial Power Grid Terminal',
      actionLabel: this.state.labPowerRestored
        ? 'Lab Grid Online · Life Support Active'
        : 'Restore Laboratory Power',
      hint: this.state.labPowerRestored
        ? 'O₂ safe zone active · Log terminals & Observation powered'
        : 'Energize lab lighting, O₂ scrubbers & Observation lock',
      position: { x: -1.6, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -122.0 },
      maxDistance: 4.0,
      completed: this.state.labPowerRestored,
    });

    // 6. Three Research Log Terminals (separate physical terminals in 3 rooms!)
    list.push({
      kind: 'underground_log_1',
      title: 'Cryogenic Storage Terminal',
      actionLabel: this.state.archivedLogIds.includes('log_ch3_discovery')
        ? 'LOG 01 Archived · Review'
        : 'Decrypt LOG 01 — The Discovery',
      hint: this.state.labPowerRestored
        ? 'Helios-Four Cryo Log ready'
        : 'Unpowered — restore Lab Power first',
      position: { x: -1.6, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -134.5 },
      maxDistance: 3.8,
      locked: !this.state.labPowerRestored,
      completed: this.state.archivedLogIds.includes('log_ch3_discovery'),
    });

    list.push({
      kind: 'underground_log_2',
      title: 'Geological Analysis Terminal',
      actionLabel: this.state.archivedLogIds.includes('log_ch3_experiment')
        ? 'LOG 02 Archived · Review'
        : 'Decrypt LOG 02 — The Experiment',
      hint: this.state.labPowerRestored
        ? 'Harmonic astrogation archive ready'
        : 'Unpowered — restore Lab Power first',
      position: { x: 20.6, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -122.0 },
      maxDistance: 3.8,
      locked: !this.state.labPowerRestored,
      completed: this.state.archivedLogIds.includes('log_ch3_experiment'),
    });

    list.push({
      kind: 'underground_log_3',
      title: 'Observation Chamber Terminal',
      actionLabel: this.state.archivedLogIds.includes('log_ch3_evacuation')
        ? 'LOG 03 Archived · Review'
        : 'Decrypt LOG 03 — The Evacuation',
      hint: this.state.labPowerRestored
        ? 'Restricted evacuation log ready'
        : 'Unpowered — restore Lab Power first',
      position: { x: 18.8, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -131.8 },
      maxDistance: 3.8,
      locked: !this.state.labPowerRestored,
      completed: this.state.archivedLogIds.includes('log_ch3_evacuation'),
    });

    // 7. Encrypted Locker (Restricted Observation Chamber)
    list.push({
      kind: 'underground_nav_locker',
      title: 'Restricted Equipment Locker',
      actionLabel: this.state.navComponentRecovered
        ? 'Navigation Component Recovered'
        : 'Recover Navigation Component',
      hint:
        this.state.archivedLogIds.length >= 3
          ? 'Decryption complete · Ready for extraction'
          : `Requires Lab Power + all 3 Logs (${this.state.archivedLogIds.length}/3)`,
      position: { x: 20.6, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -137.2 },
      maxDistance: 3.8,
      locked:
        !this.state.labPowerRestored || this.state.archivedLogIds.length < 3,
      completed: this.state.navComponentRecovered,
    });

    // 8. Harvestable Sub-Glacial Crystal Nodes (prevent soft-locks)
    if (!this.state.harvestedCrystalNodeIds.includes('underground_crystal_node_1')) {
      list.push({
        kind: 'underground_crystal_node_1',
        title: 'Cryo Sub-Glacial Crystal Vein',
        actionLabel: 'Harvest Sub-Glacial Crystals',
        hint: 'Gather +2× Sub-Glacial Crystal',
        position: { x: -1.2, y: SUBGLACIAL_FLOOR_Y + 0.9, z: -139.2 },
        maxDistance: 3.6,
      });
    }
    if (!this.state.harvestedCrystalNodeIds.includes('underground_crystal_node_2')) {
      list.push({
        kind: 'underground_crystal_node_2',
        title: 'Deep Ice Crystal Outcrop',
        actionLabel: 'Harvest Sub-Glacial Crystals',
        hint: 'Gather +2× Sub-Glacial Crystal',
        position: { x: 4.6, y: SUBGLACIAL_FLOOR_Y + 0.9, z: -149.5 },
        maxDistance: 3.6,
      });
    }

    // 9. Deep Ice Signal Receiver & Frequency Console (Mission 3.4)
    list.push({
      kind: 'underground_signal_receiver',
      title: 'Deep-Ice Signal Receiver',
      actionLabel: this.state.signalReceiverRepaired
        ? 'Signal Receiver Restored'
        : this.state.signalReceiverInspected
          ? 'Repair Signal Receiver'
          : 'Inspect Signal Receiver',
      hint: this.state.signalReceiverRepaired
        ? 'Transducer synchronized · 142.8 MHz active'
        : 'Requires 1× Electronic Parts or 2× Sub-Glacial Crystal',
      position: { x: 9.5, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -157.5 },
      maxDistance: 4.0,
      completed: this.state.signalReceiverRepaired,
    });

    list.push({
      kind: 'underground_frequency_console',
      title: 'Harmonic Frequency Console',
      actionLabel: this.state.frequencyAnalyzed
        ? '142.8 MHz Transmission Logged'
        : 'Analyze Repeating 142.8 MHz Signal',
      hint: this.state.signalReceiverRepaired
        ? 'Isolate deep carrier waveform'
        : 'Repair Signal Receiver first',
      position: { x: 6.2, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -157.5 },
      maxDistance: 3.8,
      locked: !this.state.signalReceiverRepaired,
      completed: this.state.frequencyAnalyzed,
    });

    // 10. Navigation Archive Vault (Mission 3.5)
    list.push({
      kind: 'underground_archive_power',
      title: 'Archive Vault Power Relay',
      actionLabel: this.state.archivePowerRestored
        ? 'Archive Power Online'
        : 'Restore Archive Vault Power',
      hint: this.state.archivePowerRestored
        ? 'Astrogation cradle energized'
        : 'Energize Navigation Archive cradle',
      position: { x: 20.8, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -161.8 },
      maxDistance: 3.8,
      completed: this.state.archivePowerRestored,
    });

    list.push({
      kind: 'underground_nav_archive',
      title: 'Astrogation Core Pedestal',
      actionLabel: this.state.lostNavCoreRecovered
        ? 'Lost Navigation Core Recovered'
        : this.state.navComponentInserted
          ? 'Recover Lost Navigation Core'
          : 'Insert Navigation Component',
      hint: this.state.lostNavCoreRecovered
        ? 'Return to surface elevator to brief ORI'
        : this.state.archivePowerRestored
          ? this.state.navComponentInserted
            ? 'Cradle unlocked — extract Lost Navigation Core'
            : 'Requires Navigation Component from Observation Locker'
          : 'Restore Archive Power first',
      position: { x: 26.2, y: SUBGLACIAL_FLOOR_Y + 1.15, z: -157.0 },
      maxDistance: 4.0,
      locked: !this.state.archivePowerRestored,
      completed: this.state.lostNavCoreRecovered,
    });

    // 11. Surface ORI Debrief prompt once back on NOVA-7 surface with Lost Navigation Core
    if (
      this.state.lostNavCoreRecovered &&
      !this.state.surfaceDebriefCompleted &&
      playerPos.y >= SUBGLACIAL_SURFACE_Y - 1.0
    ) {
      list.push({
        kind: 'ori_surface_debrief',
        title: 'ORI Orbital Comms Uplink',
        actionLabel: 'Speak with ORI (Chapter 3 Debrief)',
        hint: 'Transmit Navigation Core telemetry on the surface',
        position: { x: playerPos.x, y: playerPos.y + 1.0, z: playerPos.z },
        maxDistance: 500,
      });
    }

    return list;
  }

  public getNearestInteractable(
    playerPos: Vec3
  ): UndergroundInteractableTarget | null {
    const items = this.getInteractables(playerPos);
    let best: UndergroundInteractableTarget | null = null;
    let bestDist = Infinity;

    for (const item of items) {
      if (item.kind === 'ori_surface_debrief') continue;
      const dx = playerPos.x - item.position.x;
      const dy = playerPos.y + 1.0 - item.position.y;
      const dz = playerPos.z - item.position.z;
      // Strict vertical proximity so surface consoles never grab underground and vice versa
      if (Math.abs(dy) > 2.4) continue;
      const dist = Math.hypot(dx, dy * 0.75, dz);
      if (dist <= item.maxDistance && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }

    if (best) return best;

    const debrief = items.find((i) => i.kind === 'ori_surface_debrief');
    return debrief ?? null;
  }

  private syncSafeZone(): void {
    this.safeZones.registerZone({
      id: SUBGLACIAL_COMPLEX_SAFE_ZONE_ID,
      name: 'Sub-Glacial Complex Life Support',
      center: {
        x: 9.5,
        y: SUBGLACIAL_FLOOR_Y + 2.0,
        z: -129.0,
      },
      radius: 14.5,
      verticalRange: 5.5,
      active: this.state.labPowerRestored,
      providesRefill: true,
    });
  }

  private emitChange(): void {
    this.callbacks.onStateChanged?.(this.getHudSnapshot());
  }

  private buildStaticWallColliders(): StaticBoxCollider[] {
    const fy = SUBGLACIAL_FLOOR_Y;
    const h = 4.8;
    const tallH = 7.8;
    const t = 0.6;

    return [
      // Continuous subterranean base floor slab (-19..-18) under all galleries, labs, and vaults
      {
        minX: -4.5,
        maxX: 30.0,
        minY: fy - 1.2,
        maxY: fy,
        minZ: -167.0,
        maxZ: -84.0,
      },

      // --- Drill Shaft Liner (-18.0 .. +7.0) around x ∈ [8.0, 11.0], z ∈ [-88.0, -85.0] ---
      // Shaft West wall
      {
        minX: 7.4,
        maxX: 8.0,
        minY: fy,
        maxY: SUBGLACIAL_SURFACE_Y,
        minZ: -88.6,
        maxZ: -84.4,
      },
      // Shaft East wall
      {
        minX: 11.0,
        maxX: 11.6,
        minY: fy,
        maxY: SUBGLACIAL_SURFACE_Y,
        minZ: -88.6,
        maxZ: -84.4,
      },
      // Shaft South wall (solid below surface floor Y=7.0; Sector-B arrival floor sits south at z >= -85.0 on Y=7)
      {
        minX: 7.4,
        maxX: 11.6,
        minY: fy,
        maxY: SUBGLACIAL_SURFACE_Y,
        minZ: -85.0,
        maxZ: -84.4,
      },
      // Shaft North wall (open at bottom -18..-13.8 into Drill Gallery; solid above -13.8 up to +7.0)
      {
        minX: 7.4,
        maxX: 11.6,
        minY: fy + 4.2,
        maxY: SUBGLACIAL_SURFACE_Y,
        minZ: -88.6,
        maxZ: -88.0,
      },

      // --- Drill Gallery (x ∈ [5.5, 13.5], z ∈ [-116.0, -88.0]) ---
      { minX: 4.9, maxX: 5.5, minY: fy, maxY: fy + h, minZ: -116.0, maxZ: -84.4 },
      { minX: 13.5, maxX: 14.1, minY: fy, maxY: fy + h, minZ: -116.0, maxZ: -84.4 },
      { minX: 5.5, maxX: 13.5, minY: fy, maxY: fy + h, minZ: -85.0, maxZ: -84.4 },
      // Shaft north flanking walls
      { minX: 5.5, maxX: 8.0, minY: fy, maxY: fy + h, minZ: -88.4, maxZ: -87.8 },
      { minX: 11.0, maxX: 13.5, minY: fy, maxY: fy + h, minZ: -88.4, maxZ: -87.8 },
      // Complex Access bulkhead wall (z = -116.0, left/right of gate [8, 11])
      { minX: 5.5, maxX: 8.0, minY: fy, maxY: fy + h, minZ: -116.3, maxZ: -115.7 },
      { minX: 11.0, maxX: 13.5, minY: fy, maxY: fy + h, minZ: -116.3, maxZ: -115.7 },
      // Drill Gallery Ceiling (north of shaft so shaft opening stays clear up to +7m!)
      { minX: 4.9, maxX: 14.1, minY: fy + h, maxY: fy + h + 0.7, minZ: -116.2, maxZ: -88.2 },

      // --- Central Research Corridor (x ∈ [6.5, 12.5], z ∈ [-142.0, -116.0]) ---
      // West corridor wall segments (gaps: [-124.0..-120.4] Power Room, [-136.0..-132.4] Cryo Room)
      { minX: 6.5 - t, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -120.4, maxZ: -116.0 },
      { minX: 6.5 - t, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -132.4, maxZ: -124.0 },
      { minX: 6.5 - t, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -142.0, maxZ: -136.0 },
      // East corridor wall segments (gaps: [-124.0..-120.4] Geo Lab, [-136.0..-132.4] Observation)
      { minX: 12.5, maxX: 12.5 + t, minY: fy, maxY: fy + h, minZ: -120.4, maxZ: -116.0 },
      { minX: 12.5, maxX: 12.5 + t, minY: fy, maxY: fy + h, minZ: -132.4, maxZ: -124.0 },
      { minX: 12.5, maxX: 12.5 + t, minY: fy, maxY: fy + h, minZ: -142.0, maxZ: -136.0 },

      // --- 4 Lab Wing Enclosures ---
      // SW Power Control Room (x ∈ [-3.5, 5.9], z ∈ [-126.5, -117.5])
      { minX: -4.1, maxX: -3.5, minY: fy, maxY: fy + h, minZ: -127.0, maxZ: -117.0 },
      { minX: -4.1, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -117.5, maxZ: -116.9 },
      { minX: -4.1, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -127.1, maxZ: -126.5 },
      // NW Cryogenic Storage Room (x ∈ [-3.5, 5.9], z ∈ [-141.0, -128.0])
      { minX: -4.1, maxX: -3.5, minY: fy, maxY: fy + h, minZ: -141.6, maxZ: -127.5 },
      { minX: -4.1, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -128.6, maxZ: -128.0 },
      { minX: -4.1, maxX: 6.5, minY: fy, maxY: fy + h, minZ: -141.6, maxZ: -141.0 },
      // SE Geological Analysis Lab (x ∈ [13.1, 22.5], z ∈ [-126.5, -117.5])
      { minX: 22.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -127.0, maxZ: -117.0 },
      { minX: 12.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -117.5, maxZ: -116.9 },
      { minX: 12.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -127.1, maxZ: -126.5 },
      // NE Restricted Observation Chamber (x ∈ [13.1, 22.5], z ∈ [-141.0, -128.0])
      { minX: 22.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -141.6, maxZ: -127.5 },
      { minX: 12.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -128.6, maxZ: -128.0 },
      { minX: 12.5, maxX: 23.1, minY: fy, maxY: fy + h, minZ: -141.6, maxZ: -141.0 },
      // Corridor + Labs Ceiling
      { minX: -4.2, maxX: 23.2, minY: fy + h, maxY: fy + h + 0.8, minZ: -142.2, maxZ: -116.0 },

      // Sector-C North Vault Wall (z = -142.0, doorway x ∈ [8.0, 11.0])
      { minX: 2.4, maxX: 8.0, minY: fy, maxY: fy + tallH, minZ: -142.3, maxZ: -141.7 },
      { minX: 11.0, maxX: 16.6, minY: fy, maxY: fy + tallH, minZ: -142.3, maxZ: -141.7 },

      // --- Deep Ice Monitoring Chamber (x ∈ [3.0, 16.0], z ∈ [-166.0, -142.0]) ---
      { minX: 2.4, maxX: 3.0, minY: fy, maxY: fy + tallH, minZ: -166.6, maxZ: -141.7 },
      { minX: 2.4, maxX: 16.6, minY: fy, maxY: fy + tallH, minZ: -166.6, maxZ: -166.0 },
      // East partition (archway gap z ∈ [-159.5, -155.5] to Archive Vault)
      { minX: 16.0, maxX: 16.6, minY: fy, maxY: fy + tallH, minZ: -155.5, maxZ: -141.7 },
      { minX: 16.0, maxX: 16.6, minY: fy, maxY: fy + tallH, minZ: -166.6, maxZ: -159.5 },

      // --- Navigation Archive Vault (x ∈ [16.6, 29.0], z ∈ [-164.0, -150.0]) ---
      { minX: 29.0, maxX: 29.6, minY: fy, maxY: fy + tallH, minZ: -164.6, maxZ: -149.4 },
      { minX: 16.0, maxX: 29.6, minY: fy, maxY: fy + tallH, minZ: -150.0, maxZ: -149.4 },
      { minX: 16.0, maxX: 29.6, minY: fy, maxY: fy + tallH, minZ: -164.6, maxZ: -164.0 },

      // Tall Vaulted Ceiling over Deep Monitoring & Archive Vault
      { minX: 2.2, maxX: 29.8, minY: fy + tallH, maxY: fy + tallH + 0.9, minZ: -166.8, maxZ: -141.8 },
    ];
  }
}
