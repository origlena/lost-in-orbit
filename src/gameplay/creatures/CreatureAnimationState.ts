/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { CreatureInstance, CreatureState, SpeciesId } from './CreatureTypes';
import { getCreatureVisualSpec } from './CreatureVisualConfig';

export interface CreatureAnimationDecision {
  desiredClip: string;
  resolvedClip: string | null;
  usedFallbackClip: boolean;
  missingClipWarning: string | null;
  fadeDuration: number;
  timeScale: number;
  loopMode: THREE.AnimationActionLoopStyles;
  clampWhenFinished: boolean;
  emissiveIntensityMultiplier: number;
}

/**
 * Reusable, zero-allocation presentation-layer animation state machine for
 * all eight NOVA-7 creature species.
 *
 * Strictly reactive: reads authoritative `CreatureInstance` simulation state
 * (AI FSM state, velocity, yaw rate, burrowDepth, sighting/observation events)
 * and resolves smooth, flicker-free animation clips with hysteresis and
 * documented fallback chains. Never mutates `CreatureInstance`.
 */
export class CreatureAnimationStateMachine {
  public readonly speciesId: SpeciesId;
  private readonly spec;

  private prevAiState: CreatureState | null = null;
  private prevYaw = 0;
  private prevY = 0;
  private prevBurrowDepth = 0;
  private prevSighted = false;
  private prevObserved = false;
  private initialized = false;

  // Hysteresis & one-shot transition hold timers
  private isMovingHysteresis = false;
  private isTurningHysteresis = false;
  private oneShotClip: string | null = null;
  private oneShotRemaining = 0;
  private pulseCooldown = 6.0;
  private lastResolvedClip: string | null = null;
  private lastDesiredClip: string;
  private readonly missingClipWarnings = new Set<string>();

  // Pre-allocated decision object to eliminate per-frame garbage collection
  private readonly decision: CreatureAnimationDecision;

  constructor(speciesId: SpeciesId) {
    this.speciesId = speciesId;
    this.spec = getCreatureVisualSpec(speciesId);
    this.lastDesiredClip = this.spec.defaultIdleClip;
    this.decision = {
      desiredClip: this.spec.defaultIdleClip,
      resolvedClip: null,
      usedFallbackClip: false,
      missingClipWarning: null,
      fadeDuration: this.spec.defaultFadeSeconds,
      timeScale: 1,
      loopMode: THREE.LoopRepeat,
      clampWhenFinished: false,
      emissiveIntensityMultiplier: 1,
    };
  }

  public getLastClipName(): string | null {
    return this.lastResolvedClip;
  }

  public getMissingClipWarnings(): ReadonlyArray<string> {
    return Array.from(this.missingClipWarnings);
  }

  public reset(): void {
    this.initialized = false;
    this.prevAiState = null;
    this.isMovingHysteresis = false;
    this.isTurningHysteresis = false;
    this.oneShotClip = null;
    this.oneShotRemaining = 0;
    this.lastResolvedClip = null;
    this.lastDesiredClip = this.spec.defaultIdleClip;
  }

  public evaluate(
    creature: Readonly<CreatureInstance>,
    dt: number,
    availableClipLookup: (clipName: string) => string | null
  ): Readonly<CreatureAnimationDecision> {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.25, dt) : 0.016;

    if (!this.initialized) {
      this.initialized = true;
      this.prevAiState = creature.state;
      this.prevYaw = creature.yaw;
      this.prevY = creature.position.y;
      this.prevBurrowDepth = creature.burrowDepth;
      this.prevSighted = creature.sightingDiscovered;
      this.prevObserved = creature.observedDefensiveAction;
    }

    const horizSpeed = Math.hypot(creature.velocity.x, creature.velocity.z);
    // Hysteresis prevents rapid idle <-> move flicker near low velocities
    if (!this.isMovingHysteresis && horizSpeed > 0.35) {
      this.isMovingHysteresis = true;
    } else if (this.isMovingHysteresis && horizSpeed < 0.14) {
      this.isMovingHysteresis = false;
    }

