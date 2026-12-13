import * as THREE from 'three';

export interface ModelValidationThresholds {
  maxTriangles: number;
  maxMaterials: number;
  maxTextureDimension: number;
  maxBoundingBoxExtent: number;
  requireAnimations: boolean;
  requireMetadataKeys?: ReadonlyArray<string>;
}

export const DEFAULT_MODEL_VALIDATION_THRESHOLDS: Readonly<ModelValidationThresholds> =
  {
    maxTriangles: 150_000,
    maxMaterials: 32,
    maxTextureDimension: 4096,
    maxBoundingBoxExtent: 2000,
    requireAnimations: false,
  };

export interface ModelValidationStats {
  meshCount: number;
  skinnedMeshCount: number;
  triangleCount: number;
  materialCount: number;
  textureCount: number;
  maxTextureDimension: number;
  animationCount: number;
  boundingBox: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
    size: { x: number; y: number; z: number };
  } | null;
}

export interface ModelValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: ModelValidationStats;
}

function isFiniteVec3(v: THREE.Vector3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function isFiniteEuler(e: THREE.Euler): boolean {
  return Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z);
}

function collectMaterialTextures(
  material: THREE.Material,
  out: Set<THREE.Texture>
): void {
  const std = material as THREE.MeshStandardMaterial;
  const maps: Array<THREE.Texture | null | undefined> = [
    std.map,
    std.normalMap,
    std.roughnessMap,
    std.metalnessMap,
    std.aoMap,
    std.emissiveMap,
    std.bumpMap,
    std.alphaMap,
    std.displacementMap,
  ];
  for (let i = 0; i < maps.length; i++) {
    const tex = maps[i];
    if (tex) out.add(tex);
  }
}

/**
 * Validates a loaded 3D model hierarchy at load time against geometry, material,
 * transform, bounding-box, texture, animation, and metadata quality rules.
 *
 * Static models without animations remain valid unless `requireAnimations` is
 * explicitly enabled — missing animations on static props produce only a warning.
 */
