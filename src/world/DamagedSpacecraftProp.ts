import * as THREE from 'three';
import { LaunchPrepVisualState } from '../gameplay/launch/LaunchPrepTypes';
import { ShipVisualState } from '../gameplay/ship/ShipTypes';
import { SPACECRAFT_SAFE_ZONE_RADIUS } from '../gameplay/ship/ShipRegistry';
import { StaticBoxCollider } from './LandingPodProp';
import {
  createContactShadowTexture,
  createSpacecraftHullTextures,
} from './ProceduralTextures';

/**
 * Large, multi-part composite 3D interplanetary research vessel (`Aethelgard-IV`)
 * grounded in the NOVA-7 equatorial basin at (10.5, surfaceY, -17.5).
 *
 * Stage 6 Overhaul:
 * - Substantially enlarged silhouette (~11.4m wingspan × 12.6m length × 4.85m height)
 *   with ceramic-titanium procedural hull panel maps, bump seams, and roughness maps.
 * - Distinct ship architecture: tapered nose fuselage & radar radome, multi-pane raked
 *   cockpit canopy with interior flight deck seats, cylindrical main fuselage with dorsal
 *   structural spine & telemetry antenna mast, port/starboard cryo & scientific modules,
 *   4 hydraulic landing struts with circular footpads, swept delta wings with red/green
 *   strobe beacons, quad aft fusion engine nacelles with Lathe nozzle bells and plasma plumes,
 *   and an accessible aft airlock & wide ribbed boarding ramp.
 * - Progressively transforms as Hull Integrity, Power Core, Life Support, and Chapter 4
 *   Launch Systems are repaired.
 */
export class DamagedSpacecraftProp {
  public readonly group = new THREE.Group();

  private readonly worldX: number;
  private readonly groundY: number;
  private readonly worldZ: number;

  private readonly structuralColliders: StaticBoxCollider[];
  private readonly airlockDoorCollider: StaticBoxCollider;
  private readonly protectionBounds: StaticBoxCollider;

  private readonly damageOverlays = new THREE.Group();
  private readonly repairedPatches = new THREE.Group();
  private readonly leftAirlockDoor: THREE.Mesh;
  private readonly rightAirlockDoor: THREE.Mesh;

  private readonly cabinLight: THREE.PointLight;
  private readonly exteriorSpotLight: THREE.PointLight;
  private readonly powerConsoleMat: THREE.MeshStandardMaterial;
  private readonly reactorCoreMat: THREE.MeshStandardMaterial;
  private readonly navPortMat: THREE.MeshStandardMaterial;
  private readonly navStarboardMat: THREE.MeshStandardMaterial;
  private readonly dorsalBeaconMat: THREE.MeshStandardMaterial;
  private readonly exteriorTerminalScreenMat: THREE.MeshBasicMaterial;
  private readonly damageSparkMat: THREE.MeshStandardMaterial;

  private readonly scrubberCoreMat: THREE.MeshStandardMaterial;
  private readonly scrubberRing: THREE.Mesh;
  private readonly safeZoneRing: THREE.Mesh;
  private readonly radarDishGroup: THREE.Group;

  // Chapter 4 launch-readiness visual indicators
  private readonly thrusterGlowMat: THREE.MeshStandardMaterial;
  private readonly thrusterPlumeMat: THREE.MeshBasicMaterial;
  private readonly thrusterPlumes: THREE.Mesh[] = [];
  private readonly navHoloMat: THREE.MeshBasicMaterial;
  private readonly navHoloRing: THREE.Mesh;
  private readonly navHoloCore: THREE.Mesh;
  private readonly fuelGaugeMat: THREE.MeshStandardMaterial;
  private readonly launchReadyMat: THREE.MeshStandardMaterial;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  private visualState: ShipVisualState = {
    hullRepaired: false,
    airlockOpen: false,
    powerRestored: false,
    lifeSupportActive: false,
    repairedCount: 0,
    totalCount: 3,
  };
  private launchState: LaunchPrepVisualState = {
    navTrajectoryDecoded: false,
    propulsionRepaired: false,
    propulsionTested: false,
    fuelCellsLoaded: 0,
    fuelReservesReady: false,
    orbitalCommsSynced: false,
    launchControlInstalled: false,
    finaleSequenceCompleted: false,
  };
  private thrusterPulseTimer = 0;
  private doorOpenProgress = 0;
  private elapsed = 0;