    // Angular turn rate with wrap-safe delta & hysteresis
    let dYaw = creature.yaw - this.prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const yawRate = Math.abs(dYaw) / safeDt;
    if (!this.isTurningHysteresis && yawRate > 0.55) {
      this.isTurningHysteresis = true;
    } else if (this.isTurningHysteresis && yawRate < 0.22) {
      this.isTurningHysteresis = false;
    }

    const verticalVel = (creature.position.y - this.prevY) / safeDt;
    const stateJustChanged = this.prevAiState !== creature.state;
    const justSighted = !this.prevSighted && creature.sightingDiscovered;
    const justObserved = !this.prevObserved && creature.observedDefensiveAction;

    if (this.oneShotRemaining > 0) {
      this.oneShotRemaining = Math.max(0, this.oneShotRemaining - safeDt);
      if (this.oneShotRemaining <= 0) {
        this.oneShotClip = null;
      }
    }

    let desired = this.spec.defaultIdleClip;
    let timeScale = 1.0;
    let fade = this.spec.defaultFadeSeconds;
    let loopMode: THREE.AnimationActionLoopStyles = THREE.LoopRepeat;
    let clampWhenFinished = false;
    let emissiveMult = 1.0;

    switch (this.speciesId) {
      case SpeciesId.GLIMMER: {
        if (creature.state === CreatureState.FLEE) {
          this.oneShotClip = null;
          desired = 'Drift';
          timeScale = 1.45;
          emissiveMult = 1.4;
        } else {
          if (justSighted) {
            this.triggerOneShot('Discovery', 1.35);
          }
          if (this.oneShotClip) {
            desired = this.oneShotClip;
            loopMode = THREE.LoopOnce;
            clampWhenFinished = false;
            emissiveMult = 1.65;
          } else if (this.isMovingHysteresis) {
            desired = 'Drift';
            timeScale = 0.95 + horizSpeed * 0.12;
            emissiveMult = 1.05;
          } else if (creature.state === CreatureState.INVESTIGATE) {
            desired = 'Hover';
            timeScale = 1.15;
            emissiveMult = 1.3;
          } else {
            desired = creature.state === CreatureState.PATROL ? 'Hover' : 'Idle';
            emissiveMult = 0.95 + Math.sin(creature.animTime * 2.8) * 0.22;
          }
        }
        break;
      }

      case SpeciesId.FROST_CRAWLER: {
        if (stateJustChanged && this.prevAiState === CreatureState.DEFEND && creature.state !== CreatureState.DEFEND) {
          this.triggerOneShot('Recovery', 0.85);
        }
        if (creature.state === CreatureState.DEFEND) {
          this.oneShotClip = null;
          desired = creature.stateTimer < 0.75 ? 'Alert' : 'Territorial';
          fade = 0.14;
          emissiveMult = 1.65;
        } else if (this.oneShotClip) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
          emissiveMult = 1.1;
        } else if (creature.state === CreatureState.INVESTIGATE) {
          desired = 'Alert';
          emissiveMult = 1.3;
        } else if (this.isMovingHysteresis) {
          desired = this.isTurningHysteresis && horizSpeed < 1.2 ? 'Turn' : 'Crawl';
          timeScale = Math.max(0.7, Math.min(1.8, horizSpeed / 2.2));
        } else if (this.isTurningHysteresis) {
          desired = 'Turn';
        } else {
          desired = 'Idle';
        }
        break;
      }

