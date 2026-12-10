import assert from 'node:assert/strict';
import test from 'node:test';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { InventorySystem } from './InventorySystem';
import { ItemId } from './ItemTypes';
import { ResourceDropResolver } from './ResourceDropResolver';

test('Inventory adds, stacks across slots up to maxStack, and removes cleanly', () => {
  const inv = new InventorySystem({ hotbarSize: 6, backpackSize: 4 });
  assert.equal(inv.totalSlots, 10);

  // Add 70 regolith (maxStack = 64 -> splits into 64 + 6)
  const addRes = inv.addItem(ItemId.REGOLITH_BLOCK, 70);
  assert.equal(addRes.ok, true);
  assert.equal(addRes.added, 70);
  assert.equal(inv.getItemCount(ItemId.REGOLITH_BLOCK), 70);
  assert.equal(inv.getSlot(0)?.quantity, 64);
  assert.equal(inv.getSlot(1)?.quantity, 6);

  // Remove 10 -> consumes from later slot first, leaving 60
  const remRes = inv.removeItem(ItemId.REGOLITH_BLOCK, 10);
  assert.equal(remRes.ok, true);
  assert.equal(inv.getItemCount(ItemId.REGOLITH_BLOCK), 60);
  assert.equal(inv.getSlot(0)?.quantity, 60);
  assert.equal(inv.getSlot(1)?.itemId, null);
});

test('Inventory enforces capacity limits and rejects invalid quantities without mutation', () => {
  const inv = new InventorySystem({ hotbarSize: 2, backpackSize: 0 });
  assert.equal(inv.addItem(ItemId.OXYGEN_CANISTER, 0).ok, false);
  assert.equal(inv.addItem(ItemId.OXYGEN_CANISTER, -3).ok, false);
  assert.equal(inv.addItem(ItemId.OXYGEN_CANISTER, 1.5).ok, false);
  assert.equal(inv.removeItem(ItemId.OXYGEN_CANISTER, -1).ok, false);
  assert.equal(inv.removeItem(ItemId.OXYGEN_CANISTER, 0).ok, false);

  // Fill both slots to maxStack (16 each = 32)
  assert.equal(inv.addItem(ItemId.OXYGEN_CANISTER, 32).ok, true);
  assert.equal(inv.getCapacityFor(ItemId.OXYGEN_CANISTER), 0);

  let fullEvents = 0;
  inv.events.onInventoryFull(() => fullEvents++);

  // Atomic add fails cleanly without duplicating or silently discarding
  const overflow = inv.addItem(ItemId.OXYGEN_CANISTER, 1);
  assert.equal(overflow.ok, false);
  assert.equal(overflow.added, 0);
  assert.equal(overflow.remainder, 1);
  assert.equal(inv.getItemCount(ItemId.OXYGEN_CANISTER), 32);
  assert.equal(fullEvents, 1);
});

test('Inventory supports slot transfer, merging, splitting, and serialization roundtrip', () => {
  const inv = new InventorySystem({ hotbarSize: 6, backpackSize: 6 });
  inv.addItem(ItemId.BASALT_BLOCK, 10);
  inv.addItem(ItemId.AETHER_CRYSTAL, 4);

  // Split 10 basalt -> 5 in slot 0, 5 in first empty slot (slot 2)
  assert.equal(inv.splitSlot(0).ok, true);
  assert.equal(inv.getSlot(0)?.quantity, 5);
  assert.equal(inv.getSlot(2)?.quantity, 5);
  assert.equal(inv.getItemCount(ItemId.BASALT_BLOCK), 10);

  // Merge slot 2 back into slot 0
  assert.equal(inv.transferSlot(2, 0).ok, true);
  assert.equal(inv.getSlot(0)?.quantity, 10);
  assert.equal(inv.getSlot(2)?.itemId, null);

  // Swap slot 0 and slot 1
  assert.equal(inv.transferSlot(0, 1).ok, true);
  assert.equal(inv.getSlot(0)?.itemId, ItemId.AETHER_CRYSTAL);
  assert.equal(inv.getSlot(1)?.itemId, ItemId.BASALT_BLOCK);

  // Serialize and deserialize into a fresh inventory
  const saved = inv.serialize();
  const restored = new InventorySystem({ hotbarSize: 6, backpackSize: 6 });
  assert.equal(restored.deserialize(saved), true);
  assert.equal(restored.getItemCount(ItemId.BASALT_BLOCK), 10);
  assert.equal(restored.getItemCount(ItemId.AETHER_CRYSTAL), 4);
  assert.equal(restored.getSlot(0)?.itemId, ItemId.AETHER_CRYSTAL);
});

test('ResourceDropResolver maps real blocks to drops and handles full inventory cleanly', () => {
  const resolver = new ResourceDropResolver();
  const inv = new InventorySystem({ hotbarSize: 1, backpackSize: 0 });

  assert.equal(resolver.resolveDrop(VoxelBlockType.AIR), null);
  assert.equal(
    resolver.resolveDrop(VoxelBlockType.CRYSTAL_ORE)?.itemId,
    ItemId.AETHER_CRYSTAL
  );

  // Fill single slot with 16 O2 canisters -> crystal drop cannot fit
  inv.addItem(ItemId.OXYGEN_CANISTER, 16);
  assert.equal(resolver.canCollectBlock(VoxelBlockType.CRYSTAL_ORE, inv), false);

  const res = resolver.collectFromMinedEvent(
    {
      blockType: VoxelBlockType.CRYSTAL_ORE,
      blockName: 'Aether Crystal Vein',
      worldPosition: { x: 2, y: 6, z: -3 },
      chunkCoordinate: { x: 0, z: -1 },
      timestamp: Date.now(),
    },
    inv
  );
  assert.equal(res.collected, false);
  assert.equal(res.inventoryFull, true);
  assert.equal(inv.getItemCount(ItemId.AETHER_CRYSTAL), 0);
});
