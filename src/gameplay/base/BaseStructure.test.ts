import test from 'node:test';
import assert from 'node:assert/strict';
import { StaticBoxCollider } from '../../world/LandingPodProp';
import { InventorySystem } from '../inventory/InventorySystem';
import { ItemId } from '../inventory/ItemTypes';
import { OxygenSystem } from '../survival/OxygenSystem';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import { BaseWorldQuery } from './BasePlacementSystem';
import { BaseStructureManager } from './BaseStructureManager';
import { BaseStructureId } from './BaseTypes';

function createFlatTestWorld(
  options: {
    loadedChunks?: Set<string>;
    protectedColliders?: StaticBoxCollider[];
    solidExtra?: Set<string>;
  } = {}
): BaseWorldQuery {
  return {
    isChunkLoaded: (cx, cz) =>
      options.loadedChunks ? options.loadedChunks.has(`${cx},${cz}`) : true,
    isSolidVoxel: (wx, wy, wz) => {
      if (wy <= 6) return true;
      return options.solidExtra?.has(`${wx},${wy},${wz}`) ?? false;
    },
    getProtectedLandmarkColliders: () => options.protectedColliders ?? [],
  };
}

test('BasePlacementSystem validates placement, consumes exact items on success, and consumes nothing on failure', () => {
  const safeZones = new SafeZoneManager();
  const base = new BaseStructureManager(safeZones);
  const inv = new InventorySystem();
  const podCollider: StaticBoxCollider = {
    minX: -1.15,
    maxX: 2.15,
    minY: 7,
    maxY: 10.4,
    minZ: -9.15,
    maxZ: -5.85,
  };
  const world = createFlatTestWorld({ protectedColliders: [podCollider] });

  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
  inv.addItem(ItemId.REGOLITH_BLOCK, 4);

  // 1. Overlapping player AABB is rejected without consuming resources
  const playerPos = { x: 5.5, y: 7, z: 5.5 };
  const playerOverlap = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 5, y: 7, z: 5 },
    0,
    playerPos,
    inv,
    world
  );
  assert.equal(playerOverlap.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);
  assert.equal(base.getStructureCount(), 0);

  // 2. Overlapping Landing Pod collider is rejected without consuming resources
  const podOverlap = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 0, y: 7, z: -7 },
    0,
    { x: 3, y: 7, z: -7 },
    inv,
    world
  );
  assert.equal(podOverlap.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);

  // 3. Floating placement without terrain support is rejected
  const floating = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 7, y: 9, z: 5 },
    0,
    playerPos,
    inv,
    world
  );
  assert.equal(floating.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);

  // 4. Valid placement succeeds and consumes exact ingredients (1 Alloy + 1 Regolith)
  const okFloor = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 7, y: 7, z: 5 },
    0,
    playerPos,
    inv,
    world
  );
  assert.equal(okFloor.ok, true);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 3);
  assert.equal(inv.getItemCount(ItemId.REGOLITH_BLOCK), 3);
  assert.equal(base.getStructureCount(), 1);

  // 5. Placing on top of already-occupied cell is rejected without consuming resources
  const duplicate = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 7, y: 7, z: 5 },
    0,
    playerPos,
    inv,
    world
  );
  assert.equal(duplicate.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 3);
});

test('BaseStructureManager tracks cross-chunk structures cleanly across chunk unload and reload', () => {
  const safeZones = new SafeZoneManager();
  const base = new BaseStructureManager(safeZones);
  const inv = new InventorySystem();
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 10);
  inv.addItem(ItemId.AETHER_CRYSTAL, 6);
  inv.addItem(ItemId.BASALT_BLOCK, 6);

  const loadedChunks = new Set<string>(['0,0', '1,0']);
  const world = createFlatTestWorld({ loadedChunks });

  // Place a 3x3 Habitat spanning x=15..17 across chunk (0,0) and chunk (1,0)
  const placed = base.placeStructure(
    BaseStructureId.HABITAT_MODULE,
    { x: 15, y: 7, z: 4 },
    0,
    { x: 13.5, y: 7, z: 5 },
    inv,
    world
  );
  assert.equal(placed.ok, true);
  assert.equal(placed.structure?.chunkKeys.length, 2);
  assert.ok(base.getActiveColliders().length > 0);

  // Unload both chunks: structure stays tracked in manager, colliders deactivate
  loadedChunks.clear();
  base.syncLoadedChunks((cx, cz) => loadedChunks.has(`${cx},${cz}`));
  assert.equal(base.getStructureCount(), 1);
  assert.equal(placed.structure?.isChunkActive, false);
  assert.equal(base.getActiveColliders().length, 0);

  // Reload chunk (1,0): structure and colliders restore seamlessly
  loadedChunks.add('1,0');
  base.syncLoadedChunks((cx, cz) => loadedChunks.has(`${cx},${cz}`));
  assert.equal(placed.structure?.isChunkActive, true);
  assert.ok(base.getActiveColliders().length > 0);
});

