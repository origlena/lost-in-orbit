import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cpu,
  FileText,
  KeyRound,
  Lock,
  Radio,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { InventoryHudState, UndergroundModalKind } from '../engine/types';
import { ItemId } from '../gameplay/inventory/ItemTypes';
import {
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
  UNDERGROUND_LAB_LOGS,
  UndergroundHudSnapshot,
  UndergroundLogDefinition,
  UndergroundLogId,
} from '../gameplay/underground/UndergroundTypes';
import { ItemIcon } from './ItemIcon';

interface UndergroundTerminalModalProps {
  modalKind: UndergroundModalKind;
  underground: UndergroundHudSnapshot;
  inventory: InventoryHudState;
  onClose: () => void;
  onTriggerElevator: (
    target?: 'top' | 'bottom'
  ) => { ok: boolean; message: string; alreadyCompleted?: boolean };
  onActivateComplexAccess: () => { ok: boolean; message: string };
  onRestoreLabPower: () => { ok: boolean; message: string };
  onCollectLog: (logId: UndergroundLogId) => { ok: boolean; message: string };
  onRecoverNavComponent: () => { ok: boolean; message: string };
  onRepairSignalReceiver: (
    method: 'electronics' | 'crystals'
  ) => { ok: boolean; message: string };
  onAnalyzeDeepFrequency: () => { ok: boolean; message: string };
  onRestoreArchivePower: () => { ok: boolean; message: string };
  onInsertNavComponent: () => { ok: boolean; message: string };
  onRecoverLostNavCore: () => { ok: boolean; message: string };
  onCompleteSurfaceDebrief: () => { ok: boolean; message: string };
}

const LOG_BY_MODAL: Record<'log_1' | 'log_2' | 'log_3', UndergroundLogDefinition> = {
  log_1: UNDERGROUND_LAB_LOGS[0],
  log_2: UNDERGROUND_LAB_LOGS[1],
  log_3: UNDERGROUND_LAB_LOGS[2],
};