  constructor(
    worldX: number,
    groundY: number,
    worldZ: number,
    enableShadows: boolean
  ) {
    this.worldX = worldX;
    this.groundY = groundY;
    this.worldZ = worldZ;
    this.group.position.set(worldX, groundY, worldZ);

    // Procedural hull panel albedo, bump, and roughness textures
    const hullTex = createSpacecraftHullTextures(4);
    this.disposables.push(
      hullTex.albedoMap,
      hullTex.bumpMap,
      hullTex.roughnessMap
    );

    const ceramicHullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: hullTex.albedoMap,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.032,
      roughnessMap: hullTex.roughnessMap,
      roughness: 0.58,
      metalness: 0.24,
    });
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.022,
      roughness: 0.34,
      metalness: 0.82,
    });
    const brushedAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.86,
    });
    const interiorDeckMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.64,
      metalness: 0.48,
    });
    const accentOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.4,
      metalness: 0.26,
    });
    const scorchedBreachMat = new THREE.MeshStandardMaterial({
      color: 0x141821,
      roughness: 0.92,
      metalness: 0.22,
    });
    const exposedConduitMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.45,
      metalness: 0.68,
    });
    const hazardAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.38,
      metalness: 0.22,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.48,
    });
    this.damageSparkMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.2,
      metalness: 0.1,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.4,
    });
    const patchAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.3,
      metalness: 0.84,
    });
    const cockpitGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0c1e38,
      roughness: 0.1,
      metalness: 0.92,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.22,
    });

    this.powerConsoleMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.5,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.0,
    });
    this.reactorCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.45,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.0,
    });
    this.navPortMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      roughness: 0.25,
      metalness: 0.2,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.25,
    });
    this.navStarboardMat = new THREE.MeshStandardMaterial({
      color: 0x052e16,
      roughness: 0.25,
      metalness: 0.2,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 0.25,
    });
    this.dorsalBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x3b2106,
      roughness: 0.25,
      metalness: 0.2,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.35,
    });
    this.exteriorTerminalScreenMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
    });
    this.scrubberCoreMat = new THREE.MeshStandardMaterial({
      color: 0x132a2e,
      roughness: 0.28,
      metalness: 0.42,
      emissive: new THREE.Color(0x2dd4bf),
      emissiveIntensity: 0.0,
    });

    this.thrusterGlowMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.55,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.0,
    });
    this.thrusterPlumeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.navHoloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      wireframe: true,
    });
    this.fuelGaugeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.34,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.0,
    });
    this.launchReadyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.26,
      metalness: 0.42,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.0,
    });

    this.disposables.push(
      ceramicHullMat,
      darkTitaniumMat,
      brushedAlloyMat,
      interiorDeckMat,
      accentOrangeMat,
      scorchedBreachMat,
      exposedConduitMat,
      hazardAmberMat,
      this.damageSparkMat,
      patchAlloyMat,
      cockpitGlassMat,
      this.powerConsoleMat,
      this.reactorCoreMat,
      this.navPortMat,
      this.navStarboardMat,
      this.dorsalBeaconMat,
      this.exteriorTerminalScreenMat,
      this.scrubberCoreMat,
      this.thrusterGlowMat,
      this.thrusterPlumeMat,
      this.navHoloMat,
      this.fuelGaugeMat,
      this.launchReadyMat
    );

    const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
      this.disposables.push(geo);
      return geo;
    };

    const addBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      castShadow = enableShadows
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // 1. Expanded ground contact shadow disc (scaled to the 11.4m × 12.6m ship footprint)
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(6.8, 36)),
      shadowMat
    );
    shadowDisc.scale.set(1.0, 1.15, 1.0);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.025, -0.45);
    this.group.add(shadowDisc);
    this.disposables.push(shadowTex, shadowMat);

    // 2. Heavy ventral keel & grounded foundation plinth + walkable boarding ramp
    addBox(this.group, 4.9, 0.84, 6.2, darkTitaniumMat, 0, -0.38, -0.25, false);
    addBox(this.group, 3.6, 0.72, 3.4, darkTitaniumMat, 0, -0.34, -4.1, false);

    // Flush walkable interior cabin deck & extended aft boarding ramp (z = +2.35..+4.18)
    addBox(this.group, 4.1, 0.06, 4.5, interiorDeckMat, 0, 0.03, 0.25, false);
    addBox(this.group, 2.35, 0.06, 1.95, darkTitaniumMat, 0, 0.025, 3.25, false);
    // Ribbed traction strips & yellow/orange safety curbs along boarding ramp
    for (let rz = 2.52; rz <= 4.05; rz += 0.32) {
      addBox(this.group, 1.92, 0.025, 0.1, brushedAlloyMat, 0, 0.06, rz, false);
    }
    addBox(this.group, 0.14, 0.14, 1.88, accentOrangeMat, -1.12, 0.08, 3.24, false);
    addBox(this.group, 0.14, 0.14, 1.88, accentOrangeMat, 1.12, 0.08, 3.24, false);

    // 3. Four heavy angled hydraulic landing legs with shock pistons & circular ground footpads
    const legStrutGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 1.95, 10));
    const pistonGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.25, 10));
    const footpadGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.68, 0.18, 14));
    const landingGearCoords: Array<{ x: number; z: number; sx: number; sz: number }> = [
      { x: -3.25, z: -2.45, sx: -1, sz: -1 },
      { x: 3.25, z: -2.45, sx: 1, sz: -1 },
      { x: -3.55, z: 1.65, sx: -1, sz: 1 },
      { x: 3.55, z: 1.65, sx: 1, sz: 1 },
    ];
    for (const gear of landingGearCoords) {
      const strut = new THREE.Mesh(legStrutGeo, darkTitaniumMat);
      strut.position.set(gear.x - gear.sx * 0.42, 0.92, gear.z);
      strut.rotation.z = gear.sx * 0.38;
      strut.castShadow = enableShadows;
      strut.receiveShadow = true;
      this.group.add(strut);

      const piston = new THREE.Mesh(pistonGeo, brushedAlloyMat);
      piston.position.set(gear.x - gear.sx * 0.18, 0.56, gear.z + gear.sz * 0.18);
      piston.rotation.z = gear.sx * 0.24;
      piston.rotation.x = -gear.sz * 0.16;
      this.group.add(piston);

      const pad = new THREE.Mesh(footpadGeo, darkTitaniumMat);
      pad.position.set(gear.x, 0.08, gear.z);
      pad.castShadow = enableShadows;
      pad.receiveShadow = true;
      this.group.add(pad);
    }

    // 4. Pressurized Main Fuselage & Walkable Cabin (x: -2.25..+2.25, z: -1.95..+2.35, y: 0..3.45m)
    // Port (-X) and Starboard (+X) primary pressure bulkheads
    addBox(this.group, 0.46, 3.28, 4.65, ceramicHullMat, -2.14, 1.64, 0.18);
    addBox(this.group, 0.46, 3.28, 4.65, ceramicHullMat, 2.14, 1.64, 0.18);

    // Upper angled chine hull shoulders giving an octagonal aerospace cross-section
    const leftChine = addBox(this.group, 0.62, 0.68, 4.72, ceramicHullMat, -1.96, 3.22, 0.16);
    leftChine.rotation.z = -0.52;
    const rightChine = addBox(this.group, 0.62, 0.68, 4.72, ceramicHullMat, 1.96, 3.22, 0.16);
    rightChine.rotation.z = 0.52;

    // Exterior orbital orange livery stripes & titanium structural rib frames
    addBox(this.group, 0.52, 0.3, 4.48, accentOrangeMat, -2.16, 2.18, 0.18, false);
    addBox(this.group, 0.52, 0.3, 4.48, accentOrangeMat, 2.16, 2.18, 0.18, false);
    for (const frameZ of [-1.65, -0.35, 0.95, 2.15]) {
      addBox(this.group, 4.86, 0.22, 0.24, darkTitaniumMat, 0, 3.48, frameZ);
    }

    // Port & Starboard external cylindrical scientific/cryogenic equipment pods (x = ±2.82m)
    const sidePodGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 4.15, 16));
    sidePodGeo.rotateX(Math.PI / 2);
    const podCapGeo = trackGeo(new THREE.SphereGeometry(0.62, 14, 10));
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(sidePodGeo, ceramicHullMat);
      pod.position.set(side * 2.74, 1.48, -0.05);
      pod.castShadow = enableShadows;
      pod.receiveShadow = true;
      this.group.add(pod);

      const foreCap = new THREE.Mesh(podCapGeo, darkTitaniumMat);
      foreCap.position.set(side * 2.74, 1.48, -2.12);
      foreCap.scale.set(1, 1, 1.25);
      this.group.add(foreCap);

      const aftCap = new THREE.Mesh(podCapGeo, darkTitaniumMat);
      aftCap.position.set(side * 2.74, 1.48, 2.02);
      aftCap.scale.set(1, 1, 1.15);
      this.group.add(aftCap);

      // External cryogenic propellant manifold & glowing status strip on side pods
      addBox(
        this.group,
        0.16,
        0.24,
        2.4,
        this.fuelGaugeMat,
        side * 3.32,
        1.52,
        -0.05,
        false
      );
    }

    // Forward interior cabin bulkhead (z = -1.92) separating walkable cabin from forward flight nose
    addBox(this.group, 4.65, 3.28, 0.48, ceramicHullMat, 0, 1.64, -1.92);

    // 5. Tapered Multi-Stage Forward Nose Section & Armored Flight Deck Canopy (z = -2.1m..-6.65m)
    addBox(this.group, 4.2, 2.68, 1.85, ceramicHullMat, 0, 1.38, -2.95);
    addBox(this.group, 3.35, 1.98, 1.75, ceramicHullMat, 0, 1.08, -4.55);
    addBox(this.group, 2.35, 1.32, 1.25, darkTitaniumMat, 0, 0.82, -5.78);
    // Forward radar nose radome cone (-Z tip at z = -6.75m)
    const noseConeGeo = trackGeo(new THREE.ConeGeometry(0.95, 1.35, 16));
    noseConeGeo.rotateX(-Math.PI / 2);
    const noseCone = new THREE.Mesh(noseConeGeo, darkTitaniumMat);
    noseCone.position.set(0, 0.78, -6.38);
    noseCone.castShadow = enableShadows;
    this.group.add(noseCone);

    // Nose livery stripes & forward RCS thruster blocks
    addBox(this.group, 4.28, 0.22, 1.65, accentOrangeMat, 0, 1.62, -2.95, false);
    addBox(this.group, 3.44, 0.18, 1.55, accentOrangeMat, 0, 1.24, -4.52, false);

    // Multi-pane raked armored cockpit canopy & structural canopy ribs
    const mainCanopy = addBox(
      this.group,
      2.88,
      1.05,
      2.15,
      cockpitGlassMat,
      0,
      2.56,
      -3.32,
      false
    );
    mainCanopy.rotation.x = 0.34;
    const forwardWindshield = addBox(
      this.group,
      2.22,
      0.82,
      1.45,
      cockpitGlassMat,
      0,
      1.92,
      -4.68,
      false
    );
    forwardWindshield.rotation.x = 0.46;

    // Armored titanium window mullions across the cockpit canopy
    for (const mullionX of [-0.95, 0, 0.95]) {
      const mullion = addBox(
        this.group,
        0.1,
        1.12,
        2.22,
        darkTitaniumMat,
        mullionX,
        2.61,
        -3.32,
        false
      );
      mullion.rotation.x = 0.34;
    }
    // Visible cockpit pilot seats & glowing flight deck glareshield inside the canopy
    addBox(this.group, 0.56, 0.75, 0.55, darkTitaniumMat, -0.62, 1.85, -3.15, false);
    addBox(this.group, 0.56, 0.75, 0.55, darkTitaniumMat, 0.62, 1.85, -3.15, false);
    addBox(this.group, 1.85, 0.18, 0.45, this.powerConsoleMat, 0, 2.02, -3.88, false);

    // 6. Dorsal Roof Shell, Structural Spine, Radiator Fins & Orbital Telemetry Array (y up to 4.88m)
    addBox(this.group, 4.65, 0.36, 4.95, ceramicHullMat, 0, 3.38, 0.15);
    addBox(this.group, 1.85, 0.44, 6.2, darkTitaniumMat, 0, 3.74, -0.35);
    addBox(this.group, 1.15, 0.32, 4.8, brushedAlloyMat, 0, 4.06, -0.15);

    // Angled dorsal heat-rejection radiator fins
    for (const side of [-1, 1]) {
      const fin = addBox(
        this.group,
        0.12,
        0.68,
        3.4,
        brushedAlloyMat,
        side * 1.38,
        3.82,
        0.25,
        false
      );
      fin.rotation.z = -side * 0.42;
    }

    // Dorsal rotating deep-space parabolic dish & telemetry mast
    this.radarDishGroup = new THREE.Group();
    this.radarDishGroup.position.set(0, 4.22, -0.95);
    addBox(this.radarDishGroup, 0.24, 0.56, 0.24, darkTitaniumMat, 0, 0.24, 0, false);
    const dishGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.18, 0.24, 16));
    const dishMesh = new THREE.Mesh(dishGeo, ceramicHullMat);
    dishMesh.position.set(0, 0.54, 0);
    dishMesh.rotation.x = -0.45;
    this.radarDishGroup.add(dishMesh);
    const mastBeacon = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.11, 10, 8)),
      this.dorsalBeaconMat
    );
    mastBeacon.position.set(0, 0.78, -0.12);
    this.radarDishGroup.add(mastBeacon);
    this.group.add(this.radarDishGroup);

    // 7. Aft (+Z) Bulkhead Jambs Framing the 1.64m Walkable Airlock Portal (x: -0.82..+0.82, z = +2.35)
    addBox(this.group, 1.48, 3.28, 0.46, ceramicHullMat, -1.56, 1.64, 2.35);
    addBox(this.group, 1.48, 3.28, 0.46, ceramicHullMat, 1.56, 1.64, 2.35);
    // Airlock overhead lintel & docking collar shroud (y = 2.48..3.32)
    addBox(this.group, 1.95, 0.78, 0.56, darkTitaniumMat, 0, 2.86, 2.38);
    addBox(this.group, 2.55, 0.26, 0.74, brushedAlloyMat, 0, 3.28, 2.48);

    // 8. Swept Delta Wings (11.4m wingspan: x = -5.7m..+5.7m) & Quad Aft Fusion Engine Array
    const leftWingInner = addBox(
      this.group,
      2.65,
      0.34,
      3.85,
      ceramicHullMat,
      -3.65,
      1.04,
      -0.15
    );
    leftWingInner.rotation.z = -0.1;
    const rightWingInner = addBox(
      this.group,
      2.65,
      0.34,
      3.85,
      ceramicHullMat,
      3.65,
      1.04,
      -0.15
    );
    rightWingInner.rotation.z = 0.1;

    const leftWingOuter = addBox(
      this.group,
      1.65,
      0.24,
      2.65,
      darkTitaniumMat,
      -5.05,
      0.92,
      0.35
    );
    leftWingOuter.rotation.z = -0.16;
    const rightWingOuter = addBox(
      this.group,
      1.65,
      0.24,
      2.65,
      darkTitaniumMat,
      5.05,
      0.92,
      0.35
    );
    rightWingOuter.rotation.z = 0.16;

    // Wingtip vertical stabilizer winglets & navigation strobe beacons (x = ±5.68m)
    for (const side of [-1, 1]) {
      const winglet = addBox(
        this.group,
        0.16,
        0.95,
        1.55,
        accentOrangeMat,
        side * 5.64,
        1.26,
        0.52
      );
      winglet.rotation.z = -side * 0.18;
    }

    const navGeo = trackGeo(new THREE.SphereGeometry(0.16, 12, 10));
    const portLightMesh = new THREE.Mesh(navGeo, this.navPortMat);
    portLightMesh.position.set(-5.72, 1.68, 0.55);
    this.group.add(portLightMesh);

    const starboardLightMesh = new THREE.Mesh(navGeo, this.navStarboardMat);
    starboardLightMesh.position.set(5.72, 1.68, 0.55);
    this.group.add(starboardLightMesh);

    // Quad Aft Fusion Engine Nacelles (2 heavy inboard drives at x = ±2.55, 2 outboard boosters at x = ±3.95)
    const primaryHousingGeo = trackGeo(
      new THREE.CylinderGeometry(0.58, 0.72, 2.35, 16)
    );
    primaryHousingGeo.rotateX(Math.PI / 2);

    // Lathe bell nozzle profile for realistic aerospace rocket bells
    const nozzlePoints = [
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.28, 0.18),
      new THREE.Vector2(0.46, 0.58),
      new THREE.Vector2(0.64, 0.92),
    ];
    const bellNozzleGeo = trackGeo(new THREE.LatheGeometry(nozzlePoints, 18));
    bellNozzleGeo.rotateX(Math.PI / 2);

    const injectorCoreGeo = trackGeo(
      new THREE.CylinderGeometry(0.36, 0.44, 0.32, 14)
    );
    injectorCoreGeo.rotateX(Math.PI / 2);

    const plumeGeo = trackGeo(new THREE.ConeGeometry(0.52, 2.15, 14));
    plumeGeo.rotateX(-Math.PI / 2);

    const engineMounts: Array<{ x: number; y: number; z: number; scale: number }> = [
      { x: -2.58, y: 1.48, z: 1.95, scale: 1.0 },
      { x: 2.58, y: 1.48, z: 1.95, scale: 1.0 },
      { x: -3.96, y: 1.24, z: 1.65, scale: 0.78 },
      { x: 3.96, y: 1.24, z: 1.65, scale: 0.78 },
    ];

    for (const mount of engineMounts) {
      const housing = new THREE.Mesh(primaryHousingGeo, darkTitaniumMat);
      housing.position.set(mount.x, mount.y, mount.z);
      housing.scale.setScalar(mount.scale);
      housing.castShadow = enableShadows;
      housing.receiveShadow = true;
      this.group.add(housing);

      const bell = new THREE.Mesh(bellNozzleGeo, brushedAlloyMat);
      bell.position.set(mount.x, mount.y, mount.z + 1.05 * mount.scale);
      bell.scale.setScalar(mount.scale);
      bell.castShadow = enableShadows;
      this.group.add(bell);

      const injector = new THREE.Mesh(injectorCoreGeo, this.thrusterGlowMat);
      injector.position.set(mount.x, mount.y, mount.z + 1.32 * mount.scale);
      injector.scale.setScalar(mount.scale);
      this.group.add(injector);

      const plume = new THREE.Mesh(plumeGeo, this.thrusterPlumeMat);
      plume.position.set(mount.x, mount.y, mount.z + 2.45 * mount.scale);
      plume.scale.setScalar(mount.scale);
      plume.visible = false;
      this.group.add(plume);
      this.thrusterPlumes.push(plume);
    }

    // 9. Exterior Repair & Launch Diagnostic Terminal pedestal beside the boarding ramp (+X, +Z)
    addBox(this.group, 0.68, 1.22, 0.38, darkTitaniumMat, 1.56, 0.64, 2.82);
    addBox(this.group, 0.74, 0.12, 0.44, brushedAlloyMat, 1.56, 1.26, 2.82, false);
    const termScreen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.5, 0.38)),
      this.exteriorTerminalScreenMat
    );
    termScreen.position.set(1.56, 0.96, 3.02);
    this.group.add(termScreen);

    // 10. Sliding Dual-Leaf Armored Airlock Doors (closed initially, slide open after Hull Integrity repair)
    const doorGeo = trackGeo(new THREE.BoxGeometry(0.86, 2.44, 0.2));
    this.leftAirlockDoor = new THREE.Mesh(doorGeo, darkTitaniumMat);
    this.leftAirlockDoor.position.set(-0.43, 1.24, 2.34);
    this.leftAirlockDoor.castShadow = enableShadows;
    this.group.add(this.leftAirlockDoor);

    this.rightAirlockDoor = new THREE.Mesh(doorGeo, darkTitaniumMat);
    this.rightAirlockDoor.position.set(0.43, 1.24, 2.34);
    this.rightAirlockDoor.castShadow = enableShadows;
    this.group.add(this.rightAirlockDoor);

    // 11. Detailed Damage Overlays (visible before Hull Integrity is repaired)
    // Starboard scorched hull breach with exposed copper/titanium conduits & flickering arc node
    const breach1 = addBox(
      this.damageOverlays,
      0.64,
      1.32,
      1.85,
      scorchedBreachMat,
      2.22,
      1.58,
      0.62,
      false
    );
    breach1.rotation.x = 0.14;
    addBox(
      this.damageOverlays,
      0.24,
      1.15,
      0.16,
      exposedConduitMat,
      2.46,
      1.58,
      0.42,
      false
    );
    addBox(
      this.damageOverlays,
      0.24,
      0.95,
      0.16,
      exposedConduitMat,
      2.46,
      1.52,
      0.86,
      false
    );
    addBox(
      this.damageOverlays,
      0.18,
      0.18,
      0.18,
      this.damageSparkMat,
      2.5,
      1.64,
      0.62,
      false
    );

    // Port scorched hull breach with torn plating & exposed piping
    const breach2 = addBox(
      this.damageOverlays,
      0.64,
      1.12,
      1.65,
      scorchedBreachMat,
      -2.22,
      1.44,
      -0.45,
      false
    );
    breach2.rotation.x = -0.16;
    addBox(
      this.damageOverlays,
      0.22,
      0.96,
      0.16,
      exposedConduitMat,
      -2.46,
      1.44,
      -0.45,
      false
    );

    // Jammed amber hazard lock-bar across the sealed airlock blast doors
    const hazardBar = addBox(
      this.damageOverlays,
      1.84,
      0.24,
      0.26,
      hazardAmberMat,
      0,
      1.36,
      2.5,
      false
    );
    hazardBar.rotation.z = 0.08;
    this.group.add(this.damageOverlays);

    // Repaired composite titanium armor plates (visible once Hull Integrity is repaired)
    addBox(
      this.repairedPatches,
      0.56,
      1.36,
      1.92,
      patchAlloyMat,
      2.18,
      1.58,
      0.62,
      false
    );
    addBox(
      this.repairedPatches,
      0.56,
      1.16,
      1.72,
      patchAlloyMat,
      -2.18,
      1.44,
      -0.45,
      false
    );
    this.repairedPatches.visible = false;
    this.group.add(this.repairedPatches);

    // 12. Walkable Interior Cabin Equipment (Reactor Core, Flight & Engineering Consoles, Scrubber)
    const reactorBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.54, 0.64, 0.44, 14)),
      darkTitaniumMat
    );
    reactorBase.position.set(0, 0.24, -1.22);
    this.group.add(reactorBase);

    const reactorCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 1.98, 16)),
      this.reactorCoreMat
    );
    reactorCore.position.set(0, 1.38, -1.22);
    this.group.add(reactorCore);

    // Containment rings around the reactor column
    const containmentRingGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.045, 8, 20));
    for (const ry of [0.82, 1.38, 1.94]) {
      const cRing = new THREE.Mesh(containmentRingGeo, brushedAlloyMat);
      cRing.position.set(0, ry, -1.22);
      cRing.rotation.x = Math.PI / 2;
      this.group.add(cRing);
    }

    // Interior control consoles along left & right cabin bulkheads
    addBox(this.group, 0.48, 0.96, 1.65, darkTitaniumMat, -1.62, 0.5, 0.15, false);
    addBox(this.group, 0.1, 0.48, 1.38, this.powerConsoleMat, -1.36, 1.08, 0.15, false);

    addBox(this.group, 0.48, 0.96, 1.65, darkTitaniumMat, 1.62, 0.5, 0.15, false);
    addBox(this.group, 0.1, 0.48, 1.38, this.powerConsoleMat, 1.36, 1.08, 0.15, false);

    // Interior overhead cabin light strips
    addBox(this.group, 1.85, 0.08, 0.24, this.powerConsoleMat, 0, 3.05, 0.45, false);
    addBox(this.group, 1.85, 0.08, 0.24, this.powerConsoleMat, 0, 3.05, -0.7, false);

    // Cabin interior PointLight + subtle exterior boarding ramp floodlight
    this.cabinLight = new THREE.PointLight(0x7dd3fc, 0, 14, 1.6);
    this.cabinLight.position.set(0, 2.55, 0.25);
    this.group.add(this.cabinLight);

    this.exteriorSpotLight = new THREE.PointLight(0x38bdf8, 0.55, 11, 1.7);
    this.exteriorSpotLight.position.set(0, 2.95, 3.15);
    this.group.add(this.exteriorSpotLight);

    // Life-support atmospheric scrubber tower & rotating ring inside forward-right cabin
    const scrubberTower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 1.62, 12)),
      this.scrubberCoreMat
    );
    scrubberTower.position.set(1.28, 0.84, -1.16);
    this.group.add(scrubberTower);

    this.scrubberRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.46, 0.05, 8, 22)),
      this.scrubberCoreMat
    );
    this.scrubberRing.position.set(1.28, 1.34, -1.16);
    this.scrubberRing.rotation.x = Math.PI / 2;
    this.group.add(this.scrubberRing);

    // Chapter 4 interior cockpit trajectory hologram, propellant gauge, & launch-ready header bar
    this.navHoloRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.4, 0.028, 8, 26)),
      this.navHoloMat
    );
    this.navHoloRing.position.set(-1.05, 1.54, -1.14);
    this.navHoloRing.visible = false;
    this.group.add(this.navHoloRing);

    this.navHoloCore = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.18, 0)),
      this.navHoloMat
    );
    this.navHoloCore.position.set(-1.05, 1.54, -1.14);
    this.navHoloCore.visible = false;
    this.group.add(this.navHoloCore);

    addBox(this.group, 0.44, 0.16, 0.94, this.fuelGaugeMat, -1.4, 1.42, 0.15, false);
    addBox(this.group, 1.72, 0.12, 0.18, this.launchReadyMat, 0, 2.54, 2.56, false);

    // 13. Breathable Safe-Zone Ground Perimeter Ring (visible ONLY when Life Support is active)
    const safeRingMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposables.push(safeRingMat);
    this.safeZoneRing = new THREE.Mesh(
      trackGeo(
        new THREE.RingGeometry(
          SPACECRAFT_SAFE_ZONE_RADIUS - 0.2,
          SPACECRAFT_SAFE_ZONE_RADIUS,
          64
        )
      ),
      safeRingMat
    );
    this.safeZoneRing.rotation.x = -Math.PI / 2;
    this.safeZoneRing.position.set(0, 0.045, 0);
    this.safeZoneRing.visible = false;
    this.group.add(this.safeZoneRing);

    // 14. Physics Colliders (walkable 3.6m × 4.0m hollow interior when airlock is open,
    //     and unobstructed aft boarding ramp at z = worldZ + 2.6..+4.2)
    this.structuralColliders = [
      // Port hull wall + cryogenic side module + wing root
      {
        minX: worldX - 3.65,
        maxX: worldX - 1.82,
        minY: groundY,
        maxY: groundY + 3.65,
        minZ: worldZ - 2.35,
        maxZ: worldZ + 2.55,
      },
      // Starboard hull wall + cryogenic side module + wing root
      {
        minX: worldX + 1.82,
        maxX: worldX + 3.65,
        minY: groundY,
        maxY: groundY + 3.65,
        minZ: worldZ - 2.35,
        maxZ: worldZ + 2.55,
      },
      // Port outer delta wing & outboard engine nacelle
      {
        minX: worldX - 5.65,
        maxX: worldX - 3.65,
        minY: groundY,
        maxY: groundY + 2.35,
        minZ: worldZ - 1.95,
        maxZ: worldZ + 2.85,
      },
      // Starboard outer delta wing & outboard engine nacelle
      {
        minX: worldX + 3.65,
        maxX: worldX + 5.65,
        minY: groundY,
        maxY: groundY + 2.35,
        minZ: worldZ - 1.95,
        maxZ: worldZ + 2.85,
      },
      // Extended tapered forward nose section & cockpit flight deck (solid)
      {
        minX: worldX - 2.35,
        maxX: worldX + 2.35,
        minY: groundY,
        maxY: groundY + 3.55,
        minZ: worldZ - 6.65,
        maxZ: worldZ - 1.62,
      },
      // Aft port airlock jamb
      {
        minX: worldX - 2.35,
        maxX: worldX - 0.82,
        minY: groundY,
        maxY: groundY + 3.45,
        minZ: worldZ + 2.12,
        maxZ: worldZ + 2.58,
      },
      // Aft starboard airlock jamb + exterior diagnostic terminal pedestal
      {
        minX: worldX + 0.82,
        maxX: worldX + 2.35,
        minY: groundY,
        maxY: groundY + 3.45,
        minZ: worldZ + 2.12,
        maxZ: worldZ + 3.05,
      },
      // Dorsal roof shell & antenna spine
      {
        minX: worldX - 2.45,
        maxX: worldX + 2.45,
        minY: groundY + 2.95,
        maxY: groundY + 4.45,
        minZ: worldZ - 2.35,
        maxZ: worldZ + 2.62,
      },
    ];

    this.airlockDoorCollider = {
      minX: worldX - 0.86,
      maxX: worldX + 0.86,
      minY: groundY,
      maxY: groundY + 2.92,
      minZ: worldZ + 2.14,
      maxZ: worldZ + 2.56,
    };

    // Outer protection box preventing player base structures from clipping into the enlarged vessel
    this.protectionBounds = {
      minX: worldX - 5.8,
      maxX: worldX + 5.8,
      minY: groundY,
      maxY: groundY + 4.8,
      minZ: worldZ - 6.8,
      maxZ: worldZ + 4.3,
    };
  }

  public getWorldPosition(): { x: number; y: number; z: number } {
    return { x: this.worldX, y: this.groundY, z: this.worldZ };
  }

  public getColliders(): StaticBoxCollider[] {
    if (this.visualState.airlockOpen) {
      return this.structuralColliders;
    }
    return [...this.structuralColliders, this.airlockDoorCollider];
  }

  public getProtectionBounds(): StaticBoxCollider {
    return this.protectionBounds;
  }

  public applyVisualState(next: ShipVisualState): void {
    this.visualState = { ...next };

    // Stage 1: Hull Integrity
    this.damageOverlays.visible = !next.hullRepaired;
    this.repairedPatches.visible = next.hullRepaired;

    // Stage 2: Power Core
    const powered = next.powerRestored;
    this.powerConsoleMat.emissiveIntensity = powered ? 1.55 : 0.0;
    this.reactorCoreMat.emissiveIntensity = powered ? 2.2 : 0.0;
    this.navPortMat.emissiveIntensity = powered ? 2.1 : 0.25;
    this.navStarboardMat.emissiveIntensity = powered ? 2.1 : 0.25;
    this.dorsalBeaconMat.emissiveIntensity = powered ? 2.0 : 0.35;
    this.cabinLight.intensity = powered ? 3.6 : 0.0;
    this.exteriorSpotLight.intensity = powered ? 1.65 : 0.45;
    this.exteriorTerminalScreenMat.color.setHex(
      next.lifeSupportActive ? 0x2dd4bf : powered ? 0x38bdf8 : 0xf59e0b
    );

    // Stage 3: Life Support
    this.scrubberCoreMat.emissiveIntensity = next.lifeSupportActive ? 1.9 : 0.0;
    this.safeZoneRing.visible = next.lifeSupportActive;
  }

  public applyLaunchPrepState(next: LaunchPrepVisualState): void {
    this.launchState = { ...next };

    this.navHoloRing.visible = next.navTrajectoryDecoded;
    this.navHoloCore.visible = next.navTrajectoryDecoded;

    if (next.fuelReservesReady) {
      this.fuelGaugeMat.emissive.setHex(0x10b981);
      this.fuelGaugeMat.emissiveIntensity = 1.75;
    } else if (next.fuelCellsLoaded > 0) {
      this.fuelGaugeMat.emissive.setHex(0xf59e0b);
      this.fuelGaugeMat.emissiveIntensity = 1.15;
    } else {
      this.fuelGaugeMat.emissiveIntensity = 0.0;
    }

    if (next.finaleSequenceCompleted) {
      this.launchReadyMat.emissive.setHex(0x22d3ee);
      this.launchReadyMat.emissiveIntensity = 2.1;
    } else if (next.launchControlInstalled) {
      this.launchReadyMat.emissive.setHex(0xf59e0b);
      this.launchReadyMat.emissiveIntensity = 1.35;
    } else {
      this.launchReadyMat.emissiveIntensity = 0.0;
    }
  }

  public triggerEngineTestPulse(): void {
    this.thrusterPulseTimer = 2.6;
  }

  public update(dt: number): void {
    this.elapsed += dt;

    if (this.thrusterPulseTimer > 0) {
      this.thrusterPulseTimer = Math.max(0, this.thrusterPulseTimer - dt);
    }

    // Smoothly slide airlock doors open/closed according to Hull Integrity state
    const targetOpen = this.visualState.airlockOpen ? 1 : 0;
    const step = Math.min(1, dt * 3.8);
    this.doorOpenProgress += (targetOpen - this.doorOpenProgress) * step;
    if (Math.abs(targetOpen - this.doorOpenProgress) < 0.005) {
      this.doorOpenProgress = targetOpen;
    }
    const offset = 0.43 + this.doorOpenProgress * 0.88;
    this.leftAirlockDoor.position.x = -offset;
    this.rightAirlockDoor.position.x = offset;

    // Flickering damaged arc spark before Hull Integrity is repaired
    if (!this.visualState.hullRepaired) {
      const sparkPulse = Math.sin(this.elapsed * 23) * Math.cos(this.elapsed * 17);
      this.damageSparkMat.emissiveIntensity = sparkPulse > 0.35 ? 2.4 : 0.25;
    }

    // Animated reactor pulse & dorsal radar rotation when Power Core is restored; amber distress strobe beforehand
    if (this.visualState.powerRestored) {
      const pulse = 0.85 + 0.15 * Math.sin(this.elapsed * 3.2);
      this.reactorCoreMat.emissiveIntensity = 2.0 * pulse;
      this.radarDishGroup.rotation.y = Math.sin(this.elapsed * 0.55) * 0.65;
      const strobe = Math.sin(this.elapsed * 4.5) > 0.55 ? 2.6 : 0.65;
      this.dorsalBeaconMat.emissive.setHex(0x38bdf8);
      this.dorsalBeaconMat.emissiveIntensity = strobe;
    } else {
      const distress = 0.5 + 0.5 * Math.sin(this.elapsed * 3.0);
      this.dorsalBeaconMat.emissive.setHex(0xf59e0b);
      this.dorsalBeaconMat.emissiveIntensity = 0.55 + distress * distress * 1.85;
    }

    if (this.visualState.lifeSupportActive) {
      this.scrubberRing.rotation.z = this.elapsed * 1.4;
      this.scrubberRing.position.y = 1.34 + Math.sin(this.elapsed * 2.2) * 0.08;
    }

    if (this.launchState.navTrajectoryDecoded) {
      this.navHoloRing.rotation.y = this.elapsed * 0.9;
      this.navHoloRing.rotation.x = Math.sin(this.elapsed * 0.6) * 0.25;
      this.navHoloCore.rotation.y = -this.elapsed * 1.6;
    }

    // Quad thruster nozzle & exhaust plume states
    const activePulse = this.thrusterPulseTimer > 0;
    const isFinaleIdle = this.launchState.finaleSequenceCompleted;
    const isTestedIdle = this.launchState.propulsionTested;
    const isRepairedIdle = this.launchState.propulsionRepaired;

    if (activePulse) {
      const flicker = 0.85 + 0.25 * Math.sin(this.elapsed * 26);
      this.thrusterGlowMat.emissiveIntensity = 2.9 * flicker;
      this.thrusterPlumeMat.opacity = 0.76 * flicker;
      for (const plume of this.thrusterPlumes) {
        plume.visible = true;
        plume.scale.set(1, 1, 0.95 + 0.38 * flicker);
      }
    } else if (isFinaleIdle) {
      const idleGlow = 0.88 + 0.12 * Math.sin(this.elapsed * 5.0);
      this.thrusterGlowMat.emissiveIntensity = 2.2 * idleGlow;
      this.thrusterPlumeMat.opacity = 0.42 * idleGlow;
      for (const plume of this.thrusterPlumes) {
        plume.visible = true;
        plume.scale.set(0.76, 0.76, 0.58 + 0.12 * idleGlow);
      }
    } else if (isTestedIdle) {
      this.thrusterGlowMat.emissiveIntensity = 1.25;
      for (const plume of this.thrusterPlumes) {
        plume.visible = false;
      }
    } else if (isRepairedIdle) {
      this.thrusterGlowMat.emissiveIntensity = 0.5;
      for (const plume of this.thrusterPlumes) {
        plume.visible = false;
      }
    } else {
      this.thrusterGlowMat.emissiveIntensity = 0.0;
      for (const plume of this.thrusterPlumes) {
        plume.visible = false;
      }
    }
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
