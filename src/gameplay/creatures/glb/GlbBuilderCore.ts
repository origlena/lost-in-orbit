/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

/**
 * Reusable pure-TypeScript glTF 2.0 binary (`.glb`) assembly core for NOVA-7
 * rigged & skinned alien creature assets (Stage 2.0C.3).
 *
 * Conventions:
 * - Forward faces +Z (matching CreatureMovementSystem yaw = 0 forward: vx = sin(yaw), vz = cos(yaw)).
 * - Ground/subterranean creatures have bottom-center pivot at y = 0.00.
 * - Floating/aerial creatures have geometric center near y = 0.00.
 * - All animations are strictly in-place (zero horizontal root motion).
 */

export interface GlbMaterialDef {
  name: string;
  baseColorFactor: [number, number, number, number];
  metallicFactor: number;
  roughnessFactor: number;
  emissiveFactor?: [number, number, number];
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  doubleSided?: boolean;
}

export interface GlbBoneSpec {
  name: string;
  parent: string | null;
  translation: [number, number, number];
}

export interface GlbAnimTrack {
  bone: string;
  path: 'rotation' | 'translation' | 'scale';
  times: number[];
  values: number[];
}

export interface GlbAnimClipSpec {
  name: string;
  tracks: GlbAnimTrack[];
}

export type SkinWeightResolver = (
  wx: number,
  wy: number,
  wz: number
) => {
  joints: [number, number, number, number];
  weights: [number, number, number, number];
};

export type VertexAoResolver = (
  wx: number,
  wy: number,
  wz: number,
  nx: number,
  ny: number,
  nz: number
) => [number, number, number];

export interface PrimitiveBucket {
  positions: number[];
  normals: number[];
  colors: number[];
  joints: number[];
  weights: number[];
  indices: number[];
  vertexCount: number;
}

export function createBucket(): PrimitiveBucket {
  return {
    positions: [],
    normals: [],
    colors: [],
    joints: [],
    weights: [],
    indices: [],
    vertexCount: 0,
  };
}

export function defaultOrganicAo(
  _wx: number,
  wy: number,
  _wz: number,
  _nx: number,
  ny: number,
  _nz: number
): [number, number, number] {
  const sky = Math.max(0, Math.min(1, ny * 0.5 + 0.5));
  const heightBoost = Math.max(0, Math.min(1, (wy + 0.6) * 0.35));
  const shade = 0.58 + sky * 0.3 + heightBoost * 0.12;
  const c = Math.max(0.45, Math.min(1.0, shade));
  return [c, c, c];
}

export function createCrystallineAo(
  tintR = 0.94,
  tintG = 0.98,
  tintB = 1.0
): VertexAoResolver {
  return (_wx, _wy, _wz, nx, ny, nz) => {
    const facet = 0.68 + Math.abs(ny) * 0.22 + Math.abs(nx * 0.5 + nz * 0.5) * 0.1;
    const c = Math.max(0.55, Math.min(1.0, facet));
    return [c * tintR, c * tintG, c * tintB];
  };
}

export function rigidWeight(boneIndex: number): SkinWeightResolver {
  return () => ({
    joints: [boneIndex, 0, 0, 0],
    weights: [1, 0, 0, 0],
  });
}

export function axisBlendWeight(
  boneA: number,
  coordA: number,
  boneB: number,
  coordB: number,
  axis: 'x' | 'y' | 'z'
): SkinWeightResolver {
  const span = coordB - coordA || 1e-4;
  return (wx, wy, wz) => {
    const v = axis === 'x' ? wx : axis === 'y' ? wy : wz;
    const t = Math.max(0, Math.min(1, (v - coordA) / span));
    const s = t * t * (3 - 2 * t);
    return {
      joints: [boneA, boneB, 0, 0],
      weights: [1 - s, s, 0, 0],
    };
  };
}

export function matCompose(
  pos: [number, number, number],
  rotEuler: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotEuler[0], rotEuler[1], rotEuler[2], 'XYZ')
  );
  return new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    q,
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
}

