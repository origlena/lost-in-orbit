import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Database,
  Film,
  Play,
  PlusCircle,
  Rocket,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import { PersistenceHudState } from '../gameplay/persistence/PersistenceTypes';
import { TitleEmblem } from './TitleEmblem';

interface MainMenuProps {
  persistence: PersistenceHudState;
  onContinueGame: () => void;
  onStartNewWorld: () => void;
  onReplayPrologue: () => void;
  onOpenSettings: () => void;
  onOpenUiPreview?: () => void;
  onDismissNotice: () => void;
}

function formatSaveTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function MainMenu({
  persistence,
  onContinueGame,
  onStartNewWorld,
  onReplayPrologue,
  onOpenSettings,
  onOpenUiPreview,
  onDismissNotice,
}: MainMenuProps) {
  const [confirmingNewWorld, setConfirmingNewWorld] = useState(false);
  const [showCredits, setShowCredits] = useState(false);

  const hasValidSave = persistence.hasSave && persistence.saveSummary !== null;
  const summary = persistence.saveSummary;

  const handleNewWorldClick = () => {
    if (hasValidSave) {
      setConfirmingNewWorld(true);
    } else {
      onStartNewWorld();
    }
  };

  const handleConfirmNewWorld = () => {
    setConfirmingNewWorld(false);
    onStartNewWorld();
  };

  return (
    <div
      data-testid="main-menu"
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between overflow-hidden"
    >
      {/* Left-side deep space gradient scrim leaving the right 55% clear for the enlarged Aethelgard-IV spacecraft, landing pod, astronaut, and ringed Saturn */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-full sm:w-[54%] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(4,7,18,0.92) 0%, rgba(5,9,22,0.68) 62%, rgba(5,9,22,0) 100%)',
        }}
      />

      {/* Top mission telemetry header bar */}
      <div className="relative z-10 px-5 sm:px-12 pt-5 sm:pt-7 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono-hud tracking-[0.14em] text-sky-200/95 uppercase hud-text-shadow truncate">
          <span className="inline-block w-2 h-2 rounded-full bg-[#f59e0b]" />
          <span className="truncate">
            AETHELGARD-IV EXPEDITION · NOVA-7 · SATURN SECTOR
          </span>
        </div>
        {!persistence.storageAvailable && (
          <div
            data-testid="menu-storage-unavailable"
            className="pointer-events-auto px-2.5 py-1 rounded-sm bg-amber-950/90 border border-amber-400/50 text-amber-200 font-mono-hud text-[11px] flex items-center gap-1.5 shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Storage Offline</span>
          </div>
        )}
      </div>

      {/* Left-third hero composition */}
      <main className="relative z-10 px-5 sm:px-12 max-w-xl flex flex-col items-start gap-4 sm:gap-5">
        <TitleEmblem />

        <p className="text-xs sm:text-sm text-slate-200/95 leading-relaxed max-w-md hud-text-shadow">
          Stranded on the frozen Saturnian moon NOVA-7 after a catastrophic deep-space
          transit failure. Scavenge sub-glacial minerals, construct pressurized
          habitats, decode the Outpost-04 archive, and restore the{' '}
          <span className="text-sky-300 font-semibold">Aethelgard-IV</span> for
          the long journey back to Earth.
        </p>

        {/* Recovery or Error Notice Banner */}
        {persistence.recoveryNotice && (
          <div
            role="status"
            data-testid="menu-recovery-notice"
            className="pointer-events-auto w-full max-w-md rounded-sm px-3.5 py-2.5 bg-sky-950/92 border border-sky-400/60 text-sky-100 text-xs flex items-start justify-between gap-2.5"
          >
            <div className="flex items-start gap-2">
              <Database className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{persistence.recoveryNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={onDismissNotice}
              className="text-sky-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {persistence.errorMessage && (
          <div
            role="alert"
            data-testid="menu-save-error"
            className="pointer-events-auto w-full max-w-md rounded-sm px-3.5 py-2.5 bg-red-950/92 border border-red-400/60 text-red-100 text-xs flex items-start justify-between gap-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{persistence.errorMessage}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={onDismissNotice}
              className="text-red-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Saved Expedition Telemetry Dossier Card */}
        {hasValidSave && summary && (
          <div
            data-testid="menu-save-summary"
            className="pointer-events-auto hud-panel w-full max-w-md rounded-sm px-3.5 py-3 flex flex-col gap-1.5 border-l-2 border-l-[#f59e0b]"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-hud">
              <span className="text-sky-300 uppercase tracking-wider font-bold truncate flex items-center gap-1.5">
                <Rocket className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {summary.chapterTitle
                    ? `Ch ${summary.chapterNumber ?? 1}: ${summary.chapterTitle}`
                    : 'Saved Expedition Ready'}
                </span>
              </span>
              <span className="text-slate-400 shrink-0">
                {formatSaveTimestamp(summary.updatedAt)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-hud text-slate-300">
              {summary.campaignCompleted && (
                <>
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-emerald-950/90 border border-emerald-400/60 text-emerald-300 font-bold uppercase text-[10px]">
                    Campaign Complete
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                </>
              )}
              {!summary.campaignCompleted && summary.inSpaceflight && (
                <>
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-sky-950/90 border border-sky-400/60 text-sky-200 font-bold uppercase text-[10px]">
                    Deep Space Transit
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                </>
              )}
              {summary.missionTitle && (
                <>
                  <span className="text-sky-200">{summary.missionTitle}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                </>
              )}
              <span>Seed #{summary.seed}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                Ship {summary.repairedSystemsCount}/{summary.totalSystemsCount}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Structures {summary.structureCount}</span>
              {summary.modificationCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>Edits {summary.modificationCount}</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Primary & Secondary Action Buttons */}
        <div className="pointer-events-auto flex flex-col gap-2.5 w-full max-w-md">
          <div className="flex flex-wrap items-center gap-2.5">
            {hasValidSave ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  data-testid="menu-continue"
                  onClick={onContinueGame}
                  className="min-h-[48px] px-7 py-3 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#050814] font-display font-bold text-sm sm:text-base tracking-[0.12em] uppercase transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>Continue</span>
                </button>

                <button
                  type="button"
                  data-testid="menu-new-world"
                  onClick={handleNewWorldClick}
                  className="hud-button min-h-[48px] px-4 sm:px-5 py-3 rounded-sm font-display font-semibold text-sm tracking-[0.1em] uppercase text-slate-100 hover:text-white cursor-pointer whitespace-nowrap flex items-center gap-2"
                >
                  <PlusCircle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>New World</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-start="true"
                data-testid="menu-new-world"
                onClick={handleNewWorldClick}
                className="min-h-[48px] px-8 py-3 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#050814] font-display font-bold text-base tracking-[0.12em] uppercase transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>New World</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="menu-replay-prologue"
              onClick={onReplayPrologue}
              className="hud-button min-h-[42px] px-3.5 py-2 rounded-sm font-display font-semibold text-xs tracking-[0.08em] uppercase text-sky-200 hover:text-white cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
              <span>Replay Prologue</span>
            </button>

            <button
              type="button"
              data-testid="menu-settings"
              onClick={onOpenSettings}
              className="hud-button min-h-[42px] px-3.5 py-2 rounded-sm font-display font-semibold text-xs tracking-[0.08em] uppercase text-slate-200 hover:text-white cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              data-testid="menu-credits"
              onClick={() => setShowCredits(true)}
              className="hud-button min-h-[42px] px-3.5 py-2 rounded-sm font-display font-semibold text-xs tracking-[0.08em] uppercase text-slate-200 hover:text-white cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <Award className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Credits</span>
            </button>

            {onOpenUiPreview && (
              <button
                type="button"
                data-testid="menu-ui-preview"
                onClick={onOpenUiPreview}
                className="hud-button min-h-[42px] px-3.5 py-2 rounded-sm font-display font-semibold text-xs tracking-[0.08em] uppercase text-[#67d4e8] hover:text-white cursor-pointer whitespace-nowrap flex items-center gap-1.5"
              >
                <span>Interface Preview</span>
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Bottom control-hint & vessel specification strip */}
      <footer className="relative z-10 px-5 sm:px-12 pb-5 sm:pb-6 pt-8 bg-gradient-to-t from-[#040712]/90 via-[#040712]/55 to-transparent flex flex-wrap items-center justify-between gap-3 text-[11px] sm:text-xs text-slate-200/95 hud-text-shadow">
        <span className="font-mono-hud tracking-wide">
          WASD Move · Drag or Middle-Click Look · Space Jump · F Interact · E Cargo · B Build · Esc Pause
        </span>
        <span className="hidden md:inline font-mono-hud text-[11px] text-sky-300/95 uppercase tracking-[0.12em]">
          CAMPAIGN: THE LONG WAY HOME · CHAPTERS I–V
        </span>
      </footer>

      {/* Explicit New World Overwrite Confirmation Dialog */}
      {confirmingNewWorld && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-world-confirm-heading"
          data-testid="new-world-confirm"
          className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center bg-[#050814]/84 px-4"
        >
          <div className="hud-panel w-full max-w-sm rounded-sm p-6 flex flex-col gap-4 border border-amber-400/55">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-5 h-5 text-[#f59e0b] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <h2
                  id="new-world-confirm-heading"
                  className="font-display text-lg font-bold tracking-[0.06em] uppercase text-slate-50"
                >
                  Start New World?
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Starting a new expedition generates a fresh exoplanet seed and
                  replaces your active world save (Seed #{summary?.seed}). All
                  structures, storage cargo, and spacecraft repairs in this slot
                  will be reset.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                data-testid="cancel-new-world"
                onClick={() => setConfirmingNewWorld(false)}
                className="hud-button min-h-[42px] px-4 py-2 rounded-sm text-xs font-display font-semibold tracking-[0.08em] uppercase text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-new-world"
                onClick={handleConfirmNewWorld}
                className="min-h-[42px] px-4 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-xs tracking-[0.08em] uppercase cursor-pointer"
              >
                Start New World
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Campaign & Engineering Credits Modal */}
      {showCredits && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="credits-modal-heading"
          data-testid="credits-modal"
          className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center bg-[#050814]/86 px-4 py-6"
        >
          <div className="hud-panel w-full max-w-md rounded-sm p-6 flex flex-col gap-4 border border-sky-400/50">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-700/60">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-[#f59e0b]" aria-hidden="true" />
                <div>
                  <h2
                    id="credits-modal-heading"
                    className="font-display text-lg font-bold tracking-[0.08em] uppercase text-slate-50"
                  >
                    Lost in Orbit — Credits
                  </h2>
                  <p className="font-mono-hud text-[11px] text-sky-300 uppercase">
                    Campaign: The Long Way Home
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="credits-close"
                aria-label="Close credits"
                onClick={() => setShowCredits(false)}
                className="hud-button w-8 h-8 rounded-sm flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs text-slate-300 leading-relaxed">
              <div className="bg-[#070d1d]/90 border border-slate-700/50 rounded-sm p-3 flex flex-col gap-1">
                <span className="font-mono-hud text-[10px] uppercase tracking-wider text-amber-300">
                  Five-Chapter Story Campaign
                </span>
                <span className="text-slate-100 font-semibold">
                  Ch 1: Alone on NOVA-7 · Ch 2: The Silent Outpost · Ch 3: Beneath the Ice · Ch 4: The Last Hope · Ch 5: The Long Way Home
                </span>
              </div>

              <div className="bg-[#070d1d]/90 border border-slate-700/50 rounded-sm p-3 flex flex-col gap-1">
                <span className="font-mono-hud text-[10px] uppercase tracking-wider text-sky-300">
                  Engine &amp; 3D Architecture
                </span>
                <span>
                  Custom Three.js Hybrid Voxel + Composite 3D Spacecraft Engine,
                  Procedural Aerospace Surface Maps, VoxelPhysics, &amp; IndexedDB
                  SaveGameV8 Persistence.
                </span>
              </div>

              <div className="bg-[#070d1d]/90 border border-slate-700/50 rounded-sm p-3 flex flex-col gap-1">
                <span className="font-mono-hud text-[10px] uppercase tracking-wider text-emerald-300">
                  Voice &amp; Atmospheric Audio
                </span>
                <span>
                  Web Audio API Procedural Soundscape Synthesizer &amp; Synchronized
                  ORI Suit AI / Astronaut Dialogue System.
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                data-testid="credits-done"
                onClick={() => setShowCredits(false)}
                className="min-h-[40px] px-5 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-xs tracking-[0.1em] uppercase cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
