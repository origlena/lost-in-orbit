/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  addEnvGeometryToBucket,
  buildBeveledPanelGeometry,
  buildDisplacedRockGeometry,
  buildFacetedCrystalPrism,
  buildOctagonalHullGeometry,
  composeTransform,
  createCrystalColorResolver,
  createEnvBucket,
  createGeologicalColorResolver,
  createIndustrialColorResolver,
  EnvGlbMaterialDef,
  packStaticEnvGlb,
} from './EnvironmentGlbCore';

// =============================================================================
// B. CRYSTAL FORMATIONS (3)
// =============================================================================

/**
 * 6. Small Luminous Crystal Cluster (`env_crystal_cluster_small.glb`)
 * 7 radiating beveled hexagonal translucent crystal prisms emerging from a cryo-basalt plinth
 * with restrained inner cyan bioluminescent veins.
 */
export function buildCrystalClusterSmallGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'CrystalPlinthBasalt',
      baseColorFactor: [0.19, 0.24, 0.34, 1.0],
      metallicFactor: 0.16,
      roughnessFactor: 0.88,
    },
    {
      name: 'AetherCrystalOuter',
      baseColorFactor: [0.36, 0.84, 0.99, 0.82],
      metallicFactor: 0.14,
      roughnessFactor: 0.16,
      emissiveFactor: [0.06, 0.26, 0.36],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'AetherCrystalInnerCore',
      baseColorFactor: [0.68, 0.96, 1.0, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.14,
      emissiveFactor: [0.14, 0.56, 0.68],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const rockCol = createGeologicalColorResolver({
    frostTint: [0.85, 0.93, 1.0],
    shadowTint: [0.55, 0.62, 0.72],
    frostStrength: 0.32,
    heightSpan: 0.4,
  });
  const cryCol = createCrystalColorResolver();

  // Dark cryo-basalt mineral base
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 601,
      radiusX: 0.54,
      radiusY: 0.22,
      radiusZ: 0.5,
      detail: 1,
      ridgeStrength: 0.22,
      strataStrength: 0.08,
    }),
    composeTransform([0, 0, 0]),
    rockCol,
    0.8
  );

  const shards: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    rb: number;
    rt: number;
    sh: number;
    th: number;
    core?: boolean;
  }> = [
    { pos: [0, 0.12, 0], rot: [0.06, 0.2, -0.05], rb: 0.17, rt: 0.11, sh: 0.82, th: 0.32, core: true },
    { pos: [0.22, 0.1, 0.12], rot: [0.24, 0.8, -0.32], rb: 0.12, rt: 0.07, sh: 0.62, th: 0.24 },
    { pos: [-0.21, 0.1, 0.16], rot: [0.3, 1.9, 0.28], rb: 0.11, rt: 0.06, sh: 0.56, th: 0.22 },
    { pos: [0.14, 0.1, -0.22], rot: [-0.34, 2.7, -0.18], rb: 0.11, rt: 0.06, sh: 0.54, th: 0.21 },
    { pos: [-0.18, 0.08, -0.18], rot: [-0.28, 3.8, 0.34], rb: 0.1, rt: 0.06, sh: 0.46, th: 0.18 },
    { pos: [0.32, 0.06, -0.06], rot: [-0.12, 4.9, -0.52], rb: 0.08, rt: 0.04, sh: 0.36, th: 0.15 },
    { pos: [-0.3, 0.06, 0.02], rot: [0.14, 5.6, 0.54], rb: 0.08, rt: 0.04, sh: 0.34, th: 0.14 },
  ];

  for (const s of shards) {
    addEnvGeometryToBucket(
      buckets[1],
      buildFacetedCrystalPrism({
        radiusBottom: s.rb,
        radiusTop: s.rt,
        shaftHeight: s.sh,
        tipHeight: s.th,
        sides: 6,
      }),
      composeTransform(s.pos, s.rot),
      cryCol,
      0.9
    );
    if (s.core) {
      addEnvGeometryToBucket(
        buckets[2],
        buildFacetedCrystalPrism({
          radiusBottom: s.rb * 0.52,
          radiusTop: s.rt * 0.45,
          shaftHeight: s.sh * 0.82,
          tipHeight: s.th * 0.7,
          sides: 6,
        }),
        composeTransform(s.pos, s.rot),
        cryCol,
        1.0
      );
    }
  }

  return packStaticEnvGlb({ name: 'env_crystal_cluster_small', materials, buckets });
}

