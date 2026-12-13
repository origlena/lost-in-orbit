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
// 5. SUBGLACIAL ECHO STALKER (Nyctoacoustes velox)
//    Lean cave-adapted blind prowler with fanned acoustic resonance crest,
//    dual sound-receptor antennae, violet bio-nodes, digitigrade legs, and tail.
//    14 bones | 5 PBR materials | Clips: Idle, CautiousMove, SoundReaction, Alert, Retreat
// ============================================================================

export function buildEchoStalkerGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Pelvis', parent: 'Root', translation: [0, 0.50, -0.22] },
    { name: 'Spine', parent: 'Pelvis', translation: [0, 0.04, 0.34] },
    { name: 'Neck', parent: 'Spine', translation: [0, 0.08, 0.30] },
    { name: 'Head', parent: 'Neck', translation: [0, 0.04, 0.18] },
    { name: 'AcousticCrest', parent: 'Head', translation: [0, 0.10, 0.02] },
    { name: 'Antenna_L', parent: 'Head', translation: [0.10, 0.08, 0.08] },
    { name: 'Antenna_R', parent: 'Head', translation: [-0.10, 0.08, 0.08] },
    { name: 'TailBase', parent: 'Pelvis', translation: [0, 0.02, -0.22] },
    { name: 'TailTip', parent: 'TailBase', translation: [0, -0.04, -0.38] },
    { name: 'Leg_FL', parent: 'Spine', translation: [0.18, -0.06, 0.16] },
    { name: 'Leg_FR', parent: 'Spine', translation: [-0.18, -0.06, 0.16] },
    { name: 'Leg_RL', parent: 'Pelvis', translation: [0.19, -0.04, -0.04] },
    { name: 'Leg_RR', parent: 'Pelvis', translation: [-0.19, -0.04, -0.04] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'StalkerObsidianHide',
      baseColorFactor: [0.10, 0.11, 0.18, 1.0],
      metallicFactor: 0.18,
      roughnessFactor: 0.62,
    },
    {
      name: 'StalkerChitinRibs',
      baseColorFactor: [0.20, 0.18, 0.34, 1.0],
      metallicFactor: 0.32,
      roughnessFactor: 0.40,
    },
    {
      name: 'StalkerCrestViolet',
      baseColorFactor: [0.66, 0.32, 0.96, 1.0],
      metallicFactor: 0.16,
      roughnessFactor: 0.24,
      emissiveFactor: [0.48, 0.14, 0.86],
      doubleSided: true,
    },
    {
      name: 'StalkerBioVein',
      baseColorFactor: [0.80, 0.45, 1.0, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.16,
      emissiveFactor: [0.68, 0.24, 0.98],
    },
    {
      name: 'StalkerClaw',
      baseColorFactor: [0.74, 0.78, 0.88, 1.0],
      metallicFactor: 0.38,
      roughnessFactor: 0.28,
    },
  ];

  const buckets = materials.map(() => createBucket());

  // Lean sculpted feline-arachnid pelvis & crouched ribcage
  const pelvisGeo = makeLatheHull(
    [
      [0.001, -0.26],
      [0.16, -0.14],
      [0.19, 0.04],
      [0.15, 0.22],
      [0.001, 0.28],
    ],
    12
  );
  addGeometryToBucket(
    buckets[0],
    pelvisGeo,
    matCompose([0, 0.50, -0.22], [Math.PI / 2, 0, 0], [0.9, 1.0, 0.78]),
    rigidWeight(1)
  );

  const chestGeo = makeLatheHull(
    [
      [0.001, -0.26],
      [0.15, -0.14],
      [0.23, 0.06],
      [0.21, 0.22],
      [0.001, 0.30],
    ],
    12
  );
  addGeometryToBucket(
    buckets[0],
    chestGeo,
    matCompose([0, 0.55, 0.16], [Math.PI / 2 - 0.1, 0, 0], [0.95, 1.05, 0.82]),
    axisBlendWeight(1, -0.10, 2, 0.14, 'z')
  );

  // Dorsal chitinous rib arches + violet bio-nodes along spine
  for (let i = 0; i < 4; i++) {
    const z = 0.24 - i * 0.14;
    const rib = makeBeveledFin(
      [
        [-0.18, -0.02],
        [-0.14, 0.07],
        [0, 0.10],
        [0.14, 0.07],
        [0.18, -0.02],
      ],
      0.055,
      0.015,
      0.012,
      1
    );
    addGeometryToBucket(buckets[1], rib, matCompose([0, 0.62 - i * 0.02, z], [-0.15, 0, 0]), rigidWeight(i < 2 ? 2 : 1));
    addGeometryToBucket(
      buckets[3],
      new THREE.IcosahedronGeometry(0.028, 1),
      matCompose([0, 0.69 - i * 0.02, z]),
      rigidWeight(i < 2 ? 2 : 1)
    );
  }

  // Slender neck & blind skull
  const neckGeo = makeTaperedTube(
    [
      [0, 0.56, 0.34],
      [0, 0.62, 0.48],
      [0, 0.65, 0.60],
    ],
    0.11,
    0.085,
    6,
    8
  );
  addGeometryToBucket(buckets[0], neckGeo, matCompose([0, 0, 0]), rigidWeight(3));

  const skullGeo = makeLatheHull(
    [
      [0.001, -0.14],
      [0.14, -0.04],
      [0.15, 0.08],
      [0.08, 0.24],
      [0.001, 0.30],
    ],
    10
  );
  addGeometryToBucket(
    buckets[1],
    skullGeo,
    matCompose([0, 0.65, 0.68], [Math.PI / 2 + 0.14, 0, 0], [0.95, 1.0, 0.72]),
    rigidWeight(4)
  );

  // Parabolic acoustic echolocation crest fan (5 radiating violet resonance blades)
  for (let i = -2; i <= 2; i++) {
    const fin = makeBeveledFin(
      [
        [-0.025, 0],
        [-0.045, 0.16],
        [0, 0.28 - Math.abs(i) * 0.03],
        [0.045, 0.16],
        [0.025, 0],
      ],
      0.022,
      0.008,
      0.006,
      1
    );
    addGeometryToBucket(
      buckets[2],
      fin,
      matCompose([i * 0.055, 0.72, 0.64], [-0.36, 0, -i * 0.34]),
      rigidWeight(5),
      createCrystallineAo(0.95, 0.85, 1.0)
    );
  }
  // Resonator core pearl at crest center
  addGeometryToBucket(buckets[3], new THREE.IcosahedronGeometry(0.058, 1), matCompose([0, 0.72, 0.70]), rigidWeight(5));

  // Dual sound-receptor sensory antennae
  for (const [side, antIdx] of [
    [1, 6],
    [-1, 7],
  ] as const) {
    const ant = makeTaperedTube(
      [
        [side * 0.10, 0.69, 0.70],
        [side * 0.22, 0.78, 0.62],
        [side * 0.30, 0.84, 0.48],
      ],
      0.018,
      0.006,
      6,
      5
    );
    addGeometryToBucket(buckets[2], ant, matCompose([0, 0, 0]), rigidWeight(antIdx));
    addGeometryToBucket(buckets[3], new THREE.IcosahedronGeometry(0.024, 1), matCompose([side * 0.30, 0.84, 0.48]), rigidWeight(antIdx));
  }

  // Whip-like counter-balance tail
  const tailUpper = makeTaperedTube(
    [
      [0, 0.51, -0.44],
      [0, 0.48, -0.66],
      [0, 0.44, -0.84],
    ],
    0.075,
    0.036,
    6,
    6
  );
  addGeometryToBucket(buckets[0], tailUpper, matCompose([0, 0, 0]), rigidWeight(8));
  const tailLower = makeTaperedTube(
    [
      [0, 0.44, -0.84],
      [0, 0.38, -1.04],
      [0, 0.42, -1.24],
    ],
    0.036,
    0.012,
    6,
    6
  );
  addGeometryToBucket(buckets[1], tailLower, matCompose([0, 0, 0]), rigidWeight(9));

  // 4 Digitigrade stalking legs anchored cleanly at y = 0.00
  const addStalkerLeg = (
    hip: [number, number, number],
    knee: [number, number, number],
    ankle: [number, number, number],
    paw: [number, number, number],
    boneIdx: number
  ) => {
    const limb = makeTaperedTube([hip, knee, ankle, paw], 0.056, 0.024, 9, 6);
    addGeometryToBucket(buckets[0], limb, matCompose([0, 0, 0]), rigidWeight(boneIdx));
    // Twin bone-ice claws touching ground y = 0.00
    for (const c of [-0.025, 0.025]) {
      const claw = makeCrystalSpire(0.016, 0.085, 4, 0.8);
      addGeometryToBucket(
        buckets[4],
        claw,
        matCompose([paw[0] + c, 0.02, paw[2] + 0.02], [Math.PI / 2 + 0.2, 0, 0]),
        rigidWeight(boneIdx)
      );
    }
  };
  addStalkerLeg([0.18, 0.48, 0.28], [0.24, 0.30, 0.22], [0.21, 0.14, 0.32], [0.20, 0.0, 0.34], 10);
  addStalkerLeg([-0.18, 0.48, 0.28], [-0.24, 0.30, 0.22], [-0.21, 0.14, 0.32], [-0.20, 0.0, 0.34], 11);
  addStalkerLeg([0.19, 0.48, -0.26], [0.26, 0.32, -0.18], [0.22, 0.16, -0.34], [0.21, 0.0, -0.28], 12);
  addStalkerLeg([-0.19, 0.48, -0.26], [-0.26, 0.32, -0.18], [-0.22, 0.16, -0.34], [-0.21, 0.0, -0.28], 13);

  // Animations: Idle, CautiousMove, SoundReaction, Alert, Retreat
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Idle',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.50, -0.22], 2.6, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.02, 0]),
        makeRotTrack('Head', 2.6, 10, (p) => [Math.sin(p * Math.PI * 2) * 0.06, Math.sin(p * Math.PI * 2) * 0.22, Math.cos(p * Math.PI * 2) * 0.08]),
        makeRotTrack('Antenna_L', 2.6, 10, (p) => [0, Math.sin(p * Math.PI * 4) * 0.16, 0]),
        makeRotTrack('Antenna_R', 2.6, 10, (p) => [0, -Math.sin(p * Math.PI * 4) * 0.16, 0]),
        makeRotTrack('TailBase', 2.6, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.24, 0]),
        makeRotTrack('TailTip', 2.6, 10, (p) => [0, Math.cos(p * Math.PI * 2) * 0.32, 0]),
      ],
    },
    {
      name: 'CautiousMove',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.50, -0.22], 0.95, 12, (p) => [0, -0.05 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.03, 0]),
        makeRotTrack('Spine', 0.95, 12, (p) => [0.08, Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('Head', 0.95, 12, (p) => [-0.06, -Math.sin(p * Math.PI * 2) * 0.14, 0]),
        makeRotTrack('Leg_FL', 0.95, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.42, 0, 0]),
        makeRotTrack('Leg_RR', 0.95, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.42, 0, 0]),
        makeRotTrack('Leg_FR', 0.95, 12, (p) => [-Math.sin(p * Math.PI * 2) * 0.42, 0, 0]),
        makeRotTrack('Leg_RL', 0.95, 12, (p) => [-Math.sin(p * Math.PI * 2) * 0.42, 0, 0]),
        makeRotTrack('TailBase', 0.95, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.25, 0]),
      ],
    },
    {
      name: 'SoundReaction',
      tracks: [
        makeRotTrack('Head', 1.0, 12, (p) => [-0.14, Math.sin(p * Math.PI * 2) * 0.38, Math.sin(p * Math.PI * 2) * 0.18]),
        makeScaleTrack('AcousticCrest', 1.0, 12, (p) => {
          const flare = 1.0 + Math.sin(p * Math.PI * 2) * 0.24;
          return [flare, flare, 1.0];
        }),
        makeRotTrack('Antenna_L', 1.0, 12, (p) => [-0.22, 0.26 * Math.sin(p * Math.PI * 4), 0.18]),
        makeRotTrack('Antenna_R', 1.0, 12, (p) => [-0.22, -0.26 * Math.sin(p * Math.PI * 4), -0.18]),
        makeTransTrack('Pelvis', [0, 0.50, -0.22], 1.0, 10, (p) => [0, -0.06 * Math.sin(p * Math.PI), 0]),
      ],
    },
    {
      name: 'Alert',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.50, -0.22], 1.1, 10, (p) => [0, -0.09 + Math.sin(p * Math.PI * 2) * 0.015, 0]),
        makeRotTrack('Spine', 1.1, 10, () => [-0.12, 0, 0]),
        makeRotTrack('Head', 1.1, 10, (p) => [-0.16, Math.sin(p * Math.PI * 4) * 0.12, 0]),
        makeScaleTrack('AcousticCrest', 1.1, 10, (p) => {
          const s = 1.24 + Math.sin(p * Math.PI * 4) * 0.08;
          return [s, s, 1.0];
        }),
        makeRotTrack('TailBase', 1.1, 10, (p) => [0.35, Math.sin(p * Math.PI * 6) * 0.32, 0]),
      ],
    },
    {
      name: 'Retreat',
      tracks: [
        makeTransTrack('Pelvis', [0, 0.50, -0.22], 0.55, 12, (p) => [0, -0.04 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.08, 0]),
        makeRotTrack('Spine', 0.55, 12, (p) => [0.14 + Math.sin(p * Math.PI * 2) * 0.12, 0, 0]),
        makeRotTrack('Head', 0.55, 12, () => [0.24, 0, 0]),
        makeRotTrack('Leg_FL', 0.55, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.65, 0, 0]),
        makeRotTrack('Leg_FR', 0.55, 12, (p) => [Math.sin(p * Math.PI * 2 + 0.5) * 0.65, 0, 0]),
        makeRotTrack('Leg_RL', 0.55, 12, (p) => [-Math.sin(p * Math.PI * 2) * 0.65, 0, 0]),
        makeRotTrack('Leg_RR', 0.55, 12, (p) => [-Math.sin(p * Math.PI * 2 + 0.5) * 0.65, 0, 0]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'EchoStalker',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 6. ATMOSPHERIC AETHER DRIFTER (Aetheromedusa borealis)
//    Graceful buoyant medusa with ribbed translucent emerald bell, harmonic core,
//    scalloped translucent mantle skirt, and 6 undulating trailing filaments.
//    12 bones | 4 PBR materials | Clips: FloatingIdle, Glide, GentleTurn, LightPulse
// ============================================================================

export function buildAetherDrifterGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'BellCore', parent: 'Root', translation: [0, 0.34, 0] },
    { name: 'BellRim', parent: 'BellCore', translation: [0, -0.14, 0] },
    { name: 'MantleSkirt', parent: 'BellRim', translation: [0, -0.10, 0] },
    { name: 'CoreOrb', parent: 'BellCore', translation: [0, -0.02, 0] },
    { name: 'CrownFin', parent: 'BellCore', translation: [0, 0.28, 0] },
    { name: 'Tentacle_1', parent: 'MantleSkirt', translation: [0.36, -0.04, 0.0] },
    { name: 'Tentacle_2', parent: 'MantleSkirt', translation: [0.18, -0.04, 0.31] },
    { name: 'Tentacle_3', parent: 'MantleSkirt', translation: [-0.18, -0.04, 0.31] },
    { name: 'Tentacle_4', parent: 'MantleSkirt', translation: [-0.36, -0.04, 0.0] },
    { name: 'Tentacle_5', parent: 'MantleSkirt', translation: [-0.18, -0.04, -0.31] },
    { name: 'Tentacle_6', parent: 'MantleSkirt', translation: [0.18, -0.04, -0.31] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'DrifterMembrane',
      baseColorFactor: [0.24, 0.86, 0.68, 0.68],
      metallicFactor: 0.06,
      roughnessFactor: 0.14,
      emissiveFactor: [0.06, 0.36, 0.28],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'DrifterInnerBell',
      baseColorFactor: [0.48, 0.96, 0.82, 0.80],
      metallicFactor: 0.08,
      roughnessFactor: 0.22,
      emissiveFactor: [0.10, 0.44, 0.36],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'DrifterHarmonicCore',
      baseColorFactor: [0.58, 1.0, 0.86, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.12,
      emissiveFactor: [0.26, 0.95, 0.72],
    },
    {
      name: 'DrifterFilament',
      baseColorFactor: [0.42, 0.92, 0.78, 0.76],
      metallicFactor: 0.10,
      roughnessFactor: 0.20,
      emissiveFactor: [0.14, 0.56, 0.44],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
  ];

  const buckets = materials.map(() => createBucket());
  const ao = createCrystallineAo(0.9, 1.0, 0.96);

  // Sculpted outer umbrella bell dome
  const outerBell = makeLatheHull(
    [
      [0.001, 0.44],
      [0.24, 0.40],
      [0.48, 0.28],
      [0.64, 0.10],
      [0.66, -0.04],
      [0.54, -0.10],
    ],
    18
  );
  addGeometryToBucket(
    buckets[0],
    outerBell,
    matCompose([0, 0.28, 0]),
    axisBlendWeight(2, 0.18, 1, 0.55, 'y'),
    ao
  );

  // Scalloped luminous inner umbrella & undulating veil skirt
  const innerSkirt = makeLatheHull(
    [
      [0.46, 0.08],
      [0.52, -0.08],
      [0.40, -0.24],
      [0.32, -0.34],
    ],
    16
  );
  addGeometryToBucket(buckets[1], innerSkirt, matCompose([0, 0.22, 0]), rigidWeight(3), ao);

  // Central bioluminescent harmonic nucleus
  const orb = new THREE.IcosahedronGeometry(0.20, 2);
  addGeometryToBucket(buckets[2], orb, matCompose([0, 0.34, 0], [0, 0, 0], [1.0, 1.15, 1.0]), rigidWeight(4), ao);

  // Delicate luminous crown crest ribs along dome exterior
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = makeTaperedTube(
      [
        [0, 0.72, 0],
        [Math.cos(a) * 0.38, 0.58, Math.sin(a) * 0.38],
        [Math.cos(a) * 0.64, 0.24, Math.sin(a) * 0.64],
      ],
      0.022,
      0.012,
      6,
      5
    );
    addGeometryToBucket(buckets[2], rib, matCompose([0, 0, 0]), rigidWeight(5), ao);
  }

  // 6 Undulating graceful trailing bioluminescent filaments
  const tentacleCoords: Array<[number, number, number]> = [
    [0.36, 0.06, 0.0],
    [0.18, 0.06, 0.31],
    [-0.18, 0.06, 0.31],
    [-0.36, 0.06, 0.0],
    [-0.18, 0.06, -0.31],
    [0.18, 0.06, -0.31],
  ];
  tentacleCoords.forEach(([tx, ty, tz], idx) => {
    const boneIdx = 6 + idx;
    const waveDir = idx % 2 === 0 ? 1 : -1;
    const filament = makeTaperedTube(
      [
        [tx, ty, tz],
        [tx * 1.06, ty - 0.36, tz * 1.06 + waveDir * 0.06],
        [tx * 0.88 + waveDir * 0.06, ty - 0.74, tz * 0.88],
        [tx * 0.72, ty - 1.12, tz * 0.72 - waveDir * 0.05],
      ],
      0.032,
      0.008,
      9,
      5
    );
    addGeometryToBucket(buckets[3], filament, matCompose([0, 0, 0]), rigidWeight(boneIdx), ao);
    // Luminous lantern bead near tip
    addGeometryToBucket(
      buckets[2],
      new THREE.IcosahedronGeometry(0.032, 1),
      matCompose([tx * 0.72, ty - 1.12, tz * 0.72 - waveDir * 0.05]),
      rigidWeight(boneIdx),
      ao
    );
  });

  // Animations: FloatingIdle, Glide, GentleTurn, LightPulse
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'FloatingIdle',
      tracks: [
        makeTransTrack('BellCore', [0, 0.34, 0], 3.0, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.08, 0]),
        makeScaleTrack('BellRim', 3.0, 12, (p) => {
          const pulse = 1 + Math.sin(p * Math.PI * 2) * 0.09;
          return [pulse, 1 - Math.sin(p * Math.PI * 2) * 0.05, pulse];
        }),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          makeRotTrack(`Tentacle_${i + 1}`, 3.0, 12, (p) => [
            Math.sin(p * Math.PI * 2 + i * 1.05) * 0.18,
            0,
            Math.cos(p * Math.PI * 2 + i * 1.05) * 0.18,
          ])
        ),
      ],
    },
    {
      name: 'Glide',
      tracks: [
        makeRotTrack('BellCore', 2.2, 12, (p) => [0.22 + Math.sin(p * Math.PI * 2) * 0.05, 0, 0]),
        makeScaleTrack('BellRim', 2.2, 12, (p) => {
          const pulse = 1 + Math.sin(p * Math.PI * 2) * 0.14;
          return [pulse, 1 - Math.sin(p * Math.PI * 2) * 0.08, pulse];
        }),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          makeRotTrack(`Tentacle_${i + 1}`, 2.2, 12, (p) => [
            -0.34 + Math.sin(p * Math.PI * 2 + i) * 0.22,
            0,
            Math.cos(p * Math.PI * 2 + i) * 0.12,
          ])
        ),
      ],
    },
    {
      name: 'GentleTurn',
      tracks: [
        makeRotTrack('BellCore', 2.0, 12, (p) => [
          0.14,
          Math.sin(p * Math.PI * 2) * 0.18,
          Math.sin(p * Math.PI * 2) * 0.24,
        ]),
        makeRotTrack('MantleSkirt', 2.0, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2) * 0.28]),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          makeRotTrack(`Tentacle_${i + 1}`, 2.0, 10, (p) => [
            -0.18,
            0,
            -Math.sin(p * Math.PI * 2) * 0.30 + Math.cos(p * Math.PI * 2 + i) * 0.12,
          ])
        ),
      ],
    },
    {
      name: 'LightPulse',
      tracks: [
        makeScaleTrack('CoreOrb', 1.5, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI) * 0.42;
          return [s, s, s];
        }),
        makeScaleTrack('BellRim', 1.5, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI * 2) * 0.16;
          return [s, 1.0, s];
        }),
        makeRotTrack('CrownFin', 1.5, 12, (p) => [0, p * Math.PI * 0.66, 0]),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          makeRotTrack(`Tentacle_${i + 1}`, 1.5, 10, (p) => [
            Math.sin(p * Math.PI * 2 + i) * 0.26,
            0,
            Math.cos(p * Math.PI * 2 + i) * 0.26,
          ])
        ),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'AetherDrifter',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 7. HIGH-ALTITUDE SKY RAY (Voliptera titanis)
