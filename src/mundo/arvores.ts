// ============================================================
// MUNDO / ÁRVORES — floresta low poly com InstancedMesh:
// milhares de árvores desenhadas em só 2 chamadas de desenho
// (troncos + copas), para não travar no celular.
// As árvores nascem onde o bioma é floresta; quando você edita
// a terra, elas se reposicionam sozinhas.
// ============================================================
import * as THREE from 'three';
import { Terreno, LARGURA, PROFUNDIDADE, rngComSemente } from './terreno';

const MAX_ARVORES = 5200;

export class Arvores {
  grupo = new THREE.Group();
  private troncos: THREE.InstancedMesh;
  private copas: THREE.InstancedMesh;
  private materialCopa: THREE.MeshStandardMaterial;
  quantidade = 0;

  constructor() {
    const geoTronco = new THREE.CylinderGeometry(0.35, 0.55, 2.6, 5);
    geoTronco.translate(0, 1.3, 0);
    const geoCopa = new THREE.ConeGeometry(2.3, 6.4, 6);
    geoCopa.translate(0, 5.4, 0);
    this.troncos = new THREE.InstancedMesh(
      geoTronco,
      new THREE.MeshStandardMaterial({ color: 0x6e4a2f, flatShading: true, roughness: 1 }),
      MAX_ARVORES,
    );
    this.materialCopa = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.95 });
    this.copas = new THREE.InstancedMesh(geoCopa, this.materialCopa, MAX_ARVORES);
    this.troncos.count = 0;
    this.copas.count = 0;
    this.grupo.add(this.troncos, this.copas);
  }

  /** Vento balança as copas (deslocamento leve, sem recalcular instâncias). */
  balancar(tempo: number, vento: number) {
    const forca = Math.max(0, vento - 0.12);
    this.copas.position.x = Math.sin(tempo * 2.1) * 0.55 * forca;
    this.copas.position.z = Math.cos(tempo * 1.7) * 0.4 * forca;
    this.copas.rotation.z = Math.sin(tempo * 1.9) * 0.006 * forca;
  }

  /** Replanta a floresta conforme o terreno e a estação atuais */
  replantar(terreno: Terreno, estacao: number) {
    const rng = rngComSemente(terreno.semente * 31 + 7);
    const matriz = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const rot = new THREE.Quaternion();
    const escala = new THREE.Vector3();
    const eixoY = new THREE.Vector3(0, 1, 0);
    const cor = new THREE.Color();
    const inverno = Math.max(0, 1 - Math.abs(estacao - 3));
    const outono = Math.max(0, 1 - Math.abs(estacao - 2));
    let n = 0;

    // Varre o mapa em passos de 11 unidades, com sorteio determinístico
    for (let z = 8; z < PROFUNDIDADE - 8 && n < MAX_ARVORES; z += 11) {
      for (let x = 8; x < LARGURA - 8 && n < MAX_ARVORES; x += 11) {
        const sorteio = rng();
        const jx = x + (rng() - 0.5) * 9;
        const jz = z + (rng() - 0.5) * 9;
        if (terreno.biomaEm(jx, jz, estacao) !== 'floresta') continue;
        const umidade = terreno.umidadeEm(jx, jz);
        const fertilidade = terreno.fertilidadeEm(jx, jz);
        // Floresta densa onde é úmido/fértil, rala onde é seco
        if (sorteio > 0.22 + umidade * 0.68 + fertilidade * 0.28) continue;
        const h = terreno.alturaEm(jx, jz);
        const s = 0.8 + rng() * 0.9;
        pos.set(jx - LARGURA / 2, h - 0.2, jz - PROFUNDIDADE / 2);
        rot.setFromAxisAngle(eixoY, rng() * Math.PI * 2);
        escala.set(s, s * (0.9 + rng() * 0.35), s);
        matriz.compose(pos, rot, escala);
        this.troncos.setMatrixAt(n, matriz);
        this.copas.setMatrixAt(n, matriz);
        // Cor da copa: verde variado → laranja no outono → esbranquiçado no inverno
        cor.setHSL(0.32 + rng() * 0.05, 0.55, 0.26 + rng() * 0.12);
        if (outono > 0) cor.lerp(new THREE.Color().setHSL(0.07 + rng() * 0.04, 0.75, 0.42), outono * 0.85);
        if (inverno > 0) cor.lerp(new THREE.Color(0xdfe9ef), inverno * 0.55);
        this.copas.setColorAt(n, cor);
        n++;
      }
    }
    this.quantidade = n;
    this.troncos.count = n;
    this.copas.count = n;
    this.troncos.instanceMatrix.needsUpdate = true;
    this.copas.instanceMatrix.needsUpdate = true;
    if (this.copas.instanceColor) this.copas.instanceColor.needsUpdate = true;
  }
}