/**
 * 7. Medium Resonant Crystal Formation (`env_crystal_formation_medium.glb`)
 * Multi-tiered crystal blades rising from stepped permafrost collar with subtle cyan inner glow.
 */
export function buildCrystalFormationMediumGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'MineralBaseBasalt',
      baseColorFactor: [0.2, 0.25, 0.35, 1.0],
      metallicFactor: 0.16,
      roughnessFactor: 0.88,
    },
    {
      name: 'FrostCollarSnow',
      baseColorFactor: [0.84, 0.92, 0.98, 1.0],
      metallicFactor: 0.03,
      roughnessFactor: 0.72,
    },
    {
      name: 'ResonantCrystalOuter',
      baseColorFactor: [0.34, 0.82, 0.99, 0.82],
      metallicFactor: 0.15,
      roughnessFactor: 0.16,
      emissiveFactor: [0.06, 0.28, 0.38],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'ResonantCrystalCore',
      baseColorFactor: [0.7, 0.96, 1.0, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.12,
      emissiveFactor: [0.16, 0.58, 0.7],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const rockCol = createGeologicalColorResolver({
    frostTint: [0.86, 0.93, 1.0],
    shadowTint: [0.56, 0.63, 0.74],
    frostStrength: 0.36,
    heightSpan: 0.8,
  });
  const cryCol = createCrystalColorResolver();

  // Stepped mineral plinth
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 641,
      radiusX: 1.0,
      radiusY: 0.4,
      radiusZ: 0.92,
      detail: 1,
      ridgeStrength: 0.24,
      strataStrength: 0.12,
    }),
    composeTransform([0, 0, 0]),
    rockCol,
    0.55
  );

  // Frost rim collar
  addEnvGeometryToBucket(
    buckets[1],
    buildDisplacedRockGeometry({
      seed: 653,
      radiusX: 0.74,
      radiusY: 0.24,
      radiusZ: 0.68,
      detail: 1,
      ridgeStrength: 0.16,
      strataStrength: 0.05,
    }),
    composeTransform([0.1, 0.26, -0.06]),
    rockCol,
    0.65
  );

  const spires: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    rb: number;
    rt: number;
    sh: number;
    th: number;
    hasCore?: boolean;
  }> = [
    { pos: [0, 0.28, 0], rot: [0.06, 0.3, -0.05], rb: 0.32, rt: 0.19, sh: 1.72, th: 0.68, hasCore: true },
    { pos: [0.36, 0.22, 0.22], rot: [0.22, 0.9, -0.28], rb: 0.24, rt: 0.14, sh: 1.35, th: 0.52, hasCore: true },
    { pos: [-0.38, 0.22, 0.18], rot: [0.26, 2.0, 0.3], rb: 0.22, rt: 0.13, sh: 1.24, th: 0.48 },
    { pos: [0.18, 0.2, -0.38], rot: [-0.3, 3.1, -0.18], rb: 0.21, rt: 0.12, sh: 1.12, th: 0.44 },
    { pos: [-0.28, 0.18, -0.32], rot: [-0.24, 4.1, 0.28], rb: 0.18, rt: 0.1, sh: 0.92, th: 0.36 },
    { pos: [0.58, 0.12, -0.1], rot: [-0.1, 5.0, -0.48], rb: 0.15, rt: 0.08, sh: 0.72, th: 0.3 },
    { pos: [-0.56, 0.12, -0.04], rot: [0.14, 5.8, 0.5], rb: 0.14, rt: 0.08, sh: 0.68, th: 0.28 },
    { pos: [0.06, 0.14, 0.56], rot: [0.46, 0.5, -0.08], rb: 0.14, rt: 0.08, sh: 0.64, th: 0.26 },
  ];

  for (const sp of spires) {
    addEnvGeometryToBucket(
      buckets[2],
      buildFacetedCrystalPrism({
        radiusBottom: sp.rb,
        radiusTop: sp.rt,
        shaftHeight: sp.sh,
        tipHeight: sp.th,
        sides: 6,
      }),
      composeTransform(sp.pos, sp.rot),
      cryCol,
      0.55
    );
    if (sp.hasCore) {
      addEnvGeometryToBucket(
        buckets[3],
        buildFacetedCrystalPrism({
          radiusBottom: sp.rb * 0.5,
          radiusTop: sp.rt * 0.45,
          shaftHeight: sp.sh * 0.84,
          tipHeight: sp.th * 0.72,
          sides: 6,
        }),
        composeTransform(sp.pos, sp.rot),
        cryCol,
        0.65
      );
    }
  }

  return packStaticEnvGlb({ name: 'env_crystal_formation_medium', materials, buckets });
}