/**
 * Adds a Three.js BufferGeometry into a material bucket, transforming vertices
 * and normals into bind-pose world space and baking vertex AO + skin weights.
 */
export function addGeometryToBucket(
  bucket: PrimitiveBucket,
  geometry: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  weightResolver: SkinWeightResolver,
  aoResolver: VertexAoResolver = defaultOrganicAo,
  disposeAfter = true
): void {
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const indexAttr = geometry.getIndex();

  const normalMat = new THREE.Matrix3().getNormalMatrix(matrix);
  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const baseVertex = bucket.vertexCount;

  for (let i = 0; i < posAttr.count; i++) {
    vPos.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
    vNorm.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
    if (!Number.isFinite(vNorm.x) || !Number.isFinite(vNorm.y) || !Number.isFinite(vNorm.z)) {
      vNorm.set(0, 1, 0);
    }

    bucket.positions.push(vPos.x, vPos.y, vPos.z);
    bucket.normals.push(vNorm.x, vNorm.y, vNorm.z);

    const col = aoResolver(vPos.x, vPos.y, vPos.z, vNorm.x, vNorm.y, vNorm.z);
    bucket.colors.push(col[0], col[1], col[2]);

    const sw = weightResolver(vPos.x, vPos.y, vPos.z);
    const wSum = sw.weights[0] + sw.weights[1] + sw.weights[2] + sw.weights[3] || 1;
    bucket.joints.push(sw.joints[0], sw.joints[1], sw.joints[2], sw.joints[3]);
    bucket.weights.push(
      sw.weights[0] / wSum,
      sw.weights[1] / wSum,
      sw.weights[2] / wSum,
      sw.weights[3] / wSum
    );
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
}

/**
 * Creates a sculpted elongated organic hull using a LatheGeometry revolved around
 * Y, then oriented or squashed via matrix transform.
 */
export function makeLatheHull(
  profile: ReadonlyArray<[number, number]>,
  segments = 12
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an asymmetric faceted alien crystal spire with flat-shaded crystalline faces
 * (pointed apex + faceted shoulder + tapered root).
 */
export function makeCrystalSpire(
  radius: number,
  height: number,
  sides = 5,
  taperBase = 0.65
): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * taperBase, height * 0.08),
    new THREE.Vector2(radius, height * 0.36),
    new THREE.Vector2(radius * 0.72, height * 0.74),
    new THREE.Vector2(0.001, height),
  ];
  const indexed = new THREE.LatheGeometry(pts, sides);
  const faceted = indexed.toNonIndexed();
  indexed.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

/**
 * Creates a beveled 2D silhouette extruded along Z, centered on Z = 0.
 * Ideal for aerodynamic wings, fins, dorsal crests, armor ridges, and tail flukes.
 */
export function makeBeveledFin(
  points: ReadonlyArray<[number, number]>,
  depth: number,
  bevelThickness = 0.025,
  bevelSize = 0.02,
  bevelSegments = 2
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth curved organic tube along 3D control points with tapered radius.
 */
export function makeTaperedTube(
  controlPoints: ReadonlyArray<[number, number, number]>,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 10,
  radialSegments = 7
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const r = radiusStart + (radiusEnd - radiusStart) * t;
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);

    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      v.copy(pt)
        .addScaledVector(n, cos * r)
        .addScaledVector(b, sin * r);
      positions.push(v.x, v.y, v.z);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const nextJ = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const bIdx = (i + 1) * radialSegments + j;
      const c = (i + 1) * radialSegments + nextJ;
      const d = i * radialSegments + nextJ;
      indices.push(a, bIdx, d);
      indices.push(bIdx, c, d);
    }
  }

  // Cap tip
  const tipCenterIdx = positions.length / 3;
  curve.getPointAt(1, pt);
  positions.push(pt.x, pt.y, pt.z);
  const lastRingStart = tubularSegments * radialSegments;
  for (let j = 0; j < radialSegments; j++) {
    const nextJ = (j + 1) % radialSegments;
    indices.push(lastRingStart + j, tipCenterIdx, lastRingStart + nextJ);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function quatFromEuler(rx: number, ry: number, rz: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

export function makeRotTrack(
  bone: string,
  duration: number,
  samples: number,
  fn: (phase: number) => [number, number, number]
): GlbAnimTrack {
  const times: number[] = [];
  const values: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const phase = i / samples;
    times.push(Number((phase * duration).toFixed(4)));
    const [rx, ry, rz] = fn(phase);
    const q = quatFromEuler(rx, ry, rz);
    values.push(q[0], q[1], q[2], q[3]);
  }
  return { bone, path: 'rotation', times, values };
}

export function makeTransTrack(
  bone: string,
  base: [number, number, number],
  duration: number,
  samples: number,
  fn: (phase: number) => [number, number, number]
): GlbAnimTrack {
  const times: number[] = [];
  const values: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const phase = i / samples;
    times.push(Number((phase * duration).toFixed(4)));
    const [dx, dy, dz] = fn(phase);
    values.push(base[0] + dx, base[1] + dy, base[2] + dz);
  }
  return { bone, path: 'translation', times, values };
}

