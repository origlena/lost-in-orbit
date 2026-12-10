import {
  DoorOpen,
  Fuel,
  Home,
  LayoutGrid,
  Package,
  RotateCw,
  Square,
  Sun,
  X,
} from 'lucide-react';
import { InventoryHudState } from '../engine/types';
import { BASE_STRUCTURE_DEFINITIONS } from '../gameplay/base/BaseRegistry';
import { BaseHudState, BaseStructureId } from '../gameplay/base/BaseTypes';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';

interface BaseBuildBarProps {
  base: BaseHudState;
  inventory: InventoryHudState;
  touchControlsActive: boolean;
  onSelectStructure: (id: BaseStructureId) => void;
  onRotate: () => void;
  onPlace: () => void;
  onExit: () => void;
}

function StructureIcon({ id }: { id: BaseStructureId }) {
  switch (id) {
    case BaseStructureId.BASE_FLOOR:
      return <LayoutGrid className="w-4 h-4" aria-hidden="true" />;
    case BaseStructureId.BASE_WALL:
      return <Square className="w-4 h-4" aria-hidden="true" />;
    case BaseStructureId.BASE_DOORWAY:
      return <DoorOpen className="w-4 h-4" aria-hidden="true" />;
    case BaseStructureId.STORAGE_CONTAINER:
      return <Package className="w-4 h-4" aria-hidden="true" />;
    case BaseStructureId.SOLAR_GENERATOR:
      return <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />;
    case BaseStructureId.HABITAT_MODULE:
      return <Home className="w-4 h-4 text-sky-300" aria-hidden="true" />;
    case BaseStructureId.FUEL_CELL_STATION:
      return <Fuel className="w-4 h-4 text-emerald-300" aria-hidden="true" />;
  }
}

export function BaseBuildBar({
  base,
  inventory,
  touchControlsActive,
  onSelectStructure,
  onRotate,
  onPlace,
  onExit,
}: BaseBuildBarProps) {
  const selectedDef =
    BASE_STRUCTURE_DEFINITIONS.find((d) => d.id === base.selectedStructureId) ??
    BASE_STRUCTURE_DEFINITIONS[0];

  const angleDeg = base.rotationQuarterTurns * 90;

  return (
    <div
      data-testid="base-build-bar"
      className="pointer-events-auto flex flex-col items-center gap-1.5 max-w-[96vw] touch-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Selected structure cost + validation status row */}
      <div className="hud-panel rounded-sm px-2 sm:px-2.5 py-1 sm:py-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] max-w-[96vw]">
        <span className="font-display font-bold tracking-[0.08em] uppercase text-[#f59e0b]">
          {selectedDef.name}
        </span>

        <span className="font-mono-hud text-slate-300 flex items-center gap-1.5">
          {selectedDef.ingredients.map((ing) => {
            const itemDef = getItemDefinition(ing.itemId);
            const owned = inventory.itemCounts[ing.itemId] ?? 0;
            const ok = owned >= ing.quantity;
            return (
              <span
                key={ing.itemId}
                className={ok ? 'text-emerald-300' : 'text-red-300'}
              >
                {ing.quantity} {itemDef.shortName}
              </span>
            );
          })}
        </span>

        {selectedDef.powerProduced > 0 && (
          <span className="font-mono-hud text-amber-300">
            +{selectedDef.powerProduced}W
          </span>
        )}
        {selectedDef.powerConsumed > 0 && (
          <span className="font-mono-hud text-sky-300">
            {selectedDef.safeZoneRadius > 0
              ? `-${selectedDef.powerConsumed}W · ${selectedDef.safeZoneRadius}m O₂`
              : `-${selectedDef.powerConsumed}W · Propellant Grid`}
          </span>
        )}

        <span
          data-testid="build-preview-status"
          className={`font-mono-hud font-semibold ${
            base.canPlacePreview ? 'text-emerald-300' : 'text-red-300'
          }`}
        >
          {base.canPlacePreview
            ? `Ready (${angleDeg}°)`
            : base.previewReason ?? 'Cannot place'}
        </span>

        {touchControlsActive && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="build-exit-btn"
            aria-label="Exit Build Mode"
            onClick={(e) => {
              e.currentTarget.blur();
              onExit();
            }}
            className="ml-0.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[2px] bg-slate-800/90 border border-slate-600/80 text-slate-200 font-mono-hud text-[9px] uppercase cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>Exit</span>
          </button>
        )}
      </div>

      {/* Structure Selector Buttons + Desktop Rotate / Place / Exit */}
      <div className="hud-panel rounded-sm p-1 sm:p-1.5 flex items-center gap-1 sm:gap-1.5 max-w-[96vw] overflow-x-auto">
        {BASE_STRUCTURE_DEFINITIONS.map((def, idx) => {
          const selected = def.id === base.selectedStructureId;
          const affordable = def.ingredients.every(
            (ing) => (inventory.itemCounts[ing.itemId] ?? 0) >= ing.quantity
          );
          return (
            <button
              key={def.id}
              type="button"
              tabIndex={-1}
              data-testid={`build-select-${def.id}`}
              aria-pressed={selected}
              title={`${idx + 1}. ${def.name} — ${def.description}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectStructure(def.id);
              }}
              className={`relative h-11 sm:h-12 px-1.5 sm:px-2.5 rounded-sm flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0 ${
                selected
                  ? 'bg-[#1a2847] border-2 border-[#f59e0b] text-slate-100'
                  : affordable
                    ? 'bg-[#090f20]/90 border border-slate-700/70 text-slate-200 hover:border-slate-400/70'
                    : 'bg-[#090f20]/70 border border-slate-800/80 text-slate-500 hover:border-slate-600/70'
              }`}
            >
              <span className="absolute top-0.5 left-1 font-mono-hud text-[8px] sm:text-[9px] text-slate-400">
                {idx + 1}
              </span>
              <StructureIcon id={def.id} />
              <span className="font-display text-[8px] sm:text-[10px] font-semibold tracking-[0.04em] sm:tracking-[0.06em] uppercase leading-none">
                {def.shortName}
              </span>
            </button>
          );
        })}

        {!touchControlsActive && (
          <>
            <div className="w-px h-8 bg-slate-700/70 mx-0.5 shrink-0" />

            <button
              type="button"
              tabIndex={-1}
              data-testid="build-rotate-btn"
              title="Rotate Structure (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRotate();
              }}
              className="hud-button h-11 sm:h-12 px-2.5 rounded-sm flex flex-col items-center justify-center gap-0.5 cursor-pointer shrink-0"
            >
              <RotateCw className="w-4 h-4 text-sky-300" aria-hidden="true" />
              <span className="font-mono-hud text-[9px] uppercase">Rot [R]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="build-place-btn"
              title="Place Structure (RMB)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPlace();
              }}
              className={`h-11 sm:h-12 px-2.5 rounded-sm font-display text-[10px] font-bold tracking-[0.08em] uppercase cursor-pointer shrink-0 transition-colors ${
                base.canPlacePreview
                  ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                  : 'bg-slate-800/90 text-slate-400 border border-slate-700'
              }`}
            >
              Place
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="build-exit-btn"
              title="Exit Build Mode (B / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onExit();
              }}
              className="hud-button h-11 sm:h-12 px-2 rounded-sm flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Exit Build Mode"
            >
              <X className="w-4 h-4 text-slate-200" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
