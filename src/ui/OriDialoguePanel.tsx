import { Radio, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { ActiveOriDialogue } from '../gameplay/story/StoryTypes';

interface OriDialoguePanelProps {
  dialogue: ActiveOriDialogue;
  onDismiss: () => void;
}

export function OriDialoguePanel({
  dialogue,
  onDismiss,
}: OriDialoguePanelProps) {
  const toneBorder =
    dialogue.tone === 'warning'
      ? 'border-amber-400/60'
      : dialogue.tone === 'success'
        ? 'border-emerald-400/50'
        : 'border-sky-400/50';

  const toneAccent =
    dialogue.tone === 'warning'
      ? 'text-amber-300'
      : dialogue.tone === 'success'
        ? 'text-emerald-300'
        : 'text-sky-300';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="ori-dialogue"
      className={`pointer-events-auto hud-panel rounded-sm px-3.5 py-2.5 border ${toneBorder} w-full flex flex-col gap-1`}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <div className={`flex items-center gap-1.5 font-mono-hud text-[10px] sm:text-[11px] font-semibold tracking-[0.1em] uppercase ${toneAccent} min-w-0`}>
          {dialogue.tone === 'warning' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : dialogue.tone === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="shrink-0">{dialogue.speaker}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="truncate text-slate-300">{dialogue.channel}</span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Dismiss ORI message"
          data-testid="ori-dialogue-dismiss"
          onClick={(e) => {
            e.currentTarget.blur();
            onDismiss();
          }}
          className="text-slate-400 hover:text-slate-100 p-0.5 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <p className="text-xs sm:text-[13px] text-slate-100 leading-snug">
        {dialogue.text}
      </p>
    </div>
  );
}
