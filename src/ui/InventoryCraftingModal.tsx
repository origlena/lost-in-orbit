import { useState } from 'react';
import { Hammer, Shield, SplitSquareHorizontal, X } from 'lucide-react';
import { InventoryHudState, SurvivalHudState } from '../engine/types';
import { CRAFTING_RECIPES } from '../gameplay/crafting/RecipeRegistry';
import { CraftingCategory } from '../gameplay/crafting/CraftingTypes';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { EquipmentSlot } from '../gameplay/inventory/ItemTypes';
import { ItemIcon } from './ItemIcon';

interface InventoryCraftingModalProps {
  inventory: InventoryHudState;
  survival: SurvivalHudState;
  onClose: () => void;
  onTransferSlot: (fromIndex: number, toIndex: number) => void;
  onSplitSlot: (fromIndex: number) => void;
  onUseSlot: (slotIndex: number) => void;
  onUnequipSlot: (slot: EquipmentSlot) => void;
  onCraftRecipe: (recipeId: string) => { ok: boolean; message: string };
}

const CATEGORIES: Array<{ id: 'all' | CraftingCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: CraftingCategory.SURVIVAL, label: 'Survival' },
  { id: CraftingCategory.UTILITY, label: 'Utility' },
  { id: CraftingCategory.EQUIPMENT, label: 'Equipment' },
];

