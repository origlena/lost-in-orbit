import * as THREE from 'three';
import { VoiceManager } from '../audio/VoiceManager';
import { AudioSystem } from '../engine/AudioSystem';
import { Vec3 } from '../engine/types';
import {
  AwakeningStage,
  CinematicHudState,
  CinematicSceneId,
  HelmetBootLine,
} from '../gameplay/story/StoryTypes';
import { createSpacecraftHullTextures } from '../world/ProceduralTextures';

export const CINEMATIC_DURATION_SECONDS = 85;
const AWAKENING_INTERACTIVE_TIME = 82.8;
const POD_EXIT_DURATION = 1.1;
const RIG_ORIGIN_Y = 220;

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface SceneCue {
  id: CinematicSceneId;
  index: number;
  start: number;
  end: number;
  locationStamp: string;
}

const SCENE_TIMELINE: ReadonlyArray<SceneCue> = [
  {
    id: 'departure',
    index: 1,
    start: 0,
    end: 13,
    locationStamp: 'EARTH ORBIT — DEEP-SPACE TRANSIT VESSEL AETHELGARD-IV',
  },
  {
    id: 'the_signal',
    index: 2,
    start: 13,
    end: 25,
    locationStamp: 'OUTER SATURN APPROACH — ANOMALOUS CARRIER 142.8 MHz',
  },
  {
    id: 'malfunction',
    index: 3,
    start: 25,
    end: 38,
    locationStamp: 'DECK ALERT — NAVIGATION & POWER DISTRIBUTION FAILURE',
  },
  {
    id: 'emergency_landing',
    index: 4,
    start: 38,
    end: 52.2,
    locationStamp: 'EMERGENCY POD SEPARATION — DESCENT TO NOVA-7',
  },
  {
    id: 'awakening',
    index: 5,
    start: 52.2,
    end: AWAKENING_INTERACTIVE_TIME,
    locationStamp: 'DAMAGED LANDING POD — NOVA-7 SURFACE',
  },
  {
    id: 'player_control',
    index: 6,
    start: AWAKENING_INTERACTIVE_TIME,
    end: CINEMATIC_DURATION_SECONDS,
    locationStamp: 'EMERGENCY POD COCKPIT — READY FOR EVA EXIT',
  },
];

const HELMET_BOOT_SEQUENCE: ReadonlyArray<{
  time: number;
  line: HelmetBootLine;
}> = [
  {
    time: 63.6,
    line: {
      id: 'boot_suit',
      label: 'SUIT SYSTEM',
      status: 'INITIALIZING',
      severity: 'info',
    },
  },
  {
    time: 64.6,
    line: {
      id: 'boot_life',
      label: 'LIFE SUPPORT',
      status: 'DEGRADED',
      severity: 'warning',
    },
  },
  {
    time: 65.6,
    line: {
      id: 'boot_o2',
      label: 'OXYGEN',
      status: 'LIMITED',
      severity: 'warning',
    },
  },
  {
    time: 66.6,
    line: {
      id: 'boot_comms',
      label: 'EXTERNAL COMMUNICATION',
      status: 'OFFLINE',
      severity: 'critical',
    },
  },
  {
    time: 67.6,
    line: {
      id: 'boot_pilot',
      label: 'PILOT STATUS',
      status: 'ALIVE',
      severity: 'ok',
    },
  },
  {
    time: 68.6,
    line: {
      id: 'boot_loc',
      label: 'LOCATION',
      status: 'UNKNOWN',
      severity: 'warning',
    },
  },
];

export function createIdleCinematicHudState(): CinematicHudState {
  return {
    active: false,
    isReplay: false,
    sceneId: 'departure',
    sceneIndex: 1,
    totalScenes: SCENE_TIMELINE.length,
    elapsedSeconds: 0,
    durationSeconds: CINEMATIC_DURATION_SECONDS,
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

function createEarthCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const ocean = ctx.createLinearGradient(0, 0, 0, 256);
    ocean.addColorStop(0, '#071c3a');
    ocean.addColorStop(0.5, '#0b3b70');
    ocean.addColorStop(1, '#06152d');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 240, 512, 16);

    const drawLand = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      color: string
    ) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0.25, 0, Math.PI * 2);
      ctx.fill();
    };
    drawLand(110, 96, 56, 36, '#296348');
    drawLand(145, 162, 34, 46, '#347150');
    drawLand(265, 88, 68, 34, '#366b4c');
    drawLand(280, 148, 46, 44, '#64754d');
    drawLand(390, 102, 76, 38, '#33634d');
    drawLand(420, 178, 38, 24, '#737050');

    ctx.fillStyle = 'rgba(225, 242, 255, 0.34)';
    for (let i = 0; i < 32; i++) {
      const x = (i * 73) % 512;
      const y = 22 + ((i * 41) % 210);
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        32 + (i % 4) * 14,
        5 + (i % 3) * 3,
        0.12,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

type NavDisplayMode = 'normal' | 'signal' | 'malfunction' | 'damaged';

function createNavScreenTexture(): {
  texture: THREE.CanvasTexture;
  drawMode: (mode: NavDisplayMode, pulse: number) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const drawMode = (mode: NavDisplayMode, pulse: number) => {
    if (!ctx) return;
    ctx.fillStyle =
      mode === 'malfunction'
        ? '#1a060b'
        : mode === 'damaged'
          ? '#0b0a12'
          : '#040c1d';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle =
      mode === 'malfunction' || mode === 'damaged'
        ? 'rgba(239, 68, 68, 0.24)'
        : 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.font = 'bold 20px monospace';
    if (mode === 'normal') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('TRANSIT: EARTH -> SATURN ORBIT', 24, 42);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(42, 178);
      ctx.quadraticCurveTo(256, 72, 466, 152);
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(270 + Math.sin(pulse * 0.7) * 28, 120, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '16px monospace';
      ctx.fillText('TRAJECTORY NOMINAL · ORI ONLINE', 24, 224);
    } else if (mode === 'signal') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('UNIDENTIFIED SIGNAL · 142.8 MHz', 24, 42);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 24; x < 488; x += 4) {
        const amp = 24 + 28 * Math.sin(x * 0.05 + pulse * 8);
        const y = 132 + Math.sin(x * 0.18 + pulse * 14) * amp * 0.65;
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('SOURCE: NOVA-7 SURFACE · DECODING...', 24, 224);
    } else if (mode === 'malfunction') {
      ctx.fillStyle = pulse > 0.5 ? '#ef4444' : '#f59e0b';
      ctx.fillText('CRITICAL MALFUNCTION // NAV OFFLINE', 24, 46);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('POWER BUS: 12%  ·  COMMS: LOST', 24, 118);
      ctx.fillText('EMERGENCY LANDING POD ARMED', 24, 158);
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('TARGET: NOVA-7 EQUATORIAL BASIN', 24, 218);
    } else {
      const flicker = Math.sin(pulse * 21) > -0.65;
      if (flicker) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('HULL IMPACT // EMERGENCY POD #01', 24, 44);
        ctx.fillStyle = '#f59e0b';
        ctx.font = '16px monospace';
        ctx.fillText('LIFE SUPPORT: DEGRADED · O2 RESERVE', 24, 102);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('ORI LINK: STANDBY // MANUAL HATCH', 24, 144);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('PRESS [F] TO ACTIVATE POD HATCH', 24, 214);
      }
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(310, 0);
      ctx.lineTo(276, 94);
      ctx.lineTo(332, 168);
      ctx.lineTo(298, 256);
      ctx.moveTo(276, 94);
      ctx.lineTo(212, 134);
      ctx.stroke();
    }
    texture.needsUpdate = true;
  };

  drawMode('normal', 0);
  return { texture, drawMode };
}

function createSidePanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#061022';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('AUX TELEMETRY', 20, 34);
    for (let i = 0; i < 6; i++) {
      const y = 56 + i * 28;
      ctx.fillStyle = '#0f2444';
      ctx.fillRect(20, y, 216, 14);
      ctx.fillStyle = i === 4 ? '#f59e0b' : '#38bdf8';
      ctx.fillRect(20, y, 70 + ((i * 47) % 130), 14);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stage 6 Overhauled Opening Cinematic & First-Person Awakening Controller.
 *
 * Includes:
 * - Full 3D Exterior `Aethelgard-IV` Spacecraft model + detachable Emergency Escape Pod
 *   for exterior establishing, tracking, malfunction distress, and crash-approach shots:
 *   - Scene 1 (0–13s): Exterior orbital view of Earth with the full 3D spacecraft travelling
 *     away from Earth with quad engine plumes, navigation lights, and moving starfield,
 *     followed by a cinematic dorsal/side tracking pass.
 *   - Scene 2 (13–25s): Exterior rear & flank tracking shot approaching Saturn & NOVA-7
 *     (13–18.4s), then smoothly pushing through the cockpit canopy into the 3D flight deck
 *     (18.4–25s) to inspect the `142.8 MHz` carrier wave display.
 *   - Scene 3 (25–38s): Cockpit malfunction warning strobes & ORI diagnostics (25–31.4s),
 *     then cutting to an exterior view of the spacecraft in distress (31.4–38s) with
 *     sputtering thrusters, red hull hazard strobes, and attitude instability.
 *   - Scene 4 (38–52.2s): Exterior crash approach toward NOVA-7 (38–44.8s) showing
 *     emergency landing pod separation and atmospheric entry streaks, then cutting inside
 *     the descending pod for final impact (44.8–52.2s).
 *   - Scene 5 & 6 (52.2–85s): Seamless first-person awakening sequence inside the damaged
 *     landing pod on NOVA-7 with helmet HUD boot, ORI initialization, free look, and pod exit.
 */
export class OpeningCinematic {
  private readonly scene: THREE.Scene;
  private readonly audio: AudioSystem;
  private readonly voice: VoiceManager | null;

  private active = false;
  private isReplay = false;
  private elapsed = 0;

  // Interactive cockpit awakening & exit state
  private podExitActive = false;
  private podExitElapsed = 0;
  private lastWallClockMs: number | null = null;
  private cockpitLookYaw = 0;
  private cockpitLookPitch = -0.05;

  private rigGroup: THREE.Group | null = null;
  private cockpitGroup: THREE.Group | null = null;
  private exteriorShipGroup: THREE.Group | null = null;
  private exteriorEscapePodGroup: THREE.Group | null = null;
  private exteriorPlumes: THREE.Mesh[] = [];
  private exteriorPlumeMat: THREE.MeshBasicMaterial | null = null;
  private exteriorThrusterCoreMat: THREE.MeshStandardMaterial | null = null;
  private exteriorNavPortMat: THREE.MeshStandardMaterial | null = null;
  private exteriorNavStarboardMat: THREE.MeshStandardMaterial | null = null;
  private exteriorStrobeMat: THREE.MeshStandardMaterial | null = null;
  private exteriorStarfield: THREE.Points | null = null;

  private earthGroup: THREE.Group | null = null;
  private earthMesh: THREE.Mesh | null = null;
  private cloudMesh: THREE.Mesh | null = null;
  private novaMoonGroup: THREE.Group | null = null;
  private descentStreaks: THREE.LineSegments | null = null;
  private dustPoints: THREE.Points | null = null;
  private dustPositions: Float32Array | null = null;
  private lightShaftMat: THREE.MeshBasicMaterial | null = null;
  private beaconMat: THREE.MeshBasicMaterial | null = null;
  private cockpitLight: THREE.PointLight | null = null;
  private emergencyLight: THREE.PointLight | null = null;
  private navScreenDraw:
    | ((mode: NavDisplayMode, pulse: number) => void)
    | null = null;
  private lastScreenRedraw = -1;
  private lastAmbienceTag = '';

  private triggeredCues = new Set<string>();
  private gpuDisposables: Array<() => void> = [];

  constructor(
    scene: THREE.Scene,
    audio: AudioSystem,
    voice: VoiceManager | null = null
  ) {
    this.scene = scene;
    this.audio = audio;
    this.voice = voice;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isReplayRun(): boolean {
    return this.isReplay;
  }

  public isInteractiveCockpitActive(): boolean {
    return (
      this.active &&
      !this.podExitActive &&
      this.elapsed >= AWAKENING_INTERACTIVE_TIME
    );
  }

  public isExteriorShotActive(): boolean {
    return Boolean(this.active && this.exteriorShipGroup?.visible);
  }

  public start(isReplay = false): CinematicHudState {
    this.stopAndCleanup();
    this.active = true;
    this.isReplay = isReplay;
    this.elapsed = 0;
    this.podExitActive = false;
    this.podExitElapsed = 0;
    this.lastWallClockMs =
      typeof performance !== 'undefined' ? performance.now() : null;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = -0.05;
    this.lastScreenRedraw = -1;
    this.lastAmbienceTag = '';
    this.triggeredCues.clear();

    this.buildOrbitalRig();
    this.setAmbienceOnce('spacecraft');
    return this.buildHudState();
  }

  /**
   * Jumps directly to a specific timeline timestamp (useful for testing/debugging awakening).
   */
  public seekTo(seconds: number): CinematicHudState {
    if (!this.active) return createIdleCinematicHudState();
    this.elapsed = Math.max(0, Math.min(AWAKENING_INTERACTIVE_TIME, seconds));
    this.podExitActive = false;
    this.podExitElapsed = 0;
    this.lastWallClockMs =
      typeof performance !== 'undefined' ? performance.now() : null;
    return this.buildHudState();
  }

  /**
   * Applies first-person look deltas while sitting inside the damaged pod cockpit.
   */
  public applyCockpitLook(dx: number, dy: number): void {
    if (!this.isInteractiveCockpitActive()) return;
    const sens = 0.0024;
    this.cockpitLookYaw = Math.max(
      -0.85,
      Math.min(0.85, this.cockpitLookYaw - dx * sens)
    );
    this.cockpitLookPitch = Math.max(
      -0.48,
      Math.min(0.45, this.cockpitLookPitch - dy * sens)
    );
  }

  /**
   * Player triggers `[F] Activate Emergency Pod Controls` to open the hatch and exit onto NOVA-7.
   */
  public activatePodExit(): boolean {
    if (!this.isInteractiveCockpitActive()) return false;
    this.podExitActive = true;
    this.podExitElapsed = 0;
    this.lastWallClockMs =
      typeof performance !== 'undefined' ? performance.now() : null;
    this.audio.playCockpitButton();
    this.audio.playHatchOpen();
    this.voice?.stopDialogue();
    return true;
  }

  public stopAndCleanup(): void {
    this.active = false;
    this.podExitActive = false;
    this.podExitElapsed = 0;
    this.lastWallClockMs = null;
    this.voice?.stopDialogue();

    if (this.rigGroup) {
      this.scene.remove(this.rigGroup);
      this.rigGroup = null;
    }
    for (const disposeFn of this.gpuDisposables) {
      disposeFn();
    }
    this.gpuDisposables = [];
    this.cockpitGroup = null;
    this.exteriorShipGroup = null;
    this.exteriorEscapePodGroup = null;
    this.exteriorPlumes = [];
    this.exteriorPlumeMat = null;
    this.exteriorThrusterCoreMat = null;
    this.exteriorNavPortMat = null;
    this.exteriorNavStarboardMat = null;
    this.exteriorStrobeMat = null;
    this.exteriorStarfield = null;
    this.earthGroup = null;
    this.earthMesh = null;
    this.cloudMesh = null;
    this.novaMoonGroup = null;
    this.descentStreaks = null;
    this.dustPoints = null;
    this.dustPositions = null;
    this.lightShaftMat = null;
    this.beaconMat = null;
    this.cockpitLight = null;
    this.emergencyLight = null;
    this.navScreenDraw = null;
  }

  private trackDisposable(fn: () => void): void {
    this.gpuDisposables.push(fn);
  }

  private setAmbienceOnce(
    scene: 'spacecraft' | 'crash_aftermath' | 'awakening' | 'alien_moon'
  ): void {
    if (this.lastAmbienceTag === scene) return;
    this.lastAmbienceTag = scene;
    this.audio.setAmbienceScene(scene);
  }

  private buildOrbitalRig(): void {
    const rig = new THREE.Group();
    rig.position.set(0, RIG_ORIGIN_Y, 0);

    // 0. Local Moving Starfield surrounding the orbital rig
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - (2 * ((i * 53) % starCount)) / starCount);
      const radius = 58 + (i % 6) * 8;
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.cos(phi);
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(starPositions, 3)
    );
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.32,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    rig.add(starPoints);
    this.exteriorStarfield = starPoints;
    this.trackDisposable(() => {
      starGeo.dispose();
      starMat.dispose();
    });

    // 1. Earth + Cloud Layer + Atmospheric Rim (Scene 1)
    const earthGroup = new THREE.Group();
    earthGroup.position.set(-7.2, 2.2, 19.5);

    const earthTex = createEarthCanvasTexture();
    this.trackDisposable(() => earthTex.dispose());

    const earthGeo = new THREE.SphereGeometry(8.6, 36, 24);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      emissive: 0x0b2545,
      emissiveIntensity: 0.38,
      roughness: 0.66,
      metalness: 0.08,
    });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    earthGroup.add(earth);
    this.earthMesh = earth;
    this.trackDisposable(() => {
      earthGeo.dispose();
      earthMat.dispose();
    });

    const cloudGeo = new THREE.SphereGeometry(8.78, 32, 20);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const clouds = new THREE.Mesh(cloudGeo, cloudMat);
    earthGroup.add(clouds);
    this.cloudMesh = clouds;
    this.trackDisposable(() => {
      cloudGeo.dispose();
      cloudMat.dispose();
    });

    const atmoGeo = new THREE.SphereGeometry(9.2, 32, 20);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmo = new THREE.Mesh(atmoGeo, atmoMat);
    earthGroup.add(atmo);
    this.trackDisposable(() => {
      atmoGeo.dispose();
      atmoMat.dispose();
    });

    rig.add(earthGroup);
    this.earthGroup = earthGroup;

    // Strong directional orbital sunlight + cool fill
    const spaceSun = new THREE.DirectionalLight(0xfff6e5, 3.4);
    spaceSun.position.set(18, 13, 12);
    rig.add(spaceSun);

    const cabinFill = new THREE.HemisphereLight(0x7dd3fc, 0x101c34, 0.86);
    rig.add(cabinFill);

    // 2. Approaching icy moon NOVA-7 + ringed Saturn backdrop
    const novaGroup = new THREE.Group();
    novaGroup.position.set(6, -2.5, -42);

    const novaGeo = new THREE.SphereGeometry(10.4, 36, 24);
    const novaMat = new THREE.MeshStandardMaterial({
      color: 0xa5bed9,
      roughness: 0.82,
      metalness: 0.08,
      emissive: 0x0c1e36,
      emissiveIntensity: 0.25,
    });
    const novaSphere = new THREE.Mesh(novaGeo, novaMat);
    novaGroup.add(novaSphere);

    const novaAtmoGeo = new THREE.SphereGeometry(10.95, 32, 20);
    const novaAtmoMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const novaAtmo = new THREE.Mesh(novaAtmoGeo, novaAtmoMat);
    novaGroup.add(novaAtmo);

    this.trackDisposable(() => {
      novaGeo.dispose();
      novaMat.dispose();
      novaAtmoGeo.dispose();
      novaAtmoMat.dispose();
    });

    const saturnGeo = new THREE.SphereGeometry(6.8, 28, 20);
    const saturnMat = new THREE.MeshStandardMaterial({
      color: 0xd4ba94,
      roughness: 0.86,
      metalness: 0.0,
    });
    const saturn = new THREE.Mesh(saturnGeo, saturnMat);
    saturn.position.set(-15, 11.5, -38);
    novaGroup.add(saturn);

    const ringGeo = new THREE.RingGeometry(8.8, 14.8, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe5d5bd,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(saturn.position);
    ring.rotation.x = Math.PI * 0.41;
    ring.rotation.y = 0.22;
    novaGroup.add(ring);
    this.trackDisposable(() => {
      saturnGeo.dispose();
      saturnMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    });

    novaGroup.visible = false;
    rig.add(novaGroup);
    this.novaMoonGroup = novaGroup;

    // 3. Full 3D Exterior `Aethelgard-IV` Spacecraft Model + Detachable Escape Pod
    this.buildExteriorSpacecraftRig(rig);

    // 4. Detailed Multi-Part Spacecraft / Emergency Pod Cockpit Interior
    const cockpit = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x141d30,
      roughness: 0.56,
      metalness: 0.62,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x2a3b5c,
      roughness: 0.34,
      metalness: 0.76,
    });
    const consoleMat = new THREE.MeshStandardMaterial({
      color: 0x0b1221,
      roughness: 0.68,
      metalness: 0.42,
    });
    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    });
    this.trackDisposable(() => {
      hullMat.dispose();
      trimMat.dispose();
      consoleMat.dispose();
      canopyGlassMat.dispose();
    });

    const dashGeo = new THREE.BoxGeometry(4.4, 0.74, 1.45);
    const dash = new THREE.Mesh(dashGeo, consoleMat);
    dash.position.set(0, -1.08, -1.9);
    dash.rotation.x = -0.22;
    cockpit.add(dash);
    this.trackDisposable(() => dashGeo.dispose());

    const wingGeo = new THREE.BoxGeometry(1.1, 0.46, 1.4);
    const sideTex = createSidePanelTexture();
    const sideScreenMat = new THREE.MeshBasicMaterial({ map: sideTex });
    const sideScreenGeo = new THREE.PlaneGeometry(0.76, 0.42);
    this.trackDisposable(() => {
      wingGeo.dispose();
      sideTex.dispose();
      sideScreenMat.dispose();
      sideScreenGeo.dispose();
    });

    for (const sign of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, hullMat);
      wing.position.set(sign * 1.68, -0.84, -1.25);
      wing.rotation.y = -sign * 0.48;
      wing.rotation.x = -0.18;
      cockpit.add(wing);

      const sideScreen = new THREE.Mesh(sideScreenGeo, sideScreenMat);
      sideScreen.position.set(sign * 1.42, -0.62, -1.16);
      sideScreen.rotation.y = -sign * 0.62;
      sideScreen.rotation.x = -0.24;
      cockpit.add(sideScreen);
    }

    const topBarGeo = new THREE.BoxGeometry(4.8, 0.28, 0.42);
    const topBar = new THREE.Mesh(topBarGeo, hullMat);
    topBar.position.set(0, 1.48, -1.98);
    cockpit.add(topBar);
    this.trackDisposable(() => topBarGeo.dispose());

    const beaconGeo = new THREE.BoxGeometry(0.56, 0.08, 0.14);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 1.32, -1.86);
    cockpit.add(beacon);
    this.beaconMat = beaconMat;
    this.trackDisposable(() => {
      beaconGeo.dispose();
      beaconMat.dispose();
    });

    const strutGeo = new THREE.BoxGeometry(0.19, 2.8, 0.26);
    for (const sign of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(sign * 1.92, 0.2, -1.95);
      strut.rotation.z = sign * 0.15;
      cockpit.add(strut);
    }
    this.trackDisposable(() => strutGeo.dispose());

    const glassGeo = new THREE.PlaneGeometry(3.7, 2.2);
    const glassMesh = new THREE.Mesh(glassGeo, canopyGlassMat);
    glassMesh.position.set(0, 0.34, -2.02);
    glassMesh.rotation.x = 0.08;
    cockpit.add(glassMesh);
    this.trackDisposable(() => glassGeo.dispose());

    const navScreen = createNavScreenTexture();
    this.navScreenDraw = navScreen.drawMode;
    this.trackDisposable(() => navScreen.texture.dispose());

    const screenGeo = new THREE.PlaneGeometry(1.52, 0.72);
    const screenMat = new THREE.MeshBasicMaterial({ map: navScreen.texture });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, -0.66, -1.42);
    screenMesh.rotation.x = -0.34;
    cockpit.add(screenMesh);
    this.trackDisposable(() => {
      screenGeo.dispose();
      screenMat.dispose();
    });

    const yokeGeo = new THREE.TorusGeometry(0.24, 0.032, 8, 20, Math.PI * 1.15);
    const yoke = new THREE.Mesh(yokeGeo, trimMat);
    yoke.position.set(0, -0.82, -1.04);
    yoke.rotation.z = Math.PI * 0.92;
    cockpit.add(yoke);
    this.trackDisposable(() => yokeGeo.dispose());

    const shaftGeo = new THREE.ConeGeometry(1.65, 4.6, 18, 1, true);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(0.55, 0.35, -1.4);
    shaft.rotation.z = 0.58;
    shaft.rotation.x = 0.25;
    cockpit.add(shaft);
    this.lightShaftMat = shaftMat;
    this.trackDisposable(() => {
      shaftGeo.dispose();
      shaftMat.dispose();
    });

    const particleCount = 110;
    const dustPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      dustPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 3.8;
      dustPositions[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.4) * 2.4;
      dustPositions[i * 3 + 2] = -0.2 - (((i * 29) % 100) / 100) * 2.2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(dustPositions, 3)
    );
    const dustMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.028,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    cockpit.add(dustPoints);
    this.dustPoints = dustPoints;
    this.dustPositions = dustPositions;
    this.trackDisposable(() => {
      dustGeo.dispose();
      dustMat.dispose();
    });

    const coolLight = new THREE.PointLight(0x38bdf8, 2.4, 8);
    coolLight.position.set(0, 0.45, -0.75);
    cockpit.add(coolLight);
    this.cockpitLight = coolLight;

    const alarmLight = new THREE.PointLight(0xef4444, 0, 10);
    alarmLight.position.set(0, 1.15, -1.35);
    cockpit.add(alarmLight);
    this.emergencyLight = alarmLight;

    rig.add(cockpit);
    this.cockpitGroup = cockpit;

    // 5. Atmospheric Descent Entry Streaks (Scene 4)
    const streakCount = 64;
    const streakPositions = new Float32Array(streakCount * 6);
    for (let i = 0; i < streakCount; i++) {
      const angle = (i / streakCount) * Math.PI * 2;
      const r = 1.9 + (i % 6) * 1.15;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * 0.76;
      const z = -1.5 - (i % 8) * 2.3;
      streakPositions[i * 6] = x;
      streakPositions[i * 6 + 1] = y;
      streakPositions[i * 6 + 2] = z;
      streakPositions[i * 6 + 3] = x * 1.08;
      streakPositions[i * 6 + 4] = y * 1.08;
      streakPositions[i * 6 + 5] = z - 4.2;
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(streakPositions, 3)
    );
    const streakMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
    });
    const streaks = new THREE.LineSegments(streakGeo, streakMat);
    streaks.visible = false;
    rig.add(streaks);
    this.descentStreaks = streaks;
    this.trackDisposable(() => {
      streakGeo.dispose();
      streakMat.dispose();
    });

    this.scene.add(rig);
    this.rigGroup = rig;
  }

  /**
   * Builds the high-detail 3D exterior `Aethelgard-IV` deep-space research vessel
   * (matching the redesigned `DamagedSpacecraftProp` silhouette) plus a detachable
   * Emergency Landing Pod for exterior establishing, tracking, malfunction, and descent shots.
   */
  private buildExteriorSpacecraftRig(rig: THREE.Group): void {
    const ship = new THREE.Group();

    const hullTex = createSpacecraftHullTextures(4);
    const ceramicHullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: hullTex.albedoMap,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: hullTex.roughnessMap,
      roughness: 0.54,
      metalness: 0.26,
    });
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.32,
      metalness: 0.84,
    });
    const accentOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.38,
      metalness: 0.25,
    });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0c1e38,
      roughness: 0.1,
      metalness: 0.92,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.55,
    });
    const thrusterCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.5,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 2.8,
    });
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const navPortMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 2.2,
    });
    const navStarboardMat = new THREE.MeshStandardMaterial({
      color: 0x052e16,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 2.2,
    });
    const strobeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.6,
    });

    this.exteriorThrusterCoreMat = thrusterCoreMat;
    this.exteriorPlumeMat = plumeMat;
    this.exteriorNavPortMat = navPortMat;
    this.exteriorNavStarboardMat = navStarboardMat;
    this.exteriorStrobeMat = strobeMat;

    this.trackDisposable(() => {
      hullTex.albedoMap.dispose();
      hullTex.bumpMap.dispose();
      hullTex.roughnessMap.dispose();
      ceramicHullMat.dispose();
      darkTitaniumMat.dispose();
      accentOrangeMat.dispose();
      canopyGlassMat.dispose();
      thrusterCoreMat.dispose();
      plumeMat.dispose();
      navPortMat.dispose();
      navStarboardMat.dispose();
      strobeMat.dispose();
    });

    const addPart = <T extends THREE.BufferGeometry>(
      parent: THREE.Object3D,
      geo: T,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number
    ): THREE.Mesh => {
      this.trackDisposable(() => geo.dispose());
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // Main pressurized hull body & dorsal spine (centered around y = 0, nose pointing -Z)
    addPart(
      ship,
      new THREE.BoxGeometry(4.3, 2.6, 5.2),
      ceramicHullMat,
      0,
      0,
      0.2
    );
    addPart(
      ship,
      new THREE.BoxGeometry(1.8, 0.55, 5.8),
      darkTitaniumMat,
      0,
      1.52,
      -0.1
    );
    addPart(
      ship,
      new THREE.BoxGeometry(4.44, 0.28, 4.8),
      accentOrangeMat,
      0,
      0.38,
      0.2
    );

    // Tapered nose fuselage & raked multi-pane cockpit canopy (-Z)
    addPart(
      ship,
      new THREE.BoxGeometry(3.6, 2.05, 2.1),
      ceramicHullMat,
      0,
      -0.18,
      -3.15
    );
    addPart(
      ship,
      new THREE.BoxGeometry(2.6, 1.4, 1.65),
      ceramicHullMat,
      0,
      -0.38,
      -4.75
    );
    const noseConeGeo = new THREE.ConeGeometry(0.95, 1.45, 16);
    noseConeGeo.rotateX(-Math.PI / 2);
    addPart(ship, noseConeGeo, darkTitaniumMat, 0, -0.42, -6.15);

    const canopy = addPart(
      ship,
      new THREE.BoxGeometry(2.55, 0.88, 2.15),
      canopyGlassMat,
      0,
      0.86,
      -3.35
    );
    canopy.rotation.x = 0.32;

    for (const mx of [-0.82, 0, 0.82]) {
      const mullion = addPart(
        ship,
        new THREE.BoxGeometry(0.09, 0.94, 2.2),
        darkTitaniumMat,
        mx,
        0.9,
        -3.35
      );
      mullion.rotation.x = 0.32;
    }

    // Port & Starboard cylindrical cryogenic/scientific modules
    const sidePodGeo = new THREE.CylinderGeometry(0.62, 0.62, 4.4, 16);
    sidePodGeo.rotateX(Math.PI / 2);
    this.trackDisposable(() => sidePodGeo.dispose());
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(sidePodGeo, ceramicHullMat);
      pod.position.set(side * 2.65, -0.1, 0.1);
      ship.add(pod);
    }

    // Swept delta wings (11.2m span) & wingtip stabilizers
    for (const side of [-1, 1]) {
      const innerWing = addPart(
        ship,
        new THREE.BoxGeometry(2.6, 0.3, 3.8),
        ceramicHullMat,
        side * 3.55,
        -0.45,
        0.15
      );
      innerWing.rotation.z = side * 0.1;

      const outerWing = addPart(
        ship,
        new THREE.BoxGeometry(1.65, 0.22, 2.55),
        darkTitaniumMat,
        side * 4.95,
        -0.58,
        0.55
      );
      outerWing.rotation.z = side * 0.16;

      const winglet = addPart(
        ship,
        new THREE.BoxGeometry(0.16, 0.92, 1.5),
        accentOrangeMat,
        side * 5.58,
        -0.22,
        0.72
      );
      winglet.rotation.z = -side * 0.18;
    }

    // Wingtip navigation beacons & dorsal warning strobe
    addPart(
      ship,
      new THREE.SphereGeometry(0.18, 12, 10),
      navPortMat,
      -5.65,
      0.24,
      0.72
    );
    addPart(
      ship,
      new THREE.SphereGeometry(0.18, 12, 10),
      navStarboardMat,
      5.65,
      0.24,
      0.72
    );
    addPart(
      ship,
      new THREE.SphereGeometry(0.2, 12, 10),
      strobeMat,
      0,
      2.22,
      -0.8
    );
    addPart(
      ship,
      new THREE.CylinderGeometry(0.55, 0.16, 0.24, 14),
      ceramicHullMat,
      0,
      1.95,
      -0.8
    );

    // Quad Aft Fusion Engine Nacelles + Lathe Bell Nozzles + Glowing Exhaust Plumes (+Z)
    const housingGeo = new THREE.CylinderGeometry(0.56, 0.7, 2.2, 16);
    housingGeo.rotateX(Math.PI / 2);
    const nozzlePoints = [
      new THREE.Vector2(0.3, 0.0),
      new THREE.Vector2(0.26, 0.16),
      new THREE.Vector2(0.45, 0.56),
      new THREE.Vector2(0.64, 0.9),
    ];
    const bellGeo = new THREE.LatheGeometry(nozzlePoints, 18);
    bellGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(0.38, 0.44, 0.28, 14);
    coreGeo.rotateX(Math.PI / 2);
    const plumeGeo = new THREE.ConeGeometry(0.58, 3.6, 16);
    plumeGeo.rotateX(-Math.PI / 2);
    this.trackDisposable(() => {
      housingGeo.dispose();
      bellGeo.dispose();
      coreGeo.dispose();
      plumeGeo.dispose();
    });

    const mounts = [
      { x: -2.5, y: 0.0, z: 2.35, scale: 1.0 },
      { x: 2.5, y: 0.0, z: 2.35, scale: 1.0 },
      { x: -3.88, y: -0.22, z: 2.05, scale: 0.78 },
      { x: 3.88, y: -0.22, z: 2.05, scale: 0.78 },
    ];
    this.exteriorPlumes = [];
    for (const m of mounts) {
      const housing = new THREE.Mesh(housingGeo, darkTitaniumMat);
      housing.position.set(m.x, m.y, m.z);
      housing.scale.setScalar(m.scale);
      ship.add(housing);

      const bell = new THREE.Mesh(bellGeo, darkTitaniumMat);
      bell.position.set(m.x, m.y, m.z + 0.98 * m.scale);
      bell.scale.setScalar(m.scale);
      ship.add(bell);

      const core = new THREE.Mesh(coreGeo, thrusterCoreMat);
      core.position.set(m.x, m.y, m.z + 1.25 * m.scale);
      core.scale.setScalar(m.scale);
      ship.add(core);

      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(m.x, m.y, m.z + 2.95 * m.scale);
      plume.scale.setScalar(m.scale);
      ship.add(plume);
      this.exteriorPlumes.push(plume);
    }

    // Engine light illuminating aft fuselage and space backdrop
    const engineLight = new THREE.PointLight(0x38bdf8, 3.2, 18);
    engineLight.position.set(0, 0, 5.2);
    ship.add(engineLight);

    // Detachable Emergency Escape Pod docked under the ventral/dorsal bay (separates in Scene 4)
    const podGroup = new THREE.Group();
    podGroup.position.set(0, -1.35, -1.2);
    addPart(
      podGroup,
      new THREE.CylinderGeometry(0.68, 0.88, 1.65, 12),
      ceramicHullMat,
      0,
      0,
      0
    );
    addPart(
      podGroup,
      new THREE.BoxGeometry(0.95, 0.24, 0.95),
      accentOrangeMat,
      0,
      -0.35,
      0
    );
    const podPlume = addPart(
      podGroup,
      new THREE.ConeGeometry(0.36, 1.6, 12),
      plumeMat,
      0,
      0,
      1.25
    );
    podPlume.rotation.x = -Math.PI / 2;
    podGroup.visible = false;
    ship.add(podGroup);
    this.exteriorEscapePodGroup = podGroup;

    rig.add(ship);
    this.exteriorShipGroup = ship;
  }

  private setExteriorMode(
    exteriorVisible: boolean,
    cockpitVisible: boolean
  ): void {
    if (this.exteriorShipGroup) {
      this.exteriorShipGroup.visible = exteriorVisible;
    }
    if (this.cockpitGroup) {
      this.cockpitGroup.visible = cockpitVisible;
    }
  }

  private triggerCueOnce(key: string, fn: () => void): void {
    if (this.triggeredCues.has(key)) return;
    this.triggeredCues.add(key);
    fn();
  }

  private animateCabinDust(dt: number, turbulence: number): void {
    if (!this.dustPoints || !this.dustPositions) return;
    const pos = this.dustPositions;
    const count = pos.length / 3;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx] +=
        Math.sin(this.elapsed * 0.7 + i) * dt * (0.04 + turbulence * 0.45);
      pos[idx + 1] += dt * (0.025 + turbulence * 0.3);
      if (pos[idx + 1] > 1.35) pos[idx + 1] = -1.05;
      if (pos[idx] > 1.9) pos[idx] = -1.9;
      if (pos[idx] < -1.9) pos[idx] = 1.9;
    }
    const attr = this.dustPoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  private updateExteriorEngineState(
    distressMode: boolean,
    t: number
  ): void {
    if (
      !this.exteriorThrusterCoreMat ||
      !this.exteriorPlumeMat ||
      !this.exteriorStrobeMat
    ) {
      return;
    }

    if (distressMode) {
      const flicker =
        Math.sin(t * 28) * Math.cos(t * 19) > -0.15 ? 1.0 : 0.18;
      const redPulse = Math.sin(t * 9.5) > 0 ? 3.2 : 0.3;
      this.exteriorThrusterCoreMat.emissive.setHex(
        flicker > 0.5 ? 0xf59e0b : 0xef4444
      );
      this.exteriorThrusterCoreMat.emissiveIntensity = 2.6 * flicker;
      this.exteriorPlumeMat.color.setHex(0xf59e0b);
      this.exteriorPlumeMat.opacity = 0.72 * flicker;
      this.exteriorStrobeMat.emissive.setHex(0xef4444);
      this.exteriorStrobeMat.emissiveIntensity = redPulse;
      for (let i = 0; i < this.exteriorPlumes.length; i++) {
        const plume = this.exteriorPlumes[i];
        const portStutter = i % 2 === 0 ? flicker : 0.35 + 0.65 * (1 - flicker);
        plume.scale.set(
          0.85,
          0.85,
          0.45 + 0.95 * portStutter
        );
      }
    } else {
      const smoothPulse = 0.9 + 0.1 * Math.sin(t * 7.5);
      this.exteriorThrusterCoreMat.emissive.setHex(0x38bdf8);
      this.exteriorThrusterCoreMat.emissiveIntensity = 2.9 * smoothPulse;
      this.exteriorPlumeMat.color.setHex(0x7dd3fc);
      this.exteriorPlumeMat.opacity = 0.84 * smoothPulse;
      this.exteriorStrobeMat.emissive.setHex(0x38bdf8);
      this.exteriorStrobeMat.emissiveIntensity =
        Math.sin(t * 4.5) > 0.6 ? 2.4 : 0.5;
      for (const plume of this.exteriorPlumes) {
        plume.scale.set(
          1.0,
          1.0,
          0.95 + 0.15 * Math.sin(t * 14)
        );
      }
    }
  }

  /**
   * Advances the cinematic & awakening timeline and updates Three.js camera & lighting.
   */
  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    playerPos: Vec3,
    landingPodPos: Vec3
  ): { hud: CinematicHudState; finished: boolean } {
    if (!this.active) {
      return { hud: createIdleCinematicHudState(), finished: true };
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const wallDt =
      this.lastWallClockMs !== null && nowMs > 0
        ? Math.min(0.25, Math.max(0, (nowMs - this.lastWallClockMs) / 1000))
        : dt;
    this.lastWallClockMs = nowMs > 0 ? nowMs : null;
    const stepDt = Math.max(dt, wallDt);

    // Advance pod exit transition once player activates pod controls
    if (this.podExitActive) {
      this.podExitElapsed = Math.min(
        POD_EXIT_DURATION,
        this.podExitElapsed + stepDt
      );
      this.elapsed =
        AWAKENING_INTERACTIVE_TIME +
        (this.podExitElapsed / POD_EXIT_DURATION) *
          (CINEMATIC_DURATION_SECONDS - AWAKENING_INTERACTIVE_TIME);

      const onSurface = this.podExitElapsed >= 0.35;
      if (this.rigGroup) {
        this.rigGroup.visible = !onSurface;
      }
      if (onSurface) {
        this.setAmbienceOnce('alien_moon');
        this.updatePodExitToSurface(camera, playerPos, landingPodPos);
      } else {
        this.updateDamagedCockpitAwakening(this.elapsed, stepDt, camera);
      }

      const finished = this.podExitElapsed >= POD_EXIT_DURATION;
      const hud = this.buildHudState();
      if (finished) {
        this.stopAndCleanup();
      }
      return { hud, finished };
    }

    if (this.elapsed < AWAKENING_INTERACTIVE_TIME) {
      this.elapsed = Math.min(AWAKENING_INTERACTIVE_TIME, this.elapsed + stepDt);
    }

    const t = this.elapsed;
    if (this.rigGroup) {
      this.rigGroup.visible = true;
    }

    if (t < 52.2) {
      this.updateOrbitalScenes(t, stepDt, camera);
    } else {
      this.updateDamagedCockpitAwakening(t, stepDt, camera);
    }

    return { hud: this.buildHudState(), finished: false };
  }

  private updateOrbitalScenes(
    t: number,
    dt: number,
    camera: THREE.PerspectiveCamera
  ): void {
    if (this.earthMesh) this.earthMesh.rotation.y += dt * 0.055;
    if (this.cloudMesh) this.cloudMesh.rotation.y += dt * 0.08;
    if (this.exteriorStarfield) {
      this.exteriorStarfield.rotation.y = t * 0.012;
      this.exteriorStarfield.position.z = (t * 0.65) % 14;
    }

    // =========================================================================
    // SCENE 1: EARTH ESTABLISHING SHOT & EXTERIOR SPACECRAFT TRACKING (0–13s)
    // =========================================================================
    if (t < 13) {
      const p = t / 13;
      this.setAmbienceOnce('spacecraft');
      this.setExteriorMode(true, false);
      this.updateExteriorEngineState(false, t);

      if (this.earthGroup) {
        this.earthGroup.visible = true;
        this.earthGroup.position.set(-7.5, 2.4, 18.5 + p * 4.5);
      }
      if (this.novaMoonGroup) this.novaMoonGroup.visible = false;
      if (this.descentStreaks) this.descentStreaks.visible = false;
      if (this.exteriorEscapePodGroup) {
        this.exteriorEscapePodGroup.visible = false;
      }

      if (t >= 1.5) {
        this.triggerCueOnce('voice_departure', () =>
          this.voice?.playDialogue('prologue_log_departure')
        );
      }

      if (this.exteriorShipGroup) {
        // Full 3D Aethelgard-IV cruising away from Earth toward -Z
        this.exteriorShipGroup.position.set(
          0,
          Math.sin(t * 0.7) * 0.14,
          4.2 - p * 11.5
        );
        this.exteriorShipGroup.rotation.set(
          -0.02,
          0,
          Math.sin(t * 0.45) * 0.04
        );
      }

      const shipZ = 4.2 - p * 11.5;
      if (t < 7.2) {
        // Shot 1A (0–7.2s): Wide exterior orbital establishing shot looking past the spacecraft's
        // forward quarter as the full 3D vessel flies away from sunlit Earth in the background (+Z)
        const s1 = t / 7.2;
        _pos.set(
          9.4 - s1 * 1.8,
          RIG_ORIGIN_Y + 3.4 - s1 * 0.6,
          shipZ - 11.2 + s1 * 2.2
        );
        _look.set(-1.8, RIG_ORIGIN_Y + 0.4, shipZ + 3.2);
      } else {
        // Shot 1B (7.2–13s): Sweeping exterior side & rear-quarter tracking shot showcasing
        // the spacecraft's full 11.4m wingspan, quad fusion engine plumes, and hull panel detail
        const s2 = (t - 7.2) / 5.8;
        _pos.set(
          -11.2 + s2 * 2.8,
          RIG_ORIGIN_Y + 3.2 - s2 * 0.7,
          shipZ + 8.8 - s2 * 3.8
        );
        _look.set(0, RIG_ORIGIN_Y + 0.1, shipZ - 1.5);
      }

      camera.position.copy(_pos);
      camera.lookAt(_look);
      return;
    }

    // =========================================================================
    // SCENE 2: EXTERIOR APPROACH TO SATURN/NOVA-7 -> COCKPIT TRANSITION (13–25s)
    // =========================================================================
    if (t < 25) {
      const p = (t - 13) / 12;
      this.animateCabinDust(dt, 0.12);
      if (this.earthGroup) this.earthGroup.visible = false;
      if (this.novaMoonGroup) {
        this.novaMoonGroup.visible = true;
        this.novaMoonGroup.position.set(
          5.5 - p * 2.5,
          -1.8 + p * 0.8,
          -42 + p * 8
        );
      }
      if (this.descentStreaks) this.descentStreaks.visible = false;
      if (this.exteriorEscapePodGroup) {
        this.exteriorEscapePodGroup.visible = false;
      }

      this.triggerCueOnce('signal_1', () => {
        this.audio.playSignalStatic();
        this.voice?.playDialogue('prologue_radio_signal');
      });
      if (t >= 18.6) {
        this.triggerCueOnce('signal_ori', () => {
          this.voice?.playDialogue('prologue_ori_signal');
        });
      }

      if (t < 18.4) {
        // Shot 2A (13–18.4s): Exterior over-the-shoulder tracking shot from behind the spacecraft
        // looking forward toward ringed Saturn & icy NOVA-7, then gliding toward the cockpit canopy
        const s = (t - 13) / 5.4;
        const ease = s * s * (3 - 2 * s);
        this.setExteriorMode(true, false);
        this.updateExteriorEngineState(false, t);

        if (this.exteriorShipGroup) {
          this.exteriorShipGroup.position.set(0, 0, 0);
          this.exteriorShipGroup.rotation.set(0, 0, Math.sin(t * 0.5) * 0.03);
        }

        _pos.set(
          THREE.MathUtils.lerp(6.8, 0.65, ease),
          RIG_ORIGIN_Y + THREE.MathUtils.lerp(3.2, 1.15, ease),
          THREE.MathUtils.lerp(11.4, -2.15, ease)
        );
        _look.set(
          THREE.MathUtils.lerp(1.2, 0, ease),
          RIG_ORIGIN_Y + THREE.MathUtils.lerp(-0.4, 0.35, ease),
          THREE.MathUtils.lerp(-22, -16, ease)
        );
        camera.position.copy(_pos);
        camera.lookAt(_look);
        return;
      }

      // Shot 2B (18.4–25s): Inside the 3D cockpit inspecting the 142.8 MHz carrier wave display
      const cp = (t - 18.4) / 6.6;
      this.setExteriorMode(false, true);
      if (this.cockpitLight) {
        this.cockpitLight.color.setHex(0x38bdf8);
        this.cockpitLight.intensity = 2.1 + Math.sin(t * 9) * 0.45;
      }
      if (this.emergencyLight) this.emergencyLight.intensity = 0;
      if (this.beaconMat) this.beaconMat.color.setHex(0x38bdf8);
      if (this.lightShaftMat) {
        this.lightShaftMat.color.setHex(0x7dd3fc);
        this.lightShaftMat.opacity = 0.075;
      }
      if (this.cockpitGroup) {
        this.cockpitGroup.rotation.set(0, 0, Math.sin(t * 0.4) * 0.02);
      }

      if (t - this.lastScreenRedraw > 0.18) {
        this.navScreenDraw?.('signal', t);
        this.lastScreenRedraw = t;
      }

      _pos.set(
        0.12 * Math.sin(cp * Math.PI),
        RIG_ORIGIN_Y + 0.04 - cp * 0.22,
        0.35 - cp * 0.32
      );
      _look.set(0, RIG_ORIGIN_Y - 0.34 - cp * 0.16, -3.2);
      camera.position.copy(_pos);
      camera.lookAt(_look);
      return;
    }

    // =========================================================================
    // SCENE 3: SYSTEM MALFUNCTION — COCKPIT ALERT + EXTERIOR DISTRESS (25–38s)
    // =========================================================================
    if (t < 38) {
      const p = (t - 25) / 13;
      const pulse = Math.sin(t * 7.5) * 0.5 + 0.5;
      this.animateCabinDust(dt, 0.45 + p * 0.5);
      if (this.earthGroup) this.earthGroup.visible = false;
      if (this.novaMoonGroup) {
        this.novaMoonGroup.visible = true;
        this.novaMoonGroup.position.set(
          3 - p * 3,
          -1 - p * 1.2,
          -34 + p * 12
        );
      }
      if (this.descentStreaks) this.descentStreaks.visible = false;
      if (this.exteriorEscapePodGroup) {
        this.exteriorEscapePodGroup.visible = false;
      }

      const alarmIdx = Math.floor((t - 25) / 2.6);
      this.triggerCueOnce(`alarm_${alarmIdx}`, () =>
        this.audio.playEmergencyAlarm()
      );
      if (t >= 26.2) {
        this.triggerCueOnce('voice_malfunction', () =>
          this.voice?.playDialogue('prologue_ori_malfunction')
        );
      }
      if (t >= 29.5) {
        this.triggerCueOnce('elec_1', () =>
          this.audio.playElectricalInterference()
        );
      }
      if (t >= 34.8) {
        this.triggerCueOnce('shutdown_1', () =>
          this.audio.playSystemShutdown()
        );
      }

      if (t < 31.4) {
        // Shot 3A (25–31.4s): Inside the cockpit as red warning strobes & ORI diagnostics erupt
        this.setExteriorMode(false, true);
        if (this.cockpitLight) {
          this.cockpitLight.intensity = 0.45 * (1 - p * 0.65);
        }
        if (this.emergencyLight) {
          this.emergencyLight.color.setHex(0xef4444);
          this.emergencyLight.intensity = 1.8 + pulse * 5.0;
        }
        if (this.beaconMat) {
          this.beaconMat.color.setHex(pulse > 0.45 ? 0xef4444 : 0x450a0a);
        }
        if (this.lightShaftMat) {
          this.lightShaftMat.color.setHex(0xef4444);
          this.lightShaftMat.opacity = 0.05 + pulse * 0.08;
        }
        if (this.cockpitGroup) {
          this.cockpitGroup.rotation.set(
            Math.sin(t * 2.4) * 0.08 * p,
            Math.cos(t * 1.7) * 0.05 * p,
            Math.sin(t * 3.1) * 0.18 * p
          );
        }

        if (t - this.lastScreenRedraw > 0.2) {
          this.navScreenDraw?.('malfunction', pulse);
          this.lastScreenRedraw = t;
        }

        const shake = p * 0.065;
        _pos.set(
          Math.sin(t * 29) * shake,
          RIG_ORIGIN_Y + Math.cos(t * 33) * shake,
          0.15 + p * 0.12
        );
        _look.set(Math.sin(t * 3) * 0.42 * p, RIG_ORIGIN_Y - 0.24, -8);
        camera.position.copy(_pos);
        camera.lookAt(_look);
        return;
      }

      // Shot 3B (31.4–38s): Exterior distress view of the Aethelgard-IV pitching & rolling
      // with sputtering amber/red engine plumes and warning strobes against NOVA-7
      const ep = (t - 31.4) / 6.6;
      this.setExteriorMode(true, false);
      this.updateExteriorEngineState(true, t);

      if (this.exteriorShipGroup) {
        this.exteriorShipGroup.position.set(
          Math.sin(t * 2.2) * 0.45,
          Math.cos(t * 1.8) * 0.35,
          0
        );
        this.exteriorShipGroup.rotation.set(
          -0.14 * ep + Math.sin(t * 3.2) * 0.09,
          Math.sin(t * 1.9) * 0.12,
          0.26 * Math.sin(t * 2.7)
        );
      }

      const extShake = 0.045;
      _pos.set(
        8.8 - ep * 2.4 + Math.sin(t * 24) * extShake,
        RIG_ORIGIN_Y + 2.8 - ep * 0.9 + Math.cos(t * 27) * extShake,
        9.4 - ep * 1.8
      );
      _look.set(0, RIG_ORIGIN_Y - 0.2, -3.2);
      camera.position.copy(_pos);
      camera.lookAt(_look);
      return;
    }

    // =========================================================================
    // SCENE 4: CRASH LANDING — EXTERIOR DESCENT & POD SEPARATION -> IMPACT (38–52.2s)
    // =========================================================================
    const p = Math.min(1, (t - 38) / 11);
    this.animateCabinDust(dt, t < 49 ? 1.15 : 0.15);
    if (this.earthGroup) this.earthGroup.visible = false;
    if (this.novaMoonGroup) {
      this.novaMoonGroup.visible = true;
      this.novaMoonGroup.position.set(0, -2.5 - p * 3.5, -22 + p * 13);
    }
    if (this.descentStreaks) {
      this.descentStreaks.visible = t < 49.0;
      this.descentStreaks.position.z = ((t * 18) % 6) - 2;
    }

    if (t >= 39.2) {
      this.triggerCueOnce('voice_descent', () =>
        this.voice?.playDialogue('prologue_ori_descent')
      );
    }

    const rumbleIdx = Math.floor((t - 38) / 1.8);
    if (t < 48.4) {
      this.triggerCueOnce(`rumble_${rumbleIdx}`, () =>
        this.audio.playDescentRumble()
      );
    }
    if (t >= 48.7) {
      this.triggerCueOnce('impact_thud', () => {
        this.voice?.stopDialogue();
        this.audio.playImpactThud();
        this.audio.playCrashDebris();
        this.setAmbienceOnce('crash_aftermath');
      });
    }
    if (t >= 50.2) {
      this.triggerCueOnce('breath_blackout', () =>
        this.audio.playAstronautBreath(true)
      );
    }

    if (t < 44.8) {
      // Shot 4A (38–44.8s): Exterior crash approach toward NOVA-7 showing the crippled
      // Aethelgard-IV plunging into the upper atmosphere while the Emergency Landing Pod
      // separates and streaks ahead toward the icy surface
      const dp = (t - 38) / 6.8;
      this.setExteriorMode(true, false);
      this.updateExteriorEngineState(true, t);

      if (this.exteriorShipGroup) {
        this.exteriorShipGroup.position.set(
          -0.8 * dp,
          1.2 - dp * 2.2,
          1.5 - dp * 7.5
        );
        this.exteriorShipGroup.rotation.set(
          -0.28 - dp * 0.16,
          0.08 * Math.sin(t * 3.5),
          0.32 + Math.sin(t * 4.2) * 0.14
        );
      }
      if (this.exteriorEscapePodGroup) {
        this.exteriorEscapePodGroup.visible = true;
        this.exteriorEscapePodGroup.position.set(
          1.2 * dp,
          -1.45 - dp * 1.8,
          -1.4 - dp * 6.2
        );
        this.exteriorEscapePodGroup.rotation.set(
          -0.25,
          0,
          Math.sin(t * 6) * 0.18
        );
      }

      const extShake = 0.06 + dp * 0.08;
      _pos.set(
        -8.6 + dp * 2.2 + Math.sin(t * 37) * extShake,
        RIG_ORIGIN_Y + 3.4 - dp * 1.4 + Math.cos(t * 41) * extShake,
        8.6 - dp * 4.8
      );
      _look.set(0, RIG_ORIGIN_Y - 1.0 - dp * 2.0, -10.5);
      camera.position.copy(_pos);
      camera.lookAt(_look);
      return;
    }

    // Shot 4B (44.8–52.2s): Inside the descending pod cockpit during final impact & blackout
    this.setExteriorMode(false, true);
    if (this.emergencyLight) {
      this.emergencyLight.color.setHex(0xf59e0b);
      this.emergencyLight.intensity = t < 49 ? 4.0 + Math.sin(t * 14) * 2.4 : 0;
    }
    if (this.cockpitGroup) {
      this.cockpitGroup.rotation.set(
        -0.16 * p + Math.sin(t * 9) * 0.04,
        0,
        Math.sin(t * 6.5) * 0.22
      );
    }

    const shake = t < 49.0 ? 0.05 + p * 0.15 : 0;
    _pos.set(
      Math.sin(t * 47) * shake,
      RIG_ORIGIN_Y + Math.cos(t * 53) * shake,
      0.1
    );
    _look.set(0, RIG_ORIGIN_Y - 0.65 - p * 0.4, -10);
    camera.position.copy(_pos);
    camera.lookAt(_look);
  }

  private updateDamagedCockpitAwakening(
    t: number,
    dt: number,
    camera: THREE.PerspectiveCamera
  ): void {
    // Damaged landing pod settled at a canted crash angle on NOVA-7
    this.setExteriorMode(false, true);
    this.animateCabinDust(dt, 0.14);
    if (this.earthGroup) this.earthGroup.visible = false;
    if (this.descentStreaks) this.descentStreaks.visible = false;
    if (this.novaMoonGroup) {
      this.novaMoonGroup.visible = true;
      this.novaMoonGroup.position.set(1.2, -9.8, -15.5);
    }

    const redFlicker =
      Math.sin(t * 3.8) * 0.5 + 0.5 + (Math.sin(t * 23) > 0.85 ? 0.6 : 0);
    if (this.cockpitLight) {
      this.cockpitLight.color.setHex(0x38bdf8);
      this.cockpitLight.intensity = t >= 63.5 ? 1.35 : 0.45;
    }
    if (this.emergencyLight) {
      this.emergencyLight.color.setHex(0xef4444);
      this.emergencyLight.intensity = 1.4 + redFlicker * 2.2;
    }
    if (this.beaconMat) {
      this.beaconMat.color.setHex(redFlicker > 0.5 ? 0xef4444 : 0x450a0a);
    }
    if (this.lightShaftMat) {
      this.lightShaftMat.color.setHex(t >= 70 ? 0x38bdf8 : 0xef4444);
      this.lightShaftMat.opacity = 0.06 + redFlicker * 0.03;
    }
    if (this.cockpitGroup) {
      this.cockpitGroup.rotation.set(-0.08, 0.04, 0.14);
    }

    if (t - this.lastScreenRedraw > 0.25) {
      this.navScreenDraw?.('damaged', t);
      this.lastScreenRedraw = t;
    }

    if (t >= 53.5) {
      this.triggerCueOnce('awaken_breath_2', () =>
        this.audio.playAstronautBreath(false)
      );
    }
    if (t >= 56.8) {
      this.triggerCueOnce('awaken_astronaut_1', () =>
        this.voice?.playDialogue('awaken_astronaut_1')
      );
    }
    if (t >= 59.8) {
      this.triggerCueOnce('awaken_astronaut_2', () =>
        this.voice?.playDialogue('awaken_astronaut_2')
      );
    }
    if (t >= 63.5) {
      this.triggerCueOnce('awaken_suit_boot', () => {
        this.setAmbienceOnce('awakening');
        this.audio.playSuitBootup();
      });
    }
    for (const item of HELMET_BOOT_SEQUENCE) {
      if (t >= item.time) {
        this.triggerCueOnce(`hud_tick_${item.line.id}`, () =>
          this.audio.playHudTick()
        );
      }
    }
    if (t >= 70.2) {
      this.triggerCueOnce('awaken_ori_1', () =>
        this.voice?.playDialogue('awaken_ori_1')
      );
    }
    if (t >= 75.0) {
      this.triggerCueOnce('awaken_ori_2', () =>
        this.voice?.playDialogue('awaken_ori_2')
      );
    }
    if (t >= 79.4) {
      this.triggerCueOnce('awaken_ori_3', () =>
        this.voice?.playDialogue('awaken_ori_3')
      );
    }

    const breathBob = Math.sin(t * 1.9) * 0.016;
    if (t < AWAKENING_INTERACTIVE_TIME) {
      const p = Math.min(1, (t - 52.2) / 11);
      const ease = 1 - Math.pow(1 - p, 2.5);
      const swayYaw = Math.sin(t * 0.75) * 0.14 * (1 - ease * 0.55);
      const slumpPitch = THREE.MathUtils.lerp(-0.34, -0.05, ease);
      const headRoll = THREE.MathUtils.lerp(0.24, 0.04, ease);

      camera.position.set(0, RIG_ORIGIN_Y - 0.12 + breathBob, 0.22);
      _euler.set(slumpPitch, swayYaw, headRoll, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
    } else {
      camera.position.set(0, RIG_ORIGIN_Y - 0.12 + breathBob, 0.22);
      _euler.set(this.cockpitLookPitch, this.cockpitLookYaw, 0.02, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
    }
  }

  private updatePodExitToSurface(
    camera: THREE.PerspectiveCamera,
    playerPos: Vec3,
    landingPodPos: Vec3
  ): void {
    const p = Math.min(
      1,
      Math.max(0, (this.podExitElapsed - 0.35) / (POD_EXIT_DURATION - 0.35))
    );
    const ease = p * p * (3 - 2 * p);

    const startX = landingPodPos.x + 1.1;
    const startY = playerPos.y + 1.48;
    const startZ = landingPodPos.z + 1.8;

    const endX = playerPos.x;
    const endY = playerPos.y + 1.62;
    const endZ = playerPos.z;

    _pos.set(
      THREE.MathUtils.lerp(startX, endX, ease),
      THREE.MathUtils.lerp(startY, endY, ease),
      THREE.MathUtils.lerp(startZ, endZ, ease)
    );
    _look.set(playerPos.x, playerPos.y + 1.56, playerPos.z - 12);
    camera.position.copy(_pos);
    camera.lookAt(_look);
  }

  private buildHudState(): CinematicHudState {
    const t = this.elapsed;
    const cue =
      SCENE_TIMELINE.find((s) => t >= s.start && t < s.end) ??
      SCENE_TIMELINE[SCENE_TIMELINE.length - 1];

    let captionSpeaker: string | null = null;
    let captionText: string | null = null;
    let signalAlert: string | null = null;
    let warningBanner: string | null = null;
    let blackoutOpacity = 0;
    let awakeningStage: AwakeningStage = 'none';
    let awakeningBlurPx = 0;
    let awakeningVignette = 0;
    let helmetBootLines: HelmetBootLine[] = [];
    let cockpitInteractReady = false;
    let cockpitLookEnabled = false;

    if (t < 13) {
      if (t < 1.3) blackoutOpacity = 1 - t / 1.3;
      if (t >= 1.4 && t < 12.2) {
        captionSpeaker = 'MISSION LOG · COMMANDER';
        captionText =
          'Day 412 of deep-space transit. Earth is long behind us as the Aethelgard-IV approaches Saturn’s outer orbital sector.';
      }
    } else if (t < 25) {
      signalAlert = 'UNIDENTIFIED TRANSMISSION · 142.8 MHz';
      if (t >= 13.4 && t < 18.4) {
        captionSpeaker = 'UNIDENTIFIED SIGNAL · 142.8 MHz';
        captionText =
          'Repeat... relay beacon four... vector NOVA-7... do not lose lock...';
      } else if (t >= 18.6 && t < 24.6) {
        captionSpeaker = 'ORI // SUIT AI';
        captionText =
          'Anomalous narrowband carrier detected across the navigation channel. Bearing matches an uncharted icy moon: NOVA-7.';
      }
    } else if (t < 38) {
      warningBanner = 'NAVIGATION UNSTABLE · POWER DISTRIBUTION FAILING';
      if (t >= 26.2 && t < 37.2) {
        captionSpeaker = 'ORI // SUIT AI';
        captionText =
          'Warning. Navigation control lost and communications offline. Power bus failing. Diverting reserve power to emergency landing pod.';
      }
    } else if (t < 52.2) {
      if (t < 49.0) {
        warningBanner = 'EMERGENCY LANDING SEQUENCE ACTIVE';
        if (t >= 39.2 && t < 47.6) {
          captionSpeaker = 'ORI // SUIT AI';
          captionText =
            'Emergency pod separation confirmed. Entering NOVA-7 descent corridor. Brace for surface impact.';
        }
      }
      if (t >= 48.4) {
        awakeningStage = 'blackout';
        blackoutOpacity = Math.min(1, (t - 48.4) / 0.8);
      }
    } else if (this.podExitActive) {
      awakeningStage = 'pod_exit';
      if (this.podExitElapsed < 0.35) {
        blackoutOpacity = Math.min(0.92, this.podExitElapsed / 0.32);
      } else {
        blackoutOpacity = Math.max(
          0,
          0.92 * (1 - (this.podExitElapsed - 0.35) / 0.55)
        );
      }
      awakeningVignette = Math.max(
        0,
        0.35 * (1 - this.podExitElapsed / POD_EXIT_DURATION)
      );
    } else if (t < AWAKENING_INTERACTIVE_TIME) {
      if (t < 56.8) {
        awakeningStage = 'returning';
        const p = Math.min(1, (t - 52.2) / 4.6);
        blackoutOpacity = Math.max(0, 1 - p * 1.15);
        awakeningBlurPx = Math.round((1 - p * 0.72) * 14 * 10) / 10;
        awakeningVignette = 0.92 - p * 0.34;
      } else if (t < 63.5) {
        awakeningStage = 'astronaut_audio';
        const p = Math.min(1, (t - 56.8) / 6.7);
        awakeningBlurPx = Math.round((1 - p) * 4.0 * 10) / 10;
        awakeningVignette = 0.58 - p * 0.16;
        if (t < 59.6) {
          captionSpeaker = 'ASTRONAUT';
          captionText = 'What... happened?';
        } else {
          captionSpeaker = 'ASTRONAUT';
          captionText = 'Is anyone receiving this? Mayday... Mayday...';
        }
      } else if (t < 70.0) {
        awakeningStage = 'helmet_boot';
        awakeningVignette = 0.38;
        helmetBootLines = HELMET_BOOT_SEQUENCE.filter(
          (item) => t >= item.time
        ).map((item) => item.line);
      } else {
        awakeningStage = 'ori_init';
        awakeningVignette = 0.3;
        helmetBootLines = HELMET_BOOT_SEQUENCE.map((item) => item.line);
        if (t < 74.9) {
          captionSpeaker = 'ORI // SUIT AI';
          captionText =
            'Pilot detected. Welcome back. Your spacecraft has sustained critical damage.';
        } else if (t < 79.3) {
          captionSpeaker = 'ORI // SUIT AI';
          captionText =
            'Life-support systems are unstable. Oxygen reserves are limited.';
        } else {
          captionSpeaker = 'ORI // SUIT AI';
          captionText = 'Please remain calm. I will guide you.';
        }
      }
    } else {
      awakeningStage = 'cockpit_interactive';
      awakeningVignette = 0.24;
      helmetBootLines = HELMET_BOOT_SEQUENCE.map((item) => item.line);
      cockpitInteractReady = true;
      cockpitLookEnabled = true;
      captionSpeaker = 'ORI // SUIT AI';
      captionText =
        'Emergency pod hatch manual release is primed. Look around to orient yourself, then activate emergency pod controls to step onto NOVA-7.';
    }

    return {
      active: this.active,
      isReplay: this.isReplay,
      sceneId: cue.id,
      sceneIndex: cue.index,
      totalScenes: SCENE_TIMELINE.length,
      elapsedSeconds: t,
      durationSeconds: CINEMATIC_DURATION_SECONDS,
      progress: Math.min(1, t / CINEMATIC_DURATION_SECONDS),
      showTitleCard: t >= 1.5 && t <= 10.5,
      locationStamp: cue.locationStamp,
      captionSpeaker,
      captionText,
      signalAlert,
      warningBanner,
      blackoutOpacity,
      awakeningStage,
      awakeningBlurPx,
      awakeningVignette,
      helmetBootLines,
      cockpitInteractReady,
      cockpitLookEnabled,
    };
  }
}
