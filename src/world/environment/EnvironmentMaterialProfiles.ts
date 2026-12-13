/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  AssetQualityProfile,
  getAssetQualitySettings,
} from '../../assets/AssetQualityProfile';
import {
  EnvironmentAssetSpec,
  EnvironmentMaterialProfileId,
  getEnvironmentQualityBudget,
} from './EnvironmentAssetConfig';

interface ProceduralDetailTextureSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  resolution: number;
  estimatedBytes: number;
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(
  u: number,
  v: number,
  period: number,
  seed: number
): number {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function buildDetailMaps(
  profileId: EnvironmentMaterialProfileId,
  resolution: number,
  anisotropy: number
): ProceduralDetailTextureSet {
  const size = Math.max(32, Math.min(256, resolution));
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);

  const seedBase =
    profileId === 'glacial_ice'
      ? 101
      : profileId === 'weathered_basalt'
        ? 211
        : profileId === 'luminous_crystal'
          ? 307
          : profileId === 'frosted_industrial'
            ? 419
            : 523;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      let r = 0.65;

      if (profileId === 'glacial_ice') {
        const broad = tileableValueNoise(u, v, 6, seedBase);
        const ridge = 1 - Math.abs(tileableValueNoise(u, v, 14, seedBase + 7) * 2 - 1);
        const fine = tileableValueNoise(u, v, 28, seedBase + 19);
        h = broad * 0.45 + ridge * 0.35 + fine * 0.2;
        r = 0.24 + (1 - ridge) * 0.36 + fine * 0.14;
      } else if (profileId === 'weathered_basalt') {
        const strata = Math.sin(v * Math.PI * 10 + tileableValueNoise(u, v, 6, seedBase) * 3.1) * 0.5 + 0.5;
        const crag = tileableValueNoise(u, v, 12, seedBase + 13);
        const grit = tileableValueNoise(u, v, 32, seedBase + 29);
        h = strata * 0.4 + crag * 0.4 + grit * 0.2;
        r = 0.66 + grit * 0.28 - strata * 0.12;
      } else if (profileId === 'luminous_crystal') {
        const facetA = Math.abs(Math.sin((u * 3 + v * 2) * Math.PI));
        const facetB = tileableValueNoise(u, v, 10, seedBase + 5);
        h = facetA * 0.55 + facetB * 0.45;
        r = 0.12 + facetB * 0.22;
      } else {
        // frosted_industrial / outpost_hull: subtle brushed alloy panels + seam lines + frost flecks
        const panelX = Math.abs(((u * 4) % 1) - 0.5);
        const panelY = Math.abs(((v * 4) % 1) - 0.5);
        const seam = panelX > 0.46 || panelY > 0.46 ? 0.18 : 0.72;
        const brush = tileableValueNoise(u * 1, v * 4, 16, seedBase + 11);
        const frost = tileableValueNoise(u, v, 24, seedBase + 31);
        h = seam * 0.65 + brush * 0.2 + frost * 0.15;
        r = seam < 0.3 ? 0.85 : 0.32 + frost * 0.38;
      }

      const idx = y * size + x;
      heights[idx] = h;
      const rv = Math.max(20, Math.min(248, Math.round(r * 255)));
      const p4 = idx * 4;
      roughData[p4] = rv;
      roughData[p4 + 1] = rv;
      roughData[p4 + 2] = rv;
      roughData[p4 + 3] = 255;
    }
  }

  const strength =
    profileId === 'weathered_basalt'
      ? 2.2
      : profileId === 'glacial_ice'
        ? 1.5
        : profileId === 'luminous_crystal'
          ? 0.9
          : 1.3;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dhdx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dhdy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dhdx;
      let ny = -dhdy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  const configureTex = (data: Uint8Array): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace; // linear data map
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(1, anisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  return {
    normalMap: configureTex(normalData),
    roughnessMap: configureTex(roughData),
    resolution: size,
    estimatedBytes: size * size * 4 * 2,
  };
}

/**
 * Manages cached procedural detail normal & roughness maps and quality-profile
 * PBR calibration for NOVA-7 environment assets (zero external network URLs,
 * deterministic disposal, strict color-space and emissive clamping).
 */
export class EnvironmentMaterialProfiles {
  private readonly detailSets = new Map<
    EnvironmentMaterialProfileId,
    ProceduralDetailTextureSet
  >();
  private qualityProfile: AssetQualityProfile;
  private hardwareMaxAnisotropy: number;
  private disposed = false;

  constructor(
    qualityProfile: AssetQualityProfile = 'BALANCED',
    hardwareMaxAnisotropy = 4
  ) {
    this.qualityProfile = qualityProfile;
    this.hardwareMaxAnisotropy = Math.max(1, hardwareMaxAnisotropy);
  }