export function InventoryCraftingModal({
  inventory,
  survival,
  onClose,
  onTransferSlot,
  onSplitSlot,
  onUseSlot,
  onUnequipSlot,
  onCraftRecipe,
}: InventoryCraftingModalProps) {
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [category, setCategory] = useState<'all' | CraftingCategory>('all');
  const [craftStatus, setCraftStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const hotbarSlots = inventory.slots.slice(0, inventory.hotbarSize);
  const backpackSlots = inventory.slots.slice(inventory.hotbarSize);
  const selectedSlotData =
    activeSlot !== null ? inventory.slots[activeSlot] ?? null : null;
  const selectedDef = selectedSlotData?.itemId
    ? getItemDefinition(selectedSlotData.itemId)
    : null;

  const filteredRecipes =
    category === 'all'
      ? CRAFTING_RECIPES
      : CRAFTING_RECIPES.filter((r) => r.category === category);

  const handleSlotClick = (slotIndex: number, shiftKey: boolean) => {
    const clicked = inventory.slots[slotIndex];
    if (shiftKey && clicked && clicked.itemId && clicked.quantity >= 2) {
      onSplitSlot(slotIndex);
      setActiveSlot(null);
      return;
    }

    if (activeSlot === null) {
      if (clicked && clicked.itemId) {
        setActiveSlot(slotIndex);
      }
      return;
    }

    if (activeSlot === slotIndex) {
      setActiveSlot(null);
      return;
    }

    onTransferSlot(activeSlot, slotIndex);
    setActiveSlot(null);
  };

  const handleCraft = (recipeId: string) => {
    const res = onCraftRecipe(recipeId);
    setCraftStatus(res);
  };

  const tankId = inventory.equipment[EquipmentSlot.OXYGEN_TANK];
  const suitModId = inventory.equipment[EquipmentSlot.SUIT_MOD];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-modal-heading"
      data-testid="inventory-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#050814]/80 p-3 sm:p-5"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="hud-panel w-full max-w-5xl max-h-[90vh] rounded-sm flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-700/60 bg-[#070d1e]/95">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            <h2
              id="inventory-modal-heading"
              className="font-display text-sm sm:text-lg font-bold tracking-[0.08em] uppercase text-slate-50"
            >
              Cargo & Fabrication
            </h2>
            <span
              data-testid="workstation-status"
              className={`font-mono-hud text-[10px] sm:text-[11px] px-2 py-0.5 rounded-sm border whitespace-nowrap ${
                survival.nearWorkstation
                  ? 'text-sky-300 border-sky-400/40 bg-sky-950/50'
                  : 'text-amber-300 border-amber-400/35 bg-amber-950/40'
              }`}
            >
              {survival.nearWorkstation
                ? 'Pod Workstation Linked'
                : 'Field Mode · Return to Pod'}
            </span>
          </div>

          <button
            type="button"
            aria-label="Close inventory"
            onClick={onClose}
            className="hud-button h-8 px-2.5 rounded-sm flex items-center gap-1.5 text-xs font-mono-hud cursor-pointer shrink-0 ml-auto"
          >
            <span>Close</span>
            <span className="hidden sm:inline text-slate-400">[E / Esc]</span>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Two-column body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-700/50 overflow-y-auto">
          {/* Left column: Suit Equipment + Backpack + Hotbar */}
          <div className="lg:col-span-6 p-4 flex flex-col gap-4">
            {/* Suit Equipment */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-semibold tracking-[0.1em] uppercase text-slate-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  Suit Equipment
                </span>
                <span className="font-mono-hud text-[11px] text-slate-400">
                  Max HP {survival.maxHealth} · Max O₂ {survival.maxOxygen}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-sm bg-[#091126]/90 border border-slate-700/60 p-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-sm bg-[#0c1630] border border-slate-700/60 flex items-center justify-center shrink-0">
                      {tankId ? (
                        <ItemIcon itemId={tankId} size={24} />
                      ) : (
                        <span className="text-[10px] font-mono-hud text-slate-500">
                          O₂
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-hud uppercase text-slate-400">
                        Oxygen Tank
                      </div>
                      <div
                        data-testid="equipped-o2-tank"
                        className="text-xs font-medium text-slate-100 truncate"
                      >
                        {tankId ? getItemDefinition(tankId).shortName : 'None'}
                      </div>
                    </div>
                  </div>
                  {tankId && (
                    <button
                      type="button"
                      onClick={() => onUnequipSlot(EquipmentSlot.OXYGEN_TANK)}
                      className="text-[10px] font-mono-hud text-slate-400 hover:text-amber-300 cursor-pointer px-1.5 py-0.5 rounded-sm border border-slate-700/60"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="rounded-sm bg-[#091126]/90 border border-slate-700/60 p-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-sm bg-[#0c1630] border border-slate-700/60 flex items-center justify-center shrink-0">
                      {suitModId ? (
                        <ItemIcon itemId={suitModId} size={24} />
                      ) : (
                        <span className="text-[10px] font-mono-hud text-slate-500">
                          MOD
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-hud uppercase text-slate-400">
                        Suit Module
                      </div>
                      <div
                        data-testid="equipped-suit-mod"
                        className="text-xs font-medium text-slate-100 truncate"
                      >
                        {suitModId
                          ? getItemDefinition(suitModId).shortName
                          : 'Empty'}
                      </div>
                    </div>
                  </div>
                  {suitModId && (
                    <button
                      type="button"
                      onClick={() => onUnequipSlot(EquipmentSlot.SUIT_MOD)}
                      className="text-[10px] font-mono-hud text-slate-400 hover:text-amber-300 cursor-pointer px-1.5 py-0.5 rounded-sm border border-slate-700/60"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Backpack Grid (18 slots) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-semibold tracking-[0.1em] uppercase text-slate-300">
                  Backpack Storage
                </span>
                <span className="font-mono-hud text-[11px] text-slate-400">
                  {activeSlot !== null
                    ? 'Click destination slot to move or merge'
                    : 'Click slot to move · Shift-click to split'}
                </span>
              </div>

              <div
                data-testid="backpack-grid"
                className="grid grid-cols-6 gap-1.5"
              >
                {backpackSlots.map((slot) => {
                  const def = slot.itemId ? getItemDefinition(slot.itemId) : null;
                  const isPicked = activeSlot === slot.index;
                  return (
                    <button
                      key={slot.index}
                      type="button"
                      aria-label={
                        def
                          ? `Backpack slot ${slot.index - inventory.hotbarSize + 1}: ${def.name} x${slot.quantity}`
                          : `Backpack slot ${slot.index - inventory.hotbarSize + 1}: Empty`
                      }
                      onClick={(e) => handleSlotClick(slot.index, e.shiftKey)}
                      className={`relative h-14 rounded-sm flex items-center justify-center cursor-pointer transition-colors ${
                        isPicked
                          ? 'bg-[#1a2c52] border-2 border-[#f59e0b]'
                          : 'bg-[#091024]/90 border border-slate-700/60 hover:border-slate-400/70'
                      }`}
                    >
                      {slot.itemId && <ItemIcon itemId={slot.itemId} size={28} />}
                      {slot.quantity > 0 && (
                        <span className="absolute bottom-0.5 right-1 font-mono-hud text-[11px] font-bold text-slate-100 hud-text-shadow">
                          {slot.quantity}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hotbar Row (6 slots) */}
            <div className="flex flex-col gap-1.5">
              <span className="font-display text-xs font-semibold tracking-[0.1em] uppercase text-slate-300">
                Active Hotbar (Keys 1–6)
              </span>
              <div
                data-testid="modal-hotbar-grid"
                className="grid grid-cols-6 gap-1.5"
              >
                {hotbarSlots.map((slot, idx) => {
                  const def = slot.itemId ? getItemDefinition(slot.itemId) : null;
                  const isPicked = activeSlot === slot.index;
                  const isCurrentHotbar = idx === inventory.selectedSlot;
                  return (
                    <button
                      key={slot.index}
                      type="button"
                      aria-label={
                        def
                          ? `Hotbar slot ${idx + 1}: ${def.name} x${slot.quantity}`
                          : `Hotbar slot ${idx + 1}: Empty`
                      }
                      onClick={(e) => handleSlotClick(slot.index, e.shiftKey)}
                      className={`relative h-14 rounded-sm flex items-center justify-center cursor-pointer transition-colors ${
                        isPicked
                          ? 'bg-[#1a2c52] border-2 border-[#f59e0b]'
                          : isCurrentHotbar
                            ? 'bg-[#13203d] border border-amber-400/70'
                            : 'bg-[#091024]/90 border border-slate-700/60 hover:border-slate-400/70'
                      }`}
                    >
                      <span className="absolute top-0.5 left-1 font-mono-hud text-[10px] text-slate-400">
                        {idx + 1}
                      </span>
                      {slot.itemId && <ItemIcon itemId={slot.itemId} size={28} />}
                      {slot.quantity > 0 && (
                        <span className="absolute bottom-0.5 right-1 font-mono-hud text-[11px] font-bold text-slate-100 hud-text-shadow">
                          {slot.quantity}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Slot Inspector & Actions */}
            <div className="rounded-sm bg-[#080f22]/95 border border-sky-400/30 p-3 min-h-[82px] flex items-center justify-between gap-3">
              {selectedDef && selectedSlotData ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-sm bg-[#0d1730] border border-sky-400/40 flex items-center justify-center shrink-0">
                      <ItemIcon itemId={selectedDef.id} size={28} />
                    </div>
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="text-xs font-semibold text-slate-100 flex items-center gap-2 flex-wrap">
                        <span className="truncate font-display uppercase tracking-wide">
                          {selectedDef.name}
                        </span>
                        <span className="font-mono-hud text-[11px] text-amber-300">
                          ×{selectedSlotData.quantity}/{selectedDef.maxStack}
                        </span>
                        <span className="px-1.5 py-0.2 rounded-[2px] bg-slate-900 border border-slate-700 font-mono-hud text-[9px] uppercase text-sky-300">
                          {selectedDef.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300/90 leading-snug line-clamp-2">
                        {selectedDef.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(selectedDef.consumable || selectedDef.equipment) && (
                      <button
                        type="button"
                        onClick={() => {
                          onUseSlot(selectedSlotData.index);
                          setActiveSlot(null);
                        }}
                        className="h-8 px-3 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-[11px] uppercase tracking-wider cursor-pointer"
                      >
                        {selectedDef.equipment ? 'Equip' : 'Use'}
                      </button>
                    )}
                    {selectedSlotData.quantity >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          onSplitSlot(selectedSlotData.index);
                          setActiveSlot(null);
                        }}
                        className="hud-button h-8 px-2.5 rounded-sm text-[11px] font-mono-hud flex items-center gap-1 cursor-pointer"
                        title="Split stack in half"
                      >
                        <SplitSquareHorizontal
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                        <span>Split</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400 font-mono-hud">
                  Select any cargo slot to inspect item specifications, transfer stacks, split quantities, equip modules, or consume supplies.
                </div>
              )}
            </div>
          </div>

          {/* Right column: Crafting Recipes */}
          <div className="lg:col-span-6 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-display text-xs font-semibold tracking-[0.1em] uppercase text-slate-300 flex items-center gap-1.5">
                <Hammer className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
                Fabrication Recipes
              </span>

              <div className="flex items-center gap-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-sm font-mono-hud text-[11px] cursor-pointer transition-colors ${
                      category === cat.id
                        ? 'bg-[#f59e0b] text-[#050814] font-semibold'
                        : 'bg-[#0a1226] text-slate-300 border border-slate-700/60 hover:border-slate-500'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {craftStatus && (
              <div
                data-testid="crafting-feedback"
                className={`px-3 py-1.5 rounded-sm font-mono-hud text-xs border ${
                  craftStatus.ok
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/50 border-red-500/40 text-red-200'
                }`}
              >
                {craftStatus.message}
              </div>
            )}

            <div
              data-testid="recipe-list"
              className="flex flex-col gap-2 max-h-[476px] overflow-y-auto pr-1"
            >
              {filteredRecipes.map((recipe) => {
                const outDef = getItemDefinition(recipe.output.itemId);
                const missingStation =
                  recipe.requiresWorkstation && !survival.nearWorkstation;
                const hasAllIngredients = recipe.ingredients.every(
                  (ing) => (inventory.itemCounts[ing.itemId] ?? 0) >= ing.quantity
                );
                const canCraft = !missingStation && hasAllIngredients;

                return (
                  <div
                    key={recipe.id}
                    data-testid={`recipe-${recipe.id}`}
                    className={`rounded-sm p-2.5 flex flex-col gap-2 border transition-colors ${
                      canCraft
                        ? 'bg-[#0b152e]/95 border-amber-400/50'
                        : 'bg-[#080e20]/85 border-slate-700/55'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-sm flex items-center justify-center shrink-0 border ${
                            canCraft
                              ? 'bg-[#122246] border-amber-400/50'
                              : 'bg-[#0c162e] border-slate-700/60'
                          }`}
                        >
                          <ItemIcon itemId={recipe.output.itemId} size={26} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-100">
                              {recipe.name}
                            </span>
                            <span className="font-mono-hud text-[11px] text-amber-300 font-semibold">
                              ×{recipe.output.quantity}
                            </span>
                            {recipe.requiresWorkstation ? (
                              <span
                                className={`font-mono-hud text-[10px] px-1.5 py-0.5 rounded-sm border ${
                                  survival.nearWorkstation
                                    ? 'bg-sky-950/70 text-sky-300 border-sky-500/40'
                                    : 'bg-amber-950/70 text-amber-300 border-amber-500/45'
                                }`}
                              >
                                {survival.nearWorkstation
                                  ? 'Pod Station Ready'
                                  : 'Requires Pod Station'}
                              </span>
                            ) : (
                              <span className="font-mono-hud text-[10px] px-1.5 py-0.5 rounded-sm bg-slate-900/80 text-slate-300 border border-slate-700/60">
                                Field Craft
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-300/85 leading-snug">
                            {recipe.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Craft ${outDef.name}`}
                        onClick={() => handleCraft(recipe.id)}
                        className={`h-8 px-3.5 rounded-sm font-display font-bold text-[11px] uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${
                          canCraft
                            ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814]'
                            : 'bg-slate-800/80 text-slate-400 border border-slate-700/70 hover:border-slate-500'
                        }`}
                      >
                        {canCraft
                          ? 'Craft'
                          : missingStation
                            ? 'At Pod'
                            : 'Craft'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-slate-800/80">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {recipe.ingredients.map((ing) => {
                          const ingDef = getItemDefinition(ing.itemId);
                          const owned = inventory.itemCounts[ing.itemId] ?? 0;
                          const enough = owned >= ing.quantity;
                          return (
                            <span
                              key={ing.itemId}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm font-mono-hud text-[11px] border ${
                                enough
                                  ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
                                  : 'bg-slate-900/75 border-slate-700/60 text-slate-300'
                              }`}
                            >
                              <ItemIcon itemId={ing.itemId} size={14} />
                              <span>{ingDef.shortName}</span>
                              <span
                                className={
                                  enough ? 'text-emerald-300 font-bold' : 'text-red-300'
                                }
                              >
                                {owned}/{ing.quantity}
                              </span>
                            </span>
                          );
                        })}
                      </div>

                      <span
                        className={`font-mono-hud text-[10px] uppercase tracking-wider ${
                          canCraft
                            ? 'text-emerald-300'
                            : missingStation
                              ? 'text-amber-300'
                              : 'text-slate-500'
                        }`}
                      >
                        {canCraft
                          ? 'Ready to Fabricate'
                          : missingStation
                            ? 'Out of Station Range'
                            : 'Insufficient Materials'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
