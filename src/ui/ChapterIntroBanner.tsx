import { Compass } from 'lucide-react';
import { ChapterDefinition } from '../gameplay/story/StoryTypes';

interface ChapterIntroBannerProps {
  chapter: ChapterDefinition;
  onContinue: () => void;
}

export function ChapterIntroBanner({
  chapter,
  onContinue,
}: ChapterIntroBannerProps) {
  const isChapter2 = chapter.id === 'ch2_silent_outpost';
  const chapterCode = String(chapter.number).padStart(2, '0');
  const firstObjectiveText = isChapter2
    ? 'Primary Objective: Locate the Abandoned Research Outpost'
    : 'First Objective: Initialize Suit Diagnostics';
  const ctaLabel = isChapter2 ? 'Investigate Signal' : 'Begin Survival';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapter-intro-title"
      data-testid="chapter-intro-banner"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#040712]/82 px-4"
    >
      <div className="hud-panel w-full max-w-lg rounded-sm p-6 sm:p-8 border border-sky-400/35 flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 font-mono-hud text-[11px] tracking-[0.18em] uppercase text-sky-300">
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              CHAPTER {chapterCode} · {chapter.location}
            </span>
          </div>
          <h2
            id="chapter-intro-title"
            className="font-display text-2xl sm:text-3xl font-bold tracking-[0.08em] uppercase text-slate-50"
          >
            {chapter.title}
          </h2>
          <p className="font-mono-hud text-xs text-sky-200/85">
            {chapter.subtitle}
          </p>
        </div>

        <p className="text-sm text-slate-200/92 leading-relaxed">
          {chapter.description}
        </p>

        <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between gap-3 flex-wrap">
          <span className="font-mono-hud text-[11px] text-slate-400">
            {firstObjectiveText}
          </span>
          <button
            type="button"
            data-testid="chapter-intro-continue"
            onClick={onContinue}
            className="min-h-[44px] px-6 py-2.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-xs sm:text-sm tracking-[0.12em] uppercase transition-colors cursor-pointer whitespace-nowrap"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
