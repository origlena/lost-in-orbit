/**
 * Deterministic 2D integer-lattice hash returning [0, 1). Zero Math.random() usage.
 */
export function hashTerrain2D(ix: number, iz: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iz, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * C2-continuous quintic interpolation curve to eliminate grid seams and normal creases.
 */
export function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function smoothValueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fz = quintic(z - iz);

  const a = hashTerrain2D(ix, iz, seed);
  const b = hashTerrain2D(ix + 1, iz, seed);
  const c = hashTerrain2D(ix, iz + 1, seed);
  const d = hashTerrain2D(ix + 1, iz + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}

/**
 * Layered deterministic fractal Brownian motion returning a normalized value in [0, 1].
 */
export function fbmTerrain2D(
  x: number,
  z: number,
  seed: number,
  octaves: number,
  persistence: number
): number {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxAmplitude = 0;

  for (let i = 0; i < octaves; i++) {
    const sample = smoothValueNoise2D(
      x * frequency,
      z * frequency,
      seed + i * 101
    );
    value += sample * amplitude;
    maxAmplitude += amplitude;
    amplitude *= persistence;
    frequency *= 2.04;
  }

  return maxAmplitude > 0 ? value / maxAmplitude : 0.5;
}
