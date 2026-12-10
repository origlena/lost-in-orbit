import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { InventorySystem } from '../inventory/InventorySystem';
import { getItemDefinition } from '../inventory/ItemRegistry';
import { ItemId } from '../inventory/ItemTypes';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import {
  AUX_POWER_REPAIR_COSTS,
  COMMS_ARRAY_REPAIR_COSTS,
  createDefaultOutpostState,
  OUTPOST_ANCHOR_XZ,
  OUTPOST_PLATEAU_HEIGHT,
  OUTPOST_RESEARCH_LOG_IDS,
  OUTPOST_SAFE_ZONE_ID,
  OUTPOST_STATION_NAME,
  OutpostBuildingGeometrySpec,
  OutpostHudSnapshot,
  OutpostInteractableKind,
  OutpostInteractableTarget,
  OutpostLogId,
  OutpostMaterialCost,
  OutpostRoomZone,
  OutpostTransactionResult,
  SerializedOutpostState,
} from './OutpostTypes';

export interface OutpostCallbacks {
  onStateChanged?: (snapshot: OutpostHudSnapshot) => void;
  onDoorToggled?: (
    door: 'entrance' | 'lab' | 'comms' | 'sectorB',
    open: boolean
  ) => void;
  onAuxiliaryPowerRestored?: () => void;
  onCommsArrayRepaired?: () => void;
  onCommsArrayActivated?: () => void;
  onSectorBUnlocked?: () => void;
}

/**
 * Pure, React-independent gameplay state machine for Chapter 2's Silent Outpost.
 * Manages spatial layout, real door colliders, conditional breathable life-support zone,
 * atomic inventory-validated auxiliary power & communication array repairs, and research log recovery.
 */
export class OutpostSystem {
  private readonly safeZones: SafeZoneManager;
  private readonly callbacks: OutpostCallbacks;

  private anchor: Vec3 = {
    x: OUTPOST_ANCHOR_XZ.x,
    y: OUTPOST_PLATEAU_HEIGHT,
    z: OUTPOST_ANCHOR_XZ.z,
  };

  private state: SerializedOutpostState = createDefaultOutpostState();
  private geometrySpec: OutpostBuildingGeometrySpec;
  private lastPlayerPos: Vec3 = { x: 0.5, y: 7, z: 1.5 };

  constructor(safeZones: SafeZoneManager, callbacks: OutpostCallbacks = {}) {
    this.safeZones = safeZones;
    this.callbacks = callbacks;
    this.geometrySpec = this.buildGeometrySpec(this.anchor);
    this.syncSafeZone();
  }

  public setAnchor(anchor: Vec3): void {
    this.anchor = { x: anchor.x, y: anchor.y, z: anchor.z };
    this.geometrySpec = this.buildGeometrySpec(this.anchor);
    this.syncSafeZone();
    this.emitChange();
  }

  public getAnchor(): Vec3 {
    return { ...this.anchor };
  }

  public getCommsArrayPosition(): Vec3 {
    return {
      x: this.anchor.x + 12.2,
      y: this.anchor.y,
      z: this.anchor.z - 1.0,
    };
  }

  public getEntrancePosition(): Vec3 {
    return {
      x: this.anchor.x,
      y: this.anchor.y,
      z: this.anchor.z + 6.5,
    };
  }

  public reset(): void {
    this.state = createDefaultOutpostState();
    this.syncSafeZone();
    this.emitChange();
  }

  public exportState(): SerializedOutpostState {
    return {
      ...this.state,
      recoveredLogIds: [...this.state.recoveredLogIds],
    };
  }

