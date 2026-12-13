/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BookOpen, CheckCircle2, GitBranch, Lock, X } from 'lucide-react';
import {
  INITIAL_STORY_CODEX_ENTRIES,
  type SerializedStoryCodexState,
  type StoryCodexEntry,
} from '../../gameplay/story/StoryCodex';

interface StoryCodexModalProps {
  unlockedIds: string[];
  codexState?: SerializedStoryCodexState;
  getCodexInsights?: (codexEntryId: string) => {
    evidenceTitles: string[];
    deductionConclusions: string[];
  };
  onClose: () => void;
}

export const StoryCodexModal: React.FC<StoryCodexModalProps> = ({
  unlockedIds,
  codexState,
  getCodexInsights,
  onClose,
}) => {
  const effectiveUnlockedIds = codexState?.unlockedCodexIds ?? unlockedIds;
  const entries: StoryCodexEntry[] = INITIAL_STORY_CODEX_ENTRIES.map((e) => ({
    ...e,
    unlocked: effectiveUnlockedIds.includes(e.id),
  }));

  const [selectedId, setSelectedId] = useState<string>(entries[0]?.id || '');
  const activeEntry = entries.find((e) => e.id === selectedId) || entries[0];
  const activeContext = activeEntry
    ? codexState?.entryContexts?.[activeEntry.id]
    : undefined;
  const activeInsights =
    activeEntry && activeEntry.unlocked && getCodexInsights
      ? getCodexInsights(activeEntry.id)
      : null;

  const chapterSummaries = Object.values(codexState?.chapterSummaries ?? {}).sort(
    (a, b) => a.chapterNumber - b.chapterNumber
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-codex-heading"
      data-testid="story-codex-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-4xl h-[82vh] bg-slate-950/95 border border-cyan-500/40 rounded-sm shadow-2xl flex flex-col overflow-hidden text-cyan-100 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-900/90 border-b border-cyan-500/30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-mono-hud text-[10px] uppercase tracking-[0.12em] text-cyan-400 tabular-nums">
                Expedition Archive · {effectiveUnlockedIds.length}/{entries.length} Unlocked
              </div>
              <h2
                id="story-codex-heading"
                className="text-base sm:text-lg font-bold tracking-wider uppercase font-display text-cyan-200 truncate"
              >
                Story Codex
              </h2>
            </div>
          </div>
          <button
            type="button"
            data-testid="codex-close"
            aria-label="Close Story Codex"
            onClick={onClose}
            className="text-cyan-300 hover:text-cyan-100 px-3 py-1.5 rounded-sm bg-cyan-950/60 border border-cyan-500/35 transition text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {/* Body Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
          {/* Entries List */}
          <div className="border-b md:border-b-0 md:border-r border-cyan-500/20 p-3 sm:p-4 overflow-y-auto space-y-2 bg-slate-950/70 font-mono-hud">
            {entries.map((entry) => {
              const isSelected = entry.id === selectedId;
              const entryCtx = codexState?.entryContexts?.[entry.id];
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={!entry.unlocked}
                  data-testid={`codex-entry-${entry.id}`}
                  onClick={() => entry.unlocked && setSelectedId(entry.id)}
                  className={`w-full text-left p-3 rounded-sm border transition ${
                    !entry.unlocked
                      ? 'bg-slate-900/30 border-slate-800 text-slate-600 cursor-not-allowed'
                      : isSelected
                        ? 'bg-cyan-950/60 border-cyan-400 text-cyan-100 cursor-pointer'
                        : 'bg-slate-900/70 border-cyan-500/25 text-cyan-300 hover:border-cyan-500/50 cursor-pointer'
                  }`}
                >
                  <div className="flex justify-between items-center text-[10px] text-cyan-500 mb-1">
                    <span>{entry.category}</span>
                    <span className="inline-flex items-center gap-1">
                      {entry.unlocked ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          <span className="text-emerald-300">Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-slate-500" aria-hidden="true" />
                          <span className="text-slate-500">Locked</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="font-bold text-xs truncate">{entry.title}</div>
                  {entry.unlocked && entryCtx && (
                    <div className="text-[10px] text-slate-400 mt-1 truncate">
                      Logged · {entryCtx.chapterTitle}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Details */}
          <div className="md:col-span-2 p-4 sm:p-6 overflow-y-auto bg-slate-900/25 flex flex-col justify-between gap-6">
            {activeEntry && activeEntry.unlocked ? (
              <div className="space-y-5">
                <div>
                  <div className="font-mono-hud text-xs text-cyan-400 mb-1 tracking-wider uppercase">
                    Archive Record · {activeEntry.category}
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-cyan-100 font-display mb-2">
                    {activeEntry.title}
                  </h3>
                  {activeContext && (
                    <div className="font-mono-hud text-[11px] text-slate-400 mb-3">
                      Discovered in {activeContext.chapterTitle} · {activeContext.reason}
                    </div>
                  )}
                  <p className="text-sm text-cyan-200 leading-relaxed mb-4">
                    {activeEntry.summary}
                  </p>
                  <div className="p-4 bg-slate-950/85 rounded-sm border border-cyan-500/30 text-xs text-cyan-100 leading-relaxed">
                    {activeEntry.details}
                  </div>
                </div>

                {activeInsights &&
                  (activeInsights.evidenceTitles.length > 0 ||
                    activeInsights.deductionConclusions.length > 0) && (
                    <div
                      data-testid="codex-investigation-insights"
                      className="pt-4 border-t border-cyan-500/20 space-y-2.5"
                    >
                      <div className="flex items-center gap-1.5 font-mono-hud text-[11px] uppercase tracking-[0.12em] text-cyan-300">
                        <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Mystery Board Synthesis</span>
                      </div>
                      {activeInsights.evidenceTitles.length > 0 && (
                        <div className="text-xs text-slate-300">
                          <span className="font-mono-hud text-[10px] uppercase text-slate-400 mr-2">
                            Corroborating Dossiers:
                          </span>
                          {activeInsights.evidenceTitles.join(' · ')}
                        </div>
                      )}
                      {activeInsights.deductionConclusions.map((conclusion, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-sm bg-emerald-950/25 border border-emerald-500/30 text-xs text-emerald-100 leading-relaxed"
                        >
                          {conclusion}
                        </div>
                      ))}
                    </div>
                  )}

                {chapterSummaries.length > 0 && (
                  <div className="pt-4 border-t border-cyan-500/20 space-y-2.5">
                    <h4 className="font-mono-hud text-[11px] uppercase tracking-[0.12em] text-cyan-400">
                      Completed Chapter Records
                    </h4>
                    <div className="space-y-2">
                      {chapterSummaries.map((rec) => (
                        <div
                          key={rec.chapterId}
                          className="p-3 rounded-sm bg-slate-950/75 border border-slate-800 text-xs"
                        >
                          <div className="font-mono-hud text-[10px] text-emerald-300 tabular-nums mb-0.5">
                            Chapter {String(rec.chapterNumber).padStart(2, '0')} · {rec.title}
                          </div>
                          <p className="text-slate-300 leading-relaxed">
                            {rec.endingSummary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-cyan-600 text-sm">
                Select an unlocked story codex entry to review archival records.
              </div>
            )}

            <div className="pt-3 border-t border-cyan-500/20 font-mono-hud text-[11px] text-slate-400 flex justify-between gap-2">
              <span>Established Fact Archive</span>
              <span>NOVA-7 Expedition Database</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
