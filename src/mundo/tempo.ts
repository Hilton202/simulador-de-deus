// ============================================================
// MUNDO / TEMPO — calendário, dia/noite e estações.
// O calendário (dias/meses/anos desde o Ano 0) vive em
// calendario.ts e anda junto com a simulação: 1 ano do
// calendário = 1 ano de vida. O ciclo visual de sol/lua é
// representativo (um dia/noite completo a cada 2 min a 1x).
// Velocidades: pausa, 1x, 3x e 5x — máxima 5x (pedido do
// Hilton: acompanhar a história, não pular séculos).
// A estação vem do mês e tinge o terreno (ver terreno.ts).
// ============================================================
import * as THREE from 'three';
import {
  DIAS_POR_ANO, NOMES_ESTACOES, SEGUNDOS_POR_ANO, VELOCIDADE_MAXIMA,
  dataDoCalendario, estacaoFracionaria, normalizarVelocidade,
  type DataCalendario,
} from './calendario';

export { NOMES_ESTACOES, SEGUNDOS_POR_ANO };

export class Tempo {
  /** Velocidade: 0 = pausado, 1, 3 ou 5 (máxima 5x) */
  private velocidadeAtual = 1;
  get velocidade(): number { return this.velocidadeAtual; }
  set velocidade(v: number) {
    // Save antigo (20x/50x/100x) ou valor quebrado volta
    // para a velocidade válida mais próxima, sem quebrar.
    this.velocidadeAtual = normalizarVelocidade(v);
  }
  /** Anos decorridos desde o nascimento do mundo (Ano 0). */
  anosDecorridos = 0;
  /** Save antigo preserva a numeração que o jogador já via. */
  anoBase = 0;
  /** Hora visual do ciclo dia/noite (começa às 9h da manhã). */
  private horaVisual = 9;
  /** Data completa do calendário (ano, mês, dia, estação). */
  get data(): DataCalendario {
    return dataDoCalendario(this.anosDecorridos, this.anoBase);
  }
  get ano(): number { return this.data.ano; }
  /** Dias do calendário desde o Ano 0 (1 = 1º de janeiro do Ano 0). */
  get dia(): number { return Math.floor(this.anosDecorridos * DIAS_POR_ANO) + 1; }
  get hora(): number { return this.horaVisual; }

  sol: THREE.DirectionalLight;
  lua: THREE.DirectionalLight;
  ambiente: THREE.HemisphereLight;
  private esferaSol: THREE.Mesh;
  private esferaLua: THREE.Mesh;
  private estrelas: THREE.Points;
  private materialEstrelas: THREE.PointsMaterial;