export function UndergroundTerminalModal({
  modalKind,
  underground,
  inventory,
  onClose,
  onTriggerElevator,
  onActivateComplexAccess,
  onRestoreLabPower,
  onCollectLog,
  onRecoverNavComponent,
  onRepairSignalReceiver,
  onAnalyzeDeepFrequency,
  onRestoreArchivePower,
  onInsertNavComponent,
  onRecoverLostNavCore,
  onCompleteSurfaceDebrief,
}: UndergroundTerminalModalProps) {
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);

  const elecCount = inventory.itemCounts[ItemId.ELECTRONIC_COMPONENTS] ?? 0;
  const crystalCount = inventory.itemCounts[ItemId.SUBGLACIAL_CRYSTAL] ?? 0;
  const navCompInBag = inventory.itemCounts[ItemId.NAVIGATION_COMPONENT] ?? 0;
  const deepSignalInBag = inventory.itemCounts[ItemId.DEEP_SIGNAL_DATA] ?? 0;

  const headingByKind: Record<
    UndergroundModalKind,
    { eyebrow: string; title: string }
  > = {
    elevator_control: {
      eyebrow: 'SECTOR-B DRILL SHAFT · 25M VERTICAL HOIST',
      title: 'Industrial Drill Elevator Control',
    },
    complex_access: {
      eyebrow: 'DRILL GALLERY NORTH · BULKHEAD AIRLOCK',
      title: 'Complex Access Terminal',
    },
    lab_power: {
      eyebrow: 'SUB-GLACIAL RESEARCH COMPLEX · SW POWER ROOM',
      title: 'Laboratory Emergency Power Relay',
    },
    log_1: {
      eyebrow: 'CRYOGENIC STORAGE · TERMINAL 01',
      title: 'SUB-LOG 01 — The Discovery',
    },
    log_2: {
      eyebrow: 'GEOLOGICAL ANALYSIS LAB · TERMINAL 02',
      title: 'SUB-LOG 02 — The Experiment',
    },
    log_3: {
      eyebrow: 'RESTRICTED OBSERVATION CHAMBER · TERMINAL 03',
      title: 'SUB-LOG 03 — The Evacuation',
    },
    nav_locker: {
      eyebrow: 'RESTRICTED OBSERVATION CHAMBER · VAULT LOCKER',
      title: 'Navigation Hardware Locker',
    },
    signal_receiver: {
      eyebrow: 'DEEP ICE MONITORING CHAMBER · TRANSDUCER BAY',
      title: 'Deep-Ice Signal Receiver',
    },
    frequency_console: {
      eyebrow: 'DEEP ICE MONITORING CHAMBER · RF SPECTRUM ANALYZER',
      title: '142.8 MHz Harmonic Console',
    },
    archive_power: {
      eyebrow: 'NAVIGATION ARCHIVE VAULT · POWER JUNCTION',
      title: 'Archive Vault Power Relay',
    },
    nav_archive: {
      eyebrow: 'NAVIGATION ARCHIVE VAULT · CENTRAL PEDESTAL',
      title: 'Astrogation Core Archive Pedestal',
    },
    surface_debrief: {
      eyebrow: 'OUTPOST-04 SURFACE UPLINK · ORI DEBRIEF',
      title: 'Orbital Telemetry & Chapter 3 Debrief',
    },
  };

  const heading = headingByKind[modalKind];
  const logDef =
    modalKind === 'log_1' || modalKind === 'log_2' || modalKind === 'log_3'
      ? LOG_BY_MODAL[modalKind]
      : null;
  const logArchived = logDef
    ? underground.archivedLogIds.includes(logDef.id)
    : false;

  const progressPct = Math.round(
    ((SUBGLACIAL_SURFACE_Y - underground.elevatorY) /
      (SUBGLACIAL_SURFACE_Y - SUBGLACIAL_FLOOR_Y)) *
      100
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="underground-modal-heading"
      data-testid="underground-terminal-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#040712]/84 px-3 py-4 sm:p-6"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-2xl max-h-[88vh] rounded-sm border border-sky-400/35 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-700/60 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-mono-hud text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-sky-300 truncate">
              {heading.eyebrow}
            </div>
            <h2
              id="underground-modal-heading"
              className="font-display text-base sm:text-xl font-bold tracking-[0.06em] uppercase text-slate-50 truncate"
            >
              {heading.title}
            </h2>
          </div>

          <button
            type="button"
            data-testid="underground-modal-close"
            aria-label="Close Terminal"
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
              data-testid="underground-modal-status"
              className={`rounded-sm px-3.5 py-2.5 text-xs font-mono-hud border flex items-center gap-2 ${
                statusMessage.ok
                  ? 'bg-emerald-950/45 border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-950/45 border-amber-400/50 text-amber-200'
              }`}
            >
              {statusMessage.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* 1. Elevator Control */}
          {modalKind === 'elevator_control' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between font-mono-hud text-xs">
                  <span className="text-slate-400">HOIST PLATFORM ELEVATION</span>
                  <span className="text-sky-300 font-semibold">
                    Y = {underground.elevatorY.toFixed(1)}m · {progressPct}% DEPTH
                  </span>
                </div>
                <div className="h-2 w-full rounded-[2px] bg-[#060b18] border border-slate-700/60 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
                  />
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Stand directly on the steel hoist platform to ride smoothly across the 25-metre drill shaft between Sector-B (+7m) and the Sub-Glacial Drill Gallery (-18m).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="elevator-descend-btn"
                  onClick={() => {
                    const res = onTriggerElevator('bottom');
                    setStatusMessage({ text: res.message, ok: res.ok });
                    if (res.ok && !res.alreadyCompleted) onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  <span>Descend to Sub-Glacial Level (-18m)</span>
                </button>

                <button
                  type="button"
                  data-testid="elevator-ascend-btn"
                  onClick={() => {
                    const res = onTriggerElevator('top');
                    setStatusMessage({ text: res.message, ok: res.ok });
                    if (res.ok && !res.alreadyCompleted) onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  <span>Ascend to Sector-B Surface (+7m)</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Complex Access Terminal */}
          {modalKind === 'complex_access' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                  <Terminal className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>
                    {underground.complexAccessActivated
                      ? 'Airlock Gate Unsealed'
                      : 'Research Complex Airlock Sealed'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {underground.complexAccessActivated
                    ? 'The Research Complex bulkhead is open. Proceed north into the Central Corridor and restore power in the SW Power Control Room.'
                    : 'Helios-Four emergency interlock is holding the Research Complex gate shut at the north end of the Drill Gallery. Engage manual airlock override to enter.'}
                </p>
              </div>

              {!underground.complexAccessActivated && (
                <div className="flex justify-end pt-2 border-t border-slate-700/60">
                  <button
                    type="button"
                    data-testid="underground-complex-access-btn"
                    onClick={() => {
                      const res = onActivateComplexAccess();
                      setStatusMessage({ text: res.message, ok: res.ok });
                    }}
                    className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>Unlock Research Complex Gate</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. Lab Power Control Room */}
          {modalKind === 'lab_power' && (
            <div className="flex flex-col gap-4">
              {underground.labPowerRestored ? (
                <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                      Sub-Glacial Laboratory Power Online
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Cyan facility lighting, O₂ life-support scrubbers, all three Research Log terminals, and the Restricted Observation Chamber are now energized.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-sm bg-[#091124]/95 border border-amber-400/35 p-4 flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-amber-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                      <Zap className="w-4 h-4 text-[#f59e0b] shrink-0" aria-hidden="true" />
                      <span>Main Sub-Glacial Bus Offline</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Restoring the emergency breaker energizes subterranean O₂ life support, brings up cyan lighting across the labs, powers Terminals 1–3, and unseals the NE Restricted Observation Chamber.
                    </p>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="underground-lab-power-btn"
                      onClick={() => {
                        const res = onRestoreLabPower();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <Zap className="w-4 h-4" aria-hidden="true" />
                      <span>Restore Laboratory Power</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 4. Separate Lab Research Log Terminals (never auto-completed) */}
          {logDef && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                    <FileText className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                    <span>{logDef.roomName}</span>
                  </div>
                  <span className="font-mono-hud text-[10px] text-slate-400">
                    {logDef.timestamp}
                  </span>
                </div>
                <div className="font-mono-hud text-[11px] text-amber-300">
                  {logDef.author}
                </div>

                {!underground.labPowerRestored ? (
                  <p className="text-xs text-amber-200 leading-relaxed">
                    Terminal bus unpowered. Restore power in the SW Power Control Room before decrypting this log.
                  </p>
                ) : logArchived ? (
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                    {logDef.body}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 pt-1">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Encrypted Helios-Four terminal buffer detected: <span className="text-sky-200">{logDef.summary}</span>
                    </p>
                    <div>
                      <button
                        type="button"
                        data-testid={`underground-decrypt-${modalKind}`}
                        onClick={() => {
                          const res = onCollectLog(logDef.id);
                          setStatusMessage({ text: res.message, ok: res.ok });
                        }}
                        className="min-h-[40px] px-5 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
                      >
                        Decrypt &amp; Archive {logDef.code}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Restricted Observation Navigation Locker */}
          {modalKind === 'nav_locker' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex items-start gap-3">
                {underground.navComponentRecovered ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <Lock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="flex flex-col gap-1.5">
                  <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-slate-100">
                    {underground.navComponentRecovered
                      ? 'Navigation Component Secured'
                      : 'Encrypted Astrogation Locker'}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {underground.navComponentRecovered
                      ? 'You extracted the Helios-Four Navigation Component. The northern Sector-C Deep Monitoring bulkhead is now open.'
                      : underground.archivedLogCount >= 3 && underground.labPowerRestored
                        ? 'All 3 sub-glacial logs verified. The encrypted locker interlock has disengaged—extract the Navigation Component.'
                        : `Locked until Laboratory Power is online and all 3 Lab Terminals are decrypted (${underground.archivedLogCount}/3 logs archived).`}
                  </p>
                </div>
              </div>

              {!underground.navComponentRecovered && (
                <div className="flex justify-end pt-2 border-t border-slate-700/60">
                  <button
                    type="button"
                    data-testid="underground-recover-nav-comp-btn"
                    onClick={() => {
                      const res = onRecoverNavComponent();
                      setStatusMessage({ text: res.message, ok: res.ok });
                    }}
                    className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                  >
                    <Cpu className="w-4 h-4" aria-hidden="true" />
                    <span>Recover Navigation Component</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 6. Deep-Ice Signal Receiver (Dual Validated Path: 1 Electronic Parts OR 2 Sub-Glacial Crystals) */}
          {modalKind === 'signal_receiver' && (
            <div className="flex flex-col gap-4">
              {underground.signalReceiverRepaired ? (
                <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                      Deep-Ice Signal Receiver Operational
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Harmonic transducer repaired. Step to the Harmonic Frequency Console beside the receiver to analyze the 142.8 MHz subterranean carrier.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    The deep harmonic receiver transducer burned out during Helios-Four&apos;s final sweep. Repair it atomically using either salvaged electronics or piezoelectric Sub-Glacial Crystals harvested from nearby cave veins.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      className={`rounded-sm p-3 border flex flex-col gap-2.5 ${
                        elecCount >= 1
                          ? 'bg-emerald-950/30 border-emerald-400/45'
                          : 'bg-[#090f20]/90 border-slate-700/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <ItemIcon itemId={ItemId.ELECTRONIC_COMPONENTS} size={24} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100">
                            Path A · Electronic Parts
                          </div>
                          <div className="font-mono-hud text-[11px] text-sky-300">
                            Available: {elecCount} / 1
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="receiver-repair-electronics-btn"
                        onClick={() => {
                          const res = onRepairSignalReceiver('electronics');
                          setStatusMessage({ text: res.message, ok: res.ok });
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Repair w/ Electronics (1)</span>
                      </button>
                    </div>

                    <div
                      className={`rounded-sm p-3 border flex flex-col gap-2.5 ${
                        crystalCount >= 2
                          ? 'bg-emerald-950/30 border-emerald-400/45'
                          : 'bg-[#090f20]/90 border-slate-700/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <ItemIcon itemId={ItemId.SUBGLACIAL_CRYSTAL} size={24} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100">
                            Path B · Sub-Glacial Crystals
                          </div>
                          <div className="font-mono-hud text-[11px] text-sky-300">
                            Available: {crystalCount} / 2
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="receiver-repair-crystals-btn"
                        onClick={() => {
                          const res = onRepairSignalReceiver('crystals');
                          setStatusMessage({ text: res.message, ok: res.ok });
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Repair w/ Crystals (2)</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 7. 142.8 MHz Frequency Analyzer */}
          {modalKind === 'frequency_console' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                  <Radio className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>
                    {underground.frequencyAnalyzed
                      ? '142.8 MHz Carrier Decoded · Archive Vault Open'
                      : 'Repeating Sub-Glacial Carrier · 142.8 MHz'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {underground.frequencyAnalyzed
                    ? `Deep Signal Data archived (${deepSignalInBag > 0 ? 'in cargo' : 'recorded'}). Phase telemetry matches orbital astrogation vectors inside the Navigation Archive Vault east of this chamber.`
                    : underground.signalReceiverRepaired
                      ? 'Harmonic carrier is locked at 142.8 MHz beneath the chamber floor. Run full spectrum analysis to isolate the anomalous voice echo and unlock the Navigation Archive Vault.'
                      : 'Signal Receiver offline. Repair the Deep-Ice Signal Receiver before running carrier analysis.'}
                </p>
              </div>

              {!underground.frequencyAnalyzed && (
                <div className="flex justify-end pt-2 border-t border-slate-700/60">
                  <button
                    type="button"
                    data-testid="analyze-deep-frequency-btn"
                    onClick={() => {
                      const res = onAnalyzeDeepFrequency();
                      setStatusMessage({ text: res.message, ok: res.ok });
                      if (res.ok) onClose();
                    }}
                    className="min-h-[44px] px-6 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                  >
                    <Radio className="w-4 h-4" aria-hidden="true" />
                    <span>Analyze 142.8 MHz Signal</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 8. Archive Vault Power Relay */}
          {modalKind === 'archive_power' && (
            <div className="flex flex-col gap-4">
              {underground.archivePowerRestored ? (
                <div className="rounded-sm bg-emerald-950/40 border border-emerald-400/50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <div className="font-display text-sm font-bold uppercase tracking-[0.06em] text-emerald-200">
                      Navigation Archive Power Energized
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Step up to the central Astrogation Core Pedestal to mount the Navigation Component and recover the Lost Navigation Core.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    The Navigation Archive Vault cradle is isolated from power to keep the orbital core locked. Energize the Archive Vault relay to activate the central Astrogation Pedestal.
                  </p>
                  <div className="flex justify-end pt-2 border-t border-slate-700/60">
                    <button
                      type="button"
                      data-testid="restore-archive-power-btn"
                      onClick={() => {
                        const res = onRestoreArchivePower();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <Zap className="w-4 h-4" aria-hidden="true" />
                      <span>Restore Archive Vault Power</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 9. Astrogation Core Pedestal */}
          {modalKind === 'nav_archive' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/35 p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.06em] text-slate-100">
                    {underground.lostNavCoreRecovered
                      ? 'Lost Navigation Core Extracted'
                      : underground.navComponentInserted
                        ? 'Cradle Unlocked — Core Ready'
                        : 'Requires Navigation Component'}
                  </span>
                  <span className="font-mono-hud text-[11px] text-sky-300">
                    Navigation Component: {navCompInBag} / 1
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {underground.lostNavCoreRecovered
                    ? 'The Lost Navigation Core is secured in your cargo inventory. Return south to the drill shaft elevator and ascend to the NOVA-7 surface for ORI debriefing.'
                    : !underground.archivePowerRestored
                      ? 'Restore Archive Vault Power at the vault junction relay first.'
                      : underground.navComponentInserted
                        ? 'Navigation Component seated cleanly. Release the magnetic retention clamp to recover the Lost Navigation Core.'
                        : 'Insert the Navigation Component recovered from the Restricted Observation Chamber to unlock the main Lost Navigation Core cradle.'}
                </p>
              </div>

              {!underground.lostNavCoreRecovered && underground.archivePowerRestored && (
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-700/60">
                  {!underground.navComponentInserted ? (
                    <button
                      type="button"
                      data-testid="insert-nav-component-btn"
                      onClick={() => {
                        const res = onInsertNavComponent();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Insert Navigation Component</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="recover-lost-nav-core-btn"
                      onClick={() => {
                        const res = onRecoverLostNavCore();
                        setStatusMessage({ text: res.message, ok: res.ok });
                      }}
                      className="min-h-[44px] px-6 py-2 rounded-sm bg-sky-400 hover:bg-sky-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                    >
                      <Cpu className="w-4 h-4" aria-hidden="true" />
                      <span>Recover Lost Navigation Core</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 10. ORI Surface Debrief */}
          {modalKind === 'surface_debrief' && (
            <div className="flex flex-col gap-4">
              <div className="rounded-sm bg-[#091124]/95 border border-sky-400/40 p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.06em]">
                  <Radio className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>ORI Orbital Telemetry Analysis</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  &ldquo;Pilot, I have synchronized the Lost Navigation Core and Deep Signal Data with our orbital navigation logs. A buried sub-glacial structure beneath NOVA-7 is transmitting orbital trajectories matching Earth return corridors—yet someone knew we would arrive.&rdquo;
                </p>
              </div>

              {!underground.surfaceDebriefCompleted && (
                <div className="flex justify-end pt-2 border-t border-slate-700/60">
                  <button
                    type="button"
                    data-testid="complete-surface-debrief-btn"
                    onClick={() => {
                      const res = onCompleteSurfaceDebrief();
                      setStatusMessage({ text: res.message, ok: res.ok });
                      if (res.ok) onClose();
                    }}
                    className="min-h-[44px] px-6 py-2 rounded-sm bg-emerald-400 hover:bg-emerald-300 text-[#050814] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Confirm Debrief &amp; Complete Chapter 3</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
