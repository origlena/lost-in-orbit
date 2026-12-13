/**
 * Deterministic, pure-TypeScript glTF 2.0 / GLB test asset builders for Stage 2.0C.1.
 *
 * Produces spec-compliant binary `.glb` buffers and `.gltf` JSON documents with
 * zero DOM or Canvas dependencies so both Node unit tests and browser QA can verify
 * real `GLTFLoader` parsing, PBR materials, static instancing, skinned skeleton
 * instancing (`SkeletonUtils.clone`), `AnimationClip` playback, and error paths.
 */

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

  // GLB Header
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true); // version 2
  dv.setUint32(8, totalLength, true);

  // JSON chunk
  dv.setUint32(12, jsonChunkLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  u8.set(jsonBytesRaw, 20);
  for (let i = jsonBytesRaw.byteLength; i < jsonChunkLen; i++) {
    u8[20 + i] = 0x20; // space padding per glTF 2.0 spec
  }

  // BIN chunk
  const binHeaderOffset = 20 + jsonChunkLen;
  dv.setUint32(binHeaderOffset, binChunkLen, true);
  dv.setUint32(binHeaderOffset + 4, 0x004e4942, true); // 'BIN\0'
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

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Builds a clean, spec-compliant static GLB containing a 2-part sci-fi beacon
 * (metallic pedestal + emissive cyan crystal spire) with 2 distinct PBR materials
 * and 1 keyframed animation clip (`BeaconHover`).
 */
export function buildPipelineProbeGlb(): ArrayBuffer {
  const buf = new BinaryBufferBuilder();

  // Part 1: Octahedral pedestal / cube (8 vertices, 12 triangles = 36 indices)
  const basePos = new Float32Array([
    -0.5, 0.0, 0.5,   0.5, 0.0, 0.5,   0.5, 0.8, 0.5,  -0.5, 0.8, 0.5,
    -0.5, 0.0, -0.5,  0.5, 0.0, -0.5,  0.5, 0.8, -0.5, -0.5, 0.8, -0.5,
  ]);
  const baseIdx = new Uint16Array([
    0, 1, 2, 0, 2, 3, // front
    5, 4, 7, 5, 7, 6, // back
    4, 0, 3, 4, 3, 7, // left
    1, 5, 6, 1, 6, 2, // right
    3, 2, 6, 3, 6, 7, // top
    4, 5, 1, 4, 1, 0, // bottom
  ]);

  // Part 2: Floating cyan crystal diamond (6 vertices, 8 triangles = 24 indices)
  const spirePos = new Float32Array([
    0.0, 1.0, 0.0,    // bottom tip
    0.35, 1.55, 0.0,  // +X
    0.0, 1.55, 0.35,  // +Z
    -0.35, 1.55, 0.0, // -X
    0.0, 1.55, -0.35, // -Z
    0.0, 2.2, 0.0,    // top tip
  ]);
  const spireIdx = new Uint16Array([
    0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4,
    5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1,
  ]);

  // Animation clip 1 ("BeaconHover"): vertical bob + Y spin over 2.0 seconds
  const animTimes = new Float32Array([0.0, 0.5, 1.0, 1.5, 2.0]);
  const animTranslations = new Float32Array([
    0.0, 0.0, 0.0,
    0.0, 0.25, 0.0,
    0.0, 0.4, 0.0,
    0.0, 0.25, 0.0,
    0.0, 0.0, 0.0,
  ]);
  const animRotations = new Float32Array([
    0, 0, 0, 1,
    0, 0.7071068, 0, 0.7071068,
    0, 1, 0, 0,
    0, -0.7071068, 0, 0.7071068,
    0, 0, 0, 1,
  ]);

  // Animation clip 2 ("Pulse"): subtle scale pulse over 1.0 second
  const pulseTimes = new Float32Array([0.0, 0.5, 1.0]);
  const pulseScales = new Float32Array([
    1.0, 1.0, 1.0,
    1.2, 1.2, 1.2,
    1.0, 1.0, 1.0,
  ]);

  const bvBasePos = buf.append(basePos);
  const bvBaseIdx = buf.append(baseIdx);
  const bvSpirePos = buf.append(spirePos);
  const bvSpireIdx = buf.append(spireIdx);
  const bvAnimTime = buf.append(animTimes);
  const bvAnimTrans = buf.append(animTranslations);
  const bvAnimRot = buf.append(animRotations);
  const bvPulseTime = buf.append(pulseTimes);
  const bvPulseScale = buf.append(pulseScales);

  const binary = buf.build();

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'LostInOrbit-Stage2.0C.1-Fixture',
    },
    scene: 0,
    scenes: [{ name: 'PipelineProbeScene', nodes: [0] }],
    nodes: [
      { name: 'BeaconRoot', children: [1, 2] },
      { name: 'TitaniumPedestal', mesh: 0 },
      { name: 'AetherCrystal', mesh: 1 },
    ],
    materials: [
      {
        name: 'TitaniumHullMat',
        pbrMetallicRoughness: {
          baseColorFactor: [0.76, 0.82, 0.89, 1.0],
          metallicFactor: 0.78,
          roughnessFactor: 0.34,
        },
      },
      {
        name: 'AetherEmissiveMat',
        pbrMetallicRoughness: {
          baseColorFactor: [0.22, 0.76, 0.98, 1.0],
          metallicFactor: 0.15,
          roughnessFactor: 0.18,
        },
        emissiveFactor: [0.14, 0.68, 0.95],
      },
    ],
    meshes: [
      {
        name: 'PedestalMesh',
        primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }],
      },
      {
        name: 'CrystalMesh',
        primitives: [{ attributes: { POSITION: 2 }, indices: 3, material: 1 }],
      },
    ],
    animations: [
      {
        name: 'BeaconHover',
        samplers: [
          { input: 4, interpolation: 'LINEAR', output: 5 },
          { input: 4, interpolation: 'LINEAR', output: 6 },
        ],
        channels: [
          { sampler: 0, target: { node: 2, path: 'translation' } },
          { sampler: 1, target: { node: 2, path: 'rotation' } },
        ],
      },
      {
        name: 'Pulse',
        samplers: [{ input: 7, interpolation: 'LINEAR', output: 8 }],
        channels: [{ sampler: 0, target: { node: 2, path: 'scale' } }],
      },
    ],
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: bvBasePos.byteOffset, byteLength: bvBasePos.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvBaseIdx.byteOffset, byteLength: bvBaseIdx.byteLength, target: 34963 },
      { buffer: 0, byteOffset: bvSpirePos.byteOffset, byteLength: bvSpirePos.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvSpireIdx.byteOffset, byteLength: bvSpireIdx.byteLength, target: 34963 },
      { buffer: 0, byteOffset: bvAnimTime.byteOffset, byteLength: bvAnimTime.byteLength },
      { buffer: 0, byteOffset: bvAnimTrans.byteOffset, byteLength: bvAnimTrans.byteLength },
      { buffer: 0, byteOffset: bvAnimRot.byteOffset, byteLength: bvAnimRot.byteLength },
      { buffer: 0, byteOffset: bvPulseTime.byteOffset, byteLength: bvPulseTime.byteLength },
      { buffer: 0, byteOffset: bvPulseScale.byteOffset, byteLength: bvPulseScale.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-0.5, 0, -0.5], max: [0.5, 0.8, 0.5] },
      { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
      { bufferView: 2, componentType: 5126, count: 6, type: 'VEC3', min: [-0.35, 1.0, -0.35], max: [0.35, 2.2, 0.35] },
      { bufferView: 3, componentType: 5123, count: 24, type: 'SCALAR' },
      { bufferView: 4, componentType: 5126, count: 5, type: 'SCALAR', min: [0.0], max: [2.0] },
      { bufferView: 5, componentType: 5126, count: 5, type: 'VEC3' },
      { bufferView: 6, componentType: 5126, count: 5, type: 'VEC4' },
      { bufferView: 7, componentType: 5126, count: 3, type: 'SCALAR', min: [0.0], max: [1.0] },
      { bufferView: 8, componentType: 5126, count: 3, type: 'VEC3' },
    ],
  };

  return packGlb(gltfJson, binary);
}

