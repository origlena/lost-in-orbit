import * as THREE from 'three';

/**
 * Pure TypeScript + Three.js production character builder for LOST IN ORBIT 2.0 (NOVA-7).
 *
 * Generates an original, anatomically proportioned (~1.76m tall), multi-material,
 * vertex-AO-shaded, 20-bone skinned humanoid EVA astronaut glTF 2.0 binary (`.glb`)
 * with 8 bone-parented attachment sockets and 9 in-place keyframed animation clips:
 *   - Idle, Walk, Run, Jump, Fall, Land, Interact, Scanner, InjuredIdle
 */

export const ASTRONAUT_BONE_NAMES = [
  'Hips',        // 0
  'Spine',       // 1
  'Chest',       // 2
  'Neck',        // 3
  'Head',        // 4
  'Backpack',    // 5
  'Shoulder_L',  // 6
  'UpperArm_L',  // 7
  'Forearm_L',   // 8
  'Hand_L',      // 9
  'Shoulder_R',  // 10
  'UpperArm_R',  // 11
  'Forearm_R',   // 12
  'Hand_R',      // 13
  'Thigh_L',     // 14
  'Shin_L',      // 15
  'Foot_L',      // 16
  'Thigh_R',     // 17
  'Shin_R',      // 18
  'Foot_R',      // 19
] as const;

export type AstronautBoneName = (typeof ASTRONAUT_BONE_NAMES)[number];

export const ASTRONAUT_SOCKET_NAMES = [
  'socket_head',
  'socket_helmet',
  'socket_chest',
  'socket_backpack',
  'socket_leftHand',
  'socket_rightHand',
  'socket_scannerMount',
  'socket_toolMount',
] as const;

export type AstronautSocketName = (typeof ASTRONAUT_SOCKET_NAMES)[number];

const BONE_INDEX: Record<AstronautBoneName, number> = {
  Hips: 0,
  Spine: 1,
  Chest: 2,
  Neck: 3,
  Head: 4,
  Backpack: 5,
  Shoulder_L: 6,
  UpperArm_L: 7,
  Forearm_L: 8,
  Hand_L: 9,
  Shoulder_R: 10,
  UpperArm_R: 11,
  Forearm_R: 12,
  Hand_R: 13,
  Thigh_L: 14,
  Shin_L: 15,
  Foot_L: 16,
  Thigh_R: 17,
  Shin_R: 18,
  Foot_R: 19,
};

interface BoneSpec {
  name: AstronautBoneName;
  parent: AstronautBoneName | null;
  translation: [number, number, number];
}

// Standing rest pose: boot soles touch y = 0.00, helmet crown reaches y = 1.76.
// Character faces -Z (matching PlayerController yaw = 0 forward).
const BONE_SPECS: readonly BoneSpec[] = [
  { name: 'Hips', parent: null, translation: [0, 0.90, 0] },
  { name: 'Spine', parent: 'Hips', translation: [0, 0.11, 0] },
  { name: 'Chest', parent: 'Spine', translation: [0, 0.18, 0] },
  { name: 'Neck', parent: 'Chest', translation: [0, 0.25, 0] },
  { name: 'Head', parent: 'Neck', translation: [0, 0.06, 0] },
  { name: 'Backpack', parent: 'Chest', translation: [0, 0.05, 0.16] },
  { name: 'Shoulder_L', parent: 'Chest', translation: [-0.165, 0.19, 0.01] },
  { name: 'UpperArm_L', parent: 'Shoulder_L', translation: [-0.085, -0.02, 0] },
  { name: 'Forearm_L', parent: 'UpperArm_L', translation: [0, -0.26, 0] },
  { name: 'Hand_L', parent: 'Forearm_L', translation: [0, -0.23, 0] },
  { name: 'Shoulder_R', parent: 'Chest', translation: [0.165, 0.19, 0.01] },
  { name: 'UpperArm_R', parent: 'Shoulder_R', translation: [0.085, -0.02, 0] },
  { name: 'Forearm_R', parent: 'UpperArm_R', translation: [0, -0.26, 0] },
  { name: 'Hand_R', parent: 'Forearm_R', translation: [0, -0.23, 0] },
  { name: 'Thigh_L', parent: 'Hips', translation: [-0.115, -0.03, 0] },
  { name: 'Shin_L', parent: 'Thigh_L', translation: [0, -0.41, 0] },
  { name: 'Foot_L', parent: 'Shin_L', translation: [0, -0.38, 0] },
  { name: 'Thigh_R', parent: 'Hips', translation: [0.115, -0.03, 0] },
  { name: 'Shin_R', parent: 'Thigh_R', translation: [0, -0.41, 0] },
  { name: 'Foot_R', parent: 'Shin_R', translation: [0, -0.38, 0] },
];

const SOCKET_SPECS: ReadonlyArray<{
  name: AstronautSocketName;
  parent: AstronautBoneName;
  translation: [number, number, number];
}> = [
  { name: 'socket_head', parent: 'Head', translation: [0, 0.14, 0] },
  { name: 'socket_helmet', parent: 'Head', translation: [0, 0.13, -0.17] },
  { name: 'socket_chest', parent: 'Chest', translation: [0, 0.07, -0.18] },
  { name: 'socket_backpack', parent: 'Backpack', translation: [0, 0.06, 0.22] },
  { name: 'socket_leftHand', parent: 'Hand_L', translation: [0, -0.07, -0.02] },
  { name: 'socket_rightHand', parent: 'Hand_R', translation: [0, -0.07, -0.02] },
  { name: 'socket_scannerMount', parent: 'Forearm_L', translation: [-0.045, -0.16, -0.04] },
  { name: 'socket_toolMount', parent: 'Hand_R', translation: [0, -0.09, -0.05] },
];

type MaterialId =
  | 'EvaSuitWhite'
  | 'EvaJointGraphite'
  | 'EvaTechFabric'
  | 'EvaAmberTrim'
  | 'EvaPackTitanium'
  | 'EvaVisorReflective'
  | 'EvaStatusCyan';

const MATERIAL_ORDER: readonly MaterialId[] = [
  'EvaSuitWhite',
  'EvaJointGraphite',
  'EvaTechFabric',
  'EvaAmberTrim',
  'EvaPackTitanium',
  'EvaVisorReflective',
  'EvaStatusCyan',
];

const MATERIAL_DEFINITIONS: Record<
  MaterialId,
  {
    name: MaterialId;
    baseColorFactor: [number, number, number, number];
    metallicFactor: number;
    roughnessFactor: number;
    emissiveFactor?: [number, number, number];
    doubleSided?: boolean;
  }
> = {
  EvaSuitWhite: {
    name: 'EvaSuitWhite',
    baseColorFactor: [0.89, 0.92, 0.96, 1.0],
    metallicFactor: 0.06,
    roughnessFactor: 0.56,
  },
  EvaJointGraphite: {
    name: 'EvaJointGraphite',
    baseColorFactor: [0.16, 0.21, 0.29, 1.0],
    metallicFactor: 0.22,
    roughnessFactor: 0.76,
  },
  EvaTechFabric: {
    name: 'EvaTechFabric',
    baseColorFactor: [0.09, 0.12, 0.19, 1.0],
    metallicFactor: 0.05,
    roughnessFactor: 0.88,
  },
  EvaAmberTrim: {
    name: 'EvaAmberTrim',
    baseColorFactor: [0.92, 0.42, 0.08, 1.0],
    metallicFactor: 0.18,
    roughnessFactor: 0.40,
  },
  EvaPackTitanium: {
    name: 'EvaPackTitanium',
    baseColorFactor: [0.56, 0.63, 0.73, 1.0],
    metallicFactor: 0.78,
    roughnessFactor: 0.30,
  },
  EvaVisorReflective: {
    name: 'EvaVisorReflective',
    baseColorFactor: [0.84, 0.56, 0.16, 1.0],
    metallicFactor: 0.94,
    roughnessFactor: 0.07,
    emissiveFactor: [0.04, 0.05, 0.08],
  },
  EvaStatusCyan: {
    name: 'EvaStatusCyan',
    baseColorFactor: [0.22, 0.78, 0.98, 1.0],
    metallicFactor: 0.12,
    roughnessFactor: 0.20,
    emissiveFactor: [0.10, 0.74, 0.98],
  },
};

