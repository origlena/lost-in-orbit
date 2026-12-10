import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Encapsulates Three.js WebGLRenderer, RoomEnvironment PBR reflections,
 * responsive viewport sizing, context loss handling, and full GPU disposal.
 */
export class RenderSystem {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly isSoftwareGl: boolean;
  public readonly enableShadows: boolean;

  private readonly container: HTMLElement;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly resizeObserver: ResizeObserver;
  private onResizeCallback: ((w: number, h: number) => void) | null = null;
  private onContextLostCallback: ((lost: boolean) => void) | null = null;
  private visualQuality: 'high' | 'balanced' | 'performance' = 'high';

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.enableShadows = !this.isSoftwareGl;

    this.scene = new THREE.Scene();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.applyPixelRatioForQuality();
    this.renderer.shadowMap.enabled = this.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'game-canvas');
    container.appendChild(canvas);

    // Procedural studio IBL environment map for realistic metallic visors & hull reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResize);
  }

  public setVisualQuality(preset: 'high' | 'balanced' | 'performance'): void {
    this.visualQuality = preset;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = preset !== 'performance';
    }
    this.applyPixelRatioForQuality();
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);
  }

  private applyPixelRatioForQuality(): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (this.isSoftwareGl) {
      const ratio =
        this.visualQuality === 'performance'
          ? 0.55
          : this.visualQuality === 'balanced'
            ? 0.65
            : 0.75;
      this.renderer.setPixelRatio(ratio);
      return;
    }
    const maxDpr =
      this.visualQuality === 'performance'
        ? 1.0
        : this.visualQuality === 'balanced'
          ? 1.5
          : 2.0;
    this.renderer.setPixelRatio(Math.min(dpr, maxDpr));
  }

  public getMaxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public getAspect(): number {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    return w / h;
  }

  public onResize(cb: (width: number, height: number) => void): void {
    this.onResizeCallback = cb;
  }

  public onContextLost(cb: (lost: boolean) => void): void {
    this.onContextLostCallback = cb;
  }

  public precompile(camera: THREE.Camera): void {
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, camera);
    }
  }

  public render(camera: THREE.Camera): void {
    this.renderer.render(this.scene, camera);
  }

  private readonly handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.applyPixelRatioForQuality();
    this.renderer.setSize(width, height, false);
    this.onResizeCallback?.(width, height);
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCallback?.(true);
  };

  private readonly handleContextRestored = (): void => {
    this.onContextLostCallback?.(false);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.envRT.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