/**
 * 8. Large Environmental Crystal Structure (`env_crystal_structure_large.glb`)
 * Cathedral-like towering monolith cluster of faceted translucent glacial-cyan spires
 * with dark fractured basalt crater collar and glowing resonant internal veins.
 */
export function buildCrystalStructureLargeGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'MonolithBasaltCrater',
      baseColorFactor: [0.18, 0.23, 0.32, 1.0],
      metallicFactor: 0.16,
      roughnessFactor: 0.9,
    },
    {
      name: 'MonolithIceButtress',
      baseColorFactor: [0.64, 0.82, 0.94, 1.0],
      metallicFactor: 0.06,
      roughnessFactor: 0.42,
    },
    {
      name: 'MonolithCrystalShell',
      baseColorFactor: [0.3, 0.8, 0.99, 0.8],
      metallicFactor: 0.18,
      roughnessFactor: 0.15,
      emissiveFactor: [0.06, 0.28, 0.4],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'MonolithResonanceCore',
      baseColorFactor: [0.74, 0.97, 1.0, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.12,
      emissiveFactor: [0.18, 0.62, 0.74],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const rockCol = createGeologicalColorResolver({
    frostTint: [0.86, 0.93, 1.0],
    shadowTint: [0.54, 0.6, 0.72],
    frostStrength: 0.38,
    heightSpan: 1.4,
  });
  const cryCol = createCrystalColorResolver();

  // Wide fractured basalt crater plinth
  addEnvGeometryToBucket(
    buckets[0],
    buildDisplacedRockGeometry({
      seed: 701,
      radiusX: 1.62,
      radiusY: 0.68,
      radiusZ: 1.48,
      detail: 2,
      ridgeStrength: 0.26,
      strataStrength: 0.12,
    }),
    composeTransform([0, 0, 0]),
    rockCol,
    0.38
  );

  // Secondary glacial collar ribs
  addEnvGeometryToBucket(
    buckets[1],
    buildDisplacedRockGeometry({
      seed: 719,
      radiusX: 1.15,
      radiusY: 0.48,
      radiusZ: 1.05,
      detail: 1,
      ridgeStrength: 0.2,
      strataStrength: 0.06,
    }),
    composeTransform([0.12, 0.5, -0.08]),
    rockCol,
    0.45
  );

  const monolithSpires: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    rb: number;
    rt: number;
    sh: number;
    th: number;
    hasCore?: boolean;
  }> = [
    { pos: [0, 0.42, 0], rot: [0.04, 0.2, -0.04], rb: 0.56, rt: 0.32, sh: 3.45, th: 1.25, hasCore: true },
    { pos: [0.64, 0.34, 0.32], rot: [0.18, 0.9, -0.22], rb: 0.4, rt: 0.22, sh: 2.55, th: 0.92, hasCore: true },
    { pos: [-0.66, 0.34, 0.26], rot: [0.22, 2.0, 0.24], rb: 0.38, rt: 0.21, sh: 2.35, th: 0.88, hasCore: true },
    { pos: [0.28, 0.32, -0.68], rot: [-0.24, 3.1, -0.14], rb: 0.35, rt: 0.19, sh: 2.1, th: 0.78 },
    { pos: [-0.46, 0.3, -0.58], rot: [-0.22, 4.1, 0.26], rb: 0.32, rt: 0.17, sh: 1.85, th: 0.7 },
    { pos: [0.98, 0.22, -0.2], rot: [-0.1, 5.1, -0.44], rb: 0.24, rt: 0.12, sh: 1.35, th: 0.52 },
    { pos: [-0.96, 0.22, -0.14], rot: [0.12, 5.7, 0.46], rb: 0.23, rt: 0.12, sh: 1.28, th: 0.48 },
    { pos: [0.08, 0.24, 0.92], rot: [0.42, 0.4, -0.06], rb: 0.24, rt: 0.12, sh: 1.22, th: 0.46 },
  ];

  for (const sp of monolithSpires) {
    addEnvGeometryToBucket(
      buckets[2],
      buildFacetedCrystalPrism({
        radiusBottom: sp.rb,
        radiusTop: sp.rt,
        shaftHeight: sp.sh,
        tipHeight: sp.th,
        sides: 6,
      }),
      composeTransform(sp.pos, sp.rot),
      cryCol,
      0.38
    );
    if (sp.hasCore) {
      addEnvGeometryToBucket(
        buckets[3],
        buildFacetedCrystalPrism({
          radiusBottom: sp.rb * 0.48,
          radiusTop: sp.rt * 0.42,
          shaftHeight: sp.sh * 0.85,
          tipHeight: sp.th * 0.72,
          sides: 6,
        }),
        composeTransform(sp.pos, sp.rot),
        cryCol,
        0.48
      );
    }
  }

  return packStaticEnvGlb({ name: 'env_crystal_structure_large', materials, buckets });
}

