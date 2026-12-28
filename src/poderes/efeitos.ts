// ============================================================
// PODERES / EFEITOS — desenho dos poderes e do clima.
// Orçamento fixo de partículas/instâncias para celular:
// nuvens instanciadas, chuva em Points, auras reutilizáveis.
// ============================================================
import * as THREE from 'three';
import { LARGURA, PROFUNDIDADE, type Terreno } from '../mundo/terreno';
import type { Simulacao, TipoRecurso } from '../agentes/simulacao';
import type { Poderes, EfeitoPoder } from './poderes';

const MAX_NUVENS = 30;
const MAX_CHUVA = 850;
const MAX_RECURSOS = 90;
const CORES_RECURSO: Record<TipoRecurso, number> = {
  comida: 0xe23b3b, madeira: 0x8a5a2e, pedra: 0x9a958c,
  ferro: 0xb8c4cc, petroleo: 0x20242a, uranio: 0x7ee83a,
};
const EMOJI_RECURSO: Record<TipoRecurso, string> = {
  comida: '🍎', madeira: '🪵', pedra: '🪨', ferro: '⛓️', petroleo: '🛢️', uranio: '☢️',
};

function texturaEmoji(emoji: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '72px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 48, 52);
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/**
 * Opacidade das nuvens conforme a distância da câmera: de
 * perto elas dão clima; na visão de mapa (afastado) quase
 * somem para não cobrir as ilhas (foto do Hilton, Etapa 9).
 */
export function opacidadeNuvens(distanciaCamera: number, chuva: number): number {
  const base = 0.16 + chuva * 0.40;
  const fatorMapa = distanciaCamera <= 850 ? 1
    : distanciaCamera >= 1650 ? 0.10
    : 1 - ((distanciaCamera - 850) / 800) * 0.90;
  return Math.max(0.015, base * fatorMapa);
}

interface Aura {
  pontos: THREE.Points;
  velocidades: Float32Array;
  idade: number;
  duracao: number;
}
interface Onda { malha: THREE.Mesh; idade: number; direcao: THREE.Vector3 }

export class EfeitosPoderes {
  grupo = new THREE.Group();
  private nuvens: THREE.InstancedMesh;
  private materialNuvem: THREE.MeshStandardMaterial;
  private posNuvens: { x: number; y: number; z: number; escala: number }[] = [];
  private chuvaPontos: THREE.Points;
  private chuvaPos: Float32Array;
  private ventoLinhas: THREE.LineSegments;
  private ventoPos: Float32Array;
  private recursosMalha: THREE.InstancedMesh;
  private recursosSprites: THREE.Sprite[] = [];
  private materiaisRecurso = new Map<TipoRecurso, THREE.SpriteMaterial>();
  private auras: Aura[] = [];
  private ondas: Onda[] = [];
  private raioLinha: THREE.Line | null = null;
  private raioIdade = 99;
  private luzFlash = new THREE.PointLight(0xcfe6ff, 0, 900, 1.4);
  private matriz = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private rot = new THREE.Quaternion();
  private escala = new THREE.Vector3();
  private cor = new THREE.Color();
  private tempo = 0;

  constructor() {
    // Nuvens low poly: esferas achatadas instanciadas.
    const geoNuvem = new THREE.SphereGeometry(1, 8, 6);
    geoNuvem.scale(1.7, 0.42, 1);
    this.materialNuvem = new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.4, flatShading: true,
      roughness: 1, depthWrite: false,
    });
    this.nuvens = new THREE.InstancedMesh(geoNuvem, this.materialNuvem, MAX_NUVENS);
    this.nuvens.frustumCulled = false;
    for (let i = 0; i < MAX_NUVENS; i++) {
      this.posNuvens.push({
        x: (Math.random() - 0.5) * 1500,
        y: 205 + Math.random() * 110, // mais altas: não tampam a ilha
        z: (Math.random() - 0.5) * 1300,
        escala: 20 + Math.random() * 38, // menores que na Etapa 8
      });
    }
    this.grupo.add(this.nuvens);

    // Chuva: pontos reciclados numa caixa ao redor da câmera.
    this.chuvaPos = new Float32Array(MAX_CHUVA * 3);
    for (let i = 0; i < MAX_CHUVA; i++) {
      this.chuvaPos[i * 3] = (Math.random() - 0.5) * 760;
      this.chuvaPos[i * 3 + 1] = Math.random() * 260;
      this.chuvaPos[i * 3 + 2] = (Math.random() - 0.5) * 760;
    }
    const geoChuva = new THREE.BufferGeometry();
    geoChuva.setAttribute('position', new THREE.BufferAttribute(this.chuvaPos, 3));
    this.chuvaPontos = new THREE.Points(geoChuva, new THREE.PointsMaterial({
      color: 0xbfe2ff, size: 2.2, transparent: true, opacity: 0.72, depthWrite: false,
    }));
    this.chuvaPontos.frustumCulled = false;
    this.grupo.add(this.chuvaPontos);

    // Vento: risquinhos brancos correndo.
    this.ventoPos = new Float32Array(90 * 2 * 3);
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() - 0.5) * 900, y = 18 + Math.random() * 90;
      const z = (Math.random() - 0.5) * 900;
      this.ventoPos.set([x, y, z, x + 16, y, z], i * 6);
    }
    const geoVento = new THREE.BufferGeometry();
    geoVento.setAttribute('position', new THREE.BufferAttribute(this.ventoPos, 3));
    this.ventoLinhas = new THREE.LineSegments(geoVento, new THREE.LineBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0,
    }));
    this.ventoLinhas.frustumCulled = false;
    this.grupo.add(this.ventoLinhas);

    // Recursos: montinhos coloridos + emoji flutuando.
    const geoRecurso = new THREE.ConeGeometry(3.4, 5.2, 7);
    geoRecurso.translate(0, 2.6, 0);
    this.recursosMalha = new THREE.InstancedMesh(
      geoRecurso,
      new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }),
      MAX_RECURSOS,
    );
    this.recursosMalha.count = 0;
    this.recursosMalha.frustumCulled = false;
    this.grupo.add(this.recursosMalha);
    for (let i = 0; i < MAX_RECURSOS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
      sprite.scale.setScalar(7);
      sprite.visible = false;
      sprite.renderOrder = 18;
      this.recursosSprites.push(sprite);
      this.grupo.add(sprite);
    }
    this.grupo.add(this.luzFlash);
  }

  private materialRecurso(tipo: TipoRecurso): THREE.SpriteMaterial {
    let mat = this.materiaisRecurso.get(tipo);
    if (!mat) {
      mat = new THREE.SpriteMaterial({
        map: texturaEmoji(EMOJI_RECURSO[tipo]), transparent: true, depthTest: false,
      });
      this.materiaisRecurso.set(tipo, mat);
    }
    return mat;
  }

  private altura(terreno: Terreno, x: number, z: number) {
    return Math.max(terreno.alturaEm(x, z), 0);
  }

  private nascerAura(efeito: EfeitoPoder, terreno: Terreno, corHex: number, subir: boolean) {
    const qtd = 90;
    const pos = new Float32Array(qtd * 3);
    const vel = new Float32Array(qtd * 3);
    const yBase = this.altura(terreno, efeito.x, efeito.z);
    for (let i = 0; i < qtd; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * efeito.raio;
      pos[i * 3] = efeito.x - LARGURA / 2 + Math.cos(a) * r;
      pos[i * 3 + 1] = yBase + 2 + Math.random() * 18;
      pos[i * 3 + 2] = efeito.z - PROFUNDIDADE / 2 + Math.sin(a) * r;
      vel[i * 3] = (Math.random() - 0.5) * 5;
      vel[i * 3 + 1] = (subir ? 13 : -7) + Math.random() * 8;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pontos = new THREE.Points(geo, new THREE.PointsMaterial({
      color: corHex, size: 3.4, transparent: true, opacity: 0.92, depthWrite: false,
    }));
    pontos.frustumCulled = false;
    this.grupo.add(pontos);
    this.auras.push({ pontos, velocidades: vel, idade: 0, duracao: 1.7 });
  }

  private nascerRaio(efeito: EfeitoPoder, terreno: Terreno) {
    if (this.raioLinha) {
      this.grupo.remove(this.raioLinha);
      this.raioLinha.geometry.dispose();
    }
    const pontos: THREE.Vector3[] = [];
    const x0 = efeito.x - LARGURA / 2, z0 = efeito.z - PROFUNDIDADE / 2;
    const yChao = this.altura(terreno, efeito.x, efeito.z);
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      pontos.push(new THREE.Vector3(
        x0 + (i === 0 || i === 9 ? 0 : (Math.random() - 0.5) * 24 * (1 - t)),
        yChao + (1 - t) * 230,
        z0 + (i === 0 || i === 9 ? 0 : (Math.random() - 0.5) * 24 * (1 - t)),
      ));
    }
    this.raioLinha = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pontos),
      new THREE.LineBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 1 }),
    );
    this.raioLinha.renderOrder = 30;
    this.grupo.add(this.raioLinha);
    this.raioIdade = 0;
    this.luzFlash.position.set(x0, yChao + 90, z0);
    this.luzFlash.intensity = 90000;
  }

  private nascerOnda(efeito: EfeitoPoder) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, 0, Math.PI * 0.9);
    const malha = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x2e9fd8, transparent: true, opacity: 0.68,
      side: THREE.DoubleSide, flatShading: true, roughness: 0.25,
    }));
    malha.position.set(efeito.x - LARGURA / 2, 5, efeito.z - PROFUNDIDADE / 2);
    malha.scale.set(efeito.raio * 0.35, 15, efeito.raio * 0.35);
    const direcao = new THREE.Vector3(-malha.position.x, 0, -malha.position.z).normalize();
    malha.rotation.y = Math.atan2(direcao.x, direcao.z);
    this.grupo.add(malha);
    this.ondas.push({ malha, idade: 0, direcao });
  }

  private consumirEfeitos(poderes: Poderes, terreno: Terreno) {
    for (const efeito of poderes.efeitos.splice(0)) {
      switch (efeito.tipo) {
        case 'raio': this.nascerRaio(efeito, terreno); break;
        case 'tsunami': this.nascerOnda(efeito); break;
        case 'cura': this.nascerAura(efeito, terreno, 0x51e07a, true); break;
        case 'fertilidade': case 'floresta': this.nascerAura(efeito, terreno, 0x8ee86a, true); break;
        case 'praga': this.nascerAura(efeito, terreno, 0x9ee83a, false); break;
        case 'vulcao': this.nascerAura({ ...efeito, raio: efeito.raio * 0.55 }, terreno, 0xff6a22, true); break;
        case 'terremoto': this.nascerAura(efeito, terreno, 0xc9a86a, true); break;
        case 'sol': this.nascerAura(efeito, terreno, 0xffd75e, false); break;
        case 'recurso': this.nascerAura({ ...efeito, raio: 24 }, terreno, 0xffe27a, true); break;
        case 'bomba':
          this.nascerAura({ ...efeito, raio: 150 }, terreno, 0xff6a22, true);
          this.nascerAura({ ...efeito, raio: 95 }, terreno, 0x9ee83a, false);
          break;
        default: break;
      }
    }
  }

  atualizar(dt: number, centroCamera: THREE.Vector3, poderes: Poderes,
    terreno: Terreno, sim: Simulacao, luzDoDia: number, distanciaCamera = 780) {
    this.tempo += dt;
    this.consumirEfeitos(poderes, terreno);

    // Nuvens: mais e mais escuras quando chove; andam com o vento.
    const qtdNuvens = Math.round(7 + poderes.chuva * (MAX_NUVENS - 7));
    const vx = Math.cos(poderes.direcaoVento) * (7 + poderes.vento * 42);
    const vz = Math.sin(poderes.direcaoVento) * (7 + poderes.vento * 42);
    this.posNuvens.forEach((nuvem, i) => {
      nuvem.x += vx * dt; nuvem.z += vz * dt;
      if (nuvem.x > 850) nuvem.x = -850;
      if (nuvem.x < -850) nuvem.x = 850;
      if (nuvem.z > 760) nuvem.z = -760;
      if (nuvem.z < -760) nuvem.z = 760;
      this.pos.set(nuvem.x, nuvem.y, nuvem.z);
      this.rot.identity();
      this.escala.setScalar(nuvem.escala);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.nuvens.setMatrixAt(i, this.matriz);
    });
    this.materialNuvem.opacity = opacidadeNuvens(distanciaCamera, poderes.chuva);
    this.nuvens.visible = this.materialNuvem.opacity > 0.02;
    this.nuvens.count = qtdNuvens;
    this.nuvens.instanceMatrix.needsUpdate = true;
    this.materialNuvem.color.set(0xffffff)
      .lerp(new THREE.Color(0x59636e), poderes.chuva * 0.78)
      .multiplyScalar(0.35 + luzDoDia * 0.65);

    // Chuva caindo ao redor da câmera.
    const qtdChuva = Math.floor(MAX_CHUVA * poderes.chuva);
    this.chuvaPontos.visible = qtdChuva > 8;
    if (this.chuvaPontos.visible) {
      for (let i = 0; i < qtdChuva; i++) {
        let y = this.chuvaPos[i * 3 + 1] - dt * (150 + poderes.vento * 70);
        this.chuvaPos[i * 3] += vx * dt * 0.55;
        if (y < 0) {
          y = 230 + Math.random() * 40;
          this.chuvaPos[i * 3] = (Math.random() - 0.5) * 760;
          this.chuvaPos[i * 3 + 2] = (Math.random() - 0.5) * 760;
        }
        this.chuvaPos[i * 3 + 1] = y;
      }
      this.chuvaPontos.position.set(centroCamera.x, 0, centroCamera.z);
      this.chuvaPontos.geometry.setDrawRange(0, qtdChuva);
      (this.chuvaPontos.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // Vento visível quando forte.
    const matVento = this.ventoLinhas.material as THREE.LineBasicMaterial;
    matVento.opacity = Math.max(0, poderes.vento - 0.42) * 0.75;
    this.ventoLinhas.visible = matVento.opacity > 0.02;
    if (this.ventoLinhas.visible) {
      for (let i = 0; i < 90; i++) {
        for (let ponta = 0; ponta < 2; ponta++) {
          const j = i * 6 + ponta * 3;
          this.ventoPos[j] += vx * dt * 2.4;
          this.ventoPos[j + 2] += vz * dt * 2.4;
          if (Math.abs(this.ventoPos[j]) > 520) this.ventoPos[j] *= -0.95;
          if (Math.abs(this.ventoPos[j + 2]) > 520) this.ventoPos[j + 2] *= -0.95;
        }
      }
      this.ventoLinhas.position.set(centroCamera.x, 0, centroCamera.z);
      (this.ventoLinhas.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // Raio some rápido; flash ilumina a cena por um instante.
    this.raioIdade += dt;
    if (this.raioLinha) {
      const mat = this.raioLinha.material as THREE.LineBasicMaterial;
      mat.opacity = Math.max(0, 1 - this.raioIdade * 3.2);
      this.raioLinha.visible = mat.opacity > 0;
    }
    this.luzFlash.intensity = Math.max(0, this.luzFlash.intensity - dt * 420000);

    // Auras de partículas.
    this.auras = this.auras.filter((aura) => {
      aura.idade += dt;
      const pos = (aura.pontos.geometry.getAttribute('position') as THREE.BufferAttribute)
        .array as Float32Array;
      for (let i = 0; i < pos.length; i++) pos[i] += aura.velocidades[i] * dt;
      (aura.pontos.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      const mat = aura.pontos.material as THREE.PointsMaterial;
      mat.opacity = Math.max(0, 0.92 * (1 - aura.idade / aura.duracao));
      if (aura.idade >= aura.duracao) {
        this.grupo.remove(aura.pontos);
        aura.pontos.geometry.dispose();
        mat.dispose();
        return false;
      }
      return true;
    });

    // Onda do tsunami avança e se desfaz.
    this.ondas = this.ondas.filter((onda) => {
      onda.idade += dt;
      const t = onda.idade / 3.2;
      onda.malha.position.addScaledVector(onda.direcao, dt * 62);
      onda.malha.position.y = 5 + Math.sin(Math.min(1, t) * Math.PI) * 7;
      onda.malha.scale.x *= 1 + dt * 0.22;
      onda.malha.scale.z *= 1 + dt * 0.22;
      (onda.malha.material as THREE.MeshStandardMaterial).opacity = 0.68 * (1 - t);
      if (t >= 1) {
        this.grupo.remove(onda.malha);
        onda.malha.geometry.dispose();
        (onda.malha.material as THREE.Material).dispose();
        return false;
      }
      return true;
    });

    // Marcadores de recursos depositados.
    const recursos = sim.recursos.slice(0, MAX_RECURSOS);
    recursos.forEach((recurso, i) => {
      const y = this.altura(terreno, recurso.x, recurso.z);
      const escala = 0.75 + Math.min(1.1, recurso.quantidade / 18);
      this.pos.set(recurso.x - LARGURA / 2, y, recurso.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), recurso.id * 1.7);
      this.escala.setScalar(escala);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.recursosMalha.setMatrixAt(i, this.matriz);
      this.recursosMalha.setColorAt(i, this.cor.set(CORES_RECURSO[recurso.tipo]));
      const sprite = this.recursosSprites[i];
      sprite.material = this.materialRecurso(recurso.tipo);
      sprite.position.set(recurso.x - LARGURA / 2,
        y + 9 + Math.sin(this.tempo * 2.2 + recurso.id) * 0.7,
        recurso.z - PROFUNDIDADE / 2);
      sprite.visible = true;
    });
    this.recursosMalha.count = recursos.length;
    this.recursosMalha.instanceMatrix.needsUpdate = true;
    if (this.recursosMalha.instanceColor) this.recursosMalha.instanceColor.needsUpdate = true;
    for (let i = recursos.length; i < MAX_RECURSOS; i++) this.recursosSprites[i].visible = false;
  }
}
