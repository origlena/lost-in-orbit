import { ArrowLeftRight, Package, X } from 'lucide-react';
import { InventoryHudState } from '../engine/types';
import { StorageHudState } from '../gameplay/base/BaseTypes';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { ItemIcon } from './ItemIcon';

interface StorageContainerModalProps {
  storage: StorageHudState;
  inventory: InventoryHudState;
  onClose: () => void;
  onTransferToStorage: (playerSlotIndex: number) => void;
  onTransferToPlayer: (containerSlotIndex: number) => void;
}

export function StorageContainerModal({
  storage,
  inventory,
  onClose,
  onTransferToStorage,
  onTransferToPlayer,
}: StorageContainerModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Storage Container"
      data-testid="storage-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/80 p-3 sm:p-5 select-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-3xl max-h-[88vh] rounded-sm flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-700/70 bg-[#080e1f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Package className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-slate-100 truncate">
                {storage.containerName}
              </h2>
              <p className="font-mono-hud text-[11px] text-slate-400">
                Capacity:{' '}
                <span
                  data-testid="storage-capacity"
                  className="text-sky-300 font-semibold"
                >
                  {storage.usedSlots} / {storage.capacity} slots
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close storage container"
            data-testid="storage-modal-close"
            onClick={onClose}
            className="hud-button h-9 px-3 rounded-sm flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close</span>
            <span className="hidden sm:inline font-mono-hud text-[10px] text-slate-400">
              [Esc]
            </span>
          </button>
        </div>

        {/* Instruction Strip */}
        <div className="px-4 py-2 bg-[#0a1224] border-b border-slate-700/50 flex items-center gap-2 font-mono-hud text-[11px] text-slate-300">
          <ArrowLeftRight className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" aria-hidden="true" />
          <span>
            Tap or click any occupied slot to move its stack between Storage Container and Cargo.
          </span>
        </div>

        {/* Two-pane responsive grids */}
        <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Storage Container Grid (12 slots) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-bold tracking-[0.1em] uppercase text-sky-300">
                Container Locker
              </h3>
              <span className="font-mono-hud text-[11px] text-slate-400">
                Click to retrieve
              </span>
            </div>

            <div
              data-testid="storage-slots-grid"
              className="grid grid-cols-4 gap-1.5 p-2.5 rounded-sm bg-[#070d1c] border border-slate-700/60"
            >
              {storage.slots.map((slot) => {
                const def = slot.itemId ? getItemDefinition(slot.itemId) : null;
                return (
                  <button
                    key={slot.index}
                    type="button"
                    data-testid={`storage-slot-${slot.index}`}
                    disabled={!slot.itemId}
                    title={
                      def
                        ? `Retrieve ${def.name} (×${slot.quantity})`
                        : 'Empty container slot'
                    }
                    onClick={() => onTransferToPlayer(slot.index)}
                    className={`relative h-14 rounded-sm flex flex-col items-center justify-center transition-colors ${
                      slot.itemId
                        ? 'bg-[#101c36] border border-sky-500/45 hover:border-sky-300 cursor-pointer'
                        : 'bg-[#091022]/70 border border-slate-800/80 cursor-default'
                    }`}
                  >
                    {slot.itemId && <ItemIcon itemId={slot.itemId} size={24} />}
                    {def && (
                      <span className="font-mono-hud text-[9px] text-slate-300 truncate max-w-[90%] mt-0.5">
                        {def.shortName}
                      </span>
                    )}
                    {slot.quantity > 0 && (
                      <span className="absolute top-0.5 right-1 font-mono-hud text-[10px] font-bold text-slate-100">
                        {slot.quantity}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Cargo Grid (24 slots) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-bold tracking-[0.1em] uppercase text-[#f59e0b]">
                Astronaut Cargo
              </h3>
              <span className="font-mono-hud text-[11px] text-slate-400">
                Click to store
              </span>
            </div>

            <div
              data-testid="storage-player-grid"
              className="grid grid-cols-6 gap-1.5 p-2.5 rounded-sm bg-[#070d1c] border border-slate-700/60"
            >
              {inventory.slots.map((slot) => {
                const def = slot.itemId ? getItemDefinition(slot.itemId) : null;
                const isHotbar = slot.index < inventory.hotbarSize;
                return (
                  <button
                    key={slot.index}
                    type="button"
                    data-testid={`storage-player-slot-${slot.index}`}
                    disabled={!slot.itemId}
                    title={
                      def
                        ? `Store ${def.name} (×${slot.quantity})`
                        : 'Empty cargo slot'
                    }
                    onClick={() => onTransferToStorage(slot.index)}
                    className={`relative h-12 rounded-sm flex items-center justify-center transition-colors ${
                      slot.itemId
                        ? isHotbar
                          ? 'bg-[#17233f] border border-amber-500/45 hover:border-amber-300 cursor-pointer'
                          : 'bg-[#101c36] border border-slate-600/70 hover:border-sky-300 cursor-pointer'
                        : 'bg-[#091022]/70 border border-slate-800/80 cursor-default'
                    }`}
                  >
                    {isHotbar && (
                      <span className="absolute top-0.5 left-1 font-mono-hud text-[9px] text-slate-500">
                        {slot.index + 1}
                      </span>
                    )}
                    {slot.itemId && <ItemIcon itemId={slot.itemId} size={20} />}
                    {slot.quantity > 0 && (
                      <span className="absolute bottom-0.5 right-1 font-mono-hud text-[10px] font-bold text-slate-100">
                        {slot.quantity}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