  public restoreState(saved: SerializedOutpostState): void {
    const validLogs = Array.from(
      new Set(
        (saved.recoveredLogIds ?? []).filter((id): id is OutpostLogId =>
          OUTPOST_RESEARCH_LOG_IDS.includes(id)
        )
      )
    );
    const auxPower = Boolean(saved.auxiliaryPowerRestored);
    const repaired = Boolean(saved.commsArrayRepaired);
    const activated = repaired && Boolean(saved.commsArrayActivated);

    const sectorBUnlocked = Boolean(saved.sectorBUnlocked);
    const sectorBDoorOpen = sectorBUnlocked && Boolean(saved.sectorBDoorOpen);

    this.state = {
      discovered: Boolean(saved.discovered),
      enteredStation: Boolean(saved.enteredStation),
      entranceDoorOpen: Boolean(saved.entranceDoorOpen),
      labDoorOpen: auxPower && Boolean(saved.labDoorOpen),
      commsDoorOpen: auxPower && Boolean(saved.commsDoorOpen),
      powerPanelInspected: Boolean(saved.powerPanelInspected) || auxPower,
      auxiliaryPowerRestored: auxPower,
      sealedPanelInspected:
        Boolean(saved.sealedPanelInspected) ||
        Boolean(saved.sectorBDataCoreInserted) ||
        sectorBUnlocked,
      commsConsoleInspected: Boolean(saved.commsConsoleInspected),
      recoveredLogIds: validLogs,
      commsArrayInspected: Boolean(saved.commsArrayInspected) || repaired,
      commsArrayRepaired: repaired,
      commsArrayActivated: activated,
      sectorBDataCoreInserted:
        Boolean(saved.sectorBDataCoreInserted) || sectorBUnlocked,
      sectorBDecrypted: Boolean(saved.sectorBDecrypted) || sectorBUnlocked,
      sectorBUnlocked,
      sectorBDoorOpen,
    };

    this.syncSafeZone();
    this.emitChange();
  }

  public getState(): Readonly<SerializedOutpostState> {
    return this.state;
  }

  /**
   * Computes current compass bearing (0° = North / -Z, 90° = East / +X) and distance to Outpost.
   */
  public getNavigationFrom(pos: Vec3): {
    distance: number;
    bearingDegrees: number;
    room: OutpostRoomZone;
  } {
    const dx = this.anchor.x - pos.x;
    const dz = this.anchor.z - pos.z;
    const distance = Math.hypot(dx, dz);
    // North is -Z, East is +X
    const rad = Math.atan2(dx, -dz);
    const bearingDegrees = ((rad * 180) / Math.PI + 360) % 360;
    const room = this.classifyRoom(pos);
    return { distance, bearingDegrees, room };
  }

  public getHudSnapshot(playerPos: Vec3 = this.lastPlayerPos): OutpostHudSnapshot {
    this.lastPlayerPos = { ...playerPos };
    const nav = this.getNavigationFrom(playerPos);
    return {
      ...this.state,
      recoveredLogIds: [...this.state.recoveredLogIds],
      anchor: { ...this.anchor },
      commsArrayPosition: this.getCommsArrayPosition(),
      recoveredLogCount: this.state.recoveredLogIds.length,
      totalLogCount: OUTPOST_RESEARCH_LOG_IDS.length,
      allLogsRecovered:
        this.state.recoveredLogIds.length >= OUTPOST_RESEARCH_LOG_IDS.length,
      currentRoom: nav.room,
      distanceToOutpost: nav.distance,
      bearingDegrees: nav.bearingDegrees,
    };
  }

  public classifyRoom(pos: Vec3): OutpostRoomZone {
    const lx = pos.x - this.anchor.x;
    const ly = pos.y - this.anchor.y;
    const lz = pos.z - this.anchor.z;

    if (ly < -0.5 || ly > 4.2) return 'exterior';
    if (lx < -8.8 || lx > 8.8 || lz < -6.3 || lz > 6.3) return 'exterior';

    if (lz < -1.5) {
      if (lx >= -3.6 && lx <= 8.8) return 'research_lab';
      if (lx >= -9.0 && lx < -3.6 && this.state.sectorBUnlocked) {
        return 'sector_b';
      }
      return 'exterior';
    }
    if (lx < -3.6) return 'power_room';
    if (lx > 3.6) return 'comms_room';
    return 'corridor';
  }

  public isInsideStation(pos: Vec3): boolean {
    return this.classifyRoom(pos) !== 'exterior';
  }

  /**
   * Checks player proximity for Outpost discovery and interior entry triggers.
   */
  public evaluateProximity(playerPos: Vec3): {
    justDiscovered: boolean;
    justEntered: boolean;
    room: OutpostRoomZone;
    distance: number;
  } {
    this.lastPlayerPos = { ...playerPos };
    const nav = this.getNavigationFrom(playerPos);
    let justDiscovered = false;
    let justEntered = false;

    if (!this.state.discovered && nav.distance <= 17.5) {
      this.state.discovered = true;
      justDiscovered = true;
    }

    if (!this.state.enteredStation && nav.room !== 'exterior') {
      this.state.discovered = true;
      this.state.enteredStation = true;
      justEntered = true;
    }

    if (justDiscovered || justEntered) {
      this.emitChange();
    }

    return {
      justDiscovered,
      justEntered,
      room: nav.room,
      distance: nav.distance,
    };
  }

