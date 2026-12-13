/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { AssetCache, disposeObject3DResources } from './AssetCache';
import { AssetRegistry } from './AssetRegistry';
import { MaterialLibrary } from './MaterialLibrary';
import { ModelLoader } from './ModelLoader';
import { TextureManager } from './TextureManager';

test('AssetRegistry starts empty with zero fabricated URLs and validates entries', () => {
  const registry = new AssetRegistry();
  assert.equal(registry.listModels().length, 0);
  assert.equal(registry.listTextures().length, 0);
  assert.equal(registry.listMaterialPresets().length, 0);

  assert.throws(() =>
    registry.registerModel({ id: '', url: '/models/a.glb', category: 'prop' })
  );
  assert.throws(() =>
    registry.registerModel({ id: 'prop_a', url: '   ', category: 'prop' })
  );
  assert.throws(() =>
    registry.registerTexture({ id: 'tex_a', url: '', colorSpace: 'srgb' })
  );
  assert.throws(() =>
    registry.registerMaterialPreset({
      id: ' ',
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.1,
    })
  );

  registry.registerModel({
    id: 'crate_scifi',
    url: '/models/crate.glb',
    category: 'prop',
    transform: { scale: 1.5, rotationEuler: { x: 0, y: Math.PI / 2, z: 0 } },
    castShadow: true,
    receiveShadow: true,
  });

  const entry = registry.getModel('crate_scifi');
  assert.ok(entry);
  assert.equal(entry.url, '/models/crate.glb');
  assert.equal(entry.transform?.scale, 1.5);
  assert.equal(registry.hasModel('crate_scifi'), true);

  registry.clear();
  assert.equal(registry.listModels().length, 0);
});

test('AssetCache reference counting disposes resource only when refCount reaches 0', () => {
  const cache = new AssetCache<{ name: string }>();
  let disposeCount = 0;

  cache.set('k1', { name: 'meshA' }, () => {
    disposeCount++;
  });
  assert.equal(cache.getRefCount('k1'), 1);

  assert.ok(cache.acquire('k1'));
  assert.equal(cache.getRefCount('k1'), 2);

  assert.equal(cache.release('k1'), false);
  assert.equal(cache.getRefCount('k1'), 1);
  assert.equal(disposeCount, 0);

  assert.equal(cache.release('k1'), true);
  assert.equal(cache.getRefCount('k1'), 0);
  assert.equal(cache.has('k1'), false);
  assert.equal(disposeCount, 1);

  cache.set('k2', { name: 'meshB' }, () => {
    disposeCount++;
  });
  cache.disposeAll();
  assert.equal(disposeCount, 2);
  assert.equal(cache.getStats().entryCount, 0);
});

test('disposeObject3DResources disposes mesh geometry and materials cleanly', () => {
  let geomDisposed = false;
  let matDisposed = false;

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const originalGeomDispose = geometry.dispose.bind(geometry);
  geometry.dispose = () => {
    geomDisposed = true;
    originalGeomDispose();
  };

  const material = new THREE.MeshStandardMaterial({ color: 0x336699 });
  const originalMatDispose = material.dispose.bind(material);
  material.dispose = () => {
    matDisposed = true;
    originalMatDispose();
  };

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, material));

  disposeObject3DResources(group);
  assert.equal(geomDisposed, true);
  assert.equal(matDisposed, true);
});

test('MaterialLibrary caches shared MeshStandardMaterials and disposes cleanly', () => {
  const registry = new AssetRegistry();
  registry.registerMaterialPreset({
    id: 'hull_alloy',
    color: 0x8ea0b5,
    roughness: 0.35,
    metalness: 0.72,
    emissive: 0x112233,
    emissiveIntensity: 0.4,
  });

  const library = new MaterialLibrary(registry);
  const m1 = library.getOrCreate(registry.getMaterialPreset('hull_alloy')!);
  const m2 = library.getOrCreate(registry.getMaterialPreset('hull_alloy')!);

  assert.strictEqual(m1, m2);
  assert.equal(library.getCount(), 1);
  assert.equal(m1.name, 'hull_alloy');
  assert.equal(m1.roughness, 0.35);
  assert.equal(m1.metalness, 0.72);

  let disposed = false;
  const origDispose = m1.dispose.bind(m1);
  m1.dispose = () => {
    disposed = true;
    origDispose();
  };

  library.dispose();
  assert.equal(disposed, true);
  assert.equal(library.getCount(), 0);
  assert.throws(() =>
    library.getOrCreate({
      id: 'after_dispose',
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.5,
    })
  );
});

test('ModelLoader and TextureManager reject gracefully on unregistered IDs, empty URLs, and post-dispose calls', async () => {
  const registry = new AssetRegistry();
  const modelLoader = new ModelLoader(registry);
  const textureManager = new TextureManager(registry, 4);

  await assert.rejects(
    () => modelLoader.loadById('missing_model'),
    /not registered in AssetRegistry/
  );
  await assert.rejects(
    () => modelLoader.loadFromUrl('   '),
    /non-empty string/
  );
  await assert.rejects(
    () => textureManager.loadById('missing_texture'),
    /not registered in AssetRegistry/
  );
  await assert.rejects(
    () => textureManager.loadFromUrl(''),
    /non-empty string/
  );

  modelLoader.dispose();
  textureManager.dispose();

  await assert.rejects(
    () => modelLoader.loadFromUrl('/models/anything.glb'),
    /disposed/
  );
  await assert.rejects(
    () => textureManager.loadFromUrl('/textures/anything.png'),
    /disposed/
  );
});