export function makeScaleTrack(
  bone: string,
  duration: number,
  samples: number,
  fn: (phase: number) => [number, number, number]
): GlbAnimTrack {
  const times: number[] = [];
  const values: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const phase = i / samples;
    times.push(Number((phase * duration).toFixed(4)));
    const [sx, sy, sz] = fn(phase);
    values.push(sx, sy, sz);
  }
  return { bone, path: 'scale', times, values };
}

export function computeBoneWorldPositions(
  bones: readonly GlbBoneSpec[]
): Record<string, THREE.Vector3> {
  const out: Record<string, THREE.Vector3> = {};
  for (const spec of bones) {
    const local = new THREE.Vector3(
      spec.translation[0],
      spec.translation[1],
      spec.translation[2]
    );
    if (spec.parent && out[spec.parent]) {
      out[spec.name] = out[spec.parent].clone().add(local);
    } else {
      out[spec.name] = local;
    }
  }
  return out;
}

class BinaryBufferBuilder {
  private chunks: Uint8Array[] = [];
  private offset = 0;

  public append(typed: ArrayBufferView): { byteOffset: number; byteLength: number } {
    const pad = (4 - (this.offset % 4)) % 4;
    if (pad > 0) {
      this.chunks.push(new Uint8Array(pad));
      this.offset += pad;
    }
    const byteOffset = this.offset;
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    this.chunks.push(copy);
    this.offset += copy.byteLength;
    return { byteOffset, byteLength: copy.byteLength };
  }

  public build(): Uint8Array {
    const pad = (4 - (this.offset % 4)) % 4;
    const total = this.offset + pad;
    const out = new Uint8Array(total);
    let cursor = 0;
    for (const c of this.chunks) {
      out.set(c, cursor);
      cursor += c.byteLength;
    }
    return out;
  }
}