  /**
   * Returns active solid colliders (outer walls, interior partitions, roof, closed doors, array pad).
   * Open doors remove their doorway collider so the astronaut walks smoothly inside!
   */
  public getActiveColliders(): StaticBoxCollider[] {
    const out: StaticBoxCollider[] = [
      ...this.geometrySpec.wallColliders,
      this.geometrySpec.commsArrayCollider,
    ];
    if (!this.state.entranceDoorOpen) {
      out.push(this.geometrySpec.entranceDoorCollider);
    }
    if (!this.state.labDoorOpen) {
      out.push(this.geometrySpec.labDoorCollider);
    }
    if (!this.state.commsDoorOpen) {
      out.push(this.geometrySpec.commsDoorCollider);
    }
    if (!(this.state.sectorBUnlocked && this.state.sectorBDoorOpen)) {
      out.push(this.geometrySpec.sectorBDoorCollider);
    }
    return out;
  }

  public getProtectionBounds(): StaticBoxCollider {
    return this.geometrySpec.protectionBounds;
  }

  /**
   * Lists all station interactables with current live world coordinates and status.
   */
  public getInteractables(): OutpostInteractableTarget[] {
    const cx = this.anchor.x;
    const by = this.anchor.y;
    const cz = this.anchor.z;
    const auxOn = this.state.auxiliaryPowerRestored;

    return [
      {
        kind: 'outpost_entrance_door',
        title: 'Outpost Airlock Door',
        actionLabel: this.state.entranceDoorOpen
          ? 'Close Airlock'
          : 'Open Airlock',
        hint: this.state.entranceDoorOpen
          ? 'Manual emergency release engaged'
          : 'Manual hydraulic override available',
        position: { x: cx, y: by + 1.15, z: cz + 6.5 },
        maxDistance: 4.5,
      },
      {
        kind: 'outpost_power_panel',
        title: 'Exterior Power Access Panel',
        actionLabel: this.state.auxiliaryPowerRestored
          ? 'Check Grid Telemetry'
          : 'Inspect Power Panel',
        hint: this.state.auxiliaryPowerRestored
          ? 'Auxiliary power bus online · 24.4 kW'
          : 'Main reactor offline · Fault diagnostic',
        position: { x: cx + 4.8, y: by + 1.15, z: cz + 6.85 },
        maxDistance: 4.0,
        completed: this.state.powerPanelInspected,
      },
      {
        kind: 'outpost_aux_power_terminal',
        title: 'Auxiliary Power Terminal',
        actionLabel: auxOn
          ? 'Auxiliary Power Online'
          : 'Restore Auxiliary Power',
        hint: auxOn
          ? 'Station lighting, doors & O₂ life support active'
          : 'Requires Power Cell ×1, Electronic Parts ×1, Alloy Plate ×2',
        position: { x: cx - 6.8, y: by + 1.15, z: cz + 2.2 },
        maxDistance: 4.0,
        completed: auxOn,
      },
      {
        kind: 'outpost_lab_door',
        title: 'Research Lab Security Door',
        actionLabel: !auxOn
          ? 'Locked · No Power'
          : this.state.labDoorOpen
            ? 'Close Lab Door'
            : 'Open Lab Door',
        hint: !auxOn
          ? 'Restore Auxiliary Power in the West Power Room'
          : 'Security interlock cleared',
        position: { x: cx, y: by + 1.15, z: cz - 1.5 },
        maxDistance: 3.8,
        locked: !auxOn,
      },
      {
        kind: 'outpost_comms_door',
        title: 'Communications Room Door',
        actionLabel: !auxOn
          ? 'Locked · No Power'
          : this.state.commsDoorOpen
            ? 'Close Comms Door'
            : 'Open Comms Door',
        hint: !auxOn
          ? 'Restore Auxiliary Power in the West Power Room'
          : 'Comms bay unlocked',
        position: { x: cx + 3.6, y: by + 1.15, z: cz + 2.3 },
        maxDistance: 3.8,
        locked: !auxOn,
      },
      {
        kind: 'outpost_sealed_panel',
        title: this.state.sectorBUnlocked
          ? 'Sector-B Blast Bulkhead'
          : 'Sector-B Bulkhead Seal',
        actionLabel: this.state.sectorBUnlocked
          ? this.state.sectorBDoorOpen
            ? 'Bulkhead Open · Toggle'
            : 'Open Sector-B Bulkhead'
          : this.state.sectorBDataCoreInserted
            ? 'Decrypt Sector-B Protocol'
            : 'Inspect Sector-B Seal',
        hint: this.state.sectorBUnlocked
          ? 'Drill shaft Sector-B access unlocked'
          : this.state.sectorBDataCoreInserted
            ? 'Research Data Core loaded · Ready to decrypt access'
            : 'Requires Research Data Core to override lockdown',
        position: { x: cx - 4.5, y: by + 1.15, z: cz - 1.1 },
        maxDistance: 4.0,
        locked: !this.state.sectorBUnlocked,
        completed: this.state.sectorBUnlocked,
      },
      {
        kind: 'outpost_research_terminal',
        title: 'Main Research Terminal',
        actionLabel: auxOn
          ? `Access Research Logs (${this.state.recoveredLogIds.length}/${OUTPOST_RESEARCH_LOG_IDS.length})`
          : 'Terminal Unpowered',
        hint: auxOn
          ? 'Outpost-04 archival database ready'
          : 'Restore Auxiliary Power first',
        position: { x: cx + 0.0, y: by + 1.15, z: cz - 4.7 },
        maxDistance: 4.0,
        locked: !auxOn,
        completed:
          this.state.recoveredLogIds.length >= OUTPOST_RESEARCH_LOG_IDS.length,
      },
      {
        kind: 'outpost_comms_console',
        title: 'Comms Diagnostic Console',
        actionLabel: auxOn ? 'Inspect Comms Monitor' : 'Monitor Offline',
        hint: auxOn
          ? 'External dish telemetry link · East pad'
          : 'Restore Auxiliary Power first',
        position: { x: cx + 6.7, y: by + 1.15, z: cz + 2.3 },
        maxDistance: 3.8,
        locked: !auxOn,
      },
      {
        kind: 'outpost_comms_array',
        title: 'External Communication Array',
        actionLabel: this.state.commsArrayActivated
          ? 'Transmission Complete'
          : this.state.commsArrayRepaired
            ? 'Activate Transmission'
            : this.state.commsArrayInspected
              ? 'Repair Comms Array'
              : 'Inspect Comms Array',
        hint: this.state.commsArrayActivated
          ? 'Long-range distress relay logged'
          : this.state.commsArrayRepaired
            ? 'Dish aligned · Ready to transmit'
            : 'Damaged transceiver dish · East station pad',
        position: { x: cx + 10.7, y: by + 1.15, z: cz - 1.0 },
        maxDistance: 4.5,
        completed: this.state.commsArrayActivated,
      },
    ];
  }