// =============================================================================
// C. ENVIRONMENTAL PROPS (2)
// =============================================================================

/**
 * 9. Abandoned Scientific Container & Damaged Research Equipment (`env_research_container.glb`)
 * Chamfered Helios-Four cryo-supply container with exoskeleton ribs, safety amber stripe,
 * damaged adjacent survey console crate, packed snow drift, and dim status indicator.
 */
export function buildResearchContainerGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'HeliosAlloyHull',
      baseColorFactor: [0.76, 0.81, 0.87, 1.0],
      metallicFactor: 0.52,
      roughnessFactor: 0.46,
    },
    {
      name: 'DarkChassisSteel',
      baseColorFactor: [0.22, 0.26, 0.33, 1.0],
      metallicFactor: 0.76,
      roughnessFactor: 0.38,
    },
    {
      name: 'HeliosHazardAmber',
      baseColorFactor: [0.86, 0.56, 0.14, 1.0],
      metallicFactor: 0.28,
      roughnessFactor: 0.52,
    },
    {
      name: 'PackedFrostDrift',
      baseColorFactor: [0.88, 0.94, 0.99, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.82,
    },
    {
      name: 'TelemetryStatusLED',
      baseColorFactor: [0.98, 0.78, 0.28, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.2,
      emissiveFactor: [0.68, 0.44, 0.08],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const indCol = createIndustrialColorResolver(0.2, 1.4);
  const frostCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.76, 0.86, 0.96],
    frostStrength: 0.5,
    heightSpan: 1.2,
  });

  // Heavy steel skid base
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(1.62, 0.14, 1.12, 0.03),
    composeTransform([-0.15, 0, 0]),
    indCol,
    0.8
  );

  // Main chamfered scientific container body
  addEnvGeometryToBucket(
    buckets[0],
    buildBeveledPanelGeometry(1.48, 0.92, 0.98, 0.06),
    composeTransform([-0.15, 0.12, 0]),
    indCol,
    0.7
  );

  // Three vertical reinforcement ribs & locking clasps
  for (const rx of [-0.66, -0.15, 0.36]) {
    addEnvGeometryToBucket(
      buckets[1],
      buildBeveledPanelGeometry(0.11, 0.98, 1.06, 0.02),
      composeTransform([rx, 0.11, 0]),
      indCol,
      0.9
    );
  }

  // Helios-Four safety amber identity stripe & recessed access hatch
  addEnvGeometryToBucket(
    buckets[2],
    buildBeveledPanelGeometry(1.42, 0.14, 1.02, 0.015),
    composeTransform([-0.15, 0.66, 0]),
    indCol,
    0.8
  );

  // Top solar/sensor hatch lid slightly ajar (environmental wear/damage)
  addEnvGeometryToBucket(
    buckets[0],
    buildBeveledPanelGeometry(0.86, 0.12, 0.72, 0.03),
    composeTransform([-0.24, 1.04, 0.04], [0.06, 0.12, -0.11]),
    indCol,
    0.8
  );

  // Adjacent tilted damaged research sensor console unit
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(0.58, 0.64, 0.56, 0.04),
    composeTransform([0.74, 0.0, 0.16], [0.08, -0.42, -0.18]),
    indCol,
    0.9
  );
  addEnvGeometryToBucket(
    buckets[2],
    buildBeveledPanelGeometry(0.42, 0.18, 0.44, 0.02),
    composeTransform([0.78, 0.56, 0.18], [0.1, -0.42, -0.18]),
    indCol,
    0.9
  );

  // Restrained dim amber telemetry status strip
  addEnvGeometryToBucket(
    buckets[4],
    new THREE.BoxGeometry(0.18, 0.05, 0.04),
    composeTransform([-0.15, 0.86, 0.5]),
    indCol,
    1.0
  );

  // Wind-blown snow/frost drift banked against leeward side & roof corner
  addEnvGeometryToBucket(
    buckets[3],
    buildDisplacedRockGeometry({
      seed: 811,
      radiusX: 0.56,
      radiusY: 0.24,
      radiusZ: 0.48,
      detail: 1,
      ridgeStrength: 0.18,
      strataStrength: 0.04,
    }),
    composeTransform([-0.74, 0, -0.34], [0, 0.5, 0]),
    frostCol,
    0.8
  );
  addEnvGeometryToBucket(
    buckets[3],
    buildDisplacedRockGeometry({
      seed: 823,
      radiusX: 0.44,
      radiusY: 0.14,
      radiusZ: 0.36,
      detail: 1,
      ridgeStrength: 0.14,
      strataStrength: 0.03,
    }),
    composeTransform([0.16, 0.98, -0.16], [0.04, 0.2, 0]),
    frostCol,
    0.9
  );

  return packStaticEnvGlb({ name: 'env_research_container', materials, buckets });
}

