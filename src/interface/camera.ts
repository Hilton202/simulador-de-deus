// ============================================================
// INTERFACE / CÂMERA ORBITAL
// Mouse: arrastar com botão direito (ou ferramenta Câmera) gira,
//        roda do mouse dá zoom, WASD/setas movem o mapa.
// Toque: 1 dedo usa a ferramenta; 2 dedos = pinça (zoom),
//        girar e arrastar o mapa ao mesmo tempo.
// ============================================================
import * as THREE from 'three';

/** Limites da câmera (percorrer o mapa 100%, Etapa 8/9). */
export const DISTANCIA_MIN = 42;    // colado no chão, vendo a pessoa
export const DISTANCIA_MAX = 4600;  // afastado até ver o mapa inteiro, até em tela estreita
export const ALVO_LIMITE_X = 540;   // metade de 1080 (cena centrada)
export const ALVO_LIMITE_Z = 480;   // metade de 960

/**
 * Distância para o mapa inteiro (1080x960) caber na tela com
 * margem, olhando quase de cima e com o norte para cima
 * (verMapaInteiro endireita o azimute). A margem de 12% cobre
 * a inclinação e as bordas do mar ao redor das ilhas.
 */
export function distanciaParaVerMapa(aspecto: number): number {
  const fovVertical = 52 * Math.PI / 180;
  const tangente = Math.tan(fovVertical / 2);
  const paraAltura = (960 / 2) / tangente;
  const paraLargura = (1080 / 2) / (tangente * Math.max(0.24, aspecto));
  return Math.min(DISTANCIA_MAX, Math.max(paraAltura, paraLargura) * 1.12);
}

/** O mapa inteiro (com margem) cabe nesta distância/aspecto? */
export function mapaCabeNaTela(aspecto: number, distancia: number): boolean {
  const tangente = Math.tan((52 * Math.PI / 180) / 2);
  const larguraVisivel = 2 * distancia * tangente * aspecto;
  const alturaVisivel = 2 * distancia * tangente;
  return larguraVisivel >= 1080 * 1.08 && alturaVisivel >= 960 * 1.08;
}

/**
 * Retângulo do minimapa (canto superior direito, recolhível),
 * sempre ABAIXO do topo — nunca cobrindo data/população.
 */
export function retanguloMinimapa(largura: number, altura: number) {
  const paisagemCelular = largura > altura && altura <= 500 && largura <= 980;
  const w = paisagemCelular ? 104 : Math.min(148, Math.max(104, largura * 0.34));
  const h = w * 960 / 1080 + 48; // mapa + botões
  if (paisagemCelular) return { x: 8, y: 60, largura: w, altura: h };
  const y = largura > 820 ? 72 : 116;
  return { x: largura - w - 8, y, largura: w, altura: h };
}

export class CameraOrbital {
  camera: THREE.PerspectiveCamera;
  /** Ponto do mapa para onde a câmera olha (coordenadas da cena) */
  alvo = new THREE.Vector3(0, 0, 0);
  distancia = 780;
  /** Ângulo ao redor do mapa (radianos) */
  azimute = Math.PI * 0.25;
  /** Inclinação: 0.18 = quase no horizonte, 1.35 = quase de cima */
  polar = 0.92;

  private teclas = new Set<string>();
  /** Tremor do terremoto (decai sozinho). */
  private tremor = 0;
  private tempoTremor = 0;

  constructor(aspecto: number) {
    this.camera = new THREE.PerspectiveCamera(52, aspecto, 1, 14000);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (e) => this.teclas.add(e.key.toLowerCase()));
      window.addEventListener('keyup', (e) => this.teclas.delete(e.key.toLowerCase()));
    }
    this.aplicar();
  }

  tremer(forca = 1) { this.tremor = Math.max(this.tremor, forca); }

  girar(dAzimute: number, dPolar: number) {
    this.azimute -= dAzimute;
    this.polar = THREE.MathUtils.clamp(this.polar - dPolar, 0.18, 1.38);
  }

  zoom(fator: number) {
    this.distancia = THREE.MathUtils.clamp(this.distancia * fator, DISTANCIA_MIN, DISTANCIA_MAX);
  }

  /** Arrasta o mapa (dx, dy em pixels de tela) */
  arrastar(dx: number, dy: number) {
    const escala = this.distancia / 680;
    const frente = new THREE.Vector3(-Math.sin(this.azimute), 0, -Math.cos(this.azimute));
    const lado = new THREE.Vector3(-frente.z, 0, frente.x);
    this.alvo.addScaledVector(lado, -dx * escala);
    this.alvo.addScaledVector(frente, dy * escala);
    this.limitarAlvo();
  }

  private limitarAlvo() {
    // Alvo pode ir até qualquer borda do mapa (percorrer 100%)
    this.alvo.x = THREE.MathUtils.clamp(this.alvo.x, -ALVO_LIMITE_X, ALVO_LIMITE_X);
    this.alvo.z = THREE.MathUtils.clamp(this.alvo.z, -ALVO_LIMITE_Z, ALVO_LIMITE_Z);
    this.alvo.y = 0;
  }

  /** Alvo atual em coordenadas de cena (minimapa usa). */
  get alvoAtual() { return this.alvo; }

  /** Enquadra o mapa inteiro: centrado, norte p/ cima, quase de cima. */
  verMapaInteiro() {
    this.alvo.set(0, 0, 0);
    this.azimute = 0;
    this.polar = 1.35;
    this.distancia = distanciaParaVerMapa(this.camera.aspect);
  }

  /** Teclas WASD/setas + Q/E para girar (chamar a cada quadro) */
  atualizarTeclas(dt: number) {
    const vel = this.distancia * 0.85 * dt;
    const frente = new THREE.Vector3(-Math.sin(this.azimute), 0, -Math.cos(this.azimute));
    const lado = new THREE.Vector3(-frente.z, 0, frente.x);
    if (this.teclas.has('w') || this.teclas.has('arrowup')) this.alvo.addScaledVector(frente, vel);
    if (this.teclas.has('s') || this.teclas.has('arrowdown')) this.alvo.addScaledVector(frente, -vel);
    if (this.teclas.has('a') || this.teclas.has('arrowleft')) this.alvo.addScaledVector(lado, -vel);
    if (this.teclas.has('d') || this.teclas.has('arrowright')) this.alvo.addScaledVector(lado, vel);
    if (this.teclas.has('q')) this.azimute += dt * 1.4;
    if (this.teclas.has('e')) this.azimute -= dt * 1.4;
    this.limitarAlvo();
  }

  aplicar(dt = 0) {
    const sp = Math.sin(this.polar);
    this.tempoTremor += dt;
    this.tremor = Math.max(0, this.tremor - dt * 0.55);
    const t = this.tremor * this.tremor;
    const dx = Math.sin(this.tempoTremor * 47) * 9 * t;
    const dy = Math.cos(this.tempoTremor * 59) * 6 * t;
    const dz = Math.sin(this.tempoTremor * 53 + 1.7) * 9 * t;
    this.camera.position.set(
      this.alvo.x + this.distancia * sp * Math.sin(this.azimute) + dx,
      this.alvo.y + this.distancia * Math.cos(this.polar) + dy,
      this.alvo.z + this.distancia * sp * Math.cos(this.azimute) + dz,
    );
    this.camera.lookAt(this.alvo.x + dx * 0.4, this.alvo.y + dy * 0.4, this.alvo.z + dz * 0.4);
  }

  redimensionar(largura: number, altura: number) {
    this.camera.aspect = largura / altura;
    this.camera.updateProjectionMatrix();
  }
}