//    Streamlined manta-like aerial glider with sweeping multi-joint wings,
//    translucent wing membranes, dorsal bio-ridge, and long trailing whip-tail.
//    12 bones | 5 PBR materials | Clips: Glide, WingMovement, Turn, Hover, GentleDescent
// ============================================================================

export function buildSkyRayGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Body', parent: 'Root', translation: [0, 0, 0] },
    { name: 'Head', parent: 'Body', translation: [0, 0.02, 0.62] },
    { name: 'WingInner_L', parent: 'Body', translation: [0.32, 0.0, 0.06] },
    { name: 'WingMid_L', parent: 'WingInner_L', translation: [0.68, 0.0, -0.06] },
    { name: 'WingTip_L', parent: 'WingMid_L', translation: [0.58, 0.02, -0.14] },
    { name: 'WingInner_R', parent: 'Body', translation: [-0.32, 0.0, 0.06] },
    { name: 'WingMid_R', parent: 'WingInner_R', translation: [-0.68, 0.0, -0.06] },
    { name: 'WingTip_R', parent: 'WingMid_R', translation: [-0.58, 0.02, -0.14] },
    { name: 'TailBase', parent: 'Body', translation: [0, -0.01, -0.68] },
    { name: 'TailMid', parent: 'TailBase', translation: [0, -0.02, -0.64] },
    { name: 'TailTip', parent: 'TailMid', translation: [0, -0.02, -0.60] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'SkyRayDorsalHide',
      baseColorFactor: [0.06, 0.34, 0.58, 1.0],
      metallicFactor: 0.20,
      roughnessFactor: 0.34,
    },
    {
      name: 'SkyRayVentralIce',
      baseColorFactor: [0.76, 0.88, 0.96, 1.0],
      metallicFactor: 0.08,
      roughnessFactor: 0.44,
    },
    {
      name: 'SkyRayWingMembrane',
      baseColorFactor: [0.16, 0.62, 0.90, 0.78],
      metallicFactor: 0.12,
      roughnessFactor: 0.22,
      emissiveFactor: [0.05, 0.26, 0.46],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'SkyRayBioRidge',
      baseColorFactor: [0.36, 0.86, 1.0, 1.0],
      metallicFactor: 0.10,
      roughnessFactor: 0.16,
      emissiveFactor: [0.18, 0.74, 1.0],
    },
    {
      name: 'SkyRayEyeGlow',
      baseColorFactor: [0.68, 0.96, 1.0, 1.0],
      metallicFactor: 0.05,
      roughnessFactor: 0.12,
      emissiveFactor: [0.40, 0.90, 1.0],
    },
  ];

  const buckets = materials.map(() => createBucket());

  // Streamlined hydrofoil fuselage (facing +Z)
  const fuselage = makeLatheHull(
    [
      [0.001, -0.80],
      [0.18, -0.52],
      [0.34, -0.10],
      [0.36, 0.26],
      [0.24, 0.58],
      [0.001, 0.86],
    ],
    14
  );
  addGeometryToBucket(
    buckets[0],
    fuselage,
    matCompose([0, 0.03, 0], [Math.PI / 2, 0, 0], [1.1, 1.0, 0.38]),
    rigidWeight(1)
  );

  // Pale ventral belly foil
  const belly = makeLatheHull(
    [
      [0.001, -0.66],
      [0.26, -0.12],
      [0.28, 0.24],
      [0.001, 0.64],
    ],
    12
  );
  addGeometryToBucket(
    buckets[1],
    belly,
    matCompose([0, -0.05, 0.02], [Math.PI / 2, 0, 0], [0.95, 1.0, 0.26]),
    rigidWeight(1)
  );

  // Swept cephalic head-fins + luminous eyes
  for (const side of [1, -1]) {
    const horn = makeTaperedTube(
      [
        [side * 0.18, 0.01, 0.62],
        [side * 0.28, 0.01, 0.86],
        [side * 0.19, 0.02, 1.06],
      ],
      0.045,
      0.012,
      6,
      5
    );
    addGeometryToBucket(buckets[0], horn, matCompose([0, 0, 0]), rigidWeight(2));
    addGeometryToBucket(buckets[4], new THREE.IcosahedronGeometry(0.036, 1), matCompose([side * 0.22, 0.06, 0.66]), rigidWeight(2));
  }

  // Bioluminescent dorsal navigation ridge
  const ridge = makeTaperedTube(
    [
      [0, 0.14, 0.58],
      [0, 0.17, 0.10],
      [0, 0.14, -0.44],
      [0, 0.06, -0.78],
    ],
    0.022,
    0.014,
    8,
    5
  );
  addGeometryToBucket(buckets[3], ridge, matCompose([0, 0, 0]), rigidWeight(1));

  // Swept broad articulated manta wings (Inner + Mid + Outer translucent wingtip)
  for (const [side, inIdx, midIdx, tipIdx] of [
    [1, 3, 4, 5],
    [-1, 6, 7, 8],
  ] as const) {
    // Primary muscular inner/mid wing
    const wingSolid = makeBeveledFin(
      [
        [0, 0.48],
        [side * 0.72, 0.24],
        [side * 1.48, -0.14],
        [side * 1.12, -0.58],
        [side * 0.44, -0.52],
        [0, -0.56],
      ],
      0.075,
      0.025,
      0.02,
      2
    );
    const wingWeight = (wx: number, _wy: number, _wz: number) => {
      const ax = Math.abs(wx);
      if (ax < 0.78) {
        return axisBlendWeight(inIdx, 0.25, midIdx, 0.85, 'x')(ax, 0, 0);
      }
      return axisBlendWeight(midIdx, 0.85, tipIdx, 1.45, 'x')(ax, 0, 0);
    };
    addGeometryToBucket(
      buckets[0],
      wingSolid,
      matCompose([side * 0.24, 0.0, 0.0], [Math.PI / 2, 0, 0]),
      wingWeight
    );

    // Translucent swept trailing wingtip membrane
    const wingTipMembrane = makeBeveledFin(
      [
        [side * 0.78, -0.46],
        [side * 1.45, -0.10],
        [side * 1.88, -0.34],
        [side * 1.38, -0.78],
      ],
      0.024,
      0.008,
      0.006,
      1
    );
    addGeometryToBucket(
      buckets[2],
      wingTipMembrane,
      matCompose([side * 0.24, -0.01, 0.0], [Math.PI / 2, 0, 0]),
      rigidWeight(tipIdx),
      createCrystallineAo(0.9, 0.97, 1.0)
    );

    // Glowing wingtip leading-edge beacon stripe
    const beacon = makeTaperedTube(
      [
        [side * 0.56, 0.05, 0.34],
        [side * 1.18, 0.05, 0.08],
        [side * 1.72, 0.04, -0.18],
      ],
      0.020,
      0.010,
      7,
      5
    );
    addGeometryToBucket(buckets[3], beacon, matCompose([0, 0, 0]), wingWeight);
  }

  // Long articulated whip tail + trailing lateral filaments
  const tail1 = makeTaperedTube(
    [
      [0, 0.0, -0.68],
      [0, -0.01, -1.02],
      [0, -0.02, -1.32],
    ],
    0.052,
    0.028,
    6,
    6
  );
  addGeometryToBucket(buckets[0], tail1, matCompose([0, 0, 0]), rigidWeight(9));

  const tail2 = makeTaperedTube(
    [
      [0, -0.02, -1.32],
      [0, -0.03, -1.64],
      [0, -0.04, -1.94],
    ],
    0.028,
    0.014,
    6,
    5
  );
  addGeometryToBucket(buckets[0], tail2, matCompose([0, 0, 0]), rigidWeight(10));

  const tail3 = makeTaperedTube(
    [
      [0, -0.04, -1.94],
      [0, -0.04, -2.26],
      [0, -0.03, -2.56],
    ],
    0.016,
    0.005,
    6,
    5
  );
  addGeometryToBucket(buckets[3], tail3, matCompose([0, 0, 0]), rigidWeight(11));

  // Animations: Glide, WingMovement, Turn, Hover, GentleDescent
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Glide',
      tracks: [
        makeRotTrack('WingInner_L', 2.4, 12, (p) => [0, 0, 0.06 + Math.sin(p * Math.PI * 2) * 0.12]),
        makeRotTrack('WingMid_L', 2.4, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 0.5) * 0.14]),
        makeRotTrack('WingTip_L', 2.4, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 1.0) * 0.18]),
        makeRotTrack('WingInner_R', 2.4, 12, (p) => [0, 0, -0.06 - Math.sin(p * Math.PI * 2) * 0.12]),
        makeRotTrack('WingMid_R', 2.4, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 0.5) * 0.14]),
        makeRotTrack('WingTip_R', 2.4, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 1.0) * 0.18]),
        makeRotTrack('TailBase', 2.4, 12, (p) => [Math.sin(p * Math.PI * 2) * 0.06, Math.cos(p * Math.PI * 2) * 0.10, 0]),
        makeRotTrack('TailTip', 2.4, 12, (p) => [Math.sin(p * Math.PI * 2 - 0.8) * 0.12, Math.cos(p * Math.PI * 2 - 0.8) * 0.16, 0]),
      ],
    },
    {
      name: 'WingMovement',
      tracks: [
        makeTransTrack('Body', [0, 0, 0], 1.4, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.08, 0]),
        makeRotTrack('WingInner_L', 1.4, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2) * 0.36]),
        makeRotTrack('WingMid_L', 1.4, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 0.65) * 0.42]),
        makeRotTrack('WingTip_L', 1.4, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 1.2) * 0.48]),
        makeRotTrack('WingInner_R', 1.4, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2) * 0.36]),
        makeRotTrack('WingMid_R', 1.4, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 0.65) * 0.42]),
        makeRotTrack('WingTip_R', 1.4, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 1.2) * 0.48]),
        makeRotTrack('TailMid', 1.4, 12, (p) => [Math.sin(p * Math.PI * 2 - 0.7) * 0.18, 0, 0]),
      ],
    },
    {
      name: 'Turn',
      tracks: [
        makeRotTrack('Body', 1.8, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2) * 0.34]),
        makeRotTrack('WingInner_L', 1.8, 12, (p) => [0, 0, 0.16 + Math.sin(p * Math.PI * 2) * 0.16]),
        makeRotTrack('WingInner_R', 1.8, 12, (p) => [0, 0, -0.16 - Math.sin(p * Math.PI * 2) * 0.16]),
        makeRotTrack('TailBase', 1.8, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.24, 0]),
        makeRotTrack('TailMid', 1.8, 12, (p) => [0, -Math.sin(p * Math.PI * 2) * 0.30, 0]),
      ],
    },
    {
      name: 'Hover',
      tracks: [
        makeRotTrack('Body', 1.6, 12, (p) => [-0.14 + Math.sin(p * Math.PI * 2) * 0.05, 0, 0]),
        makeRotTrack('WingInner_L', 1.6, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2) * 0.28]),
        makeRotTrack('WingMid_L', 1.6, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 0.5) * 0.30]),
        makeRotTrack('WingInner_R', 1.6, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2) * 0.28]),
        makeRotTrack('WingMid_R', 1.6, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 0.5) * 0.30]),
      ],
    },
    {
      name: 'GentleDescent',
      tracks: [
        makeRotTrack('Body', 2.0, 12, (p) => [0.18 + Math.sin(p * Math.PI * 2) * 0.04, 0, 0]),
        makeRotTrack('WingInner_L', 2.0, 12, (p) => [0, 0, 0.22 + Math.sin(p * Math.PI * 2) * 0.08]),
        makeRotTrack('WingInner_R', 2.0, 12, (p) => [0, 0, -0.22 - Math.sin(p * Math.PI * 2) * 0.08]),
        makeRotTrack('TailBase', 2.0, 12, () => [-0.14, 0, 0]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'SkyRay',
    bones,
    materials,
    buckets,
    animations,
  });
}

