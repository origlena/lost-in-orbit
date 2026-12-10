import { Vec3 } from '../../engine/types';
import { ChunkStreamer, VoxelActionResult } from '../../world/ChunkStreamer';
import { VoxelTargetHit } from '../../world/VoxelRaycast';
import { CraftingStationManager } from '../crafting/CraftingStation';
import { CraftingSystem } from '../crafting/CraftingSystem';
import { CraftResult } from '../crafting/CraftingTypes';
import {
  getItemDefinition,
  getItemIdForBlockType,
} from '../inventory/ItemRegistry';
import { InventorySystem } from '../inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import {
  ResourceCollectionResult,
  ResourceDropResolver,
} from '../inventory/ResourceDropResolver';
import { EquipmentSystem, EquipResult } from './EquipmentSystem';
import { HealthSystem } from './HealthSystem';
import { OxygenSystem } from './OxygenSystem';
import { SafeZoneManager, SafeZoneQueryResult } from './SafeZoneManager';
import { DEFAULT_SURVIVAL_CONFIG, SurvivalBalanceConfig } from './SurvivalConfig';

export interface SurvivalActionOutcome {
  ok: boolean;
  kind: 'mine' | 'place' | 'pick' | 'craft' | 'survival' | 'error';
  message: string;
  playSound?: 'mine' | 'mineCrystal' | 'place' | 'select' | 'craft' | 'consume' | 'error';
  deployedLightPos?: Vec3;
}

/**
 * Pure gameplay coordinator connecting Inventory, ResourceDropResolver, CraftingSystem,
 * CraftingStationManager, EquipmentSystem, HealthSystem, OxygenSystem, SafeZoneManager,
 * and ChunkStreamer without any Three.js or React coupling.
 */
export class SurvivalCoordinator {
  public readonly config: SurvivalBalanceConfig;
  public readonly inventory: InventorySystem;
  public readonly dropResolver: ResourceDropResolver;
  public readonly crafting: CraftingSystem;
  public readonly stations: CraftingStationManager;
  public readonly equipment: EquipmentSystem;
  public readonly health: HealthSystem;
  public readonly oxygen: OxygenSystem;
  public readonly safeZones: SafeZoneManager;

  private lastSafeZoneState: SafeZoneQueryResult = {
    inSafeZone: true,
    providesRefill: true,
    zone: null,
    distanceToNearest: 0,
  };
  private lastNearWorkstation = true;
  private lastCollectionResult: ResourceCollectionResult | null = null;

  constructor(config: Partial<SurvivalBalanceConfig> = {}) {
    this.config = { ...DEFAULT_SURVIVAL_CONFIG, ...config };
    this.inventory = new InventorySystem();
    this.dropResolver = new ResourceDropResolver();
    this.crafting = new CraftingSystem();
    this.stations = new CraftingStationManager();
    this.equipment = new EquipmentSystem(this.config);
    this.health = new HealthSystem(this.config.baseMaxHealth);
    this.oxygen = new OxygenSystem(this.config);
    this.safeZones = new SafeZoneManager();

    // Wire oxygen zero-depletion suffocation ticks directly into HealthSystem
    this.oxygen.onSuffocationTick((tick) => {
      if (!this.health.isDead()) {
        this.health.applyDamage(tick.damage, 'oxygen_depletion');
      }
    });

    // Wire equipment changes directly into OxygenSystem and HealthSystem limits
    this.equipment.onChange((_snap, stats) => {
      this.oxygen.setMaxOxygen(stats.maxOxygen);
      this.oxygen.setConsumptionMultiplier(stats.oxygenConsumptionMultiplier);
      this.health.setMaxHealth(stats.maxHealth, true);
    });

    this.applyStarterLoadout();
  }

  /**
   * Registers the Landing Pod's breathable safe zone and external crafting workstation.
   */
  public registerLandingPodSupport(podPos: Vec3): void {
    this.safeZones.registerZone({
      id: 'landing-pod-life-support',
      name: 'Landing Pod Life Support',
      center: { x: podPos.x, y: podPos.y, z: podPos.z },
      radius: this.config.landingPodSafeZoneRadius,
      verticalRange: 8,
      active: true,
      providesRefill: true,
    });

    this.stations.registerStation({
      id: 'landing-pod-workstation',
      name: 'Landing Pod Fabricator',
      position: { x: podPos.x, y: podPos.y, z: podPos.z + 1.5 },
      interactionRadius: this.config.landingPodWorkstationRadius,
      active: true,
    });
  }

