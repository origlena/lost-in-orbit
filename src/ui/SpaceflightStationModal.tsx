import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eye,
  Flame,
  Gauge,
  Globe,
  Radio,
  Rocket,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { EARTH_RETURN_CORRIDOR_LABEL } from '../gameplay/launch/LaunchPrepTypes';
import { SPACEFLIGHT_STATIONS } from '../gameplay/spaceflight/SpaceflightSystem';
import {
  SpaceflightHudSnapshot,
  SpaceflightStationId,
} from '../gameplay/spaceflight/SpaceflightTypes';
import { StoryHudState } from '../gameplay/story/StoryTypes';

interface SpaceflightStationModalProps {
  activeStation: SpaceflightStationId;
  spaceflight: SpaceflightHudSnapshot;
  story: StoryHudState;
  onSelectStation: (stationId: SpaceflightStationId) => void;
  onClose: () => void;
  onInspectShipStatus: () => { ok: boolean; message: string };
  onMonitorLifeSupport: () => { ok: boolean; message: string };
  onCheckNavSystems: () => { ok: boolean; message: string };
  onBalanceCoolant: () => { ok: boolean; message: string };
  onCalibrateThrusterTrim: () => { ok: boolean; message: string };
  onVisitObservationWindow: () => { ok: boolean; message: string };
  onInspectCommsConsole: () => { ok: boolean; message: string };
  onCompareArchivedLogs: () => { ok: boolean; message: string };
  onIsolateSignalSource: () => { ok: boolean; message: string };
  onDiagnoseNavConflict: () => { ok: boolean; message: string };
  onRestoreEarthCourse: () => { ok: boolean; message: string };
  onConfirmEarthApproach: () => { ok: boolean; message: string };
  onRunFinalDiagnostics: () => { ok: boolean; message: string };
  onEstablishEarthComms: () => { ok: boolean; message: string };
  onTriggerEarthReturn: () => { ok: boolean; message: string };
}