interface PrimitiveBucket {
  positions: number[];
  normals: number[];
  colors: number[];
  joints: number[];
  weights: number[];
  indices: number[];
  vertexCount: number;
}

type WeightResolver = (
  wx: number,
  wy: number,
  wz: number
) => { joints: [number, number, number, number]; weights: [number, number, number, number] };

function rigidWeight(bone: AstronautBoneName): WeightResolver {
  const idx = BONE_INDEX[bone];
  return () => ({
    joints: [idx, 0, 0, 0],
    weights: [1, 0, 0, 0],
  });
}

function verticalBlendWeight(
  boneA: AstronautBoneName,
  yA: number,
  boneB: AstronautBoneName,
  yB: number
): WeightResolver {
  const idxA = BONE_INDEX[boneA];
  const idxB = BONE_INDEX[boneB];
  const span = yB - yA || 1e-4;
  return (_wx, wy) => {
    const t = Math.max(0, Math.min(1, (wy - yA) / span));
    // Smoothstep for organic joint bending
    const s = t * t * (3 - 2 * t);
    const wB = s;
    const wA = 1 - s;
    return {
      joints: [idxA, idxB, 0, 0],
      weights: [wA, wB, 0, 0],
    };
  };
}

function padTo4Bytes(len: number): number {
  return (len + 3) & ~3;
}

function packGlb(gltfJson: Record<string, unknown>, binaryPayload: Uint8Array): ArrayBuffer {
  const jsonBytesRaw = new TextEncoder().encode(JSON.stringify(gltfJson));
  const jsonChunkLen = padTo4Bytes(jsonBytesRaw.byteLength);
  const binChunkLen = padTo4Bytes(binaryPayload.byteLength);
  const totalLength = 12 + 8 + jsonChunkLen + 8 + binChunkLen;

  const out = new ArrayBuffer(totalLength);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);

  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLength, true);

  dv.setUint32(12, jsonChunkLen, true);
  dv.setUint32(16, 0x4e4f534a, true);
  u8.set(jsonBytesRaw, 20);
  for (let i = jsonBytesRaw.byteLength; i < jsonChunkLen; i++) {
    u8[20 + i] = 0x20;
  }

  const binHeaderOffset = 20 + jsonChunkLen;
  dv.setUint32(binHeaderOffset, binChunkLen, true);
  dv.setUint32(binHeaderOffset + 4, 0x004e4942, true);
  u8.set(binaryPayload, binHeaderOffset + 8);

  return out;
}

class BinaryBufferBuilder {
  private readonly chunks: Uint8Array[] = [];
  private offset = 0;

  public append(typed: ArrayBufferView): { byteOffset: number; byteLength: number } {
    const pad = padTo4Bytes(this.offset) - this.offset;
    if (pad > 0) {
      this.chunks.push(new Uint8Array(pad));
      this.offset += pad;
    }
    const byteOffset = this.offset;
    const view = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    this.chunks.push(view);
    this.offset += view.byteLength;
    return { byteOffset, byteLength: view.byteLength };
  }

  public build(): Uint8Array {
    const total = padTo4Bytes(this.offset);
    const out = new Uint8Array(total);
    let cursor = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      out.set(this.chunks[i], cursor);
      cursor += this.chunks[i].byteLength;
    }
    return out;
  }
}

function createRoundedPlateGeometry(
  width: number,
  height: number,
  depth: number,
  bevelRadius = 0.03,
  curveSegments = 3
): THREE.BufferGeometry {
  const w = Math.max(0.02, width - bevelRadius * 2);
  const h = Math.max(0.02, height - bevelRadius * 2);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = bevelRadius;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const bevelThickness = Math.min(bevelRadius * 0.85, depth * 0.25);
  const extrudeDepth = Math.max(0.01, depth - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevelThickness,
    bevelThickness,
    curveSegments,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createBootGeometry(): THREE.BufferGeometry {
  // Sculpted tapered EVA boot using Lathe + contoured toe box merged cleanly
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.072, 0.035),
    new THREE.Vector2(0.064, 0.07),
    new THREE.Vector2(0.062, 0.14),
    new THREE.Vector2(0.066, 0.16),
    new THREE.Vector2(0.0, 0.16),
  ];
  const geo = new THREE.LatheGeometry(points, 14);
  geo.scale(0.95, 1.0, 1.38);
  geo.translate(0, 0, -0.025);
  geo.computeVertexNormals();
  return geo;
}

function computeRestWorldPositions(): Record<AstronautBoneName, THREE.Vector3> {
  const out = {} as Record<AstronautBoneName, THREE.Vector3>;
  for (const spec of BONE_SPECS) {
    const p = new THREE.Vector3(...spec.translation);
    if (spec.parent) {
      p.add(out[spec.parent]);
    }
    out[spec.name] = p;
  }
  return out;
}

function appendGeometryPart(
  buckets: Map<MaterialId, PrimitiveBucket>,
  matId: MaterialId,
  geometry: THREE.BufferGeometry,
  transform: THREE.Matrix4,
  weightResolver: WeightResolver,
  aoBrightness = 1.0,
  disposeAfter = true
): void {
  const bucket = buckets.get(matId)!;
  const g = geometry;
  g.computeVertexNormals();

  const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = g.getAttribute('normal') as THREE.BufferAttribute;
  const indexAttr = g.getIndex();

  const normalMatrix = new THREE.Matrix3().getNormalMatrix(transform);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  const baseVertex = bucket.vertexCount;
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(transform);
    n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMatrix).normalize();

    bucket.positions.push(v.x, v.y, v.z);
    bucket.normals.push(n.x, n.y, n.z);

    // Subtle directional + vertical AO shading so armor edges read crisply without muddiness
    const verticalShade = 0.86 + Math.max(0, Math.min(1, v.y / 1.76)) * 0.14;
    const normalLift = 0.94 + Math.max(-0.08, n.y * 0.08);
    const shade = Math.max(0.66, Math.min(1.0, aoBrightness * verticalShade * normalLift));
    bucket.colors.push(shade, shade, shade);

    const w = weightResolver(v.x, v.y, v.z);
    bucket.joints.push(w.joints[0], w.joints[1], w.joints[2], w.joints[3]);
    bucket.weights.push(w.weights[0], w.weights[1], w.weights[2], w.weights[3]);
  }

  if (indexAttr) {
    for (let i = 0; i < indexAttr.count; i++) {
      bucket.indices.push(baseVertex + indexAttr.getX(i));
    }
  } else {
    for (let i = 0; i < posAttr.count; i++) {
      bucket.indices.push(baseVertex + i);
    }
  }

  bucket.vertexCount += posAttr.count;
  if (disposeAfter) {
    geometry.dispose();
  }
  if (g !== geometry) {
    g.dispose();
  }
}

function matAt(
  pos: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number]
): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (rot) {
    q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
  }
  const s = new THREE.Vector3(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, s);
  return m;
}

