import { AlertTriangle, DoorOpen, FastForward, Radio, ShieldAlert } from 'lucide-react';
import { CinematicHudState } from '../gameplay/story/StoryTypes';

interface CinematicOverlayProps {
  cinematic: CinematicHudState;
  subtitlesEnabled: boolean;
  pointerLocked: boolean;
  onActivatePodControls: () => void;
  onSkip: () => void;
}

export function CinematicOverlay({
  cinematic,
  subtitlesEnabled,
  pointerLocked,
  onActivatePodControls,
  onSkip,
}: CinematicOverlayProps) {
  if (!cinematic.active) return null;

  const isAwakening =
    cinematic.awakeningStage !== 'none' &&
    cinematic.awakeningStage !== 'blackout';

  return (
    <div
      data-testid="cinematic-overlay"
      data-awakening-stage={cinematic.awakeningStage}
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between select-none overflow-hidden"
    >
      {/* Awakening vision vignette & red emergency rim (zero backdrop-filter over WebGL) */}
      {cinematic.awakeningVignette > 0.01 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            opacity: cinematic.awakeningVignette,
            background:
              'radial-gradient(ellipse at center, rgba(5,8,20,0) 42%, rgba(28,8,12,0.72) 82%, rgba(4,6,14,0.96) 100%)',
          }}
        />
      )}

      {/* Smooth blackout veil for orbital fade-in, crash blackout & pod exit */}
      {cinematic.blackoutOpacity > 0.01 && (
        <div
          aria-hidden="true"
          data-testid="cinematic-blackout"
          className="fixed inset-0 bg-[#02040a] pointer-events-none transition-opacity duration-150"
          style={{ opacity: cinematic.blackoutOpacity }}
        />
      )}

      {/* Top letterbox bar + location stamp + Skip button */}
      <div className="relative z-10 bg-[#03060f]/94 border-b border-slate-700/40 px-4 sm:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="font-mono-hud text-[10px] sm:text-xs px-1.5 py-0.5 rounded-[2px] bg-sky-500/20 border border-sky-400/45 text-sky-200 shrink-0">
            SCENE {cinematic.sceneIndex}/{cinematic.totalScenes}
          </span>
          <span
            data-testid="cinematic-location"
            className="font-mono-hud text-[10px] sm:text-xs tracking-[0.1em] uppercase text-slate-200 truncate"
          >
            {cinematic.locationStamp}
          </span>
        </div>

        <button
          type="button"
          data-testid="cinematic-skip"
          onClick={onSkip}
          className="pointer-events-auto hud-button min-h-[38px] px-3 sm:px-4 py-1.5 rounded-sm flex items-center gap-1.5 text-xs font-display font-semibold tracking-[0.08em] uppercase text-slate-100 hover:text-white cursor-pointer shrink-0"
        >
          <FastForward className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
          <span>{cinematic.isReplay ? 'Exit Replay' : 'Skip'}</span>
          <span className="hidden sm:inline font-mono-hud text-[10px] text-slate-400">
            [Esc]
          </span>
        </button>
      </div>

      {/* Center cinematic area: Title Card, Signal/Warning alerts, Helmet Boot HUD, and Interactive Pod Exit */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 text-center gap-4">
        {cinematic.showTitleCard && (
          <div
            data-testid="cinematic-title-card"
            className="flex flex-col items-center gap-2"
          >
            <span className="font-mono-hud text-[11px] sm:text-xs tracking-[0.26em] uppercase text-sky-300 hud-text-shadow">
              PROLOGUE · THE LONG WAY HOME
            </span>
            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-[0.18em] uppercase text-slate-50 hud-text-shadow">
              LOST IN ORBIT
            </h1>
            <p className="font-mono-hud text-xs sm:text-sm tracking-[0.14em] uppercase text-amber-300/95 hud-text-shadow">
              NOVA-7 · SATURN SYSTEM
            </p>
          </div>
        )}

        {cinematic.signalAlert && (
          <div
            data-testid="cinematic-signal-alert"
            className="px-4 py-2 rounded-sm bg-sky-950/90 border border-sky-400/65 text-sky-100 font-mono-hud text-xs sm:text-sm tracking-[0.1em] uppercase flex items-center gap-2"
          >
            <Radio
              className="w-4 h-4 text-sky-300 animate-pulse shrink-0"
              aria-hidden="true"
            />
            <span>{cinematic.signalAlert}</span>
          </div>
        )}

        {cinematic.warningBanner && (
          <div
            data-testid="cinematic-warning-banner"
            className="px-4 py-2 rounded-sm bg-red-950/92 border border-red-400/75 text-red-100 font-mono-hud text-xs sm:text-sm tracking-[0.1em] uppercase flex items-center gap-2"
          >
            <AlertTriangle
              className="w-4 h-4 text-red-300 shrink-0"
              aria-hidden="true"
            />
            <span>{cinematic.warningBanner}</span>
          </div>
        )}

        {/* Part 2D — Animated Helmet HUD Initialization Panel */}
        {isAwakening && cinematic.helmetBootLines.length > 0 && (
          <div
            data-testid="helmet-boot-hud"
            className="hud-panel w-full max-w-md rounded-sm px-4 py-3.5 text-left border border-sky-400/45 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/60">
              <span className="font-mono-hud text-[10px] tracking-[0.16em] uppercase text-sky-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                EVA HELMET TELEMETRY BOOT
              </span>
              <span className="font-mono-hud text-[10px] text-slate-400">
                MK-IV SUIT
              </span>
            </div>

            {cinematic.helmetBootLines.map((line) => (
              <div
                key={line.id}
                data-testid={`helmet-boot-${line.id}`}
                className="flex items-center justify-between font-mono-hud text-xs py-0.5"
              >
                <span className="text-slate-300">{line.label}:</span>
                <span
                  className={
                    line.severity === 'critical'
                      ? 'text-red-400 font-bold'
                      : line.severity === 'warning'
                        ? 'text-amber-300 font-semibold'
                        : line.severity === 'ok'
                          ? 'text-emerald-300 font-bold'
                          : 'text-sky-300 font-semibold'
                  }
                >
                  {line.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Part 2F — Interactive Cockpit Awakening Prompt & Manual Pod Hatch Release */}
        {cinematic.cockpitInteractReady && (
          <div
            data-testid="awakening-cockpit-prompt"
            className="pointer-events-auto flex flex-col items-center gap-2.5 mt-1"
          >
            <button
              type="button"
              data-testid="awakening-activate-pod"
              onClick={onActivatePodControls}
              className="min-h-[48px] px-6 py-3 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#050814] font-display font-bold text-sm sm:text-base tracking-[0.1em] uppercase transition-all cursor-pointer flex items-center gap-2.5 border border-amber-200"
            >
              <DoorOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Activate Emergency Pod Controls</span>
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#050814]/20 font-mono-hud text-xs">
                F
              </span>
            </button>
            <span className="font-mono-hud text-[11px] text-slate-200 bg-[#040814]/88 border border-slate-700/60 px-3 py-1 rounded-sm">
              {pointerLocked
                ? 'Mouse-Look Active · Press [F] to open pod hatch · MMB or Esc to release cursor'
                : 'Drag or Middle-Click canvas to look around · Click button or press [F] to exit pod'}
            </span>
          </div>
        )}
      </div>

      {/* Bottom letterbox bar + synchronized subtitles + timeline progress */}
      <div className="relative z-10 bg-[#03060f]/94 border-t border-slate-700/40 px-4 sm:px-8 py-3.5 sm:py-4 flex flex-col items-center gap-2.5">
        {subtitlesEnabled && cinematic.captionText ? (
          <div
            data-testid="cinematic-caption"
            className="max-w-2xl text-center flex flex-col items-center gap-1"
          >
            {cinematic.captionSpeaker && (
              <span
                className={`font-mono-hud text-[10px] sm:text-[11px] tracking-[0.16em] uppercase font-semibold ${
                  cinematic.captionSpeaker.includes('ASTRONAUT')
                    ? 'text-amber-300'
                    : cinematic.captionSpeaker.includes('SIGNAL')
                      ? 'text-cyan-300'
                      : 'text-sky-300'
                }`}
              >
                {cinematic.captionSpeaker}
              </span>
            )}
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
              {cinematic.captionText}
            </p>
          </div>
        ) : (
          <div className="h-5" />
        )}

        <div className="w-full max-w-2xl h-1 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-sky-400 transition-all duration-150"
            style={{ width: `${Math.round(cinematic.progress * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
