/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AssistanceCoordinator } from '../../gameplay/assistance/AssistanceCoordinator';
import { HudSnapshot } from '../../engine/types';

interface ORICompanionPanelProps {
  coordinator: AssistanceCoordinator;
  hud: HudSnapshot;
  onClose: () => void;
}

export const ORICompanionPanel: React.FC<ORICompanionPanelProps> = ({
  coordinator,
  hud,
  onClose,
}) => {
  const state = coordinator.getState();
  const [activeTab, setActiveTab] = useState<'chat' | 'preferences'>('chat');
  const [inputText, setInputText] = useState('');
  const [tick, setTick] = useState(0);

  const handleAskHint = () => {
    coordinator.requestContextualHint(hud);
    coordinator.clearUnread();
    setTick((t) => t + 1);
  };

  const handleSendQuery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    coordinator.addMessage('PLAYER', inputText.trim(), 'GENERAL', 5);
    const query = inputText.trim().toLowerCase();
    setInputText('');
    setTick((t) => t + 1);

    if (query.includes('mission') || query.includes('objective')) {
      coordinator.requestContextualHint(hud);
    } else if (query.includes('oxygen') || query.includes('health') || query.includes('survival')) {
      const o2 = hud.survival.oxygen;
      const hp = hud.survival.health;
      coordinator.addMessage(
        'ORI',
        `Telemetry status: Oxygen at ${Math.round(o2)}%, Health at ${Math.round(hp)}%. Safe zone status: ${hud.survival.inSafeZone ? 'Active (Breathable)' : 'Exposed (Hazardous)'}.`,
        'SURVIVAL',
        8
      );
    } else if (query.includes('waypoint') || query.includes('navigation') || query.includes('map')) {
      coordinator.addMessage(
        'ORI',
        'Navigation grid online. Access the Enhanced Planetary Map (Press N) to set active waypoints and track explored sectors.',
        'NAVIGATION',
        7
      );
    } else {
      coordinator.addMessage(
        'ORI',
        'Query logged. Analyzing local database and telemetry. Consult your mission journal or research database for further details.',
        'GENERAL',
        5
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-2xl bg-slate-950/95 border border-cyan-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden text-cyan-100 font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-cyan-500/30">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
            <h2 className="text-lg font-bold tracking-wider uppercase font-['Chakra_Petch'] text-cyan-300">
              ORI Companion 2.0 // Holographic Interface
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-cyan-400 hover:text-cyan-200 px-3 py-1 rounded bg-cyan-950/50 border border-cyan-500/30 transition text-sm font-['JetBrains_Mono']"
          >
            [CLOSE]
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-cyan-500/20 bg-slate-900/40 px-6 py-2 space-x-4 text-sm font-['JetBrains_Mono']">
          <button
            onClick={() => setActiveTab('chat')}
            className={`pb-1 border-b-2 transition ${
              activeTab === 'chat'
                ? 'border-cyan-400 text-cyan-300 font-bold'
                : 'border-transparent text-cyan-600 hover:text-cyan-400'
            }`}
          >
            COMM_LOGS & ASSISTANCE
          </button>
          <button
            onClick={() => setActiveTab('preferences')}
            className={`pb-1 border-b-2 transition ${
              activeTab === 'preferences'
                ? 'border-cyan-400 text-cyan-300 font-bold'
                : 'border-transparent text-cyan-600 hover:text-cyan-400'
            }`}
          >
            PREFERENCES
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 flex-1 flex flex-col min-h-[360px] max-h-[480px]">
          {activeTab === 'chat' ? (
            <div className="flex-1 flex flex-col space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs text-cyan-400/70 font-['JetBrains_Mono']">
                  STATUS: {coordinator.getOriState()}
                </span>
                <button
                  onClick={handleAskHint}
                  className="px-4 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 rounded text-cyan-200 text-xs tracking-wider font-['JetBrains_Mono'] transition"
                >
                  REQUEST CONTEXTUAL HINT
                </button>
              </div>

              {/* Message History Feed */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-2 font-['JetBrains_Mono'] text-xs">
                {state.history.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded border ${
                      msg.speaker === 'ORI'
                        ? 'bg-cyan-950/30 border-cyan-500/30 text-cyan-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300 ml-6'
                    }`}
                  >
                    <div className="flex justify-between text-[10px] text-cyan-500 mb-1">
                      <span>[{msg.speaker}] -- {msg.category}</span>
                      <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="leading-relaxed">{msg.text}</p>
                  </div>
                ))}
              </div>

              {/* Query Input */}
              <form onSubmit={handleSendQuery} className="mt-2 flex space-x-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask ORI for mission, navigation or survival assistance..."
                  className="flex-1 bg-slate-900 border border-cyan-500/40 rounded px-3 py-2 text-xs text-cyan-100 placeholder-cyan-700 font-['JetBrains_Mono'] focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded text-xs font-['JetBrains_Mono'] transition"
                >
                  TRANSMIT
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-6 font-['JetBrains_Mono'] text-sm">
              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded border border-cyan-500/20">
                <div>
                  <div className="font-bold text-cyan-300">Tactical Hints</div>
                  <div className="text-xs text-cyan-500">Provide automatic hints when objectives stall.</div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.hintsEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({ hintsEnabled: e.target.checked });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded border border-cyan-500/20">
                <div>
                  <div className="font-bold text-cyan-300">Voice Synthesis</div>
                  <div className="text-xs text-cyan-500">Enable speech synthesis for ORI dialogue.</div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.voiceEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({ voiceEnabled: e.target.checked });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded border border-cyan-500/20">
                <div>
                  <div className="font-bold text-cyan-300">Automated Survival Warnings</div>
                  <div className="text-xs text-cyan-500">Voice/HUD alerts during low oxygen or health events.</div>
                </div>
                <input
                  type="checkbox"
                  checked={state.preferences.autoWarningsEnabled}
                  onChange={(e) => {
                    coordinator.updatePreferences({ autoWarningsEnabled: e.target.checked });
                    setTick((t) => t + 1);
                  }}
                  className="w-4 h-4 accent-cyan-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-900/80 border-t border-cyan-500/30 flex justify-between items-center text-xs font-['JetBrains_Mono'] text-cyan-500">
          <span>LOCAL AI MODULE // SECURE KERNEL</span>
          <span>PRESS [O] TO TOGGLE</span>
        </div>
      </div>
    </div>
  );
};
