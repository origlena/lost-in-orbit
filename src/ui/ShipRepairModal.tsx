import {
  CheckCircle2,
  Lock,
  Rocket,
  ShieldCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { InventoryHudState } from '../engine/types';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { ShipHudState, ShipSystemId } from '../gameplay/ship/ShipTypes';
import { ItemIcon } from './ItemIcon';

interface ShipRepairModalProps {
  ship: ShipHudState;
  inventory: InventoryHudState;
  onClose: () => void;
  onRepairSystem: (systemId: ShipSystemId) => { ok: boolean; message: string };
}

export function ShipRepairModal({
  ship,
  inventory,
  onClose,
  onRepairSystem,
}: ShipRepairModalProps) {
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleRepair = (systemId: ShipSystemId) => {
    const res = onRepairSystem(systemId);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Damaged Spacecraft Repair Diagnostics"
      data-testid="ship-repair-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/80 p-3 sm:p-5 select-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-2xl max-h-[88vh] rounded-sm flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-700/70 bg-[#080e1f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Rocket className="w-5 h-5 text-[#f59e0b] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-slate-100 truncate">
                Damaged Spacecraft
              </h2>
              <p className="font-mono-hud text-[11px] text-slate-400">
                Systems Restored:{' '}
                <span
                  data-testid="ship-repair-progress"
                  className="text-sky-300 font-semibold"
                >
                  {ship.repairedCount} / {ship.totalCount}
                </span>
                {ship.visualState.lifeSupportActive && (
                  <span className="ml-2 text-emerald-300">· Cabin Pressurized</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close spacecraft diagnostics"
            data-testid="ship-modal-close"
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

        {/* Live Repair Status Banner */}
        {feedback && (
          <div
            data-testid="ship-repair-feedback"
            className={`px-4 py-2 font-mono-hud text-xs border-b ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-red-950/60 border-red-500/40 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Systems List */}
        <div className="p-3 sm:p-4 overflow-y-auto flex flex-col gap-3">
          {ship.systems.map((sys) => {
            const isRepaired = sys.status === 'repaired';
            const isLocked = sys.status === 'locked';
            const hasAllIngredients = sys.ingredients.every(
              (ing) => (inventory.itemCounts[ing.itemId] ?? 0) >= ing.quantity
            );
            const canRepairNow =
              !isRepaired && !isLocked && ship.inRange && hasAllIngredients;

            const SystemIcon =
              sys.id === ShipSystemId.HULL_INTEGRITY
                ? Wrench
                : sys.id === ShipSystemId.POWER_CORE
                  ? Zap
                  : ShieldCheck;

            return (
              <div
                key={sys.id}
                data-testid={`ship-system-${sys.id}`}
                className={`rounded-sm border p-3 sm:p-3.5 flex flex-col gap-2.5 ${
                  isRepaired
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : isLocked
                      ? 'bg-[#080d1c]/70 border-slate-700/50 opacity-80'
                      : 'bg-[#0b1327]/90 border-slate-600/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 border ${
                        isRepaired
                          ? 'bg-emerald-900/50 border-emerald-400/50 text-emerald-300'
                          : isLocked
                            ? 'bg-slate-900 border-slate-700 text-slate-500'
                            : 'bg-amber-950/60 border-amber-400/50 text-[#f59e0b]'
                      }`}
                    >
                      {isRepaired ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : isLocked ? (
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <SystemIcon className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xs sm:text-sm font-bold tracking-[0.08em] uppercase text-slate-100">
                          {sys.name}
                        </h3>
                        <span
                          data-testid={`ship-system-status-${sys.id}`}
                          className={`font-mono-hud text-[10px] uppercase px-1.5 py-0.5 rounded-[2px] border ${
                            isRepaired
                              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                              : isLocked
                                ? 'bg-slate-900 border-slate-700 text-slate-400'
                                : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                          }`}
                        >
                          {isRepaired ? 'Repaired' : isLocked ? 'Locked' : 'Damaged'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                        {sys.description}
                      </p>
                      <p className="font-mono-hud text-[11px] text-sky-300/90 mt-1">
                        Unlocks: {sys.unlockSummary}
                      </p>
                      {isLocked && sys.prerequisiteName && (
                        <p className="font-mono-hud text-[11px] text-amber-300 mt-1">
                          Prerequisite: Repair {sys.prerequisiteName} first
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Repair Action Button */}
                  <div className="shrink-0 self-center">
                    {isRepaired ? (
                      <span className="inline-flex items-center gap-1.5 font-mono-hud text-xs text-emerald-300 px-3 py-1.5 rounded-sm bg-emerald-950/50 border border-emerald-500/40">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Online
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`ship-repair-btn-${sys.id}`}
                        onClick={() => handleRepair(sys.id)}
                        className={`h-9 px-3.5 rounded-sm font-display text-xs font-bold tracking-[0.08em] uppercase transition-colors cursor-pointer ${
                          canRepairNow
                            ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                            : 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-300 border border-slate-600/70'
                        }`}
                      >
                        Repair
                      </button>
                    )}
                  </div>
                </div>

                {/* Required Resources Row */}
                {!isRepaired && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-700/50">
                    <span className="font-mono-hud text-[10px] uppercase tracking-wider text-slate-400 mr-1">
                      Required:
                    </span>
                    {sys.ingredients.map((ing) => {
                      const def = getItemDefinition(ing.itemId);
                      const owned = inventory.itemCounts[ing.itemId] ?? 0;
                      const ok = owned >= ing.quantity;
                      return (
                        <div
                          key={ing.itemId}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-sm border font-mono-hud text-[11px] ${
                            ok
                              ? 'bg-[#091225] border-emerald-500/45 text-emerald-200'
                              : 'bg-[#170c14] border-red-500/45 text-red-200'
                          }`}
                        >
                          <ItemIcon itemId={ing.itemId} size={16} />
                          <span>{def.shortName}</span>
                          <span className="font-bold">
                            {owned}/{ing.quantity}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
