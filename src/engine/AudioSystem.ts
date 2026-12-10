import { SpeciesId } from '../gameplay/creatures/CreatureTypes';
import { GameSettings } from './SettingsTypes';

export type AmbienceScene =
  | 'none'
  | 'spacecraft'
  | 'crash_aftermath'
  | 'awakening'
  | 'alien_moon'
  | 'underground_ice'
  | 'deep_space';

export type FootstepSurface = 'regolith' | 'basalt' | 'alloy' | 'crystal';

interface ActiveAmbienceRig {
  scene: AmbienceScene;
  gain: GainNode;
  stop: () => void;
}

/**
 * Layered procedural Web Audio API sound & ambience engine with dedicated
 * Master, SFX, Ambience, Music, and Voice gain buses.
 *
 * Note: All effects and soundscapes are synthesized procedurally via Web Audio API
 * (oscillators, filtered noise buffers, and biquad filters) rather than recorded foley.
 * Respects browser autoplay rules by unlocking audio lazily on valid user gestures.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private longNoiseBuffer: AudioBuffer | null = null;

  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private volumes = {
    master: 0.85,
    sfx: 0.85,
    ambience: 0.72,
    music: 0.65,
    voice: 0.9,
  };

  private targetAmbienceScene: AmbienceScene = 'none';
  private activeAmbience: ActiveAmbienceRig | null = null;
  private ambienceSuspended = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyBusVolumes();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyBusVolumes();
    return this.muted;
  }

  public applySettings(settings: GameSettings): void {
    this.volumes.master = settings.masterVolume;
    this.volumes.sfx = settings.sfxVolume;
    this.volumes.ambience = settings.ambienceVolume;
    this.volumes.music = settings.musicVolume;
    this.volumes.voice = settings.voiceVolume;
    this.applyBusVolumes();
  }

  public getChannelVolumes(): Readonly<typeof this.volumes> {
    return { ...this.volumes };
  }

  /**
   * Called on valid user interaction (button click, keydown, touch) to comply
   * with browser autoplay rules and start any pending ambient soundscape.
   */
  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureContext(true);
    if (ctx && this.targetAmbienceScene !== 'none' && !this.ambienceSuspended) {
      this.startAmbienceRig(this.targetAmbienceScene);
    }
  }

  public setAmbienceScene(scene: AmbienceScene): void {
    this.targetAmbienceScene = scene;
    if (scene === 'none') {
      this.stopAmbienceRig();
      return;
    }
    if (!this.unlocked || this.ambienceSuspended) return;
    if (this.activeAmbience?.scene === scene) return;
    this.startAmbienceRig(scene);
  }

  public setAmbiencePaused(paused: boolean): void {
    this.ambienceSuspended = paused;
    if (paused) {
      this.stopAmbienceRig();
    } else if (this.unlocked && this.targetAmbienceScene !== 'none') {
      this.startAmbienceRig(this.targetAmbienceScene);
    }
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if ((!allowWhenMuted && this.muted) || typeof window === 'undefined') {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.setupBuses(this.ctx);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended' && this.unlocked) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupBuses(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.voiceGain = ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.voiceGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.applyBusVolumes();
  }

  private applyBusVolumes(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.muted ? 0 : this.volumes.master;
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.03);
    this.sfxGain?.gain.setTargetAtTime(this.volumes.sfx, now, 0.03);
    this.ambienceGain?.gain.setTargetAtTime(this.volumes.ambience, now, 0.05);
    this.musicGain?.gain.setTargetAtTime(this.volumes.music, now, 0.05);
    this.voiceGain?.gain.setTargetAtTime(this.volumes.voice, now, 0.03);
  }

  private getSfxBus(ctx: AudioContext): AudioNode {
    return this.sfxGain ?? ctx.destination;
  }

  private getAmbienceBus(ctx: AudioContext): AudioNode {
    return this.ambienceGain ?? ctx.destination;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.3);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getLongNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.longNoiseBuffer) return this.longNoiseBuffer;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle pink-ish smoothing for wind / cabin air hum
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.8;
    }
    this.longNoiseBuffer = buffer;
    return buffer;
  }

  private stopAmbienceRig(): void {
    if (!this.activeAmbience) return;
    const prev = this.activeAmbience;
    this.activeAmbience = null;
    prev.stop();
  }

  private startAmbienceRig(scene: AmbienceScene): void {
    this.stopAmbienceRig();
    const ctx = this.ensureContext(true);
    if (!ctx || scene === 'none') return;

    const now = ctx.currentTime;
    const rigGain = ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);
    rigGain.connect(this.getAmbienceBus(ctx));

    const nodesToStop: Array<AudioScheduledSourceNode> = [];
    const nodesToDisconnect: Array<AudioNode> = [rigGain];

    if (scene === 'spacecraft' || scene === 'deep_space') {
      // Low mechanical hull hum + subtle dual-oscillator engine vibration
      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(scene === 'deep_space' ? 52 : 56, now);

      const vibration = ctx.createOscillator();
      vibration.type = 'triangle';
      vibration.frequency.setValueAtTime(112.4, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(190, now);

      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.11, now);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0.032, now);

      hum.connect(humGain);
      vibration.connect(vibGain);
      humGain.connect(lp);
      vibGain.connect(lp);
      lp.connect(rigGain);

      // Subtle cabin air circulation noise
      const air = ctx.createBufferSource();
      air.buffer = this.getLongNoiseBuffer(ctx);
      air.loop = true;
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(340, now);
      airFilter.Q.value = 0.8;
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.035, now);
      air.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(rigGain);

      hum.start(now);
      vibration.start(now);
      air.start(now);
      nodesToStop.push(hum, vibration, air);
      nodesToDisconnect.push(lp, humGain, vibGain, airFilter, airGain);

      rigGain.gain.exponentialRampToValueAtTime(0.85, now + 0.6);
    } else if (scene === 'crash_aftermath' || scene === 'awakening') {
      // Muffled pressurized pod interior drone + faint ringing tinnitus in crash aftermath
      const drone = ctx.createOscillator();
      drone.type = 'sine';
      drone.frequency.setValueAtTime(scene === 'crash_aftermath' ? 42 : 48, now);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.09, now);
      drone.connect(droneGain);
      droneGain.connect(rigGain);

      const muffledAir = ctx.createBufferSource();
      muffledAir.buffer = this.getLongNoiseBuffer(ctx);
      muffledAir.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(
        scene === 'crash_aftermath' ? 160 : 280,
        now
      );
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.055, now);
      muffledAir.connect(lp);
      lp.connect(airGain);
      airGain.connect(rigGain);

      drone.start(now);
      muffledAir.start(now);
      nodesToStop.push(drone, muffledAir);
      nodesToDisconnect.push(droneGain, lp, airGain);

      rigGain.gain.exponentialRampToValueAtTime(0.75, now + 0.8);
    } else if (scene === 'alien_moon') {
      // NOVA-7 cold wind + slow LFO filter sweep + deep geological sub-rumble
      const wind = ctx.createBufferSource();
      wind.buffer = this.getLongNoiseBuffer(ctx);
      wind.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(240, now);
      windFilter.Q.value = 1.9;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.09, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(110, now);
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.075, now);

      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(rigGain);

      // Deep sub-rumble
      const rumble = ctx.createOscillator();
      rumble.type = 'sine';
      rumble.frequency.setValueAtTime(38, now);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.045, now);
      rumble.connect(rumbleGain);
      rumbleGain.connect(rigGain);

      wind.start(now);
      lfo.start(now);
      rumble.start(now);
      nodesToStop.push(wind, lfo, rumble);
      nodesToDisconnect.push(windFilter, lfoGain, windGain, rumbleGain);

      rigGain.gain.exponentialRampToValueAtTime(0.85, now + 1.2);
    } else if (scene === 'underground_ice') {
      // Sub-glacial cavern low harmonic ice drone + subtle filtered draft + crystal shimmer
      const subDrone = ctx.createOscillator();
      subDrone.type = 'sine';
      subDrone.frequency.setValueAtTime(46, now);

      const iceHarmonic = ctx.createOscillator();
      iceHarmonic.type = 'triangle';
      iceHarmonic.frequency.setValueAtTime(142.8, now);

      const iceLp = ctx.createBiquadFilter();
      iceLp.type = 'lowpass';
      iceLp.frequency.setValueAtTime(320, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.085, now);
      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.024, now);

      subDrone.connect(subGain);
      iceHarmonic.connect(harmGain);
      subGain.connect(rigGain);
      harmGain.connect(iceLp);
      iceLp.connect(rigGain);

      const draft = ctx.createBufferSource();
      draft.buffer = this.getLongNoiseBuffer(ctx);
      draft.loop = true;
      const draftBp = ctx.createBiquadFilter();
      draftBp.type = 'bandpass';
      draftBp.frequency.setValueAtTime(190, now);
      draftBp.Q.value = 2.4;
      const draftGain = ctx.createGain();
      draftGain.gain.setValueAtTime(0.04, now);
      draft.connect(draftBp);
      draftBp.connect(draftGain);
      draftGain.connect(rigGain);

      subDrone.start(now);
      iceHarmonic.start(now);
      draft.start(now);
      nodesToStop.push(subDrone, iceHarmonic, draft);
      nodesToDisconnect.push(iceLp, subGain, harmGain, draftBp, draftGain);

      rigGain.gain.exponentialRampToValueAtTime(0.88, now + 1.0);
    }

    this.activeAmbience = {
      scene,
      gain: rigGain,
      stop: () => {
        const stopAt = ctx.currentTime + 0.16;
        try {
          rigGain.gain.cancelScheduledValues(ctx.currentTime);
          rigGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
        } catch {
          // Ignore
        }
        setTimeout(() => {
          for (const src of nodesToStop) {
            try {
              src.stop(stopAt);
              src.disconnect();
            } catch {
              // Ignore
            }
          }
          for (const node of nodesToDisconnect) {
            try {
              node.disconnect();
            } catch {
              // Ignore
            }
          }
        }, 220);
      },
    };
  }

  public playFootstep(surface: FootstepSurface = 'regolith'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq =
      surface === 'alloy'
        ? 980
        : surface === 'crystal'
          ? 1480
          : surface === 'basalt'
            ? 680
            : 460;
    filter.frequency.setValueAtTime(
      baseFreq + (Math.random() - 0.5) * 140,
      now
    );
    filter.Q.value =
      surface === 'crystal' ? 3.2 : surface === 'alloy' ? 2.4 : 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      surface === 'alloy' ? 0.085 : 0.072,
      now + 0.012
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.095);

    // Metallic clank / crystal chime overtone for alloy or crystal surfaces
    if (surface === 'alloy' || surface === 'crystal') {
      const osc = ctx.createOscillator();
      osc.type = surface === 'crystal' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(
        surface === 'crystal' ? 1240 + Math.random() * 180 : 210,
        now
      );
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.exponentialRampToValueAtTime(0.032, now + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(og);
      og.connect(this.getSfxBus(ctx));
      osc.start(now);
      osc.stop(now + 0.085);
    }
  }

  public playSuitRustle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.linearRampToValueAtTime(520, now + 0.14);
    bp.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.028, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.16);
  }

  public playAstronautBreath(deep = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = deep ? 1.4 : 0.95;
    const src = ctx.createBufferSource();
    src.buffer = this.getLongNoiseBuffer(ctx);

    // Helmet acoustic chamber bandpass resonance
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.linearRampToValueAtTime(640, now + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(340, now + dur);
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      deep ? 0.065 : 0.045,
      now + dur * 0.35
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  public playSuitBootup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.45);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public playHudTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.setValueAtTime(1180, now + 0.03);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.038, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCockpitButton(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.045);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playElectricalInterference(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800, now);
    hp.Q.value = 4.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.012, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.24);
  }

  public playSystemShutdown(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.72);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.72);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playCrashDebris(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.11 + Math.random() * 0.04;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(450 + i * 260, t);
      bp.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.09 / (i + 1), t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      src.start(t);
      src.stop(t + 0.18);
    }
  }

  public playHatchOpen(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Pneumatic seal hiss
    const src = ctx.createBufferSource();
    src.buffer = this.getLongNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1100, now);
    hp.frequency.exponentialRampToValueAtTime(2800, now + 0.45);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.exponentialRampToValueAtTime(0.09, now + 0.05);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    src.connect(hp);
    hp.connect(hg);
    hg.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.58);

    // Mechanical latch disengage
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(215, now + 0.36);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now + 0.08);
    og.gain.exponentialRampToValueAtTime(0.11, now + 0.12);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    osc.connect(og);
    og.connect(this.getSfxBus(ctx));
    osc.start(now + 0.08);
    osc.stop(now + 0.46);
  }

  public playRadioStaticBurst(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, now);
    bp.Q.value = 3.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.2);
  }

  public playDistantMoonResonance(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142.8, now);
    osc.frequency.exponentialRampToValueAtTime(108, now + 1.8);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(gain);
    gain.connect(this.getAmbienceBus(ctx));
    osc.start(now);
    osc.stop(now + 1.95);
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLand(impactSpeed: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const weight = Math.min(1, Math.max(0.25, impactSpeed / 12));
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14 * weight, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playCameraSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(640, now + 0.045);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playMine(isCrystal = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      (isCrystal ? 1450 : 620) + (Math.random() - 0.5) * 180,
      now
    );
    filter.Q.value = isCrystal ? 2.6 : 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.13);

    const osc = ctx.createOscillator();
    osc.type = isCrystal ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isCrystal ? 880 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(
      isCrystal ? 520 : 84,
      now + 0.11
    );

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.085, now + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(oscGain);
    oscGain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPlace(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.07);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBlockSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playError(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.setValueAtTime(140, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playCraft(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [440, 554.37, 659.25];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playConsume(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.23);
  }

  public playDamage(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playWarningBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(780, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playRepair(stage: 'hull' | 'power' | 'lifeSupport'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chords: Record<'hull' | 'power' | 'lifeSupport', number[]> = {
      hull: [220, 277.18, 329.63, 440],
      power: [329.63, 415.3, 493.88, 659.25],
      lifeSupport: [392.0, 493.88, 587.33, 783.99],
    };
    const notes = chords[stage];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = stage === 'power' ? 'sine' : 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.085, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playStructurePlace(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [130, 210, 315];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playOriChime(
    tone: 'info' | 'warning' | 'transmission' | 'success'
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const patterns: Record<typeof tone, number[]> = {
      info: [523.25, 659.25],
      success: [523.25, 659.25, 783.99],
      warning: [620, 440],
      transmission: [392, 587.33, 466.16],
    };
    const notes = patterns[tone];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = tone === 'warning' ? 'triangle' : 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.055, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playMissionComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.075, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playSignalStatic(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1420, now);
    bp.frequency.linearRampToValueAtTime(2180, now + 0.45);
    bp.frequency.linearRampToValueAtTime(980, now + 0.85);
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.9);

    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + i * 0.24;
      osc.frequency.setValueAtTime(714, t);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.032, t + 0.02);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(og);
      og.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  public playEmergencyAlarm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(340, now + 0.28);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playDescentRumble(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.linearRampToValueAtTime(360, now + 0.9);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 1.15);
  }

  public playImpactThud(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public playDistantRadioPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1428, t);
      osc.frequency.exponentialRampToValueAtTime(1180, t + 0.16);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.028, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.21);
    }
  }

  public playMetalCreak(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(86, now + 0.48);
    osc.frequency.linearRampToValueAtTime(104, now + 0.9);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.Q.value = 6.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.96);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.getAmbienceBus(ctx));
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playElectricalHumPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(60, now);
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(120, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.042, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(this.getAmbienceBus(ctx));
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.0);
    overtone.stop(now + 1.0);
  }

  public playPowerRestore(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Heavy relay clunk + rising turbine/capacitor surge + harmonic chord
    const bass = ctx.createOscillator();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(52, now);
    bass.frequency.exponentialRampToValueAtTime(185, now + 0.95);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.exponentialRampToValueAtTime(1600, now + 0.95);

    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.exponentialRampToValueAtTime(0.11, now + 0.08);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    bass.connect(lp);
    lp.connect(bg);
    bg.connect(this.getSfxBus(ctx));
    bass.start(now);
    bass.stop(now + 1.2);

    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + 0.3 + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.065, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playTerminalBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, now);
    osc.frequency.setValueAtTime(1320, now + 0.045);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDoorSlide(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getLongNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opening ? 380 : 620, now);
    bp.frequency.exponentialRampToValueAtTime(opening ? 760 : 320, now + 0.36);
    bp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    src.start(now);
    src.stop(now + 0.45);
  }

  public playCommsArrayActivate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Carrier lock sweep + harmonic ping
    const sweep = ctx.createOscillator();
    sweep.type = 'sine';
    sweep.frequency.setValueAtTime(210, now);
    sweep.frequency.exponentialRampToValueAtTime(1428, now + 1.15);

    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.08, now + 0.12);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

    sweep.connect(sg);
    sg.connect(this.getSfxBus(ctx));
    sweep.start(now);
    sweep.stop(now + 1.35);

    this.playSignalStatic();
  }

  public playElevatorHum(ascending: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(ascending ? 92 : 148, now);
    osc.frequency.linearRampToValueAtTime(ascending ? 148 : 88, now + 0.85);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playIceCrackWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.075;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600 + i * 420, t);
      bp.Q.value = 3.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.getSfxBus(ctx));
      src.start(t);
      src.stop(t + 0.13);
    }
  }

  public playArchiveUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [329.63, 440, 587.33, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(g);
      g.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playNavCoreDecode(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const tones = [392, 523.25, 659.25, 783.99, 1046.5];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(g);
      g.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playPropulsionTestBurn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getLongNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(640, now + 0.35);
    lp.frequency.exponentialRampToValueAtTime(210, now + 1.4);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.exponentialRampToValueAtTime(0.24, now + 0.16);
    nGain.gain.exponentialRampToValueAtTime(0.14, now + 0.9);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.48);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.getSfxBus(ctx));
    noise.start(now);
    noise.stop(now + 1.5);

    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(52, now);
    sub.frequency.exponentialRampToValueAtTime(84, now + 0.35);
    sub.frequency.exponentialRampToValueAtTime(48, now + 1.35);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.exponentialRampToValueAtTime(0.11, now + 0.14);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.42);
    sub.connect(sGain);
    sGain.connect(this.getSfxBus(ctx));
    sub.start(now);
    sub.stop(now + 1.45);
  }

  public playFuelTransferLatch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(this.getSfxBus(ctx));
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playPreLaunchSequence(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392, 523.25, 659.25];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(g);
      g.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  public playLaunchIgnition(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getLongNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    lp.frequency.exponentialRampToValueAtTime(920, now + 0.8);
    lp.frequency.exponentialRampToValueAtTime(320, now + 2.4);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.exponentialRampToValueAtTime(0.28, now + 0.25);
    nGain.gain.exponentialRampToValueAtTime(0.18, now + 1.6);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.getSfxBus(ctx));
    noise.start(now);
    noise.stop(now + 2.5);

    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(44, now);
    sub.frequency.exponentialRampToValueAtTime(110, now + 1.2);
    sub.frequency.exponentialRampToValueAtTime(64, now + 2.3);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.exponentialRampToValueAtTime(0.14, now + 0.2);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    sub.connect(sGain);
    sGain.connect(this.getSfxBus(ctx));
    sub.start(now);
    sub.stop(now + 2.45);
  }

  public playHarmonicPhaseLock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [142.8, 285.6, 428.4, 571.2];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      osc.connect(g);
      g.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  public playEarthArrivalChord(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(g);
      g.connect(this.getSfxBus(ctx));
      osc.start(t);
      osc.stop(t + 1.65);
    });
  }

  public playCreatureCall(
    speciesId: SpeciesId,
    cueType: 'ambient' | 'warning' | 'flee' | 'chime' = 'ambient',
    distance = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bus = this.getSfxBus(ctx);
    const spatialGain = Math.max(0.04, Math.min(1.0, 1.0 - distance / 35.0));

    switch (speciesId) {
      case SpeciesId.GLIMMER: {
        // High crystalline harmonic chime
        const baseFreq = cueType === 'flee' ? 1480 : 1174.66;
        const freqs = [baseFreq, baseFreq * 1.5, baseFreq * 2];
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const t = now + idx * 0.05;
          osc.frequency.setValueAtTime(freq, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.04 * spatialGain, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
          osc.connect(g);
          g.connect(bus);
          osc.start(t);
          osc.stop(t + 0.65);
        });
        break;
      }

      case SpeciesId.FROST_CRAWLER: {
        // Chitinous clicks and low threat hiss
        const clickCount = cueType === 'warning' ? 5 : 2;
        for (let i = 0; i < clickCount; i++) {
          const t = now + i * 0.07;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(cueType === 'warning' ? 420 : 280, t);
          osc.frequency.exponentialRampToValueAtTime(120, t + 0.05);

          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(650, t);
          filter.Q.setValueAtTime(4.0, t);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.06 * spatialGain, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

          osc.connect(filter);
          filter.connect(g);
          g.connect(bus);
          osc.start(t);
          osc.stop(t + 0.06);
        }
        break;
      }

      case SpeciesId.ECHO_STALKER: {
        // FM pitch trill / ultrasonic echolocation chirp
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const startFreq = cueType === 'warning' ? 680 : 540;
        const endFreq = cueType === 'flee' ? 220 : 380;
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.35);

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(14, now);
        const lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(45, now);
        lfo.connect(osc.frequency);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.07 * spatialGain, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

        osc.connect(g);
        g.connect(bus);
        lfo.start(now);
        osc.start(now);
        lfo.stop(now + 0.4);
        osc.stop(now + 0.4);
        break;
      }

      case SpeciesId.CRYSTAL_GUARDIAN: {
        // Deep sub-bass mineral resonance boom
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(58.27, now);
        osc.frequency.exponentialRampToValueAtTime(43.65, now + 1.2);

        const harm = ctx.createOscillator();
        harm.type = 'triangle';
        harm.frequency.setValueAtTime(116.54, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.12 * spatialGain, now + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

        osc.connect(g);
        harm.connect(g);
        g.connect(bus);
        osc.start(now);
        harm.start(now);
        osc.stop(now + 1.3);
        harm.stop(now + 1.3);
        break;
      }

      case SpeciesId.AETHER_DRIFTER: {
        // Ethereal wind chime chords
        const chord = [392.0, 587.33, 783.99, 1046.5];
        chord.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const t = now + idx * 0.08;
          osc.frequency.setValueAtTime(f, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.035 * spatialGain, t + 0.1);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
          osc.connect(g);
          g.connect(bus);
          osc.start(t);
          osc.stop(t + 1.45);
        });
        break;
      }

      case SpeciesId.BURROWER: {
        // Subterranean gravelly scuttle
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(80, now + 0.25);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(320, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.05 * spatialGain, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

        osc.connect(filter);
        filter.connect(g);
        g.connect(bus);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
      }

      case SpeciesId.SKY_RAY: {
        // Majestic sweeping glissando
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.9);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.07 * spatialGain, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);

        osc.connect(g);
        g.connect(bus);
        osc.start(now);
        osc.stop(now + 1.05);
        break;
      }

      case SpeciesId.THE_ANCIENT: {
        // Immense sub-harmonic leviathan rumble
        const osc1 = ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(36.7, now);
        osc1.frequency.exponentialRampToValueAtTime(32.7, now + 2.5);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(73.4, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.14 * spatialGain, now + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

        osc1.connect(g);
        osc2.connect(g);
        g.connect(bus);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 2.7);
        osc2.stop(now + 2.7);
        break;
      }
    }
  }

  public dispose(): void {
    this.stopAmbienceRig();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.musicGain = null;
    this.voiceGain = null;
    this.noiseBuffer = null;
    this.longNoiseBuffer = null;
  }
}
