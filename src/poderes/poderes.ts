// ============================================================
// PODERES / CLIMA — Etapa 3: poderes de deus e clima ambiente.
// Lógica pura (sem Three.js): gasta energia da fé, altera o
// terreno/agentes de verdade e deixa efeitos visuais numa fila
// para src/poderes/efeitos.ts desenhar. Assim dá para testar
// tudo em Node, sem navegador.
// ============================================================
import type { Terreno } from '../mundo/terreno';
import type { Simulacao, TipoRecurso } from '../agentes/simulacao';

export type PoderId =
  | 'sol' | 'chuva' | 'vento' | 'raio' | 'terremoto' | 'vulcao'
  | 'tsunami' | 'praga' | 'cura' | 'fertilidade' | 'floresta'
  | 'rio' | 'recurso' | 'bomba';

export interface InfoPoder {
  nome: string;
  icone: string;
  /** Custo fixo (instantâneo) ou por segundo (contínuo, ver continuo). */
  custo: number;
  continuo: boolean;
  positivo: boolean;
  descricao: string;
}

export const PODERES: Record<PoderId, InfoPoder> = {
  sol: { nome: 'Sol', icone: '☀️', custo: 4, continuo: true, positivo: true, descricao: 'Limpa o céu e seca o solo' },
  chuva: { nome: 'Chuva', icone: '🌧️', custo: 5, continuo: true, positivo: true, descricao: 'Molha a terra e ajuda a comida' },
  vento: { nome: 'Vento', icone: '💨', custo: 3, continuo: true, positivo: false, descricao: 'Empurra nuvens e espalha lava/fogo' },
  raio: { nome: 'Raio', icone: '⚡', custo: 18, continuo: false, positivo: false, descricao: 'Um raio cai exatamente ali' },
  terremoto: { nome: 'Terremoto', icone: '🌍', custo: 30, continuo: false, positivo: false, descricao: 'Treme a terra e derruba casas' },
  vulcao: { nome: 'Vulcão', icone: '🌋', custo: 45, continuo: false, positivo: false, descricao: 'Nasce um vulcão com lava' },
  tsunami: { nome: 'Tsunami', icone: '🌊', custo: 40, continuo: false, positivo: false, descricao: 'O mar avança sobre a costa' },
  praga: { nome: 'Praga', icone: '🦠', custo: 25, continuo: false, positivo: false, descricao: 'Doença que se espalha entre vizinhos' },
  cura: { nome: 'Cura', icone: '💚', custo: 7, continuo: true, positivo: true, descricao: 'Cura doença e ferimentos na área' },
  fertilidade: { nome: 'Fertilidade', icone: '🌱', custo: 8, continuo: true, positivo: true, descricao: 'Terra, gente e animais florescem' },
  floresta: { nome: 'Plantar floresta', icone: '🌲', custo: 6, continuo: true, positivo: true, descricao: 'Pincel de árvores novas' },
  rio: { nome: 'Criar rio', icone: '🏞️', custo: 14, continuo: false, positivo: true, descricao: 'Escava um rio até o mar' },
  recurso: { nome: 'Recurso', icone: '⛏️', custo: 6, continuo: false, positivo: true, descricao: 'Deposita recurso no mapa' },
  bomba: { nome: 'Bomba nuclear', icone: '☢️', custo: 55, continuo: false, positivo: false, descricao: 'Detona a bomba que uma comunidade construiu' },
};

export interface EfeitoPoder {
  tipo: PoderId | 'clima';
  x: number; z: number; raio: number; intensidade: number;
}

