/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { SpeciesId } from './CreatureTypes';
import { getCreatureVisualSpec } from './CreatureVisualConfig';

export interface CreatureRigValidationResult {
  valid: boolean;
  speciesId: SpeciesId;
  skinnedMeshCount: number;
  meshCount: number;
  boneCount: number;
  boneNames: string[];
  missingBones: string[];
  availableClips: string[];
  missingClips: string[];
  boundsSize: { x: number; y: number; z: number };
  boundsMinY: number;
  hasHorizontalRootMotion: boolean;
  errors: string[];
  warnings: string[];
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();

/**
 * Validates a loaded creature GLB scene & clip list against species requirements:
 * - At least one SkinnedMesh with a valid bone skeleton
 * - Required species-specific anatomical bones present
 * - Valid finite non-zero bounds within species scale limits
 * - Animation clips checked for horizontal root-motion hijacking (disallowed)
 * - Missing clips reported as warnings (resolved via documented fallback chains)
 */
export function validateCreatureRig(
  speciesId: SpeciesId,
  scene: THREE.Object3D,
  animations: ReadonlyArray<THREE.AnimationClip>
): CreatureRigValidationResult {
  const spec = getCreatureVisualSpec(speciesId);
  const errors: string[] = [];
  const warnings: string[] = [];

  let skinnedMeshCount = 0;
  let meshCount = 0;
  const boneSet = new Set<string>();

  scene.updateMatrixWorld(true);
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount++;
    }
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      skinnedMeshCount++;
      if (skinned.skeleton) {
        for (const b of skinned.skeleton.bones) {
          if (b && b.name) boneSet.add(b.name);
        }
      }
    }
    if ((obj as THREE.Bone).isBone && obj.name) {
      boneSet.add(obj.name);
    }
  });

  if (meshCount === 0) {
    errors.push(`Creature '${speciesId}' GLB contains zero renderable meshes.`);
  }
  if (skinnedMeshCount === 0) {
    errors.push(`Creature '${speciesId}' GLB contains zero SkinnedMesh nodes.`);
  }

  const missingBones: string[] = [];
  for (const req of spec.requiredBones) {
    if (!boneSet.has(req)) {
      missingBones.push(req);
    }
  }
  if (missingBones.length > 0) {
    errors.push(
      `Creature '${speciesId}' missing required bones: ${missingBones.join(', ')}.`
    );
  }

  // Bounds validation
  _box.setFromObject(scene);
  if (_box.isEmpty()) {
    errors.push(`Creature '${speciesId}' bounding box is empty.`);
    _size.set(0, 0, 0);
  } else {
    _box.getSize(_size);
    const maxHoriz = Math.max(_size.x, _size.z);
    if (
      !Number.isFinite(_size.x) ||
      !Number.isFinite(_size.y) ||
      !Number.isFinite(_size.z)
    ) {
      errors.push(`Creature '${speciesId}' bounds contain non-finite dimensions.`);
    } else {
      if (_size.y < spec.minBoundsHeight || _size.y > spec.maxBoundsHeight) {
        errors.push(
          `Creature '${speciesId}' height ${_size.y.toFixed(2)}m outside expected [${spec.minBoundsHeight}, ${spec.maxBoundsHeight}]m.`
        );
      }
      if (maxHoriz < spec.minBoundsSpan || maxHoriz > spec.maxBoundsSpan) {
        errors.push(
          `Creature '${speciesId}' horizontal span ${maxHoriz.toFixed(2)}m outside expected [${spec.minBoundsSpan}, ${spec.maxBoundsSpan}]m.`
        );
      }
    }
  }

  // Clip audit & horizontal root-motion guard
  const availableClips = animations
    .map((c) => c?.name)
    .filter((n): n is string => Boolean(n));
  const lowerAvail = new Set(availableClips.map((n) => n.toLowerCase()));
  const missingClips: string[] = [];
  for (const expected of spec.expectedClips) {
    if (!lowerAvail.has(expected.toLowerCase())) {
      missingClips.push(expected);
    }
  }
  if (availableClips.length === 0) {
    warnings.push(`Creature '${speciesId}' has zero animation clips; visual will stay in bind pose.`);
  } else if (missingClips.length > 0) {
    warnings.push(
      `Creature '${speciesId}' missing optional/expected clips (${missingClips.join(', ')}); documented fallbacks will be used.`
    );
  }

  let hasHorizontalRootMotion = false;
  for (const clip of animations) {
    for (const track of clip.tracks) {
      if (
        (track.name.startsWith('Root.') || track.name.startsWith(`${speciesId}`)) &&
        track.name.endsWith('.position')
      ) {
        const vals = track.values;
        if (vals.length >= 6) {
          const x0 = vals[0];
          const z0 = vals[2];
          for (let i = 3; i < vals.length; i += 3) {
            if (Math.abs(vals[i] - x0) > 0.05 || Math.abs(vals[i + 2] - z0) > 0.05) {
              hasHorizontalRootMotion = true;
              break;
            }
          }
        }
      }
    }
  }
  if (hasHorizontalRootMotion) {
    errors.push(
      `Creature '${speciesId}' animation clip contains horizontal root motion that would fight AI positioning.`
    );
  }

  return {
    valid: errors.length === 0,
    speciesId,
    skinnedMeshCount,
    meshCount,
    boneCount: boneSet.size,
    boneNames: Array.from(boneSet),
    missingBones,
    availableClips,
    missingClips,
    boundsSize: {
      x: Number(_size.x.toFixed(3)),
      y: Number(_size.y.toFixed(3)),
      z: Number(_size.z.toFixed(3)),
    },
    boundsMinY: _box.isEmpty() ? 0 : Number(_box.min.y.toFixed(3)),
    hasHorizontalRootMotion,
    errors,
    warnings,
  };
}
