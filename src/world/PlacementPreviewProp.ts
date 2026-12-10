import * as THREE from 'three';
import { BasePlacementValidation } from '../gameplay/base/BaseTypes';

/**
 * Translucent grid-snapped holographic placement preview rendered during Build Mode.
 * Displays valid (cyan) or invalid (red) bounding box plus front-orientation arrow so players
 * can orient doorways and Habitat entrances accurately before placing.
 */
export class PlacementPreviewProp {
  public readonly group = new THREE.Group();

  private readonly fillMesh: THREE.Mesh;
  private readonly edgeLines: THREE.LineSegments;
  private readonly arrowMesh: THREE.Mesh;
  private readonly fillMat: THREE.MeshBasicMaterial;
  private readonly edgeMat: THREE.LineBasicMaterial;
  private readonly arrowMat: THREE.MeshBasicMaterial;
  private readonly boxGeo: THREE.BoxGeometry;
  private readonly edgesGeo: THREE.EdgesGeometry;
  private readonly arrowGeo: THREE.ConeGeometry;

  constructor(scene: THREE.Scene) {
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.edgesGeo = new THREE.EdgesGeometry(this.boxGeo);
    this.arrowGeo = new THREE.ConeGeometry(0.18, 0.42, 4);
    this.arrowGeo.rotateX(Math.PI / 2);

    this.fillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.edgeMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.9,
    });
    this.arrowMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    this.fillMesh = new THREE.Mesh(this.boxGeo, this.fillMat);
    this.edgeLines = new THREE.LineSegments(this.edgesGeo, this.edgeMat);
    this.arrowMesh = new THREE.Mesh(this.arrowGeo, this.arrowMat);

    this.group.add(this.fillMesh, this.edgeLines, this.arrowMesh);
    this.group.visible = false;
    scene.add(this.group);
  }

  public update(validation: BasePlacementValidation | null): void {
    if (!validation) {
      this.group.visible = false;
      return;
    }

    const { bounds, canPlace, rotationQuarterTurns } = validation;
    const width = Math.max(0.1, bounds.maxX - bounds.minX);
    const height = Math.max(0.1, bounds.maxY - bounds.minY);
    const depth = Math.max(0.1, bounds.maxZ - bounds.minZ);

    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cy = (bounds.minY + bounds.maxY) * 0.5;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5;

    this.group.position.set(cx, cy, cz);

    this.fillMesh.scale.set(width, height, depth);
    this.edgeLines.scale.set(width + 0.01, height + 0.01, depth + 0.01);

    // Position front-facing orientation indicator at ground level outside the front face
    const angle = rotationQuarterTurns * (Math.PI / 2);
    const forwardX = Math.sin(angle);
    const forwardZ = Math.cos(angle);
    const reach =
      (rotationQuarterTurns % 2 === 0 ? depth : width) * 0.5 + 0.34;
    this.arrowMesh.position.set(
      forwardX * reach,
      -height * 0.5 + 0.18,
      forwardZ * reach
    );
    this.arrowMesh.rotation.set(0, angle, 0);

    const fillColor = canPlace ? 0x38bdf8 : 0xef4444;
    const edgeColor = canPlace ? 0x7dd3fc : 0xfca5a5;
    this.fillMat.color.setHex(fillColor);
    this.edgeMat.color.setHex(edgeColor);
    this.arrowMat.color.setHex(edgeColor);

    this.group.visible = true;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.boxGeo.dispose();
    this.edgesGeo.dispose();
    this.arrowGeo.dispose();
    this.fillMat.dispose();
    this.edgeMat.dispose();
    this.arrowMat.dispose();
  }
}
