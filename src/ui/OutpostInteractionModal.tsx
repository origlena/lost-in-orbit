import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  FileText,
  KeyRound,
  Lock,
  Radio,
  ShieldAlert,
  Terminal,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { InventoryHudState, OutpostModalKind } from '../engine/types';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { ItemId } from '../gameplay/inventory/ItemTypes';
import {
  EARTH_RETURN_CORRIDOR_LABEL,
  LaunchPrepHudSnapshot,
} from '../gameplay/launch/LaunchPrepTypes';
import {
  AUX_POWER_REPAIR_COSTS,
  COMMS_ARRAY_REPAIR_COSTS,
  OUTPOST_RESEARCH_LOGS,
  OUTPOST_STATION_NAME,
  OutpostHudSnapshot,
  OutpostLogId,
  OutpostMaterialCost,
} from '../gameplay/outpost/OutpostTypes';
import { ItemIcon } from './ItemIcon';

interface OutpostInteractionModalProps {
  modalKind: OutpostModalKind;
  outpost: OutpostHudSnapshot;
  inventory: InventoryHudState;
  chapter2Completed: boolean;
  launchPrep?: LaunchPrepHudSnapshot;
  onClose: () => void;
  onRestoreAuxPower: () => { ok: boolean; message: string };
  onCollectResearchLog: (logId: OutpostLogId) => { ok: boolean; message: string };
  onRepairCommsArray: () => { ok: boolean; message: string };
  onActivateCommsArray: () => { ok: boolean; message: string };
  onInsertSectorBDataCore: () => { ok: boolean; message: string };
  onDecryptSectorBProtocol: () => { ok: boolean; message: string };
  onToggleSectorBDoor: () => { ok: boolean; message: string };
  onSyncOrbitalComms?: () => { ok: boolean; message: string };
}

