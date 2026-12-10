import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameStateStore } from '../engine/GameStateStore';
import { GameState } from '../engine/types';
import { BaseWorldQuery } from './base/BasePlacementSystem';
import { BaseStructureManager } from './base/BaseStructureManager';
import { BaseStructureId } from './base/BaseTypes';
import { ItemId } from './inventory/ItemTypes';
import { evaluateObjectives } from './progression/ObjectiveTracker';
import { ShipInteractionManager } from './ship/ShipInteractionManager';
import { ShipRepairSystem } from './ship/ShipRepairSystem';
import { ShipSystemId } from './ship/ShipTypes';
import { SurvivalCoordinator } from './survival/SurvivalCoordinator';

function createFlatBaseWorld(): BaseWorldQuery {
  return {
    isChunkLoaded: () => true,
    isSolidVoxel: (_x, y, _z) => y <= 6,
    getProtectedLandmarkColliders: () => [
      { minX: -1, maxX: 2, minY: 7, maxY: 10, minZ: -9, maxZ: -6 },
      { minX: 7, maxX: 14, minY: 7, maxY: 11, minZ: -21, maxZ: -14 },
    ],
  };
}

describe('Phase 3 Integration — Spacecraft, Base, Crafting, Oxygen, Objectives, Store', () => {
  it('completes end-to-end Phase 3 progression from crafting -> 3-stage spacecraft repair -> solar + habitat -> storage', () => {
    const survival = new SurvivalCoordinator();
    const podPos = { x: 0.5, y: 7, z: -7.5 };
    const shipPos = { x: 10.5, y: 7, z: -17.5 };
    survival.registerLandingPodSupport(podPos);
    survival.applyStarterLoadout();

    const shipRepair = new ShipRepairSystem(survival.safeZones);
    const shipInteraction = new ShipInteractionManager();
    shipRepair.registerSpacecraftLocation(shipPos);
    shipInteraction.setShipAnchor(shipPos);

    const base = new BaseStructureManager(survival.safeZones);
    const world = createFlatBaseWorld();

    // Add real mineable resources (Basalt, Crystal, Crater Dust, Alloy) to player cargo
    survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
    survival.inventory.addItem(ItemId.BASALT_BLOCK, 16);
    survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 16);
    survival.inventory.addItem(ItemId.CRATER_DUST_BLOCK, 6);
    survival.inventory.addItem(ItemId.REGOLITH_BLOCK, 6);

    // 1. Craft Phase 3 components using real CraftingSystem recipes at Landing Pod Workstation
    const powerCellCraft = survival.craftRecipe('craft_power_cell', podPos);
    assert.equal(powerCellCraft.ok, true);
    assert.equal(survival.inventory.getItemCount(ItemId.POWER_CELL), 1);

    const filterCraft = survival.craftRecipe('craft_life_support_filter', podPos);
    assert.equal(filterCraft.ok, true);
    assert.equal(survival.inventory.getItemCount(ItemId.LIFE_SUPPORT_FILTER), 1);

    // 2. Move to spacecraft (outside Pod's 10.5m safe zone) -> oxygen drains before Life Support repair
    const atShip = { x: 10.5, y: 7, z: -14.8 };
    const prox = shipInteraction.evaluateProximity(atShip);
    assert.equal(prox.inRange, true);

    const beforeO2 = survival.oxygen.getCurrentOxygen();
    survival.update(4.0, atShip);
    assert.equal(survival.getLastSafeZoneState().inSafeZone, false);
    assert.ok(survival.oxygen.getCurrentOxygen() < beforeO2);

    // 3. Complete all 3 repair stages in order
    assert.equal(
      shipRepair.attemptRepair(ShipSystemId.HULL_INTEGRITY, survival.inventory, prox.inRange).ok,
      true
    );
    assert.equal(shipRepair.state.getVisualState().airlockOpen, true);

    assert.equal(
      shipRepair.attemptRepair(ShipSystemId.POWER_CORE, survival.inventory, prox.inRange).ok,
      true
    );
    assert.equal(shipRepair.state.getVisualState().powerRestored, true);

    assert.equal(
      shipRepair.attemptRepair(ShipSystemId.LIFE_SUPPORT, survival.inventory, prox.inRange).ok,
      true
    );
    assert.equal(shipRepair.state.getVisualState().lifeSupportActive, true);

    // 4. Spacecraft now acts as an independent breathable safe zone refilling oxygen!
    const depletedO2 = survival.oxygen.getCurrentOxygen();
    survival.update(2.0, atShip);
    assert.equal(survival.getLastSafeZoneState().inSafeZone, true);
    assert.equal(survival.getLastSafeZoneState().zone?.name, 'Spacecraft Life Support');
    assert.ok(survival.oxygen.getCurrentOxygen() > depletedO2);

    // Landing Pod safe zone remains completely unaffected
    survival.update(0.1, podPos);
    assert.equal(survival.getLastSafeZoneState().zone?.name, 'Landing Pod Life Support');

    // 5. Build a functional outpost far from Pod & Spacecraft (x = 24, z = 12)
    const builderPos = { x: 24, y: 7, z: 12 };
    const storageRes = base.placeStructure(
      BaseStructureId.STORAGE_CONTAINER,
      { x: 26, y: 7, z: 12 },
      0,
      builderPos,
      survival.inventory,
      world
    );
    assert.equal(storageRes.ok, true);

    // Atomic transfer into Storage Container and back
    const basaltSlot = survival.inventory
      .getAllSlots()
      .find((s) => s.itemId === ItemId.BASALT_BLOCK);
    assert.ok(basaltSlot);
    const basaltBefore = survival.inventory.getItemCount(ItemId.BASALT_BLOCK);
    const toBox = base.transferPlayerToContainer(
      survival.inventory,
      basaltSlot.index,
      storageRes.structure!.id
    );
    assert.equal(toBox.ok, true);
    assert.equal(
      survival.inventory.getItemCount(ItemId.BASALT_BLOCK) + toBox.movedQuantity,
      basaltBefore
    );

    const fromBox = base.transferContainerToPlayer(
      storageRes.structure!.id,
      0,
      survival.inventory
    );
    assert.equal(fromBox.ok, true);
    assert.equal(
      survival.inventory.getItemCount(ItemId.BASALT_BLOCK),
      basaltBefore
    );

    // Place Habitat Module -> unpowered until Solar Generator is built
    const habRes = base.placeStructure(
      BaseStructureId.HABITAT_MODULE,
      { x: 28, y: 7, z: 11 },
      0,
      builderPos,
      survival.inventory,
      world
    );
    assert.equal(habRes.ok, true);
    assert.equal(habRes.structure?.isPowered, false);

    const insideHab = { x: 29.5, y: 7, z: 12.5 };
    survival.update(2.0, insideHab);
    assert.equal(survival.getLastSafeZoneState().inSafeZone, false);

    // Place Solar Generator (+10 W) -> powers Habitat (-6 W) -> Habitat safe zone activates!
    const solarRes = base.placeStructure(
      BaseStructureId.SOLAR_GENERATOR,
      { x: 26, y: 7, z: 14 },
      0,
      builderPos,
      survival.inventory,
      world
    );
    assert.equal(solarRes.ok, true);
    assert.equal(habRes.structure?.isPowered, true);

    survival.update(1.5, insideHab);
    assert.equal(survival.getLastSafeZoneState().inSafeZone, true);
    assert.equal(
      survival.getLastSafeZoneState().zone?.name,
      'Habitat Module Life Support'
    );

    // 6. ObjectiveTracker reflects 100% live completion across all 7 milestones
    const objectives = evaluateObjectives({
      hasMinedOrCraftedComponents: true,
      shipState: shipRepair.state,
      baseStructureCount: base.getStructureCount(),
      powerState: base.getPowerState(),
      itemCounts: {},
    });
    assert.equal(objectives.allCompleted, true);
    assert.equal(objectives.completedCount, objectives.totalCount);
  });

  it('diffs Phase 3 HUD updates in GameStateStore to avoid redundant React re-renders', () => {
    const store = new GameStateStore({ gameState: GameState.PLAYING });
    let notifications = 0;
    store.subscribe(() => {
      notifications++;
    });

    const baseSnap = {
      buildMode: true,
      selectedStructureId: BaseStructureId.SOLAR_GENERATOR,
      rotationQuarterTurns: 1,
      canPlacePreview: true,
      previewReason: null,
      structureCount: 2,
      power: {
        totalGenerated: 10,
        totalConsumed: 6,
        totalDemand: 6,
        netPower: 4,
        generatorCount: 1,
        activeHabitatCount: 1,
        totalHabitatCount: 1,
      },
    };

    store.setBaseState(baseSnap);
    assert.equal(notifications, 1);
    store.setBaseState({ ...baseSnap, power: { ...baseSnap.power } });
    assert.equal(notifications, 1, 'identical base state should not re-emit');

    store.setInteractionPrompt({
      kind: 'ship',
      label: 'Inspect Spacecraft',
      targetId: 'damaged-spacecraft',
      distance: 4.2,
    });
    assert.equal(notifications, 2);
    store.setInteractionPrompt({
      kind: 'ship',
      label: 'Inspect Spacecraft',
      targetId: 'damaged-spacecraft',
      distance: 4.25,
    });
    assert.equal(notifications, 2, 'sub-threshold prompt distance delta should not re-emit');
  });
});
