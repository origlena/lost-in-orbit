/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  FileSearch,
  Layers,
  Lock,
} from 'lucide-react';
import {
  CAMPAIGN_ACTS,
  DEFAULT_CAMPAIGN_REGISTRY,
} from '../../story/campaign';
import type {
  CampaignActId,
  CampaignChapterHudItem,
  CampaignHudState,
  ChapterImplementationStatus,
} from '../../story/campaign';

interface CampaignOverviewPanelProps {
  campaign?: CampaignHudState;
}

function formatImplementationLabel(status: ChapterImplementationStatus): string {
  switch (status) {
    case 'playable':
      return 'Playable';
    case 'partial_bridge':
      return 'World Bridge';
    case 'architecture_defined':
      return 'Architecture Defined';
  }
}

function formatStateLabel(item: CampaignChapterHudItem): string {
  switch (item.state) {
    case 'COMPLETED':
      return 'Completed';
    case 'ACTIVE':
      return 'Active';
    case 'UNLOCKED':
      return 'Unlocked';
    case 'LOCKED':
      return 'Locked';
  }
}

export function CampaignOverviewPanel({ campaign }: CampaignOverviewPanelProps) {
  const [selectedActFilter, setSelectedActFilter] = useState<'all' | CampaignActId>('all');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    campaign?.currentChapterId ?? 'ch01_the_last_descent'
  );

  const fallbackChapters: CampaignChapterHudItem[] = useMemo(() => {
    return DEFAULT_CAMPAIGN_REGISTRY.getAllChapters().map((ch) => {
      const act = DEFAULT_CAMPAIGN_REGISTRY.getAct(ch.actId);
      const isFirst = ch.number === 1;
      return {
        id: ch.id,
        number: ch.number,
        title: ch.title,
        actId: ch.actId,
        actRoman: act?.romanNumeral ?? 'I',
        actTitle: act?.title ?? 'THE CRASH',
        state: isFirst ? 'ACTIVE' : 'LOCKED',
        implementationStatus: ch.implementationStatus,
        narrativeSummary: ch.narrativeSummary,
        endingBeat: ch.endingBeat,
        unlockDescription: ch.unlockCondition.description,
        mainObjectiveCompleted: 0,
        mainObjectiveTotal: ch.mainObjectives.length,
        optionalDiscoveryCompleted: 0,
        optionalDiscoveryTotal: ch.optionalDiscoveries.length,
      };
    });
  }, []);

  const chapters = campaign?.chapters ?? fallbackChapters;
  const activeActRoman = campaign?.currentActRoman ?? 'I';
  const activeActTitle = campaign?.currentActTitle ?? 'THE CRASH';
  const activeChapterNum = campaign?.currentChapterNumber ?? 1;
  const activeChapterTitle = campaign?.currentChapterTitle ?? 'The Last Descent';
  const completedCount = campaign?.completedChapterCount ?? 0;
  const totalCount = campaign?.totalChapterCount ?? 20;
  const evidenceUnlocked = campaign?.unlockedEvidenceCount ?? 0;
  const evidenceTotal =
    campaign?.totalEvidenceCount ?? DEFAULT_CAMPAIGN_REGISTRY.getAllEvidence().length;

  const visibleActs = useMemo(() => {
    return selectedActFilter === 'all'
      ? CAMPAIGN_ACTS
      : CAMPAIGN_ACTS.filter((a) => a.id === selectedActFilter);
  }, [selectedActFilter]);

  const focusedChapter =
    chapters.find((c) => c.id === selectedChapterId) ??
    chapters.find((c) => c.id === campaign?.currentChapterId) ??
    chapters[0];
  const focusedDef =
    (focusedChapter ? DEFAULT_CAMPAIGN_REGISTRY.getChapter(focusedChapter.id) : undefined) ??
    DEFAULT_CAMPAIGN_REGISTRY.getFirstChapter();

  const isFocusedLocked = focusedChapter?.state === 'LOCKED';

  return (
    <section
      data-testid="campaign-20-overview"
      className="flex flex-col gap-4"
    >
      {/* Summary Header */}
      <div className="rounded-sm bg-[#081022]/90 border border-sky-400/35 p-3.5 sm:p-4 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono-hud text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-sky-300">
              Act {activeActRoman} · {activeActTitle}
            </div>
            <h3 className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.06em] text-slate-50 truncate">
              Chapter {String(activeChapterNum).padStart(2, '0')} · {activeChapterTitle}
            </h3>
          </div>
          <div className="flex items-center gap-3 font-mono-hud text-[11px] tabular-nums text-slate-300 shrink-0">
            <span>
              Chapters {completedCount}/{totalCount}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Evidence {evidenceUnlocked}/{evidenceTotal}
            </span>
          </div>
        </div>

        {campaign?.currentChapterSummary && (
          <p className="text-xs text-slate-300 leading-relaxed">
            {campaign.currentChapterSummary}
          </p>
        )}

        {campaign && campaign.activeObjectives.length > 0 && (
          <div className="pt-2 mt-1 border-t border-slate-700/50 flex flex-col gap-1.5">
            <div className="font-mono-hud text-[10px] uppercase tracking-[0.1em] text-slate-400">
              Active Chapter Objectives
            </div>
            {campaign.activeObjectives.map((obj) => (
              <div
                key={obj.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {obj.state === 'COMPLETED' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Compass className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={
                      obj.state === 'COMPLETED'
                        ? 'text-slate-400 line-through truncate'
                        : 'text-slate-100 truncate'
                    }
                  >
                    {obj.title}
                    {!obj.required && (
                      <span className="ml-1.5 text-[10px] font-mono-hud text-slate-400">
                        (Optional)
                      </span>
                    )}
                  </span>
                </span>
                <span className="font-mono-hud text-[11px] tabular-nums text-sky-300 shrink-0">
                  {obj.currentCount}/{obj.targetCount}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Act Filter Controls */}
      <div
        role="group"
        aria-label="Filter campaign chapters by Act"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        <button
          type="button"
          data-testid="campaign-act-filter-all"
          onClick={() => setSelectedActFilter('all')}
          className={`min-h-[34px] px-2.5 py-1 rounded-sm text-[11px] font-mono-hud whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            selectedActFilter === 'all'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/60 font-semibold'
              : 'bg-[#090f20]/80 text-slate-300 border border-slate-700/50 hover:text-white'
          }`}
        >
          All Acts (20)
        </button>
        {CAMPAIGN_ACTS.map((act) => {
          const active = selectedActFilter === act.id;
          return (
            <button
              key={act.id}
              type="button"
              data-testid={`campaign-act-filter-${act.number}`}
              onClick={() => setSelectedActFilter(act.id)}
              className={`min-h-[34px] px-2.5 py-1 rounded-sm text-[11px] font-mono-hud whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/60 font-semibold'
                  : 'bg-[#090f20]/80 text-slate-300 border border-slate-700/50 hover:text-white'
              }`}
            >
              Act {act.romanNumeral}
            </button>
          );
        })}
      </div>

      {/* Selected Chapter Inspector (Spoiler-Safe for Locked Chapters) */}
      {focusedChapter && (
        <div
          data-testid="campaign-focused-chapter"
          className="rounded-sm bg-[#091124]/90 border border-slate-700/70 p-3.5 flex flex-col gap-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {focusedChapter.state === 'COMPLETED' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : focusedChapter.state === 'LOCKED' ? (
                <Lock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              ) : (
                <Layers className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
              )}
              <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em] text-slate-100 truncate">
                Act {focusedChapter.actRoman} · Ch {String(focusedChapter.number).padStart(2, '0')}:{' '}
                {focusedChapter.title}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono-hud text-[10px] text-slate-400 shrink-0">
              <span>{formatStateLabel(focusedChapter)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatImplementationLabel(focusedChapter.implementationStatus)}</span>
            </div>
          </div>

          {isFocusedLocked ? (
            <p className="text-xs text-slate-400 leading-relaxed">
              Locked chapter dossier. {focusedChapter.unlockDescription}
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                {focusedChapter.narrativeSummary}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-hud text-[10px] text-slate-400 pt-0.5">
                <span className="tabular-nums">
                  Main Objectives: {focusedChapter.mainObjectiveCompleted}/
                  {focusedChapter.mainObjectiveTotal}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Optional Discoveries: {focusedChapter.optionalDiscoveryCompleted}/
                  {focusedChapter.optionalDiscoveryTotal}
                </span>
                {focusedDef.requiredEvidenceIds.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <FileSearch className="w-3 h-3 text-sky-300" aria-hidden="true" />
                      {focusedDef.requiredEvidenceIds.length} Required Evidence
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Four-Act Chapter Grid */}
      <div className="flex flex-col gap-4">
        {visibleActs.map((act) => {
          const actChapters = chapters.filter((ch) => ch.actId === act.id);
          const actCompletedCount = actChapters.filter((ch) => ch.state === 'COMPLETED').length;

          return (
            <div
              key={act.id}
              data-testid={`campaign-act-section-${act.number}`}
              className="flex flex-col gap-2"
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-slate-700/60 pb-1">
                <div className="min-w-0">
                  <span className="font-mono-hud text-[11px] uppercase tracking-[0.12em] text-sky-300 font-semibold">
                    Act {act.romanNumeral} · {act.title}
                  </span>
                  <span className="hidden sm:inline ml-2 text-xs text-slate-400">
                    {act.subtitle}
                  </span>
                </div>
                <span className="font-mono-hud text-[10px] tabular-nums text-slate-400 shrink-0">
                  {actCompletedCount}/{actChapters.length} Done
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {actChapters.map((ch) => {
                  const isCompleted = ch.state === 'COMPLETED';
                  const isActive = ch.state === 'ACTIVE';
                  const isUnlocked = ch.state === 'UNLOCKED';
                  const isSelected = ch.id === focusedChapter?.id;

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`campaign-20-chapter-${ch.number}`}
                      onClick={() => setSelectedChapterId(ch.id)}
                      className={`w-full text-left rounded-sm px-3 py-2.5 border transition-colors cursor-pointer flex flex-col gap-1 ${
                        isSelected
                          ? 'ring-1 ring-sky-400/70'
                          : ''
                      } ${
                        isCompleted
                          ? 'bg-[#091628]/85 border-emerald-400/40 text-slate-100'
                          : isActive
                            ? 'bg-[#0b152c]/95 border-sky-400/60 text-slate-50'
                            : isUnlocked
                              ? 'bg-[#0a1328]/85 border-cyan-500/40 text-slate-200'
                              : 'bg-[#070c1a]/75 border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isCompleted ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                          ) : isActive || isUnlocked ? (
                            <Compass className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-display text-xs font-bold uppercase tracking-[0.05em] truncate">
                            <span className="font-mono-hud tabular-nums mr-1.5 text-slate-300">
                              {String(ch.number).padStart(2, '0')}.
                            </span>
                            {ch.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 font-mono-hud text-[10px] shrink-0">
                          <span
                            className={
                              isCompleted
                                ? 'text-emerald-300'
                                : isActive
                                  ? 'text-sky-300 font-semibold'
                                  : isUnlocked
                                    ? 'text-cyan-300'
                                    : 'text-slate-500'
                            }
                          >
                            {formatStateLabel(ch)}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-400 hidden sm:inline">
                            {formatImplementationLabel(ch.implementationStatus)}
                          </span>
                          <span className="text-slate-300 tabular-nums">
                            {ch.mainObjectiveCompleted}/{ch.mainObjectiveTotal}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`text-[11px] text-slate-400 leading-snug ${
                          isSelected ? '' : 'truncate'
                        }`}
                      >
                        {ch.state === 'LOCKED'
                          ? ch.unlockDescription
                          : ch.narrativeSummary}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
