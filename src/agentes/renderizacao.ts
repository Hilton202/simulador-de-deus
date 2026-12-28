// ============================================================
// AGENTES / RENDERIZAÇÃO — desenha pessoas, animais e casas
// com InstancedMesh: centenas de bonequinhos em poucas
// chamadas de desenho, para não travar no celular.
// Emojis sobre a cabeça usam sprites com textura compartilhada.
// ============================================================
import * as THREE from 'three';
import { LARGURA, PROFUNDIDADE, type Terreno } from '../mundo/terreno';
import type { Simulacao, Efeito } from './simulacao';
import { EMOTE_ACAO, type Pessoa, type Profissao } from './pessoa';
import type { Animal } from './animal';

const MAX_PESSOAS = 840;   // individuais: 400 celular / 600 padrão / 800 PC
const MAX_EMOTES = 240;    // sprites são caros: só os primeiros ganham emoji
const MAX_ANIMAIS = 180;
const MAX_CASAS = 280;
const MAX_BARCOS = 160;
const MAX_TEMPLOS = 14;

const CORES_PROFISSAO: Record<Profissao, THREE.Color> = {
  coletor: new THREE.Color(0x3f9e4d),
  lenhador: new THREE.Color(0x9a5a2e),
  pescador: new THREE.Color(0x2e7fc2),
  construtor: new THREE.Color(0xe08a1e),
  fazendeiro: new THREE.Color(0x7ab648),
  ferreiro: new THREE.Color(0x5a5a66),
  comerciante: new THREE.Color(0xd8a017),
  marinheiro: new THREE.Color(0x1e5a8a),
  operario: new THREE.Color(0x3a6ea8),
  cientista: new THREE.Color(0xe8f2fa),
  nenhuma: new THREE.Color(0x8a7f9e),
};
const TONS_PELE = [0xf2c79b, 0xe0ac7e, 0xc68642, 0x9c6644, 0x7a4a2b].map((c) => new THREE.Color(c));

/** Cria uma textura de emoji desenhando num canvas (uma vez por emoji) */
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

interface EfeitoVisual {
  sprite: THREE.Sprite;
  idade: number;
  duracao: number;
  yInicial: number;
}

export class RenderAgentes {
  grupo = new THREE.Group();
  private corpos: THREE.InstancedMesh;
  private cabecas: THREE.InstancedMesh;
  private corposCoelho: THREE.InstancedMesh;
  private orelhasCoelho: THREE.InstancedMesh;
  private corposLobo: THREE.InstancedMesh;
  private cabecasLobo: THREE.InstancedMesh;
  private paredes: THREE.InstancedMesh;
  private telhados: THREE.InstancedMesh;
  private paredesTemplo: THREE.InstancedMesh;
  private telhadosTemplo: THREE.InstancedMesh;
  private barcos: THREE.InstancedMesh;
  private emotes: THREE.Sprite[] = [];
  private materiaisEmote = new Map<string, THREE.SpriteMaterial>();
  private efeitosVisuais: EfeitoVisual[] = [];
  private anelSelecao: THREE.Mesh;
  private matriz = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private rot = new THREE.Quaternion();
  private escala = new THREE.Vector3();
  private eixoY = new THREE.Vector3(0, 1, 0);
  private cor = new THREE.Color();