export function SpaceflightStationModal({
  activeStation,
  spaceflight,
  story,
  onSelectStation,
  onClose,
  onInspectShipStatus,
  onMonitorLifeSupport,
  onCheckNavSystems,
  onBalanceCoolant,
  onCalibrateThrusterTrim,
  onVisitObservationWindow,
  onInspectCommsConsole,
  onCompareArchivedLogs,
  onIsolateSignalSource,
  onDiagnoseNavConflict,
  onRestoreEarthCourse,
  onConfirmEarthApproach,
  onRunFinalDiagnostics,
  onEstablishEarthComms,
  onTriggerEarthReturn,
}: SpaceflightStationModalProps) {
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const runAction = (fn: () => { ok: boolean; message: string }) => {
    const res = fn();
    setFeedback({ ok: res.ok, text: res.message });
  };

  const progressPct = Math.round(spaceflight.earthDistanceProgress * 100);
  const currentStationDef =
    SPACEFLIGHT_STATIONS.find((s) => s.id === activeStation) ??
    SPACEFLIGHT_STATIONS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Aethelgard-IV Command Deck — ${currentStationDef.name}`}
      data-testid="spaceflight-station-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#030611]/82 p-3 sm:p-5 select-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-3xl max-h-[90vh] rounded-sm border border-sky-400/40 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-700/70 bg-[#070d1e] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Rocket
              className="w-5 h-5 text-sky-300 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="font-mono-hud text-[10px] tracking-[0.14em] uppercase text-sky-300 truncate">
                AETHELGARD-IV COMMAND DECK · CH 05: THE LONG WAY HOME
              </div>
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.09em] uppercase text-slate-100 truncate">
                {currentStationDef.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="spaceflight-progress-badge"
              className="font-mono-hud text-[11px] px-2.5 py-1 rounded-sm bg-[#09142a] border border-sky-400/40 text-sky-200"
            >
              Earth Transit: {progressPct}%
            </span>
            <button
              type="button"
              aria-label="Close spacecraft station"
              data-testid="spaceflight-modal-close"
              onClick={onClose}
              className="hud-button h-9 px-3 rounded-sm flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Station Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Spacecraft deck stations"
          className="px-3 sm:px-4 py-2 border-b border-slate-700/60 bg-[#060b19] flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {SPACEFLIGHT_STATIONS.map((station) => {
            const active = station.id === activeStation;
            return (
              <button
                key={station.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`spaceflight-tab-${station.id}`}
                onClick={() => {
                  setFeedback(null);
                  onSelectStation(station.id);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-sm font-mono-hud text-[11px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/20 border border-sky-400/70 text-sky-200 font-semibold'
                    : 'bg-[#0b1327]/80 border border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                {station.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Live Feedback Banner */}
        {feedback && (
          <div
            data-testid="spaceflight-station-feedback"
            className={`px-4 py-2 font-mono-hud text-xs border-b shrink-0 ${
              feedback.ok
                ? 'bg-emerald-950/65 border-emerald-500/45 text-emerald-200'
                : 'bg-amber-950/65 border-amber-500/45 text-amber-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Active Mission Banner */}
        {story.activeMission && (
          <div className="px-4 py-2 bg-[#081226] border-b border-slate-700/50 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <span className="font-mono-hud text-[11px] text-sky-300 font-semibold">
              Active Mission: {story.activeMission.title}
            </span>
            <span className="font-mono-hud text-[11px] text-slate-300">
              {spaceflight.trajectoryStatusLabel}
            </span>
          </div>
        )}

        {/* Station Body */}
        <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-3.5">
          {/* STATION 1: COCKPIT HELM */}
          {activeStation === 'cockpit_helm' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-sm bg-[#091225] border border-sky-400/35 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Gauge
                      className="w-5 h-5 text-sky-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Primary Flight Helm &amp; Bus Telemetry
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Verify deep-space hull pressurization, reaction control thrusters, and orbital velocity along {EARTH_RETURN_CORRIDOR_LABEL}.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      spaceflight.shipStatusInspected
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {spaceflight.shipStatusInspected
                      ? 'Verified Nominal'
                      : 'Inspection Required'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">HULL &amp; SEAL</div>
                    <div className="text-emerald-300 font-semibold">
                      100% · Zero Leak
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">FLIGHT PHASE</div>
                    <div className="text-sky-200 font-semibold uppercase">
                      {spaceflight.phase.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">TRAJECTORY</div>
                    <div
                      className={
                        spaceflight.navigationConflictDetected &&
                        !spaceflight.courseCorrectionCompleted
                          ? 'text-amber-300 font-semibold'
                          : 'text-emerald-300 font-semibold'
                      }
                    >
                      {spaceflight.trajectoryStatusLabel}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="sf-btn-inspect-status"
                    onClick={() => runAction(onInspectShipStatus)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      spaceflight.shipStatusInspected
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                    }`}
                  >
                    {spaceflight.shipStatusInspected
                      ? 'Ship Status Verified'
                      : 'Inspect Ship Status'}
                  </button>
                </div>
              </div>

              {/* Mission 5.5 Earth Return Final Controls */}
              <div
                className={`rounded-sm border p-4 flex flex-col gap-3 ${
                  spaceflight.courseCorrectionCompleted
                    ? 'bg-[#091529] border-emerald-400/45'
                    : 'bg-[#080e1d]/80 border-slate-700/60 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Globe
                      className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Earth Orbital Insertion &amp; Return Sequence
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Once the Earth return corridor is restored (Mission 5.4), confirm visual and radar lock on Earth, run final pre-entry diagnostics, establish Earth DSN communications, and initiate orbital arrival.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5 flex items-center justify-between">
                    <span className="text-slate-400">1. Approach Lock</span>
                    <span
                      className={
                        spaceflight.earthApproachConfirmed
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300'
                      }
                    >
                      {spaceflight.earthApproachConfirmed ? 'CONFIRMED' : 'PENDING'}
                    </span>
                  </div>
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5 flex items-center justify-between">
                    <span className="text-slate-400">2. Final Checks</span>
                    <span
                      className={
                        spaceflight.finalDiagnosticsCompleted
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300'
                      }
                    >
                      {spaceflight.finalDiagnosticsCompleted ? 'PASSED' : 'PENDING'}
                    </span>
                  </div>
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5 flex items-center justify-between">
                    <span className="text-slate-400">3. Earth Comms</span>
                    <span
                      className={
                        spaceflight.earthCommsEstablished
                          ? 'text-emerald-300 font-semibold'
                          : 'text-amber-300'
                      }
                    >
                      {spaceflight.earthCommsEstablished ? 'LINKED' : 'PENDING'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="sf-btn-confirm-earth-approach"
                    onClick={() => runAction(onConfirmEarthApproach)}
                    className={`h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer ${
                      spaceflight.earthApproachConfirmed
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : spaceflight.courseCorrectionCompleted
                          ? 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {spaceflight.earthApproachConfirmed
                      ? 'Earth Approach Confirmed'
                      : 'Confirm Earth Approach'}
                  </button>

                  <button
                    type="button"
                    data-testid="sf-btn-final-diagnostics"
                    onClick={() => runAction(onRunFinalDiagnostics)}
                    className={`h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer ${
                      spaceflight.finalDiagnosticsCompleted
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : spaceflight.earthApproachConfirmed
                          ? 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {spaceflight.finalDiagnosticsCompleted
                      ? 'Final Diagnostics Passed'
                      : 'Run Final Diagnostics'}
                  </button>

                  <button
                    type="button"
                    data-testid="sf-btn-trigger-earth-return"
                    onClick={() => runAction(onTriggerEarthReturn)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      spaceflight.canTriggerEarthArrival
                        ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                        : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {spaceflight.earthArrivalCompleted
                      ? 'Replay Earth Arrival Sequence'
                      : 'Initiate Final Earth Return'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STATION 2: NAVIGATION CONSOLE */}
          {activeStation === 'navigation_console' && (
            <div className="flex flex-col gap-3">
              {/* Mission 5.2 Navigation Check */}
              <div className="rounded-sm bg-[#091225] border border-sky-400/35 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Compass
                      className="w-5 h-5 text-sky-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Astrogation Computer · {EARTH_RETURN_CORRIDOR_LABEL}
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Verify star-tracker alignment and confirm the Helios-Four navigation core is actively guiding trans-Saturn injection.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="sf-btn-check-nav"
                    onClick={() => runAction(onCheckNavSystems)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer shrink-0 ${
                      spaceflight.navSystemsChecked
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                    }`}
                  >
                    {spaceflight.navSystemsChecked
                      ? 'Nav Telemetry Verified'
                      : 'Verify Navigation Telemetry'}
                  </button>
                </div>
              </div>

              {/* Mission 5.4 The Last Obstacle: Trajectory Conflict & Course Correction */}
              <div
                className={`rounded-sm border p-4 flex flex-col gap-3 ${
                  spaceflight.courseCorrectionCompleted
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : spaceflight.navigationConflictDetected
                      ? 'bg-amber-950/30 border-amber-400/60'
                      : 'bg-[#080e1d]/80 border-slate-700/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        spaceflight.courseCorrectionCompleted
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Archive Vector Conflict &amp; Course Correction
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {spaceflight.courseCorrectionCompleted
                          ? 'Legacy 142.8 MHz quarantine recall vector purged. Live inertial guidance is locked onto Earth Return Corridor 04-A (+0.00° drift).'
                          : spaceflight.navigationConflictDetected
                            ? 'WARNING: The Helios-Four navigation archive contains a legacy quarantine recall loop biasing thruster trim +2.14° back toward NOVA-7. Diagnose the vector discrepancy and purge the harmonic offset.'
                            : 'Complete the 142.8 MHz carrier analysis at the Communications Console first to unlock full harmonic drift diagnostics.'}
                      </p>
                    </div>
                  </div>
                  <span
                    data-testid="sf-nav-conflict-status"
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      spaceflight.courseCorrectionCompleted
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : spaceflight.navigationConflictDiagnosed
                          ? 'bg-sky-950/80 border-sky-400/50 text-sky-300'
                          : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {spaceflight.courseCorrectionCompleted
                      ? 'Corridor 04-A Locked'
                      : spaceflight.navigationConflictDiagnosed
                        ? 'Diagnosed · Ready to Purge'
                        : 'Drift Alert (+2.14°)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">ARCHIVE VECTOR</div>
                    <div className="text-amber-300">
                      {spaceflight.courseCorrectionCompleted
                        ? 'Quarantine Loop Disabled'
                        : 'NOVA-7 Recall Bias (+2.14°)'}
                    </div>
                  </div>
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                    <div className="text-[10px] text-slate-400">EARTH CORRIDOR</div>
                    <div
                      className={
                        spaceflight.courseCorrectionCompleted
                          ? 'text-emerald-300 font-semibold'
                          : 'text-sky-200'
                      }
                    >
                      {spaceflight.courseCorrectionCompleted
                        ? '0.00° Deviation · Nominal'
                        : 'Requires Harmonic Purge'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="sf-btn-diagnose-conflict"
                    onClick={() => runAction(onDiagnoseNavConflict)}
                    className={`h-9 px-3.5 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer ${
                      spaceflight.navigationConflictDiagnosed
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : spaceflight.signalMysteryResolved
                          ? 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {spaceflight.navigationConflictDiagnosed
                      ? 'Conflict Diagnosed'
                      : '1. Diagnose Trajectory Conflict'}
                  </button>

                  <button
                    type="button"
                    data-testid="sf-btn-restore-course"
                    onClick={() => runAction(onRestoreEarthCourse)}
                    className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                      spaceflight.courseCorrectionCompleted
                        ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                        : spaceflight.navigationConflictDiagnosed
                          ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                          : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    {spaceflight.courseCorrectionCompleted
                      ? 'Earth Return Course Restored'
                      : '2. Purge Offset & Restore Earth Course'}
                  </button>

                  {spaceflight.courseCorrectionCompleted &&
                    !spaceflight.earthApproachConfirmed && (
                      <button
                        type="button"
                        data-testid="sf-btn-nav-confirm-earth"
                        onClick={() => runAction(onConfirmEarthApproach)}
                        className="h-9 px-4 rounded-sm bg-emerald-400 hover:bg-emerald-300 text-[#050814] font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
                      >
                        Confirm Earth Approach Corridor
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}

          {/* STATION 3: COMMUNICATIONS CONSOLE */}
          {activeStation === 'comms_console' && (
            <div className="flex flex-col gap-3">
              {/* Mission 5.3 The Signal */}
              <div
                className={`rounded-sm border p-4 flex flex-col gap-3 ${
                  spaceflight.signalMysteryResolved
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : 'bg-[#091225] border-amber-400/45'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Radio
                      className="w-5 h-5 text-amber-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        142.8 MHz Sub-Harmonic Carrier Analyzer
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Investigate the repeating 142.8 MHz anomaly resonating inside the recovered Helios-Four Navigation Core by correlating it with your archived Outpost-04 and Sub-Glacial research logs.
                      </p>
                    </div>
                  </div>
                  <span
                    data-testid="sf-signal-status"
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      spaceflight.signalMysteryResolved
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {spaceflight.signalStatusLabel}
                  </span>
                </div>

                {/* 3-Step Signal Analysis Pipeline */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                  <button
                    type="button"
                    data-testid="sf-btn-inspect-comms"
                    onClick={() => runAction(onInspectCommsConsole)}
                    className={`p-2.5 rounded-sm border text-left cursor-pointer transition-colors ${
                      spaceflight.commsConsoleInspected
                        ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                        : 'bg-[#0b152b] hover:bg-[#112040] border-sky-400/50 text-sky-200'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400">STEP 1</div>
                    <div className="font-bold mt-0.5">
                      {spaceflight.commsConsoleInspected
                        ? '✓ Carrier Inspected'
                        : '1. Inspect 142.8 MHz Carrier'}
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="sf-btn-compare-logs"
                    onClick={() => runAction(onCompareArchivedLogs)}
                    className={`p-2.5 rounded-sm border text-left cursor-pointer transition-colors ${
                      spaceflight.archivedLogsCompared
                        ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                        : spaceflight.commsConsoleInspected
                          ? 'bg-[#0b152b] hover:bg-[#112040] border-sky-400/50 text-sky-200'
                          : 'bg-[#070d1c] border-slate-700/60 text-slate-400'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400">STEP 2</div>
                    <div className="font-bold mt-0.5">
                      {spaceflight.archivedLogsCompared
                        ? '✓ Helios-Four Logs Matched'
                        : '2. Compare Archived Logs'}
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="sf-btn-isolate-signal"
                    onClick={() => runAction(onIsolateSignalSource)}
                    className={`p-2.5 rounded-sm border text-left cursor-pointer transition-colors ${
                      spaceflight.signalSourceIsolated
                        ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                        : spaceflight.archivedLogsCompared
                          ? 'bg-[#f59e0b] hover:bg-amber-400 border-amber-300 text-[#050814]'
                          : 'bg-[#070d1c] border-slate-700/60 text-slate-400'
                    }`}
                  >
                    <div
                      className={`text-[10px] ${
                        !spaceflight.signalSourceIsolated &&
                        spaceflight.archivedLogsCompared
                          ? 'text-slate-900 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      STEP 3
                    </div>
                    <div className="font-bold mt-0.5">
                      {spaceflight.signalSourceIsolated
                        ? '✓ Phase Isolated & Resolved'
                        : '3. Isolate Carrier & Decode'}
                    </div>
                  </button>
                </div>

                {/* Resolved Mystery Summary */}
                {spaceflight.signalMysteryResolved && (
                  <div
                    data-testid="sf-signal-resolution-card"
                    className="rounded-sm bg-[#061020] border border-sky-400/40 p-3 flex flex-col gap-1.5 text-xs"
                  >
                    <div className="font-mono-hud text-[11px] uppercase tracking-wider text-sky-300 font-semibold">
                      DECODED ORIGIN: HELIOS-FOUR QUARANTINE TRANSPONDER + GLACIAL LATTICE ECHO
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      Before evacuating Sector-B, Chief Engineer Vance locked Outpost-04&apos;s sub-glacial transducer into a 142.8 MHz automated quarantine loop (
                      <span className="text-amber-200 italic">
                        &quot;...do not follow the signal...&quot;
                      </span>
                      ) so rescue craft would not descend into the fracturing ice shelf. Over six years, NOVA-7&apos;s piezoluminescent Aether Crystal lattice amplified that carrier into orbit — the exact harmonic resonance that destabilized your ship&apos;s approach and echoed your own boarding telemetry back as{' '}
                      <span className="text-amber-200 italic">
                        &quot;...you came back...&quot;
                      </span>
                      .
                    </p>
                  </div>
                )}
              </div>

              {/* Mission 5.5 Earth Communications Link */}
              <div className="rounded-sm bg-[#091225] border border-sky-400/35 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                    High-Gain Earth Deep Space Network (DSN) Link
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Transmit Aethelgard-IV identification and the complete Helios-Four archive to Earth Orbital Control once final pre-entry diagnostics pass.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="sf-btn-earth-comms"
                  onClick={() => runAction(onEstablishEarthComms)}
                  className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer shrink-0 ${
                    spaceflight.earthCommsEstablished
                      ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                      : spaceflight.finalDiagnosticsCompleted
                        ? 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                        : 'bg-slate-800 text-slate-300 border border-slate-600/70'
                  }`}
                >
                  {spaceflight.earthCommsEstablished
                    ? 'Earth DSN Handshake Locked'
                    : 'Establish Earth Comms Link'}
                </button>
              </div>
            </div>
          )}

          {/* STATION 4: ENGINEERING STATION */}
          {activeStation === 'engineering_station' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-sm bg-[#091225] border border-sky-400/35 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <Flame
                      className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                        Propulsion Trim &amp; Cryogenic Coolant Loop
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Perform in-flight engineering maintenance: equalize cryogenic coolant flow across Port/Starboard plasma jackets and calibrate aft thruster gimbal trim for interplanetary cruise.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                      spaceflight.engineeringMaintenanceDone
                        ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                        : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                    }`}
                  >
                    {spaceflight.engineeringMaintenanceDone
                      ? 'Maintenance Complete'
                      : 'Calibration Required'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-700/50">
                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-3 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="font-mono-hud text-[10px] text-slate-400">
                        SUBSYSTEM 1 · THERMAL LOOP
                      </div>
                      <div className="font-display text-xs font-bold uppercase text-slate-100 mt-0.5">
                        Cryogenic Coolant Routing
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        Balance secondary manifold pressure to 4.2 MPa across both fusion coils.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="sf-btn-balance-coolant"
                      onClick={() => runAction(onBalanceCoolant)}
                      className={`h-9 px-3 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer ${
                        spaceflight.coolantRoutingBalanced
                          ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                          : 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                      }`}
                    >
                      {spaceflight.coolantRoutingBalanced
                        ? '✓ Coolant Loop Balanced'
                        : 'Equalize Coolant Pressure'}
                    </button>
                  </div>

                  <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-3 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="font-mono-hud text-[10px] text-slate-400">
                        SUBSYSTEM 2 · VECTOR GIMBALS
                      </div>
                      <div className="font-display text-xs font-bold uppercase text-slate-100 mt-0.5">
                        Aft Thruster Gimbal Trim
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        Zero out post-ascent thrust vector vibration to 0.00° axial alignment.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="sf-btn-calibrate-thrusters"
                      onClick={() => runAction(onCalibrateThrusterTrim)}
                      className={`h-9 px-3 rounded-sm font-display text-xs font-bold uppercase tracking-[0.07em] cursor-pointer ${
                        spaceflight.thrusterTrimCalibrated
                          ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                          : 'bg-[#f59e0b] hover:bg-amber-400 text-[#050814]'
                      }`}
                    >
                      {spaceflight.thrusterTrimCalibrated
                        ? '✓ Gimbal Trim Calibrated'
                        : 'Calibrate Thruster Trim'}
                    </button>
                  </div>
                </div>

                {spaceflight.earthApproachConfirmed && (
                  <div className="flex justify-end pt-2 border-t border-slate-700/50">
                    <button
                      type="button"
                      data-testid="sf-btn-eng-final-diagnostics"
                      onClick={() => runAction(onRunFinalDiagnostics)}
                      className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                        spaceflight.finalDiagnosticsCompleted
                          ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                          : 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                      }`}
                    >
                      {spaceflight.finalDiagnosticsCompleted
                        ? 'Final Drive Diagnostics Verified'
                        : 'Run Final Pre-Entry Diagnostics'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STATION 5: LIFE SUPPORT PANEL */}
          {activeStation === 'life_support_panel' && (
            <div className="rounded-sm bg-[#091225] border border-emerald-400/40 p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                      Closed-Loop Cabin Life Support &amp; O₂ Scrubbers
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Verify regenerative CO₂ scrubbers, N₂/O₂ partial pressure, and cabin thermal regulation for the trans-Saturn cruise.
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                    spaceflight.lifeSupportMonitored
                      ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                      : 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                  }`}
                >
                  {spaceflight.lifeSupportMonitored ? 'Verified' : 'Unchecked'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                  <div className="text-[10px] text-slate-400">CABIN PRESSURE</div>
                  <div className="text-emerald-300 font-semibold">
                    101.3 kPa · 21.0% O₂
                  </div>
                </div>
                <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                  <div className="text-[10px] text-slate-400">CO₂ SCRUBBERS</div>
                  <div className="text-emerald-300 font-semibold">
                    Dual-Loop 99.8% Eff.
                  </div>
                </div>
                <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                  <div className="text-[10px] text-slate-400">SUIT O₂ RESERVE</div>
                  <div className="text-sky-200 font-semibold">
                    100% Continuous Refill
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-700/50">
                <button
                  type="button"
                  data-testid="sf-btn-monitor-lifesupport"
                  onClick={() => runAction(onMonitorLifeSupport)}
                  className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                    spaceflight.lifeSupportMonitored
                      ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-[#050814]'
                  }`}
                >
                  {spaceflight.lifeSupportMonitored
                    ? 'Life Support Telemetry Logged'
                    : 'Verify Life Support Telemetry'}
                </button>
              </div>
            </div>
          )}

          {/* STATION 6: OBSERVATION WINDOW */}
          {activeStation === 'observation_window' && (
            <div className="rounded-sm bg-[#091225] border border-sky-400/40 p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-start gap-2.5">
                  <Eye
                    className="w-5 h-5 text-sky-300 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-100">
                      Forward Canopy &amp; Starboard Observation Viewport
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Observe Saturn&apos;s sunlit ring plane receding to port while the blue-and-white crescent of Earth grows steadily brighter dead ahead along the return trajectory.
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono-hud text-[10px] uppercase px-2 py-0.5 rounded-[2px] border ${
                    spaceflight.observationWindowVisited
                      ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                      : 'bg-sky-950/80 border-sky-400/50 text-sky-300'
                  }`}
                >
                  {spaceflight.observationWindowVisited
                    ? 'Visual Lock Logged'
                    : 'Observation Ready'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-hud text-xs pt-2 border-t border-slate-700/50">
                <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                  <div className="text-[10px] text-slate-400">ASTERN / PORT</div>
                  <div className="text-amber-200 font-semibold">
                    Saturn System &amp; NOVA-7 (Receding)
                  </div>
                </div>
                <div className="rounded-sm bg-[#060c1a] border border-slate-700/60 p-2.5">
                  <div className="text-[10px] text-slate-400">FORWARD VECTOR</div>
                  <div className="text-sky-200 font-semibold">
                    Sol-3 / Earth ({progressPct}% Transit Complete)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-700/50">
                <button
                  type="button"
                  data-testid="sf-btn-observe-stars"
                  onClick={() => runAction(onVisitObservationWindow)}
                  className={`h-9 px-4 rounded-sm font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer ${
                    spaceflight.observationWindowVisited
                      ? 'bg-emerald-900/60 border border-emerald-400/50 text-emerald-200'
                      : 'bg-sky-400 hover:bg-sky-300 text-[#050814]'
                  }`}
                >
                  {spaceflight.observationWindowVisited
                    ? 'Optical Tracking Logged'
                    : 'Log Visual Observation of Earth & Saturn'}
                </button>
              </div>
            </div>
          )}

          {/* Quick Station Status Footer Bar */}
          <div className="rounded-sm bg-[#060b17] border border-slate-800 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono-hud text-[10px]">
            <div className="flex items-center gap-1.5">
              <Activity
                className={`w-3.5 h-3.5 shrink-0 ${
                  spaceflight.shipStatusInspected
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              />
              <span className="truncate">
                Helm: {spaceflight.shipStatusInspected ? 'OK' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck
                className={`w-3.5 h-3.5 shrink-0 ${
                  spaceflight.lifeSupportMonitored
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              />
              <span className="truncate">
                O₂: {spaceflight.lifeSupportMonitored ? 'OK' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Sliders
                className={`w-3.5 h-3.5 shrink-0 ${
                  spaceflight.engineeringMaintenanceDone
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              />
              <span className="truncate">
                Eng: {spaceflight.engineeringMaintenanceDone ? 'OK' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Radio
                className={`w-3.5 h-3.5 shrink-0 ${
                  spaceflight.signalMysteryResolved
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              />
              <span className="truncate">
                142.8: {spaceflight.signalMysteryResolved ? 'Decoded' : 'Active'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Compass
                className={`w-3.5 h-3.5 shrink-0 ${
                  spaceflight.courseCorrectionCompleted
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              />
              <span className="truncate">
                Course: {spaceflight.courseCorrectionCompleted ? 'Locked' : 'Check'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
