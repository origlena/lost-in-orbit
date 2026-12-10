import test from 'node:test';
import assert from 'node:assert/strict';
import { InventorySystem } from '../inventory/InventorySystem';
import { ItemId } from '../inventory/ItemTypes';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import { ShipInteractionManager } from './ShipInteractionManager';
import { SPACECRAFT_SAFE_ZONE_ID } from './ShipRegistry';
import { ShipRepairSystem } from './ShipRepairSystem';
import { ShipSystemId } from './ShipTypes';

test('ShipRepairSystem initializes all systems damaged/locked and keeps spacecraft safe zone inactive', () => {
  const safeZones = new SafeZoneManager();
  // Register existing Landing Pod safe zone independently
  safeZones.registerZone({
    id: 'landing-pod-life-support',
    name: 'Landing Pod Life Support',
    center: { x: 0.5, y: 7, z: -7.5 },
    radius: 10.5,
    verticalRange: 8,
    active: true,
    providesRefill: true,
  });

  const ship = new ShipRepairSystem(safeZones);
  ship.registerSpacecraftLocation({ x: -10.5, y: 7, z: -18.5 });

  assert.equal(ship.state.getStatus(ShipSystemId.HULL_INTEGRITY), 'damaged');
  assert.equal(ship.state.getStatus(ShipSystemId.POWER_CORE), 'locked');
  assert.equal(ship.state.getStatus(ShipSystemId.LIFE_SUPPORT), 'locked');
  assert.equal(ship.state.getRepairedCount(), 0);

  const visual = ship.state.getVisualState();
  assert.equal(visual.hullRepaired, false);
  assert.equal(visual.airlockOpen, false);
  assert.equal(visual.powerRestored, false);
  assert.equal(visual.lifeSupportActive, false);

  // Standing inside spacecraft before Life Support repair is NOT breathable
  const atShip = safeZones.evaluatePosition({ x: -10.5, y: 7, z: -18.5 });
  assert.equal(atShip.inSafeZone, false);
  // Landing Pod safe zone remains untouched and breathable
  const atPod = safeZones.evaluatePosition({ x: 0.5, y: 7, z: -7.5 });
  assert.equal(atPod.inSafeZone, true);
});

test('ShipRepairSystem enforces proximity, prerequisites, atomic consumption, and rejects duplicate repair', () => {
  const safeZones = new SafeZoneManager();
  const ship = new ShipRepairSystem(safeZones);
  ship.registerSpacecraftLocation({ x: -10.5, y: 7, z: -18.5 });
  const inv = new InventorySystem();

  let visualEvents = 0;
  ship.onRepairCompleted(() => {
    visualEvents++;
  });

  // 1. Insufficient resources fails without mutating inventory or visuals
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
  inv.addItem(ItemId.BASALT_BLOCK, 2); // needs 4
  const shortRes = ship.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true);
  assert.equal(shortRes.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);
  assert.equal(inv.getItemCount(ItemId.BASALT_BLOCK), 2);
  assert.equal(ship.state.getVisualState().hullRepaired, false);
  assert.equal(visualEvents, 0);

  // 2. Out-of-range repair fails even with sufficient materials
  inv.addItem(ItemId.BASALT_BLOCK, 2); // now 4 total
  const farRes = ship.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, false);
  assert.equal(farRes.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);
  assert.equal(visualEvents, 0);

  // 3. Attempting Power Core before Hull fails prerequisite check
  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.AETHER_CRYSTAL, 5);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4); // now 8
  const lockedPower = ship.attemptRepair(ShipSystemId.POWER_CORE, inv, true);
  assert.equal(lockedPower.ok, false);
  assert.equal(inv.getItemCount(ItemId.POWER_CELL), 1);

  // 4. Valid Hull repair succeeds, consumes exact ingredients, opens airlock, and unlocks Power Core
  const hullOk = ship.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true);
  assert.equal(hullOk.ok, true);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 4);
  assert.equal(inv.getItemCount(ItemId.BASALT_BLOCK), 0);
  assert.equal(ship.state.getVisualState().hullRepaired, true);
  assert.equal(ship.state.getVisualState().airlockOpen, true);
  assert.equal(ship.state.getStatus(ShipSystemId.POWER_CORE), 'damaged');
  assert.equal(visualEvents, 1);

  // 5. Repeated Hull repair is rejected without consuming any resources
  inv.addItem(ItemId.BASALT_BLOCK, 4);
  const repeatHull = ship.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true);
  assert.equal(repeatHull.ok, false);
  assert.equal(inv.getItemCount(ItemId.BASALT_BLOCK), 4);
  assert.equal(visualEvents, 1);

  // 6. Valid Power Core repair activates power and unlocks Life Support
  const powerOk = ship.attemptRepair(ShipSystemId.POWER_CORE, inv, true);
  assert.equal(powerOk.ok, true);
  assert.equal(inv.getItemCount(ItemId.POWER_CELL), 0);
  assert.equal(inv.getItemCount(ItemId.AETHER_CRYSTAL), 2);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 2);
  assert.equal(ship.state.getVisualState().powerRestored, true);
  assert.equal(ship.state.getStatus(ShipSystemId.LIFE_SUPPORT), 'damaged');

  // Safe zone still inactive prior to Life Support repair
  assert.equal(
    safeZones.evaluatePosition({ x: -10.5, y: 7, z: -18.5 }).inSafeZone,
    false
  );

  // 7. Valid Life Support repair activates independent spacecraft breathable safe zone
  inv.addItem(ItemId.LIFE_SUPPORT_FILTER, 1);
  const lifeOk = ship.attemptRepair(ShipSystemId.LIFE_SUPPORT, inv, true);
  assert.equal(lifeOk.ok, true);
  assert.equal(ship.state.isFullyRepaired(), true);
  assert.equal(ship.state.getVisualState().lifeSupportActive, true);
  assert.equal(inv.getItemCount(ItemId.LIFE_SUPPORT_FILTER), 0);
  assert.equal(inv.getItemCount(ItemId.AETHER_CRYSTAL), 0);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 0);

  const afterLife = safeZones.evaluatePosition({ x: -10.5, y: 7, z: -18.5 });
  assert.equal(afterLife.inSafeZone, true);
  assert.equal(afterLife.providesRefill, true);
  assert.equal(afterLife.zone?.id, SPACECRAFT_SAFE_ZONE_ID);
});

test('ShipInteractionManager gates interaction strictly by spacecraft proximity', () => {
  const interaction = new ShipInteractionManager(6.8);
  interaction.setShipAnchor({ x: -10.5, y: 7, z: -18.5 });

  assert.equal(
    interaction.evaluateProximity({ x: -10.5, y: 7, z: -14.0 }).inRange,
    true
  );
  assert.equal(
    interaction.evaluateProximity({ x: 0.5, y: 7, z: 1.5 }).inRange,
    false
  );
});
