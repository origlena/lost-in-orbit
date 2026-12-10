/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CreatureInstance,
  CreaturePerception,
  CreatureState,
  SpeciesId,
} from './CreatureTypes';

export interface FsmEvaluationResult {
  nextState: CreatureState;
  stateChanged: boolean;
  soundCueToPlay?: 'ambient' | 'warning' | 'flee' | 'chime';
  triggerDefensiveObserved: boolean;
}

export class CreatureStateMachine {
  public static evaluate(
    creature: CreatureInstance,
    perception: CreaturePerception,
    dt: number
  ): FsmEvaluationResult {
    creature.stateTimer += dt;
    let nextState = creature.state;
    let soundCueToPlay: FsmEvaluationResult['soundCueToPlay'] | undefined;
    let triggerDefensiveObserved = false;

    const { playerDistance, playerSoundVolume, playerFlashlightOn, playerApproachingFast } =
      perception;

    switch (creature.speciesId) {
      case SpeciesId.GLIMMER: {
        if (playerDistance < 4.5 && playerApproachingFast) {
          nextState = CreatureState.FLEE;
          if (creature.state !== CreatureState.FLEE) {
            soundCueToPlay = 'chime';
          }
        } else if (playerDistance < 12.0 && creature.state === CreatureState.IDLE) {
          nextState = CreatureState.INVESTIGATE;
        } else if (creature.stateTimer > 5.0 && creature.state !== CreatureState.PATROL) {
          nextState = CreatureState.PATROL;
        }
        break;
      }

      case SpeciesId.FROST_CRAWLER: {
        if (playerDistance < 6.0) {
          nextState = CreatureState.DEFEND;
          triggerDefensiveObserved = true;
          if (creature.state !== CreatureState.DEFEND) {
            soundCueToPlay = 'warning';
          }
        } else if (playerDistance > 11.0 && creature.state === CreatureState.DEFEND) {
          nextState = CreatureState.PATROL;
        } else if (creature.state === CreatureState.IDLE && creature.stateTimer > 3.5) {
          nextState = CreatureState.PATROL;
        } else if (creature.state === CreatureState.PATROL && creature.stateTimer > 6.5) {
          nextState = CreatureState.IDLE;
        }
        break;
      }

      case SpeciesId.ECHO_STALKER: {
        if (playerFlashlightOn && playerDistance < 9.0) {
          nextState = CreatureState.FLEE;
          triggerDefensiveObserved = true;
          if (creature.state !== CreatureState.FLEE) {
            soundCueToPlay = 'flee';
          }
        } else if (playerDistance < 7.0) {
          nextState = CreatureState.DEFEND;
          triggerDefensiveObserved = true;
          if (creature.state !== CreatureState.DEFEND) {
            soundCueToPlay = 'warning';
          }
        } else if (playerSoundVolume > 0.65 && playerDistance < 20.0) {
          nextState = CreatureState.INVESTIGATE;
        } else if (creature.stateTimer > 4.0 && creature.state !== CreatureState.PATROL) {
          nextState = CreatureState.PATROL;
        }
        break;
      }

      case SpeciesId.CRYSTAL_GUARDIAN: {
        if (playerDistance < 6.5 && playerSoundVolume >= 0.7) {
          nextState = CreatureState.DEFEND;
          triggerDefensiveObserved = true;
          if (creature.state !== CreatureState.DEFEND) {
            soundCueToPlay = 'warning';
          }
        } else if (playerDistance > 12.0 && creature.state !== CreatureState.REST) {
          nextState = CreatureState.REST;
        }
        break;
      }

      case SpeciesId.AETHER_DRIFTER: {
        if (creature.state === CreatureState.IDLE && creature.stateTimer > 2.5) {
          nextState = CreatureState.PATROL;
        } else if (playerDistance < 5.0 && playerApproachingFast) {
          nextState = CreatureState.FLEE;
          if (creature.state !== CreatureState.FLEE) {
            soundCueToPlay = 'chime';
          }
        } else if (creature.state === CreatureState.FLEE && playerDistance > 12.0) {
          nextState = CreatureState.PATROL;
        }
        break;
      }

      case SpeciesId.BURROWER: {
        if (playerDistance < 7.5) {
          nextState = CreatureState.BURROW;
          triggerDefensiveObserved = true;
          if (creature.state !== CreatureState.BURROW) {
            soundCueToPlay = 'flee';
          }
        } else if (playerDistance > 14.0 && creature.state === CreatureState.BURROW) {
          nextState = CreatureState.PATROL;
        } else if (creature.state === CreatureState.IDLE && creature.stateTimer > 3.0) {
          nextState = CreatureState.PATROL;
        }
        break;
      }

      case SpeciesId.SKY_RAY: {
        nextState = CreatureState.PATROL;
        break;
      }

      case SpeciesId.THE_ANCIENT: {
        if (playerDistance < 12.0 && playerSoundVolume > 0.8) {
          nextState = CreatureState.INVESTIGATE;
          triggerDefensiveObserved = true;
        } else {
          nextState = CreatureState.PATROL;
        }
        break;
      }
    }

    return {
      nextState,
      stateChanged: nextState !== creature.state,
      soundCueToPlay,
      triggerDefensiveObserved,
    };
  }
}
