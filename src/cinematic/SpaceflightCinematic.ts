import * as THREE from 'three';
import { VOICE_CATALOG } from '../audio/VoiceCatalog';
import { VoiceManager } from '../audio/VoiceManager';
import { AudioSystem } from '../engine/AudioSystem';
import { Vec3 } from '../engine/types';
import { CinematicHudState } from '../gameplay/story/StoryTypes';

export type SpaceflightCinematicKind = 'launch' | 'earth_return';

interface VoiceTrigger {
  atSeconds: number;
  lineId: string;
  triggered: boolean;
}

/**
 * Chapter 5 Launch Ascent & Earth Arrival Cinematic Controller.
 * - 'launch': Shows the repaired spacecraft igniting its thrusters on NOVA-7, lifting off from
 *   the glacial basin into Saturn's ring-lit orbit, and transitioning cleanly to the cabin deck.
 * - 'earth_return': Frames the Aethelgard-IV command canopy approaching sunlit Earth with the
 *   exact required final dialogue sequence ("ORI... is that really Earth?" -> "Welcome home, pilot.").
 */
export class SpaceflightCinematic {
  private active = false;
  private kind: SpaceflightCinematicKind = 'launch';
  private elapsed = 0;
  private duration = 11.5;
  private triggers: VoiceTrigger[] = [];
  private switchedToSpaceDeck = false;

  private readonly lookTarget = new THREE.Vector3();

  constructor(
    private readonly audio: AudioSystem,
    private readonly voice: VoiceManager
  ) {}

  public isActive(): boolean {
    return this.active;
  }

  public getKind(): SpaceflightCinematicKind {
    return this.kind;
  }

  public hasSwitchedToSpaceDeck(): boolean {
    return this.switchedToSpaceDeck;
  }

  public start(kind: SpaceflightCinematicKind): CinematicHudState {
    this.active = true;
    this.kind = kind;
    this.elapsed = 0;
    this.switchedToSpaceDeck = kind === 'earth_return';
    this.voice.stopDialogue();

    if (kind === 'launch') {
      this.duration = 11.5;
      this.triggers = [
        { atSeconds: 0.4, lineId: 'ch5_launch_ori_1', triggered: false },
        { atSeconds: 4.3, lineId: 'ch5_launch_astronaut_1', triggered: false },
        { atSeconds: 7.4, lineId: 'ch5_launch_ori_2', triggered: false },
      ];
      this.audio.playLaunchIgnition();
    } else {
      this.duration = 15.2;
      this.triggers = [
        {
          atSeconds: 0.6,
          lineId: 'ch5_earth_arrival_astronaut_1',
          triggered: false,
        },
        {
          atSeconds: 3.9,
          lineId: 'ch5_earth_arrival_ori_1',
          triggered: false,
        },
        {
          atSeconds: 8.6,
          lineId: 'ch5_earth_arrival_astronaut_2',
          triggered: false,
        },
        {
          atSeconds: 11.7,
          lineId: 'ch5_earth_arrival_ori_2',
          triggered: false,
        },
      ];
      this.audio.playEarthArrivalChord();
    }

    return this.buildHudState();
  }

