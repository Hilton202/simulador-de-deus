// ============================================================
// MUNDO / TERRENO
// O mapa é uma grade de alturas (heightfield): cada ponto da
// grade guarda a altura do chão. O mar fica na altura 0; acima
// de 0 é terra, abaixo é fundo do mar.
// Mapa: 1080 x 960 unidades, grade de 216 x 192 células
// (cada célula = 5 unidades). Isso dá ~42 mil vértices, leve
// até para celular, e espaço de sobra para as próximas etapas.
// ============================================================
import * as THREE from 'three';

export const LARGURA = 1080;          // unidades do mundo (eixo X)
export const PROFUNDIDADE = 960;      // unidades do mundo (eixo Z)
export const CELULA = 5;              // tamanho de cada célula da grade
export const GRADE_X = LARGURA / CELULA;       // 216
export const GRADE_Z = PROFUNDIDADE / CELULA;  // 192
export const ALTURA_MAX = 46;
export const ALTURA_MIN = -16;

export type FerramentaTerra = 'criar' | 'aumentar' | 'elevar' | 'abaixar' | 'apagar';
export type Bioma = 'mar' | 'praia' | 'floresta' | 'deserto' | 'montanha' | 'neve';

// --- Gerador de números aleatórios com semente (mesma semente = mesmo mundo)
export function rngComSemente(semente: number) {
  let a = semente >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Ruído de valor (value noise) com várias oitavas: cria relevo natural
class Ruido {
  private grade: Float32Array;
  private tamanho: number;
  constructor(semente: number, tamanho = 256) {
    this.tamanho = tamanho;
    this.grade = new Float32Array(tamanho * tamanho);
    const rng = rngComSemente(semente);
    for (let i = 0; i < this.grade.length; i++) this.grade[i] = rng();
  }
  private valor(x: number, y: number): number {
    const t = this.tamanho;
    return this.grade[((y % t + t) % t) * t + ((x % t + t) % t)];
  }
  // Ruído suave entre 0 e 1
  amostra(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const suave = (t: number) => t * t * (3 - 2 * t);
    const u = suave(xf), v = suave(yf);
    const a = this.valor(xi, yi), b = this.valor(xi + 1, yi);
    const c = this.valor(xi, yi + 1), d = this.valor(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // Soma de oitavas (detalhe grande + detalhe pequeno)
  fbm(x: number, y: number, oitavas = 5): number {
    let soma = 0, amplitude = 0.5, frequencia = 1, total = 0;
    for (let i = 0; i < oitavas; i++) {
      soma += amplitude * this.amostra(x * frequencia, y * frequencia);
      total += amplitude;
      amplitude *= 0.5;
      frequencia *= 2.03;
    }
    return soma / total;
  }
}

// Cores base dos biomas (a estação do ano mistura tons por cima)
const CORES = {
  fundoMar: new THREE.Color(0x8a7a52),
  praia: new THREE.Color(0xe9d59c),
  grama: new THREE.Color(0x5da24a),
  gramaSeca: new THREE.Color(0xa8a24e),
  floresta: new THREE.Color(0x3e7d38),
  deserto: new THREE.Color(0xe3b96e),
  pedra: new THREE.Color(0x8d8578),
  pedraEscura: new THREE.Color(0x6b6459),
  neve: new THREE.Color(0xf4f7fa),
};

export interface EstadoEstacao {
  /** 0=primavera, 1=verão, 2=outono, 3=inverno (com fração para transição suave) */
  estacao: number;
}

export class Terreno {
  alturas = new Float32Array((GRADE_X + 1) * (GRADE_Z + 1));
  umidade = new Float32Array((GRADE_X + 1) * (GRADE_Z + 1));
  /** Chuva/rios deixam o solo mais úmido; sol e lava secam (Etapa 3). */
  umidadeBonus = new Float32Array((GRADE_X + 1) * (GRADE_Z + 1));
  umidadeGlobal = 0;
  /** Solo fértil: floresta/comida rendem mais; vulcão antigo também fertiliza. */
  fertilidadeSolo = new Float32Array((GRADE_X + 1) * (GRADE_Z + 1));
  /** Calor de lava 0..1; esfria com o tempo e vira pedra/terra fértil. */
  lava = new Float32Array((GRADE_X + 1) * (GRADE_Z + 1));
  semente = 1;
  mesh: THREE.Mesh;
  private geometria: THREE.BufferGeometry;
  private posicoes: Float32Array;
  private cores: Float32Array;
  /** Vira true quando o terreno muda (árvores precisam se reposicionar) */
  sujo = true;

  constructor() {
    const vx = GRADE_X + 1, vz = GRADE_Z + 1;
    this.posicoes = new Float32Array(vx * vz * 3);
    this.cores = new Float32Array(vx * vz * 3);
    const indices: number[] = [];
    for (let z = 0; z < GRADE_Z; z++) {
      for (let x = 0; x < GRADE_X; x++) {
        const a = z * vx + x, b = a + 1, c = a + vx, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    this.geometria = new THREE.BufferGeometry();
    this.geometria.setAttribute('position', new THREE.BufferAttribute(this.posicoes, 3));
    this.geometria.setAttribute('color', new THREE.BufferAttribute(this.cores, 3));
    this.geometria.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,       // visual low poly: cada triângulo com cor chapada
      roughness: 0.95,
      metalness: 0,
    });
    this.mesh = new THREE.Mesh(this.geometria, material);
    this.mesh.receiveShadow = false;
  }

  // ----------------------------------------------------------
  // Geração procedural: mar + algumas ilhas
  // ----------------------------------------------------------
  gerar(semente: number) {
    this.semente = semente;
    this.umidadeBonus.fill(0);
    this.fertilidadeSolo.fill(0);
    this.lava.fill(0);
    this.umidadeGlobal = 0;
    const rng = rngComSemente(semente);
    const ruidoRelevo = new Ruido(semente * 7 + 11);
    const ruidoUmidade = new Ruido(semente * 13 + 101);

    // Ilhas: 1 grande central + 3 a 5 menores ao redor
    interface Ilha { x: number; z: number; raio: number; altura: number }
    const ilhas: Ilha[] = [{
      x: LARGURA * (0.42 + rng() * 0.16),
      z: PROFUNDIDADE * (0.42 + rng() * 0.16),
      raio: 300 + rng() * 90,
      altura: 30 + rng() * 8,
    }];
    const qtdMenores = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < qtdMenores; i++) {
      const angulo = rng() * Math.PI * 2;
      const distancia = 330 + rng() * 170;
      ilhas.push({
        x: THREE.MathUtils.clamp(LARGURA / 2 + Math.cos(angulo) * distancia, 90, LARGURA - 90),
        z: THREE.MathUtils.clamp(PROFUNDIDADE / 2 + Math.sin(angulo) * distancia * 0.85, 90, PROFUNDIDADE - 90),
        raio: 110 + rng() * 130,
        altura: 16 + rng() * 16,
      });
    }

    for (let gz = 0; gz <= GRADE_Z; gz++) {
      for (let gx = 0; gx <= GRADE_X; gx++) {
        const x = gx * CELULA, z = gz * CELULA;
        // Máscara das ilhas: 1 no centro, 0 longe (queda suave)
        let mascara = 0, alturaIlha = 0;
        for (const ilha of ilhas) {
          const d = Math.hypot(x - ilha.x, z - ilha.z) / ilha.raio;
          const m = Math.max(0, 1 - d * d);
          const suave = m * m * (3 - 2 * m);
          if (suave > mascara) { mascara = suave; alturaIlha = ilha.altura; }
        }
        // Relevo: montanhas mais altas no miolo, costa recortada pelo ruído
        const detalhe = ruidoRelevo.fbm(x / 190, z / 190, 5);        // 0..1
        const detalheFino = ruidoRelevo.fbm(x / 55 + 40, z / 55 + 40, 3);
        let h = -11 + mascara * (alturaIlha * (0.35 + detalhe * 0.95)) + (detalheFino - 0.5) * 5 * mascara;
        // Borda do mapa sempre mar, para o mundo parecer um arquipélago
        const borda = Math.min(x, z, LARGURA - x, PROFUNDIDADE - z) / 130;
        h = THREE.MathUtils.lerp(-12, h, THREE.MathUtils.clamp(borda, 0, 1));
        const i = gz * (GRADE_X + 1) + gx;
        this.alturas[i] = THREE.MathUtils.clamp(h, ALTURA_MIN, ALTURA_MAX);
        this.umidade[i] = ruidoUmidade.fbm(x / 260 + 90, z / 260 + 90, 4);
      }
    }
    this.atualizarMalha(0, 0, GRADE_X, GRADE_Z, 0);
    this.sujo = true;
  }

  // ----------------------------------------------------------
  // Consultas rápidas (usadas pela câmera, pincel e, depois, agentes)
  // ----------------------------------------------------------
  alturaEm(x: number, z: number): number {
    const gx = THREE.MathUtils.clamp(x / CELULA, 0, GRADE_X - 0.001);
    const gz = THREE.MathUtils.clamp(z / CELULA, 0, GRADE_Z - 0.001);
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const fx = gx - x0, fz = gz - z0;
    const vx = GRADE_X + 1;
    const a = this.alturas[z0 * vx + x0], b = this.alturas[z0 * vx + x0 + 1];
    const c = this.alturas[(z0 + 1) * vx + x0], d = this.alturas[(z0 + 1) * vx + x0 + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  umidadeEm(x: number, z: number): number {
    const gx = Math.round(THREE.MathUtils.clamp(x / CELULA, 0, GRADE_X));
    const gz = Math.round(THREE.MathUtils.clamp(z / CELULA, 0, GRADE_Z));
    const i = gz * (GRADE_X + 1) + gx;
    return THREE.MathUtils.clamp(this.umidade[i] + this.umidadeBonus[i] + this.umidadeGlobal, 0, 1.25);
  }

  fertilidadeEm(x: number, z: number): number {
    const gx = Math.round(THREE.MathUtils.clamp(x / CELULA, 0, GRADE_X));
    const gz = Math.round(THREE.MathUtils.clamp(z / CELULA, 0, GRADE_Z));
    return this.fertilidadeSolo[gz * (GRADE_X + 1) + gx];
  }

  lavaEm(x: number, z: number): number {
    const gx = Math.round(THREE.MathUtils.clamp(x / CELULA, 0, GRADE_X));
    const gz = Math.round(THREE.MathUtils.clamp(z / CELULA, 0, GRADE_Z));
    return this.lava[gz * (GRADE_X + 1) + gx];
  }

  /** Percorre as células de um círculo; a função recebe índice e força 0..1. */
  private percorrerArea(centroX: number, centroZ: number, raio: number,
    fn: (i: number, x: number, z: number, forca: number) => void) {
    const gx0 = Math.max(0, Math.floor((centroX - raio) / CELULA));
    const gx1 = Math.min(GRADE_X, Math.ceil((centroX + raio) / CELULA));
    const gz0 = Math.max(0, Math.floor((centroZ - raio) / CELULA));
    const gz1 = Math.min(GRADE_Z, Math.ceil((centroZ + raio) / CELULA));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const x = gx * CELULA, z = gz * CELULA;
        const d = Math.hypot(x - centroX, z - centroZ) / Math.max(1, raio);
        if (d > 1) continue;
        fn(gz * (GRADE_X + 1) + gx, x, z, Math.cos(d * Math.PI * 0.5) ** 2);
      }
    }
    return { gx0, gz0, gx1, gz1 };
  }

  adicionarUmidade(x: number, z: number, raio: number, quantidade: number, estacao = 0) {
    const r = this.percorrerArea(x, z, raio, (i, _x, _z, forca) => {
      this.umidadeBonus[i] = THREE.MathUtils.clamp(this.umidadeBonus[i] + quantidade * forca, -0.45, 0.75);
    });
    this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
    this.sujo = true;
  }

  adicionarFertilidade(x: number, z: number, raio: number, quantidade: number, estacao = 0) {
    const r = this.percorrerArea(x, z, raio, (i, _x, _z, forca) => {
      if (this.alturas[i] > 0.4) {
        this.fertilidadeSolo[i] = THREE.MathUtils.clamp(this.fertilidadeSolo[i] + quantidade * forca, 0, 1.5);
      }
    });
    this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
    this.sujo = true;
  }

  /** 🌱/🌲 Plantar floresta: umedece, fertiliza e prepara o bioma para árvores. */
  plantarFloresta(x: number, z: number, raio: number, estacao = 0): number {
    let celulas = 0;
    const r = this.percorrerArea(x, z, raio, (i, _x, _z, forca) => {
      const h = this.alturas[i];
      if (h < 2.0 || h > 20) return;
      this.umidadeBonus[i] = THREE.MathUtils.clamp(this.umidadeBonus[i] + 0.55 * forca, -0.45, 0.8);
      this.fertilidadeSolo[i] = THREE.MathUtils.clamp(this.fertilidadeSolo[i] + 0.65 * forca, 0, 1.5);
      celulas++;
    });
    this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
    this.sujo = true;
    return celulas;
  }

  /** 🌍 Terremoto: desloca o relevo com rachaduras irregulares. */
  terremoto(x: number, z: number, raio: number, intensidade: number,
    rng: () => number, estacao = 0): number {
    let mudanca = 0;
    const fase = rng() * Math.PI * 2;
    const r = this.percorrerArea(x, z, raio, (i, px, pz, forca) => {
      const rachadura = Math.sin((px - x) * 0.055 + (pz - z) * 0.021 + fase);
      const delta = (rachadura * 2.6 + (rng() - 0.56) * 2.2) * intensidade * forca;
      const antes = this.alturas[i];
      this.alturas[i] = THREE.MathUtils.clamp(antes + delta, ALTURA_MIN, ALTURA_MAX);
      mudanca += Math.abs(this.alturas[i] - antes);
      if (Math.abs(rachadura) > 0.86) this.umidadeBonus[i] -= 0.08 * forca;
    });
    this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
    this.sujo = true;
    return mudanca;
  }

  /** 🌋 Vulcão: cone com cratera, lava quente no centro e encosta fértil depois. */
  vulcao(x: number, z: number, raio: number, estacao = 0): number {
    const base = Math.max(2, this.alturaEm(x, z));
    const alturaCone = Math.min(ALTURA_MAX - 2, base + 24);
    let celulasLava = 0;
    const r = this.percorrerArea(x, z, raio, (i, px, pz, forca) => {
      const d = Math.hypot(px - x, pz - z) / Math.max(1, raio);
      const cone = base + (alturaCone - base) * Math.pow(Math.max(0, 1 - d), 1.35);
      const cratera = d < 0.16 ? (0.16 - d) * 42 : 0;
      this.alturas[i] = THREE.MathUtils.clamp(Math.max(this.alturas[i], cone - cratera), ALTURA_MIN, ALTURA_MAX);
      if (d < 0.42) {
        this.lava[i] = Math.max(this.lava[i], 1 - d * 1.45);
        this.umidadeBonus[i] = -0.4;
        celulasLava++;
      } else if (d < 0.9) {
        this.fertilidadeSolo[i] = Math.max(this.fertilidadeSolo[i], 0.55 * forca);
      }
    });
    this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
    this.sujo = true;
    return celulasLava;
  }

  /** Vento espalha calor/lava alguns passos na direção do vento. */
  espalharLava(angulo: number, forca: number, estacao = 0): number {
    if (forca <= 0.05) return 0;
    const dx = Math.round(Math.cos(angulo)), dz = Math.round(Math.sin(angulo));
    const copia = new Float32Array(this.lava);
    let espalhadas = 0;
    for (let gz = 1; gz < GRADE_Z; gz++) {
      for (let gx = 1; gx < GRADE_X; gx++) {
        const i = gz * (GRADE_X + 1) + gx;
        if (copia[i] < 0.45) continue;
        const j = (gz + dz) * (GRADE_X + 1) + gx + dx;
        const novo = copia[i] * (0.35 + forca * 0.35);
        if (novo > this.lava[j]) { this.lava[j] = novo; espalhadas++; }
      }
    }
    if (espalhadas) { this.recoloreTudo(estacao); this.sujo = true; }
    return espalhadas;
  }

  /**
   * 🏞️ Rio: escava um canal descendo pelo caminho mais baixo até o mar.
   * É uma simplificação estável: o canal fica abaixo do nível da água e as
   * margens ganham umidade/fertilidade, então floresta e comida melhoram.
   */
  escavarRio(x: number, z: number, estacao = 0): { x: number; z: number }[] {
    const caminho: { x: number; z: number }[] = [];
    let cx = THREE.MathUtils.clamp(x, 15, LARGURA - 15);
    let cz = THREE.MathUtils.clamp(z, 15, PROFUNDIDADE - 15);
    const visitados = new Set<string>();
    for (let passo = 0; passo < 260; passo++) {
      caminho.push({ x: cx, z: cz });
      const hAtual = this.alturaEm(cx, cz);
      // Escava o leito e molha as margens.
      const r = this.percorrerArea(cx, cz, 17, (i, _px, _pz, forca) => {
        const alvo = -1.35;
        if (forca > 0.28) this.alturas[i] = Math.min(this.alturas[i], alvo + (1 - forca) * 1.1);
        this.umidadeBonus[i] = Math.max(this.umidadeBonus[i], 0.42 * forca);
        if (this.alturas[i] > 0.4) this.fertilidadeSolo[i] = Math.max(this.fertilidadeSolo[i], 0.5 * forca);
      });
      this.atualizarMalha(r.gx0, r.gz0, r.gx1, r.gz1, estacao);
      if (hAtual < 0.35 && passo > 2) break;
      visitados.add(`${Math.round(cx / 18)},${Math.round(cz / 18)}`);
      let melhor: { x: number; z: number; nota: number } | null = null;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const px = THREE.MathUtils.clamp(cx + Math.cos(a) * 21, 12, LARGURA - 12);
        const pz = THREE.MathUtils.clamp(cz + Math.sin(a) * 21, 12, PROFUNDIDADE - 12);
        const chave = `${Math.round(px / 18)},${Math.round(pz / 18)}`;
        const distanciaBorda = Math.min(px, pz, LARGURA - px, PROFUNDIDADE - pz);
        const nota = this.alturaEm(px, pz) * 2.2 + distanciaBorda * 0.012 +
          (visitados.has(chave) ? 18 : 0);
        if (!melhor || nota < melhor.nota) melhor = { x: px, z: pz, nota };
      }
      if (!melhor) break;
      cx = melhor.x; cz = melhor.z;
    }
    this.sujo = true;
    return caminho;
  }

  /** Lava esfria, umidade extra seca e fertilidade diminui bem devagar. */
  atualizarSolo(dtDias: number, estacao = 0) {
    if (dtDias <= 0) return;
    this.umidadeGlobal *= Math.exp(-dtDias * 0.55);
    let lavaMudou = false;
    const fatorUmidade = Math.exp(-dtDias * 0.10);
    const fatorFertilidade = Math.exp(-dtDias * 0.018);
    for (let i = 0; i < this.alturas.length; i++) {
      this.umidadeBonus[i] *= fatorUmidade;
      this.fertilidadeSolo[i] *= fatorFertilidade;
      if (this.lava[i] > 0) {
        const antes = this.lava[i];
        this.lava[i] = Math.max(0, antes - dtDias * 0.16);
        if (antes > 0.25 && this.lava[i] <= 0.25 && this.alturas[i] > 0.4) {
          this.fertilidadeSolo[i] = Math.max(this.fertilidadeSolo[i], 0.85);
        }
        if (Math.abs(antes - this.lava[i]) > 0.04) lavaMudou = true;
      }
    }
    if (lavaMudou) { this.recoloreTudo(estacao); this.sujo = true; }
  }

  /** Em qual bioma cai este ponto (considerando a estação para a neve) */
  biomaEm(x: number, z: number, estacao = 0): Bioma {
    const h = this.alturaEm(x, z);
    if (h < 0.4) return 'mar';
    if (h < 2.2) return 'praia';
    const linhaNeve = estacao >= 2.5 && estacao < 3.5 ? 13 : 26; // inverno: neve desce
    if (h > linhaNeve) return 'neve';
    if (h > 19) return 'montanha';
    const u = this.umidadeEm(x, z);
    if (u < 0.42 && h < 13) return 'deserto';
    return 'floresta';
  }

  /**
   * Onde o raio da câmera bate no terreno (marcha pelo campo de alturas).
   * Muito mais rápido que testar todos os triângulos da malha.
   */
  raioNoTerreno(origem: THREE.Vector3, direcao: THREE.Vector3): THREE.Vector3 | null {
    const passo = 6;
    let anterior = origem.clone();
    for (let t = passo; t < 4000; t += passo) {
      const p = origem.clone().addScaledVector(direcao, t);
      if (p.x < -80 || p.x > LARGURA + 80 || p.z < -80 || p.z > PROFUNDIDADE + 80) {
        if (p.y < 0) break;
        anterior = p; continue;
      }
      const chao = Math.max(this.alturaEm(
        THREE.MathUtils.clamp(p.x, 0, LARGURA),
        THREE.MathUtils.clamp(p.z, 0, PROFUNDIDADE)), 0);
      if (p.y <= chao) {
        // Refina entre o ponto anterior e este (busca binária simples)
        let lo = anterior, hi = p;
        for (let i = 0; i < 8; i++) {
          const meio = lo.clone().add(hi).multiplyScalar(0.5);
          const c = Math.max(this.alturaEm(
            THREE.MathUtils.clamp(meio.x, 0, LARGURA),
            THREE.MathUtils.clamp(meio.z, 0, PROFUNDIDADE)), 0);
          if (meio.y <= c) hi = meio; else lo = meio;
        }
        return hi;
      }
      anterior = p;
    }
    return null;
  }

  // ----------------------------------------------------------
  // Pincel de edição de terra
  // ----------------------------------------------------------
  aplicarPincel(ferramenta: FerramentaTerra, centroX: number, centroZ: number, raio: number, dt: number, estacao: number) {
    const gx0 = Math.max(0, Math.floor((centroX - raio) / CELULA));
    const gx1 = Math.min(GRADE_X, Math.ceil((centroX + raio) / CELULA));
    const gz0 = Math.max(0, Math.floor((centroZ - raio) / CELULA));
    const gz1 = Math.min(GRADE_Z, Math.ceil((centroZ + raio) / CELULA));
    const alturaCentro = this.alturaEm(centroX, centroZ);
    const vx = GRADE_X + 1;

    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const x = gx * CELULA, z = gz * CELULA;
        const d = Math.hypot(x - centroX, z - centroZ) / raio;
        if (d > 1) continue;
        // Queda suave do pincel (forte no centro, zero na borda)
        const forca = Math.cos(d * Math.PI * 0.5) ** 2;
        const i = gz * vx + gx;
        let h = this.alturas[i];
        switch (ferramenta) {
          case 'criar':
            // Levanta do fundo do mar até virar terra firme
            h += forca * dt * (h < 1 ? 14 : 5);
            break;
          case 'aumentar': {
            // Alarga a ilha: puxa o entorno para a altura do centro (platô)
            const alvo = Math.max(2.6, alturaCentro);
            if (h < alvo) h += (alvo - h) * Math.min(1, forca * dt * 2.2);
            break;
          }
          case 'elevar':
            h += forca * dt * 9;
            break;
          case 'abaixar':
            h -= forca * dt * 9;
            break;
          case 'apagar':
            // Rebaixa até virar mar de novo
            h += (-9 - h) * Math.min(1, forca * dt * 2.4);
            break;
        }
        this.alturas[i] = THREE.MathUtils.clamp(h, ALTURA_MIN, ALTURA_MAX);
      }
    }
    this.atualizarMalha(gx0, gz0, gx1, gz1, estacao);
    this.sujo = true;
  }

  // ----------------------------------------------------------
  // Malha 3D: posições + cores por bioma/estação
  // ----------------------------------------------------------
  atualizarMalha(gx0: number, gz0: number, gx1: number, gz1: number, estacao: number) {
    const vx = GRADE_X + 1;
    // Fatores de estação (transição suave entre elas)
    const inverno = Math.max(0, 1 - Math.abs(estacao - 3));           // pico no inverno
    const outono = Math.max(0, 1 - Math.abs(estacao - 2));
    const verao = Math.max(0, 1 - Math.abs(estacao - 1));
    const linhaNeve = 26 - inverno * 14;                              // neve desce no inverno
    const cor = new THREE.Color();

    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const i = gz * vx + gx;
        const x = gx * CELULA - LARGURA / 2;
        const z = gz * CELULA - PROFUNDIDADE / 2;
        const h = this.alturas[i];
        this.posicoes[i * 3] = x;
        this.posicoes[i * 3 + 1] = h;
        this.posicoes[i * 3 + 2] = z;

        // Inclinação aproximada (encosta íngreme vira pedra)
        const hx = this.alturas[gz * vx + Math.min(GRADE_X, gx + 1)] - this.alturas[gz * vx + Math.max(0, gx - 1)];
        const hz = this.alturas[Math.min(GRADE_Z, gz + 1) * vx + gx] - this.alturas[Math.max(0, gz - 1) * vx + gx];
        const inclinacao = Math.hypot(hx, hz) / (2 * CELULA);
        const u = THREE.MathUtils.clamp(this.umidade[i] + this.umidadeBonus[i] + this.umidadeGlobal, 0, 1.25);
        const fertilidade = this.fertilidadeSolo[i];
        const lava = this.lava[i];
        // Variaçãozinha por vértice para o low poly não ficar chapado demais
        const variacao = 0.94 + ((gx * 73856093 ^ gz * 19349663) % 100) / 100 * 0.12;

        if (h < 0.4) {
          cor.copy(CORES.fundoMar).lerp(CORES.praia, THREE.MathUtils.clamp((h + 6) / 6.4, 0, 1));
        } else if (h < 2.2) {
          cor.copy(CORES.praia);
        } else if (h > linhaNeve + (u - 0.5) * 4) {
          cor.copy(CORES.neve);
        } else if (h > 19 || inclinacao > 0.85) {
          cor.copy(CORES.pedra).lerp(CORES.pedraEscura, THREE.MathUtils.clamp(inclinacao, 0, 1));
        } else if (u < 0.42 - verao * 0.03 && h < 13) {
          cor.copy(CORES.deserto).lerp(CORES.gramaSeca, THREE.MathUtils.clamp((u - 0.3) / 0.12, 0, 1) * 0.5);
        } else {
          // Verde: floresta úmida mais escura, campo seco mais amarelado
          cor.copy(CORES.gramaSeca).lerp(CORES.floresta, THREE.MathUtils.clamp((u - 0.4) / 0.35, 0, 1));
          cor.lerp(CORES.grama, 0.35);
          if (outono > 0) cor.lerp(new THREE.Color(0xb07a35), outono * 0.45);   // outono dourado
          if (inverno > 0) cor.lerp(new THREE.Color(0xdfe8ee), inverno * 0.55); // geada
        }
        // Neve/geada também polvilha encostas no inverno
        if (inverno > 0.3 && h > 8) cor.lerp(CORES.neve, (inverno - 0.3) * 0.8);
        if (fertilidade > 0.05 && h > 2.2 && lava <= 0.05) {
          cor.lerp(new THREE.Color(0x2f8f3e), Math.min(0.45, fertilidade * 0.32));
        }
        if (lava > 0.04) {
          cor.copy(new THREE.Color(0x3a2018)).lerp(new THREE.Color(0xff5a1f), Math.min(1, lava));
          if (lava > 0.72) cor.lerp(new THREE.Color(0xffd23f), (lava - 0.72) * 2.2);
        }
        this.cores[i * 3] = cor.r * variacao;
        this.cores[i * 3 + 1] = cor.g * variacao;
        this.cores[i * 3 + 2] = cor.b * variacao;
      }
    }
    (this.geometria.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometria.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.geometria.computeBoundingSphere();
  }

  /** Recolore o mapa inteiro (troca de estação) */
  recoloreTudo(estacao: number) {
    this.atualizarMalha(0, 0, GRADE_X, GRADE_Z, estacao);
  }

  // ----------------------------------------------------------
  // Salvar / carregar (alturas compactadas em texto p/ localStorage)
  // ----------------------------------------------------------
  /** Estado do solo da Etapa 3 em formato esparso (só células alteradas). */
  serializarSolo(): unknown {
    const celulas: [number, number, number, number][] = [];
    for (let i = 0; i < this.alturas.length; i++) {
      if (Math.abs(this.umidadeBonus[i]) > 0.02 || this.fertilidadeSolo[i] > 0.02 || this.lava[i] > 0.02) {
        celulas.push([i, Math.round(this.umidadeBonus[i] * 100),
          Math.round(this.fertilidadeSolo[i] * 100), Math.round(this.lava[i] * 100)]);
      }
    }
    return { umidadeGlobal: this.umidadeGlobal, celulas };
  }

  restaurarSolo(dados: unknown, estacao = 0): boolean {
    try {
      const d = dados as { umidadeGlobal?: number; celulas?: [number, number, number, number][] };
      if (!d || !Array.isArray(d.celulas)) return false;
      this.umidadeBonus.fill(0); this.fertilidadeSolo.fill(0); this.lava.fill(0);
      this.umidadeGlobal = THREE.MathUtils.clamp(d.umidadeGlobal ?? 0, -0.4, 0.6);
      for (const [i, u, f, l] of d.celulas) {
        if (i < 0 || i >= this.alturas.length) continue;
        this.umidadeBonus[i] = u / 100;
        this.fertilidadeSolo[i] = f / 100;
        this.lava[i] = l / 100;
      }
      this.recoloreTudo(estacao);
      this.sujo = true;
      return true;
    } catch { return false; }
  }

  serializar(): string {
    const bytes = new Int16Array(this.alturas.length);
    for (let i = 0; i < this.alturas.length; i++) bytes[i] = Math.round(this.alturas[i] * 100);
    const u8 = new Uint8Array(bytes.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192));
    return btoa(bin);
  }

  restaurar(texto: string, semente: number, estacao: number): boolean {
    try {
      const bin = atob(texto);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const i16 = new Int16Array(u8.buffer);
      if (i16.length !== this.alturas.length) return false;
      // Regenera a umidade da semente e depois aplica as alturas salvas
      this.gerar(semente);
      for (let i = 0; i < i16.length; i++) this.alturas[i] = i16[i] / 100;
      this.atualizarMalha(0, 0, GRADE_X, GRADE_Z, estacao);
      this.sujo = true;
      return true;
    } catch {
      return false;
    }
  }
}
