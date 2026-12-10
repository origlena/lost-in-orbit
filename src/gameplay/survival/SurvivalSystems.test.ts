import assert from 'node:assert/strict';
import test from 'node:test';
import { ItemId } from '../inventory/ItemTypes';
import { HealthSystem } from './HealthSystem';
import { OxygenSystem } from './OxygenSystem';
import { SafeZoneManager } from './SafeZoneManager';
import { SurvivalCoordinator } from './SurvivalCoordinator';

test('HealthSystem clamps boundaries, triggers death once at 0, and supports recoverable revive', () => {
  const health = new HealthSystem(100);
  let deathCount = 0;
  health.onDeath(() => deathCount++);

  assert.equal(health.applyDamage(-10, 'environmental_hazard'), 0);
  assert.equal(health.applyDamage(35, 'environmental_hazard'), 35);
  assert.equal(health.getCurrentHealth(), 65);

  // Heal clamps cleanly at maxHealth
  assert.equal(health.heal(100), 35);
  assert.equal(health.getCurrentHealth(), 100);

  // Overkill clamps at 0 and triggers death exactly once
  assert.equal(health.applyDamage(250, 'oxygen_depletion'), 100);
  assert.equal(health.getCurrentHealth(), 0);
  assert.equal(health.isDead(), true);
  assert.equal(deathCount, 1);
  assert.equal(health.applyDamage(10, 'oxygen_depletion'), 0);
  assert.equal(deathCount, 1);

  // Revive restores health cleanly
  health.revive(1);
  assert.equal(health.isDead(), false);
  assert.equal(health.getCurrentHealth(), 100);
});

test('SafeZoneManager detects breathable envelope independently and OxygenSystem drains/refills/suffocates accurately', () => {
  const safeZones = new SafeZoneManager();
  safeZones.registerZone({
    id: 'pod-safe-zone',
    name: 'Landing Pod Life Support',
    center: { x: 0.5, y: 7, z: -7.5 },
    radius: 10.5,
    verticalRange: 8,
    active: true,
    providesRefill: true,
  });

  // Inside breathable safe zone
  const inside = safeZones.evaluatePosition({ x: 0.5, y: 7, z: 1.5 });
  assert.equal(inside.inSafeZone, true);
  assert.equal(inside.providesRefill, true);

  // Outside breathable safe zone
  const outside = safeZones.evaluatePosition({ x: 25, y: 7, z: 15 });
  assert.equal(outside.inSafeZone, false);

  const oxygen = new OxygenSystem({
    baseMaxOxygen: 100,
    oxygenConsumptionRate: 1.0,
    oxygenRefillRate: 20.0,
    suffocationDamage: 5,
    suffocationIntervalSec: 2.0,
  });

  // Inside safe zone: oxygen does not decrease
  oxygen.update(10, true, true);
  assert.equal(oxygen.getCurrentOxygen(), 100);

  // Outside safe zone: drains 1/sec
  oxygen.update(30, false, false);
  assert.equal(Math.round(oxygen.getCurrentOxygen()), 70);

  // Pause freeze check: dt = 0 leaves oxygen unchanged
  oxygen.update(0, false, false);
  assert.equal(Math.round(oxygen.getCurrentOxygen()), 70);

  // Return to safe zone: refills at 20/sec -> +20 in 1s -> 90
  oxygen.update(1, true, true);
  assert.equal(Math.round(oxygen.getCurrentOxygen()), 90);

  // Drain to zero -> emits depleted and then suffocation ticks every 2s
  let depletedEvents = 0;
  let totalSuffocationDamage = 0;
  oxygen.onDepleted(() => depletedEvents++);
  oxygen.onSuffocationTick((tick) => {
    totalSuffocationDamage += tick.damage;
  });

  oxygen.update(90, false, false);
  assert.equal(oxygen.getCurrentOxygen(), 0);
  assert.equal(depletedEvents, 1);

  oxygen.update(4.1, false, false);
  assert.equal(totalSuffocationDamage, 10); // 2 ticks * 5 damage
});

test('SurvivalCoordinator supports O2 canisters, Med-Gel, equipment stat upgrades, and oxygen-depletion death recovery', () => {
  const survival = new SurvivalCoordinator();
  survival.registerLandingPodSupport({ x: 0.5, y: 7, z: -7.5 });

  // Equip Improved O2 Tank -> max oxygen rises 100 -> 160
  survival.inventory.addItem(ItemId.IMPROVED_O2_TANK, 1);
  const tankSlot = survival.inventory.findSlotWithItem(ItemId.IMPROVED_O2_TANK);
  assert.equal(survival.equipFromInventorySlot(tankSlot).ok, true);
  assert.equal(survival.oxygen.getMaxOxygen(), 160);
  // Previous Standard O2 Tank is swapped safely back into inventory
  assert.equal(survival.inventory.getItemCount(ItemId.STANDARD_O2_TANK), 1);

  // Equip Reinforced Suit Seal -> max health 125 and 0.75x O2 consumption
  survival.inventory.addItem(ItemId.REINFORCED_SUIT_SEAL, 1);
  const sealSlot = survival.inventory.findSlotWithItem(
    ItemId.REINFORCED_SUIT_SEAL
  );
  assert.equal(survival.equipFromInventorySlot(sealSlot).ok, true);
  assert.equal(survival.health.getMaxHealth(), 125);
  assert.equal(survival.oxygen.getEffectiveConsumptionRate(), 0.75);

  // Walk outside safe zone and drain oxygen
  const farPos = { x: 40, y: 7, z: 40 };
  survival.update(40, farPos); // 40s * 0.75/s = 30 O2 consumed (100 -> 70)
  assert.equal(Math.round(survival.oxygen.getCurrentOxygen()), 70);

  // Consume starter Emergency O2 Canister -> +40 O2 (70 -> 110) and canister count drops 1 -> 0
  const canisterSlot = survival.inventory.findSlotWithItem(
    ItemId.OXYGEN_CANISTER
  );
  const useO2 = survival.useConsumableFromSlot(canisterSlot);
  assert.equal(useO2.ok, true);
  assert.equal(Math.round(survival.oxygen.getCurrentOxygen()), 110);
  assert.equal(survival.inventory.getItemCount(ItemId.OXYGEN_CANISTER), 0);

  // Drain remaining oxygen + suffocate to death
  survival.update(200, farPos); // hits 0 O2
  for (let i = 0; i < 60 && !survival.health.isDead(); i++) {
    survival.update(2.0, farPos);
  }
  assert.equal(survival.health.isDead(), true);

  // Emergency Pod Recovery revives player with full HP & O2 without clearing inventory
  const regolithBefore = survival.inventory.getItemCount(ItemId.REGOLITH_BLOCK);
  survival.recoverPlayerAtPod();
  assert.equal(survival.health.isDead(), false);
  assert.equal(survival.health.getCurrentHealth(), 125);
  assert.equal(survival.oxygen.getCurrentOxygen(), 160);
  assert.equal(
    survival.inventory.getItemCount(ItemId.REGOLITH_BLOCK),
    regolithBefore
  );
});