  public getNearestInteractable(
    playerPos: Vec3
  ): OutpostInteractableTarget | null {
    const items = this.getInteractables();
    let best: OutpostInteractableTarget | null = null;
    let bestDist = Infinity;

    for (const item of items) {
      const dx = playerPos.x - item.position.x;
      const dy = playerPos.y + 1.0 - item.position.y;
      const dz = playerPos.z - item.position.z;
      const dist = Math.hypot(dx, dy * 0.65, dz);
      if (dist <= item.maxDistance && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }
    return best;
  }

  public toggleEntranceDoor(): { open: boolean; message: string } {
    this.state.discovered = true;
    this.state.entranceDoorOpen = !this.state.entranceDoorOpen;
    this.callbacks.onDoorToggled?.('entrance', this.state.entranceDoorOpen);
    this.emitChange();
    return {
      open: this.state.entranceDoorOpen,
      message: this.state.entranceDoorOpen
        ? 'Airlock manual override engaged — door opened.'
        : 'Outpost airlock door sealed.',
    };
  }

  public toggleInteriorDoor(
    door: 'lab' | 'comms'
  ): { ok: boolean; open: boolean; message: string } {
    if (!this.state.auxiliaryPowerRestored) {
      return {
        ok: false,
        open: false,
        message:
          'Security bulkhead locked — restore Auxiliary Power in the West Power Room first.',
      };
    }
    if (door === 'lab') {
      this.state.labDoorOpen = !this.state.labDoorOpen;
      this.callbacks.onDoorToggled?.('lab', this.state.labDoorOpen);
      this.emitChange();
      return {
        ok: true,
        open: this.state.labDoorOpen,
        message: this.state.labDoorOpen
          ? 'Research Laboratory door opened.'
          : 'Research Laboratory door closed.',
      };
    }
    this.state.commsDoorOpen = !this.state.commsDoorOpen;
    this.callbacks.onDoorToggled?.('comms', this.state.commsDoorOpen);
    this.emitChange();
    return {
      ok: true,
      open: this.state.commsDoorOpen,
      message: this.state.commsDoorOpen
        ? 'Communications Room door opened.'
        : 'Communications Room door closed.',
    };
  }

  public inspectPowerPanel(): { firstInspection: boolean; message: string } {
    const firstInspection = !this.state.powerPanelInspected;
    this.state.discovered = true;
    this.state.powerPanelInspected = true;
    this.emitChange();
    return {
      firstInspection,
      message: this.state.auxiliaryPowerRestored
        ? 'Auxiliary power bus stable at 24.4 kW.'
        : 'Main reactor bus severed. Auxiliary capacitor bay inside the West Power Room can restore station lighting and security doors.',
    };
  }

  public inspectSealedPanel(): { firstInspection: boolean; message: string } {
    const firstInspection = !this.state.sealedPanelInspected;
    this.state.sealedPanelInspected = true;
    this.emitChange();
    return {
      firstInspection,
      message: this.state.sectorBUnlocked
        ? 'Sector-B security interlock unlocked — drill shaft accessible.'
        : this.state.sectorBDataCoreInserted
          ? 'Research Data Core mounted. Execute decryption protocol to unlock Sector-B bulkhead.'
          : 'SECTOR-B LOCKDOWN — Access panel requires the encrypted Helios-Four Research Data Core.',
    };
  }

  /**
   * Atomically validates and consumes the Research Data Core to stage Sector-B decryption.
   */
  public insertSectorBDataCore(
    inventory: InventorySystem,
    chapter2Completed = true
  ): OutpostTransactionResult {
    this.state.sealedPanelInspected = true;
    if (this.state.sectorBDataCoreInserted || this.state.sectorBUnlocked) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Research Data Core is already loaded in Sector-B terminal.',
      };
    }