test('Storage Container enforces capacity and performs atomic transfers without duplicating or deleting items', () => {
  const base = new BaseStructureManager();
  const playerInv = new InventorySystem();
  const world = createFlatTestWorld();

  playerInv.addItem(ItemId.ALLOY_PLATE_BLOCK, 2);
  playerInv.addItem(ItemId.BASALT_BLOCK, 2);
  const placed = base.placeStructure(
    BaseStructureId.STORAGE_CONTAINER,
    { x: 4, y: 7, z: 4 },
    0,
    { x: 2, y: 7, z: 4 },
    playerInv,
    world
  );
  assert.equal(placed.ok, true);
  const containerId = placed.structure!.id;

  // Give player 10 Crystals and transfer to container
  playerInv.addItem(ItemId.AETHER_CRYSTAL, 10);
  const crystalSlot = playerInv.findSlotWithItem(ItemId.AETHER_CRYSTAL);
  const toBox = base.transferPlayerToContainer(playerInv, crystalSlot, containerId);
  assert.equal(toBox.ok, true);
  assert.equal(toBox.movedQuantity, 10);
  assert.equal(playerInv.getItemCount(ItemId.AETHER_CRYSTAL), 0);
  assert.equal(
    base.getContainerInventory(containerId)?.getItemCount(ItemId.AETHER_CRYSTAL),
    10
  );

  // Fill remaining 11 container slots with unstackable tanks (maxStack = 1) to test capacity limit
  const containerInv = base.getContainerInventory(containerId)!;
  for (let i = 0; i < 11; i++) {
    assert.equal(containerInv.addItem(ItemId.IMPROVED_O2_TANK, 1).ok, true);
  }
  assert.equal(base.getContainerUsedSlots(containerId), 12);

  // Trying to transfer a new item type into full container fails atomically without deleting player item
  playerInv.addItem(ItemId.REGOLITH_BLOCK, 5);
  const regSlot = playerInv.findSlotWithItem(ItemId.REGOLITH_BLOCK);
  const overflow = base.transferPlayerToContainer(playerInv, regSlot, containerId);
  assert.equal(overflow.ok, false);
  assert.equal(playerInv.getItemCount(ItemId.REGOLITH_BLOCK), 5);

  // Transfer Crystals back from container slot 0 to player cleanly (total conserved = 10)
  const backToPlayer = base.transferContainerToPlayer(containerId, 0, playerInv);
  assert.equal(backToPlayer.ok, true);
  assert.equal(backToPlayer.movedQuantity, 10);
  assert.equal(playerInv.getItemCount(ItemId.AETHER_CRYSTAL), 10);
  assert.equal(containerInv.getItemCount(ItemId.AETHER_CRYSTAL), 0);
});