/**
 * Builds a minimal valid static `.gltf` JSON string (embedded base64 data URI)
 * with no animations (verifies static props pass validation cleanly).
 */
export function buildStaticGltfJson(): string {
  const buf = new BinaryBufferBuilder();
  const pos = new Float32Array([
    -0.5, 0, 0,
    0.5, 0, 0,
    0, 1.0, 0,
  ]);
  const idx = new Uint16Array([0, 1, 2]);
  const bvPos = buf.append(pos);
  const bvIdx = buf.append(idx);
  const bin = buf.build();
  const dataUri = `data:application/octet-stream;base64,${uint8ToBase64(bin)}`;

  return JSON.stringify({
    asset: { version: '2.0', generator: 'LostInOrbit-StaticGltf-Fixture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'StaticShard', mesh: 0 }],
    materials: [
      {
        name: 'ShardIceMat',
        pbrMetallicRoughness: {
          baseColorFactor: [0.7, 0.9, 1.0, 1.0],
          metallicFactor: 0.05,
          roughnessFactor: 0.25,
        },
      },
    ],
    meshes: [
      {
        name: 'ShardMesh',
        primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }],
      },
    ],
    buffers: [{ uri: dataUri, byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: bvPos.byteOffset, byteLength: bvPos.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvIdx.byteOffset, byteLength: bvIdx.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-0.5, 0, 0], max: [0.5, 1, 0] },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
  });
}

