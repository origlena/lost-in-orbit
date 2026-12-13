/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Compass, Radio, Send, Sparkles, X } from 'lucide-react';
import { AssistanceCoordinator } from '../../gameplay/assistance/AssistanceCoordinator';
import { HudSnapshot } from '../../engine/types';
import {
  ContextualHintResult,
  HINT_LEVEL_LABELS,
  LandmarkLayer,
  NAVIGATION_MODE_CAPABILITIES,
} from '../../navigation';
import type { Vec3 } from '../../engine/types';

interface ORICompanionPanelProps {
  coordinator: AssistanceCoordinator;
  hud: HudSnapshot;
  onRequestHint: () => ContextualHintResult | null;
  onAskQuestion: (query: string) => string;
  onRequestGuidance: (target?: {
    targetId: string;
    targetLabel: string;
    targetPosition: Vec3;
    layer: LandmarkLayer;
  }) => void;
  onClearGuidance: () => void;
  onClose: () => void;
}

export const ORICompanionPanel: React.FC<ORICompanionPanelProps> = ({
  coordinator,
  hud,
  onRequestHint,
  onAskQuestion,
  onRequestGuidance,
  onClearGuidance,
  onClose,
}) => {
  const state = coordinator.getState();
  const [activeTab, setActiveTab] = useState<'assistant' | 'preferences'>('assistant');
  const [inputText, setInputText] = useState('');
  const [latestHint, setLatestHint] = useState<ContextualHintResult | null>(
    hud.hybridNavigation.lastHint
  );
  const [, setTick] = useState(0);

  const navHud = hud.hybridNavigation;
  const modeCaps = NAVIGATION_MODE_CAPABILITIES[navHud.mode];

  const handleRequestProgressiveHint = () => {
    const res = onRequestHint();
    coordinator.clearUnread();
    if (res) {
      setLatestHint(res);
    }
    setTick((t) => t + 1);
  };

  const handleSendQuery = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onAskQuestion(trimmed);
    setInputText('');
    setTick((t) => t + 1);
  };

  const nextHintLabel =
    latestHint && latestHint.nextLevel
      ? `Escalate Hint: Level ${latestHint.nextLevel} (${HINT_LEVEL_LABELS[latestHint.nextLevel]})`
      : 'Request Contextual Hint (Level 1 · Observation)';

  return (
    <div
      data-testid="ori-companion-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030711]/90 p-3 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#070d1b] border border-sky-400/40 rounded-sm shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#0a1326] border-b border-slate-700/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-slate-100">
                ORI Orbital Assistant
              </h2>
              <p className="font-mono-hud text-[10px] text-slate-400">
                Mode: {modeCaps.shortLabel} · Surveyed Sectors:{' '}
                {navHud.discoveryCounts.surveyedSectors} · Signals Logged:{' '}
                {navHud.recordedSignalCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="ori-close-button"
            onClick={onClose}
            aria-label="Close ORI Assistant"
            className="hud-button min-h-[34px] px-2.5 rounded-sm flex items-center gap-1 font-mono-hud text-xs text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Close [O]</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-[#091224] px-4 sm:px-5 gap-5 font-mono-hud text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('assistant')}
            className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
              activeTab === 'assistant'
                ? 'border-sky-400 text-sky-200 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Contextual Guidance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preferences')}
            className={`py-2.5 border-b-2 cursor-pointer transition-colors ${
              activeTab === 'preferences'
                ? 'border-sky-400 text-sky-200 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            ORI Preferences
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeTab === 'assistant' ? (
            <div className="flex-1 flex flex-col gap-3 min-h-0">
              {/* Progressive Hint & Optional Temporary Guidance Bar */}
              <div className="p-3 rounded-sm bg-[#0b1529] border border-sky-400/30 flex flex-col gap-2.5 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    data-testid="ori-request-hint"
                    onClick={handleRequestProgressiveHint}
                    className="px-3.5 py-2 rounded-sm bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/60 text-sky-100 font-mono-hud text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {nextHintLabel}
                  </button>

                  {navHud.activeGuidance ? (
                    <button
                      type="button"
                      data-testid="ori-clear-guidance"
                      onClick={onClearGuidance}
                      className="px-3 py-2 rounded-sm bg-amber-950/50 hover:bg-amber-900/60 border border-amber-400/50 text-amber-200 font-mono-hud text-xs cursor-pointer"
                    >
                      Clear Temporary Guidance
                    </button>
                  ) : (
                    modeCaps.allowTemporaryGuidance && (
                      <button
                        type="button"
                        data-testid="ori-request-guidance"
                        onClick={() =>
                          onRequestGuidance(
                            latestHint?.suggestedGuidanceTarget
                              ? {
                                  targetId: latestHint.suggestedGuidanceTarget.id,
                                  targetLabel: latestHint.suggestedGuidanceTarget.label,
                                  targetPosition:
                                    latestHint.suggestedGuidanceTarget.position,
                                  layer: latestHint.suggestedGuidanceTarget.layer,
                                }
                              : undefined
                          )
                        }
                        className="px-3 py-2 rounded-sm bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-mono-hud text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Temporary Compass Guide</span>
                      </button>
                    )
                  )}
                </div>

                {navHud.signal.detected && (
                  <div className="flex items-center gap-2 font-mono-hud text-[11px] text-cyan-300 pt-1 border-t border-slate-800">
                    <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Live Carrier: {navHud.signal.frequencyMhz.toFixed(1)} MHz (
                      {Math.round(navHud.signal.intensity * 100)}% strength ·{' '}
                      {navHud.signal.rangeBand})
                    </span>
                  </div>
                )}
              </div>

              {/* Conversation & Hint Log */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 font-mono-hud text-xs min-h-[180px]">
                {state.history.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-sm border ${
                      msg.speaker === 'ORI'
                        ? 'bg-[#0a172c] border-sky-500/30 text-slate-100'
                        : 'bg-[#0c1322] border-slate-700 text-slate-300 ml-6'
                    }`}
                  >
                    <div className="flex justify-between text-[10px] text-sky-400/80 mb-1">
                      <span>
                        {msg.speaker} · {msg.category}
                      </span>
                      <span className="tabular-nums">
                        {new Date(msg.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="leading-relaxed text-slate-200">{msg.text}</p>
                  </div>
                ))}
              </div>

              {/* Direct Query Input */}
              <form onSubmit={handleSendQuery} className="flex gap-2 shrink-0">
                <input
                  type="text"
                  data-testid="ori-query-input"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask ORI about signals, landmarks, map, or suit oxygen..."
                  className="flex-1 bg-[#060b16] border border-slate-700 rounded-sm px-3 py-2 font-mono-hud text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  data-testid="ori-query-submit"
                  className="px-3.5 py-2 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050914] font-display font-bold rounded-sm text-xs uppercase tracking-[0.08em] flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ask</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-3 font-mono-hud text-xs">
              <label className="flex items-center justify-between p-3 bg-[#0a1428] rounded-sm border border-slate-700/70 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-100">Contextual Hints</div>
                  <div className="text-[11px] text-slate-400">
                    Allow ORI to provide subtle progressive observations when requested.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.hintsEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({ hintsEnabled: e.target.checked });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-[#f59e0b]"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-[#0a1428] rounded-sm border border-slate-700/70 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-100">Voice Synthesis</div>
                  <div className="text-[11px] text-slate-400">
                    Enable spoken dialogue cues during campaign milestones.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.voiceEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({ voiceEnabled: e.target.checked });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-[#f59e0b]"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-[#0a1428] rounded-sm border border-slate-700/70 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-100">Survival Warnings</div>
                  <div className="text-[11px] text-slate-400">
                    Alert when suit oxygen or hull integrity drops below safe thresholds.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.autoWarningsEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({
                      autoWarningsEnabled: e.target.checked,
                    });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-[#f59e0b]"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
