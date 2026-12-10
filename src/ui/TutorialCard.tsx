import { BookOpen, Check, FastForward, X } from 'lucide-react';
import { TutorialDefinition } from '../gameplay/story/StoryTypes';

interface TutorialCardProps {
  tutorial: TutorialDefinition;
  totalSteps?: number;
  touchControlsActive: boolean;
  onDismiss: () => void;
  onAcknowledge?: () => void;
  onSkipOnboarding?: () => void;
}

export function TutorialCard({
  tutorial,
  totalSteps = 8,
  touchControlsActive,
  onDismiss,
  onAcknowledge,
  onSkipOnboarding,
}: TutorialCardProps) {
  const instruction = touchControlsActive
    ? tutorial.mobileInstruction
    : tutorial.desktopInstruction;

  const canAcknowledge =
    tutorial.id === 'onboard_oxygen' || tutorial.id === 'onboard_mission';

  return (
    <aside
      data-testid="tutorial-card"
      data-tutorial-id={tutorial.id}
      className="pointer-events-auto hud-panel rounded-sm px-3 py-2 border border-sky-400/45 max-w-[300px] sm:max-w-[350px] flex flex-col gap-1.5"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <BookOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
          <span className="font-mono-hud text-[10px] tracking-[0.1em] uppercase text-sky-300 shrink-0">
            Step {tutorial.order}/{totalSteps}
          </span>
          <span aria-hidden="true" className="text-slate-500 text-[10px]">·</span>
          <span className="font-display text-xs font-semibold uppercase tracking-[0.04em] text-slate-100 truncate">
            {tutorial.title}
          </span>
        </div>

        <button
          type="button"
          tabIndex={-1}
          data-testid="tutorial-dismiss"
          aria-label="Hide this tip"
          onClick={(e) => {
            e.currentTarget.blur();
            onDismiss();
          }}
          className="text-slate-400 hover:text-slate-100 p-0.5 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="text-[11px] sm:text-xs text-slate-200/95 leading-snug">
        {instruction}
      </p>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1 flex-1 max-w-[140px]">
          {Array.from({ length: totalSteps }, (_, idx) => (
            <span
              key={idx}
              className={`h-1 flex-1 rounded-full ${
                idx + 1 < tutorial.order
                  ? 'bg-emerald-400'
                  : idx + 1 === tutorial.order
                    ? 'bg-amber-400'
                    : 'bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {canAcknowledge && onAcknowledge && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-acknowledge"
              onClick={(e) => {
                e.currentTarget.blur();
                onAcknowledge();
              }}
              className="px-2 py-0.5 rounded-[2px] bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 font-mono-hud text-[10px] uppercase tracking-wider cursor-pointer flex items-center gap-1"
            >
              <Check className="w-3 h-3" aria-hidden="true" />
              <span>Got It</span>
            </button>
          )}
          {onSkipOnboarding && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-skip-all"
              onClick={(e) => {
                e.currentTarget.blur();
                onSkipOnboarding();
              }}
              className="px-1.5 py-0.5 rounded-[2px] text-slate-400 hover:text-slate-200 font-mono-hud text-[10px] uppercase tracking-wider cursor-pointer flex items-center gap-1"
            >
              <FastForward className="w-3 h-3" aria-hidden="true" />
              <span>Skip Guide</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
