/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CampaignActId, CampaignChapterId } from './CampaignTypes';

export interface CampaignDiagnosticsSnapshot {
  currentActId: CampaignActId;
  currentChapterId: CampaignChapterId;
  currentChapterNumber: number;
  completedCount: number;
  totalChapters: number;
  graphValid: boolean;
  graphIssueCount: number;
  activeObjectiveIds: string[];
  completedObjectiveCount: number;
  unlockedEvidenceIds: string[];
  transitionCount: number;
  recentEventCount: number;
  legacyMapped: boolean;
  disposed: boolean;
}

export interface CampaignDiagnosticEvent {
  trigger: string;
  timestamp: number;
  completedObjectives: string[];
  unlockedEvidence: string[];
}

export class CampaignDiagnostics {
  private readonly recentEvents: CampaignDiagnosticEvent[] = [];

  public recordEvent(event: CampaignDiagnosticEvent): void {
    this.recentEvents.push(event);
    if (this.recentEvents.length > 64) {
      this.recentEvents.splice(0, this.recentEvents.length - 64);
    }
  }

  public getRecentEvents(): readonly CampaignDiagnosticEvent[] {
    return this.recentEvents;
  }

  public getRecentEventCount(): number {
    return this.recentEvents.length;
  }

  public clear(): void {
    this.recentEvents.length = 0;
  }
}