/**
 * 10. Damaged Communication Antenna & Frozen Wreckage (`env_comm_antenna_wreckage.glb`)
 * Torn alloy bulkhead rib embedded in snow + bent tripod telemetry mast + fractured parabolic dish
 * + frosted solar vane + dim cyan/amber fault beacon.
 */
export function buildCommAntennaWreckageGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'WreckageTitaniumHull',
      baseColorFactor: [0.7, 0.76, 0.83, 1.0],
      metallicFactor: 0.62,
      roughnessFactor: 0.42,
    },
    {
      name: 'StrutGunmetal',
      baseColorFactor: [0.24, 0.29, 0.37, 1.0],
      metallicFactor: 0.8,
      roughnessFactor: 0.36,
    },
    {
      name: 'DamagedSolarPanel',
      baseColorFactor: [0.16, 0.26, 0.44, 1.0],
      metallicFactor: 0.48,
      roughnessFactor: 0.28,
    },
    {
      name: 'FrostAccumulation',
      baseColorFactor: [0.88, 0.94, 0.99, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.82,
    },
    {
      name: 'BeaconFaultLight',
      baseColorFactor: [0.36, 0.88, 1.0, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.18,
      emissiveFactor: [0.18, 0.62, 0.72],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const indCol = createIndustrialColorResolver(0.22, 3.1);
  const frostCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.74, 0.85, 0.96],
    frostStrength: 0.5,
    heightSpan: 1.0,
  });

  // Heavy anchor pedestal & torn spacecraft bulkhead wreckage plate
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(1.18, 0.24, 1.08, 0.05),
    composeTransform([0, 0, 0]),
    indCol,
    0.7
  );
  addEnvGeometryToBucket(
    buckets[0],
    buildBeveledPanelGeometry(1.48, 0.68, 0.16, 0.03),
    composeTransform([0.48, 0.06, -0.34], [0.34, -0.48, -0.26]),
    indCol,
    0.7
  );

  // Three angled tripod stabilizer legs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    addEnvGeometryToBucket(
      buckets[1],
      new THREE.CylinderGeometry(0.055, 0.085, 1.25, 6),
      composeTransform(
        [Math.cos(a) * 0.42, 0.56, Math.sin(a) * 0.42],
        [Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36]
      ),
      indCol,
      0.9
    );
  }

  // Bent central lattice mast (subtle damage tilt)
  addEnvGeometryToBucket(
    buckets[1],
    new THREE.CylinderGeometry(0.065, 0.1, 2.55, 8),
    composeTransform([0.04, 1.4, -0.02], [0.08, 0, -0.14]),
    indCol,
    0.8
  );

  // Parabolic dish built with LatheGeometry (clean concave industrial reflector)
  const dishPoints = [
    new THREE.Vector2(0.04, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.46, 0.14),
    new THREE.Vector2(0.64, 0.28),
    new THREE.Vector2(0.68, 0.31),
    new THREE.Vector2(0.62, 0.34),
    new THREE.Vector2(0.42, 0.19),
    new THREE.Vector2(0.18, 0.09),
    new THREE.Vector2(0.02, 0.06),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 14);
  addEnvGeometryToBucket(
    buckets[0],
    dishGeo,
    composeTransform([0.24, 2.38, 0.12], [1.18, 0.4, -0.32]),
    indCol,
    0.75
  );

  // Dish feed horn probe
  addEnvGeometryToBucket(
    buckets[1],
    new THREE.CylinderGeometry(0.03, 0.045, 0.55, 6),
    composeTransform([0.38, 2.52, 0.34], [1.18, 0.4, -0.32]),
    indCol,
    1.0
  );

  // Bent solar telemetry wing vane
  addEnvGeometryToBucket(
    buckets[2],
    buildBeveledPanelGeometry(0.95, 0.48, 0.05, 0.015),
    composeTransform([-0.52, 1.48, 0.14], [0.22, 0.3, 0.32]),
    indCol,
    0.9
  );

  // Top telemetry fault indicator beacon
  addEnvGeometryToBucket(
    buckets[4],
    new THREE.OctahedronGeometry(0.1, 0),
    composeTransform([0.2, 2.68, -0.08]),
    indCol,
    1.0
  );

  // Frozen snow drift piled around wreckage base
  addEnvGeometryToBucket(
    buckets[3],
    buildDisplacedRockGeometry({
      seed: 857,
      radiusX: 0.72,
      radiusY: 0.28,
      radiusZ: 0.62,
      detail: 1,
      ridgeStrength: 0.18,
      strataStrength: 0.04,
    }),
    composeTransform([-0.44, 0, 0.28], [0, 0.7, 0]),
    frostCol,
    0.75
  );

  return packStaticEnvGlb({ name: 'env_comm_antenna_wreckage', materials, buckets });
}

