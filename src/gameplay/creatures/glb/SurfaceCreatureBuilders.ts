/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  addGeometryToBucket,
  assembleSkinnedCreatureGlb,
  axisBlendWeight,
  createBucket,
  createCrystallineAo,
  GlbAnimClipSpec,
  GlbBoneSpec,
  GlbMaterialDef,
  makeBeveledFin,
  makeCrystalSpire,
  makeLatheHull,
  makeRotTrack,
  makeScaleTrack,
  makeTaperedTube,
  makeTransTrack,
  matCompose,
  rigidWeight,
} from './GlbBuilderCore';

// ============================================================================
// 1. BIO-CRYSTALLINE GLIMMER (Pyrolucis crystallina)
//    Small, translucent floating crystal lotus organism with cyan/blue core,
//    double orbital crystal petals, and delicate luminescent filaments.
//    8 bones | 4 PBR materials | Clips: Idle, Hover, Drift, Discovery
// ============================================================================

export function buildGlimmerGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Core', parent: 'Root', translation: [0, 0, 0] },
    { name: 'InnerRing', parent: 'Core', translation: [0, 0.02, 0] },
    { name: 'OuterRing', parent: 'Core', translation: [0, -0.02, 0] },
    { name: 'Facet_N', parent: 'OuterRing', translation: [0, 0.04, 0.42] },
    { name: 'Facet_E', parent: 'OuterRing', translation: [0.42, -0.03, 0] },
    { name: 'Facet_S', parent: 'OuterRing', translation: [0, 0.04, -0.42] },
    { name: 'Facet_W', parent: 'OuterRing', translation: [-0.42, -0.03, 0] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'GlimmerCrystalShell',
      baseColorFactor: [0.58, 0.90, 1.0, 0.72],
      metallicFactor: 0.12,
      roughnessFactor: 0.14,
      emissiveFactor: [0.06, 0.24, 0.36],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'GlimmerPlasmaCore',
      baseColorFactor: [0.35, 0.88, 1.0, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.18,
      emissiveFactor: [0.22, 0.82, 1.0],
    },
    {
      name: 'GlimmerShardFacet',
      baseColorFactor: [0.76, 0.94, 1.0, 0.86],
      metallicFactor: 0.28,
      roughnessFactor: 0.12,
      emissiveFactor: [0.10, 0.45, 0.72],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'GlimmerHaloAccent',
      baseColorFactor: [0.16, 0.48, 0.88, 1.0],
      metallicFactor: 0.42,
      roughnessFactor: 0.28,
      emissiveFactor: [0.08, 0.36, 0.82],
    },
  ];

  const buckets = materials.map(() => createBucket());
  const ao = createCrystallineAo(0.92, 0.98, 1.0);

  // Inner luminous plasma nucleus (sculpted biconical gem)
  const coreGeo = makeLatheHull(
    [
      [0.001, -0.22],
      [0.14, -0.10],
      [0.19, 0.0],
      [0.14, 0.12],
      [0.001, 0.24],
    ],
    8
  );
  addGeometryToBucket(buckets[1], coreGeo, matCompose([0, 0, 0]), rigidWeight(1), ao);

  // Outer translucent faceted crystalline shell (upper & lower diamond crown)
  const shellUpper = makeCrystalSpire(0.32, 0.50, 6, 0.72);
  addGeometryToBucket(buckets[0], shellUpper, matCompose([0, -0.04, 0]), rigidWeight(1), ao);

  const shellLower = makeCrystalSpire(0.28, 0.42, 6, 0.72);
  addGeometryToBucket(
    buckets[0],
    shellLower,
    matCompose([0, 0.04, 0], [Math.PI, Math.PI / 6, 0]),
    rigidWeight(1),
    ao
  );

  // Inner floating ring of 6 slender crystalline lotus petals
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = makeCrystalSpire(0.068, 0.34, 4, 0.48);
    addGeometryToBucket(
      buckets[2],
      petal,
      matCompose(
        [Math.sin(a) * 0.24, -0.05, Math.cos(a) * 0.24],
        [0.42 * Math.cos(a), a, -0.42 * Math.sin(a)]
      ),
      rigidWeight(2),
      ao
    );
  }

  // Delicate energy halo ring encircling the core
  const haloRing = new THREE.TorusGeometry(0.37, 0.014, 6, 20);
  addGeometryToBucket(
    buckets[3],
    haloRing,
    matCompose([0, 0.01, 0], [Math.PI / 2 + 0.18, 0, 0.12]),
    rigidWeight(2),
    ao
  );

  // 4 Orbiting sculpted prism satellites (parented to Facet_N/E/S/W)
  const facetData: Array<{ boneIdx: number; pos: [number, number, number]; rot: [number, number, number] }> = [
    { boneIdx: 4, pos: [0, 0.04, 0.42], rot: [0.35, 0, 0.12] },
    { boneIdx: 5, pos: [0.42, -0.03, 0], rot: [0.15, Math.PI / 2, -0.35] },
    { boneIdx: 6, pos: [0, 0.04, -0.42], rot: [-0.35, Math.PI, -0.12] },
    { boneIdx: 7, pos: [-0.42, -0.03, 0], rot: [-0.15, -Math.PI / 2, 0.35] },
  ];
  for (const f of facetData) {
    const shard = makeCrystalSpire(0.085, 0.28, 5, 0.55);
    addGeometryToBucket(
      buckets[2],
      shard,
      matCompose([f.pos[0], f.pos[1] - 0.11, f.pos[2]], f.rot),
      rigidWeight(f.boneIdx),
      ao
    );
    const tailFilament = makeTaperedTube(
      [
        [f.pos[0], f.pos[1] - 0.11, f.pos[2]],
        [f.pos[0] * 0.92, f.pos[1] - 0.26, f.pos[2] * 0.92],
        [f.pos[0] * 0.78, f.pos[1] - 0.40, f.pos[2] * 0.78],
      ],
      0.015,
      0.003,
      5,
      5
    );
    addGeometryToBucket(buckets[3], tailFilament, matCompose([0, 0, 0]), rigidWeight(f.boneIdx), ao);
  }

  // Animations: Idle, Hover, Drift, Discovery
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Idle',
      tracks: [
        makeTransTrack('Core', [0, 0, 0], 2.8, 12, (p) => [
          0,
          Math.sin(p * Math.PI * 2) * 0.055,
          0,
        ]),
        makeRotTrack('InnerRing', 2.8, 12, (p) => [
          Math.sin(p * Math.PI * 2) * 0.1,
          p * Math.PI * 2,
          0,
        ]),
        makeRotTrack('OuterRing', 2.8, 12, (p) => [
          0,
          -p * Math.PI * 2,
          Math.cos(p * Math.PI * 2) * 0.08,
        ]),
        makeScaleTrack('Core', 2.8, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI * 2) * 0.04;
          return [s, s, s];
        }),
      ],
    },
    {
      name: 'Hover',
      tracks: [
        makeTransTrack('Core', [0, 0, 0], 1.8, 12, (p) => [
          0,
          Math.sin(p * Math.PI * 2) * 0.09,
          0,
        ]),
        makeRotTrack('InnerRing', 1.8, 12, (p) => [
          0.16 * Math.sin(p * Math.PI * 2),
          p * Math.PI * 2,
          0.12 * Math.cos(p * Math.PI * 2),
        ]),
        makeRotTrack('OuterRing', 1.8, 12, (p) => [
          -0.1 * Math.cos(p * Math.PI * 2),
          -p * Math.PI * 2,
          0,
        ]),
        makeTransTrack('Facet_N', [0, 0.04, 0.42], 1.8, 8, (p) => [0, Math.sin(p * Math.PI * 2) * 0.05, 0]),
        makeTransTrack('Facet_S', [0, 0.04, -0.42], 1.8, 8, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.05, 0]),
      ],
    },
    {
      name: 'Drift',
      tracks: [
        makeRotTrack('Core', 1.6, 12, (p) => [
          0.22 + Math.sin(p * Math.PI * 2) * 0.06,
          0,
          Math.sin(p * Math.PI * 2) * 0.14,
        ]),
        makeRotTrack('InnerRing', 1.6, 12, (p) => [0, p * Math.PI * 2, 0]),
        makeRotTrack('OuterRing', 1.6, 12, (p) => [0.14, -p * Math.PI * 2, 0]),
        makeTransTrack('Core', [0, 0, 0], 1.6, 12, (p) => [
          0,
          Math.sin(p * Math.PI * 2) * 0.07,
          0,
        ]),
      ],
    },
    {
      name: 'Discovery',
      tracks: [
        makeTransTrack('Core', [0, 0, 0], 1.4, 12, (p) => [
          0,
          Math.sin(p * Math.PI) * 0.18,
          0,
        ]),
        makeScaleTrack('Core', 1.4, 12, (p) => {
          const bloom = 1 + Math.sin(p * Math.PI) * 0.22;
          return [bloom, bloom, bloom];
        }),
        makeRotTrack('InnerRing', 1.4, 12, (p) => [0, p * Math.PI * 4, 0]),
        makeRotTrack('OuterRing', 1.4, 12, (p) => [0, -p * Math.PI * 2, 0]),
        makeTransTrack('Facet_N', [0, 0.04, 0.42], 1.4, 10, (p) => [0, 0.08 * Math.sin(p * Math.PI), 0.14 * Math.sin(p * Math.PI)]),
        makeTransTrack('Facet_E', [0.42, -0.03, 0], 1.4, 10, (p) => [0.14 * Math.sin(p * Math.PI), 0.08 * Math.sin(p * Math.PI), 0]),
        makeTransTrack('Facet_S', [0, 0.04, -0.42], 1.4, 10, (p) => [0, 0.08 * Math.sin(p * Math.PI), -0.14 * Math.sin(p * Math.PI)]),
        makeTransTrack('Facet_W', [-0.42, -0.03, 0], 1.4, 10, (p) => [-0.14 * Math.sin(p * Math.PI), 0.08 * Math.sin(p * Math.PI), 0]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'Glimmer',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 2. PERMAFROST CRAWLER (Cryoscutum serratus)
//    Low-profile hexapod frost-armored scavenger with segmented carapace,
//    sensory mandibles, compound eyes, raisable ice-blue spines, and 6 jointed legs.
//    17 bones | 5 PBR materials | Clips: Idle, Crawl, Turn, Alert, Territorial, Recovery
// ============================================================================

export function buildFrostCrawlerGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Thorax', parent: 'Root', translation: [0, 0.28, 0.04] },
    { name: 'Abdomen', parent: 'Thorax', translation: [0, -0.02, -0.34] },
    { name: 'Head', parent: 'Thorax', translation: [0, 0.02, 0.36] },
    { name: 'Mandible_L', parent: 'Head', translation: [0.11, -0.04, 0.18] },
    { name: 'Mandible_R', parent: 'Head', translation: [-0.11, -0.04, 0.18] },
    { name: 'Spines', parent: 'Thorax', translation: [0, 0.14, -0.08] },
    { name: 'Leg_FL', parent: 'Thorax', translation: [0.24, -0.04, 0.22] },
    { name: 'Tibia_FL', parent: 'Leg_FL', translation: [0.20, -0.08, 0.08] },
    { name: 'Leg_FR', parent: 'Thorax', translation: [-0.24, -0.04, 0.22] },
    { name: 'Tibia_FR', parent: 'Leg_FR', translation: [-0.20, -0.08, 0.08] },
    { name: 'Leg_ML', parent: 'Thorax', translation: [0.28, -0.04, -0.02] },
    { name: 'Leg_MR', parent: 'Thorax', translation: [-0.28, -0.04, -0.02] },
    { name: 'Leg_RL', parent: 'Abdomen', translation: [0.24, -0.02, -0.06] },
    { name: 'Tibia_RL', parent: 'Leg_RL', translation: [0.20, -0.08, -0.08] },
    { name: 'Leg_RR', parent: 'Abdomen', translation: [-0.24, -0.02, -0.06] },
    { name: 'Tibia_RR', parent: 'Leg_RR', translation: [-0.20, -0.08, -0.08] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'CrawlerCarapace',
      baseColorFactor: [0.14, 0.20, 0.30, 1.0],
      metallicFactor: 0.28,
      roughnessFactor: 0.42,
    },
    {
      name: 'CrawlerFrostCrust',
      baseColorFactor: [0.68, 0.82, 0.94, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.32,
    },
    {
      name: 'CrawlerJointChitin',
      baseColorFactor: [0.09, 0.12, 0.18, 1.0],
      metallicFactor: 0.15,
      roughnessFactor: 0.72,
    },
    {
      name: 'CrawlerDorsalSpine',
      baseColorFactor: [0.55, 0.84, 1.0, 1.0],
      metallicFactor: 0.20,
      roughnessFactor: 0.22,
      emissiveFactor: [0.14, 0.52, 0.95],
    },
    {
      name: 'CrawlerEyeGlow',
      baseColorFactor: [0.42, 0.86, 1.0, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.15,
      emissiveFactor: [0.24, 0.76, 1.0],
    },
  ];

  const buckets = materials.map(() => createBucket());

  // Sculpted armored thorax dome
  const thoraxHull = makeLatheHull(
    [
      [0.001, -0.34],
      [0.24, -0.22],
      [0.34, 0.0],
      [0.30, 0.22],
      [0.14, 0.34],
      [0.001, 0.38],
    ],
    14
  );
  addGeometryToBucket(
    buckets[0],
    thoraxHull,
    matCompose([0, 0.29, 0.04], [Math.PI / 2, 0, 0], [1.0, 1.05, 0.52]),
    rigidWeight(1)
  );

  // Overlapping frost-covered carapace ridge plates
  for (let i = 0; i < 3; i++) {
    const zOff = 0.20 - i * 0.18;
    const plate = makeBeveledFin(
      [
        [-0.27 + i * 0.02, -0.02],
        [-0.20, 0.08],
        [0, 0.11],
        [0.20, 0.08],
        [0.27 - i * 0.02, -0.02],
      ],
      0.13,
      0.02,
      0.018,
      2
    );
    addGeometryToBucket(
      buckets[1],
      plate,
      matCompose([0, 0.36 - i * 0.015, zOff], [-0.14, 0, 0]),
      rigidWeight(1)
    );
  }

  // Segmented tapering abdomen
  const abdomenHull = makeLatheHull(
    [
      [0.001, -0.38],
      [0.15, -0.26],
      [0.26, -0.08],
      [0.29, 0.12],
      [0.001, 0.20],
    ],
    12
  );
  addGeometryToBucket(
    buckets[0],
    abdomenHull,
    matCompose([0, 0.27, -0.32], [Math.PI / 2 + 0.08, 0, 0], [0.95, 1.0, 0.52]),
    axisBlendWeight(2, -0.45, 1, -0.15, 'z')
  );

  // Frost plate crest on abdomen
  const abdCrust = makeBeveledFin(
    [
      [-0.20, 0],
      [-0.14, 0.07],
      [0, 0.095],
      [0.14, 0.07],
      [0.20, 0],
    ],
    0.26,
    0.02,
    0.015,
    2
  );
  addGeometryToBucket(
    buckets[1],
    abdCrust,
    matCompose([0, 0.34, -0.34], [-0.12, 0, 0]),
    rigidWeight(2)
  );

  // Distinct wedge head + frost brow + 4 compound ice-blue eyes + sensory antennae
  const headHull = makeLatheHull(
    [
      [0.001, -0.14],
      [0.20, -0.05],
      [0.22, 0.08],
      [0.14, 0.20],
      [0.001, 0.24],
    ],
    10
  );
  addGeometryToBucket(
    buckets[0],
    headHull,
    matCompose([0, 0.29, 0.42], [Math.PI / 2 - 0.12, 0, 0], [1.0, 1.0, 0.62]),
    rigidWeight(3)
  );

  // Compound sensor eyes (2 primary, 2 lateral)
  const eyePositions: Array<[number, number, number, number]> = [
    [0.10, 0.34, 0.56, 0.042],
    [-0.10, 0.34, 0.56, 0.042],
    [0.16, 0.32, 0.50, 0.028],
    [-0.16, 0.32, 0.50, 0.028],
  ];
  for (const [ex, ey, ez, er] of eyePositions) {
    addGeometryToBucket(
      buckets[4],
      new THREE.IcosahedronGeometry(er, 1),
      matCompose([ex, ey, ez]),
      rigidWeight(3)
    );
  }

  // Sensory antennae
  for (const side of [1, -1]) {
    const antenna = makeTaperedTube(
      [
        [side * 0.10, 0.35, 0.53],
        [side * 0.20, 0.43, 0.66],
        [side * 0.28, 0.46, 0.78],
      ],
      0.018,
      0.005,
      6,
      5
    );
    addGeometryToBucket(buckets[1], antenna, matCompose([0, 0, 0]), rigidWeight(3));
  }

  // Articulated pincer mandibles
  for (const [side, boneIdx] of [
    [1, 4],
    [-1, 5],
  ] as const) {
    const mandible = makeTaperedTube(
      [
        [side * 0.11, 0.25, 0.56],
        [side * 0.16, 0.22, 0.68],
        [side * 0.07, 0.20, 0.76],
      ],
      0.036,
      0.01,
      6,
      6
    );
    addGeometryToBucket(buckets[1], mandible, matCompose([0, 0, 0]), rigidWeight(boneIdx));
  }

  // 5 Raisable crystalline dorsal warning spines
  const spineSpecs: Array<[number, number, number, number, number]> = [
    [0, 0.42, 0.10, 0.052, 0.32],
    [0.13, 0.40, -0.02, 0.046, 0.28],
    [-0.13, 0.40, -0.02, 0.046, 0.28],
    [0.09, 0.39, -0.18, 0.042, 0.25],
    [-0.09, 0.39, -0.18, 0.042, 0.25],
  ];
  for (const [sx, sy, sz, sr, sh] of spineSpecs) {
    const spine = makeCrystalSpire(sr, sh, 5, 0.7);
    addGeometryToBucket(
      buckets[3],
      spine,
      matCompose([sx, sy, sz], [-0.28, 0, -sx * 1.4]),
      rigidWeight(6),
      createCrystallineAo(0.9, 0.96, 1.0)
    );
  }

  // 6 Articulated hexapod legs touching y = 0.00 cleanly
  const buildLeg = (
    hipPos: [number, number, number],
    kneePos: [number, number, number],
    footPos: [number, number, number],
    upperBone: number,
    lowerBone: number
  ) => {
    const femur = makeTaperedTube([hipPos, kneePos], 0.045, 0.034, 5, 6);
    addGeometryToBucket(buckets[2], femur, matCompose([0, 0, 0]), rigidWeight(upperBone));

    const kneeCap = new THREE.IcosahedronGeometry(0.042, 1);
    addGeometryToBucket(buckets[1], kneeCap, matCompose(kneePos), rigidWeight(upperBone));

    const tibia = makeTaperedTube(
      [
        kneePos,
        [(kneePos[0] + footPos[0]) * 0.52, kneePos[1] * 0.55, (kneePos[2] + footPos[2]) * 0.52],
        footPos,
      ],
      0.034,
      0.015,
      6,
      6
    );
    addGeometryToBucket(buckets[0], tibia, matCompose([0, 0, 0]), rigidWeight(lowerBone));
  };

  buildLeg([0.24, 0.24, 0.26], [0.46, 0.28, 0.38], [0.56, 0.0, 0.44], 7, 8);
  buildLeg([-0.24, 0.24, 0.26], [-0.46, 0.28, 0.38], [-0.56, 0.0, 0.44], 9, 10);
  buildLeg([0.28, 0.24, 0.02], [0.52, 0.28, 0.02], [0.62, 0.0, 0.02], 11, 11);
  buildLeg([-0.28, 0.24, 0.02], [-0.52, 0.28, 0.02], [-0.62, 0.0, 0.02], 12, 12);
  buildLeg([0.24, 0.24, -0.36], [0.46, 0.26, -0.46], [0.55, 0.0, -0.54], 13, 14);
  buildLeg([-0.24, 0.24, -0.36], [-0.46, 0.26, -0.46], [-0.55, 0.0, -0.54], 15, 16);

  // Animations: Idle, Crawl, Turn, Alert, Territorial, Recovery
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Idle',
      tracks: [
        makeTransTrack('Thorax', [0, 0.28, 0.04], 2.4, 10, (p) => [
          0,
          Math.sin(p * Math.PI * 2) * 0.018,
          0,
        ]),
        makeRotTrack('Head', 2.4, 10, (p) => [
          Math.sin(p * Math.PI * 2) * 0.05,
          Math.sin(p * Math.PI * 2) * 0.14,
          0,
        ]),
        makeRotTrack('Mandible_L', 2.4, 8, (p) => [0, Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('Mandible_R', 2.4, 8, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('Spines', 2.4, 8, (p) => [Math.sin(p * Math.PI * 2) * 0.04, 0, 0]),
      ],
    },
    {
      name: 'Crawl',
      tracks: [
        makeTransTrack('Thorax', [0, 0.28, 0.04], 0.72, 12, (p) => [
          0,
          Math.abs(Math.sin(p * Math.PI * 2)) * 0.028,
          0,
        ]),
        makeRotTrack('Thorax', 0.72, 12, (p) => [
          0,
          Math.sin(p * Math.PI * 2) * 0.06,
          Math.cos(p * Math.PI * 2) * 0.05,
        ]),
        makeRotTrack('Abdomen', 0.72, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.12, 0]),
        // Alternating tripod hexapod gait
        makeRotTrack('Leg_FL', 0.72, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.34, Math.max(0, Math.cos(p * Math.PI * 2)) * 0.24]),
        makeRotTrack('Leg_MR', 0.72, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.34, -Math.max(0, Math.cos(p * Math.PI * 2)) * 0.24]),
        makeRotTrack('Leg_RL', 0.72, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.34, Math.max(0, Math.cos(p * Math.PI * 2)) * 0.24]),
        makeRotTrack('Leg_FR', 0.72, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.34, -Math.max(0, -Math.cos(p * Math.PI * 2)) * 0.24]),
        makeRotTrack('Leg_ML', 0.72, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.34, Math.max(0, -Math.cos(p * Math.PI * 2)) * 0.24]),
        makeRotTrack('Leg_RR', 0.72, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.34, -Math.max(0, -Math.cos(p * Math.PI * 2)) * 0.24]),
      ],
    },
    {
      name: 'Turn',
      tracks: [
        makeRotTrack('Thorax', 0.85, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.16, 0.08 * Math.sin(p * Math.PI * 2)]),
        makeRotTrack('Head', 0.85, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.28, 0]),
        makeRotTrack('Leg_FL', 0.85, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.28, Math.max(0, Math.sin(p * Math.PI * 2)) * 0.22]),
        makeRotTrack('Leg_FR', 0.85, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.28, -Math.max(0, -Math.sin(p * Math.PI * 2)) * 0.22]),
        makeRotTrack('Leg_RL', 0.85, 10, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.28, Math.max(0, -Math.sin(p * Math.PI * 2)) * 0.22]),
        makeRotTrack('Leg_RR', 0.85, 10, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.28, -Math.max(0, Math.sin(p * Math.PI * 2)) * 0.22]),
      ],
    },
    {
      name: 'Alert',
      tracks: [
        makeTransTrack('Thorax', [0, 0.28, 0.04], 1.1, 10, (p) => [0, 0.04 + Math.sin(p * Math.PI * 2) * 0.015, 0]),
        makeRotTrack('Thorax', 1.1, 10, () => [-0.14, 0, 0]),
        makeRotTrack('Head', 1.1, 10, (p) => [-0.12, Math.sin(p * Math.PI * 2) * 0.22, 0]),
        makeRotTrack('Spines', 1.1, 10, (p) => [0.24 + Math.sin(p * Math.PI * 4) * 0.06, 0, 0]),
        makeRotTrack('Mandible_L', 1.1, 10, (p) => [0, 0.24 + Math.sin(p * Math.PI * 4) * 0.08, 0]),
        makeRotTrack('Mandible_R', 1.1, 10, (p) => [0, -0.24 - Math.sin(p * Math.PI * 4) * 0.08, 0]),
      ],
    },
    {
      name: 'Territorial',
      tracks: [
        makeTransTrack('Thorax', [0, 0.28, 0.04], 1.0, 12, (p) => [0, 0.075 + Math.sin(p * Math.PI * 4) * 0.02, 0]),
        makeRotTrack('Thorax', 1.0, 12, (p) => [-0.26 + Math.sin(p * Math.PI * 2) * 0.05, 0, Math.sin(p * Math.PI * 6) * 0.04]),
        makeRotTrack('Spines', 1.0, 12, (p) => [0.46 + Math.sin(p * Math.PI * 8) * 0.1, 0, 0]),
        makeRotTrack('Mandible_L', 1.0, 12, (p) => [0, 0.38 + Math.sin(p * Math.PI * 6) * 0.14, 0]),
        makeRotTrack('Mandible_R', 1.0, 12, (p) => [0, -0.38 - Math.sin(p * Math.PI * 6) * 0.14, 0]),
        makeRotTrack('Leg_FL', 1.0, 12, (p) => [-0.22, 0.18, 0.32 + Math.sin(p * Math.PI * 4) * 0.12]),
        makeRotTrack('Leg_FR', 1.0, 12, (p) => [-0.22, -0.18, -0.32 - Math.sin(p * Math.PI * 4) * 0.12]),
      ],
    },
    {
      name: 'Recovery',
      tracks: [
        makeTransTrack('Thorax', [0, 0.28, 0.04], 0.9, 10, (p) => [0, (1 - p) * 0.06, 0]),
        makeRotTrack('Thorax', 0.9, 10, (p) => [-0.22 * (1 - p), 0, 0]),
        makeRotTrack('Spines', 0.9, 10, (p) => [0.42 * (1 - p), 0, 0]),
        makeRotTrack('Mandible_L', 0.9, 10, (p) => [0, 0.30 * (1 - p), 0]),
        makeRotTrack('Mandible_R', 0.9, 10, (p) => [0, -0.30 * (1 - p), 0]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'FrostCrawler',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 3. MONOLITHIC CRYSTAL GUARDIAN (Litholithus custos)
//    Heavy layered lithotrophic armor golem with amber crystal spires, internal
//    geothermal glow core, recessed crystalline head, and massive limbs.
//    13 bones | 5 PBR materials
//    Clips: Dormant, Awakening, Idle, GuardMove, DefensiveReaction, ReturnDormant
// ============================================================================

export function buildCrystalGuardianGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Pelvis', parent: 'Root', translation: [0, 0.76, 0] },
    { name: 'Torso', parent: 'Pelvis', translation: [0, 0.36, 0.04] },
    { name: 'Head', parent: 'Torso', translation: [0, 0.38, 0.28] },
    { name: 'SpireCluster_C', parent: 'Torso', translation: [0, 0.42, -0.14] },
    { name: 'SpireCluster_L', parent: 'Torso', translation: [0.46, 0.36, -0.06] },
    { name: 'SpireCluster_R', parent: 'Torso', translation: [-0.46, 0.36, -0.06] },
    { name: 'Arm_L', parent: 'Torso', translation: [0.64, 0.16, 0.08] },
    { name: 'Forearm_L', parent: 'Arm_L', translation: [0.16, -0.44, 0.12] },
    { name: 'Arm_R', parent: 'Torso', translation: [-0.64, 0.16, 0.08] },
    { name: 'Forearm_R', parent: 'Arm_R', translation: [-0.16, -0.44, 0.12] },
    { name: 'Leg_L', parent: 'Pelvis', translation: [0.36, -0.08, 0] },
    { name: 'Leg_R', parent: 'Pelvis', translation: [-0.36, -0.08, 0] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'GuardianBasaltArmor',
      baseColorFactor: [0.19, 0.24, 0.31, 1.0],
      metallicFactor: 0.22,
      roughnessFactor: 0.78,
    },
    {
      name: 'GuardianFrostPlate',
      baseColorFactor: [0.42, 0.52, 0.64, 1.0],
      metallicFactor: 0.15,
      roughnessFactor: 0.56,
    },
    {
      name: 'GuardianAmberCrystal',
      baseColorFactor: [0.96, 0.64, 0.12, 0.92],
      metallicFactor: 0.24,
      roughnessFactor: 0.16,
      emissiveFactor: [0.68, 0.36, 0.04],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'GuardianEnergyCore',
      baseColorFactor: [1.0, 0.78, 0.28, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.18,
      emissiveFactor: [0.95, 0.56, 0.08],
    },
    {
      name: 'GuardianJointStone',
      baseColorFactor: [0.12, 0.15, 0.20, 1.0],
      metallicFactor: 0.30,
      roughnessFactor: 0.85,
    },
  ];

  const buckets = materials.map(() => createBucket());
  const crystalAo = createCrystallineAo(1.0, 0.94, 0.84);

  // Heavy pelvis plinth
  const pelvisGeo = makeLatheHull(
    [
      [0.001, -0.18],
      [0.44, -0.12],
      [0.50, 0.06],
      [0.40, 0.20],
      [0.001, 0.24],
    ],
    8
  );
  addGeometryToBucket(buckets[4], pelvisGeo, matCompose([0, 0.76, 0], [0, Math.PI / 8, 0], [1.05, 1.0, 0.86]), rigidWeight(1));

  // Layered monolithic torso armor & glowing geothermal core cavity
  const coreGeo = new THREE.IcosahedronGeometry(0.36, 1);
  addGeometryToBucket(buckets[3], coreGeo, matCompose([0, 1.15, 0.08]), rigidWeight(2), crystalAo);

  const chestPlate = makeBeveledFin(
    [
      [-0.56, -0.26],
      [-0.64, 0.16],
      [-0.36, 0.40],
      [0.36, 0.40],
      [0.64, 0.16],
      [0.56, -0.26],
      [0, -0.36],
    ],
    0.58,
    0.07,
    0.06,
    2
  );
  addGeometryToBucket(buckets[0], chestPlate, matCompose([0, 1.16, 0.0]), rigidWeight(2));

  // Layered glacial shoulder mantle plates
  for (const side of [1, -1]) {
    const pauldron = makeBeveledFin(
      [
        [-0.24, -0.18],
        [-0.30, 0.12],
        [0, 0.28],
        [0.26, 0.14],
        [0.24, -0.16],
      ],
      0.46,
      0.05,
      0.04,
      2
    );
    addGeometryToBucket(
      buckets[1],
      pauldron,
      matCompose([side * 0.56, 1.34, 0.04], [0, 0, -side * 0.35]),
      rigidWeight(2)
    );
  }

  // Distinct angular recessed head with amber visor crest
  const headRock = makeLatheHull(
    [
      [0.001, -0.18],
      [0.24, -0.10],
      [0.28, 0.06],
      [0.20, 0.22],
      [0.001, 0.26],
    ],
    6
  );
  addGeometryToBucket(buckets[0], headRock, matCompose([0, 1.50, 0.34], [0.16, 0, 0], [1.05, 0.92, 1.15]), rigidWeight(3));

  const visorBar = makeBeveledFin(
    [
      [-0.18, -0.04],
      [-0.14, 0.05],
      [0.14, 0.05],
      [0.18, -0.04],
    ],
    0.10,
    0.015,
    0.015,
    1
  );
  addGeometryToBucket(buckets[3], visorBar, matCompose([0, 1.51, 0.56]), rigidWeight(3), crystalAo);

  // Towering amber crystal spire clusters (Center, Left, Right)
  const addSpireGroup = (
    base: [number, number, number],
    boneIdx: number,
    spires: Array<[number, number, number, number, number, number, number]>
  ) => {
    for (const [dx, dy, dz, r, h, rx, rz] of spires) {
      addGeometryToBucket(
        buckets[2],
        makeCrystalSpire(r, h, 5, 0.68),
        matCompose([base[0] + dx, base[1] + dy, base[2] + dz], [rx, dx * 2, rz]),
        rigidWeight(boneIdx),
        crystalAo
      );
    }
  };
  addSpireGroup([0, 1.50, -0.14], 4, [
    [0, 0, 0, 0.19, 0.78, -0.16, 0],
    [0.16, -0.08, -0.12, 0.12, 0.52, -0.28, -0.25],
    [-0.16, -0.08, -0.12, 0.12, 0.52, -0.28, 0.25],
  ]);
  addSpireGroup([0.46, 1.44, -0.06], 5, [
    [0, 0, 0, 0.15, 0.62, -0.12, -0.32],
    [0.14, -0.08, 0.08, 0.09, 0.38, 0.1, -0.50],
  ]);
  addSpireGroup([-0.46, 1.44, -0.06], 6, [
    [0, 0, 0, 0.15, 0.62, -0.12, 0.32],
    [-0.14, -0.08, 0.08, 0.09, 0.38, 0.1, 0.50],
  ]);

  // Heavy articulated arms & gauntlets
  for (const [side, armIdx, foreIdx] of [
    [1, 7, 8],
    [-1, 9, 10],
  ] as const) {
    const upperArm = makeLatheHull(
      [
        [0.001, -0.26],
        [0.18, -0.18],
        [0.21, 0.08],
        [0.16, 0.22],
        [0.001, 0.26],
      ],
      7
    );
    addGeometryToBucket(
      buckets[4],
      upperArm,
      matCompose([side * 0.72, 1.06, 0.10], [0.1, 0, -side * 0.18]),
      rigidWeight(armIdx)
    );
    const forearm = makeLatheHull(
      [
        [0.001, -0.34],
        [0.24, -0.24],
        [0.26, 0.04],
        [0.18, 0.24],
        [0.001, 0.28],
      ],
      6
    );
    addGeometryToBucket(
      buckets[0],
      forearm,
      matCompose([side * 0.82, 0.56, 0.22], [0.16, 0, -side * 0.08]),
      rigidWeight(foreIdx)
    );
    // Amber crystal knuckle ridge
    addGeometryToBucket(
      buckets[2],
      makeCrystalSpire(0.09, 0.30, 5, 0.7),
      matCompose([side * 0.94, 0.44, 0.30], [0.55, 0, -side * 0.5]),
      rigidWeight(foreIdx),
      crystalAo
    );
  }

  // Heavy monolith pillar legs anchored flush at y = 0.00
  for (const [side, legIdx] of [
    [1, 11],
    [-1, 12],
  ] as const) {
    const legGeo = makeLatheHull(
      [
        [0.001, 0.0],
        [0.28, 0.04],
        [0.26, 0.24],
        [0.22, 0.52],
        [0.24, 0.70],
        [0.001, 0.74],
      ],
      7
    );
    addGeometryToBucket(buckets[0], legGeo, matCompose([side * 0.36, 0.0, 0.0]), rigidWeight(legIdx));
    const kneeArmor = makeBeveledFin(
      [
        [-0.18, -0.10],
        [-0.14, 0.12],
        [0.14, 0.12],
        [0.18, -0.10],
      ],
      0.14,
      0.03,
      0.025,
      1
    );
    addGeometryToBucket(buckets[1], kneeArmor, matCompose([side * 0.36, 0.40, 0.22]), rigidWeight(legIdx));
  }

  // Animations: Dormant, Awakening, Idle, GuardMove, DefensiveReaction, ReturnDormant
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Dormant',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 3.2, 8, (p) => [0, -0.28 + Math.sin(p * Math.PI * 2) * 0.01, 0]),
        makeRotTrack('Torso', 3.2, 8, () => [0.28, 0, 0]),
        makeRotTrack('Head', 3.2, 8, () => [0.35, 0, 0]),
        makeRotTrack('Arm_L', 3.2, 8, () => [-0.25, 0, 0.32]),
        makeRotTrack('Arm_R', 3.2, 8, () => [-0.25, 0, -0.32]),
        makeScaleTrack('SpireCluster_C', 3.2, 8, (p) => {
          const s = 0.86 + Math.sin(p * Math.PI * 2) * 0.03;
          return [s, s, s];
        }),
      ],
    },
    {
      name: 'Awakening',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 1.5, 12, (p) => [0, -0.28 * (1 - p), 0]),
        makeRotTrack('Torso', 1.5, 12, (p) => [0.28 * (1 - p), 0, 0]),
        makeRotTrack('Head', 1.5, 12, (p) => [0.35 * (1 - p), Math.sin(p * Math.PI) * 0.15, 0]),
        makeRotTrack('Arm_L', 1.5, 12, (p) => [-0.25 * (1 - p), 0, 0.32 * (1 - p) - 0.14 * Math.sin(p * Math.PI)]),
        makeRotTrack('Arm_R', 1.5, 12, (p) => [-0.25 * (1 - p), 0, -0.32 * (1 - p) + 0.14 * Math.sin(p * Math.PI)]),
        makeScaleTrack('SpireCluster_C', 1.5, 12, (p) => {
          const s = 0.86 + p * 0.22;
          return [s, s, s];
        }),
      ],
    },
    {
      name: 'Idle',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 2.8, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.025, 0]),
        makeRotTrack('Torso', 2.8, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.03, Math.sin(p * Math.PI * 2) * 0.05, 0]),
        makeRotTrack('Head', 2.8, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('Arm_L', 2.8, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.05, 0, -0.06]),
        makeRotTrack('Arm_R', 2.8, 10, (p) => [-Math.sin(p * Math.PI * 2) * 0.05, 0, 0.06]),
      ],
    },
    {
      name: 'GuardMove',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 1.5, 12, (p) => [0, Math.abs(Math.sin(p * Math.PI * 2)) * 0.045, 0]),
        makeRotTrack('Torso', 1.5, 12, (p) => [0.06, Math.sin(p * Math.PI * 2) * 0.1, Math.cos(p * Math.PI * 2) * 0.06]),
        makeRotTrack('Leg_L', 1.5, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.28, 0, 0]),
        makeRotTrack('Leg_R', 1.5, 12, (p) => [-Math.sin(p * Math.PI * 2) * 0.28, 0, 0]),
        makeRotTrack('Arm_L', 1.5, 12, (p) => [-Math.sin(p * Math.PI * 2) * 0.24, 0, -0.08]),
        makeRotTrack('Arm_R', 1.5, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.24, 0, 0.08]),
      ],
    },
    {
      name: 'DefensiveReaction',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 1.3, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.04 + 0.04, 0]),
        makeRotTrack('Torso', 1.3, 12, (p) => [-0.14 + Math.sin(p * Math.PI * 2) * 0.06, 0, 0]),
        makeRotTrack('Arm_L', 1.3, 12, (p) => [-0.55 - Math.sin(p * Math.PI * 2) * 0.2, 0.25, -0.32]),
        makeRotTrack('Arm_R', 1.3, 12, (p) => [-0.55 - Math.sin(p * Math.PI * 2) * 0.2, -0.25, 0.32]),
        makeRotTrack('SpireCluster_L', 1.3, 12, (p) => [0, 0, -0.26 - Math.sin(p * Math.PI * 4) * 0.08]),
        makeRotTrack('SpireCluster_R', 1.3, 12, (p) => [0, 0, 0.26 + Math.sin(p * Math.PI * 4) * 0.08]),
        makeScaleTrack('SpireCluster_C', 1.3, 12, (p) => {
          const s = 1.14 + Math.sin(p * Math.PI * 4) * 0.08;
          return [s, s, s];
        }),
      ],
    },
    {
      name: 'ReturnDormant',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.76, 0], 1.4, 12, (p) => [0, -0.28 * p, 0]),
        makeRotTrack('Torso', 1.4, 12, (p) => [0.28 * p, 0, 0]),
        makeRotTrack('Head', 1.4, 12, (p) => [0.35 * p, 0, 0]),
        makeRotTrack('Arm_L', 1.4, 12, (p) => [-0.25 * p, 0, 0.32 * p]),
        makeRotTrack('Arm_R', 1.4, 12, (p) => [-0.25 * p, 0, -0.32 * p]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'CrystalGuardian',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 4. PERMAFROST BURROWER (Talpamorpha glacialis)
//    Compact armored subterranean digger with overlapping pangolin-style plates,
//    tapered sensory snout, and oversized diamond-lattice foreclaws.
//    11 bones | 5 PBR materials | Clips: Idle, BurrowMove, SurfaceEmergence, Retreat, Alert
// ============================================================================

export function buildBurrowerGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Torso', parent: 'Root', translation: [0, 0.24, 0] },
    { name: 'Head', parent: 'Torso', translation: [0, 0.0, 0.30] },
    { name: 'Snout', parent: 'Head', translation: [0, -0.02, 0.16] },
    { name: 'CarapaceMid', parent: 'Torso', translation: [0, 0.06, -0.10] },
    { name: 'Tail', parent: 'Torso', translation: [0, -0.04, -0.36] },
    { name: 'Forelimb_L', parent: 'Torso', translation: [0.24, -0.06, 0.22] },
    { name: 'Claw_L', parent: 'Forelimb_L', translation: [0.06, -0.08, 0.14] },
    { name: 'Forelimb_R', parent: 'Torso', translation: [-0.24, -0.06, 0.22] },
    { name: 'Claw_R', parent: 'Forelimb_R', translation: [-0.06, -0.08, 0.14] },
    { name: 'HindLegs', parent: 'Torso', translation: [0, -0.10, -0.22] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'BurrowerShellBronze',
      baseColorFactor: [0.46, 0.31, 0.20, 1.0],
      metallicFactor: 0.26,
      roughnessFactor: 0.54,
    },
    {
      name: 'BurrowerUnderbelly',
      baseColorFactor: [0.20, 0.16, 0.14, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.84,
    },
    {
      name: 'BurrowerFrostRim',
      baseColorFactor: [0.74, 0.82, 0.88, 1.0],
      metallicFactor: 0.12,
      roughnessFactor: 0.42,
    },
    {
      name: 'BurrowerDiamondClaw',
      baseColorFactor: [0.96, 0.72, 0.18, 1.0],
      metallicFactor: 0.56,
      roughnessFactor: 0.24,
      emissiveFactor: [0.36, 0.20, 0.02],
    },
    {
      name: 'BurrowerSensorGlow',
      baseColorFactor: [1.0, 0.80, 0.26, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.16,
      emissiveFactor: [0.85, 0.54, 0.08],
    },
  ];

  const buckets = materials.map(() => createBucket());

  // Compact oval armored underbody
  const bodyGeo = makeLatheHull(
    [
      [0.001, -0.40],
      [0.24, -0.26],
      [0.32, 0.0],
      [0.28, 0.24],
      [0.001, 0.34],
    ],
    14
  );
  addGeometryToBucket(
    buckets[1],
    bodyGeo,
    matCompose([0, 0.24, 0], [Math.PI / 2, 0, 0], [1.0, 1.05, 0.68]),
    rigidWeight(1)
  );

  // 4 Overlapping armored dorsal carapace bands (pangolin-like frost-bronze shields)
  for (let i = 0; i < 4; i++) {
    const z = 0.18 - i * 0.14;
    const scale = 1.0 - Math.abs(i - 1.3) * 0.12;
    const band = makeBeveledFin(
      [
        [-0.31 * scale, -0.02],
        [-0.25 * scale, 0.14 * scale],
        [0, 0.20 * scale],
        [0.25 * scale, 0.14 * scale],
        [0.31 * scale, -0.02],
      ],
      0.12,
      0.025,
      0.02,
      2
    );
    addGeometryToBucket(
      buckets[0],
      band,
      matCompose([0, 0.29, z], [-0.18, 0, 0]),
      rigidWeight(i === 1 || i === 2 ? 4 : 1)
    );
    // Frost rim crest along top edge
    const rim = makeBeveledFin(
      [
        [-0.14 * scale, 0],
        [0, 0.055 * scale],
        [0.14 * scale, 0],
      ],
      0.06,
      0.012,
      0.01,
      1
    );
    addGeometryToBucket(buckets[2], rim, matCompose([0, 0.45 * scale + 0.03, z - 0.02]), rigidWeight(4));
  }

  // Wedge head + armored brow shield + tapered sensory snout
  const headGeo = makeLatheHull(
    [
      [0.001, -0.10],
      [0.22, -0.02],
      [0.20, 0.12],
      [0.10, 0.24],
      [0.001, 0.28],
    ],
    10
  );
  addGeometryToBucket(
    buckets[0],
    headGeo,
    matCompose([0, 0.24, 0.34], [Math.PI / 2 - 0.14, 0, 0], [1.0, 1.0, 0.65]),
    rigidWeight(2)
  );

  // Tactile nasal drill cone
  const snoutGeo = makeCrystalSpire(0.08, 0.18, 6, 0.85);
  addGeometryToBucket(
    buckets[3],
    snoutGeo,
    matCompose([0, 0.20, 0.52], [Math.PI / 2, 0, 0]),
    rigidWeight(3)
  );

  // Warm amber optical sensors
  for (const side of [1, -1]) {
    addGeometryToBucket(
      buckets[4],
      new THREE.IcosahedronGeometry(0.034, 1),
      matCompose([side * 0.12, 0.29, 0.45]),
      rigidWeight(2)
    );
  }

  // Short wedge tail
  const tailGeo = makeTaperedTube(
    [
      [0, 0.20, -0.34],
      [0, 0.15, -0.48],
      [0, 0.09, -0.58],
    ],
    0.09,
    0.02,
    6,
    6
  );
  addGeometryToBucket(buckets[0], tailGeo, matCompose([0, 0, 0]), rigidWeight(5));

  // Oversized shovel-shaped diamond digging forelimbs & triple claws (grounded at y = 0.00)
  for (const [side, limbIdx, clawIdx] of [
    [1, 6, 7],
    [-1, 8, 9],
  ] as const) {
    const arm = makeTaperedTube(
      [
        [side * 0.22, 0.20, 0.22],
        [side * 0.32, 0.14, 0.32],
        [side * 0.28, 0.06, 0.38],
      ],
      0.065,
      0.055,
      5,
      6
    );
    addGeometryToBucket(buckets[1], arm, matCompose([0, 0, 0]), rigidWeight(limbIdx));

    // Three fanned diamond-lattice digging blades per forepaw
    for (let c = -1; c <= 1; c++) {
      const blade = makeBeveledFin(
        [
          [-0.025, 0],
          [-0.032, 0.12],
          [0, 0.24],
          [0.032, 0.12],
          [0.025, 0],
        ],
        0.026,
        0.008,
        0.006,
        1
      );
      addGeometryToBucket(
        buckets[3],
        blade,
        matCompose(
          [side * (0.28 + c * 0.055), 0.05, 0.40],
          [Math.PI / 2 + 0.18, side * 0.18 + c * 0.12, 0]
        ),
        rigidWeight(clawIdx)
      );
    }
  }

  // Stout hind bracing legs resting at y = 0.00
  for (const side of [1, -1]) {
    const hind = makeTaperedTube(
      [
        [side * 0.22, 0.18, -0.22],
        [side * 0.28, 0.10, -0.24],
        [side * 0.26, 0.0, -0.20],
      ],
      0.068,
      0.048,
      5,
      6
    );
    addGeometryToBucket(buckets[1], hind, matCompose([0, 0, 0]), rigidWeight(10));
  }

  // Animations: Idle, BurrowMove, SurfaceEmergence, Retreat, Alert
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Idle',
      tracks: [
        makeTransTrack('Torso', [0, 0.24, 0], 2.2, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.016, 0]),
        makeRotTrack('Head', 2.2, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.08, Math.sin(p * Math.PI * 2) * 0.16, 0]),
        makeRotTrack('Snout', 2.2, 10, (p) => [Math.sin(p * Math.PI * 4) * 0.08, 0, 0]),
      ],
    },
    {
      name: 'BurrowMove',
      tracks: [
        makeRotTrack('Torso', 0.45, 10, (p) => [0.36 + Math.sin(p * Math.PI * 2) * 0.06, 0, Math.sin(p * Math.PI * 2) * 0.12]),
        makeRotTrack('Forelimb_L', 0.45, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.72, 0.2, 0]),
        makeRotTrack('Forelimb_R', 0.45, 10, (p) => [-Math.sin(p * Math.PI * 2) * 0.72, -0.2, 0]),
        makeRotTrack('Claw_L', 0.45, 10, (p) => [Math.cos(p * Math.PI * 2) * 0.45, 0, 0]),
        makeRotTrack('Claw_R', 0.45, 10, (p) => [-Math.cos(p * Math.PI * 2) * 0.45, 0, 0]),
        makeRotTrack('Snout', 0.45, 10, (p) => [0, 0, p * Math.PI * 2]),
      ],
    },
    {
      name: 'SurfaceEmergence',
      tracks: [
        makeTransTrack('Torso', [0, 0.24, 0], 0.9, 10, (p) => [0, -0.14 * (1 - p) + Math.sin(p * Math.PI) * 0.05, 0]),
        makeRotTrack('Torso', 0.9, 10, (p) => [-0.28 * (1 - p), 0, Math.sin(p * Math.PI * 4) * 0.12 * (1 - p)]),
        makeRotTrack('Head', 0.9, 10, (p) => [-0.18 * Math.sin(p * Math.PI), Math.sin(p * Math.PI * 2) * 0.24, 0]),
        makeRotTrack('Forelimb_L', 0.9, 10, (p) => [Math.sin(p * Math.PI * 3) * 0.32 * (1 - p), 0, 0]),
        makeRotTrack('Forelimb_R', 0.9, 10, (p) => [-Math.sin(p * Math.PI * 3) * 0.32 * (1 - p), 0, 0]),
      ],
    },
    {
      name: 'Retreat',
      tracks: [
        makeTransTrack('Torso', [0, 0.24, 0], 0.55, 10, (p) => [0, Math.abs(Math.sin(p * Math.PI * 2)) * 0.04, 0]),
        makeRotTrack('Torso', 0.55, 10, (p) => [0.10, Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('Forelimb_L', 0.55, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.52, 0, 0]),
        makeRotTrack('Forelimb_R', 0.55, 10, (p) => [-Math.sin(p * Math.PI * 2) * 0.52, 0, 0]),
        makeRotTrack('HindLegs', 0.55, 10, (p) => [-Math.sin(p * Math.PI * 2) * 0.38, 0, 0]),
      ],
    },
    {
      name: 'Alert',
      tracks: [
        makeTransTrack('Torso', [0, 0.24, 0], 0.9, 10, (p) => [0, 0.04 + Math.sin(p * Math.PI * 2) * 0.01, 0]),
        makeRotTrack('Torso', 0.9, 10, () => [-0.16, 0, 0]),
        makeRotTrack('Head', 0.9, 10, (p) => [-0.12, Math.sin(p * Math.PI * 2) * 0.34, 0]),
        makeRotTrack('Forelimb_L', 0.9, 10, () => [-0.28, 0.15, 0]),
        makeRotTrack('Forelimb_R', 0.9, 10, () => [-0.28, -0.15, 0]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'Burrower',
    bones,
    materials,
    buckets,
    animations,
  });
}
