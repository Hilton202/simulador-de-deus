// ============================================================
// MUNDO / MAR — plano de água translúcido com ondulação leve.
// O mar fica na altura 0; o terreno acima disso é terra firme.
// ============================================================
import * as THREE from 'three';

export class Mar {
  mesh: THREE.Mesh;
  private material: THREE.MeshStandardMaterial;
  private tempo = 0;

  constructor() {
    // Plano bem maior que o mapa, para o horizonte ser só oceano
    const geo = new THREE.PlaneGeometry(5200, 5200, 48, 48);
    geo.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshStandardMaterial({
      color: 0x1d6f9f,
      transparent: true,
      opacity: 0.78,
      roughness: 0.25,
      metalness: 0.1,
      flatShading: true,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0;
  }

  atualizar(dt: number, luzDoDia: number) {
    this.tempo += dt;
    // Ondinha suave subindo e descendo
    this.mesh.position.y = Math.sin(this.tempo * 0.7) * 0.14;
    // Mar escuro à noite, azul vivo de dia
    this.material.color.set(0x0d2f4d).lerp(new THREE.Color(0x1d7fb8), 0.25 + luzDoDia * 0.75);
  }
}