// =============================================================================
// D. SCI-FI STRUCTURES (2)
// =============================================================================

/**
 * 11. Modular Research Outpost Exterior Segment (`env_outpost_module_segment.glb`)
 * Octagonal chamfered Helios-Four pressurized hull with structural ribs, recessed airlock
 * doorway frame, armored frosted viewport, rooftop thermal radiator fins, frost buildup,
 * and restrained cyan/amber exterior lighting strips.
 */
export function buildOutpostModuleSegmentGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'OutpostWhiteCeramicHull',
      baseColorFactor: [0.82, 0.87, 0.92, 1.0],
      metallicFactor: 0.36,
      roughnessFactor: 0.44,
    },
    {
      name: 'OutpostExoskeletonSteel',
      baseColorFactor: [0.22, 0.27, 0.35, 1.0],
      metallicFactor: 0.78,
      roughnessFactor: 0.38,
    },
    {
      name: 'OutpostAmberTrim',
      baseColorFactor: [0.86, 0.56, 0.14, 1.0],
      metallicFactor: 0.32,
      roughnessFactor: 0.46,
    },
    {
      name: 'OutpostFrostedViewport',
      baseColorFactor: [0.52, 0.84, 0.96, 0.76],
      metallicFactor: 0.12,
      roughnessFactor: 0.16,
      emissiveFactor: [0.06, 0.22, 0.3],
      alphaMode: 'BLEND',
      doubleSided: false,
    },
    {
      name: 'OutpostSnowAccumulation',
      baseColorFactor: [0.9, 0.95, 1.0, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.82,
    },
    {
      name: 'OutpostStatusLight',
      baseColorFactor: [0.46, 0.92, 1.0, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.2,
      emissiveFactor: [0.22, 0.68, 0.78],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const indCol = createIndustrialColorResolver(0.16, 3.4);
  const frostCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.78, 0.88, 0.98],
    frostStrength: 0.5,
    heightSpan: 3.3,
  });

  // Heavy foundation plinth & leveling legs
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(4.48, 0.34, 3.44, 0.06),
    composeTransform([0, 0, 0]),
    indCol,
    0.45
  );

  // Main pressurized octagonal module hull
  addEnvGeometryToBucket(
    buckets[0],
    buildOctagonalHullGeometry(4.2, 2.55, 3.2, 0.58),
    composeTransform([0, 0.3, 0]),
    indCol,
    0.42
  );

  // Three external structural exoskeleton ribs wrapping the hull
  for (const rz of [-1.25, 0, 1.25]) {
    addEnvGeometryToBucket(
      buckets[1],
      buildOctagonalHullGeometry(4.42, 2.72, 0.26, 0.62),
      composeTransform([0, 0.24, rz]),
      indCol,
      0.55
    );
  }

  // Front recessed airlock bulkhead frame & sealed blast door (+Z face)
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(1.52, 2.15, 0.34, 0.05),
    composeTransform([0, 0.34, 1.62]),
    indCol,
    0.6
  );
  addEnvGeometryToBucket(
    buckets[0],
    buildBeveledPanelGeometry(1.12, 1.84, 0.16, 0.03),
    composeTransform([0, 0.44, 1.72]),
    indCol,
    0.7
  );
  addEnvGeometryToBucket(
    buckets[2],
    buildBeveledPanelGeometry(1.48, 0.14, 0.38, 0.02),
    composeTransform([0, 2.34, 1.63]),
    indCol,
    0.7
  );

  // Side armored observation viewport bay (+X & -X)
  for (const sx of [-1, 1]) {
    addEnvGeometryToBucket(
      buckets[1],
      buildBeveledPanelGeometry(0.24, 0.94, 1.48, 0.04),
      composeTransform([sx * 2.14, 1.28, 0]),
      indCol,
      0.7
    );
    addEnvGeometryToBucket(
      buckets[3],
      new THREE.BoxGeometry(0.08, 0.68, 1.18),
      composeTransform([sx * 2.24, 1.75, 0]),
      indCol,
      0.8
    );
    // Amber trim band along flank
    addEnvGeometryToBucket(
      buckets[2],
      buildBeveledPanelGeometry(0.12, 0.16, 3.02, 0.02),
      composeTransform([sx * 2.12, 0.68, 0]),
      indCol,
      0.6
    );
  }

  // Rooftop thermal radiator fins & comms stub
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(2.1, 0.34, 1.4, 0.04),
    composeTransform([0, 2.82, -0.18]),
    indCol,
    0.6
  );
  for (const fx of [-0.72, -0.36, 0, 0.36, 0.72]) {
    addEnvGeometryToBucket(
      buckets[0],
      new THREE.BoxGeometry(0.07, 0.28, 1.22),
      composeTransform([fx, 3.16, -0.18]),
      indCol,
      0.8
    );
  }

  // Restrained cyan doorway status light bars
  addEnvGeometryToBucket(
    buckets[5],
    new THREE.BoxGeometry(0.76, 0.07, 0.06),
    composeTransform([0, 2.24, 1.8]),
    indCol,
    1.0
  );
  addEnvGeometryToBucket(
    buckets[5],
    new THREE.BoxGeometry(0.08, 0.32, 0.06),
    composeTransform([0.66, 1.46, 1.8]),
    indCol,
    1.0
  );

  // Wind-drifted frost/snow cap on roof leeward edge
  addEnvGeometryToBucket(
    buckets[4],
    buildDisplacedRockGeometry({
      seed: 907,
      radiusX: 1.42,
      radiusY: 0.24,
      radiusZ: 0.76,
      detail: 1,
      ridgeStrength: 0.15,
      strataStrength: 0.03,
    }),
    composeTransform([-0.55, 2.76, -0.92], [0.04, 0.1, 0]),
    frostCol,
    0.55
  );

  return packStaticEnvGlb({ name: 'env_outpost_module_segment', materials, buckets });
}

