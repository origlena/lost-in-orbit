/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addEnvGeometryToBucket,
  buildDisplacedRockGeometry,
  buildFacetedCrystalPrism,
  composeTransform,
  createCrystalColorResolver,
  createEnvBucket,
  createGeologicalColorResolver,
  EnvGlbMaterialDef,
  packStaticEnvGlb,
} from './EnvironmentGlbCore';

/**
 * 1. Large Irregular Glacial Ice Boulder (`env_ice_boulder_large.glb`)
 * Layered glacial blue-white fractured ice mass with basalt base anchor & compacted snow drift cap.
 */
export function buildIceBoulderLargeGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'GlacialIceCore',
      baseColorFactor: [0.68, 0.86, 0.96, 1.0],
      metallicFactor: 0.06,
      roughnessFactor: 0.34,
    },
    {
      name: 'CompactedFrostCap',
      baseColorFactor: [0.89, 0.95, 1.0, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.78,
    },
    {
      name: 'PermafrostRockBase',
      baseColorFactor: [0.24, 0.3, 0.4, 1.0],
      metallicFactor: 0.12,
      roughnessFactor: 0.88,
    },
  ];
  const buckets = materials.map(() => createEnvBucket());

  const iceColor = createGeologicalColorResolver({
    frostTint: [0.96, 0.99, 1.0],
    shadowTint: [0.66, 0.82, 0.96],
    frostStrength: 0.48,
    heightSpan: 2.1,
  });
  const snowColor = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.76, 0.86, 0.96],
    frostStrength: 0.55,
    heightSpan: 2.2,
  });
  const rockColor = createGeologicalColorResolver({
    frostTint: [0.85, 0.92, 0.98],
    shadowTint: [0.58, 0.64, 0.74],
    frostStrength: 0.32,
    heightSpan: 1.2,
  });

  // Primary massive irregular glacial boulder
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 11,
      radiusX: 1.48,
      radiusY: 1.02,
      radiusZ: 1.32,
      detail: 2,
      ridgeStrength: 0.24,
      strataStrength: 0.09,
    }),
    composeTransform([0, 0, 0]),
    iceColor,
    0.42
  );

  // Secondary fractured ice shoulder wedged into flank
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 29,
      radiusX: 0.86,
      radiusY: 0.68,
      radiusZ: 0.78,
      detail: 1,
      ridgeStrength: 0.26,
      strataStrength: 0.07,
    }),
    composeTransform([0.78, 0.02, 0.48], [0.06, 0.6, -0.1]),
    iceColor,
    0.48
  );

  // Wind-sculpted frost/snow cap resting across upper crown
  addEnvGeometryToBucket(
    buckets[1],
    buildDisplacedRockGeometry({
      seed: 43,
      radiusX: 1.12,
      radiusY: 0.36,
      radiusZ: 0.96,
      detail: 1,
      ridgeStrength: 0.16,
      strataStrength: 0.04,
    }),
    composeTransform([-0.14, 0.86, -0.06], [0.08, 0.3, -0.06]),
    snowColor,
    0.55
  );

  // Embedded cryogenic basalt plinth emerging on leeward base
  addEnvGeometryToBucket(
    buckets[2],
    buildDisplacedRockGeometry({
      seed: 67,
      radiusX: 0.95,
      radiusY: 0.42,
      radiusZ: 0.84,
      detail: 1,
      ridgeStrength: 0.22,
      strataStrength: 0.1,
    }),
    composeTransform([-0.72, 0, -0.45], [0, 1.1, 0]),
    rockColor,
    0.5
  );

  return packStaticEnvGlb({ name: 'env_ice_boulder_large', materials, buckets });
}

/**
 * 2. Medium Weathered Basalt Rock Formation (`env_weathered_rock_medium.glb`)
 * Stratified dark cryo-basalt boulder with angled shale slabs & frosted upper shelf.
 */
export function buildWeatheredRockMediumGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'CryoBasaltDark',
      baseColorFactor: [0.22, 0.27, 0.35, 1.0],
      metallicFactor: 0.14,
      roughnessFactor: 0.9,
    },
    {
      name: 'WeatheredSlateLight',
      baseColorFactor: [0.35, 0.42, 0.52, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.82,
    },
    {
      name: 'FrostAccumulation',
      baseColorFactor: [0.85, 0.92, 0.99, 1.0],
      metallicFactor: 0.03,
      roughnessFactor: 0.72,
    },
  ];
  const buckets = materials.map(() => createEnvBucket());

  const basaltCol = createGeologicalColorResolver({
    frostTint: [0.88, 0.94, 1.0],
    shadowTint: [0.58, 0.64, 0.74],
    frostStrength: 0.38,
    heightSpan: 1.5,
  });
  const slateCol = createGeologicalColorResolver({
    frostTint: [0.92, 0.96, 1.0],
    shadowTint: [0.68, 0.74, 0.82],
    frostStrength: 0.42,
    heightSpan: 1.4,
  });
  const frostCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.78, 0.88, 0.98],
    frostStrength: 0.5,
    heightSpan: 1.5,
  });

  // Main stratified basalt outcrop
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 103,
      radiusX: 0.95,
      radiusY: 0.78,
      radiusZ: 0.84,
      detail: 2,
      ridgeStrength: 0.25,
      strataStrength: 0.14,
    }),
    composeTransform([0, 0, 0]),
    basaltCol,
    0.55
  );

  // Angled weathered slate flank slab
  addEnvGeometryToBucket(
    buckets[1],
    buildDisplacedRockGeometry({
      seed: 127,
      radiusX: 0.62,
      radiusY: 0.52,
      radiusZ: 0.54,
      detail: 1,
      ridgeStrength: 0.24,
      strataStrength: 0.12,
    }),
    composeTransform([0.56, 0, 0.24], [0.05, 0.9, -0.18]),
    slateCol,
    0.6
  );

  // Secondary rear basalt buttress
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 149,
      radiusX: 0.55,
      radiusY: 0.46,
      radiusZ: 0.52,
      detail: 1,
      ridgeStrength: 0.22,
      strataStrength: 0.1,
    }),
    composeTransform([-0.54, 0, -0.28], [0, 2.1, 0.12]),
    basaltCol,
    0.6
  );

  // Wind-packed snow drift tucked into upper rock ledge
  addEnvGeometryToBucket(
    buckets[2],
    buildDisplacedRockGeometry({
      seed: 163,
      radiusX: 0.58,
      radiusY: 0.22,
      radiusZ: 0.48,
      detail: 1,
      ridgeStrength: 0.14,
      strataStrength: 0.03,
    }),
    composeTransform([-0.12, 0.62, 0.08], [0.1, 0.4, -0.08]),
    frostCol,
    0.7
  );

  return packStaticEnvGlb({ name: 'env_weathered_rock_medium', materials, buckets });
}

/**
 * 3. Small Scattered Rock Cluster (`env_rock_cluster_small.glb`)
 * Five varied irregular basalt & frosted stones arranged in a natural ground scatter.
 */
export function buildRockClusterSmallGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'ScatterBasalt',
      baseColorFactor: [0.25, 0.31, 0.4, 1.0],
      metallicFactor: 0.12,
      roughnessFactor: 0.88,
    },
    {
      name: 'ScatterFrostStone',
      baseColorFactor: [0.58, 0.7, 0.82, 1.0],
      metallicFactor: 0.06,
      roughnessFactor: 0.62,
    },
  ];
  const buckets = materials.map(() => createEnvBucket());

  const colA = createGeologicalColorResolver({
    frostTint: [0.88, 0.94, 1.0],
    shadowTint: [0.58, 0.64, 0.74],
    frostStrength: 0.35,
    heightSpan: 0.65,
  });
  const colB = createGeologicalColorResolver({
    frostTint: [0.98, 1.0, 1.0],
    shadowTint: [0.7, 0.8, 0.92],
    frostStrength: 0.45,
    heightSpan: 0.55,
  });

  const stones: Array<{
    bucket: number;
    seed: number;
    pos: [number, number, number];
    rot: [number, number, number];
    rx: number;
    ry: number;
    rz: number;
  }> = [
    { bucket: 0, seed: 201, pos: [-0.22, 0, -0.1], rot: [0, 0.4, 0], rx: 0.42, ry: 0.28, rz: 0.36 },
    { bucket: 1, seed: 217, pos: [0.36, 0, 0.18], rot: [0, 1.3, 0], rx: 0.32, ry: 0.22, rz: 0.29 },
    { bucket: 0, seed: 233, pos: [0.06, 0, -0.44], rot: [0, 2.1, 0], rx: 0.26, ry: 0.18, rz: 0.24 },
    { bucket: 1, seed: 251, pos: [-0.52, 0, 0.32], rot: [0, 0.8, 0], rx: 0.22, ry: 0.14, rz: 0.2 },
    { bucket: 0, seed: 277, pos: [0.48, 0, -0.26], rot: [0, 2.7, 0], rx: 0.2, ry: 0.13, rz: 0.18 },
  ];

  for (const s of stones) {
    addEnvGeometryToBucket(
      buckets[s.bucket],
      buildDisplacedRockGeometry({
        seed: s.seed,
        radiusX: s.rx,
        radiusY: s.ry,
        radiusZ: s.rz,
        detail: 1,
        ridgeStrength: 0.26,
        strataStrength: 0.08,
      }),
      composeTransform(s.pos, s.rot),
      s.bucket === 0 ? colA : colB,
      0.85
    );
  }

  return packStaticEnvGlb({ name: 'env_rock_cluster_small', materials, buckets });
}

