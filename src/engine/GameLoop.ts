import * as THREE from 'three';

/**
 * Decoupled simulation & rendering loop with clamped dt (<= 0.05s).
 * Uses requestAnimationFrame on GPUs and WebGL2 fenceSync afterDraw() pacing on
 * software WebGL (SwiftShader/llvmpipe) so CPU rendering never starves the browser.
 */
export class GameLoop {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly onTick: (dt: number) => void;

  private running = false;
  private rafId = 0;
  private timerId = 0;
  private lastTimestamp = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    onTick: (dt: number) => void
  ) {
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;
    this.onTick = onTick;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.scheduleNext(true);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
  }

  private readonly tick = (): void => {
    if (!this.running) return;
    this.rafId = 0;
    this.timerId = 0;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.onTick(clampedDt);

    if (!this.running) return;
    this.scheduleNext(false);
  };

  private scheduleNext(immediate: boolean): void {
    if (!this.running) return;
    if (!this.isSoftwareGl || immediate) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }
    this.afterDraw(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timerId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 80);
      }
    };
    this.timerId = window.setTimeout(poll, 5);
  }
}
