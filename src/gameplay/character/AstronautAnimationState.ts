import * as THREE from 'three';
import { AnimationController } from '../../assets/AnimationController';
import { OxygenWarningLevel } from '../survival/OxygenSystem';
import {
  ASTRONAUT_CLIP_MAP,
  ASTRONAUT_LOCOMOTION_THRESHOLDS,
  AstronautActionTrigger,
  AstronautAnimState,
} from './AstronautCharacterConfig';

export interface AstronautAnimationInputs {
  grounded: boolean;
  isMoving: boolean;
  horizontalSpeed: number;
  verticalVelocity: number;
  isDead: boolean;
  healthRatio: number; // 0..1
  oxygenWarning: OxygenWarningLevel;
}

export interface AstronautAnimationSnapshot {
  logicalState: AstronautAnimState;
  resolvedClipName: string | null;
  actionOverlay: AstronautActionTrigger | null;
  isLocomotionRun: boolean;
  timeScale: number;
  missingClipWarnings: string[];
}

/**
 * Deterministic astronaut animation state controller with hysteresis (anti-chatter),
 * velocity-scaled playback speed, temporary one-shot action overlays, and safe
 * missing-clip fallback resolution. Never mutates gameplay physics state.
 */
export class AstronautAnimationStateMachine {
  private controller: AnimationController | null = null;
  private logicalState: AstronautAnimState = 'idle';
  private activeClipName: string | null = null;
  private locomotionRunActive = false;
  private locomotionWalkActive = false;
  private wasGrounded = true;
  private airborneTimer = 0;
  private jumpLatchTimer = 0;
  private landTimer = 0;
  private stateElapsed = 0;

  private actionOverlay: AstronautActionTrigger | null = null;
  private actionTimer = 0;
  private currentTimeScale = 1;

  private readonly missingClipWarnings: string[] = [];
  private readonly recordedMissing = new Set<string>();

  public bindController(controller: AnimationController | null): void {
    this.controller = controller;
    this.activeClipName = null;
    if (controller) {
      this.applyClipForState(this.logicalState, true, 0.05);
    }
  }

  public getState(): AstronautAnimState {
    return this.logicalState;
  }

  public getResolvedClipName(): string | null {
    return this.activeClipName;
  }

  public getSnapshot(): AstronautAnimationSnapshot {
    return {
      logicalState: this.logicalState,
      resolvedClipName: this.activeClipName,
      actionOverlay: this.actionOverlay,
      isLocomotionRun: this.locomotionRunActive,
      timeScale: this.currentTimeScale,
      missingClipWarnings: this.missingClipWarnings.slice(),
    };
  }

  public triggerJump(): void {
    this.jumpLatchTimer = 0.42;
    this.landTimer = 0;
    this.airborneTimer = 0.25;
  }

  public triggerLand(impactSpeed: number): void {
    if (impactSpeed >= 1.6) {
      this.landTimer = ASTRONAUT_LOCOMOTION_THRESHOLDS.landRecoveryDurationSeconds;
      this.jumpLatchTimer = 0;
    }
  }

  public triggerAction(action: AstronautActionTrigger): void {
    this.actionOverlay = action;
    if (action === 'scanner') {
      this.actionTimer = ASTRONAUT_LOCOMOTION_THRESHOLDS.scannerDurationSeconds;
    } else if (action === 'harvest') {
      this.actionTimer = ASTRONAUT_LOCOMOTION_THRESHOLDS.harvestDurationSeconds;
    } else if (action === 'build') {
      this.actionTimer = ASTRONAUT_LOCOMOTION_THRESHOLDS.buildDurationSeconds;
    } else {
      this.actionTimer = ASTRONAUT_LOCOMOTION_THRESHOLDS.interactDurationSeconds;
    }
  }

  public reset(): void {
    this.logicalState = 'idle';
    this.activeClipName = null;
    this.locomotionRunActive = false;
    this.locomotionWalkActive = false;
    this.wasGrounded = true;
    this.airborneTimer = 0;
    this.jumpLatchTimer = 0;
    this.landTimer = 0;
    this.stateElapsed = 0;
    this.actionOverlay = null;
    this.actionTimer = 0;
    this.currentTimeScale = 1;
    this.applyClipForState('idle', true, 0.08);
  }

