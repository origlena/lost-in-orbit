/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  CreatureInstance,
  CreatureState,
  SpeciesId,
} from '../../gameplay/creatures/CreatureTypes';
import { getCreatureDefinition } from '../../gameplay/creatures/CreatureRegistry';

interface CreatureVisualRig {
  id: string;
  speciesId: SpeciesId;
  root: THREE.Group;
  animatedParts: {
    legs?: THREE.Object3D[];
    wings?: THREE.Object3D[];
    spines?: THREE.Object3D[];
    tentacles?: THREE.Object3D[];
    bodySegments?: THREE.Object3D[];
    glowMesh?: THREE.Mesh;
  };
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
}

export class CreatureRenderer {
  public readonly group = new THREE.Group();
  private rigs = new Map<string, CreatureVisualRig>();

  constructor(scene: THREE.Scene) {
    this.group.name = 'AlienCreaturesRoot';
    scene.add(this.group);
  }

  public update(creatures: CreatureInstance[]): void {
    const activeIds = new Set<string>();

    for (const creature of creatures) {
      activeIds.add(creature.id);
      let rig = this.rigs.get(creature.id);

      if (!rig) {
        rig = this.createVisualRig(creature);
        this.rigs.set(creature.id, rig);
        this.group.add(rig.root);
      }

      this.updateRigTransformAndAnimation(rig, creature);
    }

    // Despawn and dispose rigs no longer in active list
    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeRig(rig);
        this.rigs.delete(id);
      }
    }
  }

  private updateRigTransformAndAnimation(rig: CreatureVisualRig, creature: CreatureInstance): void {
    const root = rig.root;
    root.position.set(creature.position.x, creature.position.y, creature.position.z);
    root.rotation.set(creature.pitch, creature.yaw, 0, 'YXZ');

    const anim = creature.animTime;
    const isDefending = creature.state === CreatureState.DEFEND;

    switch (creature.speciesId) {
      case SpeciesId.GLIMMER: {
        // Floating rotation and pulsing glow
        root.rotation.y += anim * 0.5;
        if (rig.animatedParts.glowMesh) {
          const mat = rig.animatedParts.glowMesh.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 0.8 + Math.sin(anim * 4) * 0.4;
        }
        break;
      }

      case SpeciesId.FROST_CRAWLER: {
        // Multi-legged tripod gait
        const isMoving = Math.abs(creature.velocity.x) > 0.1 || Math.abs(creature.velocity.z) > 0.1;
        const legWalk = isMoving ? Math.sin(anim * 9) * 0.35 : 0;
        if (rig.animatedParts.legs) {
          rig.animatedParts.legs.forEach((leg, idx) => {
            const side = idx % 2 === 0 ? 1 : -1;
            leg.rotation.z = Math.sin(anim * 9 + idx) * 0.25 * (isMoving ? 1 : 0.2);
            leg.rotation.x = (idx % 2 === 0 ? legWalk : -legWalk) * side;
          });
        }
        // Rearing dorsal spines on DEFEND
        if (rig.animatedParts.spines) {
          const spineAngle = isDefending ? -0.4 : 0;
          rig.animatedParts.spines.forEach((spine) => {
            spine.rotation.x = spineAngle;
          });
        }
        break;
      }

      case SpeciesId.ECHO_STALKER: {
        // Stalking prowl
        const isMoving = Math.abs(creature.velocity.x) > 0.1 || Math.abs(creature.velocity.z) > 0.1;
        if (rig.animatedParts.legs) {
          rig.animatedParts.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(anim * 7 + idx * 1.5) * (isMoving ? 0.35 : 0.05);
          });
        }
        if (rig.animatedParts.glowMesh) {
          const mat = rig.animatedParts.glowMesh.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = isDefending ? 1.6 : 0.7 + Math.sin(anim * 5) * 0.3;
        }
        break;
      }

      case SpeciesId.CRYSTAL_GUARDIAN: {
        // Heavy step and crystalline spire flare
        if (rig.animatedParts.spines) {
          const flare = isDefending ? 0.35 : 0;
          rig.animatedParts.spines.forEach((spine, i) => {
            spine.rotation.z = (i % 2 === 0 ? flare : -flare);
          });
        }
        if (rig.animatedParts.glowMesh) {
          const mat = rig.animatedParts.glowMesh.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = isDefending ? 1.8 : 0.4;
        }
        break;
      }

      case SpeciesId.AETHER_DRIFTER: {
        // Undulating tentacles and floating bell pulse
        if (rig.animatedParts.tentacles) {
          rig.animatedParts.tentacles.forEach((tentacle, i) => {
            tentacle.rotation.z = Math.sin(anim * 2.5 + i) * 0.3;
            tentacle.rotation.x = Math.cos(anim * 2.2 + i) * 0.25;
          });
        }
        break;
      }

      case SpeciesId.BURROWER: {
        // Churning claws during burrow or moving
        const digging = creature.state === CreatureState.BURROW;
        if (rig.animatedParts.legs) {
          rig.animatedParts.legs.forEach((claw, i) => {
            claw.rotation.x = Math.sin(anim * (digging ? 16 : 8) + i) * 0.4;
          });
        }
        break;
      }

      case SpeciesId.SKY_RAY: {
        // Fluid wing flapping wave
        const wingFlap = Math.sin(anim * 2.8) * 0.35;
        if (rig.animatedParts.wings) {
          if (rig.animatedParts.wings[0]) rig.animatedParts.wings[0].rotation.z = wingFlap;
          if (rig.animatedParts.wings[1]) rig.animatedParts.wings[1].rotation.z = -wingFlap;
        }
        break;
      }

      case SpeciesId.THE_ANCIENT: {
        // Undulating colossal body segment wave
        if (rig.animatedParts.bodySegments) {
          rig.animatedParts.bodySegments.forEach((seg, i) => {
            seg.rotation.y = Math.sin(anim * 0.8 - i * 0.6) * 0.15;
            seg.position.x = Math.sin(anim * 0.8 - i * 0.6) * 0.8;
          });
        }
        if (rig.animatedParts.wings) {
          const finWave = Math.sin(anim * 0.7) * 0.22;
          if (rig.animatedParts.wings[0]) rig.animatedParts.wings[0].rotation.z = finWave;
          if (rig.animatedParts.wings[1]) rig.animatedParts.wings[1].rotation.z = -finWave;
        }
        break;
      }
    }
  }

  private createVisualRig(creature: CreatureInstance): CreatureVisualRig {
    const root = new THREE.Group();
    const def = getCreatureDefinition(creature.speciesId);
    root.scale.setScalar(creature.scale);

    const materials: THREE.Material[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const animatedParts: CreatureVisualRig['animatedParts'] = {};

    switch (creature.speciesId) {
      case SpeciesId.GLIMMER: {
        const coreGeo = new THREE.OctahedronGeometry(0.35, 0);
        geometries.push(coreGeo);
        const coreMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.9,
          roughness: 0.15,
          metalness: 0.85,
        });
        materials.push(coreMat);
        const coreMesh = new THREE.Mesh(coreGeo, coreMat);
        coreMesh.castShadow = true;
        root.add(coreMesh);
        animatedParts.glowMesh = coreMesh;

        // 4 Orbiting crystal facets
        const shardGeo = new THREE.TetrahedronGeometry(0.12);
        geometries.push(shardGeo);
        const shardMat = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.6,
          roughness: 0.2,
        });
        materials.push(shardMat);
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          const shard = new THREE.Mesh(shardGeo, shardMat);
          shard.position.set(Math.cos(angle) * 0.55, (i % 2 === 0 ? 0.15 : -0.15), Math.sin(angle) * 0.55);
          shard.rotation.set(0.3, angle, 0.4);
          root.add(shard);
        }
        break;
      }

      case SpeciesId.FROST_CRAWLER: {
        // Carapace
        const bodyGeo = new THREE.BoxGeometry(0.65, 0.22, 0.85);
        geometries.push(bodyGeo);
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.4,
          metalness: 0.3,
        });
        materials.push(bodyMat);
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        bodyMesh.position.y = 0.22;
        root.add(bodyMesh);

        // Eye stalks / bioluminescent visor sensors
        const eyeGeo = new THREE.SphereGeometry(0.06, 6, 4);
        geometries.push(eyeGeo);
        const eyeMat = new THREE.MeshStandardMaterial({
          color: 0x60a5fa,
          emissive: 0x3b82f6,
          emissiveIntensity: 1.2,
        });
        materials.push(eyeMat);
        const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
        eyeL.position.set(0.18, 0.26, 0.42);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
        eyeR.position.set(-0.18, 0.26, 0.42);
        root.add(eyeL, eyeR);
        animatedParts.glowMesh = eyeL;

        // Dorsal defensive spines
        const spineGeo = new THREE.ConeGeometry(0.06, 0.35, 4);
        geometries.push(spineGeo);
        const spineMat = new THREE.MeshStandardMaterial({
          color: 0x93c5fd,
          emissive: 0x3b82f6,
          emissiveIntensity: 0.4,
          roughness: 0.3,
        });
        materials.push(spineMat);
        animatedParts.spines = [];
        for (let i = -1; i <= 1; i++) {
          const spine = new THREE.Mesh(spineGeo, spineMat);
          spine.position.set(i * 0.16, 0.35, -i * 0.1);
          spine.rotation.x = -0.15;
          root.add(spine);
          animatedParts.spines.push(spine);
        }

        // 6 Legs
        const legGeo = new THREE.CylinderGeometry(0.03, 0.02, 0.35, 5);
        geometries.push(legGeo);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
        materials.push(legMat);
        animatedParts.legs = [];
        for (let side = -1; side <= 1; side += 2) {
          for (let seg = -1; seg <= 1; seg++) {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(side * 0.38, 0.12, seg * 0.25);
            leg.rotation.z = side * 0.55;
            root.add(leg);
            animatedParts.legs.push(leg);
          }
        }
        break;
      }

      case SpeciesId.ECHO_STALKER: {
        // Sleek shadowy torso
        const torsoGeo = new THREE.BoxGeometry(0.38, 0.3, 0.9);
        geometries.push(torsoGeo);
        const torsoMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.6,
          metalness: 0.4,
        });
        materials.push(torsoMat);
        const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
        torsoMesh.position.y = 0.4;
        root.add(torsoMesh);

        // Acoustic Echolocation Crest
        const crestGeo = new THREE.DodecahedronGeometry(0.22, 0);
        geometries.push(crestGeo);
        const crestMat = new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          emissive: 0x7e22ce,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        });
        materials.push(crestMat);
        const crestMesh = new THREE.Mesh(crestGeo, crestMat);
        crestMesh.position.set(0, 0.58, 0.45);
        root.add(crestMesh);
        animatedParts.glowMesh = crestMesh;

        // 4 Slender Stalking Legs
        const legGeo = new THREE.CylinderGeometry(0.04, 0.02, 0.55, 4);
        geometries.push(legGeo);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5 });
        materials.push(legMat);
        animatedParts.legs = [];
        for (let side = -1; side <= 1; side += 2) {
          for (let seg = -1; seg <= 1; seg += 2) {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(side * 0.25, 0.22, seg * 0.32);
            leg.rotation.z = side * 0.3;
            root.add(leg);
            animatedParts.legs.push(leg);
          }
        }
        break;
      }

      case SpeciesId.CRYSTAL_GUARDIAN: {
        // Monolithic Boulder Body
        const bodyGeo = new THREE.DodecahedronGeometry(0.95, 0);
        geometries.push(bodyGeo);
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.85,
          metalness: 0.2,
        });
        materials.push(bodyMat);
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        bodyMesh.position.y = 0.85;
        root.add(bodyMesh);

        // Back Prism Spire Cluster
        const spireGeo = new THREE.ConeGeometry(0.18, 1.1, 5);
        geometries.push(spireGeo);
        const spireMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.7,
          roughness: 0.15,
          metalness: 0.7,
        });
        materials.push(spireMat);
        animatedParts.spines = [];
        const offsets = [
          { x: 0, y: 1.45, z: 0 },
          { x: -0.3, y: 1.3, z: -0.2 },
          { x: 0.3, y: 1.3, z: -0.2 },
          { x: 0, y: 1.25, z: -0.4 },
        ];
        offsets.forEach((off, i) => {
          const spire = new THREE.Mesh(spireGeo, spireMat);
          spire.position.set(off.x, off.y, off.z);
          root.add(spire);
          animatedParts.spines?.push(spire);
          if (i === 0) animatedParts.glowMesh = spire;
        });

        // 4 Pillar Legs
        const legGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.65, 6);
        geometries.push(legGeo);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
        materials.push(legMat);
        for (let side = -1; side <= 1; side += 2) {
          for (let seg = -1; seg <= 1; seg += 2) {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(side * 0.5, 0.32, seg * 0.45);
            root.add(leg);
          }
        }
        break;
      }

      case SpeciesId.AETHER_DRIFTER: {
        // Translucent Floating Bell
        const bellGeo = new THREE.SphereGeometry(0.65, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65);
        geometries.push(bellGeo);
        const bellMat = new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.6,
          roughness: 0.1,
          transparent: true,
          opacity: 0.85,
        });
        materials.push(bellMat);
        const bellMesh = new THREE.Mesh(bellGeo, bellMat);
        bellMesh.rotation.x = Math.PI;
        bellMesh.position.y = 0.5;
        root.add(bellMesh);
        animatedParts.glowMesh = bellMesh;

        // Undulating Tentacles
        const tentGeo = new THREE.CylinderGeometry(0.03, 0.015, 1.1, 4);
        geometries.push(tentGeo);
        const tentMat = new THREE.MeshStandardMaterial({
          color: 0x6ee7b7,
          emissive: 0x059669,
          emissiveIntensity: 0.4,
          transparent: true,
          opacity: 0.75,
        });
        materials.push(tentMat);
        animatedParts.tentacles = [];
        for (let i = 0; i < 5; i++) {
          const angle = (i * Math.PI * 2) / 5;
          const tent = new THREE.Mesh(tentGeo, tentMat);
          tent.position.set(Math.cos(angle) * 0.35, -0.2, Math.sin(angle) * 0.35);
          root.add(tent);
          animatedParts.tentacles.push(tent);
        }
        break;
      }

      case SpeciesId.BURROWER: {
        // Armored Oval Body
        const bodyGeo = new THREE.BoxGeometry(0.45, 0.28, 0.65);
        geometries.push(bodyGeo);
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x78350f,
          roughness: 0.65,
          metalness: 0.35,
        });
        materials.push(bodyMat);
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        bodyMesh.position.y = 0.2;
        root.add(bodyMesh);

        // Digging Claws
        const clawGeo = new THREE.ConeGeometry(0.08, 0.28, 4);
        geometries.push(clawGeo);
        const clawMat = new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xd97706,
          emissiveIntensity: 0.5,
          roughness: 0.3,
        });
        materials.push(clawMat);
        animatedParts.legs = [];
        for (let side = -1; side <= 1; side += 2) {
          const claw = new THREE.Mesh(clawGeo, clawMat);
          claw.position.set(side * 0.24, 0.12, 0.32);
          claw.rotation.x = Math.PI / 2;
          claw.rotation.z = side * 0.3;
          root.add(claw);
          animatedParts.legs.push(claw);
        }
        break;
      }

      case SpeciesId.SKY_RAY: {
        // Streamlined Manta-like Wing Mantle
        const wingLGeo = new THREE.BoxGeometry(1.6, 0.08, 1.2);
        const wingRGeo = new THREE.BoxGeometry(1.6, 0.08, 1.2);
        geometries.push(wingLGeo, wingRGeo);
        const wingMat = new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: 0x0369a1,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        });
        materials.push(wingMat);

        const wingL = new THREE.Mesh(wingLGeo, wingMat);
        wingL.position.set(0.85, 0, 0);
        const wingR = new THREE.Mesh(wingRGeo, wingMat);
        wingR.position.set(-0.85, 0, 0);
        root.add(wingL, wingR);
        animatedParts.wings = [wingL, wingR];

        // Central Fuselage & Tail
        const bodyGeo = new THREE.ConeGeometry(0.35, 2.2, 5);
        geometries.push(bodyGeo);
        const bodyMesh = new THREE.Mesh(bodyGeo, wingMat);
        bodyMesh.rotation.x = Math.PI / 2;
        root.add(bodyMesh);

        // Bioluminescent Ridge
        const ridgeGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 4);
        geometries.push(ridgeGeo);
        const ridgeMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.2,
        });
        materials.push(ridgeMat);
        const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat);
        ridgeMesh.rotation.x = Math.PI / 2;
        ridgeMesh.position.y = 0.12;
        root.add(ridgeMesh);
        animatedParts.glowMesh = ridgeMesh;
        break;
      }

      case SpeciesId.THE_ANCIENT: {
        // Colossal segmented leviathan
        const segMat = new THREE.MeshStandardMaterial({
          color: 0x0c4a6e,
          roughness: 0.5,
          metalness: 0.3,
        });
        materials.push(segMat);

        const spineMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        });
        materials.push(spineMat);

        animatedParts.bodySegments = [];
        const segmentCount = 5;
        for (let i = 0; i < segmentCount; i++) {
          const radius = 1.6 - i * 0.22;
          const segGeo = new THREE.DodecahedronGeometry(radius, 0);
          geometries.push(segGeo);
          const segMesh = new THREE.Mesh(segGeo, segMat);
          segMesh.position.z = -i * 2.8;
          root.add(segMesh);
          animatedParts.bodySegments.push(segMesh);

          // Glowing dorsal spire per segment
          const spineGeo = new THREE.ConeGeometry(0.28, 1.6 - i * 0.18, 5);
          geometries.push(spineGeo);
          const spineMesh = new THREE.Mesh(spineGeo, spineMat);
          spineMesh.position.set(0, radius + 0.8, -i * 2.8);
          root.add(spineMesh);
          if (i === 0) animatedParts.glowMesh = spineMesh;
        }

        // Colossal Pectoral Sweepers
        const finGeo = new THREE.BoxGeometry(4.0, 0.15, 2.2);
        geometries.push(finGeo);
        const finL = new THREE.Mesh(finGeo, segMat);
        finL.position.set(2.4, -0.2, 0);
        const finR = new THREE.Mesh(finGeo, segMat);
        finR.position.set(-2.4, -0.2, 0);
        root.add(finL, finR);
        animatedParts.wings = [finL, finR];
        break;
      }
    }

    return {
      id: creature.id,
      speciesId: creature.speciesId,
      root,
      animatedParts,
      materials,
      geometries,
    };
  }

  private disposeRig(rig: CreatureVisualRig): void {
    this.group.remove(rig.root);
    for (const g of rig.geometries) {
      g.dispose();
    }
    for (const m of rig.materials) {
      m.dispose();
    }
  }

  public dispose(): void {
    for (const rig of this.rigs.values()) {
      this.disposeRig(rig);
    }
    this.rigs.clear();
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}