  /**
   * Seeds the initial astronaut survival loadout and resets vitals cleanly.
   */
  public applyStarterLoadout(): void {
    this.inventory.clear();
    this.equipment.resetDefault();

    const stats = this.equipment.computeStats();
    this.health.setMaxHealth(stats.maxHealth, false);
    this.health.revive(1);
    this.oxygen.setMaxOxygen(stats.maxOxygen);
    this.oxygen.setConsumptionMultiplier(stats.oxygenConsumptionMultiplier);
    this.oxygen.resetFull();

    // Practical starter gear: enough blocks to build immediately + 1 emergency O2 canister
    this.inventory.addItem(ItemId.REGOLITH_BLOCK, 8, false);
    this.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 4, false);
    this.inventory.addItem(ItemId.OXYGEN_CANISTER, 1, false);
    this.inventory.selectHotbarSlot(0);
  }

  /**
   * Connects this coordinator to a WorldEventBus so every mined block resolves its resource drop.
   */
  public bindWorldEvents(streamer: ChunkStreamer): () => void {
    return streamer.events.onBlockMined((event) => {
      this.lastCollectionResult = this.dropResolver.collectFromMinedEvent(
        event,
        this.inventory
      );
    });
  }

  public getLastSafeZoneState(): SafeZoneQueryResult {
    return this.lastSafeZoneState;
  }

  public isNearWorkstation(): boolean {
    return this.lastNearWorkstation;
  }

  /**
   * Steps survival simulation during active PLAYING ticks.
   */
  public update(dt: number, playerPos: Vec3): void {
    if (this.health.isDead()) return;
    this.lastSafeZoneState = this.safeZones.evaluatePosition(playerPos);
    this.lastNearWorkstation = this.stations.isNearWorkstation(playerPos);
    this.oxygen.update(
      dt,
      this.lastSafeZoneState.inSafeZone,
      this.lastSafeZoneState.providesRefill
    );
  }

  /**
   * Mines targeted voxel via ChunkStreamer only if inventory can accept its drop (never silently deletes drops).
   */
  public mineTargetedBlock(
    target: VoxelTargetHit | null,
    playerPos: Vec3,
    executeMine: (target: VoxelTargetHit | null, pos: Vec3) => VoxelActionResult
  ): SurvivalActionOutcome | null {
    if (!target) return null;

    if (!this.dropResolver.canCollectBlock(target.blockType, this.inventory)) {
      return {
        ok: false,
        kind: 'error',
        message: 'Inventory full — cannot collect resource',
        playSound: 'error',
      };
    }

    this.lastCollectionResult = null;
    const res = executeMine(target, playerPos);
    if (!res.ok || res.blockType === undefined) {
      return {
        ok: false,
        kind: 'error',
        message: res.reason ?? 'Cannot mine block',
        playSound: 'error',
      };
    }

    const collected = this.lastCollectionResult as ResourceCollectionResult | null;
    if (collected && collected.inventoryFull) {
      return {
        ok: false,
        kind: 'error',
        message: 'Inventory full — resource could not fit',
        playSound: 'error',
      };
    }

    const itemName = collected?.itemName ?? 'Resource';
    const qty = collected?.quantity ?? 1;
    return {
      ok: true,
      kind: 'mine',
      message: `+${qty} ${itemName}`,
      playSound:
        collected?.itemId === ItemId.AETHER_CRYSTAL ? 'mineCrystal' : 'mine',
    };
  }

  /**
   * Executes right-click action for the currently selected hotbar slot:
   * - Consumables restore oxygen/health and consume 1 item.
   * - Equipment items equip immediately from hotbar.
   * - Portable Light deploys a field beacon on the targeted surface and consumes 1 item.
   * - Placeable blocks validate & place in the voxel world and consume exactly 1 matching item on success.
   */
  public useOrPlaceSelectedHotbar(
    target: VoxelTargetHit | null,
    playerPos: Vec3,
    executePlace: (
      target: VoxelTargetHit | null,
      blockType: number,
      pos: Vec3
    ) => VoxelActionResult
  ): SurvivalActionOutcome {
    const slotIndex = this.inventory.getSelectedHotbarSlot();
    const slot = this.inventory.getSelectedSlot();
    if (!slot.itemId || slot.quantity < 1) {
      return {
        ok: false,
        kind: 'error',
        message: 'Selected hotbar slot is empty',
        playSound: 'error',
      };
    }

    const def = getItemDefinition(slot.itemId);

    // 1. Consumable items (O2 Canister, Med-Gel)
    if (def.consumable) {
      return this.useConsumableFromSlot(slotIndex);
    }

    // 2. Suit equipment items
    if (def.equipment) {
      const eq = this.equipFromInventorySlot(slotIndex);
      return {
        ok: eq.ok,
        kind: eq.ok ? 'survival' : 'error',
        message: eq.ok ? `Equipped ${def.name}` : (eq.reason ?? 'Cannot equip'),
        playSound: eq.ok ? 'craft' : 'error',
      };
    }

    // 3. Deployable Portable Light Beacon
    if (def.deployableLight) {
      if (!target) {
        return {
          ok: false,
          kind: 'error',
          message: 'Aim at a surface to deploy Light Beacon',
          playSound: 'error',
        };
      }
      const removed = this.inventory.removeFromSlot(slotIndex, 1);
      if (!removed.ok) {
        return {
          ok: false,
          kind: 'error',
          message: removed.reason ?? 'No Light Beacon available',
          playSound: 'error',
        };
      }
      return {
        ok: true,
        kind: 'place',
        message: `Deployed ${def.name}`,
        playSound: 'place',
        deployedLightPos: {
          x: target.placePos.x + 0.5,
          y: target.placePos.y,
          z: target.placePos.z + 0.5,
        },
      };
    }

    // 4. Inventory-backed voxel block placement
    if (def.placeableBlock === undefined) {
      return {
        ok: false,
        kind: 'error',
        message: `${def.name} cannot be placed`,
        playSound: 'error',
      };
    }

    if (!target) {
      return {
        ok: false,
        kind: 'error',
        message: 'No surface targeted',
        playSound: 'error',
      };
    }

    // Place in world first; only consume inventory item if placement succeeds
    const placeRes = executePlace(target, def.placeableBlock, playerPos);
    if (!placeRes.ok) {
      return {
        ok: false,
        kind: 'error',
        message: placeRes.reason ?? 'Cannot place block',
        playSound: 'error',
      };
    }

    const removed = this.inventory.removeFromSlot(slotIndex, 1);
    if (!removed.ok) {
      return {
        ok: false,
        kind: 'error',
        message: 'Inventory desync prevented',
        playSound: 'error',
      };
    }

    return {
      ok: true,
      kind: 'place',
      message: `Placed ${def.name}`,
      playSound: 'place',
    };
  }

  /**
   * Consumes a survival item (Emergency O2 Canister / Med-Gel) from any inventory slot.
   */
  public useConsumableFromSlot(slotIndex: number): SurvivalActionOutcome {
    const slot = this.inventory.getSlot(slotIndex);
    if (!slot || !slot.itemId || slot.quantity < 1) {
      return {
        ok: false,
        kind: 'error',
        message: 'No item to use',
        playSound: 'error',
      };
    }

    const def = getItemDefinition(slot.itemId);
    if (!def.consumable) {
      return {
        ok: false,
        kind: 'error',
        message: `${def.name} is not consumable`,
        playSound: 'error',
      };
    }

    if (def.consumable.restoreOxygen) {
      if (this.oxygen.getCurrentOxygen() >= this.oxygen.getMaxOxygen() - 1.0) {
        return {
          ok: false,
          kind: 'error',
          message: 'Oxygen tank is already full',
          playSound: 'error',
        };
      }
      const removed = this.inventory.removeFromSlot(slotIndex, 1);
      if (!removed.ok) {
        return {
          ok: false,
          kind: 'error',
          message: 'No O₂ canister available',
          playSound: 'error',
        };
      }
      const restored = Math.max(
        1,
        Math.round(this.oxygen.refill(def.consumable.restoreOxygen))
      );
      return {
        ok: true,
        kind: 'survival',
        message: `Refilled +${restored} O₂`,
        playSound: 'consume',
      };
    }

    if (def.consumable.restoreHealth) {
      if (
        this.health.isDead() ||
        this.health.getCurrentHealth() >= this.health.getMaxHealth() - 1.0
      ) {
        return {
          ok: false,
          kind: 'error',
          message: 'Suit health is already full',
          playSound: 'error',
        };
      }
      const removed = this.inventory.removeFromSlot(slotIndex, 1);
      if (!removed.ok) {
        return {
          ok: false,
          kind: 'error',
          message: 'No Med-Gel available',
          playSound: 'error',
        };
      }
      const restored = Math.max(
        1,
        Math.round(this.health.heal(def.consumable.restoreHealth))
      );
      return {
        ok: true,
        kind: 'survival',
        message: `Restored +${restored} HP`,
        playSound: 'consume',
      };
    }

    return {
      ok: false,
      kind: 'error',
      message: 'Item has no effect',
      playSound: 'error',
    };
  }

  public pickTargetedBlock(target: VoxelTargetHit | null): SurvivalActionOutcome | null {
    if (!target) return null;
    const itemId = getItemIdForBlockType(target.blockType);
    if (!itemId) return null;
    const def = getItemDefinition(itemId);
    const slot = this.inventory.selectOrEquipHotbarItem(itemId);
    if (slot === null) {
      return {
        ok: false,
        kind: 'error',
        message: `No ${def.name} in inventory`,
        playSound: 'error',
      };
    }
    return {
      ok: true,
      kind: 'pick',
      message: `Selected ${def.name}`,
      playSound: 'select',
    };
  }

  public craftRecipe(recipeId: string, playerPos: Vec3): CraftResult {
    const nearStation = this.stations.isNearWorkstation(playerPos);
    this.lastNearWorkstation = nearStation;
    return this.crafting.craft(recipeId, this.inventory, nearStation);
  }

  public equipFromInventorySlot(slotIndex: number): EquipResult {
    return this.equipment.equipFromInventorySlot(slotIndex, this.inventory);
  }

  public unequipSlot(slot: EquipmentSlot): EquipResult {
    return this.equipment.unequipSlot(slot, this.inventory);
  }

  /**
   * Recoverable emergency pod revival: restores health & oxygen without wiping world or inventory.
   */
  public recoverPlayerAtPod(): void {
    this.health.revive(1);
    this.oxygen.resetFull();
  }
}
