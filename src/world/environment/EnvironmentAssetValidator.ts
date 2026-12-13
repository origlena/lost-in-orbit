/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  ModelValidationResult,
  validateLoadedModel,
} from '../../assets/ModelValidator';
import { EnvironmentAssetSpec } from './EnvironmentAssetConfig';

export interface EnvironmentAssetValidationReport {
  assetId: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  triangleCount: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  maxTextureDimension: number;
  boundsSize: { x: number; y: number; z: number } | null;
  boundsMinY: number | null;
  baseValidation: ModelValidationResult;
}

/**
 * Validates a loaded environment GLB hierarchy against core geometry/material/transform
 * integrity (`ModelValidator`) plus environment-specific dimension, pivot, triangle,
 * material, and texture budgets.
 */
export function validateEnvironmentAsset(
  root: THREE.Object3D | null | undefined,
  spec: EnvironmentAssetSpec
): EnvironmentAssetValidationReport {
  const base = validateLoadedModel(root, [], {
    assetId: spec.id,
    thresholds: {
      maxTriangles: spec.triangleBudget,
      maxMaterials: spec.maxMaterials,
      maxTextureDimension: spec.maxTextureDimension,
      maxBoundingBoxExtent: 64,
      requireAnimations: false,
    },
  });

  const errors = [...base.errors];
  const warnings = [...base.warnings];

  // Enforce environment triangle budget strictly
  if (base.stats.triangleCount > spec.triangleBudget) {
    errors.push(
      `Environment asset '${spec.id}' triangle count (${base.stats.triangleCount}) exceeds budget (${spec.triangleBudget}).`
    );
  }

  // Enforce material budget
  if (base.stats.materialCount > spec.maxMaterials) {
    warnings.push(
      `Environment asset '${spec.id}' material count (${base.stats.materialCount}) exceeds budget (${spec.maxMaterials}).`
    );
  }

  // Enforce texture dimension budget
  if (
    spec.maxTextureDimension > 0 &&
    base.stats.maxTextureDimension > spec.maxTextureDimension
  ) {
    errors.push(
      `Environment asset '${spec.id}' max texture dimension (${base.stats.maxTextureDimension}px) exceeds budget (${spec.maxTextureDimension}px).`
    );
  }

  // Verify reasonable scale & expected bounding dimensions
  let boundsSize: { x: number; y: number; z: number } | null = null;
  let boundsMinY: number | null = null;

  if (base.stats.boundingBox) {
    const bb = base.stats.boundingBox;
    boundsSize = { ...bb.size };
    boundsMinY = bb.min.y;

    const tol = spec.expectedBounds.toleranceRatio;
    const checkAxis = (
      axis: 'width' | 'height' | 'depth',
      actual: number,
      expected: number
    ) => {
      if (expected <= 0) return;
      const ratio = actual / expected;
      if (ratio < Math.max(0.2, 1 - tol) || ratio > 1 + tol) {
        warnings.push(
          `Environment asset '${spec.id}' ${axis} (${actual.toFixed(2)}m) diverges from expected ${expected.toFixed(2)}m.`
        );
      }
      if (actual > expected * 3.5 || actual < expected * 0.12) {
        errors.push(
          `Environment asset '${spec.id}' ${axis} (${actual.toFixed(2)}m) is outside reasonable scale limits for expected ${expected.toFixed(2)}m.`
        );
      }
    };

    checkAxis('width', bb.size.x, spec.expectedBounds.width);
    checkAxis('height', bb.size.y, spec.expectedBounds.height);
    checkAxis('depth', bb.size.z, spec.expectedBounds.depth);

    // Bottom-center pivot sanity check: base should sit close to y = 0 so it grounds cleanly
    if (bb.min.y > 0.35 || bb.min.y < -0.65) {
      warnings.push(
        `Environment asset '${spec.id}' bottom pivot minY=${bb.min.y.toFixed(2)}m is offset from y=0 ground contact.`
      );
    }
  } else {
    errors.push(`Environment asset '${spec.id}' has no computable bounding box.`);
  }

  return {
    assetId: spec.id,
    valid: errors.length === 0,
    errors,
    warnings,
    triangleCount: base.stats.triangleCount,
    meshCount: base.stats.meshCount,
    materialCount: base.stats.materialCount,
    textureCount: base.stats.textureCount,
    maxTextureDimension: base.stats.maxTextureDimension,
    boundsSize,
    boundsMinY,
    baseValidation: base,
  };
}