  public stop(): void {
    this.active = false;
    this.voice.stopDialogue();
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    surfaceShipPos: Vec3,
    onSwitchToSpaceDeck: () => void
  ): { hud: CinematicHudState; finished: boolean } {
    if (!this.active) {
      return { hud: this.buildHudState(), finished: true };
    }

    this.elapsed += Math.min(dt, 0.1);

    for (const trig of this.triggers) {
      if (!trig.triggered && this.elapsed >= trig.atSeconds) {
        trig.triggered = true;
        const line = VOICE_CATALOG[trig.lineId];
        if (line) {
          this.voice.playDialogue(line);
        }
      }
    }

    if (this.kind === 'launch') {
      // Phase 1 (0..6.2s): Surface liftoff shot on NOVA-7 looking at the spacecraft ascending
      // Phase 2 (6.2..11.5s): Inside the command deck looking out the forward viewport into Saturn orbit
      if (this.elapsed < 6.2) {
        const t = this.elapsed / 6.2;
        const ease = t * t * (3 - 2 * t);
        const shake = Math.sin(this.elapsed * 34) * 0.08 * (1 - t * 0.5);
        camera.position.set(
          surfaceShipPos.x - 9.5 + ease * 3.2 + shake,
          surfaceShipPos.y + 3.2 + ease * 14.5,
          surfaceShipPos.z + 11.0 - ease * 4.0
        );
        this.lookTarget.set(
          surfaceShipPos.x,
          surfaceShipPos.y + 1.8 + ease * 22.0,
          surfaceShipPos.z
        );
        camera.lookAt(this.lookTarget);
      } else {
        if (!this.switchedToSpaceDeck) {
          this.switchedToSpaceDeck = true;
          onSwitchToSpaceDeck();
        }
        const t = (this.elapsed - 6.2) / Math.max(0.1, this.duration - 6.2);
        const ease = t * t * (3 - 2 * t);
        camera.position.set(
          0,
          1.68,
          -1.8 - ease * 1.6
        );
        this.lookTarget.set(0, 1.75, -28);
        camera.lookAt(this.lookTarget);
      }
    } else {
      // Earth Return Cinematic: Slow dolly forward toward the panoramic canopy watching sunlit Earth
      if (!this.switchedToSpaceDeck) {
        this.switchedToSpaceDeck = true;
        onSwitchToSpaceDeck();
      }
      const t = Math.min(1, this.elapsed / this.duration);
      const ease = t * t * (3 - 2 * t);
      camera.position.set(
        Math.sin(ease * Math.PI) * 0.35,
        1.72 + ease * 0.12,
        -2.4 - ease * 2.65
      );
      this.lookTarget.set(0, 2.05, -38);
      camera.lookAt(this.lookTarget);
    }

    const finished = this.elapsed >= this.duration;
    if (finished) {
      this.active = false;
    }

    return {
      hud: this.buildHudState(),
      finished,
    };
  }

  private buildHudState(): CinematicHudState {
    if (!this.active) {
      return {
        active: false,
        isReplay: false,
        sceneId: 'departure',
        sceneIndex: 1,
        totalScenes: 2,
        elapsedSeconds: 0,
        durationSeconds: this.duration,
        progress: 0,
        showTitleCard: false,
        locationStamp: '',
        captionSpeaker: null,
        captionText: null,
        signalAlert: null,
        warningBanner: null,
        blackoutOpacity: 0,
        awakeningStage: 'none',
        awakeningBlurPx: 0,
        awakeningVignette: 0,
        helmetBootLines: [],
        cockpitInteractReady: false,
        cockpitLookEnabled: false,
      };
    }

    const progress = Math.min(1, this.elapsed / this.duration);
    const activeVoice = this.voice.getSubtitleState();

    if (this.kind === 'launch') {
      const fadeOut =
        this.elapsed > 5.7 && this.elapsed < 6.7
          ? 1 - Math.abs(this.elapsed - 6.2) / 0.5
          : 0;
      return {
        active: true,
        isReplay: false,
        sceneId: 'departure',
        sceneIndex: this.elapsed < 6.2 ? 1 : 2,
        totalScenes: 2,
        elapsedSeconds: this.elapsed,
        durationSeconds: this.duration,
        progress,
        showTitleCard: this.elapsed >= 7.6 && this.elapsed <= 10.8,
        locationStamp:
          this.elapsed < 6.2
            ? 'CH 05 · NOVA-7 ORBITAL LIFTOFF'
            : 'CH 05 · SATURN ESCAPE TRAJECTORY',
        captionSpeaker: activeVoice?.speakerLabel ?? null,
        captionText: activeVoice?.text ?? null,
        signalAlert: null,
        warningBanner: null,
        blackoutOpacity: Math.max(0, Math.min(0.85, fadeOut * 0.85)),
        awakeningStage: 'none',
        awakeningBlurPx: 0,
        awakeningVignette: 0,
        helmetBootLines: [],
        cockpitInteractReady: false,
        cockpitLookEnabled: false,
      };
    }

    return {
      active: true,
      isReplay: false,
      sceneId: 'departure',
      sceneIndex: 2,
      totalScenes: 2,
      elapsedSeconds: this.elapsed,
      durationSeconds: this.duration,
      progress,
      showTitleCard: false,
      locationStamp: 'CH 05 · EARTH ORBITAL APPROACH · SOL-3',
      captionSpeaker: activeVoice?.speakerLabel ?? null,
      captionText: activeVoice?.text ?? null,
      signalAlert: null,
      warningBanner: null,
      blackoutOpacity: 0,
      awakeningStage: 'none',
      awakeningBlurPx: 0,
      awakeningVignette: 0,
      helmetBootLines: [],
      cockpitInteractReady: false,
      cockpitLookEnabled: false,
    };
  }
}