export function OutpostInteractionModal({
  modalKind,
  outpost,
  inventory,
  chapter2Completed,
  launchPrep,
  onClose,
  onRestoreAuxPower,
  onCollectResearchLog,
  onRepairCommsArray,
  onActivateCommsArray,
  onInsertSectorBDataCore,
  onDecryptSectorBProtocol,
  onToggleSectorBDoor,
  onSyncOrbitalComms,
}: OutpostInteractionModalProps) {
  const [selectedLogId, setSelectedLogId] = useState<OutpostLogId>(
    OUTPOST_RESEARCH_LOGS[0].id
  );
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);

  const checkHasAll = (costs: readonly OutpostMaterialCost[]): boolean =>
    costs.every(
      (c) => (inventory.itemCounts[c.itemId] ?? 0) >= c.quantity
    );

  const renderCostList = (costs: readonly OutpostMaterialCost[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {costs.map((cost) => {
        const def = getItemDefinition(cost.itemId);
        const have = inventory.itemCounts[cost.itemId] ?? 0;
        const met = have >= cost.quantity;
        return (
          <div
            key={cost.itemId}
            className={`rounded-sm p-2.5 border flex items-center gap-2.5 ${
              met
                ? 'bg-emerald-950/35 border-emerald-400/45'
                : 'bg-[#090f20]/90 border-amber-400/35'
            }`}
          >
            <ItemIcon itemId={cost.itemId} size={24} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-100 truncate">
                {def.name}
              </div>
              <div
                className={`font-mono-hud text-[11px] ${
                  met ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {have} / {cost.quantity}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const headingByKind: Record<OutpostModalKind, { eyebrow: string; title: string }> = {
    power_panel: {
      eyebrow: `${OUTPOST_STATION_NAME} · EXTERIOR DIAGNOSTICS`,
      title: 'Power Access Panel',
    },
    aux_power: {
      eyebrow: `${OUTPOST_STATION_NAME} · WEST POWER ROOM`,
      title: 'Auxiliary Power Terminal',
    },
    research_terminal: {
      eyebrow: `${OUTPOST_STATION_NAME} · RESEARCH LAB ARCHIVE`,
      title: 'Main Research Terminal',
    },
    comms_console: {
      eyebrow: `${OUTPOST_STATION_NAME} · COMMUNICATIONS BAY`,
      title: 'Comms Diagnostic Console',
    },
    sealed_panel: {
      eyebrow: `${OUTPOST_STATION_NAME} · SECTOR-B BULKHEAD`,
      title: 'Sector-B Sub-Glacial Access',
    },
    comms_array: {
      eyebrow: `${OUTPOST_STATION_NAME} · EAST EXTERIOR PAD`,
      title: 'External Communication Array',
    },
  };

  const heading = headingByKind[modalKind];
  const canRestorePower = checkHasAll(AUX_POWER_REPAIR_COSTS);
  const canRepairArray = checkHasAll(COMMS_ARRAY_REPAIR_COSTS);

  const selectedLog =
    OUTPOST_RESEARCH_LOGS.find((l) => l.id === selectedLogId) ??
    OUTPOST_RESEARCH_LOGS[0];
  const selectedLogRecovered = outpost.recoveredLogIds.includes(selectedLog.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outpost-modal-heading"
      data-testid={`outpost-modal-${modalKind}`}
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#040712]/84 px-3 py-4 sm:p-6"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-2xl max-h-[88vh] rounded-sm border border-sky-400/35 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-700/60 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-mono-hud text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-sky-300 truncate">
              {heading.eyebrow}
            </div>
            <h2
              id="outpost-modal-heading"
              className="font-display text-base sm:text-xl font-bold tracking-[0.07em] uppercase text-slate-50 truncate"
            >
              {heading.title}
            </h2>
          </div>

          <button
            type="button"
            data-testid="outpost-modal-close"
            aria-label="Close Station Terminal"
            onClick={onClose}
            className="hud-button w-9 h-9 rounded-sm flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col gap-4">
          {statusMessage && (
            <div
              role="status"
              data-testid="outpost-modal-status"
              className={`rounded-sm px-3.5 py-2 text-xs font-mono-hud border ${
                statusMessage.ok
                  ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                  : 'bg-red-950/60 border-red-400/50 text-red-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* 1. Exterior Power Access Panel */}
          {modalKind === 'power_panel' && (
            <div className="flex flex-col gap-4">
              <div
                className={`rounded-sm p-4 border flex items-start gap-3 ${
                  outpost.auxiliaryPowerRestored
                    ? 'bg-emerald-950/35 border-emerald-400/45'
                    : 'bg-amber-950/35 border-amber-400/45'
                }`}
              >
                {outpost.auxiliaryPowerRestored ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="flex flex-col gap-1">
                  <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-slate-100">
                    {outpost.auxiliaryPowerRestored
                      ? 'Auxiliary Power Bus Stable · 24.4 kW'
                      : 'CRITICAL FAULT: Primary Reactor Bus Severed'}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {outpost.auxiliaryPowerRestored
                      ? 'Interior station lighting, life-support O₂ scrubbers, and security doors to the Research Lab and Communications Room are powered.'
                      : 'Main geothermal junction tripped on Cycle 063. Station lighting, O₂ scrubbers, Research Lab, and Comms Room doors are locked in fail-safe mode.'}
                  </p>
                </div>
              </div>

              {!outpost.auxiliaryPowerRestored && (
                <div className="rounded-sm bg-[#091124]/90 border border-slate-700/60 p-4 flex flex-col gap-2">
                  <div className="font-mono-hud text-[11px] uppercase tracking-wider text-sky-300">
                    Recovery Procedure
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Enter Outpost-04 through the south Airlock Door and proceed west into the{' '}
                    <span className="text-amber-300 font-semibold">West Power Room</span>. Install replacement components into the{' '}
                    <span className="text-sky-200 font-semibold">Auxiliary Power Terminal</span> (Power Cell ×1, Electronic Parts ×1, Alloy Plate ×2).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 2. Auxiliary Power Terminal */}
          {modalKind === 'aux_power' && (
            <div className="flex flex-col gap-4">
              {outpost.auxiliaryPowerRestored ? (
                <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                      Auxiliary Power Online
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Outpost-04 interior lighting, breathable O₂ life support, and security doors to the Research Lab and Communications Room are operational. Proceed north to access the Main Research Terminal.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Install replacement power routing components to bypass the severed primary reactor bus. Restoring auxiliary power activates interior lighting, unlocks the Research Lab &amp; Communications Room doors, and restores station life-support O₂.
                  </p>

                  <div className="flex flex-col gap-2">
                    <div className="font-mono-hud text-[11px] uppercase tracking-wider text-slate-400">
                      Required Components
                    </div>
                    {renderCostList(AUX_POWER_REPAIR_COSTS)}
                  </div>

                  <p className="font-mono-hud text-[11px] text-slate-400">
                    Tip: Craft Electronic Parts, Power Cells, or Alloy Plates in your Cargo &amp; Crafting panel [E].
                  </p>

                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-restore-power-btn"
                      disabled={!canRestorePower}
                      onClick={() => {
                        const res = onRestoreAuxPower();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className={`min-h-[42px] px-5 py-2 rounded-sm font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 transition-colors ${
                        canRestorePower
                          ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] cursor-pointer'
                          : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Zap className="w-4 h-4" aria-hidden="true" />
                      <span>Restore Auxiliary Power</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3. Main Research Terminal (Helios-Four Logs) */}
          {modalKind === 'research_terminal' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono-hud text-[11px] text-sky-300 uppercase tracking-wider">
                  Helios-Four Archival Storage
                </span>
                <span
                  data-testid="outpost-logs-counter"
                  className="font-mono-hud text-xs text-emerald-300"
                >
                  Recovered: {outpost.recoveredLogCount}/{outpost.totalLogCount}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {OUTPOST_RESEARCH_LOGS.map((log) => {
                  const recovered = outpost.recoveredLogIds.includes(log.id);
                  const selected = selectedLog.id === log.id;
                  return (
                    <button
                      key={log.id}
                      type="button"
                      data-testid={`outpost-log-btn-${log.id}`}
                      onClick={() => {
                        setSelectedLogId(log.id);
                        const res = onCollectResearchLog(log.id);
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className={`p-3 rounded-sm border text-left flex flex-col gap-1 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-sky-500/20 border-sky-400/70'
                          : recovered
                            ? 'bg-emerald-950/30 border-emerald-400/40 hover:border-emerald-300/70'
                            : 'bg-[#091124]/90 border-slate-700/60 hover:border-amber-400/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-hud text-[10px] text-sky-300">
                          {log.code}
                        </span>
                        {recovered ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        )}
                      </div>
                      <span className="font-display text-xs font-bold uppercase tracking-[0.05em] text-slate-100">
                        {log.title}
                      </span>
                      <span className="font-mono-hud text-[10px] text-slate-400">
                        {recovered ? 'Archived in Journal' : 'Click to Recover'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Log Reader */}
              <div
                data-testid="outpost-log-reader"
                className="rounded-sm bg-[#070d1d] border border-sky-400/35 p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-700/50 pb-2">
                  <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                    <Terminal className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>
                      {selectedLog.code} — {selectedLog.title}
                    </span>
                  </div>
                  <span className="font-mono-hud text-[10px] text-slate-400">
                    {selectedLog.timestamp}
                  </span>
                </div>
                <div className="font-mono-hud text-[11px] text-amber-300/90">
                  {selectedLog.author}
                </div>
                {selectedLogRecovered ? (
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                    {selectedLog.body}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 py-2">
                    <p className="text-xs text-slate-400">
                      Entry sealed in local terminal buffer. Decrypt and archive to your Mission Journal to read full transcript.
                    </p>
                    <div>
                      <button
                        type="button"
                        data-testid="outpost-recover-selected-log"
                        onClick={() => {
                          const res = onCollectResearchLog(selectedLog.id);
                          setStatusMessage({ text: res.message, ok: res.ok });
                        }}
                        className="min-h-[38px] px-4 py-1.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
                      >
                        Decrypt &amp; Archive {selectedLog.code}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. Communications Room Console */}
          {modalKind === 'comms_console' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                  <Radio className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>External Dish Telemetry · East Pad</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {outpost.commsArrayActivated
                    ? 'Long-range distress burst successfully transmitted on 142.8 MHz. An anomalous unidentified echo was intercepted during the broadcast and logged to your Mission Journal.'
                    : outpost.commsArrayRepaired
                      ? 'External dish actuators are aligned and transceiver power is nominal. Return to the East Exterior Communication Array pad to initiate the emergency distress broadcast.'
                      : 'SIGNAL LOST: External Communication Array on the east landing pad reports bent azimuth actuators and a burned-out relay module. Craft a Comms Relay Module [E] and repair the array outside the east wall.'}
                </p>
              </div>
            </div>
          )}

          {/* 5. Sector-B Quarantine Bulkhead (Mission 3.1 Workflow) */}
          {modalKind === 'sealed_panel' && (
            <div className="flex flex-col gap-4">
              {outpost.sectorBUnlocked ? (
                <>
                  <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex flex-col gap-1">
                      <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                        Sector-B Bulkhead Unlocked · Shaft Access Open
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        Helios-Four security protocol decrypted. Step north through the Sector-B bulkhead onto the Industrial Drill Shaft Elevator to descend 25m beneath NOVA-7.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-toggle-sector-b-door"
                      onClick={() => {
                        const res = onToggleSectorBDoor();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[42px] px-5 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.08em] flex items-center gap-2 cursor-pointer"
                    >
                      <DoorOpen className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {outpost.sectorBDoorOpen
                          ? 'Close Sector-B Bulkhead'
                          : 'Open Sector-B Bulkhead'}
                      </span>
                    </button>
                  </div>
                </>
              ) : !chapter2Completed ? (
                <div className="rounded-sm bg-red-950/35 border border-red-400/45 p-4 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-1.5">
                    <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-red-200 flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>SECTOR-B QUARANTINE LOCKED</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Sector-B leads down to the Sub-Glacial Drill Shaft. Complete Chapter 2 (restore Outpost Power, recover all 3 Helios Logs, and broadcast the Emergency Comms Array) to recover the Research Data Core and unlock Chapter 3 decryption.
                    </p>
                  </div>
                </div>
              ) : !outpost.sectorBDataCoreInserted ? (
                <>
                  <div className="rounded-sm bg-[#091124]/95 border border-amber-400/35 p-4 flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-amber-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                      <KeyRound className="w-4 h-4 text-[#f59e0b] shrink-0" aria-hidden="true" />
                      <span>Stage 1 · Insert Research Data Core</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      The Sector-B bulkhead requires the encrypted Helios-Four Research Data Core awarded upon completing Chapter 2.
                    </p>
                    {renderCostList([
                      { itemId: ItemId.RESEARCH_DATA_CORE, quantity: 1 },
                    ])}
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-insert-data-core-btn"
                      onClick={() => {
                        const res = onInsertSectorBDataCore();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Insert Research Data Core</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-sm bg-[#091124]/95 border border-sky-400/45 p-4 flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                      <Terminal className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                      <span>Stage 2 · Decrypt Sector-B Quarantine Protocol</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Research Data Core mounted in interface slot. Run protocol decryption to disengage the magnetic blast lock and open the Drill Shaft Vestibule.
                    </p>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-decrypt-sector-b-btn"
                      onClick={() => {
                        const res = onDecryptSectorBProtocol();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <DoorOpen className="w-4 h-4" aria-hidden="true" />
                      <span>Decrypt &amp; Open Sector-B</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 6. External Communication Array */}
          {modalKind === 'comms_array' && (
            <div className="flex flex-col gap-4">
              {outpost.commsArrayActivated ? (
                <>
                  <div className="rounded-sm bg-sky-950/45 border border-sky-400/50 p-4 flex items-start gap-3">
                    <Radio className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-1">
                      <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-sky-200">
                        Emergency Transmission Completed
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        Your distress call was broadcast into Saturn&apos;s orbital corridor—and an unknown voice answered on 142.8 MHz warning you not to follow the signal. Check your Mission Journal [J] for archived logs.
                      </p>
                    </div>
                  </div>

                  {launchPrep && onSyncOrbitalComms && (
                    <div
                      data-testid="outpost-orbital-sync-card"
                      className={`rounded-sm p-4 border flex flex-col gap-3 ${
                        launchPrep.orbitalTrajectoryTransmitted
                          ? 'bg-emerald-950/35 border-emerald-400/50'
                          : 'bg-[#091124]/95 border-amber-400/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.06em] text-slate-100">
                          <Radio className="w-4 h-4 text-[#f59e0b] shrink-0" aria-hidden="true" />
                          <span>Chapter 4 · Orbital Trajectory Broadcast</span>
                        </div>
                        <span
                          className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                            launchPrep.orbitalTrajectoryTransmitted
                              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                              : launchPrep.earthReturnTrajectoryCalculated
                                ? 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                          }`}
                        >
                          {launchPrep.orbitalTrajectoryTransmitted
                            ? 'Window Locked'
                            : launchPrep.earthReturnTrajectoryCalculated
                              ? 'Ready to Transmit'
                              : 'Trajectory Required'}
                        </span>
                      </div>

                      {launchPrep.orbitalTrajectoryTransmitted ? (
                        <div className="flex flex-col gap-2 text-xs text-slate-200 leading-relaxed">
                          <p>
                            Broadcast locked onto{' '}
                            <span className="text-emerald-300 font-semibold">
                              {launchPrep.trajectoryCorridorLabel || EARTH_RETURN_CORRIDOR_LABEL}
                            </span>
                            . Launch window timing synchronized with your spacecraft avionics.
                          </p>
                          <div className="rounded-sm bg-[#060c1b] border border-sky-400/35 p-2.5 font-mono-hud text-[11px] text-sky-200">
                            142.8 MHz ECHO INTERCEPT: Automated pre-existing orbital relay pulsed back twice on Saturn outer ring tangent — origin flagged for Chapter 5 departure.
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {launchPrep.earthReturnTrajectoryCalculated
                              ? `Transmit ${launchPrep.trajectoryCorridorLabel} coordinates into orbital relay to confirm NOVA-7 escape timing.`
                              : 'Decode the Lost Navigation Core at your Spacecraft Console first to compute an Earth-return trajectory before broadcasting.'}
                          </p>
                          <div className="flex justify-end pt-2 border-t border-slate-700/60">
                            <button
                              type="button"
                              data-testid="outpost-sync-orbital-comms-btn"
                              disabled={!launchPrep.earthReturnTrajectoryCalculated}
                              onClick={() => {
                                const res = onSyncOrbitalComms();
                                setStatusMessage({ text: res.message, ok: res.ok });
                              }}
                              className={`min-h-[42px] px-5 py-2 rounded-sm font-display text-xs sm:text-sm font-bold uppercase tracking-[0.09em] flex items-center gap-2 transition-colors ${
                                launchPrep.earthReturnTrajectoryCalculated
                                  ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                              }`}
                            >
                              <Radio className="w-4 h-4" aria-hidden="true" />
                              <span>Synchronize Orbital Trajectory</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : outpost.commsArrayRepaired ? (
                <>
                  <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-1">
                      <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                        Communication Array Online &amp; Aligned
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        The external transceiver dish is structurally repaired and locked onto Saturn&apos;s deep-space relay corridor. Activate the array to transmit an emergency distress signal.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-activate-array-btn"
                      onClick={() => {
                        const res = onActivateCommsArray();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Radio className="w-4 h-4" aria-hidden="true" />
                      <span>Activate Emergency Transmission</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    The external transceiver dish is slumped off-axis with a burned-out relay board. Install a crafted{' '}
                    <span className="text-sky-200 font-semibold">Comms Relay Module</span> and structural{' '}
                    <span className="text-amber-300 font-semibold">Alloy Plates</span> to realign the array.
                  </p>

                  <div className="flex flex-col gap-2">
                    <div className="font-mono-hud text-[11px] uppercase tracking-wider text-slate-400">
                      Required Repair Components
                    </div>
                    {renderCostList(COMMS_ARRAY_REPAIR_COSTS)}
                  </div>

                  <p className="font-mono-hud text-[11px] text-slate-400">
                    Tip: Open Cargo &amp; Crafting [E] to craft a Comms Relay Module (Electronic Parts ×1 + Power Cell ×1 + Alloy Plate ×2).
                  </p>

                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="outpost-repair-array-btn"
                      disabled={!canRepairArray}
                      onClick={() => {
                        const res = onRepairCommsArray();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className={`min-h-[42px] px-5 py-2 rounded-sm font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 transition-colors ${
                        canRepairArray
                          ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] cursor-pointer'
                          : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Wrench className="w-4 h-4" aria-hidden="true" />
                      <span>Repair Communication Array</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
