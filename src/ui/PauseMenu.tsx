import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Save,
  Sliders,
} from 'lucide-react';
import { CameraMode, Vec3 } from '../engine/types';
import { PersistenceHudState } from '../gameplay/persistence/PersistenceTypes';
import { TUTORIAL_DEFINITIONS } from '../gameplay/story/CampaignData';
import { StoryHudState, TutorialStepId } from '../gameplay/story/StoryTypes';

interface PauseMenuProps {
  cameraMode: CameraMode;
  muted: boolean;
  touchControlsEnabled: boolean;
  coords: Vec3;
  persistence: PersistenceHudState;
  story: StoryHudState;
  onResume: () => void;
  onSaveGame: () => Promise<{ ok: boolean; message?: string }>;
  onOpenJournal: () => void;
  onOpenSettings: () => void;
  onReplayTutorial: (id: TutorialStepId) => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onReturnToMenu: () => void;
}

function formatSavedTime(ts: number | null): string {
  if (!ts) return 'Not saved yet';
  try {
    return new Date(ts).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export function PauseMenu({
  cameraMode,
  muted,
  touchControlsEnabled,
  coords,
  persistence,
  story,
  onResume,
  onSaveGame,
  onOpenJournal,
  onOpenSettings,
  onReplayTutorial,
  onToggleCamera,
  onToggleMute,
  onToggleTouchControls,
  onReturnToMenu,
}: PauseMenuProps) {
  const [manualResult, setManualResult] = useState<'idle' | 'saved' | 'failed'>(
    'idle'
  );
  const [manualError, setManualError] = useState<string | null>(null);
  const [showTutorials, setShowTutorials] = useState(false);

  const cameraLabel =
    cameraMode === CameraMode.FIRST_PERSON ? 'First-Person' : 'Third-Person';

  const isSaving = persistence.status === 'saving';
  const storageUnavailable = !persistence.storageAvailable;

  const handleSaveClick = async () => {
    if (isSaving || storageUnavailable) return;
    setManualResult('idle');
    setManualError(null);
    const res = await onSaveGame();
    if (res.ok) {
      setManualResult('saved');
    } else {
      setManualResult('failed');
      setManualError(res.message ?? 'Save failed. Please retry.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-menu-heading"
      data-testid="pause-menu"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#050814]/75 px-4 py-4 overflow-y-auto"
    >
      <div className="hud-panel w-full max-w-sm rounded-sm p-5 sm:p-6 flex flex-col gap-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex flex-col gap-1">
          <div className="font-mono-hud text-[10px] tracking-[0.14em] uppercase text-sky-300">
            Ch {story.currentChapterNumber} · {story.currentChapterTitle}
          </div>
          <h2
            id="pause-menu-heading"
            className="font-display text-2xl font-bold tracking-[0.08em] uppercase text-slate-50"
          >
            Paused
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-hud text-slate-400">
            <span>{cameraLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              X {coords.x} / Y {coords.y} / Z {coords.z}
            </span>
          </div>
          <div
            data-testid="pause-last-saved"
            className="text-[11px] font-mono-hud text-slate-400"
          >
            {storageUnavailable
              ? 'Local browser storage unavailable'
              : `Last saved: ${formatSavedTime(persistence.lastSavedAt)}`}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[44px] w-full px-5 py-2.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Resume
          </button>

          <button
            type="button"
            data-testid="pause-save-game"
            disabled={isSaving || storageUnavailable}
            onClick={() => void handleSaveClick()}
            className={`hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between transition-colors ${
              isSaving || storageUnavailable
                ? 'opacity-70 cursor-not-allowed'
                : 'cursor-pointer'
            }`}
          >
            <span className="flex items-center gap-2">
              {isSaving ? (
                <Loader2
                  className="w-4 h-4 text-sky-300 animate-spin"
                  aria-hidden="true"
                />
              ) : manualResult === 'saved' ? (
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : manualResult === 'failed' ? (
                <AlertTriangle
                  className="w-4 h-4 text-red-400"
                  aria-hidden="true"
                />
              ) : (
                <Save className="w-4 h-4 text-sky-300" aria-hidden="true" />
              )}
              <span>
                {isSaving
                  ? 'Saving...'
                  : manualResult === 'failed'
                    ? 'Retry Save'
                    : 'Save Game'}
              </span>
            </span>
            <span
              data-testid="pause-save-status"
              className={`font-mono-hud text-xs ${
                isSaving
                  ? 'text-sky-300'
                  : manualResult === 'saved'
                    ? 'text-emerald-300'
                    : manualResult === 'failed'
                      ? 'text-red-300'
                      : 'text-slate-400'
              }`}
            >
              {isSaving
                ? 'Writing...'
                : manualResult === 'saved'
                  ? 'Saved'
                  : manualResult === 'failed'
                    ? 'Save failed'
                    : storageUnavailable
                      ? 'Offline'
                      : persistence.status === 'saved'
                        ? 'Synced'
                        : 'Ready'}
            </span>
          </button>

          {(manualError || persistence.errorMessage) && (
            <div
              role="alert"
              data-testid="pause-save-error"
              className="px-3 py-2 rounded-sm bg-red-950/85 border border-red-400/50 text-red-200 font-mono-hud text-[11px]"
            >
              {manualError ?? persistence.errorMessage}
            </div>
          )}

          <button
            type="button"
            data-testid="pause-open-journal"
            onClick={onOpenJournal}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-300" aria-hidden="true" />
              <span>Mission Journal</span>
            </span>
            <span className="font-mono-hud text-xs text-sky-300">
              {story.unlockedJournalIds.length} Logs
            </span>
          </button>

          <button
            type="button"
            data-testid="pause-settings"
            onClick={onOpenSettings}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#f59e0b]" aria-hidden="true" />
              <span>Settings</span>
            </span>
            <span className="font-mono-hud text-xs text-slate-400">
              Audio &amp; Controls
            </span>
          </button>

          <button
            type="button"
            data-testid="pause-tutorials-toggle"
            aria-expanded={showTutorials}
            onClick={() => setShowTutorials((v) => !v)}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span>Tutorial Archive</span>
            <span className="flex items-center gap-1.5 font-mono-hud text-xs text-slate-300">
              <span>
                {story.completedTutorialIds.length}/{TUTORIAL_DEFINITIONS.length}
              </span>
              {showTutorials ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </span>
          </button>

          {showTutorials && (
            <div
              data-testid="pause-tutorials-list"
              className="rounded-sm bg-[#070d1c]/90 border border-slate-700/60 p-2 max-h-44 overflow-y-auto flex flex-col gap-1"
            >
              {TUTORIAL_DEFINITIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onReplayTutorial(t.id)}
                  className="w-full px-2.5 py-1.5 rounded-sm text-left text-xs hover:bg-sky-900/35 flex items-center justify-between gap-2 cursor-pointer text-slate-200"
                >
                  <span className="truncate">
                    {t.order}. {t.title}
                  </span>
                  <span className="font-mono-hud text-[10px] text-sky-300 flex items-center gap-1 shrink-0">
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Replay
                  </span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCamera}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span>Switch Camera</span>
            <span className="font-mono-hud text-xs text-[#f59e0b]">
              {cameraLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span>Audio</span>
            <span className="font-mono-hud text-xs text-slate-300">
              {muted ? 'Muted' : 'On'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pause-toggle-touch"
            onClick={onToggleTouchControls}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between cursor-pointer"
          >
            <span>Touch Controls</span>
            <span
              className={`font-mono-hud text-xs ${
                touchControlsEnabled ? 'text-sky-300' : 'text-slate-400'
              }`}
            >
              {touchControlsEnabled ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pause-return-menu"
            onClick={onReturnToMenu}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium text-slate-300 hover:text-white cursor-pointer mt-1"
          >
            Save &amp; Return to Menu
          </button>
        </div>

        <div className="text-center font-mono-hud text-[11px] text-slate-400">
          Press Esc or P to resume
        </div>
      </div>
    </div>
  );
}