/**
 * 4. Jagged Glacial Ice Pillar (`env_ice_pillar_jagged.glb`)
 * Tall fractured translucent glacial ice spire flanked by jagged secondary blades
 * anchored into a frozen basalt collar.
 */
export function buildIcePillarJaggedGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'GlacialIceSpireShell',
      baseColorFactor: [0.64, 0.88, 0.99, 0.88],
      metallicFactor: 0.08,
      roughnessFactor: 0.2,
      emissiveFactor: [0.04, 0.13, 0.19],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'GlacialIceDenseCore',
      baseColorFactor: [0.45, 0.74, 0.92, 1.0],
      metallicFactor: 0.06,
      roughnessFactor: 0.32,
    },
    {
      name: 'FrozenBasaltAnchor',
      baseColorFactor: [0.22, 0.28, 0.38, 1.0],
      metallicFactor: 0.12,
      roughnessFactor: 0.88,
    },
  ];
  const buckets = materials.map(() => createEnvBucket());

  const crystalCol = createCrystalColorResolver();
  const baseCol = createGeologicalColorResolver({
    frostTint: [0.88, 0.95, 1.0],
    shadowTint: [0.55, 0.64, 0.76],
    frostStrength: 0.42,
    heightSpan: 1.2,
  });

  // Frozen basalt collar anchoring the ice pillar
  addEnvGeometryToBucket(
    buckets[2],
    buildDisplacedRockGeometry({
      seed: 307,
      radiusX: 0.84,
      radiusY: 0.42,
      radiusZ: 0.78,
      detail: 1,
      ridgeStrength: 0.24,
      strataStrength: 0.1,
    }),
    composeTransform([0, 0, 0]),
    baseCol,
    0.55
  );

  // Dense inner core column (prevents hollow look under transparency)
  addEnvGeometryToBucket(
    buckets[1],
    buildFacetedCrystalPrism({
      radiusBottom: 0.36,
      radiusTop: 0.18,
      shaftHeight: 2.55,
      tipHeight: 0.95,
      sides: 6,
      slantX: 0.05,
      slantZ: -0.04,
    }),
    composeTransform([0, 0.12, 0], [0.03, 0.2, -0.04]),
    crystalCol,
    0.45
  );

  // Primary soaring jagged glacial spire
  addEnvGeometryToBucket(
    buckets[0],
    buildFacetedCrystalPrism({
      radiusBottom: 0.56,
      radiusTop: 0.28,
      shaftHeight: 3.05,
      tipHeight: 1.28,
      sides: 6,
      slantX: 0.06,
      slantZ: -0.04,
    }),
    composeTransform([0, 0.08, 0], [0.04, 0.15, -0.05]),
    crystalCol,
    0.4
  );

  // Flanking secondary jagged ice buttresses
  addEnvGeometryToBucket(
    buckets[0],
    buildFacetedCrystalPrism({
      radiusBottom: 0.36,
      radiusTop: 0.15,
      shaftHeight: 1.85,
      tipHeight: 0.85,
      sides: 5,
      slantX: 0.12,
      slantZ: 0.05,
    }),
    composeTransform([0.42, 0.06, 0.2], [0.1, 0.9, -0.22]),
    crystalCol,
    0.5
  );

  addEnvGeometryToBucket(
    buckets[0],
    buildFacetedCrystalPrism({
      radiusBottom: 0.32,
      radiusTop: 0.14,
      shaftHeight: 1.5,
      tipHeight: 0.72,
      sides: 5,
      slantX: -0.1,
      slantZ: -0.06,
    }),
    composeTransform([-0.38, 0.06, -0.16], [-0.14, 2.2, 0.24]),
    crystalCol,
    0.5
  );

  return packStaticEnvGlb({ name: 'env_ice_pillar_jagged', materials, buckets });
}

