/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ResearchDatabase } from '../../gameplay/research/ResearchDatabase';

interface ResearchDatabaseModalProps {
  database: ResearchDatabase;
  onClose: () => void;
}

export const ResearchDatabaseModal: React.FC<ResearchDatabaseModalProps> = ({
  database,
  onClose,
}) => {
  const entries = database.getEntries();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedEntryId, setSelectedEntryId] = useState<string>(entries[0]?.id || '');

  const categories = ['ALL', 'MINERAL', 'MACHINERY', 'LOCATION', 'RECORD', 'SIGNAL'];
  const filtered = selectedCategory === 'ALL' ? entries : entries.filter((e) => e.category === selectedCategory);
  const activeEntry = entries.find((e) => e.id === selectedEntryId) || entries[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-4xl h-[80vh] bg-slate-950/95 border border-cyan-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden text-cyan-100 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-cyan-500/30">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
            <h2 className="text-lg font-bold tracking-wider uppercase font-['Chakra_Petch'] text-cyan-300">
              Research Database // Scientific Archive & Telemetry
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-cyan-400 hover:text-cyan-200 px-3 py-1.5 rounded bg-cyan-950/50 border border-cyan-500/30 transition text-sm font-['JetBrains_Mono']"
          >
            [CLOSE]
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex border-b border-cyan-500/20 bg-slate-900/40 px-6 py-2 space-x-3 text-xs font-['JetBrains_Mono'] overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded transition ${
                selectedCategory === cat
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-900/60 text-cyan-400 hover:text-cyan-200 border border-cyan-500/30'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Body Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
          {/* Entries List */}
          <div className="border-r border-cyan-500/20 p-4 overflow-y-auto space-y-2 bg-slate-950/60 font-['JetBrains_Mono']">
            {filtered.map((entry) => {
              const isSelected = entry.id === selectedEntryId;
              if (!entry.discovered) {
                return (
                  <div key={entry.id} className="p-3 rounded bg-slate-900/30 border border-slate-800 text-slate-600">
                    <div className="font-bold text-xs">🔒 [ENCRYPTED ENTRY]</div>
                    <div className="text-[10px]">Awaiting discovery or scan...</div>
                  </div>
                );
              }
              return (
                <div
                  key={entry.id}
                  onClick={() => setSelectedEntryId(entry.id)}
                  className={`p-3 rounded border cursor-pointer transition ${
                    isSelected
                      ? 'bg-cyan-950/50 border-cyan-400 text-cyan-200 shadow-[0_0_10px_rgba(6,182,212,0.3)]'
                      : 'bg-slate-900/60 border-cyan-500/20 text-cyan-400 hover:border-cyan-500/40'
                  }`}
                >
                  <div className="flex justify-between items-center text-[10px] text-cyan-500 mb-1">
                    <span>{entry.category}</span>
                  </div>
                  <div className="font-bold text-xs truncate">{entry.title}</div>
                </div>
              );
            })}
          </div>

          {/* Entry Details */}
          <div className="md:col-span-2 p-6 overflow-y-auto bg-slate-900/20 font-['JetBrains_Mono'] flex flex-col justify-between">
            {activeEntry && activeEntry.discovered ? (
              <div className="space-y-6">
                <div>
                  <div className="text-xs text-cyan-500 mb-1 tracking-wider uppercase">
                    CLASSIFICATION: {activeEntry.category} // ID: {activeEntry.id}
                  </div>
                  <h3 className="text-xl font-bold text-cyan-200 font-['Chakra_Petch'] mb-3">
                    {activeEntry.title}
                  </h3>
                  <p className="text-sm text-cyan-300 leading-relaxed font-sans">
                    {activeEntry.description}
                  </p>
                </div>

                {activeEntry.properties && (
                  <div className="p-4 bg-slate-950/80 rounded-lg border border-cyan-500/30 space-y-2">
                    <div className="text-xs font-bold text-cyan-400 uppercase">Analyzed Telemetry Properties</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {Object.entries(activeEntry.properties).map(([k, v]) => (
                        <div key={k} className="flex justify-between p-2 bg-slate-900/60 rounded border border-cyan-500/10">
                          <span className="text-cyan-500">{k}:</span>
                          <span className="text-cyan-200 font-bold">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-cyan-600 text-sm">
                Select a discovered research entry to review telemetry details.
              </div>
            )}

            <div className="pt-4 border-t border-cyan-500/20 text-xs text-cyan-500 flex justify-between">
              <span>DATABASE SYNCHRONIZED</span>
              <span>SECURE RECORD</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
