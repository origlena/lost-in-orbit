/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { INITIAL_STORY_CODEX_ENTRIES, StoryCodexEntry } from '../../gameplay/story/StoryCodex';

interface StoryCodexModalProps {
  unlockedIds: string[];
  onClose: () => void;
}

export const StoryCodexModal: React.FC<StoryCodexModalProps> = ({ unlockedIds, onClose }) => {
  const entries: StoryCodexEntry[] = INITIAL_STORY_CODEX_ENTRIES.map((e) => ({
    ...e,
    unlocked: unlockedIds.includes(e.id),
  }));

  const [selectedId, setSelectedId] = useState<string>(entries[0]?.id || '');
  const activeEntry = entries.find((e) => e.id === selectedId) || entries[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-4xl h-[80vh] bg-slate-950/95 border border-cyan-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden text-cyan-100 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-cyan-500/30">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
            <h2 className="text-lg font-bold tracking-wider uppercase font-['Chakra_Petch'] text-cyan-300">
              Story Codex // Expedition Archive & Lore
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-cyan-400 hover:text-cyan-200 px-3 py-1.5 rounded bg-cyan-950/50 border border-cyan-500/30 transition text-sm font-['JetBrains_Mono']"
          >
            [CLOSE]
          </button>
        </div>

        {/* Body Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
          {/* Entries List */}
          <div className="border-r border-cyan-500/20 p-4 overflow-y-auto space-y-2 bg-slate-950/60 font-['JetBrains_Mono']">
            {entries.map((entry) => {
              const isSelected = entry.id === selectedId;
              return (
                <div
                  key={entry.id}
                  onClick={() => entry.unlocked && setSelectedId(entry.id)}
                  className={`p-3 rounded border transition ${
                    !entry.unlocked
                      ? 'bg-slate-900/30 border-slate-800 text-slate-600 cursor-not-allowed'
                      : isSelected
                      ? 'bg-cyan-950/50 border-cyan-400 text-cyan-200 shadow-[0_0_10px_rgba(6,182,212,0.3)] cursor-pointer'
                      : 'bg-slate-900/60 border-cyan-500/20 text-cyan-400 hover:border-cyan-500/40 cursor-pointer'
                  }`}
                >
                  <div className="flex justify-between items-center text-[10px] text-cyan-500 mb-1">
                    <span>{entry.category}</span>
                    <span>{entry.unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
                  </div>
                  <div className="font-bold text-xs truncate">{entry.title}</div>
                </div>
              );
            })}
          </div>

          {/* Details */}
          <div className="md:col-span-2 p-6 overflow-y-auto bg-slate-900/20 font-['JetBrains_Mono'] flex flex-col justify-between">
            {activeEntry && activeEntry.unlocked ? (
              <div className="space-y-6">
                <div>
                  <div className="text-xs text-cyan-500 mb-1 tracking-wider uppercase">
                    ARCHIVE RECORD // {activeEntry.category}
                  </div>
                  <h3 className="text-xl font-bold text-cyan-200 font-['Chakra_Petch'] mb-3">
                    {activeEntry.title}
                  </h3>
                  <p className="text-sm text-cyan-300 leading-relaxed font-sans mb-4">
                    {activeEntry.summary}
                  </p>
                  <div className="p-4 bg-slate-950/80 rounded-lg border border-cyan-500/30 text-xs text-cyan-100 font-sans leading-relaxed">
                    {activeEntry.details}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-cyan-600 text-sm">
                Select an unlocked story codex entry to review archival records.
              </div>
            )}

            <div className="pt-4 border-t border-cyan-500/20 text-xs text-cyan-500 flex justify-between">
              <span>ESTABLISHED FACT ARCHIVE</span>
              <span>CLASSIFIED DATA</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