/**
 * 5. Frost-Covered Cliff Formation (`env_frost_cliff_formation.glb`)
 * Broad stepped cryo-basalt cliff buttress with terraced strata and thick wind-carved snow cornice.
 */
export function buildFrostCliffFormationGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'CliffBasaltStrata',
      baseColorFactor: [0.2, 0.25, 0.34, 1.0],
      metallicFactor: 0.14,
      roughnessFactor: 0.91,
    },
    {
      name: 'CliffIceShelf',
      baseColorFactor: [0.68, 0.84, 0.95, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.44,
    },
    {
      name: 'SnowCorniceCap',
      baseColorFactor: [0.9, 0.95, 1.0, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.8,
    },
  ];
  const buckets = materials.map(() => createEnvBucket());

  const cliffCol = createGeologicalColorResolver({
    frostTint: [0.85, 0.92, 0.99],
    shadowTint: [0.54, 0.6, 0.72],
    frostStrength: 0.36,
    heightSpan: 3.6,
  });
  const iceCol = createGeologicalColorResolver({
    frostTint: [0.96, 0.99, 1.0],
    shadowTint: [0.68, 0.82, 0.95],
    frostStrength: 0.45,
    heightSpan: 3.4,
  });
  const snowCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.78, 0.88, 0.98],
    frostStrength: 0.55,
    heightSpan: 3.7,
  });

  // Main upper basalt massif
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 409,
      radiusX: 2.1,
      radiusY: 1.72,
      radiusZ: 1.48,
      detail: 2,
      ridgeStrength: 0.24,
      strataStrength: 0.16,
    }),
    composeTransform([0, 0, 0]),
    cliffCol,
    0.32
  );

  // Eastern terraced buttress
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 431,
      radiusX: 1.42,
      radiusY: 1.15,
      radiusZ: 1.18,
      detail: 1,
      ridgeStrength: 0.24,
      strataStrength: 0.14,
    }),
    composeTransform([1.45, 0, 0.35], [0, 0.45, -0.08]),
    cliffCol,
    0.35
  );

  // Western sheer outcrop shoulder
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 457,
      radiusX: 1.32,
      radiusY: 1.24,
      radiusZ: 1.12,
      detail: 1,
      ridgeStrength: 0.26,
      strataStrength: 0.14,
    }),
    composeTransform([-1.38, 0, -0.22], [0.04, -0.35, 0.1]),
    cliffCol,
    0.35
  );

  // Glacial ice seam wedged between strata
  addEnvGeometryToBucket(
    buckets[1],
    buildDisplacedRockGeometry({
      seed: 479,
      radiusX: 1.15,
      radiusY: 0.65,
      radiusZ: 0.82,
      detail: 1,
      ridgeStrength: 0.2,
      strataStrength: 0.06,
    }),
    composeTransform([0.45, 0.92, 0.62], [0.15, 0.2, -0.12]),
    iceCol,
    0.45
  );

  // Thick wind-carved snow cornice crowning the cliff crest
  addEnvGeometryToBucket(
    buckets[2],
    buildDisplacedRockGeometry({
      seed: 499,
      radiusX: 1.88,
      radiusY: 0.48,
      radiusZ: 1.22,
      detail: 1,
      ridgeStrength: 0.15,
      strataStrength: 0.04,
    }),
    composeTransform([-0.15, 1.88, -0.05], [0.06, 0.1, -0.05]),
    snowCol,
    0.4
  );

  return packStaticEnvGlb({ name: 'env_frost_cliff_formation', materials, buckets });
}