test('Solar Generator powers Habitat Module and toggles SafeZoneManager + OxygenSystem behavior', () => {
  const safeZones = new SafeZoneManager();
  const base = new BaseStructureManager(safeZones);
  const oxygen = new OxygenSystem();
  const inv = new InventorySystem();
  const world = createFlatTestWorld();

  // Give exact resources for 1 Habitat + 1 Solar Generator
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 6);
  inv.addItem(ItemId.AETHER_CRYSTAL, 4);
  inv.addItem(ItemId.BASALT_BLOCK, 2);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 1);

  // 1. Construct Habitat Module without Solar -> Unpowered, safe zone INACTIVE, O2 drains!
  const habRes = base.placeStructure(
    BaseStructureId.HABITAT_MODULE,
    { x: 20, y: 7, z: 20 },
    0,
    { x: 18, y: 7, z: 21 },
    inv,
    world
  );
  assert.equal(habRes.ok, true);
  assert.equal(habRes.structure?.isPowered, false);
  assert.equal(base.getPowerState().totalGenerated, 0);
  assert.equal(base.getPowerState().totalDemand, 6);
  assert.equal(base.getPowerState().activeHabitatCount, 0);

  const insideHabitat = { x: 21.5, y: 7, z: 21.5 };
  assert.equal(safeZones.evaluatePosition(insideHabitat).inSafeZone, false);

  oxygen.update(5, false, false);
  const drainedO2 = oxygen.getCurrentOxygen();
  assert.ok(drainedO2 < 100);

  // 2. Construct Solar Generator (+10 W) -> Habitat activates, safe zone ACTIVE, O2 refills!
  const solarRes = base.placeStructure(
    BaseStructureId.SOLAR_GENERATOR,
    { x: 24, y: 7, z: 21 },
    0,
    { x: 22, y: 7, z: 23 },
    inv,
    world
  );
  assert.equal(solarRes.ok, true);
  assert.equal(habRes.structure?.isPowered, true);
  assert.equal(base.getPowerState().totalGenerated, 10);
  assert.equal(base.getPowerState().totalConsumed, 6);
  assert.equal(base.getPowerState().netPower, 4);
  assert.equal(base.getPowerState().activeHabitatCount, 1);

  const safeCheck = safeZones.evaluatePosition(insideHabitat);
  assert.equal(safeCheck.inSafeZone, true);
  assert.equal(safeCheck.providesRefill, true);

  oxygen.update(2, safeCheck.inSafeZone, safeCheck.providesRefill);
  assert.ok(oxygen.getCurrentOxygen() > drainedO2);

  // 3. Removing Solar Generator deactivates Habitat safe zone immediately
  base.removeStructure(solarRes.structure!.id);
  assert.equal(habRes.structure?.isPowered, false);
  assert.equal(base.getPowerState().totalGenerated, 0);
  assert.equal(safeZones.evaluatePosition(insideHabitat).inSafeZone, false);
});

test('Fuel Cell Station balances -4W load alongside Solar Generator (+10W) and Habitat (-6W)', () => {
  const safeZones = new SafeZoneManager();
  const base = new BaseStructureManager(safeZones);
  const inv = new InventorySystem();
  const world = createFlatTestWorld();

  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 10);
  inv.addItem(ItemId.AETHER_CRYSTAL, 6);
  inv.addItem(ItemId.BASALT_BLOCK, 4);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 2);
  inv.addItem(ItemId.POWER_CELL, 1);

  const solarRes = base.placeStructure(
    BaseStructureId.SOLAR_GENERATOR,
    { x: 10, y: 7, z: 10 },
    0,
    { x: 8, y: 7, z: 10 },
    inv,
    world
  );
  assert.equal(solarRes.ok, true);

  const habRes = base.placeStructure(
    BaseStructureId.HABITAT_MODULE,
    { x: 14, y: 7, z: 10 },
    0,
    { x: 12, y: 7, z: 10 },
    inv,
    world
  );
  assert.equal(habRes.ok, true);

  const fuelRes = base.placeStructure(
    BaseStructureId.FUEL_CELL_STATION,
    { x: 11, y: 7, z: 13 },
    0,
    { x: 9, y: 7, z: 13 },
    inv,
    world
  );
  assert.equal(fuelRes.ok, true);
  assert.equal(fuelRes.structure?.isPowered, true);
  assert.ok(base.getActiveColliders().length > 0);

  const power = base.getPowerState();
  assert.equal(power.totalGenerated, 10);
  assert.equal(power.totalDemand, 10);
  assert.equal(power.totalConsumed, 10);
  assert.equal(power.netPower, 0);
  assert.equal(power.activeHabitatCount, 1);
  assert.equal(power.activeFuelStationCount, 1);
  assert.equal(power.totalFuelStationCount, 1);

  // Removing Solar Generator unpowers both Habitat and Fuel Cell Station
  base.removeStructure(solarRes.structure!.id);
  const afterDrop = base.getPowerState();
  assert.equal(afterDrop.activeFuelStationCount, 0);
  assert.equal(afterDrop.totalFuelStationCount, 1);
  assert.equal(fuelRes.structure?.isPowered, false);
});