  constructor() {
    const matPadrao = () =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 });

    // Pessoa: corpo cápsula + cabeça esfera (2 desenhos p/ todo mundo)
    const geoCorpo = new THREE.CapsuleGeometry(0.85, 1.5, 3, 8);
    geoCorpo.translate(0, 1.75, 0);
    const geoCabeca = new THREE.SphereGeometry(0.62, 10, 8);
    geoCabeca.translate(0, 3.35, 0);
    this.corpos = new THREE.InstancedMesh(geoCorpo, matPadrao(), MAX_PESSOAS);
    this.cabecas = new THREE.InstancedMesh(geoCabeca, matPadrao(), MAX_PESSOAS);

    // Coelho: corpinho oval + orelhas
    const geoCoelho = new THREE.SphereGeometry(0.85, 9, 7);
    geoCoelho.scale(0.85, 0.75, 1.25);
    geoCoelho.translate(0, 0.65, 0);
    const geoOrelha = new THREE.BoxGeometry(0.22, 1.15, 0.4);
    geoOrelha.translate(0, 1.65, 0.75);
    this.corposCoelho = new THREE.InstancedMesh(geoCoelho, matPadrao(), MAX_ANIMAIS);
    this.orelhasCoelho = new THREE.InstancedMesh(geoOrelha, matPadrao(), MAX_ANIMAIS);

    // Lobo: corpo alongado + cabeça com focinho
    const geoLobo = new THREE.SphereGeometry(1.05, 9, 7);
    geoLobo.scale(0.8, 0.78, 1.55);
    geoLobo.translate(0, 1.05, 0);
    const geoCabecaLobo = new THREE.BoxGeometry(0.85, 0.8, 1.5);
    geoCabecaLobo.translate(0, 1.55, 1.75);
    this.corposLobo = new THREE.InstancedMesh(geoLobo, matPadrao(), MAX_ANIMAIS);
    this.cabecasLobo = new THREE.InstancedMesh(geoCabecaLobo, matPadrao(), MAX_ANIMAIS);

    // Casa: paredes + telhado de pirâmide
    const geoParede = new THREE.BoxGeometry(7.2, 4.4, 6.2);
    geoParede.translate(0, 2.2, 0);
    const geoTelhado = new THREE.ConeGeometry(5.9, 3.6, 4);
    geoTelhado.rotateY(Math.PI / 4);
    geoTelhado.translate(0, 6.2, 0);
    this.paredes = new THREE.InstancedMesh(geoParede, matPadrao(), MAX_CASAS);
    this.telhados = new THREE.InstancedMesh(geoTelhado, matPadrao(), MAX_CASAS);

    // Templo (Etapa 5): maior que casa, telhado na cor da religião
    const geoParedeTemplo = new THREE.BoxGeometry(11, 7.5, 9.5);
    geoParedeTemplo.translate(0, 3.75, 0);
    const geoTelhadoTemplo = new THREE.ConeGeometry(9.2, 6.5, 4);
    geoTelhadoTemplo.rotateY(Math.PI / 4);
    geoTelhadoTemplo.translate(0, 10.7, 0);
    this.paredesTemplo = new THREE.InstancedMesh(geoParedeTemplo, matPadrao(), MAX_TEMPLOS);
    this.telhadosTemplo = new THREE.InstancedMesh(geoTelhadoTemplo, matPadrao(), MAX_TEMPLOS);

    // Barco/canoa de quem está navegando (Etapa 8: ninguém anda na água)
    const geoBarco = new THREE.BoxGeometry(2.4, 1.1, 6.4);
    geoBarco.translate(0, 0.55, 0);
    this.barcos = new THREE.InstancedMesh(geoBarco, matPadrao(), MAX_BARCOS);

    for (const malha of [this.corpos, this.cabecas, this.corposCoelho, this.orelhasCoelho,
      this.corposLobo, this.cabecasLobo, this.paredes, this.telhados,
      this.paredesTemplo, this.telhadosTemplo, this.barcos]) {
      malha.count = 0;
      malha.frustumCulled = false; // instâncias espalhadas pelo mapa inteiro
      this.grupo.add(malha);
    }

    // Sprites de emote reutilizáveis (um por pessoa, no máximo)
    for (let i = 0; i < MAX_EMOTES; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
      sprite.scale.setScalar(5.6);
      sprite.visible = false;
      sprite.renderOrder = 20;
      this.emotes.push(sprite);
      this.grupo.add(sprite);
    }

    // Anel dourado sob a pessoa selecionada
    this.anelSelecao = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.15, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }),
    );
    this.anelSelecao.rotation.x = -Math.PI / 2;
    this.anelSelecao.renderOrder = 11;
    this.anelSelecao.visible = false;
    this.grupo.add(this.anelSelecao);
  }

  private materialEmote(emoji: string): THREE.SpriteMaterial {
    let mat = this.materiaisEmote.get(emoji);
    if (!mat) {
      mat = new THREE.SpriteMaterial({ map: texturaEmoji(emoji), transparent: true, depthTest: false });
      this.materiaisEmote.set(emoji, mat);
    }
    return mat;
  }

  private alturaVisual(terreno: Terreno, x: number, z: number): number {
    return Math.max(terreno.alturaEm(x, z), -0.4);
  }

  /** Atualiza todas as instâncias (chamar a cada quadro) */
  atualizar(sim: Simulacao, terreno: Terreno, tempoReal: number, dtReal: number,
    selecionadaId: number, distanciaCamera: number) {
    // Cores/símbolos das religiões (Etapa 5)
    const corReligiao = new Map(sim.religiao.religioes.map((r) => [r.id, new THREE.Color(r.cor)]));
    const profetas = new Set(sim.religiao.religioes.map((r) => r.profetaId));
    // ---- Pessoas
    const pessoas = sim.pessoas.slice(0, MAX_PESSOAS);
    pessoas.forEach((p, i) => {
      const y = this.alturaVisual(terreno, p.x, p.z);
      const escalaIdade = p.idade < 14 ? 0.5 + (p.idade / 14) * 0.5 : p.idade > 68 ? 0.94 : 1;
      const balanco = p.andando ? Math.abs(Math.sin(tempoReal * 9 + p.id * 1.7)) * 0.32 : 0;
      const dormindo = p.acao === 'dormir' && p.fase === 'fazendo';
      this.pos.set(p.x - LARGURA / 2, y + balanco, p.z - PROFUNDIDADE / 2);
      // Dormindo: deita o bonequinho
      this.rot.setFromAxisAngle(
        dormindo ? new THREE.Vector3(1, 0, 0) : this.eixoY,
        dormindo ? Math.PI / 2.15 : p.angulo,
      );
      if (dormindo) this.pos.y = y + 0.9;
      this.escala.setScalar(escalaIdade);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.corpos.setMatrixAt(i, this.matriz);
      this.cabecas.setMatrixAt(i, this.matriz);
      // Cor do corpo: profissão (criança = amarelinho); selecionada brilha;
      // fiel ganha um toque da cor da religião; profeta brilha dourado.
      this.cor.copy(p.idade < 14 ? new THREE.Color(0xf2c94c) : CORES_PROFISSAO[p.profissao]);
      if (p.sexo === 'F' && p.idade >= 14) this.cor.lerp(new THREE.Color(0xd96a9e), 0.28);
      const corFe = corReligiao.get(p.religiaoId);
      if (corFe && !p.ateu) this.cor.lerp(corFe, profetas.has(p.id) ? 0.55 : 0.22);
      if (p.id === selecionadaId) this.cor.lerp(new THREE.Color(0xffe27a), 0.55);
      this.corpos.setColorAt(i, this.cor);
      this.cabecas.setColorAt(i, TONS_PELE[p.id % TONS_PELE.length]);

      // Emote sobre a cabeça (profeta pregando/parado mostra 🙏)
      const sprite = this.emotes[i];
      const emoji = p.emBarco ? '⛵'
        : p.gestacao > 0 ? '🤰'
        : profetas.has(p.id) && (p.acao === 'socializar' || p.acao === 'parado') ? '🙏'
        : EMOTE_ACAO[p.acao];
      if (sprite && emoji && distanciaCamera < 1250) {
        sprite.material = this.materialEmote(emoji);
        sprite.position.set(p.x - LARGURA / 2, y + 6.4 * escalaIdade + Math.sin(tempoReal * 2.4 + p.id) * 0.3,
          p.z - PROFUNDIDADE / 2);
        sprite.visible = true;
      } else if (sprite) {
        sprite.visible = false;
      }
    });
    this.corpos.count = pessoas.length;
    this.cabecas.count = pessoas.length;
    for (let i = Math.min(pessoas.length, MAX_EMOTES); i < MAX_EMOTES; i++) {
      this.emotes[i].visible = false;
    }
    // Barcos de quem está navegando
    let barco = 0;
    for (const p of pessoas) {
      if (!p.emBarco || barco >= MAX_BARCOS) continue;
      this.pos.set(p.x - LARGURA / 2, 0.25 + Math.sin(tempoReal * 2 + p.id) * 0.12,
        p.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, p.angulo);
      this.escala.setScalar(1);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.barcos.setMatrixAt(barco, this.matriz);
      this.barcos.setColorAt(barco, this.cor.set(0x7a4a2b));
      barco++;
    }
    this.barcos.count = barco;

    // Anel da selecionada
    const selecionada = pessoas.find((p) => p.id === selecionadaId);
    if (selecionada) {
      this.anelSelecao.visible = true;
      this.anelSelecao.position.set(
        selecionada.x - LARGURA / 2,
        this.alturaVisual(terreno, selecionada.x, selecionada.z) + 0.35,
        selecionada.z - PROFUNDIDADE / 2,
      );
      const pulso = 1 + Math.sin(tempoReal * 4) * 0.12;
      this.anelSelecao.scale.setScalar(pulso);
    } else {
      this.anelSelecao.visible = false;
    }

    // ---- Animais
    const coelhos = sim.animais.filter((a) => a.especie === 'coelho').slice(0, MAX_ANIMAIS);
    const lobos = sim.animais.filter((a) => a.especie === 'lobo').slice(0, MAX_ANIMAIS);
    const desenharAnimal = (a: Animal, i: number, corpo: THREE.InstancedMesh,
      cabeca: THREE.InstancedMesh, corBase: THREE.Color, pulo: number) => {
      const y = this.alturaVisual(terreno, a.x, a.z);
      const escalaIdade = a.idade < 0.6 ? 0.45 + a.idade : 1;
      const salto = a.andando ? Math.abs(Math.sin(tempoReal * 11 + a.id * 2.3)) * pulo : 0;
      this.pos.set(a.x - LARGURA / 2, y + salto, a.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, a.angulo);
      this.escala.setScalar(escalaIdade);
      this.matriz.compose(this.pos, this.rot, this.escala);
      corpo.setMatrixAt(i, this.matriz);
      cabeca.setMatrixAt(i, this.matriz);
      this.cor.copy(corBase).offsetHSL(0, 0, ((a.id * 37) % 10 - 5) * 0.012);
      corpo.setColorAt(i, this.cor);
      cabeca.setColorAt(i, this.cor);
    };
    coelhos.forEach((a, i) =>
      desenharAnimal(a, i, this.corposCoelho, this.orelhasCoelho, new THREE.Color(0xe8e2d6), 0.55));
    lobos.forEach((a, i) =>
      desenharAnimal(a, i, this.corposLobo, this.cabecasLobo, new THREE.Color(0x565d68), 0.22));
    this.corposCoelho.count = coelhos.length;
    this.orelhasCoelho.count = coelhos.length;
    this.corposLobo.count = lobos.length;
    this.cabecasLobo.count = lobos.length;

    // ---- Casas
    const casas = sim.casas.slice(0, MAX_CASAS);
    casas.forEach((casa, i) => {
      const y = this.alturaVisual(terreno, casa.x, casa.z);
      this.pos.set(casa.x - LARGURA / 2, y - 0.3, casa.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, casa.angulo);
      this.escala.setScalar(1);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.paredes.setMatrixAt(i, this.matriz);
      this.telhados.setMatrixAt(i, this.matriz);
      this.cor.setHSL(0.09, 0.32, 0.72 + ((casa.id * 29) % 10) * 0.016);
      this.paredes.setColorAt(i, this.cor);
      this.cor.setHSL(0.03 + ((casa.id * 13) % 5) * 0.012, 0.62, 0.38);
      this.telhados.setColorAt(i, this.cor);
    });
    this.paredes.count = casas.length;
    this.telhados.count = casas.length;

    // ---- Templos (Etapa 5): paredes claras, telhado na cor da religião
    const templos = sim.religiao.religioes.filter((r) => r.templo).slice(0, MAX_TEMPLOS);
    templos.forEach((r, i) => {
      const t = r.templo!;
      const y = this.alturaVisual(terreno, t.x, t.z);
      this.pos.set(t.x - LARGURA / 2, y - 0.3, t.z - PROFUNDIDADE / 2);
      this.rot.setFromAxisAngle(this.eixoY, (r.id * 0.7) % Math.PI);
      this.escala.setScalar(1);
      this.matriz.compose(this.pos, this.rot, this.escala);
      this.paredesTemplo.setMatrixAt(i, this.matriz);
      this.telhadosTemplo.setMatrixAt(i, this.matriz);
      this.cor.setHSL(0.1, 0.25, 0.86);
      this.paredesTemplo.setColorAt(i, this.cor);
      this.telhadosTemplo.setColorAt(i, new THREE.Color(r.cor));
    });
    this.paredesTemplo.count = templos.length;
    this.telhadosTemplo.count = templos.length;

    for (const malha of [this.corpos, this.cabecas, this.corposCoelho, this.orelhasCoelho,
      this.corposLobo, this.cabecasLobo, this.paredes, this.telhados,
      this.paredesTemplo, this.telhadosTemplo, this.barcos]) {
      malha.instanceMatrix.needsUpdate = true;
      if (malha.instanceColor) malha.instanceColor.needsUpdate = true;
    }

    // ---- Efeitos (nascimento ✨, morte 👻, milagre ✨)
    for (const efeito of sim.efeitos.splice(0)) this.nascerEfeito(efeito, terreno);
    this.efeitosVisuais = this.efeitosVisuais.filter((e) => {
      e.idade += dtReal;
      const t = e.idade / e.duracao;
      if (t >= 1) {
        this.grupo.remove(e.sprite);
        (e.sprite.material as THREE.SpriteMaterial).dispose();
        return false;
      }
      e.sprite.position.y = e.yInicial + t * 9;
      (e.sprite.material as THREE.SpriteMaterial).opacity = 1 - t * t;
      e.sprite.scale.setScalar(6 + t * 4);
      return true;
    });
  }

  private nascerEfeito(efeito: Efeito, terreno: Terreno) {
    const emoji = efeito.tipo === 'morte' ? '👻' : '✨';
    const material = new THREE.SpriteMaterial({
      map: texturaEmoji(emoji), transparent: true, depthTest: false,
    });
    const sprite = new THREE.Sprite(material);
    const y = this.alturaVisual(terreno, efeito.x, efeito.z) + 5;
    sprite.position.set(efeito.x - LARGURA / 2, y, efeito.z - PROFUNDIDADE / 2);
    sprite.scale.setScalar(6);
    sprite.renderOrder = 21;
    this.grupo.add(sprite);
    this.efeitosVisuais.push({
      sprite, idade: 0,
      duracao: efeito.tipo === 'morte' ? 2.4 : 1.6,
      yInicial: y,
    });
  }
}