export interface ResultadoPoder {
  ok: boolean;
  motivo?: 'energia';
  custo: number;
  afetados: number;
  casasDestruidas: number;
  mensagem: string;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist2 = (ax: number, az: number, bx: number, bz: number) =>
  (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

export class Poderes {
  /** Energia divina: nasce da fé do povo e é gasta nos poderes. */
  energia = 85;
  energiaMax = 140;
  /** Clima atual (0..1). A simulação lê chuva para buscar abrigo. */
  chuva = 0;
  vento = 0.25;
  direcaoVento = 0.7;
  /** Nível visual da inundação do tsunami (some com o tempo). */
  inundacao = 0;
  efeitos: EfeitoPoder[] = [];

  private chuvaAlvo = 0;
  private chuvaDivinaAte = -10;
  private solAte = -10;
  private ventoDivinoAte = -10;
  private proximaMudancaClima = 0.25;
  private tempoVisual = 0;

  constructor(
    private terreno: Terreno,
    private sim: Simulacao,
    private rng: () => number = Math.random,
  ) {}

  reiniciar() {
    this.energia = 85;
    this.chuva = 0; this.vento = 0.25; this.inundacao = 0;
    this.chuvaAlvo = 0; this.efeitos = [];
    this.sim.clima = { chuva: 0, vento: this.vento, inundacao: 0 };
  }

  /** Quanto custa usar agora (contínuo cobra pelo tempo de pincel). */
  custoDe(poder: PoderId, dtSegundos = 0): number {
    const info = PODERES[poder];
    return info.continuo ? info.custo * Math.max(0.12, dtSegundos) : info.custo;
  }

  podeUsar(poder: PoderId, dtSegundos = 0): boolean {
    return this.energia >= this.custoDe(poder, dtSegundos);
  }

  /** Gasta energia fora dos poderes de área (ex.: dádivas no chat, Etapa 4). */
  gastarEnergia(custo: number): boolean {
    if (this.energia < custo) return false;
    this.energia -= custo;
    return true;
  }

  /**
   * Relógio do clima + regeneração de energia.
   * dtDias é o mesmo relógio da simulação (1 dia = 1 ano de vida);
   * dtReal serve para efeitos visuais suaves.
   */
  atualizar(dtDias: number, dtReal: number, estacao: number) {
    this.tempoVisual += dtReal;
    // Fé do povo vira energia: mais gente e mais fé = regenera mais rápido.
    // Ateus não geram nada (Etapa 5); fiéis em religião geram ainda mais,
    // via energiaDaFe acumulada pela simulação (rituais, templos, dízimo).
    const pessoas = this.sim.pessoas;
    const naoAteus = pessoas.filter((p) => !p.ateu);
    const feMedia = naoAteus.length
      ? naoAteus.reduce((soma, p) => soma + p.fe, 0) / naoAteus.length : 0;
    const regeneracao = (naoAteus.length ? 1.6 : 0) +
      naoAteus.length * 0.10 + feMedia * 0.045;
    this.energia = clamp(
      this.energia + regeneracao * dtDias + this.sim.consumirEnergiaDaFe(),
      0, this.energiaMax);

    // Clima ambiente: nuvens/chuva ocasionais, mais no outono/inverno.
    this.proximaMudancaClima -= dtDias;
    if (this.proximaMudancaClima <= 0) {
      this.proximaMudancaClima = 0.35 + this.rng() * 0.9;
      const chanceChuva = estacao >= 2 ? 0.42 : 0.24;
      this.chuvaAlvo = this.rng() < chanceChuva ? 0.45 + this.rng() * 0.55 : 0;
      this.direcaoVento += (this.rng() - 0.5) * 1.4;
    }
    const agora = this.sim.agora;
    if (agora < this.solAte) this.chuvaAlvo = 0;
    if (agora < this.chuvaDivinaAte) this.chuvaAlvo = 1;
    const velocidadeClima = Math.min(1, dtReal * 0.55 + dtDias * 2.5);
    this.chuva += (this.chuvaAlvo - this.chuva) * velocidadeClima;
    const ventoAlvo = agora < this.ventoDivinoAte ? 1 : 0.18 + Math.sin(this.tempoVisual * 0.13) * 0.12;
    this.vento += (ventoAlvo - this.vento) * Math.min(1, dtReal * 0.8 + dtDias);

    if (this.chuva > 0.08) {
      this.terreno.umidadeGlobal = clamp(
        this.terreno.umidadeGlobal + this.chuva * dtDias * 0.55, -0.4, 0.5);
    }
    this.inundacao = Math.max(0, this.inundacao - dtDias * 1.8 - dtReal * 0.08);
    this.terreno.atualizarSolo(dtDias, estacao);
    this.sim.clima.chuva = this.chuva;
    this.sim.clima.vento = this.vento;
    this.sim.clima.inundacao = this.inundacao;
  }

  /** Quem viu o poder interpreta conforme fé/conhecimento e guarda memória. */
  private registrarTestemunhas(poder: PoderId, x: number, z: number, raio: number) {
    const info = PODERES[poder];
    const alcance = Math.max(190, raio * 2.1);
    let testemunhas = 0;
    for (const p of this.sim.pessoas) {
      if (dist2(p.x, p.z, x, z) > alcance * alcance) continue;
      if (this.sim.agora - p.ultimoEventoDivino < 0.18) continue;
      p.ultimoEventoDivino = this.sim.agora;
      testemunhas++;
      if (info.positivo) {
        p.fe = clamp(p.fe + 3 + p.fe * 0.035, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca + 8, 0, 100);
        this.sim.lembrar(p, `Vi um milagre: ${info.nome.toLowerCase()} ${info.icone}✨`);
      } else if (p.fe > 55) {
        p.fe = clamp(p.fe + 4, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 22, 0, 100);
        this.sim.lembrar(p, `Foi um castigo dos céus: ${info.nome.toLowerCase()} ${info.icone}😱`);
      } else if (p.inteligencia > 62 && p.fe < 38) {
        p.fe = clamp(p.fe - 3, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 12, 0, 100);
        this.sim.lembrar(p, `Talvez tenha sido só coincidência: ${info.nome.toLowerCase()} ${info.icone}`);
      } else {
        p.fe = clamp(p.fe + 1.5, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 16, 0, 100);
        this.sim.lembrar(p, `Algo sobrenatural aconteceu: ${info.nome.toLowerCase()} ${info.icone}`);
      }
      p.perigo = Math.max(p.perigo, info.positivo ? 0 : 0.65);
    }
    return testemunhas;
  }

  private pessoasNaArea(x: number, z: number, raio: number) {
    return this.sim.pessoas.filter((p) => dist2(p.x, p.z, x, z) <= raio * raio);
  }
  private animaisNaArea(x: number, z: number, raio: number) {
    return this.sim.animais.filter((a) => dist2(a.x, a.z, x, z) <= raio * raio);
  }

  /**
   * Aplica um poder no ponto. dtSegundos é o tempo de pincel para
   * poderes contínuos (chuva, cura…); instantâneos ignoram.
   */
  aplicar(poder: PoderId, x: number, z: number, raio = 70,
    dtSegundos = 0.25, estacao = 0, recurso: TipoRecurso = 'comida'): ResultadoPoder {
    const custo = this.custoDe(poder, dtSegundos);
    if (poder === 'bomba' && this.sim.comunidades.totalBombas() === 0) {
      return {
        ok: false, custo: 0, afetados: 0, casasDestruidas: 0,
        mensagem: '☢️ Nenhuma comunidade construiu uma bomba ainda. ' +
          'Uma cidade Moderna/Futura com urânio no estoque pode construir.',
      };
    }
    if (this.energia < custo) {
      return {
        ok: false, motivo: 'energia', custo, afetados: 0, casasDestruidas: 0,
        mensagem: `✨ Sem energia divina para ${PODERES[poder].nome} (custa ${Math.ceil(custo)}). A fé do povo regenera com o tempo.`,
      };
    }
    this.energia -= custo;
    let afetados = 0;
    let casasDestruidas = 0;
    let mensagem = '';

    switch (poder) {
      case 'sol': {
        this.solAte = this.sim.agora + 0.55;
        this.chuvaAlvo = 0;
        this.chuva = Math.max(0, this.chuva - 0.45);
        this.terreno.umidadeGlobal = clamp(this.terreno.umidadeGlobal - 0.16, -0.4, 0.5);
        this.terreno.adicionarUmidade(x, z, raio, -0.22, estacao);
        for (const p of this.pessoasNaArea(x, z, raio)) {
          p.necessidades.seguranca = clamp(p.necessidades.seguranca + 6, 0, 100);
          afetados++;
        }
        mensagem = '☀️ O céu se abriu!';
        break;
      }
      case 'chuva': {
        this.chuvaDivinaAte = this.sim.agora + 0.45;
        this.chuvaAlvo = 1;
        this.chuva = Math.max(this.chuva, 0.82);
        this.terreno.adicionarUmidade(x, z, raio, 0.38, estacao);
        this.terreno.adicionarFertilidade(x, z, raio, 0.10, estacao);
        afetados = this.pessoasNaArea(x, z, raio).length;
        mensagem = '🌧️ Chuva abençoada sobre a terra!';
        break;
      }
      case 'vento': {
        this.ventoDivinoAte = this.sim.agora + 0.4;
        this.vento = 1;
        this.direcaoVento = Math.atan2(z - 480, x - 540) + Math.PI / 2;
        afetados = this.terreno.espalharLava(this.direcaoVento, 1, estacao);
        mensagem = afetados ? '💨 O vento espalhou o fogo!' : '💨 Um vento forte varreu a ilha!';
        break;
      }
      case 'raio': {
        // Mata/feri quem estiver bem no ponto; assusta o entorno.
        const pessoas = [...this.sim.pessoas]
          .sort((a, b) => dist2(a.x, a.z, x, z) - dist2(b.x, b.z, x, z));
        const animais = [...this.sim.animais]
          .sort((a, b) => dist2(a.x, a.z, x, z) - dist2(b.x, b.z, x, z));
        if (pessoas[0] && dist2(pessoas[0].x, pessoas[0].z, x, z) < 17 * 17) {
          this.sim.matarPessoa(pessoas[0].id, 'Um raio caiu sobre mim ⚡');
          afetados++;
        } else if (animais[0] && dist2(animais[0].x, animais[0].z, x, z) < 17 * 17) {
          this.sim.matarAnimal(animais[0].id);
          afetados++;
        }
        for (const p of this.pessoasNaArea(x, z, Math.max(70, raio))) {
          p.necessidades.seguranca = Math.min(p.necessidades.seguranca, 22);
          p.perigo = 1;
          if (p.acao !== 'fugir') { p.acao = 'parado'; p.proxDecisao = this.sim.agora; }
        }
        this.terreno.adicionarUmidade(x, z, 34, -0.35, estacao); // árvore/terra queimada
        mensagem = afetados ? '⚡ O raio acertou alguém!' : '⚡ Um raio rasgou o céu!';
        break;
      }
      case 'terremoto': {
        this.terreno.terremoto(x, z, Math.max(120, raio * 1.7), 1, this.rng, estacao);
        casasDestruidas = this.sim.destruirCasas(x, z, Math.max(110, raio * 1.45), 0.82);
        for (const p of this.pessoasNaArea(x, z, Math.max(130, raio * 1.7))) {
          p.saude = clamp(p.saude - (4 + this.rng() * 13), 1, 100);
          p.necessidades.seguranca = Math.min(p.necessidades.seguranca, 12);
          p.perigo = 1; p.acao = 'parado'; p.proxDecisao = this.sim.agora;
          afetados++;
        }
        for (const a of this.animaisNaArea(x, z, Math.max(130, raio * 1.7))) {
          a.acao = 'fugindo';
          a.alvoX = clamp(a.x + (a.x - x) * 1.6, 15, 1065);
          a.alvoZ = clamp(a.z + (a.z - z) * 1.6, 15, 945);
        }
        mensagem = `🌍 A terra tremeu! ${casasDestruidas} casa(s) caíram.`;
        break;
      }
      case 'vulcao': {
        const raioVulcao = Math.max(105, raio * 1.35);
        this.terreno.vulcao(x, z, raioVulcao, estacao);
        casasDestruidas = this.sim.destruirCasas(x, z, raioVulcao * 0.78, 1);
        for (const p of [...this.pessoasNaArea(x, z, raioVulcao * 0.48)]) {
          this.sim.matarPessoa(p.id, 'A lava me alcançou 🌋');
          afetados++;
        }
        for (const a of [...this.animaisNaArea(x, z, raioVulcao * 0.48)]) {
          this.sim.matarAnimal(a.id);
          afetados++;
        }
        for (const p of this.pessoasNaArea(x, z, raioVulcao * 1.5)) {
          p.necessidades.seguranca = Math.min(p.necessidades.seguranca, 15);
          p.perigo = 1;
        }
        mensagem = '🌋 Um vulcão nasceu cuspindo lava!';
        break;
      }
      case 'tsunami': {
        const raioOnda = Math.max(150, raio * 2.0);
        this.inundacao = 1;
        this.sim.clima.inundacao = 1;
        casasDestruidas = 0;
        // Só casas baixas/perto da costa são levadas.
        for (const casa of [...this.sim.casas]) {
          if (dist2(casa.x, casa.z, x, z) <= raioOnda * raioOnda &&
            this.terreno.alturaEm(casa.x, casa.z) < 6.5) {
            casasDestruidas += this.sim.destruirCasas(casa.x, casa.z, 2, 1);
          }
        }
        for (const p of [...this.pessoasNaArea(x, z, raioOnda)]) {
          const altura = this.terreno.alturaEm(p.x, p.z);
          if (altura < 2.4) {
            if (this.rng() < 0.72) { this.sim.matarPessoa(p.id, 'A onda gigante me levou 🌊'); afetados++; }
            else { p.saude = clamp(p.saude - 42, 1, 100); afetados++; }
          } else if (altura < 6.5) {
            p.saude = clamp(p.saude - 24, 1, 100);
            p.necessidades.seguranca = Math.min(p.necessidades.seguranca, 10);
            p.perigo = 1; afetados++;
          }
        }
        for (const a of [...this.animaisNaArea(x, z, raioOnda)]) {
          if (this.terreno.alturaEm(a.x, a.z) < 2.4 && this.rng() < 0.8) {
            this.sim.matarAnimal(a.id); afetados++;
          }
        }
        this.terreno.adicionarUmidade(x, z, raioOnda, 0.42, estacao);
        this.terreno.adicionarFertilidade(x, z, raioOnda, 0.08, estacao);
        mensagem = `🌊 O mar invadiu a costa! ${casasDestruidas} casa(s) levadas.`;
        break;
      }
      case 'praga': {
        for (const p of this.pessoasNaArea(x, z, Math.max(85, raio))) {
          if (p.doenca <= 0) {
            p.doenca = 3 + this.rng() * 3.5;
            this.sim.lembrar(p, 'Uma doença estranha tomou meu corpo… 🦠');
            afetados++;
          }
        }
        for (const a of this.animaisNaArea(x, z, Math.max(85, raio))) {
          if (this.rng() < 0.45) { a.doenca = 2 + this.rng() * 2; afetados++; }
        }
        mensagem = afetados ? `🦠 A praga começou (${afetados} doentes)!` : '🦠 A praga não achou ninguém ali.';
        break;
      }
      case 'cura': {
        for (const p of this.pessoasNaArea(x, z, raio)) {
          if (p.doenca > 0 || p.saude < 100) afetados++;
          p.doenca = 0;
          p.saude = clamp(p.saude + 34 * Math.max(0.35, dtSegundos), 0, 100);
          p.necessidades.seguranca = clamp(p.necessidades.seguranca + 10, 0, 100);
        }
        for (const a of this.animaisNaArea(x, z, raio)) {
          a.doenca = 0;
          a.saude = clamp(a.saude + 30 * Math.max(0.35, dtSegundos), 0, 100);
        }
        mensagem = '💚 Uma luz de cura passou pela área!';
        break;
      }
      case 'fertilidade': {
        this.terreno.adicionarFertilidade(x, z, raio, 0.42, estacao);
        this.terreno.adicionarUmidade(x, z, raio, 0.16, estacao);
        for (const p of this.pessoasNaArea(x, z, raio)) {
          p.fertilidadeAte = this.sim.agora + 7;
          p.necessidades.fome = clamp(p.necessidades.fome + 5, 0, 100);
          afetados++;
        }
        for (const a of this.animaisNaArea(x, z, raio)) {
          a.fertilidadeAte = this.sim.agora + 7;
          a.fome = clamp(a.fome + 12, 0, 100);
          afetados++;
        }
        mensagem = '🌱 A terra floresceu e a vida ficou fértil!';
        break;
      }
      case 'floresta': {
        afetados = this.terreno.plantarFloresta(x, z, raio, estacao);
        mensagem = afetados ? '🌲 Uma floresta nova está nascendo!' : '🌲 Ali não dá para plantar (mar, praia ou montanha).';
        break;
      }
      case 'rio': {
        const caminho = this.terreno.escavarRio(x, z, estacao);
        afetados = caminho.length;
        mensagem = '🏞️ Um rio novo corre até o mar!';
        break;
      }
      case 'bomba': {
        const resultado = this.sim.comunidades.detonarBomba(this.sim, x, z);
        if (resultado) {
          afetados = resultado.mortos;
          casasDestruidas = resultado.casas;
          // Cratera no terreno
          this.terreno.aplicarPincel('abaixar', x, z, 95, 0.55, estacao);
          this.terreno.adicionarUmidade(x, z, 130, -0.5, estacao);
          mensagem = `☢️ BOMBA NUCLEAR! ${resultado.mortos} mortos e radiação no local.`;
        }
        break;
      }
      case 'recurso': {
        const deposito = this.sim.depositarRecurso(recurso, x, z, 16);
        afetados = deposito.quantidade;
        const nomes: Record<TipoRecurso, string> = {
          comida: 'comida 🍎', madeira: 'madeira 🪵', pedra: 'pedra 🪨',
          ferro: 'ferro ⛓️', petroleo: 'petróleo 🛢️', uranio: 'urânio ☢️',
        };
        mensagem = `⛏️ Depósito de ${nomes[recurso]} colocado no mapa!`;
        break;
      }
    }

    this.registrarTestemunhas(poder, x, z, raio);
    // Grandes acontecimentos entram no livro de história (Etapa 5).
    const grandes: PoderId[] = ['raio', 'terremoto', 'vulcao', 'tsunami', 'praga', 'bomba'];
    if (grandes.includes(poder) && (afetados > 0 || casasDestruidas > 0)) {
      this.sim.religiao.registrarHistoria(this.sim, PODERES[poder].icone,
        `${mensagem.replace(/^[^\wÀ-ÿ]+/, '')} (${afetados} afetado(s), ${casasDestruidas} casa(s) destruída(s))`);
    }
    this.efeitos.push({ tipo: poder, x, z, raio, intensidade: 1 });
    this.sim.clima.chuva = this.chuva;
    this.sim.clima.vento = this.vento;
    this.sim.clima.inundacao = this.inundacao;
    return { ok: true, custo, afetados, casasDestruidas, mensagem };
  }

  serializar(): unknown {
    return {
      energia: this.energia,
      chuva: this.chuva,
      vento: this.vento,
      direcaoVento: this.direcaoVento,
      solo: this.terreno.serializarSolo(),
      // Doença ativa mora nas pessoas/animais e já persiste no save dos agentes.
    };
  }

  restaurar(dados: unknown, estacao = 0): boolean {
    try {
      const d = dados as {
        energia?: number; chuva?: number; vento?: number;
        direcaoVento?: number; solo?: unknown;
      };
      if (!d) return false;
      this.energia = clamp(d.energia ?? 85, 0, this.energiaMax);
      this.chuva = clamp(d.chuva ?? 0, 0, 1);
      this.vento = clamp(d.vento ?? 0.25, 0, 1);
      this.direcaoVento = d.direcaoVento ?? 0.7;
      if (d.solo) this.terreno.restaurarSolo(d.solo, estacao);
      this.sim.clima.chuva = this.chuva;
      this.sim.clima.vento = this.vento;
      return true;
    } catch { return false; }
  }
}
