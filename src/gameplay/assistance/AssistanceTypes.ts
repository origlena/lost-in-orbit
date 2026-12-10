/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type OriState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'WARNING' | 'MISSION_UPDATE';

export interface AssistancePreferences {
  hintsEnabled: boolean;
  voiceEnabled: boolean;
  autoWarningsEnabled: boolean;
  hintCooldownMs: number;
}

export interface OriDialogueMessage {
  id: string;
  timestamp: number;
  speaker: 'ORI' | 'PLAYER';
  text: string;
  category: 'MISSION' | 'NAVIGATION' | 'SURVIVAL' | 'RESEARCH' | 'STORY' | 'GENERAL';
  priority: number; // higher = more important
}

export interface SerializedAssistanceState {
  preferences: AssistancePreferences;
  unreadHintsCount: number;
  lastHintTimestamp: number;
  history: OriDialogueMessage[];
}

export function createDefaultAssistanceState(): SerializedAssistanceState {
  return {
    preferences: {
      hintsEnabled: true,
      voiceEnabled: true,
      autoWarningsEnabled: true,
      hintCooldownMs: 30000,
    },
    unreadHintsCount: 0,
    lastHintTimestamp: 0,
    history: [
      {
        id: 'ori-welcome-1',
        timestamp: Date.now(),
        speaker: 'ORI',
        text: 'ORI Local Assistant online. Systems nominal. Monitoring planetary conditions and telemetry.',
        category: 'GENERAL',
        priority: 10,
      },
    ],
  };
}
