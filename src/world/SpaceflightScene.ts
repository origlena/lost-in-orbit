import * as THREE from 'three';
import {
  SerializedSpaceflightState,
  SpaceflightStationId,
} from '../gameplay/spaceflight/SpaceflightTypes';
import { StaticBoxCollider } from './LandingPodProp';
import {
  createGasGiantTexture,
  createPlanetaryRingTexture,
} from './ProceduralTextures';

function createEarthSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep ocean gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, 256);
    oceanGrad.addColorStop(0, '#dbeafe');
    oceanGrad.addColorStop(0.12, '#0c4a6e');
    oceanGrad.addColorStop(0.5, '#0369a1');
    oceanGrad.addColorStop(0.88, '#0c4a6e');
    oceanGrad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Polar ice caps
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 20);
    ctx.fillRect(0, 236, 512, 20);

    // Continental landmasses
    const continents: Array<{
      x: number;
      y: number;
      rx: number;
      ry: number;
      rot: number;
      color: string;
    }> = [
      { x: 120, y: 86, rx: 52, ry: 34, rot: -0.25, color: '#15803d' },
      { x: 148, y: 156, rx: 34, ry: 48, rot: 0.2, color: '#166534' },
      { x: 268, y: 78, rx: 44, ry: 28, rot: 0.12, color: '#15803d' },
      { x: 286, y: 138, rx: 46, ry: 42, rot: -0.1, color: '#ca8a04' },
      { x: 368, y: 92, rx: 68, ry: 38, rot: 0.08, color: '#166534' },
      { x: 422, y: 176, rx: 32, ry: 22, rot: -0.18, color: '#b45309' },
    ];
    for (const c of continents) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Coastal shallows highlight
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    // Swirl cloud bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    for (let i = 0; i < 24; i++) {
      const cx = (i * 73) % 512;
      const cy = 28 + ((i * 41) % 200);
      const rw = 36 + (i % 5) * 18;
      const rh = 6 + (i % 3) * 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, (i % 4) * 0.15 - 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createConsoleScreenTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  statusText: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#040b18';
    ctx.fillRect(0, 0, 256, 144);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 136);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(title, 14, 28);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px monospace';
    ctx.fillText(subtitle, 14, 48);

    // Telemetry waveform / bars
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 14; x <= 240; x += 6) {
      const y =
        84 +
        Math.sin(x * 0.08) * 14 +
        Math.cos(x * 0.19) * 6;
      if (x === 14) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, 108, 228, 22);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(statusText, 20, 123);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Compact walkable 3D spacecraft cabin ("Aethelgard-IV Command Deck") and exterior deep-space
 * environment (receding Saturn ring system, deep-space starfield, and approaching Earth).
 * Active only during Chapter 5 spaceflight & launch/return cinematics.
 */
export class SpaceflightScene {
  public readonly group = new THREE.Group();
  public readonly cabinGroup = new THREE.Group();
  public readonly exteriorGroup = new THREE.Group();

  private readonly earthGroup = new THREE.Group();
  private readonly earthMesh: THREE.Mesh;
  private readonly earthCloudMesh: THREE.Mesh;
  private readonly saturnGroup = new THREE.Group();
  private readonly saturnMesh: THREE.Mesh;
  private readonly cabinColliders: StaticBoxCollider[] = [];
  private readonly stationBeacons = new Map<
    SpaceflightStationId,
    THREE.MeshStandardMaterial
  >();
  private readonly cabinAlertLight: THREE.PointLight;
  private readonly cabinMainLight: THREE.PointLight;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private elapsed = 0;

