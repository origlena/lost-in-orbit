/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AssistanceCoordinator } from '../gameplay/assistance/AssistanceCoordinator';
import {
  ContextualHintResult,
  HintContextInput,
  HintEscalationLevel,
  HybridContextualHintSystem,
} from './ContextualHintSystem';
import { ORIContextManager, ORIWorldContext } from './ORIContextManager';

export interface ORIHintControllerState {
  lastHint: ContextualHintResult | null;
  requestCount: number;
}

/**
 * Connects HybridContextualHintSystem and ORIContextManager to the existing
 * AssistanceCoordinator so ORI's panel and HUD notifications stay in sync with
 * the hybrid navigation architecture.
 */
export class ORIHintController {
  private readonly hintSystem: HybridContextualHintSystem;
  private readonly contextManager: ORIContextManager;
  private assistance: AssistanceCoordinator | null = null;
  private lastHint: ContextualHintResult | null = null;
  private requestCount = 0;

  constructor(
    hintSystem: HybridContextualHintSystem,
    contextManager: ORIContextManager
  ) {
    this.hintSystem = hintSystem;
    this.contextManager = contextManager;
  }

  public attachAssistanceCoordinator(coordinator: AssistanceCoordinator | null): void {
    this.assistance = coordinator;
  }

  public getState(): ORIHintControllerState {
    return {
      lastHint: this.lastHint,
      requestCount: this.requestCount,
    };
  }

  /**
   * Player-initiated contextual hint request (escalates 1 -> 2 -> 3 -> 4 per topic).
   */
  public requestContextualHint(
    input: HintContextInput,
    options?: { forceLevel?: HintEscalationLevel; escalate?: boolean }
  ): ContextualHintResult {
    const result = this.hintSystem.requestHint(input, options);
    this.lastHint = result;
    this.requestCount++;

    if (this.assistance) {
      const cat =
        result.topic === 'SURVIVAL'
          ? 'SURVIVAL'
          : result.topic === 'SIGNAL'
            ? 'RESEARCH'
            : result.topic === 'OBJECTIVE'
              ? 'STORY'
              : 'NAVIGATION';
      this.assistance.addMessage(
        'ORI',
        `[${result.levelLabel}] ${result.text}`,
        cat,
        7
      );
    }

    return result;
  }

  /**
   * Player asks a direct question inside ORI panel.
   */
  public submitPlayerQuestion(query: string, ctx: ORIWorldContext): string {
    const reply = this.contextManager.answerPlayerQuery(query, ctx);
    if (this.assistance) {
      this.assistance.addMessage('PLAYER', query, 'GENERAL', 4);
      this.assistance.addMessage('ORI', reply, 'NAVIGATION', 6);
    }
    return reply;
  }

  public notifyObjectiveChanged(): void {
    this.hintSystem.resetEscalation();
  }

  public clear(): void {
    this.lastHint = null;
    this.requestCount = 0;
    this.hintSystem.resetEscalation();
    this.contextManager.clear();
  }
}
