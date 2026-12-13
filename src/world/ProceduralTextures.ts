import * as THREE from 'three';
import { ATLAS_TILE_COUNT } from './VoxelTypes';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface VoxelTextureAtlas {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Procedurally synthesizes a crisp 32x32-per-tile pixel-art PBR voxel atlas
 * (albedo, bump, roughness) with zero external file dependencies.
 */
export function createVoxelTextureAtlas(maxAnisotropy: number): VoxelTextureAtlas {
  const tileSize = 32;
  const width = tileSize * ATLAS_TILE_COUNT;
  const height = tileSize;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const drawPixel = (
    tile: number,
    px: number,
    py: number,
    color: string,
    bumpVal: number,
    roughVal: number
  ) => {
    const x = tile * tileSize + px;
    aCtx.fillStyle = color;
    aCtx.fillRect(x, py, 1, 1);

    const bv = Math.max(0, Math.min(255, Math.round(bumpVal)));
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, py, 1, 1);

    const rv = Math.max(0, Math.min(255, Math.round(roughVal)));
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, py, 1, 1);
  };

  // Tile 0: Alien Regolith Top (cool indigo-slate dust with warm mineral flecks & micro-craters)
  {
    const rng = seededRand(101);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const edge = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1;
        const r = Math.round(78 + v * 28 - (edge ? 10 : 0));
        const g = Math.round(82 + v * 26 - (edge ? 10 : 0));
        const b = Math.round(108 + v * 32 - (edge ? 10 : 0));
        let col = `rgb(${r},${g},${b})`;
        let bump = 115 + v * 55;
        let rough = 215 + v * 30;
        if (v > 0.94) {
          col = '#b88356';
          bump = 195;
          rough = 190;
        } else if (v < 0.08) {
          col = '#383d54';
          bump = 65;
        }
        drawPixel(0, x, y, col, bump, rough);
      }
    }
  }

  // Tile 1: Alien Regolith Side (top dusty crust overhanging dark stratified basalt)
  {
    const rng = seededRand(202);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const crustDepth = 5 + Math.floor(Math.sin(x * 0.6) * 1.5 + rng() * 2);
        if (y < crustDepth) {
          const r = Math.round(80 + v * 25);
          const g = Math.round(84 + v * 22);
          const b = Math.round(112 + v * 28);
          drawPixel(1, x, y, `rgb(${r},${g},${b})`, 145 + v * 40, 225);
        } else {
          const strata = Math.sin(y * 0.55) * 9;
          const r = Math.round(52 + v * 20 + strata);
          const g = Math.round(56 + v * 20 + strata);
          const b = Math.round(74 + v * 24 + strata);
          drawPixel(1, x, y, `rgb(${r},${g},${b})`, 105 + v * 50, 210);
        }
      }
    }
  }

  // Tile 2: Lunar Basalt (fractured volcanic rock)
  {
    const rng = seededRand(303);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const crack = (x + y * 2) % 13 === 0 && v > 0.45;
        const base = crack ? 32 : 52 + v * 24;
        const r = Math.round(base);
        const g = Math.round(base + 4);
        const b = Math.round(base + 18);
        drawPixel(2, x, y, `rgb(${r},${g},${b})`, crack ? 50 : 120 + v * 60, 215);
      }
    }
  }

  // Tile 3: Exo-Obsidian (deep indigo-charcoal glassy volcanic rock)
  {
    const rng = seededRand(404);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const gleam = (x * 3 + y * 5) % 19 === 0 && v > 0.55;
        if (gleam) {
          drawPixel(3, x, y, '#62568e', 190, 95);
        } else {
          const r = Math.round(28 + v * 16);
          const g = Math.round(27 + v * 14);
          const b = Math.round(46 + v * 22);
          drawPixel(3, x, y, `rgb(${r},${g},${b})`, 115 + v * 45, 130 + v * 35);
        }
      }
    }
  }

  // Tile 4: Aether Crystal Ore (dark basalt embedded with cyan-teal crystal clusters)
  {
    const rng = seededRand(505);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const r = Math.round(40 + v * 18);
        const g = Math.round(44 + v * 18);
        const b = Math.round(62 + v * 24);
        drawPixel(4, x, y, `rgb(${r},${g},${b})`, 110 + v * 40, 200);
      }
    }
    const crystals = [
      [7, 8, 5, 5],
      [18, 6, 4, 6],
      [12, 18, 6, 5],
      [22, 20, 5, 5],
      [5, 22, 4, 4],
    ];
    for (const [cx, cy, cw, ch] of crystals) {
      for (let dy = 0; dy < ch; dy++) {
        for (let dx = 0; dx < cw; dx++) {
          const edge = dx === 0 || dy === 0 || dx === cw - 1 || dy === ch - 1;
          const col = edge ? '#0e7490' : dx + dy < 3 ? '#a5f3fc' : '#22d3ee';
          drawPixel(4, cx + dx, cy + dy, col, edge ? 175 : 235, 65);
        }
      }
    }
  }

  // Tile 5: Ochre Crater Dust (warm copper-sienna alien regolith dust)
  {
    const rng = seededRand(606);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const ripple = Math.sin((x + y * 0.5) * 0.45) * 8;
        const r = Math.round(138 + v * 28 + ripple);
        const g = Math.round(92 + v * 22 + ripple * 0.6);
        const b = Math.round(74 + v * 18 + ripple * 0.4);
        drawPixel(5, x, y, `rgb(${r},${g},${b})`, 115 + ripple * 3 + v * 35, 232);
      }
    }
  }

  // Tile 6: Landing Pad Alloy Plate Top (brushed titanium plate with recessed panel seam & bolts)
  {
    const rng = seededRand(707);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const border = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1;
        const innerFrame =
          (x === 3 || x === tileSize - 4) && y >= 3 && y <= tileSize - 4 ||
          (y === 3 || y === tileSize - 4) && x >= 3 && x <= tileSize - 4;
        const cornerHazard =
          (x <= 4 && y <= 4 && (x + y) % 2 === 0) ||
          (x >= tileSize - 5 && y >= tileSize - 5 && (x + y) % 2 === 0);

        if (border) {
          drawPixel(6, x, y, '#293448', 70, 140);
        } else if (cornerHazard) {
          drawPixel(6, x, y, '#d97706', 150, 120);
        } else if (innerFrame) {
          drawPixel(6, x, y, '#475569', 95, 130);
        } else {
          const brush = Math.sin(x * 0.8) * 4 + v * 12;
          const r = Math.round(112 + brush);
          const g = Math.round(124 + brush);
          const b = Math.round(142 + brush);
          drawPixel(6, x, y, `rgb(${r},${g},${b})`, 145 + v * 15, 95);
        }
      }
    }
  }

  // Tile 7: Landing Pad Alloy Plate Side (ribbed structural titanium bulkhead)
  {
    const rng = seededRand(808);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const v = rng();
        const rib = y % 8 === 0 || y % 8 === 1;
        const seam = x === 0 || x === tileSize - 1;
        if (seam) {
          drawPixel(7, x, y, '#253042', 65, 145);
        } else if (rib) {
          drawPixel(7, x, y, '#58677e', 175, 110);
        } else {
          const base = 86 + v * 14;
          drawPixel(
            7,
            x,
            y,
            `rgb(${Math.round(base)},${Math.round(base + 10)},${Math.round(base + 24)})`,
            125 + v * 15,
            105
          );
        }
      }
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.magFilter = THREE.NearestFilter;
  albedoMap.minFilter = THREE.NearestMipmapLinearFilter;
  albedoMap.anisotropy = Math.min(8, maxAnisotropy);
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.magFilter = THREE.NearestFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.magFilter = THREE.NearestFilter;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return {
    albedoMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Procedural banded gas giant planet surface texture for the sky dome centerpiece.
 */
export function createGasGiantTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bandPalette = [
    '#1b2342',
    '#283862',
    '#435584',
    '#7c6882',
    '#b88266',
    '#d9a67c',
    '#8b6e78',
    '#344675',
    '#1f2b4d',
  ];

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bandPalette.forEach((col, i) => {
    grad.addColorStop(i / (bandPalette.length - 1), col);
  });
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle turbulent zonal wind bands
  const rng = seededRand(9001);
  for (let i = 0; i < 65; i++) {
    const y = rng() * canvas.height;
    const h = 2 + rng() * 9;
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(235, 196, 154, ${0.06 + rng() * 0.11})`
        : `rgba(18, 26, 56, ${0.08 + rng() * 0.14})`;
    ctx.fillRect(0, y, canvas.width, h);
  }

  // Great atmospheric storm oval
  ctx.save();
  ctx.translate(310, 146);
  ctx.scale(1.8, 0.9);
  const stormGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  stormGrad.addColorStop(0, 'rgba(244, 184, 134, 0.85)');
  stormGrad.addColorStop(0.55, 'rgba(186, 108, 78, 0.55)');
  stormGrad.addColorStop(1, 'rgba(54, 68, 106, 0)');
  ctx.fillStyle = stormGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Procedural radial planetary ring alpha/albedo texture.
 */
export function createPlanetaryRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRand(4242);

  for (let x = 0; x < 256; x++) {
    const t = x / 255;
    // Fade inner & outer edges, include Cassini-like division gap
    const edgeFade = Math.sin(t * Math.PI);
    const gap = t > 0.58 && t < 0.66 ? 0.15 : 1.0;
    const density = (0.35 + 0.55 * Math.sin(t * 44) * 0.5 + rng() * 0.25) * edgeFade * gap;
    const alpha = Math.max(0, Math.min(0.82, density * 0.85));
    const warm = t > 0.4 ? 226 : 196;
    ctx.fillStyle = `rgba(${warm}, ${Math.round(196 + t * 24)}, ${Math.round(176 + (1 - t) * 45)}, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 16);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createFallbackDataTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial shadow disc texture for grounding actors and props on terrain.
 */
export function createContactShadowTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createFallbackDataTexture(0, 0, 0, 0);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 5, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 5, 14, 0.32)');
  grad.addColorStop(1, 'rgba(3, 5, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export interface SpacecraftHullTextures {
  albedoMap: THREE.Texture;
  bumpMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  dispose: () => void;
}

/**
 * Procedurally synthesizes high-detail aerospace ceramic-titanium hull panel textures
 * (albedo, bump seam relief, and roughness variation) with zero external file dependencies.
 */
export function createSpacecraftHullTextures(
  maxAnisotropy = 4
): SpacecraftHullTextures {
  if (typeof document === 'undefined') {
    const albedoMap = createFallbackDataTexture(226, 232, 240, 255);
    albedoMap.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = createFallbackDataTexture(144, 144, 144, 255);
    const roughnessMap = createFallbackDataTexture(140, 140, 140, 255);
    return {
      albedoMap,
      bumpMap,
      roughnessMap,
      dispose: () => {
        albedoMap.dispose();
        bumpMap.dispose();
        roughnessMap.dispose();
      },
    };
  }
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (aCtx && bCtx && rCtx) {
    const rng = seededRand(2049);

    // Base ceramic-titanium hull finish
    aCtx.fillStyle = '#e2e8f0';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#8c8c8c';
    rCtx.fillRect(0, 0, size, size);

    // Asymmetric, elongated aerospace hull plates (non-grid plating)
    const plates: Array<[number, number, number, number]> = [
      [0, 0, 160, 88],
      [160, 0, 96, 88],
      [0, 88, 96, 84],
      [96, 88, 160, 84],
      [0, 172, 184, 84],
      [184, 172, 72, 84],
    ];

    for (const [x, y, w, h] of plates) {
      const delta = Math.round((rng() - 0.5) * 10);
      const r = Math.max(210, Math.min(244, 226 + delta));
      const g = Math.max(218, Math.min(248, 232 + delta));
      const b = Math.max(226, Math.min(254, 241 + delta));
      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.fillRect(x + 1, y + 1, w - 2, h - 2);

      const roughVal = Math.max(105, Math.min(165, 134 - delta * 2));
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(x + 1, y + 1, w - 2, h - 2);

      // Hairline recessed aerospace seam lines
      aCtx.strokeStyle = 'rgba(100, 116, 139, 0.36)';
      aCtx.lineWidth = 1;
      aCtx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      bCtx.strokeStyle = '#525252';
      bCtx.lineWidth = 1;
      bCtx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      // Subtle bevel inner highlight
      bCtx.strokeStyle = '#b4b4b4';
      bCtx.lineWidth = 1;
      bCtx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);

      // Micro-fasteners along plate corners
      aCtx.fillStyle = 'rgba(71, 85, 105, 0.45)';
      bCtx.fillStyle = '#d4d4d4';
      const rivets = [
        [x + 6, y + 6],
        [x + w - 8, y + 6],
        [x + 6, y + h - 8],
        [x + w - 8, y + h - 8],
      ];
      for (const [rx, ry] of rivets) {
        aCtx.fillRect(rx, ry, 2, 2);
        bCtx.fillRect(rx, ry, 2, 2);
      }
    }

    // Subtle brushed-metal micro-streaks
    for (let i = 0; i < 36; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      const len = 18 + rng() * 44;
      aCtx.strokeStyle = `rgba(100, 116, 139, ${(0.05 + rng() * 0.08).toFixed(2)})`;
      aCtx.lineWidth = 1;
      aCtx.beginPath();
      aCtx.moveTo(sx, sy);
      aCtx.lineTo(sx + len, sy);
      aCtx.stroke();
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(1, 1);
  albedoMap.anisotropy = Math.min(8, maxAnisotropy);
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 1);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 1);
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return {
    albedoMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