function buildAstronautGeometryBuckets(): Map<MaterialId, PrimitiveBucket> {
  const buckets = new Map<MaterialId, PrimitiveBucket>();
  for (const id of MATERIAL_ORDER) {
    buckets.set(id, {
      positions: [],
      normals: [],
      colors: [],
      joints: [],
      weights: [],
      indices: [],
      vertexCount: 0,
    });
  }

  // ------------------------------------------------------------------
  // 1. LEGS, KNEES, & EVA BOOTS (x = ±0.115, y = 0.00 -> 0.89)
  // ------------------------------------------------------------------
  const buildLeg = (side: 'L' | 'R') => {
    const sx = side === 'L' ? -1 : 1;
    const x = sx * 0.115;
    const thighBone: AstronautBoneName = side === 'L' ? 'Thigh_L' : 'Thigh_R';
    const shinBone: AstronautBoneName = side === 'L' ? 'Shin_L' : 'Shin_R';
    const footBone: AstronautBoneName = side === 'L' ? 'Foot_L' : 'Foot_R';

    const thighToShin = verticalBlendWeight(shinBone, 0.42, thighBone, 0.52);

    // Sculpted boot sole + upper boot (bottom sits flush at y = 0.000)
    appendGeometryPart(
      buckets,
      'EvaTechFabric',
      createRoundedPlateGeometry(0.132, 0.036, 0.24, 0.011, 3),
      matAt([x, 0.029, -0.025]),
      rigidWeight(footBone),
      0.86
    );
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      createBootGeometry(),
      matAt([x, 0.025, 0]),
      rigidWeight(footBone),
      0.95
    );
    // Boot toe armor cap & amber ankle collar latch
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.SphereGeometry(0.068, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matAt([x, 0.055, -0.075], [0.2, 0, 0], [0.92, 0.82, 1.05]),
      rigidWeight(footBone),
      0.98
    );
    appendGeometryPart(
      buckets,
      'EvaAmberTrim',
      new THREE.TorusGeometry(0.064, 0.011, 8, 16),
      matAt([x, 0.165, -0.005], [Math.PI / 2, 0, 0], [1.0, 1.08, 1.0]),
      verticalBlendWeight(footBone, 0.12, shinBone, 0.20),
      1.0
    );

    // Lower leg / Shin insulated suit + sculpted front shin guard
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.CapsuleGeometry(0.068, 0.24, 8, 14),
      matAt([x, 0.30, 0]),
      verticalBlendWeight(footBone, 0.10, shinBone, 0.18),
      0.96
    );
    appendGeometryPart(
      buckets,
      'EvaPackTitanium',
      createRoundedPlateGeometry(0.095, 0.18, 0.042, 0.016, 4),
      matAt([x, 0.30, -0.058]),
      rigidWeight(shinBone),
      0.98
    );

    // Corrugated knee bellows + protective armored knee pad
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      new THREE.CylinderGeometry(0.072, 0.070, 0.095, 14),
      matAt([x, 0.46, 0]),
      thighToShin,
      0.90
    );
    appendGeometryPart(
      buckets,
      'EvaAmberTrim',
      createRoundedPlateGeometry(0.092, 0.078, 0.045, 0.018, 4),
      matAt([x, 0.465, -0.068]),
      thighToShin,
      1.0
    );

    // Thigh insulated cylinder + outer thigh cargo pouch
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.CapsuleGeometry(0.084, 0.25, 8, 14),
      matAt([x, 0.67, 0]),
      verticalBlendWeight(shinBone, 0.44, thighBone, 0.56),
      0.98
    );
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      createRoundedPlateGeometry(0.036, 0.13, 0.11, 0.012, 4),
      matAt([x + sx * 0.082, 0.66, 0.0]),
      rigidWeight(thighBone),
      0.94
    );
    appendGeometryPart(
      buckets,
      'EvaAmberTrim',
      new THREE.TorusGeometry(0.086, 0.010, 8, 16),
      matAt([x, 0.72, 0], [Math.PI / 2, 0, 0]),
      rigidWeight(thighBone),
      1.0
    );
  };
  buildLeg('L');
  buildLeg('R');

  // ------------------------------------------------------------------
  // 2. PELVIS, WAIST & SCULPTED TORSO ASSEMBLY (y = 0.83 -> 1.44)
  // ------------------------------------------------------------------
  const waistBlend = verticalBlendWeight('Hips', 0.90, 'Spine', 1.05);
  const chestBlend = verticalBlendWeight('Spine', 1.03, 'Chest', 1.22);

  // Pelvis briefing shell + utility belt
  appendGeometryPart(
    buckets,
    'EvaJointGraphite',
    new THREE.CapsuleGeometry(0.155, 0.10, 8, 16),
    matAt([0, 0.90, 0], [0, 0, Math.PI / 2], [1.0, 1.0, 0.78]),
    rigidWeight('Hips'),
    0.92
  );
  appendGeometryPart(
    buckets,
    'EvaTechFabric',
    new THREE.CylinderGeometry(0.168, 0.162, 0.075, 16),
    matAt([0, 0.985, 0], undefined, [1.05, 1.0, 0.76]),
    waistBlend,
    0.88
  );
  // Belt buckle + side utility modules
  appendGeometryPart(
    buckets,
    'EvaPackTitanium',
    createRoundedPlateGeometry(0.095, 0.062, 0.04, 0.012, 4),
    matAt([0, 0.985, -0.132]),
    waistBlend,
    1.0
  );
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    createRoundedPlateGeometry(0.055, 0.03, 0.018, 0.008, 3),
    matAt([0, 0.985, -0.152]),
    waistBlend,
    1.0
  );

  // Abdomen / lower spine insulated suit
  appendGeometryPart(
    buckets,
    'EvaSuitWhite',
    new THREE.CylinderGeometry(0.185, 0.158, 0.21, 18),
    matAt([0, 1.09, 0], undefined, [1.08, 1.0, 0.78]),
    chestBlend,
    0.96
  );

  // Upper chest contoured EVA hard-shell torso
  appendGeometryPart(
    buckets,
    'EvaSuitWhite',
    createRoundedPlateGeometry(0.39, 0.29, 0.25, 0.075, 6),
    matAt([0, 1.29, 0.005]),
    rigidWeight('Chest'),
    1.0
  );
  // Sculpted clavicle / shoulder yoke
  appendGeometryPart(
    buckets,
    'EvaSuitWhite',
    new THREE.CapsuleGeometry(0.095, 0.24, 8, 14),
    matAt([0, 1.385, 0.008], [0, 0, Math.PI / 2], [1.0, 1.0, 1.05]),
    rigidWeight('Chest'),
    1.0
  );
  // Amber chest mission stripe / harness straps
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    createRoundedPlateGeometry(0.395, 0.042, 0.256, 0.014, 4),
    matAt([0, 1.18, 0.005]),
    rigidWeight('Chest'),
    1.0
  );
  for (const sx of [-1, 1]) {
    appendGeometryPart(
      buckets,
      'EvaTechFabric',
      createRoundedPlateGeometry(0.046, 0.27, 0.26, 0.012, 3),
      matAt([sx * 0.115, 1.29, 0.006]),
      rigidWeight('Chest'),
      0.92
    );
  }

  // Front Display & Control Module (DCM chest pack at -Z)
  appendGeometryPart(
    buckets,
    'EvaPackTitanium',
    createRoundedPlateGeometry(0.185, 0.145, 0.062, 0.02, 5),
    matAt([0, 1.295, -0.148]),
    rigidWeight('Chest'),
    1.0
  );
  appendGeometryPart(
    buckets,
    'EvaStatusCyan',
    createRoundedPlateGeometry(0.125, 0.036, 0.018, 0.008, 3),
    matAt([0, 1.325, -0.178]),
    rigidWeight('Chest'),
    1.0
  );
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12),
    matAt([-0.045, 1.265, -0.175], [Math.PI / 2, 0, 0]),
    rigidWeight('Chest'),
    1.0
  );
  appendGeometryPart(
    buckets,
    'EvaJointGraphite',
    new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12),
    matAt([0.045, 1.265, -0.175], [Math.PI / 2, 0, 0]),
    rigidWeight('Chest'),
    0.95
  );

  // ------------------------------------------------------------------
  // 3. PLSS LIFE-SUPPORT BACKPACK (on +Z back side, rich third-person focal point!)
  // ------------------------------------------------------------------
  const packWeight = rigidWeight('Backpack');
  // Main contoured PLSS chassis
  appendGeometryPart(
    buckets,
    'EvaPackTitanium',
    createRoundedPlateGeometry(0.32, 0.42, 0.16, 0.036, 5),
    matAt([0, 1.26, 0.205]),
    packWeight,
    0.98
  );
  // Dark recessed central manifold frame
  appendGeometryPart(
    buckets,
    'EvaTechFabric',
    createRoundedPlateGeometry(0.24, 0.28, 0.04, 0.014, 4),
    matAt([0, 1.25, 0.275]),
    packWeight,
    0.85
  );
  // Dual vertical pressurized O2 cylinders
  for (const sx of [-1, 1]) {
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.CapsuleGeometry(0.056, 0.24, 8, 14),
      matAt([sx * 0.088, 1.24, 0.30]),
      packWeight,
      1.0
    );
    appendGeometryPart(
      buckets,
      'EvaAmberTrim',
      new THREE.CylinderGeometry(0.060, 0.060, 0.028, 14),
      matAt([sx * 0.088, 1.33, 0.30]),
      packWeight,
      1.0
    );
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      new THREE.CylinderGeometry(0.058, 0.058, 0.025, 14),
      matAt([sx * 0.088, 1.12, 0.30]),
      packWeight,
      0.92
    );
  }
  // Top radiator hood + prominent glowing cyan rear telemetry strip (crisp 3P focal point)
  appendGeometryPart(
    buckets,
    'EvaJointGraphite',
    createRoundedPlateGeometry(0.30, 0.082, 0.14, 0.018, 3),
    matAt([0, 1.465, 0.22]),
    packWeight,
    0.94
  );
  appendGeometryPart(
    buckets,
    'EvaStatusCyan',
    createRoundedPlateGeometry(0.24, 0.038, 0.028, 0.008, 3),
    matAt([0, 1.425, 0.305]),
    packWeight,
    1.0
  );
  // Central vertical spine status LED strip between the O2 tanks
  appendGeometryPart(
    buckets,
    'EvaStatusCyan',
    createRoundedPlateGeometry(0.028, 0.19, 0.025, 0.007, 3),
    matAt([0, 1.24, 0.308]),
    packWeight,
    1.0
  );
  // Lower battery manifold + dark armor frame + amber hazard plate
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    createRoundedPlateGeometry(0.26, 0.044, 0.06, 0.012, 3),
    matAt([0, 1.07, 0.28]),
    packWeight,
    1.0
  );
  // Telescoping comms antenna + glowing cyan tip beacon
  appendGeometryPart(
    buckets,
    'EvaPackTitanium',
    new THREE.CylinderGeometry(0.010, 0.016, 0.36, 10),
    matAt([0.115, 1.66, 0.235]),
    packWeight,
    0.98
  );
  appendGeometryPart(
    buckets,
    'EvaStatusCyan',
    new THREE.SphereGeometry(0.022, 10, 8),
    matAt([0.115, 1.845, 0.235]),
    packWeight,
    1.0
  );

  // ------------------------------------------------------------------
  // 4. NECK COLLAR RING & SCULPTED HELMET + REFLECTIVE VISOR (y = 1.42 -> 1.76)
  // ------------------------------------------------------------------
  appendGeometryPart(
    buckets,
    'EvaPackTitanium',
    new THREE.CylinderGeometry(0.132, 0.148, 0.062, 18),
    matAt([0, 1.44, 0.0]),
    verticalBlendWeight('Chest', 1.40, 'Neck', 1.46),
    0.96
  );
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    new THREE.TorusGeometry(0.142, 0.011, 8, 20),
    matAt([0, 1.445, 0.0], [Math.PI / 2, 0, 0]),
    rigidWeight('Neck'),
    1.0
  );

  const headWeight = rigidWeight('Head');
  // Main domed EVA helmet outer shell (smooth ovoid)
  appendGeometryPart(
    buckets,
    'EvaSuitWhite',
    new THREE.SphereGeometry(0.168, 24, 18),
    matAt([0, 1.595, 0.005], undefined, [0.98, 1.02, 1.08]),
    headWeight,
    1.0
  );
  // Recessed facial housing frame behind visor
  appendGeometryPart(
    buckets,
    'EvaTechFabric',
    new THREE.SphereGeometry(0.148, 18, 14),
    matAt([0, 1.595, -0.025], undefined, [0.94, 0.94, 0.94]),
    headWeight,
    0.85
  );
  // Curved reflective gold-iridium visor shield facing -Z
  appendGeometryPart(
    buckets,
    'EvaVisorReflective',
    new THREE.SphereGeometry(
      0.156,
      20,
      14,
      Math.PI * 0.60,
      Math.PI * 0.80,
      Math.PI * 0.22,
      Math.PI * 0.50
    ),
    matAt([0, 1.595, -0.032], [0, Math.PI * 0.5, 0], [1.0, 0.96, 0.98]),
    headWeight,
    1.0
  );
  // Helmet brow sunshade + twin LED micro-lamps
  appendGeometryPart(
    buckets,
    'EvaJointGraphite',
    new THREE.TorusGeometry(0.156, 0.018, 8, 18, Math.PI * 0.9),
    matAt([0, 1.665, -0.035], [Math.PI * 0.42, 0, Math.PI * 0.05]),
    headWeight,
    0.94
  );
  for (const sx of [-1, 1]) {
    // Side comms ear pods
    appendGeometryPart(
      buckets,
      'EvaPackTitanium',
      new THREE.CylinderGeometry(0.044, 0.044, 0.046, 12),
      matAt([sx * 0.162, 1.59, 0.01], [0, 0, Math.PI / 2]),
      headWeight,
      0.98
    );
    appendGeometryPart(
      buckets,
      'EvaStatusCyan',
      new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10),
      matAt([sx * 0.184, 1.59, -0.005], [0, 0, Math.PI / 2]),
      headWeight,
      1.0
    );
    // Helmet micro-lamps near temples
    appendGeometryPart(
      buckets,
      'EvaStatusCyan',
      new THREE.SphereGeometry(0.014, 8, 8),
      matAt([sx * 0.12, 1.67, -0.125]),
      headWeight,
      1.0
    );
  }
  // Crown spine ridge & amber trim on helmet back
  appendGeometryPart(
    buckets,
    'EvaAmberTrim',
    createRoundedPlateGeometry(0.045, 0.14, 0.05, 0.014, 4),
    matAt([0, 1.64, 0.145], [-0.45, 0, 0]),
    headWeight,
    1.0
  );

  // ------------------------------------------------------------------
  // 5. ARTICULATED ARMS, ELBOWS, WRIST COMPUTER, & GLOVED HANDS
  // ------------------------------------------------------------------
  const buildArm = (side: 'L' | 'R') => {
    const sx = side === 'L' ? -1 : 1;
    const shoulderBone: AstronautBoneName = side === 'L' ? 'Shoulder_L' : 'Shoulder_R';
    const upperBone: AstronautBoneName = side === 'L' ? 'UpperArm_L' : 'UpperArm_R';
    const foreBone: AstronautBoneName = side === 'L' ? 'Forearm_L' : 'Forearm_R';
    const handBone: AstronautBoneName = side === 'L' ? 'Hand_L' : 'Hand_R';

    const shX = sx * 0.25;
    // Shoulder deltoid pauldron
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.SphereGeometry(0.088, 16, 12),
      matAt([shX, 1.365, 0.01], undefined, [1.05, 0.96, 1.0]),
      verticalBlendWeight('Chest', 1.38, shoulderBone, 1.35),
      1.0
    );
    appendGeometryPart(
      buckets,
      'EvaAmberTrim',
      new THREE.TorusGeometry(0.076, 0.012, 8, 16),
      matAt([shX, 1.335, 0.01], [Math.PI / 2, sx * 0.35, 0]),
      rigidWeight(shoulderBone),
      1.0
    );

    // Upper arm insulated sleeve
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.CapsuleGeometry(0.062, 0.16, 8, 14),
      matAt([shX, 1.22, 0.01]),
      verticalBlendWeight(foreBone, 1.08, upperBone, 1.18),
      0.98
    );

    // Corrugated elbow flex joint
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      new THREE.CylinderGeometry(0.058, 0.056, 0.072, 12),
      matAt([shX, 1.10, 0.01]),
      verticalBlendWeight(foreBone, 1.06, upperBone, 1.14),
      0.90
    );

    // Forearm tapered shell
    appendGeometryPart(
      buckets,
      'EvaSuitWhite',
      new THREE.CapsuleGeometry(0.056, 0.14, 8, 14),
      matAt([shX, 0.98, 0.01]),
      verticalBlendWeight(handBone, 0.85, foreBone, 0.93),
      0.96
    );

    // Wrist lock cuff
    appendGeometryPart(
      buckets,
      'EvaPackTitanium',
      new THREE.CylinderGeometry(0.057, 0.052, 0.042, 14),
      matAt([shX, 0.88, 0.01]),
      rigidWeight(foreBone),
      0.98
    );

    // Left forearm holographic wrist scanner display
    if (side === 'L') {
      appendGeometryPart(
        buckets,
        'EvaJointGraphite',
        createRoundedPlateGeometry(0.058, 0.095, 0.025, 0.008, 3),
        matAt([shX - 0.048, 0.945, -0.015], [0, -0.35, 0]),
        rigidWeight(foreBone),
        0.95
      );
      appendGeometryPart(
        buckets,
        'EvaStatusCyan',
        createRoundedPlateGeometry(0.040, 0.068, 0.008, 0.005, 3),
        matAt([shX - 0.058, 0.945, -0.020], [0, -0.35, 0]),
        rigidWeight(foreBone),
        1.0
      );
    }

    // Gloved EVA hand + thumb
    appendGeometryPart(
      buckets,
      'EvaJointGraphite',
      new THREE.SphereGeometry(0.052, 12, 10),
      matAt([shX, 0.815, 0.006], undefined, [0.85, 1.25, 0.98]),
      rigidWeight(handBone),
      0.92
    );
    appendGeometryPart(
      buckets,
      'EvaTechFabric',
      new THREE.CapsuleGeometry(0.020, 0.045, 6, 8),
      matAt([shX - sx * 0.032, 0.81, -0.035], [0.5, 0, sx * 0.4]),
      rigidWeight(handBone),
      0.90
    );
  };
  buildArm('L');
  buildArm('R');

  return buckets;
}

