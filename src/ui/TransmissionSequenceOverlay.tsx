import { Radio, SkipForward, Waves } from 'lucide-react';
import { TransmissionSequenceHud } from '../gameplay/story/StoryTypes';

interface TransmissionSequenceOverlayProps {
  transmission: TransmissionSequenceHud;
  onSkip: () => void;
}

export function TransmissionSequenceOverlay({
  transmission,
  onSkip,
}: TransmissionSequenceOverlayProps) {
  if (!transmission.active) return null;

  const borderClass =
    transmission.speaker === 'unknown'
      ? 'border-red-400/75 bg-[#140710]/94'
      : transmission.speaker === 'radio'
        ? 'border-amber-400/70 bg-[#140f06]/94'
        : transmission.speaker === 'astronaut'
          ? 'border-slate-400/60 bg-[#080f1f]/94'
          : 'border-sky-400/65 bg-[#060d1f]/94';

  const speakerColor =
    transmission.speaker === 'unknown'
      ? 'text-red-300'
      : transmission.speaker === 'radio'
        ? 'text-amber-300'
        : transmission.speaker === 'astronaut'
          ? 'text-amber-200'
          : 'text-sky-300';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="transmission-sequence-overlay"
      className="fixed left-1/2 bottom-[234px] sm:bottom-[232px] -translate-x-1/2 z-[45] w-[calc(100vw-24px)] max-w-xl pointer-events-auto"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className={`rounded-sm border px-4 py-3.5 shadow-xl flex flex-col gap-2 ${borderClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {transmission.showStatic ? (
              <Waves
                className={`w-4 h-4 shrink-0 animate-pulse ${speakerColor}`}
                aria-hidden="true"
              />
            ) : (
              <Radio
                className={`w-4 h-4 shrink-0 ${speakerColor}`}
                aria-hidden="true"
              />
            )}
            <span className="font-mono-hud text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-slate-300 truncate">
              {transmission.title}
            </span>
            {transmission.showStatic && (
              <span className="font-mono-hud text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-red-500/20 text-red-200 border border-red-400/40 shrink-0">
                STATIC
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-hud text-[10px] text-slate-400">
              {transmission.stepIndex + 1}/{transmission.totalSteps}
            </span>
            <button
              type="button"
              data-testid="transmission-skip"
              onClick={onSkip}
              className="px-2 py-0.5 rounded-[2px] border border-slate-600/70 hover:border-slate-400 text-[10px] font-mono-hud text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <SkipForward className="w-3 h-3" aria-hidden="true" />
              <span>Skip</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span
            data-testid="transmission-speaker"
            className={`font-display text-xs font-bold uppercase tracking-[0.1em] ${speakerColor}`}
          >
            {transmission.speakerLabel}
          </span>
          <p
            data-testid="transmission-text"
            className={`text-sm sm:text-[15px] leading-snug ${
              transmission.speaker === 'unknown'
                ? 'font-mono-hud text-red-100 tracking-wide'
                : 'text-slate-100'
            }`}
          >
            &ldquo;{transmission.text}&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
}
