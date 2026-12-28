// ============================================================
// COMUNIDADES / RENDERIZAÇÃO — desenha a cara de cada era:
// construções públicas (mercado, fazenda, fábrica, usina,
// prédios, torre do futuro), estradas ligando comunidades,
// navios/carros/aviões de comércio, zonas de radiação e a
// coroa 👑 sobre reis/rainhas. Tudo com InstancedMesh e
// orçamento fixo, para caber no celular.
// ============================================================
import * as THREE from 'three';
import { LARGURA, PROFUNDIDADE, type Terreno } from '../mundo/terreno';
import type { Simulacao } from '../agentes/simulacao';
import type { TipoConstrucao } from './comunidades';

const MAX_CONSTRUCOES = 150;
const MAX_DENSIDADE = 640; // casas/blocos da população de fundo
const MAX_RUAS = 520;
const MAX_SEGMENTOS_ESTRADA = 420;
const MAX_VEICULOS = 36;
const MAX_RADIACAO = 8;

/** Altura/largura visual de cada construção (a era muda a cara da cidade). */
const FORMA: Record<TipoConstrucao, { largura: number; altura: number; telhado: boolean; torre: number }> = {
  fazenda:     { largura: 1.25, altura: 0.55, telhado: true,  torre: 0 },
  mercado:     { largura: 1.35, altura: 0.62, telhado: true,  torre: 0 },
  moinho:      { largura: 0.72, altura: 1.25, telhado: true,  torre: 1 },
  oficina:     { largura: 1.05, altura: 0.85, telhado: true,  torre: 0.7 },
  porto:       { largura: 1.45, altura: 0.5,  telhado: false, torre: 1.15 },
  ponte:     { largura: 2.6,  altura: 0.16, telhado: false, torre: 0 },
  fabrica:     { largura: 1.7,  altura: 1.0,  telhado: false, torre: 1.9 },
  usina:       { largura: 1.55, altura: 0.9,  telhado: false, torre: 2.3 },
  predio:      { largura: 0.95, altura: 2.7,  telhado: false, torre: 0 },
  laboratorio: { largura: 1.2,  altura: 1.15, telhado: false, torre: 0.8 },
  torre:       { largura: 0.62, altura: 4.4,  telhado: false, torre: 0 },
};

const COR_CONSTRUCAO: Record<TipoConstrucao, number> = {
  fazenda: 0xc9a86a, mercado: 0xe0b45c, moinho: 0xd8cfc0, oficina: 0xb08a68,
  porto: 0x8a6a4a, ponte: 0x9a7a52, fabrica: 0x9a6a5c, usina: 0x7a8894, predio: 0xaec6d8,
  laboratorio: 0xbfe3ea, torre: 0xd8e8ff,
};

