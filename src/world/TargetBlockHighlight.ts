import * as THREE from 'three';
import { VoxelTargetHit } from './VoxelRaycast';

/**
 * Subtle futuristic wireframe highlight around the currently targeted voxel.
 * Switches tint between amber (editable) and coral-red (protected bedrock/spacecraft).
 */
export class TargetBlockHighlight {
  public readonly group = new THREE.Group();

  private readonly edgeLines: THREE.LineSegments;
  private readonly lineMaterial: THREE.LineBasicMaterial;
  private readonly faceHighlight: THREE.Mesh;
  private readonly faceMaterial: THREE.MeshBasicMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly editableColor = new THREE.Color('#f59e0b');
  private readonly protectedColor = new THREE.Color('#ef4444');

  constructor(scene: THREE.Scene) {
    const boxGeo = new THREE.BoxGeometry(1.012, 1.012, 1.012);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();

    this.lineMaterial = new THREE.LineBasicMaterial({
      color: this.editableColor,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    });
    this.edgeLines = new THREE.LineSegments(edgesGeo, this.lineMaterial);
    this.edgeLines.renderOrder = 5;
    this.group.add(this.edgeLines);

    // Subtle translucent face tint on the targeted block face so placement side is unmistakable
    const planeGeo = new THREE.PlaneGeometry(0.98, 0.98);
    this.faceMaterial = new THREE.MeshBasicMaterial({
      color: this.editableColor,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.faceHighlight = new THREE.Mesh(planeGeo, this.faceMaterial);
    this.faceHighlight.renderOrder = 4;
    this.group.add(this.faceHighlight);

    this.disposables.push(edgesGeo, this.lineMaterial, planeGeo, this.faceMaterial);
    this.group.visible = false;
    scene.add(this.group);
  }

  public update(hit: VoxelTargetHit | null): void {
    if (!hit) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.group.position.set(
      hit.voxelPos.x + 0.5,
      hit.voxelPos.y + 0.5,
      hit.voxelPos.z + 0.5
    );

    const activeColor = hit.isProtected
      ? this.protectedColor
      : this.editableColor;
    this.lineMaterial.color.copy(activeColor);
    this.faceMaterial.color.copy(activeColor);

    // Orient subtle face plane flush against the targeted voxel face
    const nx = hit.normal.x;
    const ny = hit.normal.y;
    const nz = hit.normal.z;
    this.faceHighlight.position.set(nx * 0.506, ny * 0.506, nz * 0.506);

    if (ny > 0) {
      this.faceHighlight.rotation.set(-Math.PI / 2, 0, 0);
    } else if (ny < 0) {
      this.faceHighlight.rotation.set(Math.PI / 2, 0, 0);
    } else if (nx > 0) {
      this.faceHighlight.rotation.set(0, Math.PI / 2, 0);
    } else if (nx < 0) {
      this.faceHighlight.rotation.set(0, -Math.PI / 2, 0);
    } else if (nz < 0) {
      this.faceHighlight.rotation.set(0, Math.PI, 0);
    } else {
      this.faceHighlight.rotation.set(0, 0, 0);
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
