/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

/**
 * Pure-TypeScript glTF 2.0 binary (`.glb`) assembly core for NOVA-7
 * Stage 2.0C.4.1 procedurally generated environment assets.
 *
 * Conventions:
 * - Bottom-center pivot at y = 0.00 so every formation/prop sits flush on terrain.
 * - Triplanar-style UVs (`TEXCOORD_0`) so detail normal & roughness maps tile without pole stretching.
 * - Baked vertex AO + frost/crevice tinting (`COLOR_0`) for stylized sci-fi realism.
 * - Honest glTF generator metadata (`LOST-IN-ORBIT-2.0C.4.1-ProceduralEnvBuilder`).
 */

export interface EnvGlbMaterialDef {
  name: string;
  baseColorFactor: [number, number, number, number];
  metallicFactor: number;
  roughnessFactor: number;
  emissiveFactor?: [number, number, number];
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  doubleSided?: boolean;
}

export interface EnvPrimitiveBucket {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
  vertexCount: number;
}

export type EnvVertexColorResolver = (
  wx: number,
  wy: number,
  wz: number,
  nx: number,
  ny: number,
  nz: number
) => [number, number, number];

export function createEnvBucket(): EnvPrimitiveBucket {
  return {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    indices: [],
    vertexCount: 0,
  };
}