function texturaEmoji(emoji: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '72px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 48, 52);
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

export class RenderComunidades {
  grupo = new THREE.Group();
  private corpos: THREE.InstancedMesh;
  private telhados: THREE.InstancedMesh;
  private torres: THREE.InstancedMesh;
  private estradas: THREE.InstancedMesh;
  private veiculosCorpo: THREE.InstancedMesh;
  private veiculosTopo: THREE.InstancedMesh;
  private radiacaoDiscos: THREE.InstancedMesh;
  private densidade: THREE.InstancedMesh;
  private densidadeTelhado: THREE.InstancedMesh;
  private ruas: THREE.InstancedMesh;
  private coroas: THREE.Sprite[] = [];
  private matriz = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private rot = new THREE.Quaternion();
  private escala = new THREE.Vector3();
  private eixoY = new THREE.Vector3(0, 1, 0);
  private cor = new THREE.Color();

  constructor() {
    const mat = () =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 });

    const geoCorpo = new THREE.BoxGeometry(8.6, 5.2, 7.4);
    geoCorpo.translate(0, 2.6, 0);
    this.corpos = new THREE.InstancedMesh(geoCorpo, mat(), MAX_CONSTRUCOES);

    const geoTelhado = new THREE.ConeGeometry(7.4, 4.2, 4);
    geoTelhado.rotateY(Math.PI / 4);
    geoTelhado.translate(0, 7.3, 0);
    this.telhados = new THREE.InstancedMesh(geoTelhado, mat(), MAX_CONSTRUCOES);

    // Torre/chaminé/farol: cilindro alto ao lado do corpo
    const geoTorre = new THREE.CylinderGeometry(1.15, 1.5, 9, 8);
    geoTorre.translate(3.4, 4.5, 0);
    this.torres = new THREE.InstancedMesh(geoTorre, mat(), MAX_CONSTRUCOES);

    // Estrada: segmentos finos deitados no chão
    const geoEstrada = new THREE.BoxGeometry(3.4, 0.35, 16);
    this.estradas = new THREE.InstancedMesh(
      geoEstrada,
      new THREE.MeshStandardMaterial({ color: 0x8a7a62, flatShading: true, roughness: 1 }),
      MAX_SEGMENTOS_ESTRADA);

    // Veículo: corpo alongado + topo (vela do navio / cabine / asa)
    const geoVeiculo = new THREE.BoxGeometry(2.6, 1.7, 7.2);
    geoVeiculo.translate(0, 1.1, 0);
    this.veiculosCorpo = new THREE.InstancedMesh(geoVeiculo, mat(), MAX_VEICULOS);
    const geoTopo = new THREE.ConeGeometry(2.3, 5.2, 4);
    geoTopo.translate(0, 4.4, 0);
    this.veiculosTopo = new THREE.InstancedMesh(geoTopo, mat(), MAX_VEICULOS);

    // Radiação: disco verde translúcido pulsante
    const geoDisco = new THREE.CircleGeometry(1, 36);
    geoDisco.rotateX(-Math.PI / 2);
    this.radiacaoDiscos = new THREE.InstancedMesh(
      geoDisco,
      new THREE.MeshBasicMaterial({
        color: 0x7ee83a, transparent: true, opacity: 0.30,
        depthWrite: false, side: THREE.DoubleSide,
      }),
      MAX_RADIACAO);

    // Densidade da população de fundo: casinhas/blocos em anéis
    // ao redor do centro — a cidade "enche" conforme os milhares.
    const geoDensidade = new THREE.BoxGeometry(6.4, 4.6, 5.6);
    geoDensidade.translate(0, 2.3, 0);
    this.densidade = new THREE.InstancedMesh(geoDensidade, mat(), MAX_DENSIDADE);
    const geoDensTelhado = new THREE.ConeGeometry(5.4, 3.2, 4);
    geoDensTelhado.rotateY(Math.PI / 4);
    geoDensTelhado.translate(0, 6.1, 0);
    this.densidadeTelhado = new THREE.InstancedMesh(geoDensTelhado, mat(), MAX_DENSIDADE);
    // Ruas urbanas radiais + anéis (planejamento da cidade)
    const geoRua = new THREE.BoxGeometry(2.6, 0.28, 15);
    this.ruas = new THREE.InstancedMesh(
      geoRua,
      new THREE.MeshStandardMaterial({ color: 0x6f6250, flatShading: true, roughness: 1 }),
      MAX_RUAS);

    for (const malha of [this.corpos, this.telhados, this.torres, this.estradas,
      this.veiculosCorpo, this.veiculosTopo, this.radiacaoDiscos,
      this.densidade, this.densidadeTelhado, this.ruas]) {
      malha.count = 0;
      malha.frustumCulled = false;
      this.grupo.add(malha);
    }
    this.radiacaoDiscos.renderOrder = 6;

    // Coroas dos monarcas (sprites 👑 reutilizáveis)
    const materialCoroa = new THREE.SpriteMaterial({
      map: texturaEmoji('👑'), transparent: true, depthTest: false,
    });
    for (let i = 0; i < 8; i++) {
      const sprite = new THREE.Sprite(materialCoroa);
      sprite.scale.setScalar(6.4);
      sprite.visible = false;
      sprite.renderOrder = 22;
      this.coroas.push(sprite);
      this.grupo.add(sprite);
    }
  }

  private altura(terreno: Terreno, x: number, z: number): number {
    return Math.max(terreno.alturaEm(x, z), -0.4);
  }

  atualizar(sim: Simulacao, terreno: Terreno, tempoReal: number) {
    const sistema = sim.comunidades;
    const corComunidade = new Map(sistema.comunidades.map((c) => [c.id, c.cor]));

    // ---- Construções públicas (a era muda altura, telhado e cor)
    const construcoes = sistema.construcoes.slice(0, MAX_CONSTRUCOES);
    construcoes.forEach((k, i) => {
      const forma = FORMA[k.tipo];
      const y = k.tipo === 'ponte' ? 0.55 : this.altura(terreno, k.x, k.z);
      this.pos.set(k.x - LARGURA / 2, y - 0.3, k.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, k.angulo);
      this.escala.set(forma.largura, forma.altura, forma.largura);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.corpos.setMatrixAt(i, this.matriz);
      this.cor.set(COR_CONSTRUCAO[k.tipo]);
      const corDona = corComunidade.get(k.comunidadeId);
      if (corDona) this.cor.lerp(new THREE.Color(corDona), 0.16);
      this.corpos.setColorAt(i, this.cor);

      // Telhado só nas eras antigas; prédio/torre têm topo reto
      this.escala.set(
        forma.telhado ? forma.largura : 0.001,
        forma.telhado ? forma.altura : 0.001,
        forma.telhado ? forma.largura : 0.001);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.telhados.setMatrixAt(i, this.matriz);
      this.cor.setHSL(0.04, 0.55, 0.34);
      if (corDona) this.cor.lerp(new THREE.Color(corDona), 0.30);
      this.telhados.setColorAt(i, this.cor);

      // Chaminé/farol/torre lateral
      this.escala.set(
        forma.torre ? 1 : 0.001,
        forma.torre || 0.001,
        forma.torre ? 1 : 0.001);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.torres.setMatrixAt(i, this.matriz);
      this.cor.set(k.tipo === 'usina' || k.tipo === 'fabrica' ? 0x6a4a42 : 0xcabfa8);
      this.torres.setColorAt(i, this.cor);
    });
    this.corpos.count = construcoes.length;
    this.telhados.count = construcoes.length;
    this.torres.count = construcoes.length;

    // ---- Ruas + densidade da população de fundo (cidade organizada)
    let rua = 0, casaFundo = 0;
    for (const c of sistema.comunidades) {
      const popTotal = sistema.populacaoTotal(sim, c);
      const raioCidade = Math.min(210, 42 + Math.log10(Math.max(10, popTotal)) * 38);
      // Ruas radiais da praça central + anéis
      for (let r = 0; r < 8 && rua < MAX_RUAS; r++) {
        const anguloRua = (c.anguloUrbano ?? 0) + r * Math.PI / 4;
        const passos = Math.floor(raioCidade / 15);
        for (let i = 1; i <= passos && rua < MAX_RUAS; i++) {
          const x = c.x + Math.cos(anguloRua) * i * 15;
          const z = c.z + Math.sin(anguloRua) * i * 15;
          if (terreno.alturaEm(x, z) <= 0.35) continue;
          this.pos.set(x - LARGURA / 2, Math.max(terreno.alturaEm(x, z), 0.15) + 0.1,
            z - PROFUNDIDADE / 2);
          this.rot.setFromAxisAngle(this.eixoY, Math.atan2(Math.cos(anguloRua), Math.sin(anguloRua)));
          this.escala.set(1, 1, 1);
          this.matriz.compose(this.pos, this.rot, this.escala);
          this.ruas.setMatrixAt(rua++, this.matriz);
        }
      }
      // Casinhas/blocos: quantidade ~ log da população de fundo
      const qtd = Math.min(150, Math.floor(Math.log10(Math.max(10, popTotal)) * 34));
      for (let i = 0; i < qtd && casaFundo < MAX_DENSIDADE; i++) {
        // Posição determinística (mesma casa sempre no mesmo lote)
        const semente = c.id * 7919 + i * 104729;
        const pseudo = (n: number) => {
          const v = Math.sin(semente * (n + 1) * 12.9898) * 43758.5453;
          return v - Math.floor(v);
        };
        const ruaIdx = i % 8;
        const anel = 30 + Math.floor(i / 8) * 17 + pseudo(1) * 8;
        if (anel > raioCidade + 30) continue;
        const angulo = (c.anguloUrbano ?? 0) + ruaIdx * Math.PI / 4 +
          (pseudo(2) - 0.5) * 0.30;
        const x = c.x + Math.cos(angulo) * anel;
        const z = c.z + Math.sin(angulo) * anel;
        const h = terreno.alturaEm(x, z);
        if (h <= 0.5 || h > 26) continue;
        const alturaBloco = c.era >= 3 && anel < 80 ? 2.2 + pseudo(3) * 2.4
          : c.era >= 2 ? 1.25 : 1;
        this.pos.set(x - LARGURA / 2, h - 0.25, z - PROFUNDIDADE / 2);
        this.rot.setFromAxisAngle(this.eixoY,
          (c.anguloUrbano ?? 0) + (ruaIdx % 2) * Math.PI / 2);
        this.escala.set(1, alturaBloco, 1);
        this.matriz.compose(this.pos, this.rot, this.escala);
        this.densidade.setMatrixAt(casaFundo, this.matriz);
        this.cor.setHSL(0.09, 0.30, 0.66 + pseudo(4) * 0.18);
        if (c.era >= 3) this.cor.lerp(new THREE.Color(0xaec6d8), 0.55);
        this.densidade.setColorAt(casaFundo, this.cor);
        this.escala.set(c.era >= 3 ? 0.001 : 1, c.era >= 3 ? 0.001 : 1, c.era >= 3 ? 0.001 : 1);
        this.matriz.compose(this.pos, this.rot, this.escala);
        this.densidadeTelhado.setMatrixAt(casaFundo, this.matriz);
        this.cor.setHSL(0.03 + pseudo(5) * 0.04, 0.58, 0.36);
        this.densidadeTelhado.setColorAt(casaFundo, this.cor);
        casaFundo++;
      }
    }
    this.ruas.count = rua;
    this.densidade.count = casaFundo;
    this.densidadeTelhado.count = casaFundo;

    // ---- Estradas: segmentos acompanhando o relevo
    let segmento = 0;
    for (const estrada of sistema.estradas) {
      const a = sistema.porId(estrada.deId);
      const b = sistema.porId(estrada.paraId);
      if (!a || !b) continue;
      const distancia = Math.hypot(b.x - a.x, b.z - a.z);
      const passos = Math.min(64, Math.max(4, Math.floor(distancia / 15)));
      const angulo = Math.atan2(b.x - a.x, b.z - a.z);
      for (let i = 0; i <= passos && segmento < MAX_SEGMENTOS_ESTRADA; i++) {
        const t = i / passos;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const y = Math.max(terreno.alturaEm(x, z), 0.15);
        this.pos.set(x - LARGURA / 2, y + 0.12, z - PROFUNDIDADE / 2);
        this.rot.setFromAxisAngle(this.eixoY, angulo);
        this.escala.set(1, 1, Math.max(0.6, distancia / passos / 16));
        this.matriz.compose(this.pos, this.rot, this.escala);
        this.estradas.setMatrixAt(segmento++, this.matriz);
      }
    }
    this.estradas.count = segmento;

    // ---- Veículos de comércio (navio no mar, carro na estrada, avião no céu)
    const veiculos = sistema.veiculos.slice(0, MAX_VEICULOS);
    let desenhados = 0;
    for (const v of veiculos) {
      const posicao = sistema.posicaoVeiculo(v);
      if (!posicao) continue;
      const i = desenhados++;
      const ySolo = terreno.alturaEm(posicao.x, posicao.z);
      const y = v.tipo === 'aviao' ? Math.max(ySolo, 0) + 42 + Math.sin(tempoReal * 1.6 + v.id) * 2.5
        : v.tipo === 'navio' ? 0.4
        : Math.max(ySolo, 0.2) + 0.3;
      this.pos.set(posicao.x - LARGURA / 2, y, posicao.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, posicao.angulo);
      const escalaVeiculo = v.tipo === 'navio' ? 1.5 : v.tipo === 'aviao' ? 1.25 : v.tipo === 'caravana' ? 0.95 : 0.72;
      this.escala.set(escalaVeiculo, escalaVeiculo, escalaVeiculo);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.veiculosCorpo.setMatrixAt(i, this.matriz);
      this.cor.set(v.tipo === 'navio' ? 0x7a4a2b : v.tipo === 'aviao' ? 0xe8f2fa : v.tipo === 'caravana' ? 0x8a6a3b : 0xc23b2e);
      this.veiculosCorpo.setColorAt(i, this.cor);
      // Topo: vela branca (navio), cabine (carro), cauda (avião)
      this.escala.set(
        escalaVeiculo * (v.tipo === 'carro' ? 0.55 : 0.9),
        escalaVeiculo * (v.tipo === 'navio' ? 1 : 0.42),
        escalaVeiculo * (v.tipo === 'carro' ? 0.7 : 0.9));
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.veiculosTopo.setMatrixAt(i, this.matriz);
      this.cor.set(v.tipo === 'navio' ? 0xffffff : v.tipo === 'aviao' ? 0x5cc8ff : 0x333a44);
      this.veiculosTopo.setColorAt(i, this.cor);
    }
    this.veiculosCorpo.count = desenhados;
    this.veiculosTopo.count = desenhados;

    // ---- Radiação pulsante
    const zonas = sistema.radiacao.slice(0, MAX_RADIACAO);
    zonas.forEach((zona, i) => {
      const pulso = 1 + Math.sin(tempoReal * 2.2 + i * 1.7) * 0.045;
      this.pos.set(zona.x - LARGURA / 2,
        Math.max(terreno.alturaEm(zona.x, zona.z), 0) + 0.55,
        zona.z - PROFUNDIDADE / 2);
      this.rot.identity();
      this.escala.set(zona.raio * pulso, 1, zona.raio * pulso);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.radiacaoDiscos.setMatrixAt(i, this.matriz);
    });
    this.radiacaoDiscos.count = zonas.length;
    (this.radiacaoDiscos.material as THREE.MeshBasicMaterial).opacity =
      zonas.length ? 0.16 + zonas[0].intensidade * 0.20 : 0;

    // ---- Coroas sobre reis/rainhas
    let coroa = 0;
    for (const c of sistema.comunidades) {
      if (c.governo !== 'monarquia' || coroa >= this.coroas.length) continue;
      const rei = sim.pessoaPorId(c.liderId);
      if (!rei) continue;
      const sprite = this.coroas[coroa++];
      sprite.position.set(rei.x - LARGURA / 2,
        this.altura(terreno, rei.x, rei.z) + 8.6 + Math.sin(tempoReal * 2.6) * 0.35,
        rei.z - PROFUNDIDADE / 2);
      sprite.visible = true;
    }
    for (let i = coroa; i < this.coroas.length; i++) this.coroas[i].visible = false;

    for (const malha of [this.corpos, this.telhados, this.torres, this.estradas,
      this.veiculosCorpo, this.veiculosTopo, this.radiacaoDiscos,
      this.densidade, this.densidadeTelhado, this.ruas]) {
      malha.instanceMatrix.needsUpdate = true;
      if (malha.instanceColor) malha.instanceColor.needsUpdate = true;
    }
  }
}
