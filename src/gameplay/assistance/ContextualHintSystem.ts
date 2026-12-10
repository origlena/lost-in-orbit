/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HudSnapshot } from '../../engine/types';

export interface ContextualHint {
  id: string;
  category: 'MISSION' | 'NAVIGATION' | 'SURVIVAL' | 'RESEARCH' | 'STORY';
  title: string;
  description: string;
  priority: number;
}

export function evaluateContextualHints(hud: HudSnapshot): ContextualHint[] {
  const hints: ContextualHint[] = [];

  // Survival check
  if (hud.survival.oxygen < 25 && hud.survival.oxygen > 0) {
    hints.push({
      id: 'low-oxygen-warning',
      category: 'SURVIVAL',
      title: 'Low Oxygen Warning',
      description: 'Oxygen reserves are critical. Return to a safe zone or use an O2 canister from your inventory.',
      priority: 100,
    });
  }

  if (hud.survival.health < 30 && hud.survival.health > 0) {
    hints.push({
      id: 'low-health-warning',
      category: 'SURVIVAL',
      title: 'Vitals Compromised',
      description: 'Suit integrity and player health are low. Apply Med-Gel or find shelter immediately.',
      priority: 95,
    });
  }

  // Mission hints
  const currentChapter = hud.story.currentChapterId;
  const currentMission = hud.story.activeMission?.id;

  if (currentChapter === 'ch1_alone_on_nova7') {
    if (currentMission === 'ch1_m1_awakening') {
      hints.push({
        id: 'ch1-m1-hint',
        category: 'MISSION',
        title: 'Awakening Pod Protocol',
        description: 'Interact with the awakening pod controls or exit the pod to survey your surroundings on NOVA-7.',
        priority: 50,
      });
    } else if (currentMission === 'ch1_m2_landing_pod') {
      hints.push({
        id: 'ch1-m2-hint',
        category: 'MISSION',
        title: 'Landing Pod Assessment',
        description: 'Inspect the landing pod storage terminal and gather basic resources from the surrounding terrain.',
        priority: 50,
      });
    } else if (currentMission === 'ch1_m3_survival') {
      hints.push({
        id: 'ch1-m3-hint',
        category: 'MISSION',
        title: 'Gathering Supplies',
        description: 'Mine essential minerals and craft an enhanced oxygen filter or survival gear.',
        priority: 50,
      });
    } else if (currentMission === 'ch1_m4_damaged_ship') {
      hints.push({
        id: 'ch1-m4-hint',
        category: 'MISSION',
        title: 'Spacecraft Inspection',
        description: 'Locate the damaged spacecraft on the surface plateau. Inspect its hull and power core.',
        priority: 50,
      });
    } else if (currentMission === 'ch1_m5_beacon') {
      hints.push({
        id: 'ch1-m5-hint',
        category: 'MISSION',
        title: 'Emergency Beacon Activation',
        description: 'Craft emergency beacon components and activate the distress transmission.',
        priority: 50,
      });
    }
  } else if (currentChapter === 'ch2_silent_outpost') {
    hints.push({
      id: 'ch2-hint',
      category: 'MISSION',
      title: 'Outpost-04 Investigation',
      description: 'Navigate to Outpost-04. Restore auxiliary power, review logs, and repair the communication array.',
      priority: 50,
    });
  } else if (currentChapter === 'ch3_beneath_the_ice') {
    hints.push({
      id: 'ch3-hint',
      category: 'MISSION',
      title: 'Sub-Glacial Complex',
      description: 'Unlock the Sector-B bulkhead using the Research Data Core and descend into the ice monitoring facility.',
      priority: 50,
    });
  } else if (currentChapter === 'ch4_last_hope') {
    hints.push({
      id: 'ch4-hint',
      category: 'MISSION',
      title: 'Spacecraft Launch Preparation',
      description: 'Complete all 8 spacecraft launch preparation checklist items and secure the Lost Navigation Core.',
      priority: 50,
    });
  } else if (currentChapter === 'ch5_long_way_home') {
    hints.push({
      id: 'ch5-hint',
      category: 'MISSION',
      title: 'Deep Space Return',
      description: 'Maintain cabin integrity, resolve deep-space frequencies, and guide the spacecraft back to Earth-Sol.',
      priority: 50,
    });
  }

  hints.push({
    id: 'creature-field-guide-hint',
    category: 'RESEARCH',
    title: 'Planetary Ecosystem Survey',
    description: 'Eight native species inhabit NOVA-7. Point crosshair and press [X] to scan organisms, or press [U] to consult the Creature Field Guide.',
    priority: 30,
  });

  return hints.sort((a, b) => b.priority - a.priority);
}