    if (!chapter2Completed) {
      return {
        ok: false,
        message:
          'Sector-B lockdown active — complete Chapter 2 (Communication Array) before unlocking Sector-B.',
      };
    }

    const available = inventory.getItemCount(ItemId.RESEARCH_DATA_CORE);
    if (available < 1) {
      return {
        ok: false,
        message: 'Missing required Research Data Core.',
        missingItems: [
          {
            itemId: ItemId.RESEARCH_DATA_CORE,
            required: 1,
            available,
          },
        ],
      };
    }

    const removed = inventory.removeItem(ItemId.RESEARCH_DATA_CORE, 1);
    if (!removed) {
      return {
        ok: false,
        message: 'Failed to read Research Data Core from inventory.',
      };
    }

    this.state.sectorBDataCoreInserted = true;
    this.emitChange();
    return {
      ok: true,
      message:
        'Research Data Core inserted — Helios-Four clearance keys detected. Ready for decryption.',
    };
  }

  /**
   * Decrypts the Sector-B lockdown protocol once the Research Data Core is inserted,
   * unlocking the blast bulkhead and removing its physical doorway collider.
   */
  public decryptSectorBProtocol(): OutpostTransactionResult {
    if (!this.state.sectorBDataCoreInserted && !this.state.sectorBUnlocked) {
      return {
        ok: false,
        message:
          'Decryption denied — insert the Research Data Core into the Sector-B terminal first.',
      };
    }
    if (this.state.sectorBUnlocked) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Sector-B bulkhead protocol is already decrypted.',
      };
    }

    this.state.sectorBDecrypted = true;
    this.state.sectorBUnlocked = true;
    this.state.sectorBDoorOpen = true;
    this.callbacks.onDoorToggled?.('sectorB', true);
    this.callbacks.onSectorBUnlocked?.();
    this.emitChange();

    return {
      ok: true,
      message:
        'Sector-B protocol decrypted! Blast bulkhead open — sub-glacial drill shaft accessible.',
    };
  }

  public toggleSectorBDoor(): { ok: boolean; open: boolean; message: string } {
    if (!this.state.sectorBUnlocked) {
      return {
        ok: false,
        open: false,
        message: 'Sector-B bulkhead is sealed — decrypt security protocol first.',
      };
    }
    this.state.sectorBDoorOpen = !this.state.sectorBDoorOpen;
    this.callbacks.onDoorToggled?.('sectorB', this.state.sectorBDoorOpen);
    this.emitChange();
    return {
      ok: true,
      open: this.state.sectorBDoorOpen,
      message: this.state.sectorBDoorOpen
        ? 'Sector-B blast bulkhead opened.'
        : 'Sector-B blast bulkhead closed.',
    };
  }

  public inspectCommsConsole(): { firstInspection: boolean; message: string } {
    const firstInspection = !this.state.commsConsoleInspected;
    this.state.commsConsoleInspected = true;
    this.emitChange();
    return {
      firstInspection,
      message: this.state.commsArrayActivated
        ? 'Emergency relay transmission logged on 142.8 MHz. Unidentified echo archived.'
        : this.state.commsArrayRepaired
          ? 'External dish calibrated. Proceed to the East Exterior Array pad to initiate transmission.'
          : 'WARNING: External dish transceiver offline. Signal alignment lost on East Exterior Array pad.',
    };
  }

  /**
   * Atomically validates and consumes materials to restore Outpost Auxiliary Power.
   * Restores interior lighting, unlocks Lab & Comms doors, and activates station breathable O₂ life support.
   */
  public restoreAuxiliaryPower(
    inventory: InventorySystem
  ): OutpostTransactionResult {
    if (this.state.auxiliaryPowerRestored) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Auxiliary power is already online.',
      };
    }

    const check = this.checkCosts(inventory, AUX_POWER_REPAIR_COSTS);
    if (!check.ok) {
      return check;
    }

    if (!this.consumeCostsAtomically(inventory, AUX_POWER_REPAIR_COSTS)) {
      return {
        ok: false,
        message: 'Failed to install auxiliary power components.',
      };
    }

    this.state.discovered = true;
    this.state.powerPanelInspected = true;
    this.state.auxiliaryPowerRestored = true;
    this.state.labDoorOpen = true;
    this.state.commsDoorOpen = true;
    this.syncSafeZone();

    this.callbacks.onAuxiliaryPowerRestored?.();
    this.emitChange();

    return {
      ok: true,
      message:
        'Auxiliary power restored! Station lighting, Research Lab, Communications Room, and Life Support are online.',
    };
  }

  /**
   * Recovers and records an Outpost research log from the Main Research Terminal.
   */
  public collectResearchLog(logId: OutpostLogId): {
    ok: boolean;
    newlyCollected: boolean;
    allCollected: boolean;
    message: string;
  } {
    if (!this.state.auxiliaryPowerRestored) {
      return {
        ok: false,
        newlyCollected: false,
        allCollected: false,
        message: 'Main Research Terminal has no power. Restore Auxiliary Power first.',
      };
    }
    if (!OUTPOST_RESEARCH_LOG_IDS.includes(logId)) {
      return {
        ok: false,
        newlyCollected: false,
        allCollected: false,
        message: 'Unknown research archive entry.',
      };
    }

    const newlyCollected = !this.state.recoveredLogIds.includes(logId);
    if (newlyCollected) {
      this.state.recoveredLogIds.push(logId);
      this.emitChange();
    }

    const allCollected =
      this.state.recoveredLogIds.length >= OUTPOST_RESEARCH_LOG_IDS.length;
    return {
      ok: true,
      newlyCollected,
      allCollected,
      message: newlyCollected
        ? `Research entry recovered (${this.state.recoveredLogIds.length}/${OUTPOST_RESEARCH_LOG_IDS.length}).`
        : 'Research entry already archived in Mission Journal.',
    };
  }

  public inspectCommsArray(): { firstInspection: boolean; message: string } {
    const firstInspection = !this.state.commsArrayInspected;
    this.state.discovered = true;
    this.state.commsArrayInspected = true;
    this.emitChange();
    return {
      firstInspection,
      message: this.state.commsArrayActivated
        ? 'Communication Array transmission completed.'
        : this.state.commsArrayRepaired
          ? 'Communication Array repaired and ready for emergency broadcast.'
          : 'Dish actuator bent and transceiver module burned out. Requires Comms Relay Module ×1 and Alloy Plate ×2.',
    };
  }

  /**
   * Atomically validates and consumes repair components for the external Communication Array.
   */
  public repairCommsArray(
    inventory: InventorySystem
  ): OutpostTransactionResult {
    if (this.state.commsArrayRepaired) {
      return {
        ok: true,
        alreadyCompleted: true,
        message: 'Communication Array is already repaired.',
      };
    }

    const check = this.checkCosts(inventory, COMMS_ARRAY_REPAIR_COSTS);
    if (!check.ok) {
      return check;
    }

    if (!this.consumeCostsAtomically(inventory, COMMS_ARRAY_REPAIR_COSTS)) {
      return {
        ok: false,
        message: 'Failed to install Communication Array repair components.',
      };
    }

    this.state.commsArrayInspected = true;
    this.state.commsArrayRepaired = true;
    this.callbacks.onCommsArrayRepaired?.();
    this.emitChange();

    return {
      ok: true,
      message:
        'Communication Array repaired! Dish realigned — ready to activate emergency transmission.',
    };
  }

  public activateCommsArray(): {
    ok: boolean;
    alreadyActivated?: boolean;
    message: string;
  } {
    if (!this.state.commsArrayRepaired) {
      return {
        ok: false,
        message:
          'Communication Array is still damaged. Repair the transceiver dish first.',
      };
    }
    if (this.state.commsArrayActivated) {
      return {
        ok: true,
        alreadyActivated: true,
        message: 'Emergency transmission has already been broadcast.',
      };
    }

    this.state.commsArrayActivated = true;
    this.callbacks.onCommsArrayActivated?.();
    this.emitChange();
    return {
      ok: true,
      message: 'Communication Array online — initiating long-range distress burst.',
    };
  }

  private checkCosts(
    inventory: InventorySystem,
    costs: readonly OutpostMaterialCost[]
  ): OutpostTransactionResult {
    const missing: Array<{ itemId: ItemId; required: number; available: number }> =
      [];
    for (const cost of costs) {
      const available = inventory.getItemCount(cost.itemId);
      if (available < cost.quantity) {
        missing.push({
          itemId: cost.itemId,
          required: cost.quantity,
          available,
        });
      }
    }
    if (missing.length > 0) {
      const summary = missing
        .map(
          (m) =>
            `${getItemDefinition(m.itemId).shortName} (${m.available}/${m.required})`
        )
        .join(', ');
      return {
        ok: false,
        message: `Missing required components: ${summary}`,
        missingItems: missing,
      };
    }
    return { ok: true, message: 'Materials available.' };
  }

  private consumeCostsAtomically(
    inventory: InventorySystem,
    costs: readonly OutpostMaterialCost[]
  ): boolean {
    const removed: OutpostMaterialCost[] = [];
    for (const cost of costs) {
      const ok = inventory.removeItem(cost.itemId, cost.quantity);
      if (!ok) {
        for (const r of removed) {
          inventory.addItem(r.itemId, r.quantity);
        }
        return false;
      }
      removed.push(cost);
    }
    return true;
  }

  private syncSafeZone(): void {
    this.safeZones.registerZone({
      id: OUTPOST_SAFE_ZONE_ID,
      name: `${OUTPOST_STATION_NAME} Life Support`,
      center: {
        x: this.anchor.x,
        y: this.anchor.y + 1.5,
        z: this.anchor.z,
      },
      radius: 10.2,
      verticalRange: 4.5,
      active: this.state.auxiliaryPowerRestored,
      providesRefill: true,
    });
  }

  private emitChange(): void {
    this.callbacks.onStateChanged?.(this.getHudSnapshot());
  }

  private buildGeometrySpec(anchor: Vec3): OutpostBuildingGeometrySpec {
    const cx = anchor.x;
    const by = anchor.y;
    const cz = anchor.z;
    const h = 4.2;
    const t = 0.4; // wall thickness

    const wallColliders: StaticBoxCollider[] = [
      // South exterior wall (left of airlock doorway x ∈ [cx - 9, cx - 1.4])
      {
        minX: cx - 9,
        maxX: cx - 1.4,
        minY: by,
        maxY: by + h,
        minZ: cz + 6.5 - t,
        maxZ: cz + 6.5 + t * 0.5,
      },
      // South exterior wall (right of airlock doorway x ∈ [cx + 1.4, cx + 9])
      {
        minX: cx + 1.4,
        maxX: cx + 9,
        minY: by,
        maxY: by + h,
        minZ: cz + 6.5 - t,
        maxZ: cz + 6.5 + t * 0.5,
      },
      // North exterior wall (Research Lab back wall)
      {
        minX: cx - 9,
        maxX: cx + 9,
        minY: by,
        maxY: by + h,
        minZ: cz - 6.5 - t * 0.5,
        maxZ: cz - 6.5 + t,
      },
      // West exterior wall (Power Room + Sealed Sector B)
      {
        minX: cx - 9 - t * 0.5,
        maxX: cx - 9 + t,
        minY: by,
        maxY: by + h,
        minZ: cz - 6.5,
        maxZ: cz + 6.5,
      },
      // East exterior wall (Comms Room + Lab east wall)
      {
        minX: cx + 9 - t,
        maxX: cx + 9 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz - 6.5,
        maxZ: cz + 6.5,
      },
      // Sector-B bulkhead wall left jamb (north of Power Room, z = cz - 1.5, x ∈ [cx - 9, cx - 8.0])
      {
        minX: cx - 9,
        maxX: cx - 8.0,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5 - t * 0.5,
        maxZ: cz - 1.5 + t * 0.5,
      },
      // Sector-B bulkhead wall right jamb (north of Power Room, z = cz - 1.5, x ∈ [cx - 5.0, cx - 3.6])
      {
        minX: cx - 5.0,
        maxX: cx - 3.6,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5 - t * 0.5,
        maxZ: cz - 1.5 + t * 0.5,
      },
      // Sealed Sector-B east wall (separating Sealed Sector B from Research Lab, x = cx - 3.6, z ∈ [cz - 6.5, cz - 1.5])
      {
        minX: cx - 3.6 - t * 0.5,
        maxX: cx - 3.6 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz - 6.5,
        maxZ: cz - 1.5,
      },
      // Research Lab south partition (left of lab door, x ∈ [cx - 3.6, cx - 1.4])
      {
        minX: cx - 3.6,
        maxX: cx - 1.4,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5 - t * 0.5,
        maxZ: cz - 1.5 + t * 0.5,
      },
      // Research Lab south partition (right of lab door, x ∈ [cx + 1.4, cx + 9])
      {
        minX: cx + 1.4,
        maxX: cx + 9,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5 - t * 0.5,
        maxZ: cz - 1.5 + t * 0.5,
      },
      // Power Room east divider (north stub, x = cx - 3.6, z ∈ [cz - 1.5, cz + 0.6]) — wide 3m open doorway!
      {
        minX: cx - 3.6 - t * 0.5,
        maxX: cx - 3.6 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5,
        maxZ: cz + 0.6,
      },
      // Power Room east divider (south stub, x = cx - 3.6, z ∈ [cz + 3.8, cz + 6.5])
      {
        minX: cx - 3.6 - t * 0.5,
        maxX: cx - 3.6 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz + 3.8,
        maxZ: cz + 6.5,
      },
      // Comms Room west partition (north stub, x = cx + 3.6, z ∈ [cz - 1.5, cz + 1.0])
      {
        minX: cx + 3.6 - t * 0.5,
        maxX: cx + 3.6 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz - 1.5,
        maxZ: cz + 1.0,
      },
      // Comms Room west partition (south stub, x = cx + 3.6, z ∈ [cz + 3.6, cz + 6.5])
      {
        minX: cx + 3.6 - t * 0.5,
        maxX: cx + 3.6 + t * 0.5,
        minY: by,
        maxY: by + h,
        minZ: cz + 3.6,
        maxZ: cz + 6.5,
      },
      // Roof slab
      {
        minX: cx - 9.2,
        maxX: cx + 9.2,
        minY: by + h - 0.1,
        maxY: by + h + 0.55,
        minZ: cz - 6.7,
        maxZ: cz + 6.7,
      },
    ];

    const entranceDoorCollider: StaticBoxCollider = {
      minX: cx - 1.4,
      maxX: cx + 1.4,
      minY: by,
      maxY: by + 3.2,
      minZ: cz + 6.2,
      maxZ: cz + 6.7,
    };

    const labDoorCollider: StaticBoxCollider = {
      minX: cx - 1.4,
      maxX: cx + 1.4,
      minY: by,
      maxY: by + 3.2,
      minZ: cz - 1.7,
      maxZ: cz - 1.3,
    };

    const commsDoorCollider: StaticBoxCollider = {
      minX: cx + 3.4,
      maxX: cx + 3.8,
      minY: by,
      maxY: by + 3.2,
      minZ: cz + 1.0,
      maxZ: cz + 3.6,
    };

    const sectorBDoorCollider: StaticBoxCollider = {
      minX: cx - 8.0,
      maxX: cx - 5.0,
      minY: by,
      maxY: by + 3.4,
      minZ: cz - 1.7,
      maxZ: cz - 1.3,
    };

    const commsArrayCollider: StaticBoxCollider = {
      minX: cx + 11.1,
      maxX: cx + 13.5,
      minY: by,
      maxY: by + 3.8,
      minZ: cz - 2.2,
      maxZ: cz + 0.2,
    };

    const protectionBounds: StaticBoxCollider = {
      minX: cx - 10.5,
      maxX: cx + 14.5,
      minY: by - 2.0,
      maxY: by + 8.5,
      minZ: cz - 8.5,
      maxZ: cz + 8.5,
    };

    return {
      anchor: { ...anchor },
      wallColliders,
      entranceDoorCollider,
      labDoorCollider,
      commsDoorCollider,
      sectorBDoorCollider,
      commsArrayCollider,
      protectionBounds,
    };
  }
}