  public setQualityProfile(
    profile: AssetQualityProfile,
    hardwareMaxAnisotropy?: number
  ): void {
    if (this.disposed) return;
    if (hardwareMaxAnisotropy !== undefined && Number.isFinite(hardwareMaxAnisotropy)) {
      this.hardwareMaxAnisotropy = Math.max(1, hardwareMaxAnisotropy);
    }
    const prevBudget = getEnvironmentQualityBudget(this.qualityProfile);
    const nextBudget = getEnvironmentQualityBudget(profile);
    this.qualityProfile = profile;

    if (
      prevBudget.enableDetailMaps !== nextBudget.enableDetailMaps ||
      prevBudget.detailMapResolution !== nextBudget.detailMapResolution
    ) {
      this.disposeTextures();
    } else {
      const aniso = Math.min(
        getAssetQualitySettings(profile).maxAnisotropy,
        this.hardwareMaxAnisotropy
      );
      for (const set of this.detailSets.values()) {
        set.normalMap.anisotropy = aniso;
        set.roughnessMap.anisotropy = aniso;
      }
    }
  }

  public getDetailMaps(
    profileId: EnvironmentMaterialProfileId
  ): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } | null {
    if (this.disposed) return null;
    const budget = getEnvironmentQualityBudget(this.qualityProfile);
    if (!budget.enableDetailMaps) {
      return null;
    }

    let set = this.detailSets.get(profileId);
    if (!set) {
      const aniso = Math.min(
        getAssetQualitySettings(this.qualityProfile).maxAnisotropy,
        this.hardwareMaxAnisotropy
      );
      set = buildDetailMaps(profileId, budget.detailMapResolution, aniso);
      this.detailSets.set(profileId, set);
    }
    return { normalMap: set.normalMap, roughnessMap: set.roughnessMap };
  }

  /**
   * Calibrates a cloned PBR material from a loaded environment GLB for NOVA-7 lighting,
   * fog, restrained emissives, quality-scaled detail maps, and mobile transparency rules.
   */
  public calibrateMaterial(
    sourceMaterial: THREE.Material,
    spec: EnvironmentAssetSpec
  ): THREE.Material {
    const mat = sourceMaterial.clone();
    const budget = getEnvironmentQualityBudget(this.qualityProfile);

    if (
      mat instanceof THREE.MeshStandardMaterial ||
      mat instanceof THREE.MeshPhysicalMaterial
    ) {
      mat.fog = true;

      // Ensure proper color-space if any albedo/emissive texture exists
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;

      // Restrained emissive intensity clamp to prevent excessive bloom
      const isEmissiveMat =
        mat.emissive &&
        (mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01);
      if (isEmissiveMat) {
        const cap = spec.emissive.enabled
          ? Math.max(0.15, spec.emissive.maxEmissiveIntensity)
          : 0.25;
        mat.emissiveIntensity = Math.min(mat.emissiveIntensity, cap);
      }

      // Apply procedural detail normal/roughness maps when UVs exist and quality permits
      const detail = this.getDetailMaps(spec.materialProfile);
      if (detail && !isEmissiveMat) {
        if (!mat.normalMap) {
          mat.normalMap = detail.normalMap;
          const nScale =
            spec.materialProfile === 'weathered_basalt'
              ? 0.52
              : spec.materialProfile === 'glacial_ice'
                ? 0.34
                : spec.materialProfile === 'luminous_crystal'
                  ? 0.22
                  : 0.3;
          mat.normalScale.set(nScale, nScale);
        }
        if (!mat.roughnessMap) {
          mat.roughnessMap = detail.roughnessMap;
        }
      }

      // Mobile quality simplification: reduce transparent overdraw on crystals/ice
      if (budget.simplifyTransparency && mat.transparent && mat.opacity > 0.45) {
        mat.transparent = false;
        mat.opacity = 1.0;
        mat.depthWrite = true;
      } else if (mat.transparent) {
        mat.depthWrite = false;
      }

      mat.envMapIntensity =
        spec.materialProfile === 'luminous_crystal' ||
        spec.materialProfile === 'glacial_ice'
          ? 1.15
          : spec.materialProfile === 'outpost_hull'
            ? 1.05
            : 0.85;
      mat.needsUpdate = true;
    }

    return mat;
  }

  public getEstimatedTextureMemoryBytes(): number {
    let total = 0;
    for (const set of this.detailSets.values()) {
      total += set.estimatedBytes;
    }
    return total;
  }

  public getCachedDetailMapCount(): number {
    return this.detailSets.size * 2;
  }

  private disposeTextures(): void {
    for (const set of this.detailSets.values()) {
      set.normalMap.dispose();
      set.roughnessMap.dispose();
    }
    this.detailSets.clear();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeTextures();
  }
}