// ============================================================================
// 8. THE SUBGLACIAL ANCIENT (Aethelgardia primus)
//    Colossal mythic subglacial leviathan combining ancient armored organic plates,
//    glowing deep geothermal core veins, towering translucent glacial crystal spires,
//    sweeping pectoral glider fins, and undulating segmented tail fluke.
//    14 bones | 5 PBR materials
//    Clips: Dormant, SubtleIdle, Awakening, SlowMovement, StoryReaction
// ============================================================================

export function buildTheAncientGlb(): ArrayBuffer {
  const bones: GlbBoneSpec[] = [
    { name: 'Root', parent: null, translation: [0, 0, 0] },
    { name: 'Segment1', parent: 'Root', translation: [0, 0, 0.6] },
    { name: 'Head', parent: 'Segment1', translation: [0, 0.15, 2.2] },
    { name: 'CrownCrest', parent: 'Head', translation: [0, 0.95, -0.1] },
    { name: 'AbyssalCore', parent: 'Segment1', translation: [0, 0.0, 0.2] },
    { name: 'DorsalSpires', parent: 'Segment1', translation: [0, 1.35, -0.2] },
    { name: 'PectoralInner_L', parent: 'Segment1', translation: [1.35, -0.15, 0.4] },
    { name: 'PectoralOuter_L', parent: 'PectoralInner_L', translation: [1.9, 0.0, -0.4] },
    { name: 'PectoralInner_R', parent: 'Segment1', translation: [-1.35, -0.15, 0.4] },
    { name: 'PectoralOuter_R', parent: 'PectoralInner_R', translation: [-1.9, 0.0, -0.4] },
    { name: 'Segment2', parent: 'Segment1', translation: [0, 0, -2.3] },
    { name: 'Segment3', parent: 'Segment2', translation: [0, 0, -2.2] },
    { name: 'Segment4', parent: 'Segment3', translation: [0, 0, -2.0] },
    { name: 'TailFluke', parent: 'Segment4', translation: [0, 0, -1.8] },
  ];

  const materials: GlbMaterialDef[] = [
    {
      name: 'AncientCarapace',
      baseColorFactor: [0.09, 0.24, 0.38, 1.0],
      metallicFactor: 0.30,
      roughnessFactor: 0.48,
    },
    {
      name: 'AncientOrganicHide',
      baseColorFactor: [0.06, 0.14, 0.24, 1.0],
      metallicFactor: 0.12,
      roughnessFactor: 0.68,
    },
    {
      name: 'AncientGlacialCrystal',
      baseColorFactor: [0.36, 0.84, 1.0, 0.84],
      metallicFactor: 0.20,
      roughnessFactor: 0.14,
      emissiveFactor: [0.12, 0.56, 0.90],
      alphaMode: 'BLEND',
      doubleSided: true,
    },
    {
      name: 'AncientCorePulse',
      baseColorFactor: [0.46, 0.92, 1.0, 1.0],
      metallicFactor: 0.06,
      roughnessFactor: 0.14,
      emissiveFactor: [0.22, 0.84, 1.0],
    },
    {
      name: 'AncientGoldTrim',
      baseColorFactor: [0.76, 0.64, 0.42, 1.0],
      metallicFactor: 0.52,
      roughnessFactor: 0.34,
    },
  ];

  const buckets = materials.map(() => createBucket());
  const crystalAo = createCrystallineAo(0.88, 0.96, 1.0);

  // Colossal cranial helm + mineral brow crest + glowing abyssal eyes + sensory barbels
  const headHull = makeLatheHull(
    [
      [0.001, -1.1],
      [1.22, -0.6],
      [1.34, 0.1],
      [0.98, 0.9],
      [0.42, 1.5],
      [0.001, 1.75],
    ],
    14
  );
  addGeometryToBucket(
    buckets[0],
    headHull,
    matCompose([0, 0.15, 2.8], [Math.PI / 2, 0, 0], [1.1, 1.0, 0.78]),
    rigidWeight(2)
  );

  // Crown crystal diadem + golden mineral ridges
  addGeometryToBucket(
    buckets[2],
    makeCrystalSpire(0.42, 1.75, 6, 0.7),
    matCompose([0, 1.05, 2.65], [-0.36, 0, 0]),
    rigidWeight(3),
    crystalAo
  );
  for (const side of [1, -1]) {
    addGeometryToBucket(
      buckets[2],
      makeCrystalSpire(0.28, 1.35, 5, 0.65),
      matCompose([side * 0.68, 0.90, 2.45], [-0.42, 0, -side * 0.45]),
      rigidWeight(3),
      crystalAo
    );
    // Ancient luminous sensory eye strip
    addGeometryToBucket(
      buckets[3],
      new THREE.IcosahedronGeometry(0.18, 1),
      matCompose([side * 0.95, 0.25, 3.35], [0, 0, 0], [0.7, 0.5, 1.4]),
      rigidWeight(2),
      crystalAo
    );
    // Sweeping sensory barbel tendrils
    const barbel = makeTaperedTube(
      [
        [side * 0.62, -0.35, 3.65],
        [side * 1.15, -0.70, 3.15],
        [side * 1.55, -0.95, 2.10],
      ],
      0.11,
      0.025,
      7,
      6
    );
    addGeometryToBucket(buckets[4], barbel, matCompose([0, 0, 0]), rigidWeight(2));
  }

  // Internal abyssal bioluminescent core chamber
  addGeometryToBucket(
    buckets[3],
    new THREE.IcosahedronGeometry(1.05, 2),
    matCompose([0, 0.0, 0.8], [0, 0, 0], [1.0, 0.85, 1.35]),
    rigidWeight(4),
    crystalAo
  );

  // 4 Sculpted overlapping organic-armored body segments tapering toward tail
  const segSpecs: Array<{ boneIdx: number; z: number; rx: number; ry: number; len: number; spireH: number }> = [
    { boneIdx: 1, z: 0.6, rx: 1.55, ry: 1.20, len: 1.55, spireH: 1.95 },
    { boneIdx: 10, z: -1.7, rx: 1.35, ry: 1.05, len: 1.45, spireH: 1.65 },
    { boneIdx: 11, z: -3.9, rx: 1.05, ry: 0.84, len: 1.35, spireH: 1.35 },
    { boneIdx: 12, z: -5.9, rx: 0.72, ry: 0.58, len: 1.25, spireH: 0.95 },
  ];

  for (const s of segSpecs) {
    const segHull = makeLatheHull(
      [
        [0.001, -s.len],
        [s.rx * 0.82, -s.len * 0.58],
        [s.rx, 0],
        [s.rx * 0.86, s.len * 0.58],
        [0.001, s.len],
      ],
      14
    );
    addGeometryToBucket(
      buckets[1],
      segHull,
      matCompose([0, 0, s.z], [Math.PI / 2, 0, 0], [1.0, 1.0, s.ry / s.rx]),
      rigidWeight(s.boneIdx)
    );

    // Armored dorsal carapace hood + mineral gold trim rib
    const plate = makeBeveledFin(
      [
        [-s.rx * 0.95, 0],
        [-s.rx * 0.72, s.ry * 0.75],
        [0, s.ry * 1.05],
        [s.rx * 0.72, s.ry * 0.75],
        [s.rx * 0.95, 0],
      ],
      s.len * 0.92,
      0.14,
      0.12,
      2
    );
    addGeometryToBucket(buckets[0], plate, matCompose([0, 0.12, s.z]), rigidWeight(s.boneIdx));

    // Towering crystalline dorsal monolith spire per segment
    const spireBone = s.boneIdx === 1 ? 5 : s.boneIdx;
    addGeometryToBucket(
      buckets[2],
      makeCrystalSpire(s.rx * 0.22, s.spireH, 6, 0.7),
      matCompose([0, s.ry * 0.92, s.z - 0.15], [-0.28, 0, 0]),
      rigidWeight(spireBone),
      crystalAo
    );

    // Lateral glowing bioluminescent rib nodes
    for (const side of [1, -1]) {
      addGeometryToBucket(
        buckets[3],
        new THREE.IcosahedronGeometry(s.rx * 0.12, 1),
        matCompose([side * s.rx * 0.94, 0.05, s.z]),
        rigidWeight(s.boneIdx),
        crystalAo
      );
    }
  }

  // Sweeping ancient caudal tail fluke (bi-lobed crescent fin)
  const fluke = makeBeveledFin(
    [
      [0, 0.45],
      [1.85, -0.55],
      [2.20, -1.25],
      [0.65, -0.55],
      [0, -0.85],
      [-0.65, -0.55],
      [-2.20, -1.25],
      [-1.85, -0.55],
    ],
    0.18,
    0.05,
    0.04,
    2
  );
  addGeometryToBucket(
    buckets[0],
    fluke,
    matCompose([0, 0, -7.7], [Math.PI / 2, 0, 0]),
    rigidWeight(13)
  );
  addGeometryToBucket(
    buckets[2],
    makeCrystalSpire(0.24, 1.35, 5, 0.6),
    matCompose([0, 0.1, -7.9], [-Math.PI / 2, 0, 0]),
    rigidWeight(13),
    crystalAo
  );

  // Colossal layered pectoral glider fins (Inner armored + Outer crystalline sweepers)
  for (const [side, inIdx, outIdx] of [
    [1, 6, 7],
    [-1, 8, 9],
  ] as const) {
    const innerFin = makeBeveledFin(
      [
        [0, 0.95],
        [side * 2.1, 0.35],
        [side * 2.5, -0.65],
        [side * 1.1, -1.15],
        [0, -0.90],
      ],
      0.24,
      0.06,
      0.05,
      2
    );
    addGeometryToBucket(
      buckets[0],
      innerFin,
      matCompose([side * 1.2, -0.15, 0.85], [Math.PI / 2, 0, 0]),
      rigidWeight(inIdx)
    );

    const outerFin = makeBeveledFin(
      [
        [side * 1.9, 0.25],
        [side * 3.8, -0.45],
        [side * 4.2, -1.35],
        [side * 2.1, -0.95],
      ],
      0.12,
      0.03,
      0.025,
      2
    );
    addGeometryToBucket(
      buckets[2],
      outerFin,
      matCompose([side * 1.2, -0.18, 0.85], [Math.PI / 2, 0, 0]),
      rigidWeight(outIdx),
      crystalAo
    );

    // Golden mineralized leading edge spar
    const spar = makeTaperedTube(
      [
        [side * 1.3, -0.10, 1.65],
        [side * 2.9, -0.12, 1.15],
        [side * 4.6, -0.18, 0.45],
      ],
      0.14,
      0.05,
      7,
      6
    );
    addGeometryToBucket(
      buckets[4],
      spar,
      matCompose([0, 0, 0]),
      (wx) => axisBlendWeight(inIdx, 1.3, outIdx, 3.3, 'x')(Math.abs(wx), 0, 0)
    );
  }

  // Animations: Dormant, SubtleIdle, Awakening, SlowMovement, StoryReaction
  const animations: GlbAnimClipSpec[] = [
    {
      name: 'Dormant',
      tracks: [
        makeTransTrack('Segment1', [0, 0, 0.6], 5.0, 10, (p) => [0, Math.sin(p * Math.PI * 2) * 0.12, 0]),
        makeRotTrack('PectoralInner_L', 5.0, 10, (p) => [0, 0, -0.26 + Math.sin(p * Math.PI * 2) * 0.04]),
        makeRotTrack('PectoralInner_R', 5.0, 10, (p) => [0, 0, 0.26 - Math.sin(p * Math.PI * 2) * 0.04]),
        makeRotTrack('Head', 5.0, 10, () => [0.10, 0, 0]),
      ],
    },
    {
      name: 'SubtleIdle',
      tracks: [
        makeTransTrack('Segment1', [0, 0, 0.6], 4.2, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.22, 0]),
        makeRotTrack('PectoralInner_L', 4.2, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2) * 0.14]),
        makeRotTrack('PectoralOuter_L', 4.2, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 0.7) * 0.18]),
        makeRotTrack('PectoralInner_R', 4.2, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2) * 0.14]),
        makeRotTrack('PectoralOuter_R', 4.2, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 0.7) * 0.18]),
        makeRotTrack('Segment2', 4.2, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.08, 0]),
        makeRotTrack('Segment3', 4.2, 12, (p) => [0, Math.sin(p * Math.PI * 2 - 0.7) * 0.10, 0]),
        makeRotTrack('TailFluke', 4.2, 12, (p) => [0, Math.sin(p * Math.PI * 2 - 1.4) * 0.14, 0]),
      ],
    },
    {
      name: 'Awakening',
      tracks: [
        makeRotTrack('Head', 3.0, 12, (p) => [0.10 * (1 - p) - 0.14 * Math.sin(p * Math.PI), 0, 0]),
        makeRotTrack('PectoralInner_L', 3.0, 12, (p) => [0, 0, -0.26 * (1 - p) + 0.22 * Math.sin(p * Math.PI)]),
        makeRotTrack('PectoralInner_R', 3.0, 12, (p) => [0, 0, 0.26 * (1 - p) - 0.22 * Math.sin(p * Math.PI)]),
        makeScaleTrack('AbyssalCore', 3.0, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI) * 0.28;
          return [s, s, s];
        }),
        makeScaleTrack('DorsalSpires', 3.0, 12, (p) => [1, 1 + Math.sin(p * Math.PI) * 0.14, 1]),
      ],
    },
    {
      name: 'SlowMovement',
      tracks: [
        makeRotTrack('PectoralInner_L', 3.8, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2) * 0.22]),
        makeRotTrack('PectoralOuter_L', 3.8, 12, (p) => [0, 0, Math.sin(p * Math.PI * 2 - 0.8) * 0.26]),
        makeRotTrack('PectoralInner_R', 3.8, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2) * 0.22]),
        makeRotTrack('PectoralOuter_R', 3.8, 12, (p) => [0, 0, -Math.sin(p * Math.PI * 2 - 0.8) * 0.26]),
        makeRotTrack('Segment2', 3.8, 12, (p) => [0, Math.sin(p * Math.PI * 2) * 0.14, 0]),
        makeRotTrack('Segment3', 3.8, 12, (p) => [0, Math.sin(p * Math.PI * 2 - 0.7) * 0.18, 0]),
        makeRotTrack('Segment4', 3.8, 12, (p) => [0, Math.sin(p * Math.PI * 2 - 1.4) * 0.22, 0]),
        makeRotTrack('TailFluke', 3.8, 12, (p) => [0, Math.sin(p * Math.PI * 2 - 2.0) * 0.26, 0]),
      ],
    },
    {
      name: 'StoryReaction',
      tracks: [
        makeRotTrack('Head', 3.2, 12, (p) => [-0.12 * Math.sin(p * Math.PI), Math.sin(p * Math.PI * 2) * 0.16, 0]),
        makeScaleTrack('CrownCrest', 3.2, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI) * 0.18;
          return [s, s, s];
        }),
        makeScaleTrack('AbyssalCore', 3.2, 12, (p) => {
          const s = 1 + Math.sin(p * Math.PI * 2) * 0.22;
          return [s, s, s];
        }),
        makeRotTrack('PectoralInner_L', 3.2, 12, (p) => [0, 0, 0.20 * Math.sin(p * Math.PI)]),
        makeRotTrack('PectoralInner_R', 3.2, 12, (p) => [0, 0, -0.20 * Math.sin(p * Math.PI)]),
      ],
    },
  ];

  return assembleSkinnedCreatureGlb({
    speciesName: 'TheAncient',
    bones,
    materials,
    buckets,
    animations,
  });
}
