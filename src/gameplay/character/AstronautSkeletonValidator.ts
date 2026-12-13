import * as THREE from 'three';
import {
  ASTRONAUT_ATTACHMENT_SOCKETS,
  ASTRONAUT_DIMENSIONS,
  ASTRONAUT_REQUIRED_BONE_HINTS,
} from './AstronautCharacterConfig';
import { AstronautSocketName } from './AstronautGlbBuilder';

export interface AstronautRigValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  skinnedMeshCount: number;
  boneCount: number;
  foundBones: string[];
  missingRequiredBones: string[];
  resolvedSockets: Map<AstronautSocketName, THREE.Object3D>;
  missingSockets: AstronautSocketName[];
  boundsMinY: number;
  boundsMaxY: number;
  heightMeters: number;
  rootMotionHorizontalDetected: boolean;
}

/**
 * Validates that a loaded character scene meets the NOVA-7 skinned humanoid astronaut
 * contract: non-empty hierarchy, valid skinned meshes & skeleton bones, grounded pivot
 * bounds, non-horizontal-root-motion animation tracks, and named attachment sockets.
 */
export function validateAstronautRig(
  root: THREE.Object3D | null | undefined,
  animations: ReadonlyArray<THREE.AnimationClip> = []
): AstronautRigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const resolvedSockets = new Map<AstronautSocketName, THREE.Object3D>();
  const missingSockets: AstronautSocketName[] = [];

  if (!root) {
    return {
      valid: false,
      errors: ['Astronaut scene root is null or undefined.'],
      warnings: [],
      skinnedMeshCount: 0,
      boneCount: 0,
      foundBones: [],
      missingRequiredBones: [...ASTRONAUT_REQUIRED_BONE_HINTS],
      resolvedSockets,
      missingSockets: ASTRONAUT_ATTACHMENT_SOCKETS.map((s) => s.socketName),
      boundsMinY: 0,
      boundsMaxY: 0,
      heightMeters: 0,
      rootMotionHorizontalDetected: false,
    };
  }

  let skinnedMeshCount = 0;
  let totalMeshCount = 0;
  const boneNames = new Set<string>();

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      totalMeshCount++;
    }
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      skinnedMeshCount++;
      if (skinned.skeleton?.bones) {
        for (let i = 0; i < skinned.skeleton.bones.length; i++) {
          const b = skinned.skeleton.bones[i];
          if (b?.name) boneNames.add(b.name);
        }
      }
    }
    if ((obj as THREE.Bone).isBone && obj.name) {
      boneNames.add(obj.name);
    }
  });

  if (totalMeshCount === 0) {
    errors.push('Astronaut GLB contains zero renderable meshes.');
  }
  if (skinnedMeshCount === 0) {
    errors.push('Astronaut GLB contains zero SkinnedMesh nodes (missing skeletal skin).');
  }
  if (boneNames.size < 4) {
    errors.push(`Astronaut skeleton has insufficient bones (${boneNames.size}).`);
  }

  const missingRequiredBones: string[] = [];
  for (const hint of ASTRONAUT_REQUIRED_BONE_HINTS) {
    if (!boneNames.has(hint) && !root.getObjectByName(hint)) {
      missingRequiredBones.push(hint);
    }
  }
  if (missingRequiredBones.length > 0) {
    errors.push(
      `Astronaut skeleton is missing required humanoid bones: ${missingRequiredBones.join(', ')}.`
    );
  }

  // Bounds & grounded bottom-pivot check
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const boundsMinY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const boundsMaxY = Number.isFinite(box.max.y) ? box.max.y : 0;
  const heightMeters = Math.max(0, boundsMaxY - boundsMinY);

  if (box.isEmpty() || !Number.isFinite(heightMeters)) {
    errors.push('Astronaut character bounding box is empty or non-finite.');
  } else {
    if (
      heightMeters < ASTRONAUT_DIMENSIONS.minValidHeightMeters ||
      heightMeters > ASTRONAUT_DIMENSIONS.maxValidHeightMeters
    ) {
      warnings.push(
        `Astronaut height (${heightMeters.toFixed(2)}m) differs from expected humanoid range [${ASTRONAUT_DIMENSIONS.minValidHeightMeters}m, ${ASTRONAUT_DIMENSIONS.maxValidHeightMeters}m].`
      );
    }
    if (Math.abs(boundsMinY) > ASTRONAUT_DIMENSIONS.groundPivotToleranceMeters) {
      warnings.push(
        `Astronaut rest min.y (${boundsMinY.toFixed(3)}m) is offset from ground pivot 0.000m.`
      );
    }
  }

  // Inspect animation tracks for unintended horizontal root motion on Hips/Root
  let rootMotionHorizontalDetected = false;
  for (let i = 0; i < animations.length; i++) {
    const clip = animations[i];
    for (let t = 0; t < clip.tracks.length; t++) {
      const track = clip.tracks[t];
      if (!track.name.endsWith('.position')) continue;
      const targetNode = track.name.split('.')[0];
      if (targetNode !== 'Hips' && targetNode !== 'AstronautRoot' && targetNode !== 'Root') {
        continue;
      }
      const vals = track.values;
      if (vals.length >= 6) {
        const x0 = vals[0];
        const z0 = vals[2];
        for (let k = 0; k < vals.length; k += 3) {
          if (Math.abs(vals[k] - x0) > 0.15 || Math.abs(vals[k + 2] - z0) > 0.15) {
            rootMotionHorizontalDetected = true;
            warnings.push(
              `Animation clip '${clip.name}' contains horizontal root-motion translation on '${targetNode}'.`
            );
            break;
          }
        }
      }
    }
  }

  // Resolve attachment sockets (preferring explicit socket_* nodes, falling back to bones)
  for (const spec of ASTRONAUT_ATTACHMENT_SOCKETS) {
    const explicit = root.getObjectByName(spec.socketName);
    if (explicit) {
      resolvedSockets.set(spec.socketName, explicit);
      continue;
    }
    let fallbackObj: THREE.Object3D | undefined;
    for (const boneName of spec.fallbackBoneNames) {
      const candidate = root.getObjectByName(boneName);
      if (candidate) {
        fallbackObj = candidate;
        break;
      }
    }
    if (fallbackObj) {
      resolvedSockets.set(spec.socketName, fallbackObj);
      missingSockets.push(spec.socketName);
      warnings.push(
        `Attachment socket '${spec.socketName}' missing; bound to fallback bone '${fallbackObj.name}'.`
      );
    } else {
      missingSockets.push(spec.socketName);
      warnings.push(
        `Attachment socket '${spec.socketName}' and all fallback bones are missing.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    skinnedMeshCount,
    boneCount: boneNames.size,
    foundBones: Array.from(boneNames),
    missingRequiredBones,
    resolvedSockets,
    missingSockets,
    boundsMinY,
    boundsMaxY,
    heightMeters,
    rootMotionHorizontalDetected,
  };
}