export function validateLoadedModel(
  root: THREE.Object3D | null | undefined,
  animations: ReadonlyArray<THREE.AnimationClip> = [],
  options: {
    thresholds?: Partial<ModelValidationThresholds>;
    metadata?: Record<string, unknown>;
    assetId?: string;
  } = {}
): ModelValidationResult {
  const thresholds: ModelValidationThresholds = {
    ...DEFAULT_MODEL_VALIDATION_THRESHOLDS,
    ...(options.thresholds ?? {}),
  };

  const errors: string[] = [];
  const warnings: string[] = [];
  const label = options.assetId ? ` '${options.assetId}'` : '';

  if (!root) {
    return {
      valid: false,
      errors: [`Loaded model${label} has no root scene object.`],
      warnings: [],
      stats: {
        meshCount: 0,
        skinnedMeshCount: 0,
        triangleCount: 0,
        materialCount: 0,
        textureCount: 0,
        maxTextureDimension: 0,
        animationCount: animations.length,
        boundingBox: null,
      },
    };
  }

  let meshCount = 0;
  let skinnedMeshCount = 0;
  let triangleCount = 0;
  const uniqueMaterials = new Set<THREE.Material>();
  const uniqueTextures = new Set<THREE.Texture>();
  let nonFiniteVertexDetected = false;

  root.traverse((node) => {
    // Transform sanity check
    if (!isFiniteVec3(node.position) || !isFiniteVec3(node.scale) || !isFiniteEuler(node.rotation)) {
      errors.push(
        `Model${label} node '${node.name || node.type}' has non-finite transform values.`
      );
    }
    if (
      Math.abs(node.scale.x) < 1e-6 ||
      Math.abs(node.scale.y) < 1e-6 ||
      Math.abs(node.scale.z) < 1e-6
    ) {
      errors.push(
        `Model${label} node '${node.name || node.type}' has a degenerate near-zero scale.`
      );
    }

    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;

    meshCount++;
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
      skinnedMeshCount++;
    }

    const geometry = mesh.geometry;
    if (!geometry) {
      errors.push(`Model${label} mesh '${mesh.name || mesh.uuid}' is missing geometry.`);
      return;
    }

    const posAttr = geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) {
      errors.push(
        `Model${label} mesh '${mesh.name || mesh.uuid}' has empty or missing position attribute.`
      );
    } else {
      // Sample/check vertex positions for NaN/Infinity
      const arr = posAttr.array;
      const step = arr.length > 15_000 ? 3 : 1;
      for (let i = 0; i < arr.length; i += step) {
        if (!Number.isFinite(arr[i])) {
          nonFiniteVertexDetected = true;
          break;
        }
      }
      const index = geometry.getIndex();
      if (index) {
        triangleCount += Math.floor(index.count / 3);
      } else {
        triangleCount += Math.floor(posAttr.count / 3);
      }
    }

    const mat = mesh.material;
    if (!mat || (Array.isArray(mat) && mat.length === 0)) {
      errors.push(`Model${label} mesh '${mesh.name || mesh.uuid}' is missing a material.`);
    } else {
      const matList = Array.isArray(mat) ? mat : [mat];
      for (let i = 0; i < matList.length; i++) {
        const m = matList[i];
        if (!m) {
          errors.push(`Model${label} mesh '${mesh.name || mesh.uuid}' contains a null material slot.`);
          continue;
        }
        uniqueMaterials.add(m);
        collectMaterialTextures(m, uniqueTextures);
      }
    }
  });

  if (meshCount === 0) {
    errors.push(`Model${label} scene is empty (contains zero renderable meshes).`);
  }

  if (nonFiniteVertexDetected) {
    errors.push(`Model${label} contains NaN or infinite vertex positions.`);
  }

  // Texture dimension audit
  let maxTextureDimension = 0;
  for (const tex of uniqueTextures) {
    const img = tex.image as { width?: number; height?: number } | undefined;
    const w = typeof img?.width === 'number' ? img.width : 0;
    const h = typeof img?.height === 'number' ? img.height : 0;
    const dim = Math.max(w, h);
    if (dim > maxTextureDimension) {
      maxTextureDimension = dim;
    }
  }
  if (
    thresholds.maxTextureDimension > 0 &&
    maxTextureDimension > thresholds.maxTextureDimension
  ) {
    warnings.push(
      `Model${label} has texture dimension ${maxTextureDimension}px exceeding threshold ${thresholds.maxTextureDimension}px.`
    );
  }

  // Geometry & material count thresholds
  if (thresholds.maxTriangles > 0 && triangleCount > thresholds.maxTriangles) {
    warnings.push(
      `Model${label} has ${triangleCount} triangles exceeding budget ${thresholds.maxTriangles}.`
    );
  }
  if (
    thresholds.maxMaterials > 0 &&
    uniqueMaterials.size > thresholds.maxMaterials
  ) {
    warnings.push(
      `Model${label} uses ${uniqueMaterials.size} materials exceeding budget ${thresholds.maxMaterials}.`
    );
  }

  // Animation audit: never fail static props unless explicitly required
  if (animations.length === 0) {
    if (thresholds.requireAnimations) {
      errors.push(`Model${label} requires animation clips but contains none.`);
    } else if (skinnedMeshCount > 0) {
      warnings.push(
        `Model${label} contains a SkinnedMesh (${skinnedMeshCount}) with no AnimationClips.`
      );
    }
  } else {
    for (let i = 0; i < animations.length; i++) {
      const clip = animations[i];
      if (!clip.name || !clip.name.trim()) {
        warnings.push(`Model${label} animation clip at index ${i} has no name.`);
      }
      if (!Number.isFinite(clip.duration) || clip.duration < 0) {
        errors.push(
          `Model${label} animation clip '${clip.name || i}' has invalid duration (${clip.duration}).`
        );
      }
    }
  }

  // Bounding box sanity check
  let boundingBox: ModelValidationStats['boundingBox'] = null;
  if (meshCount > 0 && !nonFiniteVertexDetected) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) {
      errors.push(`Model${label} computed an empty bounding box.`);
    } else if (!isFiniteVec3(box.min) || !isFiniteVec3(box.max)) {
      errors.push(`Model${label} computed a non-finite bounding box.`);
    } else {
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxExtent = Math.max(size.x, size.y, size.z);
      if (maxExtent > thresholds.maxBoundingBoxExtent) {
        warnings.push(
          `Model${label} bounding box extent (${maxExtent.toFixed(1)}m) exceeds threshold ${thresholds.maxBoundingBoxExtent}m.`
        );
      }
      if (maxExtent < 1e-4) {
        warnings.push(
          `Model${label} bounding box is extremely tiny (${maxExtent.toExponential(2)}m); check export scale.`
        );
      }
      boundingBox = {
        min: { x: box.min.x, y: box.min.y, z: box.min.z },
        max: { x: box.max.x, y: box.max.y, z: box.max.z },
        size: { x: size.x, y: size.y, z: size.z },
      };
    }
  }

  // Metadata audit
  if (thresholds.requireMetadataKeys && thresholds.requireMetadataKeys.length > 0) {
    const meta = options.metadata ?? {};
    for (let i = 0; i < thresholds.requireMetadataKeys.length; i++) {
      const key = thresholds.requireMetadataKeys[i];
      if (meta[key] === undefined || meta[key] === null || meta[key] === '') {
        warnings.push(`Model${label} is missing metadata field '${key}'.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      meshCount,
      skinnedMeshCount,
      triangleCount,
      materialCount: uniqueMaterials.size,
      textureCount: uniqueTextures.size,
      maxTextureDimension,
      animationCount: animations.length,
      boundingBox,
    },
  };
}
