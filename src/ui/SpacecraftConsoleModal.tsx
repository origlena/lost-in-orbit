import {
  Activity,
  CheckCircle2,
  Compass,
  Flame,
  Fuel,
  Gauge,
  Lock,
  Radio,
  Rocket,
  ShieldCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { InventoryHudState } from '../engine/types';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { ItemId } from '../gameplay/inventory/ItemTypes';
import {
  EARTH_RETURN_CORRIDOR_LABEL,
  FUEL_CELLS_REQUIRED,
  LAUNCH_CONTROL_COSTS,
  LaunchPrepHudSnapshot,
  PROPULSION_REPAIR_COSTS,
} from '../gameplay/launch/LaunchPrepTypes';
import { ShipHudState, ShipSystemId } from '../gameplay/ship/ShipTypes';
import { ItemIcon } from './ItemIcon';

type ConsoleTab =
  | 'core'
  | 'navigation'
  | 'propulsion'
  | 'fuel'
  | 'readiness';

interface SpacecraftConsoleModalProps {
  ship: ShipHudState;
  launchPrep: LaunchPrepHudSnapshot;
  inventory: InventoryHudState;
  onClose: () => void;
  onRepairSystem: (systemId: ShipSystemId) => { ok: boolean; message: string };
  onRunDiagnostics: () => { ok: boolean; message: string };
  onDecodeNavArchive: () => { ok: boolean; message: string };
  onOverhaulPropulsion: () => { ok: boolean; message: string };
  onTestPropulsion: () => { ok: boolean; message: string };
  onVerifyFuelPower: () => { ok: boolean; message: string };
  onLoadFuelCell: () => { ok: boolean; message: string };
  onInstallLaunchControl: () => { ok: boolean; message: string };
  onVerifyChecklist: () => { ok: boolean; message: string };
  onExecuteFinale: () => { ok: boolean; message: string };
  onInitiateChapter5Launch: () => { ok: boolean; message: string };
}

export function SpacecraftConsoleModal({
  ship,
  launchPrep,
  inventory,
  onClose,
  onRepairSystem,
  onRunDiagnostics,
  onDecodeNavArchive,
  onOverhaulPropulsion,
  onTestPropulsion,
  onVerifyFuelPower,
  onLoadFuelCell,
  onInstallLaunchControl,
  onVerifyChecklist,
  onExecuteFinale,
  onInitiateChapter5Launch,
}: SpacecraftConsoleModalProps) {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('core');
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const runAction = (fn: () => { ok: boolean; message: string }) => {
    const res = fn();
    setFeedback({ ok: res.ok, text: res.message });
  };

  const renderIngredientChips = (
    ingredients: ReadonlyArray<{ itemId: ItemId; quantity: number }>
  ) => (
    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-700/50">
      <span className="font-mono-hud text-[10px] uppercase tracking-wider text-slate-400 mr-1">
        Required:
      </span>
      {ingredients.map((ing) => {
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
  );

  const hasPropulsionMats = PROPULSION_REPAIR_COSTS.every(
    (ing) => (inventory.itemCounts[ing.itemId] ?? 0) >= ing.quantity
  );
  const hasFuelCell = (inventory.itemCounts[ItemId.FUEL_CELL] ?? 0) >= 1;
  const hasLaunchControl = LAUNCH_CONTROL_COSTS.every(
    (ing) => (inventory.itemCounts[ing.itemId] ?? 0) >= ing.quantity
  );
  const corePowerAndHullOk =
    ship.visualState.hullRepaired && ship.visualState.powerRestored;

  const tabs: Array<{ id: ConsoleTab; label: string }> = [
    { id: 'core', label: 'Core Systems' },
    { id: 'navigation', label: 'Navigation Core' },
    { id: 'propulsion', label: 'Propulsion Bay' },
    { id: 'fuel', label: 'Fuel & Power' },
    {
      id: 'readiness',
      label: `Launch Readiness (${launchPrep.completedChecklistCount}/${launchPrep.totalChecklistCount})`,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Spacecraft Command & Repair Console"
      data-testid="ship-repair-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/80 p-3 sm:p-5 select-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-3xl max-h-[89vh] rounded-sm flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-700/70 bg-[#080e1f] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Rocket className="w-5 h-5 text-[#f59e0b] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-slate-100 truncate">
                Spacecraft Command Console
              </h2>
              <p className="font-mono-hud text-[11px] text-slate-400">
                Core Systems:{' '}
                <span
                  data-testid="ship-repair-progress"
                  className="text-sky-300 font-semibold"
                >
                  {ship.repairedCount} / {ship.totalCount}
                </span>
                <span className="mx-1.5 text-slate-600">·</span>
                <span>
                  Launch Readiness:{' '}
                  <span
                    data-testid="ship-readiness-percent"
                    className={
                      launchPrep.allSystemsReadyForFinale
                        ? 'text-emerald-300 font-semibold'
                        : 'text-amber-300 font-semibold'
                    }
                  >
                    {launchPrep.readinessPercent}%
                  </span>
                </span>
                {ship.visualState.lifeSupportActive && (
                  <span className="hidden sm:inline ml-2 text-emerald-300">
                    · Cabin Pressurized
                  </span>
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

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Spacecraft subsystems"
          className="px-3 sm:px-4 py-2 border-b border-slate-700/60 bg-[#070c1b] flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`ship-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[34px] px-3 py-1 rounded-sm font-mono-hud text-[11px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/20 border border-sky-400/65 text-sky-200 font-semibold'
                    : 'bg-[#0b1327]/80 border border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Live Feedback Banner */}
        {feedback && (
          <div
            data-testid="ship-repair-feedback"
            className={`px-4 py-2 font-mono-hud text-xs border-b shrink-0 ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-red-950/60 border-red-500/40 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Tab Body */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {/* TAB 1: Phase 3 Core Systems (preserves all Phase 3 testids) */}
          {activeTab === 'core' && (
            <>
              <div className="rounded-sm bg-[#091124]/90 border border-sky-400/35 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.07em] text-sky-200">
                    <Activity className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                    <span>Flight Bus Telemetry Diagnostics</span>
                  </div>
                  <p className="font-mono-hud text-[11px] text-slate-300 mt-0.5">
                    {launchPrep.diagnosticsSummary}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="ship-diagnostics-btn"
                  onClick={() => runAction(onRunDiagnostics)}
                  className="h-9 px-3.5 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer shrink-0"
                >
                  {launchPrep.flightDiagnosticsRun
                    ? 'Re-Run Diagnostics'
                    : 'Run Flight Diagnostics'}
                </button>
              </div>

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
                            onClick={() =>
                              runAction(() => onRepairSystem(sys.id))
                            }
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

                    {!isRepaired && renderIngredientChips(sys.ingredients)}
                  </div>
                );
              })}
            </>
          )}

          {/* TAB 2: Navigation Core & Earth Return Trajectory */}
          {activeTab === 'navigation' && (
            <div className="flex flex-col gap-3">
              <div
                className={`rounded-sm border p-4 flex flex-col gap-2.5 ${
                  launchPrep.navArchiveDecoded
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : 'bg-[#0b1327]/90 border-sky-400/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Compass className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Helios-Four Astrogation Core Decoder
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Interface your recovered{' '}
                        <span className="text-sky-200 font-semibold">
                          Lost Navigation Core
                        </span>{' '}
                        with the flight computer to decrypt the Saturn escape solution. Reading the archive keeps your Navigation Core intact in Cargo.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      launchPrep.navArchiveDecoded
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {launchPrep.navArchiveDecoded ? 'Decoded' : 'Encrypted'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#070d1c] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">NAVIGATION CORE</div>
                    <div
                      className={
                        launchPrep.hasLostNavCoreInInventory || launchPrep.navCoreVerified
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300'
                      }
                    >
                      {launchPrep.hasLostNavCoreInInventory
                        ? 'Detected in Cargo (Preserved)'
                        : launchPrep.navCoreVerified
                          ? 'Verified on Bus'
                          : 'Not Detected in Cargo'}
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#070d1c] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">ESCAPE CORRIDOR</div>
                    <div className="text-sky-200 font-semibold">
                      {launchPrep.earthReturnTrajectoryCalculated
                        ? EARTH_RETURN_CORRIDOR_LABEL
                        : 'Awaiting Core Decode'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="ship-diagnostics-nav-btn"
                    onClick={() => runAction(onRunDiagnostics)}
                    className="hud-button h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer"
                  >
                    Run Flight Diagnostics
                  </button>
                  <button
                    type="button"
                    data-testid="ship-decode-nav-btn"
                    onClick={() => runAction(onDecodeNavArchive)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      launchPrep.navArchiveDecoded
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : launchPrep.hasLostNavCoreInInventory && ship.inRange
                          ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {launchPrep.navArchiveDecoded
                      ? 'Trajectory Locked'
                      : 'Decode Navigation Core'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Propulsion Bay */}
          {activeTab === 'propulsion' && (
            <div className="flex flex-col gap-3">
              <div
                className={`rounded-sm border p-4 flex flex-col gap-3 ${
                  launchPrep.propulsionTested
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : 'bg-[#0b1327]/90 border-slate-600/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Flame className="w-5 h-5 text-[#f59e0b] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Main Propulsion Thrusters &amp; Injectors
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Rebuild the dual aft plasma bells and cryo-injector manifold, then run a tethered low-thrust static firing test while Hull Integrity and Power Core are online.
                      </p>
                    </div>
                  </div>
                  <span
                    data-testid="ship-propulsion-status"
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      launchPrep.propulsionTested
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : launchPrep.propulsionRepaired
                          ? 'bg-sky-950/80 border-sky-400/50 text-sky-300'
                          : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {launchPrep.propulsionTested
                      ? 'Burn Tested Nominal'
                      : launchPrep.propulsionRepaired
                        ? 'Overhauled · Test Pending'
                        : 'Overhaul Required'}
                  </span>
                </div>

                {!launchPrep.propulsionRepaired &&
                  renderIngredientChips(PROPULSION_REPAIR_COSTS)}

                {!corePowerAndHullOk && (
                  <p className="font-mono-hud text-[11px] text-amber-300">
                    Note: Safe Engine Firing Test requires Core Systems Hull Integrity and Power Core repaired first.
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="ship-repair-propulsion-btn"
                    onClick={() => runAction(onOverhaulPropulsion)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      launchPrep.propulsionRepaired
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : hasPropulsionMats && ship.inRange
                          ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {launchPrep.propulsionRepaired
                      ? 'Propulsion Overhauled'
                      : 'Overhaul Propulsion'}
                  </button>

                  <button
                    type="button"
                    data-testid="ship-test-propulsion-btn"
                    onClick={() => runAction(onTestPropulsion)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      launchPrep.propulsionTested
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : launchPrep.propulsionRepaired &&
                            corePowerAndHullOk &&
                            ship.inRange
                          ? 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {launchPrep.propulsionTested
                      ? 'Firing Test Verified'
                      : 'Run Safe Engine Firing Test'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Fuel & Base Power Link */}
          {activeTab === 'fuel' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-sm bg-[#0b1327]/90 border border-slate-600/70 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Fuel className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Cryogenic Fuel Cell Manifold &amp; Base Grid Link
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Construct and power a surface{' '}
                        <span className="text-amber-300 font-semibold">
                          Fuel Cell Station
                        </span>{' '}
                        (-4W in Build Mode [B] alongside a Solar Generator), then load{' '}
                        <span className="text-sky-200 font-semibold">
                          {FUEL_CELLS_REQUIRED}× Cryogenic Fuel Cells
                        </span>{' '}
                        to pressurize the ship&apos;s main manifold.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#070d1c] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">FUEL CELL STATIONS</div>
                    <div
                      className={
                        launchPrep.baseFuelPowerReady
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300 font-semibold'
                      }
                    >
                      {launchPrep.baseFuelStationActive}/{launchPrep.baseFuelStationTotal} Active
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#070d1c] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">BASE GRID BALANCE</div>
                    <div
                      className={
                        launchPrep.baseGridNetPower >= 0 && launchPrep.baseGridGenerated > 0
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300 font-semibold'
                      }
                    >
                      {launchPrep.baseGridGenerated}W Gen · Net {launchPrep.baseGridNetPower}W
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#070d1c] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">CELLS LOADED</div>
                    <div
                      data-testid="ship-fuel-loaded-count"
                      className={
                        launchPrep.fuelReservesReady
                          ? 'text-emerald-300 font-semibold'
                          : 'text-sky-200 font-semibold'
                      }
                    >
                      {launchPrep.fuelCellsLoaded} / {launchPrep.fuelCellsRequired} Fuel Cells
                    </div>
                  </div>
                </div>

                {!launchPrep.fuelReservesReady &&
                  renderIngredientChips([{ itemId: ItemId.FUEL_CELL, quantity: 1 }])}

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="ship-verify-fuel-power-btn"
                    onClick={() => runAction(onVerifyFuelPower)}
                    className="hud-button h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer"
                  >
                    Verify Base Grid Link
                  </button>
                  <button
                    type="button"
                    data-testid="ship-load-fuel-btn"
                    onClick={() => runAction(onLoadFuelCell)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      launchPrep.fuelReservesReady
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : launchPrep.baseFuelPowerReady && hasFuelCell && ship.inRange
                          ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {launchPrep.fuelReservesReady
                      ? 'Propellant Pressurized (2/2)'
                      : `Load Fuel Cell (${launchPrep.fuelCellsLoaded}/${launchPrep.fuelCellsRequired})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Launch Control & 8-Point Pre-Launch Readiness Checklist */}
          {activeTab === 'readiness' && (
            <div className="flex flex-col gap-3">
              {/* Launch Control Module Installation Card */}
              <div
                className={`rounded-sm border p-3.5 flex flex-col gap-2.5 ${
                  launchPrep.launchControlInstalled
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : 'bg-[#0b1327]/90 border-slate-600/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <Gauge className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Launch Control Module
                      </h3>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Install the cockpit ignition computer (craftable in Cargo [E]) to arm pre-launch sequencing.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="ship-install-launch-control-btn"
                    onClick={() => runAction(onInstallLaunchControl)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer shrink-0 ${
                      launchPrep.launchControlInstalled
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : hasLaunchControl && ship.inRange
                          ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {launchPrep.launchControlInstalled
                      ? 'Module Installed'
                      : 'Install Launch Control'}
                  </button>
                </div>
                {!launchPrep.launchControlInstalled &&
                  renderIngredientChips(LAUNCH_CONTROL_COSTS)}
              </div>

              {/* 8-Point Live Launch Readiness Checklist */}
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-700/50">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-sky-200">
                    8-Point Pre-Launch Readiness Checklist
                  </span>
                  <span className="font-mono-hud text-xs text-emerald-300 font-semibold">
                    {launchPrep.completedChecklistCount}/{launchPrep.totalChecklistCount} Complete
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {launchPrep.checklist.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`launch-checklist-item-${item.id}`}
                      className={`rounded-sm border p-2 flex items-start gap-2 ${
                        item.completed
                          ? 'bg-emerald-950/30 border-emerald-500/40'
                          : 'bg-[#070d1d] border-slate-700/60'
                      }`}
                    >
                      {item.completed ? (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <Radio
                          className="w-4 h-4 text-amber-300 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-display text-[11px] font-bold uppercase tracking-[0.05em] text-slate-100">
                          {item.label}
                        </div>
                        <div className="font-mono-hud text-[10px] text-slate-400 leading-snug">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Chapter 4 Finale & Chapter 5 Orbital Launch Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-700/60">
                  {launchPrep.finaleSequenceCompleted ? (
                    <div
                      data-testid="ship-finale-complete-banner"
                      className="w-full rounded-sm bg-emerald-950/50 border border-emerald-400/55 px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono-hud text-xs text-emerald-200 font-semibold">
                          PRE-LAUNCH IGNITION HOLD ARMED · All 8 Systems Verified
                        </span>
                        <span className="font-mono-hud text-[11px] text-sky-200">
                          Chapter 5: The Long Way Home — Earth Return Corridor 04-A Locked
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="ship-launch-ch5-btn"
                        onClick={() => runAction(onInitiateChapter5Launch)}
                        className="h-10 px-5 rounded-sm bg-[#f59e0b] hover:bg-amber-400 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] cursor-pointer flex items-center gap-2 shrink-0"
                      >
                        <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Launch Into Orbit (Chapter 5)</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid="ship-verify-checklist-btn"
                        onClick={() => runAction(onVerifyChecklist)}
                        className="hud-button h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer"
                      >
                        Verify Readiness Checklist
                      </button>

                      <button
                        type="button"
                        data-testid="ship-finale-btn"
                        onClick={() => runAction(onExecuteFinale)}
                        className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                          launchPrep.allSystemsReadyForFinale && ship.inRange
                            ? 'bg-emerald-400 hover:bg-emerald-300 text-[#050814]'
                            : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                        }`}
                      >
                        Engage Pre-Launch Readiness Sequence
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