function minMaxVec3(arr: number[]): { min: [number, number, number]; max: [number, number, number] } {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < arr.length; i += 3) {
    const x = arr[i],
      y = arr[i + 1],
      z = arr[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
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

export interface AssembleCreatureGlbInput {
  speciesName: string;
  bones: readonly GlbBoneSpec[];
  materials: readonly GlbMaterialDef[];
  buckets: readonly PrimitiveBucket[];
  animations: readonly GlbAnimClipSpec[];
}

export function assembleSkinnedCreatureGlb(input: AssembleCreatureGlbInput): ArrayBuffer {
  const { speciesName, bones, materials, buckets, animations: animSpecs } = input;
  const buf = new BinaryBufferBuilder();
  const bufferViews: Array<Record<string, unknown>> = [];
  const accessors: Array<Record<string, unknown>> = [];

  const pushBufferView = (typed: ArrayBufferView, target?: number): number => {
    const { byteOffset, byteLength } = buf.append(typed);
    const idx = bufferViews.length;
    const bv: Record<string, unknown> = { buffer: 0, byteOffset, byteLength };
    if (target !== undefined) bv.target = target;
    bufferViews.push(bv);
    return idx;
  };

  const pushAccessor = (
    bufferView: number,
    componentType: number,
    count: number,
    type: 'SCALAR' | 'VEC3' | 'VEC4' | 'MAT4',
    min?: number[],
    max?: number[]
  ): number => {
    const idx = accessors.length;
    const acc: Record<string, unknown> = {
      bufferView,
      componentType,
      count,
      type,
    };
    if (min) acc.min = min;
    if (max) acc.max = max;
    accessors.push(acc);
    return idx;
  };

  // 1. Mesh primitives (one per material bucket)
  const primitives: Array<Record<string, unknown>> = [];
  for (let matIdx = 0; matIdx < materials.length; matIdx++) {
    const bucket = buckets[matIdx];
    if (!bucket || bucket.vertexCount === 0) continue;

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

  // 2. Inverse Bind Matrices
  const restWorld = computeBoneWorldPositions(bones);
  const invBind = new Float32Array(bones.length * 16);
  const tmpMat = new THREE.Matrix4();
  for (let i = 0; i < bones.length; i++) {
    const p = restWorld[bones[i].name];
    tmpMat.makeTranslation(-p.x, -p.y, -p.z);
    invBind.set(tmpMat.elements, i * 16);
  }
  const bvInvBind = pushBufferView(invBind);
  const accInvBind = pushAccessor(bvInvBind, 5126, bones.length, 'MAT4');

  // 3. Node tree: 0=CreatureRoot -> [1 (SkinnedMesh), 2 (RootBone)]
  const nodes: Array<Record<string, unknown>> = [
    { name: `${speciesName}Root`, children: [1, 2] },
    { name: `${speciesName}SkinnedMesh`, mesh: 0, skin: 0 },
  ];

  const boneNodeIndex: Record<string, number> = {};
  const boneChildren = new Map<string, number[]>();
  for (const spec of bones) {
    boneChildren.set(spec.name, []);
    boneNodeIndex[spec.name] = nodes.length;
    nodes.push({
      name: spec.name,
      translation: [...spec.translation],
    });
  }
  for (const spec of bones) {
    if (spec.parent && boneChildren.has(spec.parent)) {
      boneChildren.get(spec.parent)!.push(boneNodeIndex[spec.name]);
    }
  }
  for (const spec of bones) {
    const children = boneChildren.get(spec.name)!;
    if (children.length > 0) {
      nodes[boneNodeIndex[spec.name]].children = children;
    }
  }

  // 4. Keyframed AnimationClips
  const animations: Array<Record<string, unknown>> = [];
  for (const clip of animSpecs) {
    const samplers: Array<Record<string, unknown>> = [];
    const channels: Array<Record<string, unknown>> = [];
    for (const track of clip.tracks) {
      const targetNode = boneNodeIndex[track.bone];
      if (targetNode === undefined) continue;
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
          node: targetNode,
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
      generator: 'LostInOrbit-Stage2.0C.3-Nova7CreatureBuilder',
    },
    scene: 0,
    scenes: [{ name: `${speciesName}Scene`, nodes: [0] }],
    nodes,
    materials: materials.map((m) => {
      const out: Record<string, unknown> = {
        name: m.name,
        pbrMetallicRoughness: {
          baseColorFactor: m.baseColorFactor,
          metallicFactor: m.metallicFactor,
          roughnessFactor: m.roughnessFactor,
        },
      };
      if (m.emissiveFactor) out.emissiveFactor = m.emissiveFactor;
      if (m.alphaMode && m.alphaMode !== 'OPAQUE') out.alphaMode = m.alphaMode;
      if (m.doubleSided) out.doubleSided = true;
      return out;
    }),
    meshes: [
      {
        name: `${speciesName}Body`,
        primitives,
      },
    ],
    skins: [
      {
        name: `${speciesName}Skeleton`,
        inverseBindMatrices: accInvBind,
        joints: bones.map((b) => boneNodeIndex[b.name]),
        skeleton: boneNodeIndex[bones[0].name],
      },
    ],
    animations,
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews,
    accessors,
  };

  return packGlb(gltfJson, binary);
}