  constructor(scene: THREE.Scene, enableShadows: boolean) {
    this.group.visible = false;
    this.group.add(this.cabinGroup);
    this.group.add(this.exteriorGroup);

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.68,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.52,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.78,
    });
    const cyanStripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
    });
    this.disposables.push(hullMat, deckMat, trimMat, cyanStripMat, glassMat);

    // 1. Deck Floor (X in [-4.4, 4.4], Z in [-6.8, 4.8], top at Y = 0)
    const floorGeo = new THREE.BoxGeometry(8.8, 0.3, 11.6);
    const floorMesh = new THREE.Mesh(floorGeo, deckMat);
    floorMesh.position.set(0, -0.15, -1.0);
    floorMesh.receiveShadow = true;
    this.cabinGroup.add(floorMesh);
    this.disposables.push(floorGeo);

    // Center aisle illuminated walkway strips
    const runnerGeo = new THREE.BoxGeometry(0.12, 0.02, 8.8);
    const leftRunner = new THREE.Mesh(runnerGeo, cyanStripMat);
    leftRunner.position.set(-0.95, 0.01, -0.6);
    const rightRunner = new THREE.Mesh(runnerGeo, cyanStripMat);
    rightRunner.position.set(0.95, 0.01, -0.6);
    this.cabinGroup.add(leftRunner, rightRunner);
    this.disposables.push(runnerGeo);

    // 2. Port & Starboard Bulkhead Walls (with starboard observation window opening)
    const portWallGeo = new THREE.BoxGeometry(0.28, 3.2, 11.4);
    const portWall = new THREE.Mesh(portWallGeo, hullMat);
    portWall.position.set(-4.35, 1.6, -1.0);
    this.cabinGroup.add(portWall);

    // Starboard aft wall segment
    const stbdAftGeo = new THREE.BoxGeometry(0.28, 3.2, 7.2);
    const stbdAftWall = new THREE.Mesh(stbdAftGeo, hullMat);
    stbdAftWall.position.set(4.35, 1.6, 1.1);
    this.cabinGroup.add(stbdAftWall);
    this.disposables.push(portWallGeo, stbdAftGeo);

    // Aft Reactor Bulkhead Wall (Z = 4.7)
    const aftWallGeo = new THREE.BoxGeometry(8.8, 3.2, 0.32);
    const aftWall = new THREE.Mesh(aftWallGeo, hullMat);
    aftWall.position.set(0, 1.6, 4.7);
    this.cabinGroup.add(aftWall);
    this.disposables.push(aftWallGeo);

    // Aft Fusion Core glowing core column
    const coreCylGeo = new THREE.CylinderGeometry(0.65, 0.65, 2.6, 16);
    const coreCylMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.3,
    });
    const coreMesh = new THREE.Mesh(coreCylGeo, coreCylMat);
    coreMesh.position.set(0, 1.4, 4.15);
    this.cabinGroup.add(coreMesh);
    this.disposables.push(coreCylGeo, coreCylMat);

    // 3. Forward Panoramic Canopy Frame & Viewport Glass (Z = -5.8 to -6.5)
    const canopyLowerGeo = new THREE.BoxGeometry(8.8, 0.72, 0.35);
    const canopyLower = new THREE.Mesh(canopyLowerGeo, trimMat);
    canopyLower.position.set(0, 0.36, -5.85);
    this.cabinGroup.add(canopyLower);

    const canopyUpperGeo = new THREE.BoxGeometry(8.8, 0.45, 0.35);
    const canopyUpper = new THREE.Mesh(canopyUpperGeo, trimMat);
    canopyUpper.position.set(0, 3.05, -5.85);
    this.cabinGroup.add(canopyUpper);

    const strutGeo = new THREE.BoxGeometry(0.18, 2.6, 0.24);
    for (const sx of [-3.9, -1.65, 1.65, 3.9]) {
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(sx, 1.7, -5.82);
      this.cabinGroup.add(strut);
    }

    const forwardGlassGeo = new THREE.PlaneGeometry(8.2, 2.35);
    const forwardGlass = new THREE.Mesh(forwardGlassGeo, glassMat);
    forwardGlass.position.set(0, 1.75, -5.82);
    this.cabinGroup.add(forwardGlass);

    // Starboard forward observation bay window (X = 2.6..4.2, Z = -4.6..-5.7)
    const obsGlassGeo = new THREE.PlaneGeometry(3.2, 2.2);
    const obsGlass = new THREE.Mesh(obsGlassGeo, glassMat);
    obsGlass.position.set(4.25, 1.65, -4.1);
    obsGlass.rotation.y = -Math.PI / 2;
    this.cabinGroup.add(obsGlass);
    this.disposables.push(
      canopyLowerGeo,
      canopyUpperGeo,
      strutGeo,
      forwardGlassGeo,
      obsGlassGeo
    );

    // Overhead structural ribs (leaving open sky view between ribs for 3rd-person camera clarity)
    const ribGeo = new THREE.BoxGeometry(8.8, 0.22, 0.45);
    for (const rz of [-4.2, -1.2, 1.8, 4.4]) {
      const rib = new THREE.Mesh(ribGeo, trimMat);
      rib.position.set(0, 3.25, rz);
      this.cabinGroup.add(rib);
    }
    this.disposables.push(ribGeo);

    // 4. Six Interactive Shipboard Stations
    this.buildStationConsole({
      id: 'cockpit_helm',
      position: new THREE.Vector3(0, 0, -4.75),
      rotationY: 0,
      width: 2.1,
      depth: 0.9,
      title: 'FLIGHT HELM',
      subtitle: 'PRIMARY THRUST & ATTITUDE',
      accentHex: '#38bdf8',
      statusText: 'ORBITAL CRUISE ONLINE',
      enableShadows,
    });

    this.buildStationConsole({
      id: 'observation_window',
      position: new THREE.Vector3(2.15, 0, -4.65),
      rotationY: -0.35,
      width: 1.15,
      depth: 0.65,
      title: 'OPTICAL TRACKING',
      subtitle: 'EARTH / SATURN HORIZON',
      accentHex: '#60a5fa',
      statusText: 'VISUAL LOCK: SOL-3',
      enableShadows,
    });

    this.buildStationConsole({
      id: 'navigation_console',
      position: new THREE.Vector3(-2.85, 0, -2.3),
      rotationY: Math.PI / 2,
      width: 1.8,
      depth: 0.85,
      title: 'ASTROGATION',
      subtitle: 'HELIOS-FOUR ARCHIVE CORE',
      accentHex: '#22d3ee',
      statusText: 'CORRIDOR 04-A ACTIVE',
      enableShadows,
    });

    this.buildStationConsole({
      id: 'comms_console',
      position: new THREE.Vector3(2.85, 0, -2.3),
      rotationY: -Math.PI / 2,
      width: 1.8,
      depth: 0.85,
      title: 'DEEP-SPACE COMMS',
      subtitle: '142.8 MHz CARRIER & DSN',
      accentHex: '#f59e0b',
      statusText: 'CARRIER DETECTED',
      enableShadows,
    });

    this.buildStationConsole({
      id: 'engineering_station',
      position: new THREE.Vector3(-2.85, 0, 1.6),
      rotationY: Math.PI / 2,
      width: 1.8,
      depth: 0.85,
      title: 'ENGINEERING',
      subtitle: 'COOLANT & GIMBAL TRIM',
      accentHex: '#10b981',
      statusText: 'PROPULSION NOMINAL',
      enableShadows,
    });

    this.buildStationConsole({
      id: 'life_support_panel',
      position: new THREE.Vector3(2.85, 0, 1.6),
      rotationY: -Math.PI / 2,
      width: 1.8,
      depth: 0.85,
      title: 'LIFE SUPPORT',
      subtitle: 'O2 SCRUBBERS & CABIN ATM',
      accentHex: '#34d399',
      statusText: '101.3 kPa · 21% O2',
      enableShadows,
    });

    // Interior Cabin Lighting
    this.cabinMainLight = new THREE.PointLight(0xe0f2fe, 2.6, 18, 1.2);
    this.cabinMainLight.position.set(0, 2.8, -1.2);
    this.cabinGroup.add(this.cabinMainLight);

    this.cabinAlertLight = new THREE.PointLight(0x38bdf8, 1.8, 14, 1.4);
    this.cabinAlertLight.position.set(0, 2.4, -4.2);
    this.cabinGroup.add(this.cabinAlertLight);

    // 5. Exterior Space Scene: Receding Saturn & Approaching Earth
    // Receding Saturn (Port / Upper-Left of forward canopy so visible from Observation Window too)
    this.saturnGroup.position.set(-48, 18, -135);
    this.saturnGroup.rotation.z = -0.28;
    this.saturnGroup.rotation.x = 0.22;

    const saturnTex = createGasGiantTexture();
    const saturnGeo = new THREE.SphereGeometry(20, 36, 24);
    const saturnMat = new THREE.MeshStandardMaterial({
      map: saturnTex,
      roughness: 0.85,
      metalness: 0.02,
      emissive: new THREE.Color('#1e3a8a'),
      emissiveMap: saturnTex,
      emissiveIntensity: 0.45,
      fog: false,
    });
    this.saturnMesh = new THREE.Mesh(saturnGeo, saturnMat);
    this.saturnGroup.add(this.saturnMesh);

    const ringInner = 25;
    const ringOuter = 44;
    const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 64, 1);
    const ringPos = ringGeo.attributes.position;
    const ringUv = ringGeo.attributes.uv;
    for (let i = 0; i < ringPos.count; i++) {
      const rx = ringPos.getX(i);
      const ry = ringPos.getY(i);
      const dist = Math.hypot(rx, ry);
      const u = (dist - ringInner) / (ringOuter - ringInner);
      ringUv.setXY(i, u, 0.5);
    }
    ringUv.needsUpdate = true;
    const ringTex = createPlanetaryRingTexture();
    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.4;
    this.saturnGroup.add(ringMesh);
    this.exteriorGroup.add(this.saturnGroup);
    this.disposables.push(saturnTex, saturnGeo, saturnMat, ringGeo, ringTex, ringMat);

    // Approaching Earth (Directly ahead of the forward canopy at Z < 0)
    this.earthGroup.position.set(2.5, 2.4, -95);
    const earthTex = createEarthSurfaceTexture();
    const earthGeo = new THREE.SphereGeometry(12.5, 48, 32);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.62,
      metalness: 0.08,
      emissive: new THREE.Color('#0ea5e9'),
      emissiveMap: earthTex,
      emissiveIntensity: 0.45,
      fog: false,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthGroup.add(this.earthMesh);

    // Earth atmospheric blue limb halo
    const earthHaloGeo = new THREE.SphereGeometry(13.45, 36, 24);
    const earthHaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.34,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const earthHaloMesh = new THREE.Mesh(earthHaloGeo, earthHaloMat);
    this.earthGroup.add(earthHaloMesh);

    // Subtle secondary cloud layer sphere
    const cloudGeo = new THREE.SphereGeometry(12.72, 36, 24);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      fog: false,
    });
    this.earthCloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.earthGroup.add(this.earthCloudMesh);

    this.exteriorGroup.add(this.earthGroup);
    this.disposables.push(
      earthTex,
      earthGeo,
      earthMat,
      earthHaloGeo,
      earthHaloMat,
      cloudGeo,
      cloudMat
    );

    scene.add(this.group);
  }

  private buildStationConsole(cfg: {
    id: SpaceflightStationId;
    position: THREE.Vector3;
    rotationY: number;
    width: number;
    depth: number;
    title: string;
    subtitle: string;
    accentHex: string;
    statusText: string;
    enableShadows: boolean;
  }): void {
    const stationGroup = new THREE.Group();
    stationGroup.position.copy(cfg.position);
    stationGroup.rotation.y = cfg.rotationY;

    const deskGeo = new THREE.BoxGeometry(cfg.width, 0.96, cfg.depth);
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.72,
    });
    const desk = new THREE.Mesh(deskGeo, deskMat);
    desk.position.y = 0.48;
    desk.castShadow = cfg.enableShadows;
    desk.receiveShadow = true;
    stationGroup.add(desk);

    const screenTex = createConsoleScreenTexture(
      cfg.title,
      cfg.subtitle,
      cfg.accentHex,
      cfg.statusText
    );
    const screenGeo = new THREE.PlaneGeometry(cfg.width * 0.78, 0.56);
    const screenMat = new THREE.MeshBasicMaterial({
      map: screenTex,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 1.24, cfg.depth * 0.15);
    screenMesh.rotation.x = -0.32;
    stationGroup.add(screenMesh);

    const beaconGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.accentHex),
      emissive: new THREE.Color(cfg.accentHex),
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(cfg.width * 0.38, 1.05, cfg.depth * 0.28);
    stationGroup.add(beacon);
    this.stationBeacons.set(cfg.id, beaconMat);

    this.cabinGroup.add(stationGroup);
    this.disposables.push(
      deskGeo,
      deskMat,
      screenTex,
      screenGeo,
      screenMat,
      beaconGeo,
      beaconMat
    );

    // Register AABB collider in cabin coordinates
    const isRotated = Math.abs(Math.sin(cfg.rotationY)) > 0.7;
    const halfX = (isRotated ? cfg.depth : cfg.width) * 0.5;
    const halfZ = (isRotated ? cfg.width : cfg.depth) * 0.5;
    this.cabinColliders.push({
      minX: cfg.position.x - halfX,
      maxX: cfg.position.x + halfX,
      minY: 0,
      maxY: 1.45,
      minZ: cfg.position.z - halfZ,
      maxZ: cfg.position.z + halfZ,
    });
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public getCabinColliders(): StaticBoxCollider[] {
    return this.cabinColliders;
  }

  public applySpaceflightState(state: SerializedSpaceflightState): void {
    // Move Earth progressively closer as the player progresses from departure (0.0) to arrival (1.0)
    const p = Math.max(0, Math.min(1, state.earthDistanceProgress));
    const earthZ = -112 + p * 74; // from -112m to -38m right in front of the panoramic canopy
    const earthScale = 0.65 + p * 1.15;
    this.earthGroup.position.set(1.2 * (1 - p), 2.1, earthZ);
    this.earthGroup.scale.setScalar(earthScale);

    // Move Saturn gradually further astern/port as the ship travels home
    const saturnScale = Math.max(0.45, 1.05 - p * 0.55);
    this.saturnGroup.position.set(-44 - p * 22, 16 + p * 8, -125 - p * 45);
    this.saturnGroup.scale.setScalar(saturnScale);

    // Adjust cabin alert light color during Mission 5.4 Navigation Trajectory Conflict
    if (
      state.navigationConflictActive &&
      !state.courseCorrectionCompleted
    ) {
      this.cabinAlertLight.color.setHex(0xf59e0b);
      this.cabinAlertLight.intensity = 2.4;
    } else if (state.earthArrivalCompleted) {
      this.cabinAlertLight.color.setHex(0x34d399);
      this.cabinAlertLight.intensity = 2.1;
    } else {
      this.cabinAlertLight.color.setHex(0x38bdf8);
      this.cabinAlertLight.intensity = 1.8;
    }
  }

  public update(dt: number): void {
    if (!this.group.visible) return;
    this.elapsed += dt;
    this.earthMesh.rotation.y += dt * 0.045;
    this.earthCloudMesh.rotation.y += dt * 0.062;
    this.saturnMesh.rotation.y += dt * 0.018;

    // Gentle pulse on station beacons
    const pulse = 1.4 + Math.sin(this.elapsed * 3.2) * 0.45;
    for (const mat of this.stationBeacons.values()) {
      mat.emissiveIntensity = pulse;
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
