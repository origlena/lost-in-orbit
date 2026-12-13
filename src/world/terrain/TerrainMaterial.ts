import * as THREE from 'three';

function createTileableFrostTextures(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null {
  if (typeof document === 'undefined') return null;

  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (!bCtx || !rCtx) return null;

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bd = bImg.data;
  const rd = rImg.data;

  // Deterministic tileable wind-scoured snow ripple + crystalline grain
  let seed = 88213;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const windWave =
        Math.sin(u * 3 + Math.sin(v * 2) * 0.8) * 0.35 +
        Math.cos(u * 7 - v * 5) * 0.2 +
        Math.sin(u * 13 + v * 11) * 0.12;
      const grain = (rand() - 0.5) * 0.28;
      const ridge = Math.max(0, Math.min(1, 0.5 + windWave * 0.42 + grain * 0.55));
      const bumpByte = Math.round(ridge * 255);
      // Higher ridges catch wind polish (slightly lower roughness), troughs stay powdery matte
      const roughNorm = Math.max(0.45, Math.min(0.98, 0.84 - windWave * 0.22 + grain * 0.18));
      const roughByte = Math.round(roughNorm * 255);

      const idx = (y * size + x) * 4;
      bd[idx] = bumpByte;
      bd[idx + 1] = bumpByte;
      bd[idx + 2] = bumpByte;
      bd[idx + 3] = 255;

      rd[idx] = roughByte;
      rd[idx + 1] = roughByte;
      rd[idx + 2] = roughByte;
      rd[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(16, 16);
  roughnessMap.needsUpdate = true;

  return { bumpMap, roughnessMap };
}

/**
 * Creates a restrained stylized PBR material for NOVA-7's multi-biome continuous terrain.
 * Uses vertex colors for biome & slope blending plus tileable wind-ripple relief maps.
 */
export function createIcyTerrainMaterial(): THREE.MeshStandardMaterial {
  const maps = createTileableFrostTextures();
  const mat = new THREE.MeshStandardMaterial({
    name: 'nova7_icy_terrain',
    color: 0xffffff,
    vertexColors: true,
    bumpMap: maps?.bumpMap ?? null,
    bumpScale: 0.14,
    roughnessMap: maps?.roughnessMap ?? null,
    roughness: 0.82,
    metalness: 0.05,
    envMapIntensity: 0.55,
    flatShading: false,
  });

  if (maps) {
    const owned = [maps.bumpMap, maps.roughnessMap];
    mat.userData.__ownedTextures = owned;
    const origDispose = mat.dispose.bind(mat);
    mat.dispose = () => {
      for (const tex of owned) {
        tex.dispose();
      }
      origDispose();
    };
  }

  return mat;
}
