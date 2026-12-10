/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HudSnapshot } from '../../engine/types';
import { AssistancePreferences, OriDialogueMessage, OriState, SerializedAssistanceState } from './AssistanceTypes';
import { evaluateContextualHints } from './ContextualHintSystem';

export class AssistanceCoordinator {
  private state: SerializedAssistanceState;
  private currentOriState: OriState = 'IDLE';

  constructor(initialState?: SerializedAssistanceState) {
    this.state = initialState
      ? structuredClone(initialState)
      : {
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
              text: 'ORI Local Assistant online. Systems nominal. Monitoring telemetry and environmental conditions.',
              category: 'GENERAL',
              priority: 10,
            },
          ],
        };
  }

  public getState(): SerializedAssistanceState {
    return this.state;
  }

  public getOriState(): OriState {
    return this.currentOriState;
  }

  public setOriState(state: OriState): void {
    this.currentOriState = state;
  }

  public updatePreferences(partial: Partial<AssistancePreferences>): void {
    this.state.preferences = {
      ...this.state.preferences,
      ...partial,
    };
  }

  public addMessage(
    speaker: 'ORI' | 'PLAYER',
    text: string,
    category: OriDialogueMessage['category'] = 'GENERAL',
    priority: number = 5
  ): OriDialogueMessage {
    const msg: OriDialogueMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      speaker,
      text,
      category,
      priority,
    };
    this.state.history.unshift(msg);
    if (this.state.history.length > 50) {
      this.state.history.pop();
    }
    if (speaker === 'ORI') {
      this.state.unreadHintsCount++;
      this.currentOriState = 'SPEAKING';
    }
    return msg;
  }

  public clearUnread(): void {
    this.state.unreadHintsCount = 0;
  }

  public requestContextualHint(hud: HudSnapshot): string {
    this.state.lastHintTimestamp = Date.now();
    const hints = evaluateContextualHints(hud);
    if (hints.length === 0) {
      const fallback = 'All telemetry readings appear stable. Continue exploring or check your mission journal for active objectives.';
      this.addMessage('ORI', fallback, 'GENERAL', 5);
      return fallback;
    }
    const topHint = hints[0];
    const text = `${topHint.title}: ${topHint.description}`;
    this.addMessage('ORI', text, topHint.category, topHint.priority);
    return text;
  }
}
