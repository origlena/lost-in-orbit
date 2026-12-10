import * as THREE from 'three';
import {
  createGasGiantTexture,
  createPlanetaryRingTexture,
} from './ProceduralTextures';

/**
 * Deep space atmosphere, procedural starfield, towering ringed gas giant planet,
 * moon, horizon fog, and 3-point exoplanet lighting rig.
 */
export class SkyEnvironment {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;

  private readonly planetGroup = new THREE.Group();
  private readonly planetMesh: THREE.Mesh;
  private readonly moonPivot = new THREE.Group();
  private readonly skyDome: THREE.Mesh;
  private readonly starField: THREE.Points;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private undergroundMode = false;
  private spaceflightMode = false;

  constructor(scene: THREE.Scene, enableShadows: boolean) {
    scene.background = new THREE.Color(0x070d1e);
    scene.fog = new THREE.FogExp2(0x111c38, 0.0115);

    // 1. Atmospheric space sky dome with subtle nebula glow & horizon scattering
    const skyGeo = new THREE.SphereGeometry(280, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#040816') },
        uMid: { value: new THREE.Color('#0d1a3a') },
        uHorizon: { value: new THREE.Color('#1f2f58') },
        uNebula: { value: new THREE.Color('#352a5c') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uNebula;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.15, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.24, 0.82, h));
          // Subtle diagonal cosmic dust band across northern sky
          float band = exp(-pow((vDir.y * 1.4 - vDir.x * 0.55 - 0.18) * 3.8, 2.0));
          float northMask = smoothstep(-0.2, 0.7, -vDir.z);
          col += uNebula * band * northMask * 0.42;
          // Warm atmospheric rim scatter right along the horizon
          float horizonGlow = exp(-abs(h - 0.02) * 11.0);
          col += vec3(0.18, 0.22, 0.36) * horizonGlow * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.renderOrder = -20;
    this.group.add(this.skyDome);
    this.disposables.push(skyGeo, skyMat);

    // 2. Procedural multi-temperature starfield
    const starCount = 1600;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    let seed = 7331;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const starPalette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cfe4ff'),
      new THREE.Color('#ffe5bd'),
      new THREE.Color('#a5d8ff'),
    ];

    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * (0.25 + rand() * 0.75) - 1);
      const r = 210 + rand() * 45;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 4;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = starPalette[Math.floor(rand() * starPalette.length)];
      const brightness = 0.6 + rand() * 0.4;
      starCols[i * 3] = c.r * brightness;
      starCols[i * 3 + 1] = c.g * brightness;
      starCols[i * 3 + 2] = c.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.9,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      fog: false,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.starField.renderOrder = -15;
    this.group.add(this.starField);
    this.disposables.push(starGeo, starMat);

    // 3. Large distant ringed gas giant planet looming majestically over the northern horizon
    this.planetGroup.position.set(-14, 42, -138);
    this.planetGroup.rotation.z = -0.24;
    this.planetGroup.rotation.x = 0.16;

    const planetTex = createGasGiantTexture();
    const planetGeo = new THREE.SphereGeometry(32, 44, 30);
    const planetMat = new THREE.MeshStandardMaterial({
      map: planetTex,
      roughness: 0.85,
      metalness: 0.02,
      emissive: new THREE.Color('#2d4172'),
      emissiveMap: planetTex,
      emissiveIntensity: 0.55,
      fog: false,
    });
    this.planetMesh = new THREE.Mesh(planetGeo, planetMat);
    this.planetGroup.add(this.planetMesh);
    this.disposables.push(planetTex, planetGeo, planetMat);

    // Atmospheric limb halo around planet
    const haloGeo = new THREE.SphereGeometry(34.2, 32, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7cb4ff'),
      transparent: true,
      opacity: 0.2,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    this.planetGroup.add(haloMesh);
    this.disposables.push(haloGeo, haloMat);

    // Planetary ring system with radial UV mapping
    const ringInner = 39;
    const ringOuter = 66;
    const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 72, 1);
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
      opacity: 0.88,
      depthWrite: false,
      fog: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.42;
    this.planetGroup.add(ringMesh);
    this.disposables.push(ringGeo, ringTex, ringMat);

    // Orbiting moon companion visible to the upper-right of the gas giant
    const moonGeo = new THREE.SphereGeometry(6.2, 24, 18);
    const moonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c2cce3'),
      roughness: 0.9,
      metalness: 0.04,
      emissive: new THREE.Color('#273356'),
      emissiveIntensity: 0.45,
      fog: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(58, 12, 16);
    this.moonPivot.add(moonMesh);
    this.planetGroup.add(this.moonPivot);
    this.disposables.push(moonGeo, moonMat);

    this.group.add(this.planetGroup);

    // 4. Distant alien star disc + soft radial corona sprite (aligned with warm key light)
    const sunDiscGroup = new THREE.Group();
    sunDiscGroup.position.set(82, 68, -118);

    const coronaCanvas = document.createElement('canvas');
    coronaCanvas.width = 128;
    coronaCanvas.height = 128;
    const cCtx = coronaCanvas.getContext('2d')!;
    const cGrad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
    cGrad.addColorStop(0, 'rgba(255, 248, 230, 1.0)');
    cGrad.addColorStop(0.22, 'rgba(255, 224, 160, 0.85)');
    cGrad.addColorStop(0.48, 'rgba(245, 158, 11, 0.28)');
    cGrad.addColorStop(1, 'rgba(245, 158, 11, 0.0)');
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, 128, 128);
    const coronaTex = new THREE.CanvasTexture(coronaCanvas);
    coronaTex.colorSpace = THREE.SRGBColorSpace;

    const coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const coronaSprite = new THREE.Sprite(coronaMat);
    coronaSprite.scale.set(28, 28, 1);
    sunDiscGroup.add(coronaSprite);

    this.group.add(sunDiscGroup);
    this.disposables.push(coronaTex, coronaMat);

    // 5. Three-point atmospheric lighting rig (warm key + cool hemisphere fill + planetary rim)
    this.sunLight = new THREE.DirectionalLight(0xffe2be, 2.35);
    this.sunLight.position.set(34, 42, -38);
    this.sunLight.castShadow = enableShadows;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 110;
    const shadowBound = 28;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x7ca6e8, 0x241c36, 0.95);
    this.hemiLight.position.set(0, 60, 0);
    this.group.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x6eb8ff, 0.62);
    this.rimLight.position.set(-28, 22, -45);
    this.group.add(this.rimLight);

    scene.add(this.group);
  }

  public setSpaceflightAtmosphere(
    spaceflight: boolean,
    scene: THREE.Scene
  ): void {
    if (this.spaceflightMode === spaceflight) return;
    this.spaceflightMode = spaceflight;
    if (spaceflight) {
      this.undergroundMode = false;
      this.skyDome.visible = false;
      this.starField.visible = true;
      this.planetGroup.visible = false;
      this.sunLight.intensity = 1.95;
      this.hemiLight.intensity = 0.72;
      this.rimLight.intensity = 0.55;
      scene.background = new THREE.Color(0x02040a);
      scene.fog = null;
    } else {
      this.skyDome.visible = true;
      this.starField.visible = true;
      this.planetGroup.visible = true;
      this.sunLight.intensity = 2.35;
      this.hemiLight.intensity = 0.95;
      this.rimLight.intensity = 0.62;
      scene.background = new THREE.Color(0x070d1e);
      scene.fog = new THREE.FogExp2(0x111c38, 0.0115);
    }
  }

  public setUndergroundAtmosphere(
    underground: boolean,
    scene: THREE.Scene
  ): void {
    if (this.spaceflightMode) return;
    if (this.undergroundMode === underground) return;
    this.undergroundMode = underground;
    if (underground) {
      this.skyDome.visible = false;
      this.starField.visible = false;
      this.planetGroup.visible = false;
      this.sunLight.intensity = 0.08;
      this.hemiLight.intensity = 0.28;
      this.rimLight.intensity = 0.14;
      scene.background = new THREE.Color(0x040a16);
      scene.fog = new THREE.FogExp2(0x061224, 0.026);
    } else {
      this.skyDome.visible = true;
      this.starField.visible = true;
      this.planetGroup.visible = true;
      this.sunLight.intensity = 2.35;
      this.hemiLight.intensity = 0.95;
      this.rimLight.intensity = 0.62;
      scene.background = new THREE.Color(0x070d1e);
      scene.fog = new THREE.FogExp2(0x111c38, 0.0115);
    }
  }

  public update(dt: number, cameraPosition: THREE.Vector3): void {
    this.skyDome.position.copy(cameraPosition);
    this.starField.position.copy(cameraPosition);
    this.planetMesh.rotation.y += dt * 0.012;
    this.moonPivot.rotation.y += dt * 0.022;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