interface ClipSamplerSpec {
  bone: AstronautBoneName;
  path: 'rotation' | 'translation';
  times: number[];
  values: number[];
}

interface AnimationClipSpec {
  name: string;
  tracks: ClipSamplerSpec[];
}

function eulQuats(keyframes: Array<[number, number, number]>): number[] {
  const out: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of keyframes) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    out.push(q.x, q.y, q.z, q.w);
  }
  return out;
}

function vec3Tracks(keyframes: Array<[number, number, number]>): number[] {
  const out: number[] = [];
  for (const [x, y, z] of keyframes) {
    out.push(x, y, z);
  }
  return out;
}

function createSampledTrack(
  bone: AstronautBoneName,
  duration: number,
  steps: number,
  sampleEuler: (u: number) => [number, number, number]
): ClipSamplerSpec {
  const times: number[] = [];
  const eulers: Array<[number, number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    times.push(u * duration);
    eulers.push(sampleEuler(u));
  }
  return {
    bone,
    path: 'rotation',
    times,
    values: eulQuats(eulers),
  };
}

function createSampledTranslationTrack(
  bone: AstronautBoneName,
  duration: number,
  steps: number,
  samplePos: (u: number) => [number, number, number]
): ClipSamplerSpec {
  const times: number[] = [];
  const positions: Array<[number, number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    times.push(u * duration);
    positions.push(samplePos(u));
  }
  return {
    bone,
    path: 'translation',
    times,
    values: vec3Tracks(positions),
  };
}

