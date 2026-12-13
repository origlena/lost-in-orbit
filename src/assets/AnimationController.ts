import * as THREE from 'three';

export interface PlayClipOptions {
  fadeDuration?: number;
  loop?: THREE.AnimationActionLoopStyles;
  repetitions?: number;
  clampWhenFinished?: boolean;
  timeScale?: number;
  restart?: boolean;
}

export interface AnimationControllerDiagnostics {
  clipNames: string[];
  activeClipName: string | null;
  paused: boolean;
  timeScale: number;
  disposed: boolean;
  missingClipRequests: string[];
}

/**
 * Reusable Three.js AnimationMixer controller supporting clip discovery,
 * exact and case-insensitive clip lookup, smooth crossfade transitions,
 * speed/timeScale controls, pause/resume, missing-clip diagnostics
 * (never fabricating nonexistent clips), and deterministic disposal.
 */
export class AnimationController {
  private readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips = new Map<string, THREE.AnimationClip>();
  private readonly lowerCaseIndex = new Map<string, string>();
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly missingClipRequests: string[] = [];
  private activeClipName: string | null = null;
  private paused = false;
  private globalTimeScale = 1;
  private disposed = false;

  constructor(
    root: THREE.Object3D,
    initialClips: ReadonlyArray<THREE.AnimationClip> = []
  ) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    this.registerClips(initialClips);
  }

  public registerClips(clips: ReadonlyArray<THREE.AnimationClip>): void {
    if (this.disposed) return;
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      if (clip && clip.name) {
        this.clips.set(clip.name, clip);
        this.lowerCaseIndex.set(clip.name.toLowerCase(), clip.name);
      }
    }
  }

  public findClipName(name: string): string | null {
    if (!name) return null;
    if (this.clips.has(name)) return name;
    return this.lowerCaseIndex.get(name.toLowerCase()) ?? null;
  }

  public hasClip(name: string): boolean {
    return this.findClipName(name) !== null;
  }

  public getClipNames(): ReadonlyArray<string> {
    return Array.from(this.clips.keys());
  }

  public getClipDuration(name: string): number | null {
    const resolved = this.findClipName(name);
    if (!resolved) return null;
    return this.clips.get(resolved)?.duration ?? null;
  }

  public getActiveClipName(): string | null {
    return this.activeClipName;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public pause(): void {
    if (this.disposed) return;
    this.paused = true;
  }

  public resume(): void {
    if (this.disposed) return;
    this.paused = false;
  }

  public setTimeScale(scale: number): void {
    if (this.disposed || !Number.isFinite(scale)) return;
    this.globalTimeScale = Math.max(0, scale);
    this.mixer.timeScale = this.globalTimeScale;
  }

  public getTimeScale(): number {
    return this.globalTimeScale;
  }

  public getMissingClipRequests(): ReadonlyArray<string> {
    return this.missingClipRequests.slice();
  }

  public getDiagnostics(): AnimationControllerDiagnostics {
    return {
      clipNames: Array.from(this.clips.keys()),
      activeClipName: this.activeClipName,
      paused: this.paused,
      timeScale: this.globalTimeScale,
      disposed: this.disposed,
      missingClipRequests: this.missingClipRequests.slice(),
    };
  }

  public play(name: string, options: PlayClipOptions = {}): boolean {
    if (this.disposed) return false;
    const resolvedName = this.findClipName(name);
    if (!resolvedName) {
      // Clear diagnostic record — never fabricate nonexistent clips
      if (this.missingClipRequests.length < 32) {
        this.missingClipRequests.push(name);
      }
      return false;
    }

    const clip = this.clips.get(resolvedName)!;
    let action = this.actions.get(resolvedName);
    if (!action) {
      action = this.mixer.clipAction(clip);
      this.actions.set(resolvedName, action);
    }

    const fadeDuration = Math.max(0, options.fadeDuration ?? 0.18);
    const loopMode = options.loop ?? THREE.LoopRepeat;
    action.setLoop(loopMode, options.repetitions ?? Infinity);
    action.clampWhenFinished = Boolean(options.clampWhenFinished);
    action.timeScale = options.timeScale ?? 1;

    if (
      this.activeClipName === resolvedName &&
      action.isRunning() &&
      !options.restart
    ) {
      return true;
    }

    if (options.restart) {
      action.reset();
    }

    action.enabled = true;
    action.setEffectiveWeight(1);

    const prevAction =
      this.activeClipName && this.activeClipName !== resolvedName
        ? this.actions.get(this.activeClipName) ?? null
        : null;

    if (prevAction && prevAction.isRunning() && fadeDuration > 0) {
      action.reset();
      action.play();
      prevAction.crossFadeTo(action, fadeDuration, true);
    } else {
      if (prevAction && prevAction !== action) {
        prevAction.stop();
      }
      if (fadeDuration > 0) {
        action.fadeIn(fadeDuration);
      }
      action.play();
    }

    this.activeClipName = resolvedName;
    return true;
  }

  public stop(name?: string): void {
    if (this.disposed) return;
    if (name) {
      const resolved = this.findClipName(name);
      if (!resolved) return;
      const action = this.actions.get(resolved);
      action?.stop();
      if (this.activeClipName === resolved) {
        this.activeClipName = null;
      }
      return;
    }
    this.mixer.stopAllAction();
    this.activeClipName = null;
  }

  public update(deltaTime: number): void {
    if (
      this.disposed ||
      this.paused ||
      !Number.isFinite(deltaTime) ||
      deltaTime <= 0
    ) {
      return;
    }
    this.mixer.update(Math.min(0.1, deltaTime));
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.clips.clear();
    this.lowerCaseIndex.clear();
    this.activeClipName = null;
  }
}
