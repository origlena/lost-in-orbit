import assert from 'node:assert/strict';
import test from 'node:test';
import { InventorySystem } from '../inventory/InventorySystem';
import { ItemId } from '../inventory/ItemTypes';
import { CraftingStationManager } from './CraftingStation';
import { CraftingSystem } from './CraftingSystem';

test('CraftingSystem crafts valid recipes atomically and consumes exact ingredients', () => {
  const inv = new InventorySystem({ hotbarSize: 6, backpackSize: 6 });
  const crafting = new CraftingSystem();

  inv.addItem(ItemId.BASALT_BLOCK, 2);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 1);

  const result = crafting.craft('craft_alloy_plate', inv, false);
  assert.equal(result.ok, true);
  assert.equal(result.outputItemId, ItemId.ALLOY_PLATE_BLOCK);
  assert.equal(result.outputQuantity, 2);
  assert.equal(inv.getItemCount(ItemId.BASALT_BLOCK), 0);
  assert.equal(inv.getItemCount(ItemId.CRATER_DUST_BLOCK), 0);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 2);
});

test('CraftingSystem enforces workstation proximity and rejects unknown or short-resource recipes without mutating inventory', () => {
  const inv = new InventorySystem({ hotbarSize: 6, backpackSize: 6 });
  const crafting = new CraftingSystem();
  const stations = new CraftingStationManager();

  stations.registerStation({
    id: 'pod',
    name: 'Landing Pod Fabricator',
    position: { x: 0.5, y: 7, z: -6 },
    interactionRadius: 8,
    active: true,
  });

  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 3);
  inv.addItem(ItemId.AETHER_CRYSTAL, 3);
  inv.addItem(ItemId.OBSIDIAN_BLOCK, 1);

  // Far from workstation -> equipment craft rejected without consuming resources
  assert.equal(stations.isNearWorkstation({ x: 40, y: 7, z: 40 }), false);
  const farRes = crafting.craft(
    'craft_improved_o2_tank',
    inv,
    stations.isNearWorkstation({ x: 40, y: 7, z: 40 })
  );
  assert.equal(farRes.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 3);

  // Unknown recipe rejected
  assert.equal(crafting.craft('does_not_exist', inv, true).ok, false);

  // Near workstation -> equipment craft succeeds
  assert.equal(stations.isNearWorkstation({ x: 1, y: 7, z: -4 }), true);
  const nearRes = crafting.craft('craft_improved_o2_tank', inv, true);
  assert.equal(nearRes.ok, true);
  assert.equal(inv.getItemCount(ItemId.IMPROVED_O2_TANK), 1);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 0);
  assert.equal(inv.getItemCount(ItemId.AETHER_CRYSTAL), 0);
  assert.equal(inv.getItemCount(ItemId.OBSIDIAN_BLOCK), 0);
});

test('CraftingSystem prevents item loss when inventory is full and ingredients remain partially stacked', () => {
  // Only 2 slots total:
  // Slot 0: 5 Aether Crystals, Slot 1: 5 Crater Dust
  // Crafting O2 Canister consumes 2 Crystals + 1 Dust -> BOTH stacks remain non-empty (3 & 4),
  // leaving ZERO empty slots for the output O2 Canister!
  const inv = new InventorySystem({ hotbarSize: 2, backpackSize: 0 });
  const crafting = new CraftingSystem();

  inv.addItem(ItemId.AETHER_CRYSTAL, 5);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 5);

  const blocked = crafting.craft('craft_o2_canister', inv, true);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason ?? '', /full/i);
  // Ingredients MUST remain completely untouched!
  assert.equal(inv.getItemCount(ItemId.AETHER_CRYSTAL), 5);
  assert.equal(inv.getItemCount(ItemId.CRATER_DUST_BLOCK), 5);
  assert.equal(inv.getItemCount(ItemId.OXYGEN_CANISTER), 0);

  // Conversely, if ingredients are exact (2 Crystals + 1 Dust), consuming them frees a slot so crafting succeeds!
  const inv2 = new InventorySystem({ hotbarSize: 2, backpackSize: 0 });
  inv2.addItem(ItemId.AETHER_CRYSTAL, 2);
  inv2.addItem(ItemId.CRATER_DUST_BLOCK, 1);
  const exactRes = crafting.craft('craft_o2_canister', inv2, true);
  assert.equal(exactRes.ok, true);
  assert.equal(inv2.getItemCount(ItemId.OXYGEN_CANISTER), 1);
});