  constructor(cena: THREE.Scene) {
    this.sol = new THREE.DirectionalLight(0xffffff, 2.6);
    this.lua = new THREE.DirectionalLight(0x8fb4e8, 0);
    this.ambiente = new THREE.HemisphereLight(0xbfe3ff, 0x4a6b3a, 0.85);
    cena.add(this.sol, this.lua, this.ambiente);

    // Discos do sol e da lua no céu (bem longe, acompanham a câmera no main)
    this.esferaSol = new THREE.Mesh(
      new THREE.SphereGeometry(46, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffdf6b, fog: false }),
    );
    this.esferaLua = new THREE.Mesh(
      new THREE.SphereGeometry(30, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe8eef7, fog: false }),
    );
    cena.add(this.esferaSol, this.esferaLua);

    // Estrelas: pontinhos numa esfera gigante, só visíveis à noite
    const qtd = 900;
    const pos = new Float32Array(qtd * 3);
    for (let i = 0; i < qtd; i++) {
      const teta = Math.random() * Math.PI * 2;
      const fi = Math.acos(Math.random() * 0.95); // só metade de cima do céu
      const r = 2600;
      pos[i * 3] = r * Math.sin(fi) * Math.cos(teta);
      pos[i * 3 + 1] = r * Math.cos(fi);
      pos[i * 3 + 2] = r * Math.sin(fi) * Math.sin(teta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.materialEstrelas = new THREE.PointsMaterial({
      color: 0xffffff, size: 5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false,
    });
    this.estrelas = new THREE.Points(geo, this.materialEstrelas);
    cena.add(this.estrelas);
  }

  /** Estação atual com fração, pelo mês (0=primavera … 3=inverno) */
  get estacao(): number {
    return estacaoFracionaria(this.anosDecorridos);
  }
  get nomeEstacao(): string {
    return this.data.nomeEstacao;
  }
  get relogio(): string {
    const h = Math.floor(this.hora);
    const m = Math.floor((this.hora - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  /** 0 = meia-noite, 1 = meio-dia (para tingir céu e mar) */
  get luzDoDia(): number {
    return THREE.MathUtils.clamp(Math.sin(((this.hora - 6) / 12) * Math.PI), 0, 1);
  }

  avancar(dtReal: number) {
    if (this.velocidade === 0) return;
    this.anosDecorridos += (dtReal * this.velocidade) / SEGUNDOS_POR_ANO;
    // Sol/lua acompanham o calendário (teto por segurança: 5x).
    const velCeu = Math.min(this.velocidade, VELOCIDADE_MAXIMA);
    this.horaVisual = (this.horaVisual +
      (dtReal * velCeu * 24) / SEGUNDOS_POR_ANO) % 24;
  }

  /** Define a data pelo relógio da simulação (anos decorridos). */
  definirAnos(anosDecorridos: number, hora = 9, anoBase = 0) {
    this.anosDecorridos = Math.max(0, anosDecorridos);
    this.anoBase = Math.max(0, Math.floor(anoBase));
    this.horaVisual = THREE.MathUtils.clamp(hora, 0, 23.99);
  }

  /**
   * Compatibilidade com save antigo: lá, "dia" era o ano de
   * vida (dia 182 = Ano 182). Converte preservando esse ano.
   */
  definir(dia: number, hora: number) {
    this.definirAnos(Math.max(0, dia - 1), hora, dia > 0 ? 1 : 0);
  }

  /** Atualiza sol, lua, luzes e cor do céu. Retorna a cor do céu. */
  atualizarCena(cena: THREE.Scene, centroCamera: THREE.Vector3): THREE.Color {
    const angulo = ((this.hora - 6) / 12) * Math.PI; // 6h nasce, 18h se põe
    const elevacao = Math.sin(angulo);
    const dirSol = new THREE.Vector3(Math.cos(angulo), elevacao, 0.35).normalize();
    const dirLua = dirSol.clone().multiplyScalar(-1);

    this.sol.position.copy(dirSol).multiplyScalar(1400);
    this.sol.intensity = THREE.MathUtils.clamp(elevacao, 0, 1) * 2.7;
    // Sol avermelhado no nascer/pôr do sol
    const crepusculo = 1 - THREE.MathUtils.clamp(Math.abs(elevacao) * 2.4, 0, 1);
    this.sol.color.set(0xffffff).lerp(new THREE.Color(0xff8c42), crepusculo * 0.85);

    this.lua.position.copy(dirLua).multiplyScalar(1400);
    this.lua.intensity = THREE.MathUtils.clamp(-elevacao, 0, 1) * 0.55;

    const luz = this.luzDoDia;
    this.ambiente.intensity = 0.22 + luz * 0.68;
    this.ambiente.color.set(0x2a3d66).lerp(new THREE.Color(0xbfe3ff), luz);

    this.esferaSol.position.copy(centroCamera).addScaledVector(dirSol, 2400);
    this.esferaLua.position.copy(centroCamera).addScaledVector(dirLua, 2400);
    this.estrelas.position.copy(centroCamera);
    this.materialEstrelas.opacity = THREE.MathUtils.clamp(-elevacao * 1.6, 0, 0.95);

    // Cor do céu: noite → amanhecer laranja → dia azul
    const ceu = new THREE.Color(0x0a1830);
    ceu.lerp(new THREE.Color(0xf2a65a), crepusculo * THREE.MathUtils.clamp(elevacao + 0.35, 0, 1) * 0.8);
    ceu.lerp(new THREE.Color(0x87c5e8), luz * 0.92);
    cena.background = ceu;
    if (cena.fog) (cena.fog as THREE.Fog).color.copy(ceu);
    return ceu;
  }
}