export function composeTransform(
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
 * Deterministic 3D pseudo-noise for irregular geological displacement.
 */
export function geoNoise3D(x: number, y: number, z: number, seed: number): number {
  const s1 = Math.sin(x * 2.13 + y * 1.71 + z * 2.47 + seed * 1.37);
  const s2 = Math.cos(x * 3.89 - y * 2.93 + z * 1.63 + seed * 2.91);
  const s3 = Math.sin(x * 6.41 + y * 5.27 - z * 5.83 + seed * 4.19);
  const s4 = Math.cos(x * 1.21 + y * 4.11 + z * 1.33 - seed * 0.73);
  return s1 * 0.36 + s2 * 0.28 + s3 * 0.16 + s4 * 0.2;
}

/**
 * Builds an irregular sculpted rock/ice boulder geometry using layered directional
 * ridge & strata displacement, flattened ground contact base, and angular geological facets.
 */
export function buildDisplacedRockGeometry(options: {
  seed: number;
  radiusX: number;
  radiusY: number;
  radiusZ: number;
  detail: number;
  ridgeStrength: number;
  strataStrength: number;
  flattenBottom?: boolean;
  angularity?: number;
}): THREE.BufferGeometry {
  const {
    seed,
    radiusX,
    radiusY,
    radiusZ,
    detail,
    ridgeStrength,
    strataStrength,
    flattenBottom = true,
    angularity = 0.28,
  } = options;

  const baseGeo = new THREE.IcosahedronGeometry(1.0, detail);
  // Convert to non-indexed for crisp geological facet shading where desired
  const geo =
    angularity > 0.15 && baseGeo.index !== null
      ? baseGeo.toNonIndexed()
      : baseGeo;
  if (geo !== baseGeo) baseGeo.dispose();

  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();

    const n1 = geoNoise3D(dir.x * 1.4, dir.y * 1.4, dir.z * 1.4, seed);
    const n2 = 1 - Math.abs(geoNoise3D(dir.x * 2.8, dir.y * 2.6, dir.z * 2.8, seed + 17));
    const strata = Math.sin(dir.y * 7.5 + n1 * 2.2) * strataStrength;

    let disp = 1.0 + n1 * ridgeStrength + (n2 - 0.5) * ridgeStrength * 0.85 + strata;

    // Subtle directional wind-sculpting asymmetry
    disp += (dir.x * 0.08 - dir.z * 0.06) * Math.sin(seed);

    let px = dir.x * radiusX * disp;
    let py = dir.y * radiusY * disp;
    let pz = dir.z * radiusZ * disp;

    // Broaden base slightly and flatten underside for natural ground embedding
    if (flattenBottom) {
      if (py < -radiusY * 0.35) {
        py = -radiusY * 0.35 + (py + radiusY * 0.35) * 0.15;
      }
      if (dir.y < 0) {
        const spread = 1 + Math.abs(dir.y) * 0.18;
        px *= spread;
        pz *= spread;
      }
    }

    pos.setXYZ(i, px, py, pz);
  }

  // Shift so bottom sits flush at y = 0
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted faceted quartz/Aether crystal prism with tapered hexagonal/pentagonal
 * shaft and an asymmetric slanted termination tip (no primitive cones).
 */
export function buildFacetedCrystalPrism(options: {
  radiusBottom: number;
  radiusTop: number;
  shaftHeight: number;
  tipHeight: number;
  sides?: number;
  slantX?: number;
  slantZ?: number;
}): THREE.BufferGeometry {
  const {
    radiusBottom,
    radiusTop,
    shaftHeight,
    tipHeight,
    sides = 6,
    slantX = 0.08,
    slantZ = -0.05,
  } = options;

  const positions: number[] = [];
  const baseRing: THREE.Vector3[] = [];
  const shoulderRing: THREE.Vector3[] = [];

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const radialVar = 0.92 + ((i * 7) % 3) * 0.07;
    const bx = Math.cos(a) * radiusBottom * radialVar;
    const bz = Math.sin(a) * radiusBottom * radialVar;
    const tx = Math.cos(a) * radiusTop * radialVar + slantX * shaftHeight * 0.35;
    const tz = Math.sin(a) * radiusTop * radialVar + slantZ * shaftHeight * 0.35;
    const ty = shaftHeight * (0.94 + Math.sin(a * 2 + 0.5) * 0.08);
    baseRing.push(new THREE.Vector3(bx, 0, bz));
    shoulderRing.push(new THREE.Vector3(tx, ty, tz));
  }

  const apex = new THREE.Vector3(
    slantX * (shaftHeight + tipHeight) * 0.5,
    shaftHeight + tipHeight,
    slantZ * (shaftHeight + tipHeight) * 0.5
  );
  const baseCenter = new THREE.Vector3(0, 0, 0);

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const b0 = baseRing[i];
    const b1 = baseRing[next];
    const s0 = shoulderRing[i];
    const s1 = shoulderRing[next];

    // Shaft face (outward winding)
    pushTri(b0, s1, s0);
    pushTri(b0, b1, s1);
    // Terminating tip facet
    pushTri(s0, s1, apex);
    // Base cap
    pushTri(baseCenter, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a chamfered industrial hull/panel block using beveled ExtrudeGeometry
 * centered on X/Z with bottom sitting flush at y = 0.
 */
export function buildBeveledPanelGeometry(
  width: number,
  height: number,
  depth: number,
  bevel = 0.05
): THREE.BufferGeometry {
  const b = Math.min(bevel, width * 0.22, height * 0.22, depth * 0.22);
  const hw = Math.max(0.02, width * 0.5 - b);
  const hh = Math.max(0.02, height * 0.5 - b);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a chamfered octagonal pressurized habitat module hull aligned along Z.
 */
export function buildOctagonalHullGeometry(
  width: number,
  height: number,
  length: number,
  chamfer = 0.55
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hh * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hh);
  shape.lineTo(hw - c, -hh);
  shape.lineTo(hw, -hh + c);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c, hh);
  shape.lineTo(-hw + c, hh);
  shape.lineTo(-hw, hh - c);
  shape.lineTo(-hw, -hh + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, length - 0.16),
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Default frost-on-top & ground-contact AO vertex shading for rocks & ice.
 */
export function createGeologicalColorResolver(options: {
  frostTint: [number, number, number];
  shadowTint: [number, number, number];
  frostStrength?: number;
  heightSpan?: number;
}): EnvVertexColorResolver {
  const { frostTint, shadowTint, frostStrength = 0.35, heightSpan = 2.5 } = options;
  return (wx, wy, wz, _nx, ny, _nz) => {
    const upFactor = Math.max(0, Math.min(1, (ny - 0.18) / 0.72));
    const groundAo = Math.max(0.55, Math.min(1.0, 0.58 + (wy / Math.max(0.5, heightSpan)) * 0.42));
    const micro = 0.94 + Math.sin(wx * 4.3 + wz * 3.7 + wy * 5.1) * 0.06;
    const frostMix = upFactor * frostStrength;

    const r = (shadowTint[0] * (1 - frostMix) + frostTint[0] * frostMix) * groundAo * micro;
    const g = (shadowTint[1] * (1 - frostMix) + frostTint[1] * frostMix) * groundAo * micro;
    const b = (shadowTint[2] * (1 - frostMix) + frostTint[2] * frostMix) * groundAo * micro;
    return [
      Math.max(0.2, Math.min(1.0, r)),
      Math.max(0.2, Math.min(1.0, g)),
      Math.max(0.2, Math.min(1.0, b)),
    ];
  };
}

export function createIndustrialColorResolver(
  frostTopBoost = 0.22,
  heightSpan = 2.4
): EnvVertexColorResolver {
  return (_wx, wy, _wz, _nx, ny, _nz) => {
    const ao = Math.max(0.64, Math.min(1.0, 0.68 + (wy / Math.max(0.4, heightSpan)) * 0.32));
    const frost = Math.max(0, ny - 0.55) * frostTopBoost;
    return [
      Math.min(1.0, ao + frost * 0.7),
      Math.min(1.0, ao + frost * 0.85),
      Math.min(1.0, ao + frost),
    ];
  };
}

export function createCrystalColorResolver(): EnvVertexColorResolver {
  return (_wx, wy, _wz, nx, ny, nz) => {
    const facet = 0.72 + Math.abs(ny) * 0.18 + Math.abs(nx * 0.6 - nz * 0.4) * 0.1;
    const tipBoost = Math.min(0.14, wy * 0.035);
    return [
      Math.min(1.0, facet * 0.92 + tipBoost),
      Math.min(1.0, facet * 0.98 + tipBoost),
      Math.min(1.0, facet + tipBoost),
    ];
  };
}

/**
 * Adds a Three.js BufferGeometry into a material bucket with world transform,
 * triplanar UVs, and baked vertex AO/frost colors. Disposes input geometry if requested.
 */
export function addEnvGeometryToBucket(
  bucket: EnvPrimitiveBucket,
  geometry: THREE.BufferGeometry,
  transform: THREE.Matrix4,
  colorResolver: EnvVertexColorResolver,
  uvScale = 0.45,
  disposeGeometry = true
): void {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return;
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const normAttr = geometry.getAttribute('normal');
  const normalMat = new THREE.Matrix3().getNormalMatrix(transform);

  const baseVertex = bucket.vertexCount;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(transform);
    n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();

    // Triplanar-projected UVs based on dominant normal axis for distortion-free tiling
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    let u = 0;
    let tv = 0;
    if (ay >= ax && ay >= az) {
      u = v.x * uvScale;
      tv = v.z * uvScale;
    } else if (ax >= az) {
      u = v.z * uvScale;
      tv = v.y * uvScale;
    } else {
      u = v.x * uvScale;
      tv = v.y * uvScale;
    }

    const [cr, cg, cb] = colorResolver(v.x, v.y, v.z, n.x, n.y, n.z);

    bucket.positions.push(v.x, v.y, v.z);
    bucket.normals.push(n.x, n.y, n.z);
    bucket.uvs.push(u, tv);
    bucket.colors.push(cr, cg, cb);
  }

  const index = geometry.getIndex();
  if (index) {
    for (let i = 0; i < index.count; i++) {
      bucket.indices.push(baseVertex + index.getX(i));
    }
  } else {
    for (let i = 0; i < posAttr.count; i++) {
      bucket.indices.push(baseVertex + i);
    }
  }

  bucket.vertexCount += posAttr.count;
  if (disposeGeometry) {
    geometry.dispose();
  }
}

/**
 * Packs multi-material buckets into a standards-compliant glTF 2.0 binary `.glb` Uint8Array.
 */
export function packStaticEnvGlb(options: {
  name: string;
  materials: EnvGlbMaterialDef[];
  buckets: EnvPrimitiveBucket[];
}): Uint8Array {
  const { name, materials, buckets } = options;

  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const bufferViews: Array<{
    buffer: number;
    byteOffset: number;
    byteLength: number;
    target?: number;
  }> = [];

  const accessors: Array<{
    bufferView: number;
    componentType: number;
    count: number;
    type: string;
    min?: number[];
    max?: number[];
  }> = [];

  const pushBuffer = (bytes: Uint8Array, target?: number): number => {
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(new Uint8Array(pad));
      byteOffset += pad;
    }
    const bvIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: bytes.byteLength,
      ...(target !== undefined ? { target } : {}),
    });
    chunks.push(bytes);
    byteOffset += bytes.byteLength;
    return bvIndex;
  };

  const gltfMaterials = materials.map((m) => {
    const matObj: Record<string, unknown> = {
      name: m.name,
      pbrMetallicRoughness: {
        baseColorFactor: m.baseColorFactor,
        metallicFactor: m.metallicFactor,
        roughnessFactor: m.roughnessFactor,
      },
      alphaMode: m.alphaMode ?? 'OPAQUE',
      doubleSided: Boolean(m.doubleSided),
    };
    if (m.emissiveFactor) {
      matObj.emissiveFactor = m.emissiveFactor;
    }
    return matObj;
  });

  const primitives: Array<{
    attributes: Record<string, number>;
    indices: number;
    material: number;
    mode: number;
  }> = [];

  for (let mIdx = 0; mIdx < buckets.length; mIdx++) {
    const b = buckets[mIdx];
    if (b.vertexCount === 0 || b.indices.length === 0) continue;

    // Position bounds
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i];
      const y = b.positions[i + 1];
      const z = b.positions[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const posArr = new Float32Array(b.positions);
    const normArr = new Float32Array(b.normals);
    const uvArr = new Float32Array(b.uvs);
    const colArr = new Float32Array(b.colors);

    const posBv = pushBuffer(new Uint8Array(posArr.buffer), 34962);
    const normBv = pushBuffer(new Uint8Array(normArr.buffer), 34962);
    const uvBv = pushBuffer(new Uint8Array(uvArr.buffer), 34962);
    const colBv = pushBuffer(new Uint8Array(colArr.buffer), 34962);

    const useUint32 = b.vertexCount > 65535;
    const idxTyped = useUint32
      ? new Uint32Array(b.indices)
      : new Uint16Array(b.indices);
    const idxBv = pushBuffer(new Uint8Array(idxTyped.buffer), 34963);

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posBv,
      componentType: 5126,
      count: b.vertexCount,
      type: 'VEC3',
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
    });

    const normAcc = accessors.length;
    accessors.push({
      bufferView: normBv,
      componentType: 5126,
      count: b.vertexCount,
      type: 'VEC3',
    });

    const uvAcc = accessors.length;
    accessors.push({
      bufferView: uvBv,
      componentType: 5126,
      count: b.vertexCount,
      type: 'VEC2',
    });

    const colAcc = accessors.length;
    accessors.push({
      bufferView: colBv,
      componentType: 5126,
      count: b.vertexCount,
      type: 'VEC3',
    });

    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxBv,
      componentType: useUint32 ? 5125 : 5123,
      count: b.indices.length,
      type: 'SCALAR',
    });

    primitives.push({
      attributes: {
        POSITION: posAcc,
        NORMAL: normAcc,
        TEXCOORD_0: uvAcc,
        COLOR_0: colAcc,
      },
      indices: idxAcc,
      material: mIdx,
      mode: 4,
    });
  }

  // Pad BIN chunk to 4-byte boundary
  const binPad = (4 - (byteOffset % 4)) % 4;
  if (binPad > 0) {
    chunks.push(new Uint8Array(binPad));
    byteOffset += binPad;
  }

  const binBuffer = new Uint8Array(byteOffset);
  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    binBuffer.set(chunks[i], cursor);
    cursor += chunks[i].byteLength;
  }

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'LOST-IN-ORBIT-2.0C.4.1-ProceduralEnvBuilder',
    },
    scene: 0,
    scenes: [{ name: `${name}_Scene`, nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name: `${name}_Mesh`, primitives }],
    materials: gltfMaterials,
    buffers: [{ byteLength: binBuffer.byteLength }],
    bufferViews,
    accessors,
  };

  const jsonStr = JSON.stringify(gltfJson);
  const rawJsonBytes = new TextEncoder().encode(jsonStr);
  const jsonPad = (4 - (rawJsonBytes.byteLength % 4)) % 4;
  const jsonBytes = new Uint8Array(rawJsonBytes.byteLength + jsonPad);
  jsonBytes.set(rawJsonBytes);
  for (let i = 0; i < jsonPad; i++) {
    jsonBytes[rawJsonBytes.byteLength + i] = 0x20; // space padding per glTF 2.0 spec
  }

  const totalLength = 12 + 8 + jsonBytes.byteLength + 8 + binBuffer.byteLength;
  const glb = new Uint8Array(totalLength);
  const dv = new DataView(glb.buffer);

  // Header
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true); // version 2
  dv.setUint32(8, totalLength, true);

  // JSON chunk
  let pos = 12;
  dv.setUint32(pos, jsonBytes.byteLength, true);
  dv.setUint32(pos + 4, 0x4e4f534a, true); // 'JSON'
  glb.set(jsonBytes, pos + 8);
  pos += 8 + jsonBytes.byteLength;

  // BIN chunk
  dv.setUint32(pos, binBuffer.byteLength, true);
  dv.setUint32(pos + 4, 0x004e4942, true); // 'BIN\0'
  glb.set(binBuffer, pos + 8);

  return glb;
}