      case SpeciesId.ECHO_STALKER: {
        if (stateJustChanged && creature.state === CreatureState.INVESTIGATE) {
          this.triggerOneShot('SoundReaction', 0.95);
        }
        if (creature.state === CreatureState.FLEE) {
          this.oneShotClip = null;
          desired = 'Retreat';
          timeScale = Math.max(1.0, Math.min(1.9, horizSpeed / 3.8));
          fade = 0.12;
          emissiveMult = 1.35;
        } else if (creature.state === CreatureState.DEFEND) {
          this.oneShotClip = null;
          desired = 'Alert';
          fade = 0.14;
          emissiveMult = 1.85;
        } else if (this.oneShotClip) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
          emissiveMult = 1.5;
        } else if (this.isMovingHysteresis) {
          desired = 'CautiousMove';
          timeScale = Math.max(0.75, Math.min(1.5, horizSpeed / 2.6));
          emissiveMult = creature.state === CreatureState.INVESTIGATE ? 1.35 : 0.95;
        } else {
          desired = 'Idle';
          emissiveMult = 0.85 + Math.sin(creature.animTime * 3.5) * 0.2;
        }
        break;
      }

      case SpeciesId.CRYSTAL_GUARDIAN: {
        if (stateJustChanged) {
          if (this.prevAiState === CreatureState.REST && creature.state !== CreatureState.REST) {
            this.triggerOneShot('Awakening', 1.45);
          } else if (this.prevAiState !== CreatureState.REST && creature.state === CreatureState.REST) {
            this.triggerOneShot('ReturnDormant', 1.35);
          }
        }
        if (this.oneShotClip) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
          clampWhenFinished = desired === 'ReturnDormant';
          emissiveMult = desired === 'Awakening' ? 1.55 : 0.75;
        } else if (creature.state === CreatureState.REST) {
          desired = 'Dormant';
          emissiveMult = 0.45;
        } else if (creature.state === CreatureState.DEFEND) {
          desired = 'DefensiveReaction';
          fade = 0.2;
          emissiveMult = 1.95;
        } else if (this.isMovingHysteresis) {
          desired = 'GuardMove';
          timeScale = Math.max(0.75, Math.min(1.4, horizSpeed / 1.3));
          emissiveMult = 1.15;
        } else {
          desired = 'Idle';
          emissiveMult = 1.0;
        }
        break;
      }

      case SpeciesId.AETHER_DRIFTER: {
        this.pulseCooldown -= safeDt;
        if (justSighted || (this.pulseCooldown <= 0 && creature.state !== CreatureState.FLEE)) {
          this.pulseCooldown = 8.5 + (creature.animTime % 4);
          this.triggerOneShot('LightPulse', 1.45);
        }
        if (this.oneShotClip && creature.state !== CreatureState.FLEE) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
          emissiveMult = 1.55;
        } else if (this.isTurningHysteresis) {
          desired = 'GentleTurn';
          emissiveMult = 1.1;
        } else if (this.isMovingHysteresis || creature.state === CreatureState.PATROL || creature.state === CreatureState.FLEE) {
          desired = 'Glide';
          timeScale = creature.state === CreatureState.FLEE ? 1.45 : 1.0;
          emissiveMult = creature.state === CreatureState.FLEE ? 1.35 : 1.05;
        } else {
          desired = 'FloatingIdle';
          emissiveMult = 0.9 + Math.sin(creature.animTime * 2.0) * 0.2;
        }
        break;
      }

      case SpeciesId.BURROWER: {
        const emerging =
          creature.state !== CreatureState.BURROW &&
          this.prevBurrowDepth > 0.35 &&
          creature.burrowDepth < this.prevBurrowDepth;
        if (emerging && this.oneShotClip !== 'SurfaceEmergence') {
          this.triggerOneShot('SurfaceEmergence', 0.85);
        }

        if (creature.state === CreatureState.BURROW) {
          this.oneShotClip = null;
          desired = 'BurrowMove';
          timeScale = 1.25;
          fade = 0.12;
          emissiveMult = 1.35;
        } else if (this.oneShotClip) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
        } else if (creature.state === CreatureState.FLEE) {
          desired = 'Retreat';
          timeScale = Math.max(1.0, Math.min(1.6, horizSpeed / 3.2));
        } else if (creature.state === CreatureState.INVESTIGATE || creature.state === CreatureState.DEFEND) {
          desired = 'Alert';
          emissiveMult = 1.3;
        } else if (this.isMovingHysteresis) {
          desired = 'Retreat';
          timeScale = Math.max(0.75, Math.min(1.25, horizSpeed / 2.8));
        } else {
          desired = 'Idle';
        }
        break;
      }

      case SpeciesId.SKY_RAY: {
        if (this.isTurningHysteresis) {
          desired = 'Turn';
          fade = 0.28;
        } else if (verticalVel < -0.35) {
          desired = 'GentleDescent';
          fade = 0.35;
        } else if (verticalVel > 0.35) {
          desired = 'WingMovement';
          timeScale = 1.1;
          fade = 0.28;
        } else if (!this.isMovingHysteresis) {
          desired = 'Hover';
          fade = 0.3;
        } else {
          // Alternate gentle soaring glide and rhythmic wing strokes smoothly
          const strokeCycle = creature.animTime % 7.0;
          desired = strokeCycle < 2.2 ? 'WingMovement' : 'Glide';
          fade = 0.38;
        }
        emissiveMult = 0.95 + Math.sin(creature.animTime * 2.2) * 0.2;
        break;
      }

      case SpeciesId.THE_ANCIENT: {
        if (justSighted) {
          this.triggerOneShot('Awakening', 2.9);
        } else if (justObserved || (stateJustChanged && creature.state === CreatureState.INVESTIGATE)) {
          this.triggerOneShot('StoryReaction', 3.1);
        }
        if (this.oneShotClip) {
          desired = this.oneShotClip;
          loopMode = THREE.LoopOnce;
          emissiveMult = 1.65;
        } else if (creature.state === CreatureState.REST) {
          desired = 'Dormant';
          emissiveMult = 0.65;
        } else if (creature.state === CreatureState.INVESTIGATE) {
          desired = 'StoryReaction';
          emissiveMult = 1.5;
        } else if (this.isMovingHysteresis || creature.state === CreatureState.PATROL) {
          desired = 'SlowMovement';
          timeScale = Math.max(0.75, Math.min(1.25, horizSpeed / 1.4 || 1.0));
          emissiveMult = 1.15 + Math.sin(creature.animTime * 1.1) * 0.2;
        } else {
          desired = 'SubtleIdle';
          emissiveMult = 1.0 + Math.sin(creature.animTime * 0.9) * 0.18;
        }
        break;
      }
    }

    // Resolve desired clip against available clips with documented fallback chain
    let resolved = availableClipLookup(desired);
    let usedFallbackClip = false;
    let missingWarning: string | null = null;

    if (!resolved) {
      usedFallbackClip = true;
      missingWarning = `Missing animation clip '${desired}' for species '${this.speciesId}'.`;
      this.missingClipWarnings.add(missingWarning);

      const fallbacks = this.spec.clipFallbacks[desired] ?? [];
      for (let i = 0; i < fallbacks.length; i++) {
        const candidate = availableClipLookup(fallbacks[i]);
        if (candidate) {
          resolved = candidate;
          break;
        }
      }
      if (!resolved) {
        resolved = availableClipLookup(this.spec.defaultIdleClip);
      }
    }

    this.prevAiState = creature.state;
    this.prevYaw = creature.yaw;
    this.prevY = creature.position.y;
    this.prevBurrowDepth = creature.burrowDepth;
    this.prevSighted = creature.sightingDiscovered;
    this.prevObserved = creature.observedDefensiveAction;
    this.lastDesiredClip = desired;
    this.lastResolvedClip = resolved;

    this.decision.desiredClip = desired;
    this.decision.resolvedClip = resolved;
    this.decision.usedFallbackClip = usedFallbackClip;
    this.decision.missingClipWarning = missingWarning;
    this.decision.fadeDuration = fade;
    this.decision.timeScale = timeScale;
    this.decision.loopMode = loopMode;
    this.decision.clampWhenFinished = clampWhenFinished;
    this.decision.emissiveIntensityMultiplier = emissiveMult;
    return this.decision;
  }

  private triggerOneShot(clipName: string, duration: number): void {
    this.oneShotClip = clipName;
    this.oneShotRemaining = duration;
  }
}
