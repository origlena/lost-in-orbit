import { SubtitleHudState } from '../audio/VoiceManager';

interface SubtitleBarProps {
  subtitle: SubtitleHudState | null;
  hideOnNarrow?: boolean;
}

/**
 * Synchronized bottom-center voice subtitle strip shown during active gameplay
 * dialogue when subtitles are enabled in Settings.
 */
export function SubtitleBar({ subtitle, hideOnNarrow = false }: SubtitleBarProps) {
  if (!subtitle || !subtitle.text) return null;

  const speakerColor =
    subtitle.speaker === 'astronaut'
      ? 'text-amber-300'
      : subtitle.speaker === 'radio'
        ? 'text-cyan-300'
        : 'text-sky-300';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="gameplay-subtitle-bar"
      className={`${
        hideOnNarrow ? 'hidden sm:flex' : 'flex'
      } fixed bottom-[316px] sm:bottom-[232px] left-1/2 -translate-x-1/2 z-25 pointer-events-none w-[calc(100vw-24px)] max-w-xl justify-center`}
    >
      <div className="px-4 py-2 rounded-sm bg-[#040814]/88 border border-slate-600/45 text-center shadow-lg">
        <div
          className={`font-mono-hud text-[10px] tracking-[0.14em] uppercase font-semibold ${speakerColor}`}
        >
          {subtitle.speakerLabel}
        </div>
        <p className="text-xs sm:text-sm text-slate-100 leading-snug mt-0.5">
          {subtitle.text}
        </p>
      </div>
    </div>
  );
}