  public update(dt: number, inputs: AstronautAnimationInputs): AstronautAnimState {
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    this.stateElapsed += safeDt;

    if (this.jumpLatchTimer > 0) {
      this.jumpLatchTimer = Math.max(0, this.jumpLatchTimer - safeDt);
    }
    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - safeDt);
    }
    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - safeDt);
      if (this.actionTimer === 0) {
        this.actionOverlay = null;
      }
    }

    // Track continuous airborne duration to ignore 1-2 frame terrain micro-steps
    if (!inputs.grounded) {
      this.airborneTimer += safeDt;
    } else {
      if (!this.wasGrounded && inputs.verticalVelocity <= -1.6) {
        this.landTimer = Math.max(
          this.landTimer,
          ASTRONAUT_LOCOMOTION_THRESHOLDS.landRecoveryDurationSeconds
        );
      }
      this.airborneTimer = 0;
      this.jumpLatchTimer = 0;
    }
    this.wasGrounded = inputs.grounded;

    // Hysteresis on walk / run thresholds so boundary speeds never oscillate
    const t = ASTRONAUT_LOCOMOTION_THRESHOLDS;
    const speed = Math.max(0, inputs.horizontalSpeed);
    if (!inputs.isMoving || speed < t.walkExitSpeed) {
      this.locomotionWalkActive = false;
      this.locomotionRunActive = false;
    } else {
      if (!this.locomotionWalkActive && speed >= t.walkEnterSpeed) {
        this.locomotionWalkActive = true;
      }
      if (this.locomotionRunActive) {
        if (speed < t.runExitSpeed) {
          this.locomotionRunActive = false;
        }
      } else if (speed >= t.runEnterSpeed) {
        this.locomotionRunActive = true;
      }
    }

    // Resolve target logical state with strict priority hierarchy
    let nextState: AstronautAnimState = 'idle';

    if (inputs.isDead) {
      nextState = 'dead';
    } else if (!inputs.grounded && (this.jumpLatchTimer > 0 || inputs.verticalVelocity > 1.8)) {
      nextState = 'jump';
    } else if (
      !inputs.grounded &&
      this.airborneTimer >= t.airborneFallDelaySeconds
    ) {
      nextState = 'fall';
    } else if (
      this.actionOverlay &&
      this.actionTimer > 0 &&
      !this.locomotionWalkActive &&
      !this.locomotionRunActive
    ) {
      nextState = this.actionOverlay;
    } else if (this.landTimer > 0 && !this.locomotionWalkActive) {
      nextState = 'land';
    } else if (this.locomotionRunActive) {
      nextState = 'run';
    } else if (this.locomotionWalkActive) {
      nextState = 'walk';
    } else if (inputs.oxygenWarning === 'critical' || inputs.oxygenWarning === 'depleted') {
      nextState = 'oxygen_warning';
    } else if (inputs.healthRatio > 0 && inputs.healthRatio < 0.35) {
      nextState = 'injured_idle';
    } else {
      nextState = 'idle';
    }

    // Update speed-scaled timeScale for locomotion clips
    let timeScale = 1;
    if (nextState === 'walk') {
      timeScale = THREE.MathUtils.clamp(0.72 + (speed / 5.4) * 0.44, 0.72, 1.32);
    } else if (nextState === 'run') {
      timeScale = THREE.MathUtils.clamp(0.84 + (speed / 8.2) * 0.38, 0.84, 1.38);
    } else if (nextState === 'oxygen_warning') {
      timeScale = 1.25;
    }
    this.currentTimeScale = timeScale;

    const changed = nextState !== this.logicalState;
    if (changed) {
      // Enforce slight minimum hold between walk/run/idle chatter (actions/jump/dead bypass hold)
      const bypassHold =
        nextState === 'dead' ||
        nextState === 'jump' ||
        nextState === 'land' ||
        nextState === 'interact' ||
        nextState === 'scanner' ||
        nextState === 'harvest' ||
        nextState === 'build' ||
        this.logicalState === 'jump' ||
        this.logicalState === 'fall';

      if (bypassHold || this.stateElapsed >= t.minLocomotionHoldSeconds) {
        const fade =
          nextState === 'jump' || nextState === 'land'
            ? 0.09
            : nextState === 'interact' || nextState === 'scanner'
              ? 0.12
              : t.defaultFadeSeconds;
        this.logicalState = nextState;
        this.stateElapsed = 0;
        this.applyClipForState(nextState, true, fade);
      }
    } else if (this.controller && this.activeClipName) {
      // Keep active locomotion clip playback speed matched continuously without restarting
      this.controller.play(this.activeClipName, {
        timeScale,
        fadeDuration: t.defaultFadeSeconds,
      });
    }

    return this.logicalState;
  }

  /**
   * Resolves the best matching real AnimationClip for a logical state using the configured
   * preference chain, logging missing-clip diagnostics cleanly without throwing or fabricating clips.
   */
  public resolveClipForState(state: AstronautAnimState): string | null {
    if (!this.controller) return null;
    const candidates = ASTRONAUT_CLIP_MAP[state];
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const match = this.controller.findClipName(candidate);
      if (match) {
        if (i > 0) {
          this.recordMissingClip(candidates[0], match);
        }
        return match;
      }
    }
    this.recordMissingClip(candidates[0], null);
    return null;
  }

  private recordMissingClip(requested: string, fallbackUsed: string | null): void {
    const key = `${requested}->${fallbackUsed ?? 'none'}`;
    if (this.recordedMissing.has(key)) return;
    this.recordedMissing.add(key);
    const msg = fallbackUsed
      ? `Astronaut animation clip '${requested}' not present; using fallback '${fallbackUsed}'.`
      : `Astronaut animation clip '${requested}' not found and no fallback clip matched.`;
    this.missingClipWarnings.push(msg);
  }

  private applyClipForState(
    state: AstronautAnimState,
    restartOneShot: boolean,
    fadeDuration: number
  ): void {
    if (!this.controller) return;
    const clipName = this.resolveClipForState(state);
    if (!clipName) return;

    const isOneShot =
      state === 'jump' ||
      state === 'land' ||
      state === 'interact' ||
      state === 'scanner' ||
      state === 'harvest' ||
      state === 'build';

    const ok = this.controller.play(clipName, {
      fadeDuration,
      loop: isOneShot ? THREE.LoopOnce : THREE.LoopRepeat,
      repetitions: isOneShot ? 1 : Infinity,
      clampWhenFinished: state === 'jump' || state === 'dead',
      timeScale: this.currentTimeScale,
      restart: restartOneShot && isOneShot,
    });
    if (ok) {
      this.activeClipName = clipName;
    }
  }
}