function buildAstronautAnimations(): AnimationClipSpec[] {
  const twoPi = Math.PI * 2;
  const hipsY = 0.90;

  // 1. IDLE (3.2s seamless loop — breathing, weight shift, slight head scan, relaxed elbows)
  const idleDur = 3.2;
  const idle: AnimationClipSpec = {
    name: 'Idle',
    tracks: [
      createSampledTranslationTrack('Hips', idleDur, 16, (u) => [
        Math.sin(u * twoPi) * 0.008,
        hipsY + Math.sin(u * twoPi * 2) * 0.006,
        0,
      ]),
      createSampledTrack('Spine', idleDur, 16, (u) => [
        -0.02 + Math.sin(u * twoPi * 2) * 0.015,
        Math.sin(u * twoPi) * 0.02,
        0,
      ]),
      createSampledTrack('Chest', idleDur, 16, (u) => [
        0.02 + Math.sin(u * twoPi * 2 - 0.5) * 0.02,
        Math.sin(u * twoPi) * 0.03,
        0,
      ]),
      createSampledTrack('Head', idleDur, 16, (u) => [
        Math.sin(u * twoPi * 2) * 0.02,
        Math.sin(u * twoPi) * 0.10,
        0,
      ]),
      createSampledTrack('UpperArm_L', idleDur, 16, (u) => [
        0.08 + Math.sin(u * twoPi * 2) * 0.022,
        0,
        -0.18 - Math.sin(u * twoPi * 2) * 0.018,
      ]),
      createSampledTrack('Forearm_L', idleDur, 16, () => [0.30, 0, 0]),
      createSampledTrack('UpperArm_R', idleDur, 16, (u) => [
        0.08 + Math.sin(u * twoPi * 2) * 0.022,
        0,
        0.18 + Math.sin(u * twoPi * 2) * 0.018,
      ]),
      createSampledTrack('Forearm_R', idleDur, 16, () => [0.30, 0, 0]),
      createSampledTrack('Thigh_L', idleDur, 16, () => [0.04, 0, -0.055]),
      createSampledTrack('Shin_L', idleDur, 16, () => [-0.08, 0, 0]),
      createSampledTrack('Thigh_R', idleDur, 16, () => [-0.02, 0, 0.055]),
      createSampledTrack('Shin_R', idleDur, 16, () => [-0.06, 0, 0]),
    ],
  };

  // 2. WALK (1.0s seamless gait cycle — natural knee flex, ankle push, hip bob, counter-arms)
  const walkDur = 1.0;
  const walk: AnimationClipSpec = {
    name: 'Walk',
    tracks: [
      createSampledTranslationTrack('Hips', walkDur, 16, (u) => [
        Math.sin(u * twoPi) * 0.018,
        hipsY - 0.018 + Math.abs(Math.cos(u * twoPi)) * 0.032,
        0,
      ]),
      createSampledTrack('Hips', walkDur, 16, (u) => [
        0,
        Math.sin(u * twoPi) * 0.07,
        Math.cos(u * twoPi) * 0.035,
      ]),
      createSampledTrack('Spine', walkDur, 16, (u) => [
        -0.06,
        -Math.sin(u * twoPi) * 0.06,
        -Math.cos(u * twoPi) * 0.025,
      ]),
      createSampledTrack('Chest', walkDur, 16, (u) => [
        -0.04,
        -Math.sin(u * twoPi) * 0.08,
        0,
      ]),
      createSampledTrack('Head', walkDur, 16, (u) => [
        0.06,
        Math.sin(u * twoPi) * 0.05,
        0,
      ]),
      // Left leg (+sin => swing forward -Z, knee bends negative)
      createSampledTrack('Thigh_L', walkDur, 16, (u) => [
        0.05 + Math.sin(u * twoPi) * 0.44,
        0,
        -0.02,
      ]),
      createSampledTrack('Shin_L', walkDur, 16, (u) => {
        // Bend knee on swing pass (cos > 0) and slight cushion on contact
        const swingKnee = Math.max(0, Math.cos(u * twoPi)) * 0.56;
        return [-0.10 - swingKnee, 0, 0];
      }),
      createSampledTrack('Foot_L', walkDur, 16, (u) => [
        Math.sin(u * twoPi - 0.4) * 0.20,
        0,
        0,
      ]),
      // Right leg (opposite phase)
      createSampledTrack('Thigh_R', walkDur, 16, (u) => [
        0.05 - Math.sin(u * twoPi) * 0.44,
        0,
        0.02,
      ]),
      createSampledTrack('Shin_R', walkDur, 16, (u) => {
        const swingKnee = Math.max(0, -Math.cos(u * twoPi)) * 0.56;
        return [-0.10 - swingKnee, 0, 0];
      }),
      createSampledTrack('Foot_R', walkDur, 16, (u) => [
        -Math.sin(u * twoPi - 0.4) * 0.20,
        0,
        0,
      ]),
      // Counter-swinging arms
      createSampledTrack('UpperArm_L', walkDur, 16, (u) => [
        -Math.sin(u * twoPi) * 0.38,
        0,
        -0.12,
      ]),
      createSampledTrack('Forearm_L', walkDur, 16, (u) => [
        0.34 + Math.max(0, -Math.sin(u * twoPi)) * 0.28,
        0,
        0,
      ]),
      createSampledTrack('UpperArm_R', walkDur, 16, (u) => [
        Math.sin(u * twoPi) * 0.38,
        0,
        0.12,
      ]),
      createSampledTrack('Forearm_R', walkDur, 16, (u) => [
        0.34 + Math.max(0, Math.sin(u * twoPi)) * 0.28,
        0,
        0,
      ]),
    ],
  };

  // 3. RUN (0.68s energetic forward-leaning athletic sprint)
  const runDur = 0.68;
  const run: AnimationClipSpec = {
    name: 'Run',
    tracks: [
      createSampledTranslationTrack('Hips', runDur, 16, (u) => [
        Math.sin(u * twoPi) * 0.02,
        hipsY - 0.045 + Math.abs(Math.cos(u * twoPi)) * 0.065,
        0,
      ]),
      createSampledTrack('Hips', runDur, 16, (u) => [
        -0.06,
        Math.sin(u * twoPi) * 0.10,
        Math.cos(u * twoPi) * 0.045,
      ]),
      createSampledTrack('Spine', runDur, 16, (u) => [
        -0.12,
        -Math.sin(u * twoPi) * 0.10,
        0,
      ]),
      createSampledTrack('Chest', runDur, 16, (u) => [
        -0.10,
        -Math.sin(u * twoPi) * 0.12,
        0,
      ]),
      createSampledTrack('Head', runDur, 16, () => [0.18, 0, 0]),
      createSampledTrack('Thigh_L', runDur, 16, (u) => [
        0.16 + Math.sin(u * twoPi) * 0.72,
        0,
        -0.02,
      ]),
      createSampledTrack('Shin_L', runDur, 16, (u) => [
        -0.18 - Math.max(0, Math.cos(u * twoPi)) * 0.92,
        0,
        0,
      ]),
      createSampledTrack('Foot_L', runDur, 16, (u) => [
        Math.sin(u * twoPi - 0.6) * 0.28,
        0,
        0,
      ]),
      createSampledTrack('Thigh_R', runDur, 16, (u) => [
        0.16 - Math.sin(u * twoPi) * 0.72,
        0,
        0.02,
      ]),
      createSampledTrack('Shin_R', runDur, 16, (u) => [
        -0.18 - Math.max(0, -Math.cos(u * twoPi)) * 0.92,
        0,
        0,
      ]),
      createSampledTrack('Foot_R', runDur, 16, (u) => [
        -Math.sin(u * twoPi - 0.6) * 0.28,
        0,
        0,
      ]),
      createSampledTrack('UpperArm_L', runDur, 16, (u) => [
        0.08 - Math.sin(u * twoPi) * 0.68,
        0,
        -0.16,
      ]),
      createSampledTrack('Forearm_L', runDur, 16, (u) => [
        0.92 + Math.max(0, -Math.sin(u * twoPi)) * 0.34,
        0,
        0,
      ]),
      createSampledTrack('UpperArm_R', runDur, 16, (u) => [
        0.08 + Math.sin(u * twoPi) * 0.68,
        0,
        0.16,
      ]),
      createSampledTrack('Forearm_R', runDur, 16, (u) => [
        0.92 + Math.max(0, Math.sin(u * twoPi)) * 0.34,
        0,
        0,
      ]),
    ],
  };

  // 4. JUMP (0.55s launch + mid-air tuck)
  const jumpDur = 0.55;
  const jump: AnimationClipSpec = {
    name: 'Jump',
    tracks: [
      createSampledTranslationTrack('Hips', jumpDur, 8, (u) => [
        0,
        hipsY + Math.sin(u * Math.PI) * 0.04,
        0,
      ]),
      createSampledTrack('Spine', jumpDur, 8, (u) => [-0.08 * Math.sin(u * Math.PI * 0.5), 0, 0]),
      createSampledTrack('Thigh_L', jumpDur, 8, (u) => [0.52 * Math.sin(u * Math.PI * 0.7), 0, -0.05]),
      createSampledTrack('Shin_L', jumpDur, 8, (u) => [-0.68 * Math.sin(u * Math.PI * 0.7), 0, 0]),
      createSampledTrack('Thigh_R', jumpDur, 8, (u) => [0.18 * Math.sin(u * Math.PI * 0.7), 0, 0.05]),
      createSampledTrack('Shin_R', jumpDur, 8, (u) => [-0.28 * Math.sin(u * Math.PI * 0.7), 0, 0]),
      createSampledTrack('UpperArm_L', jumpDur, 8, (u) => [
        0.65 * Math.sin(u * Math.PI * 0.7),
        0,
        -0.38 * Math.sin(u * Math.PI * 0.7) - 0.10,
      ]),
      createSampledTrack('Forearm_L', jumpDur, 8, () => [0.48, 0, 0]),
      createSampledTrack('UpperArm_R', jumpDur, 8, (u) => [
        0.55 * Math.sin(u * Math.PI * 0.7),
        0,
        0.38 * Math.sin(u * Math.PI * 0.7) + 0.10,
      ]),
      createSampledTrack('Forearm_R', jumpDur, 8, () => [0.42, 0, 0]),
    ],
  };

  // 5. FALL (0.9s poised mid-air balance loop)
  const fallDur = 0.9;
  const fall: AnimationClipSpec = {
    name: 'Fall',
    tracks: [
      createSampledTranslationTrack('Hips', fallDur, 12, (u) => [
        0,
        hipsY + 0.03 + Math.sin(u * twoPi) * 0.015,
        0,
      ]),
      createSampledTrack('Spine', fallDur, 12, (u) => [
        -0.08 + Math.sin(u * twoPi) * 0.03,
        0,
        0,
      ]),
      createSampledTrack('Thigh_L', fallDur, 12, (u) => [
        0.42 + Math.sin(u * twoPi) * 0.08,
        0,
        -0.08,
      ]),
      createSampledTrack('Shin_L', fallDur, 12, () => [-0.55, 0, 0]),
      createSampledTrack('Thigh_R', fallDur, 12, (u) => [
        0.16 - Math.sin(u * twoPi) * 0.08,
        0,
        0.08,
      ]),
      createSampledTrack('Shin_R', fallDur, 12, () => [-0.30, 0, 0]),
      createSampledTrack('UpperArm_L', fallDur, 12, (u) => [
        0.36 + Math.sin(u * twoPi) * 0.10,
        0,
        -0.46 - Math.cos(u * twoPi) * 0.08,
      ]),
      createSampledTrack('Forearm_L', fallDur, 12, () => [0.55, 0, 0]),
      createSampledTrack('UpperArm_R', fallDur, 12, (u) => [
        0.36 - Math.sin(u * twoPi) * 0.10,
        0,
        0.46 + Math.cos(u * twoPi) * 0.08,
      ]),
      createSampledTrack('Forearm_R', fallDur, 12, () => [0.55, 0, 0]),
    ],
  };

  // 6. LAND (0.42s knee compression recovery)
  const landDur = 0.42;
  const land: AnimationClipSpec = {
    name: 'Land',
    tracks: [
      createSampledTranslationTrack('Hips', landDur, 10, (u) => [
        0,
        hipsY - Math.sin(u * Math.PI) * 0.12,
        0,
      ]),
      createSampledTrack('Spine', landDur, 10, (u) => [-0.22 * Math.sin(u * Math.PI), 0, 0]),
      createSampledTrack('Thigh_L', landDur, 10, (u) => [0.46 * Math.sin(u * Math.PI), 0, -0.04]),
      createSampledTrack('Shin_L', landDur, 10, (u) => [-0.78 * Math.sin(u * Math.PI), 0, 0]),
      createSampledTrack('Thigh_R', landDur, 10, (u) => [0.46 * Math.sin(u * Math.PI), 0, 0.04]),
      createSampledTrack('Shin_R', landDur, 10, (u) => [-0.78 * Math.sin(u * Math.PI), 0, 0]),
      createSampledTrack('UpperArm_L', landDur, 10, (u) => [0.22 * Math.sin(u * Math.PI), 0, -0.25]),
      createSampledTrack('UpperArm_R', landDur, 10, (u) => [0.22 * Math.sin(u * Math.PI), 0, 0.25]),
    ],
  };

  // 7. INTERACT (0.65s right-arm reach toward console / node)
  const interactDur = 0.65;
  const interact: AnimationClipSpec = {
    name: 'Interact',
    tracks: [
      createSampledTrack('Spine', interactDur, 10, (u) => [
        -0.10 * Math.sin(u * Math.PI),
        0.14 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('Chest', interactDur, 10, (u) => [
        -0.08 * Math.sin(u * Math.PI),
        0.16 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('Head', interactDur, 10, (u) => [
        -0.06 * Math.sin(u * Math.PI),
        -0.12 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('UpperArm_R', interactDur, 10, (u) => [
        1.18 * Math.sin(u * Math.PI),
        0,
        0.10,
      ]),
      createSampledTrack('Forearm_R', interactDur, 10, (u) => [
        0.24 + 0.42 * Math.sin(u * Math.PI),
        0,
        0,
      ]),
      createSampledTrack('UpperArm_L', interactDur, 10, (u) => [
        -0.18 * Math.sin(u * Math.PI),
        0,
        -0.16,
      ]),
    ],
  };

  // 8. SCANNER (0.85s raise left holographic wrist computer clearly visible in 3P)
  const scannerDur = 0.85;
  const scanner: AnimationClipSpec = {
    name: 'Scanner',
    tracks: [
      createSampledTrack('Chest', scannerDur, 12, (u) => [
        -0.06 * Math.sin(u * Math.PI),
        0.18 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('Head', scannerDur, 12, (u) => [
        -0.22 * Math.sin(u * Math.PI),
        0.26 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('UpperArm_L', scannerDur, 12, (u) => [
        0.92 * Math.sin(u * Math.PI),
        0.25 * Math.sin(u * Math.PI),
        -0.18 - 0.38 * Math.sin(u * Math.PI),
      ]),
      createSampledTrack('Forearm_L', scannerDur, 12, (u) => [
        0.30 + 1.15 * Math.sin(u * Math.PI),
        -0.25 * Math.sin(u * Math.PI),
        0,
      ]),
      createSampledTrack('UpperArm_R', scannerDur, 12, (u) => [
        0.18 * Math.sin(u * Math.PI),
        0,
        0.22,
      ]),
    ],
  };

  // 9. INJURED IDLE (2.6s hunched weary breathing)
  const injuredDur = 2.6;
  const injured: AnimationClipSpec = {
    name: 'InjuredIdle',
    tracks: [
      createSampledTranslationTrack('Hips', injuredDur, 12, (u) => [
        0,
        hipsY - 0.03 + Math.sin(u * twoPi * 2) * 0.008,
        0,
      ]),
      createSampledTrack('Spine', injuredDur, 12, (u) => [
        -0.16 + Math.sin(u * twoPi * 2) * 0.025,
        0,
        0.04,
      ]),
      createSampledTrack('Chest', injuredDur, 12, (u) => [
        -0.12 + Math.sin(u * twoPi * 2 - 0.4) * 0.03,
        0.06,
        0.03,
      ]),
      createSampledTrack('Head', injuredDur, 12, (u) => [
        0.12 + Math.sin(u * twoPi) * 0.04,
        Math.sin(u * twoPi) * 0.06,
        -0.03,
      ]),
      createSampledTrack('UpperArm_R', injuredDur, 12, () => [0.36, -0.35, 0.08]),
      createSampledTrack('Forearm_R', injuredDur, 12, () => [0.95, 0.25, 0]),
      createSampledTrack('UpperArm_L', injuredDur, 12, (u) => [
        0.06 + Math.sin(u * twoPi) * 0.03,
        0,
        -0.16,
      ]),
      createSampledTrack('Forearm_L', injuredDur, 12, () => [0.28, 0, 0]),
      createSampledTrack('Thigh_L', injuredDur, 12, () => [0.12, 0, -0.04]),
      createSampledTrack('Shin_L', injuredDur, 12, () => [-0.22, 0, 0]),
      createSampledTrack('Thigh_R', injuredDur, 12, () => [0.06, 0, 0.04]),
      createSampledTrack('Shin_R', injuredDur, 12, () => [-0.14, 0, 0]),
    ],
  };

  return [idle, walk, run, jump, fall, land, interact, scanner, injured];
}

function minMaxVec3(flat: number[]): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < flat.length; i += 3) {
    const x = flat[i];
    const y = flat[i + 1];
    const z = flat[i + 2];
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  }
  return { min, max };
}

export function buildNova7AstronautGlb(): ArrayBuffer {
  const buckets = buildAstronautGeometryBuckets();
  const restWorld = computeRestWorldPositions();
  const buf = new BinaryBufferBuilder();

  const bufferViews: Array<Record<string, unknown>> = [];
  const accessors: Array<Record<string, unknown>> = [];

  const pushBufferView = (
    typed: ArrayBufferView,
    target?: number
  ): number => {
    const bv = buf.append(typed);
    const entry: Record<string, unknown> = {
      buffer: 0,
      byteOffset: bv.byteOffset,
      byteLength: bv.byteLength,
    };
    if (target !== undefined) entry.target = target;
    bufferViews.push(entry);
    return bufferViews.length - 1;
  };

  const pushAccessor = (
    bvIndex: number,
    componentType: number,
    count: number,
    type: string,
    min?: number[],
    max?: number[]
  ): number => {
    const acc: Record<string, unknown> = {
      bufferView: bvIndex,
      componentType,
      count,
      type,
    };
    if (min) acc.min = min;
    if (max) acc.max = max;
    accessors.push(acc);
    return accessors.length - 1;
  };

  // 1. Primitives (one per material bucket)
  const primitives: Array<Record<string, unknown>> = [];
  for (let matIdx = 0; matIdx < MATERIAL_ORDER.length; matIdx++) {
    const matId = MATERIAL_ORDER[matIdx];
    const bucket = buckets.get(matId)!;
    if (bucket.vertexCount === 0 || bucket.indices.length === 0) continue;

    const posArr = new Float32Array(bucket.positions);
    const normArr = new Float32Array(bucket.normals);
    const colArr = new Float32Array(bucket.colors);
    const jntArr = new Uint16Array(bucket.joints);
    const wgtArr = new Float32Array(bucket.weights);
    const useUint32Indices = bucket.vertexCount > 65535;
    const idxArr = useUint32Indices
      ? new Uint32Array(bucket.indices)
      : new Uint16Array(bucket.indices);

    const { min, max } = minMaxVec3(bucket.positions);

    const bvPos = pushBufferView(posArr, 34962);
    const bvNorm = pushBufferView(normArr, 34962);
    const bvCol = pushBufferView(colArr, 34962);
    const bvJnt = pushBufferView(jntArr, 34962);
    const bvWgt = pushBufferView(wgtArr, 34962);
    const bvIdx = pushBufferView(idxArr, 34963);

    const accPos = pushAccessor(bvPos, 5126, bucket.vertexCount, 'VEC3', min, max);
    const accNorm = pushAccessor(bvNorm, 5126, bucket.vertexCount, 'VEC3');
    const accCol = pushAccessor(bvCol, 5126, bucket.vertexCount, 'VEC3');
    const accJnt = pushAccessor(bvJnt, 5123, bucket.vertexCount, 'VEC4');
    const accWgt = pushAccessor(bvWgt, 5126, bucket.vertexCount, 'VEC4');
    const accIdx = pushAccessor(
      bvIdx,
      useUint32Indices ? 5125 : 5123,
      bucket.indices.length,
      'SCALAR'
    );

    primitives.push({
      attributes: {
        POSITION: accPos,
        NORMAL: accNorm,
        COLOR_0: accCol,
        JOINTS_0: accJnt,
        WEIGHTS_0: accWgt,
      },
      indices: accIdx,
      material: matIdx,
    });
  }

  // 2. Inverse Bind Matrices (column-major 4x4) for the 20 bones
  const invBind = new Float32Array(BONE_SPECS.length * 16);
  const tmpMat = new THREE.Matrix4();
  for (let i = 0; i < BONE_SPECS.length; i++) {
    const p = restWorld[BONE_SPECS[i].name];
    tmpMat.makeTranslation(-p.x, -p.y, -p.z);
    invBind.set(tmpMat.elements, i * 16);
  }
  const bvInvBind = pushBufferView(invBind);
  const accInvBind = pushAccessor(bvInvBind, 5126, BONE_SPECS.length, 'MAT4');

  // 3. Nodes:
  // 0: AstronautRoot -> children: [1 (SkinnedSuitMesh), 2 (Hips bone)]
  // 1: AstronautSkinnedMesh (mesh: 0, skin: 0)
  // 2..21: 20 Bone nodes
  // 22..29: 8 Socket nodes parented to respective bones
  const nodes: Array<Record<string, unknown>> = [
    { name: 'AstronautRoot', children: [1, 2] },
    { name: 'AstronautSuitMesh', mesh: 0, skin: 0 },
  ];

  const boneNodeIndex: Record<AstronautBoneName, number> = {} as Record<
    AstronautBoneName,
    number
  >;
  const boneChildren = new Map<AstronautBoneName, number[]>();
  for (const spec of BONE_SPECS) {
    boneChildren.set(spec.name, []);
    boneNodeIndex[spec.name] = nodes.length;
    nodes.push({
      name: spec.name,
      translation: [...spec.translation],
    });
  }
  for (const spec of BONE_SPECS) {
    if (spec.parent) {
      boneChildren.get(spec.parent)!.push(boneNodeIndex[spec.name]);
    }
  }
  for (const sock of SOCKET_SPECS) {
    const sockIdx = nodes.length;
    nodes.push({
      name: sock.name,
      translation: [...sock.translation],
    });
    boneChildren.get(sock.parent)!.push(sockIdx);
  }
  for (const spec of BONE_SPECS) {
    const children = boneChildren.get(spec.name)!;
    if (children.length > 0) {
      nodes[boneNodeIndex[spec.name]].children = children;
    }
  }

  // 4. Keyframed AnimationClips
  const animSpecs = buildAstronautAnimations();
  const animations: Array<Record<string, unknown>> = [];
  for (const clip of animSpecs) {
    const samplers: Array<Record<string, unknown>> = [];
    const channels: Array<Record<string, unknown>> = [];
    for (const track of clip.tracks) {
      const tArr = new Float32Array(track.times);
      const vArr = new Float32Array(track.values);
      const bvT = pushBufferView(tArr);
      const bvV = pushBufferView(vArr);
      const accT = pushAccessor(
        bvT,
        5126,
        track.times.length,
        'SCALAR',
        [track.times[0]],
        [track.times[track.times.length - 1]]
      );
      const accV = pushAccessor(
        bvV,
        5126,
        track.times.length,
        track.path === 'rotation' ? 'VEC4' : 'VEC3'
      );
      const samplerIdx = samplers.length;
      samplers.push({
        input: accT,
        interpolation: 'LINEAR',
        output: accV,
      });
      channels.push({
        sampler: samplerIdx,
        target: {
          node: boneNodeIndex[track.bone],
          path: track.path,
        },
      });
    }
    animations.push({
      name: clip.name,
      samplers,
      channels,
    });
  }

  const binary = buf.build();
  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'LostInOrbit-Stage2.0C.2-Nova7AstronautBuilder',
    },
    scene: 0,
    scenes: [{ name: 'Nova7AstronautScene', nodes: [0] }],
    nodes,
    materials: MATERIAL_ORDER.map((id) => {
      const m = MATERIAL_DEFINITIONS[id];
      const out: Record<string, unknown> = {
        name: m.name,
        pbrMetallicRoughness: {
          baseColorFactor: m.baseColorFactor,
          metallicFactor: m.metallicFactor,
          roughnessFactor: m.roughnessFactor,
        },
      };
      if (m.emissiveFactor) out.emissiveFactor = m.emissiveFactor;
      if (m.doubleSided) out.doubleSided = true;
      return out;
    }),
    meshes: [
      {
        name: 'Nova7EvaSuit',
        primitives,
      },
    ],
    skins: [
      {
        name: 'Nova7AstronautSkeleton',
        inverseBindMatrices: accInvBind,
        joints: BONE_SPECS.map((b) => boneNodeIndex[b.name]),
        skeleton: boneNodeIndex.Hips,
      },
    ],
    animations,
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews,
    accessors,
  };

  return packGlb(gltfJson, binary);
}