/**
 * 12. Small Industrial Cryo-Utility Module (`env_utility_module_small.glb`)
 * Compact armored cryo-power relay module with twin pressurized coolant tanks, louvered
 * heat-exchanger vents, side conduit pipes, frost cap, and restrained cyan status bar.
 */
export function buildUtilityModuleSmallGlb(): Uint8Array {
  const materials: EnvGlbMaterialDef[] = [
    {
      name: 'UtilityChassisSteel',
      baseColorFactor: [0.24, 0.3, 0.39, 1.0],
      metallicFactor: 0.76,
      roughnessFactor: 0.38,
    },
    {
      name: 'UtilityHousingAlloy',
      baseColorFactor: [0.74, 0.8, 0.86, 1.0],
      metallicFactor: 0.48,
      roughnessFactor: 0.44,
    },
    {
      name: 'UtilityCautionOrange',
      baseColorFactor: [0.85, 0.52, 0.14, 1.0],
      metallicFactor: 0.28,
      roughnessFactor: 0.5,
    },
    {
      name: 'UtilityFrostCap',
      baseColorFactor: [0.89, 0.94, 1.0, 1.0],
      metallicFactor: 0.02,
      roughnessFactor: 0.82,
    },
    {
      name: 'UtilityStatusCyan',
      baseColorFactor: [0.42, 0.9, 1.0, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.2,
      emissiveFactor: [0.18, 0.62, 0.72],
    },
  ];
  const buckets = materials.map(() => createEnvBucket());
  const indCol = createIndustrialColorResolver(0.18, 2.2);
  const frostCol = createGeologicalColorResolver({
    frostTint: [1.0, 1.0, 1.0],
    shadowTint: [0.76, 0.86, 0.96],
    frostStrength: 0.5,
    heightSpan: 2.1,
  });

  // Ground skid frame
  addEnvGeometryToBucket(
    buckets[0],
    buildBeveledPanelGeometry(2.38, 0.24, 1.88, 0.04),
    composeTransform([0, 0, 0]),
    indCol,
    0.6
  );

  // Main armored housing cabinet (left-center)
  addEnvGeometryToBucket(
    buckets[1],
    buildBeveledPanelGeometry(1.42, 1.62, 1.56, 0.06),
    composeTransform([-0.38, 0.22, 0]),
    indCol,
    0.55
  );

  // Caution stripe collar & louvered radiator slats on front face
  addEnvGeometryToBucket(
    buckets[2],
    buildBeveledPanelGeometry(1.46, 0.16, 1.6, 0.02),
    composeTransform([-0.38, 0.34, 0]),
    indCol,
    0.7
  );
  for (let i = 0; i < 4; i++) {
    addEnvGeometryToBucket(
      buckets[0],
      new THREE.BoxGeometry(0.86, 0.08, 0.08),
      composeTransform([-0.38, 0.76 + i * 0.18, 0.78], [0.22, 0, 0]),
      indCol,
      0.9
    );
  }

  // Twin vertical pressurized cryo-coolant tanks on right side
  for (const tz of [-0.38, 0.38]) {
    addEnvGeometryToBucket(
      buckets[1],
      new THREE.CylinderGeometry(0.32, 0.32, 1.54, 12),
      composeTransform([0.74, 1.06, tz]),
      indCol,
      0.7
    );
    // Tank top dome & steel clamp bands
    addEnvGeometryToBucket(
      buckets[0],
      new THREE.CylinderGeometry(0.18, 0.32, 0.22, 12),
      composeTransform([0.74, 1.94, tz]),
      indCol,
      0.8
    );
    for (const by of [0.68, 1.44]) {
      addEnvGeometryToBucket(
        buckets[0],
        new THREE.CylinderGeometry(0.35, 0.35, 0.08, 12),
        composeTransform([0.74, by, tz]),
        indCol,
        0.9
      );
    }
  }

  // Overhead conduit manifold linking tanks to cabinet
  addEnvGeometryToBucket(
    buckets[0],
    new THREE.CylinderGeometry(0.08, 0.08, 0.92, 8),
    composeTransform([0.28, 1.72, 0], [0, 0, Math.PI * 0.5]),
    indCol,
    0.8
  );

  // Restrained cyan status indicator strip
  addEnvGeometryToBucket(
    buckets[4],
    new THREE.BoxGeometry(0.52, 0.07, 0.05),
    composeTransform([-0.38, 1.58, 0.79]),
    indCol,
    1.0
  );

  // Wind-blown frost cap on cabinet roof
  addEnvGeometryToBucket(
    buckets[3],
    buildDisplacedRockGeometry({
      seed: 941,
      radiusX: 0.64,
      radiusY: 0.18,
      radiusZ: 0.66,
      detail: 1,
      ridgeStrength: 0.14,
      strataStrength: 0.03,
    }),
    composeTransform([-0.46, 1.78, -0.08], [0.03, 0.3, 0]),
    frostCol,
    0.75
  );

  return packStaticEnvGlb({ name: 'env_utility_module_small', materials, buckets });
}