/**
 * Builds a rigged, skinned GLB (`SkinnedMesh` + 2-bone skeleton + 2 clips: `Idle` & `Wave`)
 * to verify `SkeletonUtils.clone` independent bone/skeleton instancing and AnimationController.
 */
export function buildSkinnedRigGlb(): ArrayBuffer {
  const buf = new BinaryBufferBuilder();

  const positions = new Float32Array([
    -0.25, 0.0, 0.0,
     0.25, 0.0, 0.0,
    -0.25, 1.0, 0.0,
     0.25, 1.0, 0.0,
    -0.2,  2.0, 0.0,
     0.2,  2.0, 0.0,
  ]);
  const indices = new Uint16Array([
    0, 1, 2, 1, 3, 2,
    2, 3, 4, 3, 5, 4,
  ]);
  const joints = new Uint16Array([
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 1, 0, 0,
    0, 1, 0, 0,
    1, 0, 0, 0,
    1, 0, 0, 0,
  ]);
  const weights = new Float32Array([
    1, 0, 0, 0,
    1, 0, 0, 0,
    0.5, 0.5, 0, 0,
    0.5, 0.5, 0, 0,
    1, 0, 0, 0,
    1, 0, 0, 0,
  ]);
  // Two identity-ish column-major inverse bind matrices (Bone0 at y=0, Bone1 at y=1)
  const invBind = new Float32Array([
    1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, 0, 0, 1,
    1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, -1, 0, 1,
  ]);

  const times = new Float32Array([0.0, 0.5, 1.0]);
  const idleQuat = new Float32Array([
    0, 0, 0, 1,
    0, 0, 0.0871557, 0.9961947, // ~10 deg Z
    0, 0, 0, 1,
  ]);
  const waveQuat = new Float32Array([
    0, 0, 0, 1,
    0, 0, 0.3826834, 0.9238795, // ~45 deg Z
    0, 0, 0, 1,
  ]);

  const bvPos = buf.append(positions);
  const bvIdx = buf.append(indices);
  const bvJoints = buf.append(joints);
  const bvWeights = buf.append(weights);
  const bvInvBind = buf.append(invBind);
  const bvTimes = buf.append(times);
  const bvIdle = buf.append(idleQuat);
  const bvWave = buf.append(waveQuat);
  const bin = buf.build();

  const gltfJson = {
    asset: { version: '2.0', generator: 'LostInOrbit-SkinnedRig-Fixture' },
    scene: 0,
    scenes: [{ name: 'SkinnedRigScene', nodes: [0] }],
    nodes: [
      { name: 'RigRoot', children: [1, 2] },
      { name: 'SkinnedBody', mesh: 0, skin: 0 },
      { name: 'BoneRoot', translation: [0, 0, 0], children: [3] },
      { name: 'BoneTip', translation: [0, 1, 0] },
    ],
    skins: [
      {
        name: 'TwoBoneSkin',
        inverseBindMatrices: 4,
        joints: [2, 3],
        skeleton: 2,
      },
    ],
    materials: [
      {
        name: 'EvaSuitMat',
        pbrMetallicRoughness: {
          baseColorFactor: [0.9, 0.92, 0.95, 1.0],
          metallicFactor: 0.2,
          roughnessFactor: 0.45,
        },
      },
    ],
    meshes: [
      {
        name: 'SkinnedMesh',
        primitives: [
          {
            attributes: { POSITION: 0, JOINTS_0: 2, WEIGHTS_0: 3 },
            indices: 1,
            material: 0,
          },
        ],
      },
    ],
    animations: [
      {
        name: 'Idle',
        samplers: [{ input: 5, interpolation: 'LINEAR', output: 6 }],
        channels: [{ sampler: 0, target: { node: 3, path: 'rotation' } }],
      },
      {
        name: 'Wave',
        samplers: [{ input: 5, interpolation: 'LINEAR', output: 7 }],
        channels: [{ sampler: 0, target: { node: 3, path: 'rotation' } }],
      },
    ],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: bvPos.byteOffset, byteLength: bvPos.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvIdx.byteOffset, byteLength: bvIdx.byteLength, target: 34963 },
      { buffer: 0, byteOffset: bvJoints.byteOffset, byteLength: bvJoints.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvWeights.byteOffset, byteLength: bvWeights.byteLength, target: 34962 },
      { buffer: 0, byteOffset: bvInvBind.byteOffset, byteLength: bvInvBind.byteLength },
      { buffer: 0, byteOffset: bvTimes.byteOffset, byteLength: bvTimes.byteLength },
      { buffer: 0, byteOffset: bvIdle.byteOffset, byteLength: bvIdle.byteLength },
      { buffer: 0, byteOffset: bvWave.byteOffset, byteLength: bvWave.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 6, type: 'VEC3', min: [-0.25, 0, 0], max: [0.25, 2, 0] },
      { bufferView: 1, componentType: 5123, count: 12, type: 'SCALAR' },
      { bufferView: 2, componentType: 5123, count: 6, type: 'VEC4' },
      { bufferView: 3, componentType: 5126, count: 6, type: 'VEC4' },
      { bufferView: 4, componentType: 5126, count: 2, type: 'MAT4' },
      { bufferView: 5, componentType: 5126, count: 3, type: 'SCALAR', min: [0.0], max: [1.0] },
      { bufferView: 6, componentType: 5126, count: 3, type: 'VEC4' },
      { bufferView: 7, componentType: 5126, count: 3, type: 'VEC4' },
    ],
  };

  return packGlb(gltfJson, bin);
}

/**
 * Builds a deliberately corrupt GLB payload to verify graceful loader error handling.
 */
export function buildCorruptGlbBuffer(): ArrayBuffer {
  const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x00, 0x11, 0x22, 0x33]);
  return bytes.buffer;
}

/**
 * Builds a glTF JSON declaring `KHR_draco_mesh_compression` to test the diagnostic
 * error when Draco is not configured.
 */
export function buildDracoDeclaredGltfJson(): string {
  return JSON.stringify({
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_draco_mesh_compression'],
    extensionsRequired: ['KHR_draco_mesh_compression'],
    scene: 0,
    scenes: [{ nodes: [] }],
  });
}

/**
 * Tiny valid 1x1 cyan PNG data URI for texture tests.
 */
export const TINY_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
