// ============================================================
// COMUNIDADES — Etapa 6: vilas com vida própria + tecnologia,
// cidades e economia. Pedido do Hilton: "quero ter informações
// das comunidades; eles têm autonomia para criar vilas caso não
// se sintam bem ou caso eu mande, e ao passar dos anos essa vila
// pode virar um reino ou uma república".
//
// Cada comunidade tem nome, território, líder, religião
// predominante, tesouro, estoque, felicidade, nível
// (acampamento → vila → cidade), governo (liderança → reino ou
// república), era tecnológica (Medieval → Futura), construções,
// estradas, comércio, impostos, desigualdade e até bomba
// nuclear com radiação. Grupos insatisfeitos MIGRAM sozinhos e
// fundam vila nova; o deus também pode mandar fundar.
//
// Lógica pura (sem Three.js): recebe a Simulacao e mexe nos
// dados. O desenho fica em renderizacao-comunidades.ts e o
// painel em interface/painel-comunidades.ts.
// ============================================================
import type { Pessoa, Profissao } from '../agentes/pessoa';
import type { Simulacao, TipoRecurso } from '../agentes/simulacao';
import {
  aprovacaoAlvo, desempregoDaComunidade, formatarPopulacao, precoLocal,
  producaoComidaPorHabitante, salarioDaEra, taxaCrescimentoFundo,
  CONSUMO_COMIDA_POR_HABITANTE,
} from '../economia/economia';
import { ehAgua, larguraDaAgua } from '../mundo/navegacao';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist2 = (ax: number, az: number, bx: number, bz: number) =>
  (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const dist = (ax: number, az: number, bx: number, bz: number) =>
  Math.sqrt(dist2(ax, az, bx, bz));

// ------------------------------------------------------------
// Eras tecnológicas (por comunidade: uma pode estar à frente)
// ------------------------------------------------------------
export const ERAS = [
  { nome: 'Idade Média', icone: '🏰' },
  { nome: 'Renascimento', icone: '🎨' },
  { nome: 'Industrial', icone: '🏭' },
  { nome: 'Moderna', icone: '🏙️' },
  { nome: 'Futura', icone: '🚀' },
] as const;
/** Conhecimento acumulado para entrar em cada era.
 *  Etapa 9: ritmo de ~100 ANOS por era (pedido do Hilton) numa
 *  civilização saudável sem intervenção — comércio, população
 *  grande e recursos aceleram um pouco; guerra e praga atrasam.
 *  Governo, templo, estrada, barco e comércio NÃO esperam a era:
 *  são vida social e acontecem cedo, ainda na Idade Média. */
export const CONHECIMENTO_PARA_ERA = [0, 760, 1750, 2850, 4400];
/** População TOTAL (individuais + fundo) mínima p/ sustentar a era. */
export const POP_PARA_ERA = [0, 80, 350, 1500, 6000];
/** Teto de comunidades fundadas sozinhas (performance/rotas).
 *  Civilização criada pelo deus não entra neste teto. */
export const MAX_COMUNIDADES_AUTONOMAS = 24;

export type NivelComunidade = 'acampamento' | 'vila' | 'cidade';
export type Governo = 'lideranca' | 'monarquia' | 'republica';
export type TipoConstrucao =
  | 'mercado' | 'fazenda' | 'moinho' | 'oficina' | 'porto' | 'ponte'
  | 'fabrica' | 'usina' | 'predio' | 'laboratorio' | 'torre';

export const INFO_CONSTRUCAO: Record<TipoConstrucao, {
  nome: string; icone: string; eraMin: number;
  custoTesouro: number; madeira: number; pedra: number; ferro: number;
}> = {
  fazenda:     { nome: 'Fazenda',     icone: '🌾', eraMin: 0, custoTesouro: 8,  madeira: 4,  pedra: 0,  ferro: 0 },
  mercado:     { nome: 'Mercado',     icone: '🧺', eraMin: 0, custoTesouro: 12, madeira: 6,  pedra: 1,  ferro: 0 },
  moinho:      { nome: 'Moinho',      icone: '🌬️', eraMin: 0, custoTesouro: 14, madeira: 8,  pedra: 2,  ferro: 0 },
  oficina:     { nome: 'Oficina',     icone: '🔨', eraMin: 1, custoTesouro: 20, madeira: 5,  pedra: 4,  ferro: 1 },
  porto:       { nome: 'Porto',       icone: '⚓', eraMin: 0, custoTesouro: 24, madeira: 10, pedra: 2,  ferro: 0 },
  ponte:       { nome: 'Ponte',       icone: '🌉', eraMin: 0, custoTesouro: 16, madeira: 8,  pedra: 3,  ferro: 0 },
  fabrica:     { nome: 'Fábrica',     icone: '🏭', eraMin: 2, custoTesouro: 45, madeira: 3,  pedra: 8,  ferro: 4 },
  usina:       { nome: 'Usina',       icone: '⚡', eraMin: 3, custoTesouro: 70, madeira: 0,  pedra: 10, ferro: 6 },
  predio:      { nome: 'Prédio',      icone: '🏢', eraMin: 3, custoTesouro: 55, madeira: 2,  pedra: 10, ferro: 5 },
  laboratorio: { nome: 'Laboratório', icone: '🔬', eraMin: 3, custoTesouro: 60, madeira: 2,  pedra: 8,  ferro: 5 },
  torre:       { nome: 'Torre do futuro', icone: '🗼', eraMin: 4, custoTesouro: 100, madeira: 0, pedra: 12, ferro: 10 },
};

export type Estoque = Record<TipoRecurso, number>;
const estoqueVazio = (): Estoque =>
  ({ comida: 0, madeira: 0, pedra: 0, ferro: 0, petroleo: 0, uranio: 0 });

export interface Comunidade {
  id: number;
  nome: string;
  x: number; z: number;          // centro/território
  fundadaEm: number;             // dia da simulação
  origemId: number;              // comunidade de onde saiu (0 = original)
  motivoFundacao: string;
  nivel: NivelComunidade;
  governo: Governo;
  liderId: number;               // 0 = sem líder vivo
  herdeiroId: number;            // monarquia: quem assume depois
  era: number;                   // 0..4 (índice em ERAS)
  conhecimento: number;          // acumulado (avanço de era)
  tesouro: number;               // ouro público (impostos/comércio)
  estoque: Estoque;
  impostoTaxa: number;           // 0..0.3
  felicidade: number;            // 0..100 média (recalculada)
  desigualdade: number;          // 0..1 (0 = todos iguais)
  descontentamento: number;      // 0..100 (revolta/migração)
  religiaoPredominanteId: number;
  bombas: number;                // bombas nucleares prontas
  ultimaEleicao: number;
  proximaEleicao: number;
  propostaAtual: string;         // proposta do governante eleito
  ultimoImposto: number;
  cor: number;
  historiaLocal: string[];
  // --- Etapa 8: população em camadas + economia + opinião ---
  populacaoFundo: number;   // habitantes estatísticos (rumo a 100 mil)
  aprovacao: number;        // 0..100: opinião sobre a gestão
  desemprego: number;       // 0..1
  balancoComercial: number; // ouro ganho/perdido comerciando
  especialidade: TipoRecurso; // o que a cidade produz melhor
  barcos: number;           // canoas/navios p/ atravessar água
  anguloUrbano: number;     // direção das ruas (planejamento urbano)
  ultimaColonizacao?: number; // ano da última expedição colonizadora
}

export interface Construcao {
  id: number; comunidadeId: number; tipo: TipoConstrucao;
  x: number; z: number; angulo: number; era: number;
}

export interface Estrada { id: number; deId: number; paraId: number; construidaEm: number }

/** Rota comercial de verdade: caravana por estrada ou navio pelo mar. */
export interface RotaComercial {
  id: number; deId: number; paraId: number;
  tipo: 'estrada' | 'maritima';
  recursoPrincipal: TipoRecurso;
  volume: number;        // mercadoria movida no último ano
  criadaEm: number;
}

export interface Veiculo {
  id: number; tipo: 'navio' | 'carro' | 'aviao' | 'caravana';
  deId: number; paraId: number;
  progresso: number;             // 0..1 entre as duas comunidades
  sentido: 1 | -1;
  velocidade: number;            // progresso por dia
}

export interface ZonaRadiacao {
  x: number; z: number; raio: number;
  intensidade: number;           // 0..1, decai com o tempo
  criadaEm: number; expiraEm: number;
}

export interface Migracao {
  id: number;
  origemId: number;
  destinoX: number; destinoZ: number;
  membrosIds: number[];
  liderId: number;
  motivo: string;
  iniciadaEm: number;
  comunidadeDestinoId: number;   // preenchido quando a vila nasce
}

export interface InfoComunidade {
  comunidade: Comunidade;
  populacao: number;
  adultos: number;
  lider: Pessoa | undefined;
  herdeiro: Pessoa | undefined;
  religiaoNome: string;
  rotuloNivel: string;           // "🏘️ Vila", "👑 Reino", "🗳️ República"…
  eraNome: string;
  progressoEra: number;          // 0..1 até a próxima era
  faltaEra: string;              // o que falta p/ próxima era (pt-BR simples)
  fundadaAno: number;            // ano do mundo em que nasceu
  idadeAnos: number;             // quantos anos a comunidade tem
  construcoes: Construcao[];
  populacaoTotal: number;    // individuais + fundo
  populacaoFundo: number;
  aprovacao: number;
  desemprego: number;
  especialidade: TipoRecurso;
  barcos: number;
  rotas: RotaComercial[];
}

/** Aviso importante p/ tela (era nova, estrada, coroação, guerra…) */
export interface AvisoEvento { texto: string; x: number; z: number }

const NOMES_LUGAR = [
  'Aurora', 'Pedra Alta', 'Rio Claro', 'Vale Verde', 'Porto Sol',
  'Monte Belo', 'Santa Fé', 'Boa Esperança', 'Águas Claras', 'Serra Azul',
  'Campo Florido', 'Lagoa Serena', 'Terra Nova', 'Ventania', 'Palmeiras',
  'Cachoeira', 'Horizonte', 'Raiz Forte', 'Maré Alta', 'Bosque Sagrado',
  'Pedra do Sol', 'Vale do Ouro', 'Rio das Flores', 'Colina Serena',
  'Porto das Almas', 'Monte Cristal', 'Terra Fértil', 'Vila do Farol',
];
const CORES_COMUNIDADE = [
  0xf5b921, 0x5cc8ff, 0x9be15d, 0xd96a9e, 0xb388ff, 0xff8a5c, 0x7ee8fa, 0xffe27a,
];
const PROPOSTAS = [
  'comida para todos', 'menos impostos', 'estradas e comércio',
  'educação e ciência', 'segurança e ordem', 'templos e fé',
];

/** Preço base de cada recurso (o mercado mexe conforme a escassez). */
export const PRECO_BASE: Record<TipoRecurso, number> = {
  comida: 3, madeira: 2, pedra: 3, ferro: 8, petroleo: 14, uranio: 40,
};

export class ComunidadesSistema {
  comunidades: Comunidade[] = [];
  construcoes: Construcao[] = [];
  estradas: Estrada[] = [];
  rotas: RotaComercial[] = [];
  veiculos: Veiculo[] = [];
  radiacao: ZonaRadiacao[] = [];
  migracoes: Migracao[] = [];
  precos: Record<TipoRecurso, number> = { ...PRECO_BASE };
  /** Eventos importantes aguardando aviso na tela (main consome). */
  filaAvisos: AvisoEvento[] = [];
  private proximoId = 1;
  private acumulador = 0;          // relógio das avaliações periódicas
  private anoAtual = 0;            // ano do calendário (começa no Ano 0)
  private ultimaMigracaoAutonoma = -10;
  private ultimaColonizacaoGlobal = -999;

  constructor(private rng: () => number = Math.random) {}

  reiniciar() {
    this.comunidades = []; this.construcoes = []; this.estradas = [];
    this.rotas = [];
    this.veiculos = []; this.radiacao = []; this.migracoes = [];
    this.filaAvisos = [];
    this.precos = { ...PRECO_BASE };
    this.proximoId = 1; this.acumulador = 0; this.ultimaMigracaoAutonoma = -10;
    this.ultimaColonizacaoGlobal = -999;
  }

  porId(id: number): Comunidade | undefined {
    return this.comunidades.find((c) => c.id === id);
  }

  membros(sim: Simulacao, comunidadeId: number): Pessoa[] {
    return sim.pessoas.filter((p) => p.comunidadeId === comunidadeId);
  }

  /** População TOTAL da comunidade: individuais + fundo. */
  populacaoTotal(sim: Simulacao, c: Comunidade): number {
    return this.membros(sim, c.id).length + (c.populacaoFundo ?? 0);
  }

  /** População total do mundo inteiro (meta: 100 mil). */
  populacaoMundo(sim: Simulacao): number {
    return this.comunidades.reduce((s, c) => s + this.populacaoTotal(sim, c), 0) +
      sim.pessoas.filter((p) => p.comunidadeId === 0).length;
  }

  /** A comunidade fica na costa (dá para ter barco/porto)? */
  costeira(sim: Simulacao, c: Comunidade): boolean {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const r of [55, 95, 140]) {
        if (ehAgua(sim, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r)) return true;
      }
    }
    return false;
  }

  /** Preço local de um recurso nesta comunidade (escassez local). */
  precoLocalDe(sim: Simulacao, c: Comunidade, tipo: TipoRecurso): number {
    return precoLocal(this.precos[tipo], c.estoque[tipo], this.populacaoTotal(sim, c));
  }

  /** Era da comunidade da pessoa (0 se não tiver comunidade). */
  eraDaPessoa(p: Pessoa): number {
    return this.porId(p.comunidadeId)?.era ?? 0;
  }

  rotuloNivel(c: Comunidade): string {
    if (c.governo === 'monarquia') return '👑 Reino';
    if (c.governo === 'republica') return '🗳️ República';
    if (c.nivel === 'cidade') return '🏙️ Cidade';
    if (c.nivel === 'vila') return '🏘️ Vila';
    return '⛺ Acampamento';
  }

  /** Satisfação de uma pessoa com a vida (0..100) — base da migração. */
  satisfacao(p: Pessoa): number {
    const n = p.necessidades;
    return clamp(
      n.fome * 0.30 + n.sono * 0.14 + n.seguranca * 0.24 + n.amizade * 0.14 +
      p.saude * 0.12 + Math.min(60, p.riqueza) * 0.10 +
      (p.casaId ? 6 : -6) - (p.doenca > 0 ? 16 : 0), 0, 100);
  }

  /** Quem tem perfil para liderar: riqueza, saber, habilidade e amizades. */
  pontuacaoLider(p: Pessoa): number {
    const amigos = Object.values(p.relacoes).reduce((s, v) => s + Math.max(0, v), 0);
    return Math.min(120, p.riqueza) * 0.35 + p.inteligencia * 0.55 +
      p.habilidade * 0.45 + amigos * 0.06 + p.personalidade.sociavel * 14 +
      (p.idade >= 25 && p.idade <= 60 ? 8 : 0);
  }

  private nomeUnico(): string {
    const usados = new Set(this.comunidades.map((c) => c.nome));
    const livres = NOMES_LUGAR.filter((n) => !usados.has(n));
    if (livres.length) return livres[Math.floor(this.rng() * livres.length)];
    return `${NOMES_LUGAR[Math.floor(this.rng() * NOMES_LUGAR.length)]} ${this.comunidades.length + 1}`;
  }

  private registrarLocal(c: Comunidade, texto: string) {
    c.historiaLocal.push(`[Ano ${this.anoAtual}] ${texto}`);
    if (c.historiaLocal.length > 14) c.historiaLocal.splice(0, c.historiaLocal.length - 14);
  }

  // ------------------------------------------------------------
  // Fundação de comunidades
  // ------------------------------------------------------------
  /** Cria a comunidade e coloca os membros nela. */
  fundar(sim: Simulacao, membros: Pessoa[], x: number, z: number,
    motivo: string, origemId = 0): Comunidade {
    this.anoAtual = sim.ano;
    const id = this.proximoId++;
    const c: Comunidade = {
      id, nome: this.nomeUnico(), x, z,
      fundadaEm: sim.agora, origemId, motivoFundacao: motivo,
      nivel: membros.length >= 18 ? 'cidade' : membros.length >= 8 ? 'vila' : 'acampamento',
      governo: 'lideranca', liderId: 0, herdeiroId: 0,
      era: 0, conhecimento: 0, tesouro: 20, estoque: estoqueVazio(),
      impostoTaxa: 0.08, felicidade: 60, desigualdade: 0.2,
      descontentamento: 0, religiaoPredominanteId: 0, bombas: 0,
      ultimaEleicao: -10, proximaEleicao: sim.agora + 4,
      propostaAtual: '', ultimoImposto: sim.agora,
      cor: CORES_COMUNIDADE[(id - 1) % CORES_COMUNIDADE.length],
      historiaLocal: [],
      // Cada individual representa ~10 habitantes de fundo no começo;
      // a população de fundo cresce pelas regras da economia.
      populacaoFundo: membros.length * 10,
      aprovacao: 58, desemprego: 0.08, balancoComercial: 0,
      especialidade: 'comida', barcos: 0,
      anguloUrbano: this.rng() * Math.PI, ultimaColonizacao: -999,
    };
    // Herda um pouco da era/conhecimento da comunidade de origem.
    const origem = this.porId(origemId);
    if (origem) {
      c.populacaoFundo = Math.max(c.populacaoFundo, origem.populacaoFundo * 0.04);
      c.especialidade = origem.especialidade;
      c.era = origem.era;
      c.conhecimento = CONHECIMENTO_PARA_ERA[origem.era] +
        (origem.conhecimento - CONHECIMENTO_PARA_ERA[origem.era]) * 0.4;
    }
    this.comunidades.push(c);
    for (const p of membros) {
      p.comunidadeId = id;
      p.larX = x + (this.rng() - 0.5) * 70;
      p.larZ = z + (this.rng() - 0.5) * 70;
      const terra = sim.terraPerto(p.larX, p.larZ, 90);
      if (terra) { p.larX = terra.x; p.larZ = terra.z; }
      if (p.idade >= 14 && p.madeira < 3) p.madeira = 3; // para erguer a casa
      sim.lembrar(p, `Fundamos ${c.nome}! 🏘️ (${motivo})`);
    }
    this.escolherLider(sim, c);
    this.recalcular(sim, c);
    this.registrarLocal(c, `Fundada por ${membros.length} pessoas (${motivo}).`);
    sim.religiao.registrarHistoria(sim, '🏘️',
      `Nasceu a comunidade de ${c.nome} com ${membros.length} pessoas (${motivo}).`);
    sim.efeitos.push({ x, z, tipo: 'milagre' });
    if (this.comunidades.length > 1) {
      this.filaAvisos.push({ texto: `🏘️ Nasceu ${c.nome}! Toque para ver.`, x, z });
    }
    return c;
  }

  /** A vila inicial do jogo vira a primeira comunidade. */
  fundarInicial(sim: Simulacao, membros: Pessoa[], x: number, z: number): Comunidade {
    const c = this.fundar(sim, membros, x, z, 'primeiros habitantes');
    // Quem já tinha casa continua morando onde estava.
    for (const p of membros) {
      const casa = sim.casas.find((k) => k.id === p.casaId);
      if (casa) { p.larX = casa.x; p.larZ = casa.z; }
    }
    return c;
  }

  /** Escolhe (ou troca) o líder: o adulto mais influente. */
  escolherLider(sim: Simulacao, c: Comunidade): Pessoa | undefined {
    const adultos = this.membros(sim, c.id).filter((p) => p.idade >= 18);
    if (!adultos.length) { c.liderId = 0; return undefined; }
    adultos.sort((a, b) => this.pontuacaoLider(b) - this.pontuacaoLider(a));
    const novo = adultos[0];
    const anterior = sim.pessoaPorId(c.liderId);
    if (anterior && anterior.id !== novo.id && anterior.cargo) anterior.cargo = '';
    c.liderId = novo.id;
    novo.cargo = c.governo === 'monarquia'
      ? (novo.sexo === 'F' ? 'rainha' : 'rei')
      : c.governo === 'republica'
        ? (this.membros(sim, c.id).length >= 55 || c.era >= 3 ? 'presidente' : 'prefeito(a)')
        : 'líder';
    this.atualizarHerdeiro(sim, c);
    return novo;
  }

  /** Herdeiro do reino: filho(a) mais velho(a) do monarca, senão o cônjuge. */
  atualizarHerdeiro(sim: Simulacao, c: Comunidade) {
    const lider = sim.pessoaPorId(c.liderId);
    if (!lider || c.governo !== 'monarquia') { c.herdeiroId = 0; return; }
    const filhos = sim.pessoas
      .filter((p) => (p.paiId === lider.id || p.maeId === lider.id) && p.idade >= 10)
      .sort((a, b) => b.idade - a.idade);
    const herdeiro = filhos[0] ?? sim.pessoaPorId(lider.parceiroId);
    const antigo = sim.pessoaPorId(c.herdeiroId);
    if (antigo && antigo.cargo === 'herdeiro(a)' && antigo.id !== herdeiro?.id) antigo.cargo = '';
    c.herdeiroId = herdeiro?.id ?? 0;
    if (herdeiro && herdeiro.id !== lider.id) herdeiro.cargo = 'herdeiro(a)';
  }

  /** Recalcula felicidade, desigualdade, religião predominante e nível. */
  recalcular(sim: Simulacao, c: Comunidade) {
    const membros = this.membros(sim, c.id);
    if (!membros.length) { c.felicidade = 0; return; }
    c.felicidade = membros.reduce((s, p) => s + this.satisfacao(p), 0) / membros.length;
    // Desigualdade: quanto a riqueza se concentra (0 = igual, 1 = extrema)
    const riquezas = membros.map((p) => Math.max(0, p.riqueza)).sort((a, b) => a - b);
    const total = riquezas.reduce((s, v) => s + v, 0);
    if (total > 0 && riquezas.length > 2) {
      let acumulado = 0;
      riquezas.forEach((v, i) => { acumulado += v * (2 * (i + 1) - riquezas.length - 1); });
      c.desigualdade = clamp(acumulado / (riquezas.length * total), 0, 1);
    } else c.desigualdade = 0;
    // Religião predominante
    const contagem = new Map<number, number>();
    for (const p of membros) {
      if (p.religiaoId !== 0 && !p.ateu) {
        contagem.set(p.religiaoId, (contagem.get(p.religiaoId) ?? 0) + 1);
      }
    }
    let melhorId = 0, melhorN = 0;
    for (const [id, n] of contagem) if (n > melhorN) { melhorN = n; melhorId = id; }
    c.religiaoPredominanteId = melhorId;
    // Nível pelo tamanho TOTAL (individuais + fundo)
    const popTotal = membros.length + (c.populacaoFundo ?? 0);
    const novoNivel: NivelComunidade =
      membros.length >= 18 || popTotal >= 800 ? 'cidade'
      : membros.length >= 8 || popTotal >= 60 ? 'vila' : 'acampamento';
    if (novoNivel !== c.nivel) {
      const subiu = (novoNivel === 'vila' && c.nivel === 'acampamento') ||
        (novoNivel === 'cidade' && c.nivel !== 'cidade');
      c.nivel = novoNivel;
      if (subiu) {
        this.registrarLocal(c, `Virou ${novoNivel} com ${membros.length} habitantes.`);
        sim.religiao.registrarHistoria(sim, novoNivel === 'cidade' ? '🏙️' : '🏘️',
          `${c.nome} virou ${novoNivel} (${formatarPopulacao(popTotal)} habitantes).`);
      }
    }
    // Centro acompanha onde o povo mora (suave, sem pular)
    const cx = membros.reduce((s, p) => s + p.larX, 0) / membros.length;
    const cz = membros.reduce((s, p) => s + p.larZ, 0) / membros.length;
    c.x += (cx - c.x) * 0.25;
    c.z += (cz - c.z) * 0.25;
  }

  /** Informações completas para o painel de comunidades. */
  info(sim: Simulacao, c: Comunidade): InfoComunidade {
    const membros = this.membros(sim, c.id);
    const religiao = sim.religiao.porId(c.religiaoPredominanteId);
    const proxima = Math.min(4, c.era + 1);
    const progressoEra = c.era >= 4 ? 1 : clamp(
      (c.conhecimento - CONHECIMENTO_PARA_ERA[c.era]) /
      (CONHECIMENTO_PARA_ERA[proxima] - CONHECIMENTO_PARA_ERA[c.era]), 0, 1);
    // O que falta para a próxima era, em linguagem simples:
    let faltaEra = 'era máxima 🚀';
    if (c.era < 4) {
      const faltas: string[] = [];
      const faltaConh = Math.ceil(CONHECIMENTO_PARA_ERA[proxima] - c.conhecimento);
      if (faltaConh > 0) faltas.push(`conhecimento ${Math.floor(c.conhecimento)}/${CONHECIMENTO_PARA_ERA[proxima]}`);
      const popTotalInfo = membros.length + (c.populacaoFundo ?? 0);
      if (popTotalInfo < POP_PARA_ERA[proxima]) {
        faltas.push(`população ${formatarPopulacao(popTotalInfo)}/${formatarPopulacao(POP_PARA_ERA[proxima])}`);
      }
      if (!this.temRecursoParaEra(sim, c, proxima)) {
        faltas.push(proxima === 2 ? 'ferro (ferreiro produz; ou deposite ⛓️)'
          : proxima === 3 ? 'ferro/petróleo (ou deposite 🛢️)'
          : 'urânio/petróleo/ferro (ou deposite ☢️)');
      }
      faltaEra = faltas.length ? `falta: ${faltas.join(' · ')}` : 'pronta para avançar!';
    }
    return {
      comunidade: c,
      populacao: membros.length,
      adultos: membros.filter((p) => p.idade >= 18).length,
      lider: sim.pessoaPorId(c.liderId),
      herdeiro: sim.pessoaPorId(c.herdeiroId),
      religiaoNome: religiao ? `${religiao.simbolo} ${religiao.nome}` : 'nenhuma',
      rotuloNivel: this.rotuloNivel(c),
      eraNome: `${ERAS[c.era].icone} ${ERAS[c.era].nome}`,
      progressoEra,
      faltaEra,
      fundadaAno: Math.floor(c.fundadaEm) + sim.anoBase,
      idadeAnos: Math.max(0, Math.floor(sim.agora - c.fundadaEm)),
      construcoes: this.construcoes.filter((k) => k.comunidadeId === c.id),
      populacaoTotal: membros.length + (c.populacaoFundo ?? 0),
      populacaoFundo: c.populacaoFundo ?? 0,
      aprovacao: c.aprovacao ?? 58,
      desemprego: c.desemprego ?? 0,
      especialidade: c.especialidade ?? 'comida',
      barcos: c.barcos ?? 0,
      rotas: this.rotas.filter((r) => r.deId === c.id || r.paraId === c.id),
    };
  }

  // ------------------------------------------------------------
  // Migração: autonomia (insatisfação) e ordem divina
  // ------------------------------------------------------------
  /** Acha um bom lugar longe da origem para fundar vila nova. */
  procurarDestino(sim: Simulacao, origem: Comunidade): { x: number; z: number } | null {
    let melhor: { x: number; z: number; pontos: number } | null = null;
    for (let i = 0; i < 42; i++) {
      const angulo = this.rng() * Math.PI * 2;
      const distancia = 330 + this.rng() * 430;
      const px = clamp(origem.x + Math.cos(angulo) * distancia, 60, 1020);
      const pz = clamp(origem.z + Math.sin(angulo) * distancia, 60, 900);
      const terra = sim.terraPerto(px, pz, 130);
      if (!terra) continue;
      if (dist(terra.x, terra.z, origem.x, origem.z) < 300) continue;
      if (this.comunidades.some((c) => dist(terra.x, terra.z, c.x, c.z) < 230)) continue;
      let pontos = this.rng() * 6;
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * Math.PI * 2;
        const b = sim.biomaSolo(terra.x + Math.cos(a) * 90, terra.z + Math.sin(a) * 90);
        if (b === 'floresta') pontos += 2;
        else if (b === 'praia') pontos += 1.5;
        else if (b !== 'mar') pontos += 0.6;
      }
      if (!melhor || pontos > melhor.pontos) melhor = { ...terra, pontos };
    }
    return melhor ? { x: melhor.x, z: melhor.z } : null;
  }

  /** Começa a caminhada do grupo até o destino (visível no mapa). */
  iniciarMigracao(sim: Simulacao, grupo: Pessoa[], destino: { x: number; z: number },
    motivo: string, origemId: number): Migracao | null {
    const vivos = grupo.filter((p) => sim.pessoaPorId(p.id));
    if (!vivos.length) return null;
    const lider = [...vivos].sort((a, b) => this.pontuacaoLider(b) - this.pontuacaoLider(a))[0];
    const migracao: Migracao = {
      id: this.proximoId++, origemId,
      destinoX: destino.x, destinoZ: destino.z,
      membrosIds: vivos.map((p) => p.id),
      liderId: lider.id, motivo,
      iniciadaEm: sim.agora, comunidadeDestinoId: 0,
    };
    this.migracoes.push(migracao);
    vivos.forEach((p, i) => {
      // Libera a casa antiga para outra família ocupar
      const casa = sim.casas.find((k) => k.id === p.casaId && k.donoId === p.id);
      if (casa) casa.donoId = 0;
      p.casaId = 0;
      // Rota de verdade: contorna a água ou embarca (Etapa 8)
      sim.irPara(p, 'migrar',
        destino.x + ((i % 3) - 1) * 22,
        destino.z + (Math.floor(i / 3) - 1) * 22, 0);
      p.proxDecisao = sim.agora + 2;
      sim.lembrar(p, `Parti para fundar uma nova vila 🧭 (${motivo})`);
    });
    const origem = this.porId(origemId);
    if (origem) this.registrarLocal(origem, `${vivos.length} pessoas partiram (${motivo}).`);
    sim.religiao.registrarHistoria(sim, '🧭',
      `${vivos.length} pessoas deixaram ${origem?.nome ?? 'a vila'} para fundar uma nova comunidade (${motivo}).`);
    return migracao;
  }

  /** Um migrante chegou: o primeiro funda a vila, os outros entram nela. */
  aoChegarMigrante(sim: Simulacao, p: Pessoa) {
    const migracao = this.migracoes.find((m) =>
      m.membrosIds.includes(p.id) && sim.agora - m.iniciadaEm < 8);
    p.acao = 'parado';
    p.emBarco = false;
    p.proxDecisao = sim.agora;
    if (!migracao) return;
    // Não chegou de verdade (ex.: sem barco p/ atravessar)? Não funda
    // vila teleportando: volta para casa e a história registra.
    if (!migracao.comunidadeDestinoId &&
      dist(p.x, p.z, migracao.destinoX, migracao.destinoZ) > 210) {
      sim.lembrar(p, 'Não conseguimos atravessar a água sem barco… voltamos 🛶');
      const origem = this.porId(migracao.origemId);
      if (origem) {
        p.comunidadeId = origem.id;
        sim.irPara(p, 'voltar', p.larX, p.larZ, 0.04);
      }
      return;
    }
    if (!migracao.comunidadeDestinoId) {
      const presentes = migracao.membrosIds
        .map((id) => sim.pessoaPorId(id))
        .filter((o): o is Pessoa => !!o &&
          dist(o.x, o.z, migracao.destinoX, migracao.destinoZ) < 190);
      const grupo = presentes.length ? presentes : [p];
      const c = this.fundar(sim, grupo, migracao.destinoX, migracao.destinoZ,
        migracao.motivo, migracao.origemId);
      migracao.comunidadeDestinoId = c.id;
      // O líder da caminhada vira o primeiro líder da vila nova
      const lider = sim.pessoaPorId(migracao.liderId);
      if (lider && grupo.includes(lider)) {
        const atual = sim.pessoaPorId(c.liderId);
        if (atual && atual.id !== lider.id) atual.cargo = '';
        c.liderId = lider.id;
        lider.cargo = 'líder';
      }
    } else {
      const c = this.porId(migracao.comunidadeDestinoId);
      if (c && p.comunidadeId !== c.id) {
        p.comunidadeId = c.id;
        p.larX = c.x + (this.rng() - 0.5) * 70;
        p.larZ = c.z + (this.rng() - 0.5) * 70;
        const terra = sim.terraPerto(p.larX, p.larZ, 90);
        if (terra) { p.larX = terra.x; p.larZ = terra.z; }
        if (p.idade >= 14 && p.madeira < 3) p.madeira = 3;
        sim.lembrar(p, `Cheguei a ${c.nome}! 🏘️`);
      }
    }
  }

  /** Ordem do deus: a pessoa reúne família/seguidores e parte. */
  ordemFundarVila(sim: Simulacao, p: Pessoa): Migracao | null {
    if (this.migracoes.some((m) => m.membrosIds.includes(p.id) &&
      !m.comunidadeDestinoId)) return null;
    const origem = this.porId(p.comunidadeId);
    const base: Comunidade = origem ?? {
      id: 0, x: p.x, z: p.z,
    } as Comunidade;
    const destino = this.procurarDestino(sim, base);
    if (!destino) return null;
    const grupo = new Set<Pessoa>([p]);
    const parceiro = sim.pessoaPorId(p.parceiroId);
    if (parceiro) grupo.add(parceiro);
    for (const o of sim.pessoas) {
      if (o.paiId === p.id || o.maeId === p.id) grupo.add(o);
    }
    // Seguidores: amigos próximos ou fiéis da mesma religião
    const seguidores = sim.pessoas
      .filter((o) => !grupo.has(o) && o.idade >= 16 &&
        o.comunidadeId === p.comunidadeId &&
        ((p.relacoes[o.id] ?? 0) > 32 ||
          (p.religiaoId !== 0 && o.religiaoId === p.religiaoId && o.fe > 55)))
      .sort((a, b) => (p.relacoes[b.id] ?? 0) - (p.relacoes[a.id] ?? 0))
      .slice(0, 4);
    for (const s of seguidores) {
      grupo.add(s);
      const conjuge = sim.pessoaPorId(s.parceiroId);
      if (conjuge) grupo.add(conjuge);
    }
    return this.iniciarMigracao(sim, [...grupo], destino,
      'ordem da voz do céu', origem?.id ?? 0);
  }

  /**
   * Autonomia: comunidade infeliz perde um grupo que funda vila
   * nova por conta própria. Retorna a migração criada, se houver.
   */
  avaliarMigracaoAutonoma(sim: Simulacao, forcar = false): Migracao | null {
    if (this.comunidades.length >= MAX_COMUNIDADES_AUTONOMAS) return null;
    if (!forcar && sim.agora - this.ultimaMigracaoAutonoma < 1.6) return null;
    for (const c of this.comunidades) {
      const membros = this.membros(sim, c.id);
      if (membros.length < 14) continue;
      if (this.migracoes.some((m) => m.origemId === c.id && !m.comunidadeDestinoId)) continue;
      const adultos = membros.filter((p) => p.idade >= 16);
      const fomeMedia = membros.reduce((s, p) => s + p.necessidades.fome, 0) / membros.length;
      const segurancaMedia = membros.reduce((s, p) => s + p.necessidades.seguranca, 0) / membros.length;
      const religioes = new Set(membros.filter((p) => p.religiaoId !== 0).map((p) => p.religiaoId));
      const lider = sim.pessoaPorId(c.liderId);
      let insatisfacao = 0;
      if (c.felicidade < 46) insatisfacao += (46 - c.felicidade) * 1.5;
      if (fomeMedia < 42) insatisfacao += (42 - fomeMedia) * 1.1;
      if (segurancaMedia < 45) insatisfacao += (45 - segurancaMedia) * 0.9;
      if (religioes.size >= 2) insatisfacao += 12;         // conflito de fé
      if (membros.length > 46) insatisfacao += 14;          // superpopulação
      if (c.desigualdade > 0.55) insatisfacao += 12;
      if (lider && (lider.riqueza < 8 && lider.inteligencia < 38)) insatisfacao += 8;
      insatisfacao += c.descontentamento * 0.6;
      const limiar = forcar ? 18 : 34;
      if (insatisfacao < limiar) continue;
      if (!forcar && this.rng() > clamp(insatisfacao / 90, 0.15, 0.9)) continue;
      // Grupo: os adultos mais insatisfeitos + suas famílias
      const ordenados = [...adultos].sort((a, b) => this.satisfacao(a) - this.satisfacao(b));
      const grupo = new Set<Pessoa>();
      for (const p of ordenados) {
        if (grupo.size >= 7) break;
        if (p.id === c.liderId) continue; // o líder fica
        grupo.add(p);
        const parceiro = sim.pessoaPorId(p.parceiroId);
        if (parceiro && parceiro.id !== c.liderId) grupo.add(parceiro);
        for (const o of membros) {
          if (o.paiId === p.id || o.maeId === p.id) grupo.add(o);
        }
      }
      if (grupo.size < 3) continue;
      const destino = this.procurarDestino(sim, c);
      if (!destino) continue;
      const motivo = fomeMedia < 42 ? 'fugindo da fome'
        : religioes.size >= 2 ? 'conflito de fé'
        : membros.length > 46 ? 'a vila ficou apertada'
        : 'buscando uma vida melhor';
      this.ultimaMigracaoAutonoma = sim.agora;
      return this.iniciarMigracao(sim, [...grupo], destino, motivo, c.id);
    }
    return null;
  }


  /**
   * Em qual ilha (massa de terra ligada) fica um ponto?
   * Grade grossa + busca em largura; devolve a menor célula da
   * ilha como identidade, ou null se for mar. Serve para a
   * colonização mirar OUTRA ilha de verdade (Etapa 9).
   */
  identificarIlha(sim: Simulacao, x: number, z: number): string | null {
    const passo = 20;
    const terra = sim.terraPerto(x, z, 90);
    if (!terra) return null;
    const inicio = {
      gx: Math.round(terra.x / passo), gz: Math.round(terra.z / passo),
    };
    const ehTerra = (gx: number, gz: number) =>
      gx >= 0 && gz >= 0 && gx * passo <= 1080 && gz * passo <= 960 &&
      sim.alturaSolo(gx * passo, gz * passo) > 0.7;
    if (!ehTerra(inicio.gx, inicio.gz)) return null;
    const vistos = new Set<string>([`${inicio.gx},${inicio.gz}`]);
    const fila = [inicio];
    let menor = `${inicio.gx},${inicio.gz}`;
    while (fila.length) {
      const atual = fila.pop()!;
      const chave = `${atual.gx},${atual.gz}`;
      if (chave < menor) menor = chave;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const gx = atual.gx + dx, gz = atual.gz + dz;
        const k = `${gx},${gz}`;
        if (!vistos.has(k) && ehTerra(gx, gz)) {
          vistos.add(k);
          fila.push({ gx, gz });
        }
      }
    }
    return menor;
  }

  /** Destino de colonização: terra boa, longe, de preferência outra ilha. */
  procurarDestinoColonizacao(sim: Simulacao, origem: Comunidade):
    { x: number; z: number; outraIlha: boolean } | null {
    const ilhaOrigem = this.identificarIlha(sim, origem.x, origem.z);
    let melhor: { x: number; z: number; outraIlha: boolean; pontos: number } | null = null;
    for (let z = 55; z <= 905; z += 45) {
      for (let x = 55; x <= 1025; x += 45) {
        const h = sim.alturaSolo(x, z);
        if (h < 1 || h > 18) continue;
        if (dist(x, z, origem.x, origem.z) < 360) continue;
        if (this.comunidades.some((c) => dist(x, z, c.x, c.z) < 250)) continue;
        const outraIlha = ilhaOrigem !== null &&
          this.identificarIlha(sim, x, z) !== ilhaOrigem;
        let pontos = (outraIlha ? 30 : 0) + this.rng() * 5;
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * Math.PI * 2;
          const b = sim.biomaSolo(x + Math.cos(a) * 80, z + Math.sin(a) * 80);
          if (b === 'floresta') pontos += 2;
          else if (b === 'praia') pontos += 1.6; // costa: porto e peixe
          else if (b !== 'mar') pontos += 0.5;
        }
        if (!melhor || pontos > melhor.pontos) {
          melhor = { x, z, outraIlha, pontos };
        }
      }
    }
    return melhor
      ? { x: melhor.x, z: melhor.z, outraIlha: melhor.outraIlha }
      : null;
  }

  /**
   * COLONIZAÇÃO MARÍTIMA (Etapa 9): cidade costeira grande e
   * antiga manda colonos de barco para outra ilha por conta
   * própria — o mundo não fica preso numa ilha só ao longo dos
   * séculos. Não é fuga: é exploração e pressão populacional.
   */
  avaliarColonizacaoMaritima(sim: Simulacao, forcar = false): Migracao | null {
    if (!forcar && sim.agora - this.ultimaColonizacaoGlobal < 10) return null;
    if (this.comunidades.length >= 14) return null;
    const candidatas = [...this.comunidades].sort((a, b) =>
      this.populacaoTotal(sim, b) - this.populacaoTotal(sim, a));
    for (const c of candidatas) {
      const membros = this.membros(sim, c.id);
      const temPorto = this.construcoes.some(
        (k) => k.comunidadeId === c.id && k.tipo === 'porto');
      if (membros.length < 18) continue;
      if ((c.barcos ?? 0) < 2 && !temPorto) continue;
      if (!this.costeira(sim, c) && !temPorto) continue;
      if (!forcar) {
        if (this.populacaoTotal(sim, c) < 700) continue;
        if (sim.agora - c.fundadaEm < 25) continue;
        if (c.felicidade < 42) continue;
        if (sim.agora - (c.ultimaColonizacao ?? -999) < 30) continue;
      }
      if (this.migracoes.some((m) => m.origemId === c.id && !m.comunidadeDestinoId)) continue;
      const destino = this.procurarDestinoColonizacao(sim, c);
      if (!destino) continue;
      // Colonos: marinheiros/comerciantes/corajosos + famílias,
      // sem esvaziar a cidade de origem.
      const tetoGrupo = Math.max(5, Math.min(9, membros.length - 11));
      const adultos = membros
        .filter((p) => p.idade >= 16 && p.id !== c.liderId)
        .sort((a, b) =>
          ((b.profissao === 'marinheiro' ? 30 : 0) +
            (b.profissao === 'comerciante' ? 14 : 0) +
            b.personalidade.coragem * 22 + b.personalidade.curioso * 14) -
          ((a.profissao === 'marinheiro' ? 30 : 0) +
            (a.profissao === 'comerciante' ? 14 : 0) +
            a.personalidade.coragem * 22 + a.personalidade.curioso * 14));
      const grupo = new Set<Pessoa>();
      for (const p of adultos) {
        if (grupo.size >= tetoGrupo) break;
        grupo.add(p);
        const parceiro = sim.pessoaPorId(p.parceiroId);
        if (parceiro && parceiro.id !== c.liderId && grupo.size < tetoGrupo + 2) {
          grupo.add(parceiro);
        }
        for (const o of membros) {
          if ((o.paiId === p.id || o.maeId === p.id) && grupo.size < tetoGrupo + 3) {
            grupo.add(o);
          }
        }
      }
      if (grupo.size < 5) continue;
      for (const p of grupo) {
        p.comida = Math.max(p.comida, 4);
        if (p.idade >= 14) p.madeira = Math.max(p.madeira, 3);
      }
      c.barcos = Math.max(1, (c.barcos ?? 0) - 1); // um barco vai com eles
      c.ultimaColonizacao = sim.agora;
      this.ultimaColonizacaoGlobal = sim.agora;
      const migracao = this.iniciarMigracao(sim, [...grupo], destino,
        destino.outraIlha
          ? 'colonização marítima: explorar outra ilha'
          : 'colonização: explorar novas terras', c.id);
      if (migracao) {
        this.filaAvisos.push({
          texto: `⛵ ${c.nome} mandou colonos pelo mar para fundar uma nova vila! Toque para ver.`,
          x: destino.x, z: destino.z,
        });
      }
      return migracao;
    }
    return null;
  }

  // ------------------------------------------------------------
  // Governo: cidade madura vira reino ou república
  // ------------------------------------------------------------
  /** A comunidade está madura para escolher forma de governo? */
  podeVirarGoverno(sim: Simulacao, c: Comunidade): boolean {
    // Governo é vida social, não tecnologia: cidade medieval
    // grande e antiga já vira reino ou república (Etapa 9).
    const membros = this.membros(sim, c.id).length;
    const idade = sim.agora - c.fundadaEm;
    return c.governo === 'lideranca' && c.nivel === 'cidade' &&
      membros >= 18 && idade >= 18 &&
      this.populacaoTotal(sim, c) >= 500;
  }

  /**
   * Reino ou república conforme a cultura: fé forte + líder rico
   * e carismático puxam para monarquia; inteligência, ateus e
   * desigualdade puxam para república (o povo quer votar).
   */
  decidirGoverno(sim: Simulacao, c: Comunidade): Governo {
    const membros = this.membros(sim, c.id);
    if (!membros.length) return 'lideranca';
    const feMedia = membros.reduce((s, p) => s + p.fe, 0) / membros.length;
    const intMedia = membros.reduce((s, p) => s + p.inteligencia, 0) / membros.length;
    const ateus = membros.filter((p) => p.ateu).length / membros.length;
    const lider = sim.pessoaPorId(c.liderId);
    let pontosReino = feMedia * 0.55 + (c.religiaoPredominanteId ? 14 : 0) +
      (lider ? Math.min(90, lider.riqueza) * 0.28 + lider.personalidade.sociavel * 12 : 0);
    let pontosRepublica = intMedia * 0.6 + ateus * 55 + c.desigualdade * 26 +
      (c.era >= 2 ? 10 : 0);
    pontosReino += this.rng() * 8;
    pontosRepublica += this.rng() * 8;
    return pontosReino >= pontosRepublica ? 'monarquia' : 'republica';
  }

  /** Transforma a cidade em reino ou república (com história). */
  instaurarGoverno(sim: Simulacao, c: Comunidade, governo?: Governo): Governo {
    const escolhido = governo ?? this.decidirGoverno(sim, c);
    c.governo = escolhido;
    if (escolhido === 'monarquia') {
      c.impostoTaxa = 0.12;
      const rei = this.escolherLider(sim, c);
      this.atualizarHerdeiro(sim, c);
      const herdeiro = sim.pessoaPorId(c.herdeiroId);
      this.registrarLocal(c, `Virou REINO 👑 ${rei?.nome ?? ''} foi coroado(a).`);
      sim.religiao.registrarHistoria(sim, '👑',
        `${c.nome} virou um REINO! ${rei?.nome} ${rei?.sobrenome} foi coroado(a)` +
        `${herdeiro ? `, com ${herdeiro.nome} como herdeiro(a)` : ''}.`);
      if (rei) sim.lembrar(rei, 'Fui coroado(a)! 👑 O reino é meu!');
      this.filaAvisos.push({ texto: `👑 ${c.nome} virou REINO! ${rei?.nome ?? ''} foi coroado(a). Toque para ver.`, x: c.x, z: c.z });
    } else {
      c.impostoTaxa = 0.08;
      this.registrarLocal(c, 'Virou REPÚBLICA 🗳️ O povo agora vota.');
      sim.religiao.registrarHistoria(sim, '🗳️',
        `${c.nome} virou uma REPÚBLICA! O povo vai eleger seu governante.`);
      this.filaAvisos.push({ texto: `🗳️ ${c.nome} virou REPÚBLICA! Toque para ver.`, x: c.x, z: c.z });
      this.realizarEleicao(sim, c);
    }
    return escolhido;
  }

  /**
   * Eleição da república: candidatos com propostas, voto conforme
   * necessidades, relações e crenças de cada eleitor.
   */
  realizarEleicao(sim: Simulacao, c: Comunidade): Pessoa | undefined {
    const membros = this.membros(sim, c.id);
    const adultos = membros.filter((p) => p.idade >= 18);
    if (adultos.length < 3) return undefined;
    const candidatos = [...adultos]
      .sort((a, b) => this.pontuacaoLider(b) - this.pontuacaoLider(a))
      .slice(0, 3)
      .map((p, i) => ({ pessoa: p, proposta: PROPOSTAS[(c.id + i * 2) % PROPOSTAS.length], votos: 0 }));
    for (const eleitor of adultos) {
      let melhor = candidatos[0];
      let melhorNota = -Infinity;
      for (const cand of candidatos) {
        let nota = (eleitor.relacoes[cand.pessoa.id] ?? 0) * 0.35 +
          this.pontuacaoLider(cand.pessoa) * 0.22 + this.rng() * 9;
        if (cand.pessoa.religiaoId !== 0 &&
          cand.pessoa.religiaoId === eleitor.religiaoId) nota += 13;
        if (eleitor.ateu && cand.proposta === 'templos e fé') nota -= 16;
        // A proposta conversa com a necessidade do eleitor:
        if (cand.proposta === 'comida para todos') nota += (70 - eleitor.necessidades.fome) * 0.45;
        if (cand.proposta === 'menos impostos') nota += eleitor.riqueza < 25 ? 17 : 4;
        if (cand.proposta === 'educação e ciência') {
          nota += eleitor.personalidade.curioso * 17 + eleitor.inteligencia * 0.12;
        }
        if (cand.proposta === 'segurança e ordem') nota += (70 - eleitor.necessidades.seguranca) * 0.4;
        if (cand.proposta === 'estradas e comércio') {
          nota += eleitor.profissao === 'comerciante' || eleitor.riqueza > 60 ? 15 : 5;
        }
        if (cand.proposta === 'templos e fé') nota += eleitor.fe * 0.22;
        if (cand.pessoa.id === eleitor.id) nota += 22; // vota em si mesmo
        if (nota > melhorNota) { melhorNota = nota; melhor = cand; }
      }
      melhor.votos++;
    }
    candidatos.sort((a, b) => b.votos - a.votos);
    const vencedor = candidatos[0];
    const anterior = sim.pessoaPorId(c.liderId);
    if (anterior && anterior.id !== vencedor.pessoa.id) anterior.cargo = '';
    c.liderId = vencedor.pessoa.id;
    c.propostaAtual = vencedor.proposta;
    c.ultimaEleicao = sim.agora;
    c.proximaEleicao = sim.agora + 4;
    c.impostoTaxa = vencedor.proposta === 'menos impostos' ? 0.05 : 0.08;
    vencedor.pessoa.cargo =
      membros.length >= 40 || c.era >= 3 ? 'presidente' : 'prefeito(a)';
    sim.lembrar(vencedor.pessoa,
      `Venci a eleição com ${vencedor.votos} votos! 🗳️ Proposta: ${vencedor.proposta}.`);
    this.registrarLocal(c,
      `Eleição: ${vencedor.pessoa.nome} venceu (${vencedor.votos} votos, "${vencedor.proposta}").`);
    sim.religiao.registrarHistoria(sim, '🗳️',
      `Eleição em ${c.nome}: ${vencedor.pessoa.nome} ${vencedor.pessoa.sobrenome} ` +
      `virou ${vencedor.pessoa.cargo} com ${vencedor.votos} votos ("${vencedor.proposta}").`);
    return vencedor.pessoa;
  }

  /** Líder morreu: reino passa ao herdeiro; república elege; vila escolhe outro. */
  aoMorrerLider(sim: Simulacao, morto: Pessoa) {
    const c = this.porId(morto.comunidadeId);
    if (!c || c.liderId !== morto.id) return;
    if (c.governo === 'monarquia') {
      const herdeiro = sim.pessoaPorId(c.herdeiroId);
      if (herdeiro && herdeiro.idade >= 14) {
        c.liderId = herdeiro.id;
        herdeiro.cargo = herdeiro.sexo === 'F' ? 'rainha' : 'rei';
        this.atualizarHerdeiro(sim, c);
        sim.lembrar(herdeiro, 'O trono agora é meu 👑');
        this.registrarLocal(c, `${morto.nome} morreu; ${herdeiro.nome} assumiu o trono.`);
        sim.religiao.registrarHistoria(sim, '👑',
          `Em ${c.nome}, ${morto.nome} morreu e ${herdeiro.nome} assumiu o trono.`);
        return;
      }
      // Sem herdeiro: crise de sucessão — o mais influente assume.
      const novo = this.escolherLider(sim, c);
      this.registrarLocal(c, `Crise de sucessão! ${novo?.nome ?? 'Alguém'} tomou o trono.`);
      sim.religiao.registrarHistoria(sim, '⚔️',
        `Crise de sucessão em ${c.nome}: sem herdeiro, ${novo?.nome ?? 'um nobre'} tomou o trono.`);
      c.descontentamento = clamp(c.descontentamento + 18, 0, 100);
      return;
    }
    if (c.governo === 'republica') {
      this.registrarLocal(c, `${morto.nome} morreu no cargo; nova eleição!`);
      this.realizarEleicao(sim, c);
      return;
    }
    this.escolherLider(sim, c);
  }

  // ------------------------------------------------------------
  // Economia: impostos, mercado, preços, comércio, obras
  // ------------------------------------------------------------
  /** Cobra impostos (1x por ano de jogo) e enche o tesouro. */
  cobrarImpostos(sim: Simulacao, c: Comunidade): number {
    let total = 0;
    for (const p of this.membros(sim, c.id)) {
      if (p.idade < 16 || p.riqueza <= 4) continue;
      const pagamento = Math.min(p.riqueza - 2, p.riqueza * c.impostoTaxa * 0.55 + 0.4);
      if (pagamento <= 0) continue;
      p.riqueza -= pagamento;
      total += pagamento;
    }
    // A população de fundo também paga imposto (é a maior parte!)
    total += (c.populacaoFundo ?? 0) * c.impostoTaxa * 0.020;
    c.tesouro += total;
    c.ultimoImposto = sim.agora;
    return total;
  }

  /** Membros doam excedente ao estoque público (e coletam p/ ele). */
  private recolherExcedentes(sim: Simulacao, c: Comunidade) {
    for (const p of this.membros(sim, c.id)) {
      if (p.comida > 4) { c.estoque.comida += p.comida - 4; p.comida = 4; }
      if (p.madeira > 6) { c.estoque.madeira += p.madeira - 6; p.madeira = 6; }
      if (p.pedra > 1) { c.estoque.pedra += p.pedra - 1; p.pedra = 1; }
      if (p.ferro > 1) { c.estoque.ferro += p.ferro - 1; p.ferro = 1; }
      if (p.petroleo > 0) { c.estoque.petroleo += p.petroleo; p.petroleo = 0; }
      if (p.uranio > 0) { c.estoque.uranio += p.uranio; p.uranio = 0; }
      // Faminto com ouro compra comida do estoque/mercado
      if (p.necessidades.fome < 34 && p.comida === 0 && p.riqueza >= this.precos.comida &&
        c.estoque.comida >= 1) {
        p.riqueza -= this.precos.comida;
        c.tesouro += this.precos.comida * 0.6;
        c.estoque.comida -= 1;
        p.comida += 2;
      }
    }
  }

  /** Preços sobem com escassez e descem com fartura (mercado vivo). */
  atualizarPrecos(sim: Simulacao) {
    const populacao = Math.max(1, this.populacaoMundo(sim));
    (Object.keys(PRECO_BASE) as TipoRecurso[]).forEach((tipo) => {
      let disponivel = 0;
      for (const c of this.comunidades) disponivel += c.estoque[tipo];
      for (const r of sim.recursos) if (r.tipo === tipo) disponivel += r.quantidade;
      for (const p of sim.pessoas) {
        disponivel += tipo === 'comida' ? p.comida
          : tipo === 'madeira' ? p.madeira
          : tipo === 'pedra' ? p.pedra
          : tipo === 'ferro' ? p.ferro
          : tipo === 'petroleo' ? p.petroleo : p.uranio;
      }
      const porPessoa = disponivel / populacao;
      const alvo = PRECO_BASE[tipo] * clamp(1.9 / (0.35 + porPessoa), 0.45, 3.4);
      this.precos[tipo] += (alvo - this.precos[tipo]) * 0.35;
    });
  }

  /**
   * COMÉRCIO ENTRE CIDADES (Etapa 8): rotas por estrada e pelo
   * mar movem mercadoria de onde sobra para onde falta, pelo
   * preço local de cada ponta. Os dois lados enriquecem, a
   * especialização aparece e o conhecimento viaja junto.
   * Guerra entre as pontas interrompe a rota.
   */
  private comerciar(sim: Simulacao) {
    const pares: { a: Comunidade; b: Comunidade; rota?: RotaComercial }[] = [];
    for (const rota of this.rotas) {
      const a = this.porId(rota.deId), b = this.porId(rota.paraId);
      if (a && b) pares.push({ a, b, rota });
    }
    for (const estrada of this.estradas) {
      if (this.rotas.some((r) =>
        (r.deId === estrada.deId && r.paraId === estrada.paraId) ||
        (r.deId === estrada.paraId && r.paraId === estrada.deId))) continue;
      const a = this.porId(estrada.deId), b = this.porId(estrada.paraId);
      if (a && b) pares.push({ a, b });
    }
    for (const { a, b, rota } of pares) {
      if (sim.politica.emGuerra(a.id, b.id)) { if (rota) rota.volume = 0; continue; }
      let volume = 0;
      for (const tipo of ['comida', 'madeira', 'pedra', 'ferro', 'petroleo'] as TipoRecurso[]) {
        const precoA = this.precoLocalDe(sim, a, tipo);
        const precoB = this.precoLocalDe(sim, b, tipo);
        // Vende quem tem preço local menor (sobra), compra quem paga mais
        const [vendedor, comprador, precoVenda, precoCompra] =
          precoA < precoB ? [a, b, precoA, precoB] : [b, a, precoB, precoA];
        if (precoCompra < precoVenda * 1.12) continue; // sem margem, sem comércio
        const excedente = vendedor.estoque[tipo] -
          this.populacaoTotal(sim, vendedor) * 0.004;
        if (excedente < 4) continue;
        const qtd = Math.min(10 + Math.max(a.era, b.era) * 6, Math.floor(excedente / 2));
        const custo = qtd * precoVenda;
        if (comprador.tesouro < custo * 0.6) continue;
        vendedor.estoque[tipo] -= qtd;
        comprador.estoque[tipo] += qtd;
        comprador.tesouro -= custo;
        vendedor.tesouro += qtd * precoCompra * 0.92; // lucro da rota
        vendedor.balancoComercial += qtd * precoCompra * 0.92;
        comprador.balancoComercial -= custo;
        volume += qtd;
        if (rota) rota.recursoPrincipal = tipo;
      }
      if (rota) rota.volume = volume;
      if (volume > 0) {
        // Ideias viajam com a mercadoria: comércio acelera a era
        a.conhecimento += 0.16;
        b.conhecimento += 0.16;
      }
    }
  }

  /** Especialização: o que a cidade produz melhor (profissões + entorno). */
  atualizarEspecialidade(sim: Simulacao, c: Comunidade) {
    const membros = this.membros(sim, c.id);
    const contagem = new Map<string, number>();
    for (const p of membros) contagem.set(p.profissao, (contagem.get(p.profissao) ?? 0) + 1);
    const mapa: [string, TipoRecurso][] = [
      ['pescador', 'comida'], ['fazendeiro', 'comida'], ['coletor', 'comida'],
      ['lenhador', 'madeira'], ['construtor', 'pedra'], ['ferreiro', 'ferro'],
      ['operario', 'ferro'], ['marinheiro', 'comida'],
    ];
    let melhor: TipoRecurso = 'comida', melhorN = -1;
    for (const [prof, recurso] of mapa) {
      const n = contagem.get(prof) ?? 0;
      if (n > melhorN) { melhorN = n; melhor = recurso; }
    }
    c.especialidade = melhor;
  }

  /** O que a comunidade quer construir nesta era (em ordem). */
  private obrasDesejadas(c: Comunidade): TipoConstrucao[] {
    const todas: TipoConstrucao[] = [
      'fazenda', 'mercado', 'moinho', 'ponte', 'oficina', 'porto',
      'fabrica', 'predio', 'usina', 'laboratorio', 'torre', 'predio', 'fabrica',
    ];
    return todas.filter((t) => INFO_CONSTRUCAO[t].eraMin <= c.era);
  }

  /** Tesouro + estoque viram obra pública (uma por avaliação). */
  tentarConstruir(sim: Simulacao, c: Comunidade): Construcao | null {
    const existentes = this.construcoes.filter((k) => k.comunidadeId === c.id);
    const desejadas = this.obrasDesejadas(c);
    // Conta quantas de cada tipo já existem para seguir a fila de obras
    const contagem = new Map<TipoConstrucao, number>();
    for (const k of existentes) contagem.set(k.tipo, (contagem.get(k.tipo) ?? 0) + 1);
    const fila: TipoConstrucao[] = [];
    const copia = new Map(contagem);
    for (const t of desejadas) {
      const n = copia.get(t) ?? 0;
      if (n > 0) copia.set(t, n - 1);
      else fila.push(t);
    }
    // Cidade grande repete prédios mesmo depois da fila — com teto
    // proporcional à população (nada de 50 prédios para 20 pessoas).
    const populacao = this.populacaoTotal(sim, c);
    const tetoObras = 12 + Math.floor(Math.log10(Math.max(10, populacao)) * 14);
    if (!fila.length && c.nivel === 'cidade' && c.era >= 3 &&
      existentes.length < tetoObras) fila.push('predio');
    if (existentes.length >= tetoObras + 14) return null;
    if (!fila.length) return null;
    // Primeira obra da fila que dá para pagar E tem lugar certo —
    // a cidade não fica parada esperando um material ou um rio.
    let tipo: TipoConstrucao | undefined;
    let ponto: { x: number; z: number } | null = null;
    for (const t of fila) {
      const i = INFO_CONSTRUCAO[t];
      if (c.tesouro < i.custoTesouro || c.estoque.madeira < i.madeira ||
        c.estoque.pedra < i.pedra || c.estoque.ferro < i.ferro) continue;
      ponto = this.pontoParaObra(sim, c, t, existentes.length);
      if (ponto) { tipo = t; break; }
    }
    if (!tipo || !ponto) return null;
    const info = INFO_CONSTRUCAO[tipo];
    c.tesouro -= info.custoTesouro;
    c.estoque.madeira -= info.madeira;
    c.estoque.pedra -= info.pedra;
    c.estoque.ferro -= info.ferro;
    const obra: Construcao = {
      id: this.proximoId++, comunidadeId: c.id, tipo,
      x: ponto.x, z: ponto.z,
      angulo: c.anguloUrbano + (existentes.length % 2) * Math.PI / 2,
      era: c.era,
    };
    this.construcoes.push(obra);
    this.registrarLocal(c, `Construiu ${info.icone} ${info.nome}.`);
    if (['fabrica', 'usina', 'laboratorio', 'torre', 'porto'].includes(tipo)) {
      sim.religiao.registrarHistoria(sim, info.icone,
        `${c.nome} construiu ${info.nome.toLowerCase()} ${info.icone} (era ${ERAS[c.era].nome}).`);
    }
    return obra;
  }

  /**
   * PLANEJAMENTO URBANO (Etapa 8): cada obra tem lugar que faz
   * sentido — mercado/prédio no centro, fazenda na terra fértil,
   * porto na costa, fábrica afastada, ponte sobre o rio estreito.
   * Ruas radiais a partir da praça central (anguloUrbano).
   */
  pontoParaObra(sim: Simulacao, c: Comunidade, tipo: TipoConstrucao,
    indice: number): { x: number; z: number } | null {
    if (tipo === 'ponte') return this.pontoParaPonte(sim, c);
    const candidatos: { x: number; z: number; nota: number }[] = [];
    const raioBase = tipo === 'mercado' || tipo === 'predio' || tipo === 'torre' ||
      tipo === 'laboratorio' ? 26
      : tipo === 'fazenda' ? 120
      : tipo === 'fabrica' || tipo === 'usina' ? 105
      : tipo === 'porto' ? 70 : 55;
    for (let i = 0; i < 22; i++) {
      // Posições ao longo das ruas radiais + anéis (bairros)
      const rua = c.anguloUrbano + (i % 6) * (Math.PI / 3);
      const raio = raioBase + Math.floor(i / 6) * 34 + indice * 4 + this.rng() * 16;
      const x = c.x + Math.cos(rua) * raio;
      const z = c.z + Math.sin(rua) * raio;
      const terra = sim.terraPerto(x, z, 46);
      if (!terra) continue;
      if (this.construcoes.some((k) => dist(terra.x, terra.z, k.x, k.z) < 17)) continue;
      let nota = this.rng() * 4 - Math.abs(raio - raioBase) * 0.02;
      const h = sim.alturaSolo(terra.x, terra.z);
      if (tipo === 'fazenda') nota += (sim.biomaSolo(terra.x, terra.z) === 'floresta' ? 3 : 0) - h * 0.06;
      if (tipo === 'moinho') nota += h * 0.22;
      if (tipo === 'porto') {
        let aguaPerto = false;
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * Math.PI * 2;
          if (ehAgua(sim, terra.x + Math.cos(a) * 30, terra.z + Math.sin(a) * 30)) aguaPerto = true;
        }
        if (!aguaPerto) continue;
        nota += 6 - h;
      }
      if (tipo === 'fabrica' || tipo === 'usina') {
        nota += dist(terra.x, terra.z, c.x, c.z) * 0.012; // longe das casas
      }
      candidatos.push({ ...terra, nota });
    }
    candidatos.sort((a, b) => b.nota - a.nota);
    return candidatos[0] ? { x: candidatos[0].x, z: candidatos[0].z } : null;
  }

  /** Acha um rio estreito perto da vila para erguer a ponte. */
  pontoParaPonte(sim: Simulacao, c: Comunidade): { x: number; z: number } | null {
    if (this.construcoes.some((k) => k.comunidadeId === c.id && k.tipo === 'ponte')) return null;
    let melhor: { x: number; z: number; largura: number } | null = null;
    for (let r = 40; r <= 230; r += 22) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        if (!ehAgua(sim, x, z)) continue;
        const largura = larguraDaAgua(sim, x, z);
        if (largura > 64) continue; // rio largo demais: barco, não ponte
        if (!melhor || largura < melhor.largura) melhor = { x, z, largura };
      }
      if (melhor) break;
    }
    return melhor ? { x: melhor.x, z: melhor.z } : null;
  }

  /**
   * Lote de casa no bairro: ruas radiais + anéis ao redor do
   * centro; a cidade cresce para fora, organizada.
   */
  pontoParaCasa(sim: Simulacao, c: Comunidade, indice: number): { x: number; z: number } {
    const rua = c.anguloUrbano + (indice % 8) * (Math.PI / 4);
    const anel = 34 + Math.floor(indice / 8) * 26;
    const x = c.x + Math.cos(rua) * anel + (this.rng() - 0.5) * 12;
    const z = c.z + Math.sin(rua) * anel + (this.rng() - 0.5) * 12;
    return sim.terraPerto(x, z, 80) ?? { x: c.x, z: c.z };
  }

  /**
   * Barcos da comunidade costeira: canoa de madeira na era
   * medieval, navios depois. Sem barco, ninguém atravessa.
   */
  atualizarBarcos(sim: Simulacao, c: Comunidade) {
    const temPorto = this.construcoes.some(
      (k) => k.comunidadeId === c.id && k.tipo === 'porto');
    if (!this.costeira(sim, c) && !temPorto) return;
    const desejados = 2 + c.era * 2 +
      (this.construcoes.some((k) => k.comunidadeId === c.id && k.tipo === 'porto') ? 3 : 0);
    if ((c.barcos ?? 0) >= desejados) return;
    const custoMadeira = 3 + c.era * 2;
    if (c.estoque.madeira >= custoMadeira) {
      c.estoque.madeira -= custoMadeira;
      c.barcos = (c.barcos ?? 0) + 1;
      if (c.barcos === 1) {
        this.registrarLocal(c, 'Construiu a primeira canoa 🛶 Agora dá para atravessar a água!');
        sim.religiao.registrarHistoria(sim, '🛶',
          `${c.nome} construiu sua primeira canoa — o povo pode navegar!`);
      }
    }
  }

  /** Liga comunidades vizinhas com estrada (e veículos de comércio). */
  private tentarEstradas(sim: Simulacao) {
    if (this.comunidades.length < 2) return;
    const ordenadas = [...this.comunidades]
      .sort((a, b) => this.membros(sim, b.id).length - this.membros(sim, a.id).length);
    for (const a of ordenadas) {
      if (a.era < 1 && a.nivel === 'acampamento') continue;
      const vizinha = this.comunidades
        .filter((b) => b.id !== a.id &&
          !this.estradas.some((e) =>
            (e.deId === a.id && e.paraId === b.id) ||
            (e.deId === b.id && e.paraId === a.id)))
        .sort((x, y) => dist(a.x, a.z, x.x, x.z) - dist(a.x, a.z, y.x, y.z))[0];
      if (!vizinha) continue;
      const custo = 14 + dist(a.x, a.z, vizinha.x, vizinha.z) * 0.03;
      if (a.tesouro + vizinha.tesouro < custo) continue;
      a.tesouro = Math.max(0, a.tesouro - custo / 2);
      vizinha.tesouro = Math.max(0, vizinha.tesouro - custo / 2);
      this.estradas.push({
        id: this.proximoId++, deId: a.id, paraId: vizinha.id, construidaEm: sim.agora,
      });
      this.rotas.push({
        id: this.proximoId++, deId: a.id, paraId: vizinha.id,
        tipo: 'estrada', recursoPrincipal: 'comida', volume: 0,
        criadaEm: sim.agora,
      });
      this.registrarLocal(a, `Estrada aberta até ${vizinha.nome} 🛣️`);
      sim.religiao.registrarHistoria(sim, '🛣️',
        `Uma estrada ligou ${a.nome} a ${vizinha.nome} — o comércio começou!`);
      this.filaAvisos.push({ texto: `🛣️ Estrada ligou ${a.nome} a ${vizinha.nome}! Toque para ver.`, x: (a.x + vizinha.x) / 2, z: (a.z + vizinha.z) / 2 });
      break; // uma estrada por avaliação
    }
    // Rota MARÍTIMA: duas comunidades costeiras com barcos comerciam
    // pelo mar mesmo sem estrada (ilhas diferentes!).
    for (const a of this.comunidades) {
      if ((a.barcos ?? 0) < 1 || !this.costeira(sim, a)) continue;
      const b = this.comunidades
        .filter((o) => o.id !== a.id && (o.barcos ?? 0) >= 1 && this.costeira(sim, o) &&
          !this.rotas.some((r) =>
            (r.deId === a.id && r.paraId === o.id) ||
            (r.deId === o.id && r.paraId === a.id)))
        .sort((x, y) => dist(a.x, a.z, x.x, x.z) - dist(a.x, a.z, y.x, y.z))[0];
      if (!b) continue;
      this.rotas.push({
        id: this.proximoId++, deId: a.id, paraId: b.id, tipo: 'maritima',
        recursoPrincipal: 'comida', volume: 0, criadaEm: sim.agora,
      });
      this.registrarLocal(a, `Rota marítima aberta até ${b.nome} ⛵`);
      sim.religiao.registrarHistoria(sim, '⛵',
        `Navios de comércio ligaram ${a.nome} a ${b.nome} pelo mar!`);
      this.filaAvisos.push({ texto: `⛵ Rota marítima: ${a.nome} ↔ ${b.nome}! Toque para ver.`, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
      break;
    }
    // Veículos conforme a era mais avançada das duas pontas
    for (const rota of this.rotas) {
      const a = this.porId(rota.deId);
      const b = this.porId(rota.paraId);
      if (!a || !b) continue;
      const distancia = dist(a.x, a.z, b.x, b.z);
      const tem = (tipo: Veiculo['tipo']) => this.veiculos.some((v) =>
        v.tipo === tipo &&
        ((v.deId === a.id && v.paraId === b.id) || (v.deId === b.id && v.paraId === a.id)));
      if (rota.tipo === 'maritima' && !tem('navio')) {
        this.veiculos.push({
          id: this.proximoId++, tipo: 'navio', deId: a.id, paraId: b.id,
          progresso: this.rng(), sentido: 1, velocidade: 110 / Math.max(120, distancia),
        });
      }
      if (rota.tipo === 'estrada' && !tem('caravana')) {
        this.veiculos.push({
          id: this.proximoId++, tipo: 'caravana', deId: a.id, paraId: b.id,
          progresso: this.rng(), sentido: 1, velocidade: 65 / Math.max(120, distancia),
        });
      }
    }
    for (const estrada of this.estradas) {
      const a = this.porId(estrada.deId);
      const b = this.porId(estrada.paraId);
      if (!a || !b) continue;
      const era = Math.max(a.era, b.era);
      const tem = (tipo: Veiculo['tipo']) => this.veiculos.some((v) =>
        v.tipo === tipo &&
        ((v.deId === a.id && v.paraId === b.id) || (v.deId === b.id && v.paraId === a.id)));
      const distancia = dist(a.x, a.z, b.x, b.z);
      if (era >= 1 && !tem('navio')) {
        this.veiculos.push({
          id: this.proximoId++, tipo: 'navio', deId: a.id, paraId: b.id,
          progresso: this.rng(), sentido: 1, velocidade: 90 / Math.max(120, distancia),
        });
      }
      if (era >= 2 && !tem('carro')) {
        this.veiculos.push({
          id: this.proximoId++, tipo: 'carro', deId: a.id, paraId: b.id,
          progresso: this.rng(), sentido: 1, velocidade: 170 / Math.max(120, distancia),
        });
      }
      if (era >= 3 && !tem('aviao')) {
        this.veiculos.push({
          id: this.proximoId++, tipo: 'aviao', deId: a.id, paraId: b.id,
          progresso: this.rng(), sentido: 1, velocidade: 420 / Math.max(120, distancia),
        });
      }
    }
  }

  /** Posição atual de um veículo (para desenhar). */
  posicaoVeiculo(v: Veiculo): { x: number; z: number; angulo: number } | null {
    const a = this.porId(v.deId);
    const b = this.porId(v.paraId);
    if (!a || !b) return null;
    const x = a.x + (b.x - a.x) * v.progresso;
    const z = a.z + (b.z - a.z) * v.progresso;
    const angulo = Math.atan2((b.x - a.x) * v.sentido, (b.z - a.z) * v.sentido);
    return { x, z, angulo };
  }

  // ------------------------------------------------------------
  // Tecnologia: conhecimento acumulado vira era nova.
  // Recursos dados pelo deus (ferro/petróleo/urânio) aceleram.
  // ------------------------------------------------------------
  /** Recursos estratégicos acessíveis aceleram o avanço. */
  private bonusRecursos(sim: Simulacao, c: Comunidade): number {
    let bonus = c.estoque.ferro * 0.10 + c.estoque.petroleo * 0.22 + c.estoque.uranio * 0.5;
    for (const r of sim.recursos) {
      if (dist(r.x, r.z, c.x, c.z) > 260) continue;
      const peso = r.tipo === 'uranio' ? 0.30 : r.tipo === 'petroleo' ? 0.18
        : r.tipo === 'ferro' ? 0.12 : r.tipo === 'pedra' ? 0.04 : 0.02;
      bonus += r.quantidade * peso;
    }
    return Math.min(14, bonus);
  }

  /** Requisito de recurso para entrar na era (além de conhecimento/povo). */
  private temRecursoParaEra(sim: Simulacao, c: Comunidade, era: number): boolean {
    const membros = this.membros(sim, c.id);
    const soma = (tipo: TipoRecurso) => c.estoque[tipo] +
      membros.reduce((s, p) => s + (tipo === 'ferro' ? p.ferro
        : tipo === 'petroleo' ? p.petroleo : tipo === 'uranio' ? p.uranio : 0), 0) +
      sim.recursos.filter((r) => r.tipo === tipo && dist(r.x, r.z, c.x, c.z) <= 260)
        .reduce((s, r) => s + r.quantidade, 0);
    if (era === 2) return soma('ferro') >= 2;
    if (era === 3) return soma('petroleo') >= 2 || soma('ferro') >= 8;
    if (era === 4) return soma('uranio') >= 1 || soma('petroleo') >= 5 || soma('ferro') >= 18;
    return true;
  }

  /** Avança conhecimento e, se der, muda de era. Retorna a era nova ou -1. */
  avancarTecnologia(sim: Simulacao, c: Comunidade, dtDias: number): number {
    const membros = this.membros(sim, c.id);
    if (!membros.length) return -1;
    const adultos = membros.filter((p) => p.idade >= 14);
    const intMedia = adultos.length
      ? adultos.reduce((s, p) => s + p.inteligencia, 0) / adultos.length : 40;
    const cientistas = membros.filter((p) => p.profissao === 'cientista').length;
    const temLaboratorio = this.construcoes.some(
      (k) => k.comunidadeId === c.id && k.tipo === 'laboratorio');
    // Ritmo Etapa 9: ~100 anos por era. Conhecimento escala com o
    // LOG da população total (cidade grande pensa mais, sem explodir).
    const popTotal = membros.length + (c.populacaoFundo ?? 0);
    const rotasAtivas = this.rotas.filter((r) =>
      (r.deId === c.id || r.paraId === c.id) && r.volume > 0).length;
    const emGuerra = sim.politica.guerras.some(
      (g) => g.atacanteId === c.id || g.defensorId === c.id);
    let taxa = 1.55 + Math.log10(Math.max(10, popTotal)) * 1.62 +
      (intMedia - 50) * 0.012 +
      Math.min(6, cientistas) * 0.24
      + Math.min(1.8, this.bonusRecursos(sim, c) * 0.35)
      + Math.min(4, rotasAtivas) * 0.38 + (temLaboratorio ? 0.85 : 0);
    if (emGuerra) taxa *= 0.55; // guerra atrasa a ciência
    taxa = Math.max(0.7, taxa);
    c.conhecimento += taxa * dtDias;
    if (c.era >= 4) return -1;
    const proxima = c.era + 1;
    if (c.conhecimento >= CONHECIMENTO_PARA_ERA[proxima] &&
      membros.length + (c.populacaoFundo ?? 0) >= POP_PARA_ERA[proxima] &&
      this.temRecursoParaEra(sim, c, proxima)) {
      c.era = proxima;
      this.registrarLocal(c, `Entrou na era ${ERAS[proxima].nome} ${ERAS[proxima].icone}`);
      sim.religiao.registrarHistoria(sim, ERAS[proxima].icone,
        `${c.nome} avançou para a era ${ERAS[proxima].nome}! ${ERAS[proxima].icone}`);
      this.filaAvisos.push({ texto: `${ERAS[proxima].icone} ${c.nome} entrou na era ${ERAS[proxima].nome}! Toque para ver.`, x: c.x, z: c.z });
      for (const p of membros) {
        if (p.idade >= 14 && this.rng() < 0.5) {
          sim.lembrar(p, `Nossa comunidade entrou na era ${ERAS[proxima].nome}! ${ERAS[proxima].icone}`);
        }
      }
      // Profissões novas aparecem com a era
      this.redistribuirProfissoes(sim, c);
      return proxima;
    }
    return -1;
  }

  /** Profissões disponíveis conforme a era da comunidade. */
  profissoesDaEra(era: number): Profissao[] {
    // Ferreiro, comerciante e marinheiro já existem na Idade
    // Média: barco e comércio não esperam a era tecnológica.
    const base: Profissao[] = [
      'coletor', 'lenhador', 'pescador', 'construtor', 'fazendeiro',
      'ferreiro', 'comerciante', 'marinheiro',
    ];
    if (era >= 2) base.push('operario');
    if (era >= 3) base.push('cientista');
    return base;
  }

  /** Alguns adultos trocam para as profissões novas da era. */
  redistribuirProfissoes(sim: Simulacao, c: Comunidade) {
    const disponiveis = this.profissoesDaEra(c.era);
    const adultos = this.membros(sim, c.id).filter((p) => p.idade >= 16 && p.idade <= 60);
    for (const p of adultos) {
      if (disponiveis.includes(p.profissao) && this.rng() > 0.30) continue;
      // Cientista pede inteligência; comerciante pede sociável
      const candidatas = disponiveis.filter((prof) =>
        prof !== 'cientista' || p.inteligencia >= 55);
      p.profissao = candidatas[Math.floor(this.rng() * candidatas.length)];
    }
  }

  // ------------------------------------------------------------
  // Bomba nuclear e radiação
  // ------------------------------------------------------------
  /** Comunidade avançada com urânio constrói a bomba (registra na história). */
  tentarConstruirBomba(sim: Simulacao, c: Comunidade): boolean {
    if (c.era < 3 || c.bombas >= 2) return false;
    if (c.estoque.uranio < 3 || c.conhecimento < CONHECIMENTO_PARA_ERA[3]) return false;
    c.estoque.uranio -= 3;
    c.bombas++;
    this.registrarLocal(c, 'Construiu uma BOMBA NUCLEAR ☢️');
    sim.religiao.registrarHistoria(sim, '☢️',
      `${c.nome} construiu uma bomba nuclear! O mundo prendeu a respiração…`);
    return true;
  }

  totalBombas(): number {
    return this.comunidades.reduce((s, c) => s + c.bombas, 0);
  }

  /**
   * Detona uma bomba no ponto: destruição em área + radiação
   * persistente. Consome uma bomba de alguma comunidade.
   */
  detonarBomba(sim: Simulacao, x: number, z: number,
    origemNome = 'ordem do céu'): { mortos: number; casas: number } | null {
    const dona = this.comunidades.find((c) => c.bombas > 0);
    if (!dona) return null;
    dona.bombas--;
    const raioMorte = 92;
    let mortos = 0;
    for (const p of [...sim.pessoas]) {
      const d = dist(p.x, p.z, x, z);
      if (d <= raioMorte) { sim.matarPessoa(p.id, 'A bomba nuclear me alcançou ☢️'); mortos++; }
      else if (d <= raioMorte * 1.9) {
        p.saude = clamp(p.saude - 46, 1, 100);
        p.necessidades.seguranca = 2;
        p.perigo = 1;
        sim.lembrar(p, 'Vi o cogumelo de fogo no céu… ☢️😱');
      }
    }
    for (const a of [...sim.animais]) {
      if (dist(a.x, a.z, x, z) <= raioMorte * 1.25) sim.matarAnimal(a.id);
    }
    const casas = sim.destruirCasas(x, z, raioMorte * 1.5, 1);
    this.destruirConstrucoes(x, z, raioMorte * 1.5);
    this.radiacao.push({
      x, z, raio: 135, intensidade: 1,
      criadaEm: sim.agora, expiraEm: sim.agora + 14,
    });
    sim.religiao.registrarHistoria(sim, '☢️',
      `BOMBA NUCLEAR detonada (${origemNome})! ${mortos} mortos, ${casas} casas destruídas e radiação no local.`);
    sim.efeitos.push({ x, z, tipo: 'milagre' });
    return { mortos, casas };
  }

  destruirConstrucoes(x: number, z: number, raio: number): number {
    const antes = this.construcoes.length;
    this.construcoes = this.construcoes.filter(
      (k) => dist2(k.x, k.z, x, z) > raio * raio);
    return antes - this.construcoes.length;
  }

  /** Radiação adoece quem fica na zona; some com o tempo. */
  private atualizarRadiacao(sim: Simulacao, dt: number) {
    if (!this.radiacao.length) return;
    this.radiacao = this.radiacao.filter((z) => sim.agora < z.expiraEm);
    for (const zona of this.radiacao) {
      zona.intensidade = clamp(
        1 - (sim.agora - zona.criadaEm) / Math.max(1, zona.expiraEm - zona.criadaEm), 0, 1);
      for (const p of sim.pessoas) {
        if (dist(p.x, p.z, zona.x, zona.z) <= zona.raio) {
          p.saude = clamp(p.saude - 8.5 * zona.intensidade * dt, 0, 100);
          p.necessidades.seguranca = clamp(p.necessidades.seguranca - 26 * dt, 0, 100);
          if (this.rng() < dt * 0.7) sim.lembrar(p, 'O ar aqui faz mal… radiação ☢️');
        }
      }
      for (const a of sim.animais) {
        if (dist(a.x, a.z, zona.x, zona.z) <= zona.raio) {
          a.saude = clamp(a.saude - 10 * zona.intensidade * dt, 0, 100);
        }
      }
    }
  }

  /**
   * Promove habitantes da população de fundo a individuais quando
   * a comunidade é grande mas tem poucos personagens — é assim
   * que uma cidade de 20 mil continua tendo líder, profeta e
   * famílias para o deus acompanhar (Etapa 8).
   */
  promoverDoFundo(sim: Simulacao, c: Comunidade) {
    const membros = this.membros(sim, c.id);
    const alvo = Math.min(26, 10 + c.era * 4);
    if (membros.length >= alvo) return;
    if ((c.populacaoFundo ?? 0) < 160) return;
    if (sim.pessoas.length >= sim.limitePessoas - 4) return;
    // Um por vez, com calma (não explode a simulação)
    if (this.rng() > 0.5) return;
    const lote = this.pontoParaCasa(sim, c, membros.length + Math.floor(this.rng() * 12));
    const p = sim.adicionarPessoa(lote.x, lote.z, {
      sexo: this.rng() < 0.5 ? 'F' : 'M',
      idade: 19 + this.rng() * 22,
    });
    if (!p) return;
    p.comunidadeId = c.id;
    p.larX = lote.x; p.larZ = lote.z;
    p.comida = 3;
    p.riqueza = 18 + this.rng() * 60;
    const profissoes = this.profissoesDaEra(c.era);
    p.profissao = profissoes[Math.floor(this.rng() * profissoes.length)];
    c.populacaoFundo = Math.max(0, c.populacaoFundo - 1);
    sim.lembrar(p, `Cresci em ${c.nome} e agora faço parte da história da cidade.`);
  }

  /**
   * ECONOMIA DA POPULAÇÃO DE FUNDO (Etapa 8): milhares de
   * habitantes produzem, comem, trabalham, pagam salário e
   * julgam o governo — sem custo de IA individual.
   */
  atualizarEconomiaFundo(sim: Simulacao, c: Comunidade, passo: number) {
    const membros = this.membros(sim, c.id);
    const popTotal = membros.length + (c.populacaoFundo ?? 0);
    const obras = this.construcoes.filter((k) => k.comunidadeId === c.id).length;
    const rotasAtivas = this.rotas.filter((r) =>
      (r.deId === c.id || r.paraId === c.id) && r.volume > 0).length;
    this.atualizarEspecialidade(sim, c);

    // Produção x consumo de comida do fundo (estoque em "toneladas")
    const producao = (c.populacaoFundo ?? 0) *
      producaoComidaPorHabitante(c.era, c.especialidade);
    const consumo = (c.populacaoFundo ?? 0) * CONSUMO_COMIDA_POR_HABITANTE;
    // Reserva dos individuais é intocável: o fundo não pode zerar
    // o celeiro e matar as crianças de fome (bug da Etapa 8).
    const reservaIndividuais = membros.length * 2.5;
    c.estoque.comida = clamp(c.estoque.comida + (producao - consumo) * passo,
      Math.min(c.estoque.comida, reservaIndividuais), 500 + c.era * 900);
    // Excedente de produção especializada vira mercadoria/tesouro
    if (c.especialidade !== 'comida') {
      c.estoque[c.especialidade] = clamp(
        c.estoque[c.especialidade] + (c.populacaoFundo ?? 0) * 0.00045 * passo,
        0, 400 + c.era * 500);
    }
    const comidaPorHabitante = clamp(
      c.estoque.comida / Math.max(30, popTotal) * 4 +
      (producao > consumo ? 0.35 : 0), 0, 1.4);

    // Crescimento/morte da população de fundo
    const doentes = membros.length
      ? membros.filter((p) => p.doenca > 0).length / membros.length : 0;
    const taxa = taxaCrescimentoFundo({
      populacaoFundo: c.populacaoFundo ?? 0,
      era: c.era,
      comidaPorHabitante,
      felicidade: c.felicidade,
      descontentamento: c.descontentamento,
      emGuerra: sim.politica.guerras.some(
        (g) => g.atacanteId === c.id || g.defensorId === c.id),
      doencaNaVila: doentes,
      radiacaoPerto: this.radiacao.some(
        (z) => dist(z.x, z.z, c.x, c.z) < z.raio + 60),
      fertilidadeDivina: membros.some((p) => sim.agora < p.fertilidadeAte),
      populacaoMundo: this.populacaoMundo(sim),
    });
    c.populacaoFundo = Math.max(0,
      (c.populacaoFundo ?? 0) * Math.exp(taxa * passo));

    // Desemprego + salário dos individuais
    c.desemprego = desempregoDaComunidade(
      c.populacaoFundo ?? 0, c.era, obras, rotasAtivas);
    const salario = salarioDaEra(c.era, c.desemprego);
    for (const p of membros) {
      if (p.idade >= 16 && p.idade <= 65 && p.profissao !== 'nenhuma') {
        p.riqueza += salario * 0.16 * passo;
      }
    }

    // Aprovação do governo (opinião do povo sobre a gestão)
    const alvo = aprovacaoAlvo({
      felicidade: c.felicidade,
      impostoTaxa: c.impostoTaxa,
      desemprego: c.desemprego,
      desigualdade: c.desigualdade,
      comidaPorHabitante,
      emGuerra: sim.politica.guerras.some(
        (g) => g.atacanteId === c.id || g.defensorId === c.id),
      proposta: c.propostaAtual,
      precoComida: this.precoLocalDe(sim, c, 'comida'),
      precoBaseComida: PRECO_BASE.comida,
    });
    c.aprovacao = clamp((c.aprovacao ?? 58) + (alvo - (c.aprovacao ?? 58)) * 0.25, 0, 100);
    // Opinião individual acompanha satisfação + aprovação geral
    for (const p of membros) {
      const pessoal = clamp(this.satisfacao(p) * 0.55 + c.aprovacao * 0.45 -
        Math.max(0, c.impostoTaxa - 0.08) * 120, 0, 100);
      p.aprovacaoGoverno = clamp(
        (p.aprovacaoGoverno ?? 55) + (pessoal - (p.aprovacaoGoverno ?? 55)) * 0.3, 0, 100);
    }
    // Crise: comida cara e estoque vazio derrubam a felicidade
    if (comidaPorHabitante < 0.16) {
      c.descontentamento = clamp(c.descontentamento + 7 * passo, 0, 100);
    }
  }

  // ------------------------------------------------------------
  // Atualização principal (chamada pela Simulacao a cada passo;
  // avaliações pesadas são periódicas, com orçamento por quadro)
  // ------------------------------------------------------------
  atualizar(sim: Simulacao, dt: number) {
    if (dt <= 0) return;
    this.anoAtual = sim.ano;
    // Veículos andam sempre (barato: poucos veículos)
    for (const v of this.veiculos) {
      v.progresso += v.velocidade * v.sentido * dt;
      if (v.progresso >= 1) { v.progresso = 1; v.sentido = -1; }
      if (v.progresso <= 0) { v.progresso = 0; v.sentido = 1; }
    }
    this.atualizarRadiacao(sim, dt);

    // Objetivo divino "fundar vila" aceito na conversa dispara a partida
    for (const p of sim.pessoas) {
      if (p.objetivo?.tipo === 'fundar-vila' && p.objetivo.forca >= 0.5 &&
        sim.agora < p.objetivo.expiraEm && p.acao !== 'migrar' && p.idade >= 16) {
        if (this.ordemFundarVila(sim, p)) p.objetivo = null;
      }
    }
    // Migrações velhas sem destino somem (grupo se dispersou)
    this.migracoes = this.migracoes.filter((m) =>
      sim.agora - m.iniciadaEm < 6 ||
      m.membrosIds.some((id) => sim.pessoaPorId(id)?.acao === 'migrar'));

    this.acumulador += dt;
    if (this.acumulador < 0.22) return;
    const passo = this.acumulador;
    this.acumulador = 0;

    this.agruparSemComunidade(sim);
    this.atualizarPrecos(sim);

    for (const c of [...this.comunidades]) {
      // POPULAÇÃO EM CAMADAS: cidade grande promove habitantes do
      // fundo a personagens individuais (líderes, famílias) — a
      // comunidade nunca fica "vazia" enquanto tiver milhares.
      this.promoverDoFundo(sim, c);
      const membros = this.membros(sim, c.id);
      if (!membros.length && (c.populacaoFundo ?? 0) < 30) continue;
      this.recalcular(sim, c);
      // Líder sumiu/morreu sem passar pela sucessão? Escolhe outro.
      if (!sim.pessoaPorId(c.liderId)) {
        if (c.governo === 'republica') this.realizarEleicao(sim, c);
        else this.escolherLider(sim, c);
      }
      if (c.governo === 'monarquia') this.atualizarHerdeiro(sim, c);
      if (c.governo === 'republica' && sim.agora >= c.proximaEleicao) {
        this.realizarEleicao(sim, c);
      }
      if (this.podeVirarGoverno(sim, c)) this.instaurarGoverno(sim, c);

      this.recolherExcedentes(sim, c);
      this.atualizarEconomiaFundo(sim, c, passo);
      this.atualizarBarcos(sim, c);
      if (sim.agora - c.ultimoImposto >= 1) this.cobrarImpostos(sim, c);
      this.avancarTecnologia(sim, c, passo);
      this.tentarConstruir(sim, c);
      this.tentarConstruirBomba(sim, c);

      // Descontentamento: imposto alto + desigualdade + infelicidade
      const alvoDescontentamento = clamp(
        (55 - c.felicidade) * 1.1 + c.desigualdade * 42 +
        (c.impostoTaxa - 0.08) * 260 + Math.max(0, 42 - (c.aprovacao ?? 58)) * 1.15,
        0, 100);
      c.descontentamento += (alvoDescontentamento - c.descontentamento) * 0.3;
      if (c.descontentamento > 72 && this.rng() < 0.30) {
        this.revolta(sim, c);
      }
      // Uso autônomo da bomba: só em conflito gravíssimo entre rivais
      if (c.bombas > 0 && c.era >= 4 && c.descontentamento > 80 &&
        this.comunidades.length >= 2 && this.rng() < 0.004) {
        const rival = this.comunidades
          .filter((o) => o.id !== c.id && this.membros(sim, o.id).length >= 18)
          .sort((a, b) => this.membros(sim, b.id).length - this.membros(sim, a.id).length)[0];
        if (rival) {
          this.detonarBomba(sim, rival.x, rival.z, `guerra de ${c.nome} contra ${rival.nome}`);
        }
      }
    }
    this.comerciar(sim);
    this.tentarEstradas(sim);
    this.avaliarMigracaoAutonoma(sim);
    this.avaliarColonizacaoMaritima(sim);
  }

  /** Revolta simples: tesouro redistribuído, imposto cai, líder abalado. */
  revolta(sim: Simulacao, c: Comunidade) {
    const membros = this.membros(sim, c.id);
    const pobres = membros.filter((p) => p.riqueza < 25);
    const distribuido = Math.min(c.tesouro * 0.45, pobres.length * 9);
    if (pobres.length && distribuido > 0) {
      c.tesouro -= distribuido;
      for (const p of pobres) p.riqueza += distribuido / pobres.length;
    }
    c.impostoTaxa = Math.max(0.03, c.impostoTaxa - 0.03);
    c.descontentamento = 34;
    const lider = sim.pessoaPorId(c.liderId);
    if (lider) sim.lembrar(lider, 'O povo se revoltou contra os impostos! 😡');
    this.registrarLocal(c, 'Revolta popular! Tesouro redistribuído e imposto reduzido.');
    sim.religiao.registrarHistoria(sim, '😡',
      `Revolta em ${c.nome}: o povo exigiu menos imposto e o tesouro foi redistribuído.`);
    if (c.governo === 'republica') c.proximaEleicao = Math.min(c.proximaEleicao, sim.agora + 0.4);
  }

  /**
   * Quem está sem comunidade entra na mais perto; um grupo de 3+
   * longe de tudo funda um acampamento por conta própria.
   */
  agruparSemComunidade(sim: Simulacao): Comunidade | null {
    const sem = sim.pessoas.filter((p) => p.comunidadeId === 0 && p.acao !== 'migrar');
    if (!sem.length) return null;
    const restantes: Pessoa[] = [];
    for (const p of sem) {
      const perto = this.comunidades
        .filter((c) => dist(p.larX, p.larZ, c.x, c.z) < 270)
        .sort((a, b) => dist(p.larX, p.larZ, a.x, a.z) - dist(p.larX, p.larZ, b.x, b.z))[0];
      if (perto) p.comunidadeId = perto.id;
      else restantes.push(p);
    }
    if (restantes.length >= 3) {
      // Agrupa quem está perto um do outro
      const semente = restantes[0];
      const grupo = restantes.filter(
        (p) => dist(p.x, p.z, semente.x, semente.z) < 220);
      if (grupo.length >= 3) {
        const cx = grupo.reduce((s, p) => s + p.x, 0) / grupo.length;
        const cz = grupo.reduce((s, p) => s + p.z, 0) / grupo.length;
        return this.fundar(sim, grupo, cx, cz, 'povoado espontâneo');
      }
    }
    return null;
  }

  /** Save antigo (sem comunidades): reconstrói a partir das casas/lares. */
  reconstruirDePessoas(sim: Simulacao) {
    if (!sim.pessoas.length) return;
    const cx = sim.pessoas.reduce((s, p) => s + p.larX, 0) / sim.pessoas.length;
    const cz = sim.pessoas.reduce((s, p) => s + p.larZ, 0) / sim.pessoas.length;
    const c = this.fundar(sim, [...sim.pessoas], cx, cz, 'comunidade antiga');
    for (const p of sim.pessoas) {
      const casa = sim.casas.find((k) => k.id === p.casaId);
      if (casa) { p.larX = casa.x; p.larZ = casa.z; }
    }
    void c;
  }

  // ------------------------------------------------------------
  // Salvar / carregar
  // ------------------------------------------------------------
  serializar(): unknown {
    return {
      comunidades: this.comunidades,
      construcoes: this.construcoes,
      estradas: this.estradas,
      rotas: this.rotas,
      veiculos: this.veiculos,
      radiacao: this.radiacao,
      migracoes: this.migracoes,
      precos: this.precos,
      proximoId: this.proximoId,
    };
  }

  restaurar(dados: unknown): boolean {
    try {
      const d = dados as {
        comunidades?: Comunidade[]; construcoes?: Construcao[];
        estradas?: Estrada[]; rotas?: RotaComercial[]; veiculos?: Veiculo[];
        radiacao?: ZonaRadiacao[]; migracoes?: Migracao[];
        precos?: Record<TipoRecurso, number>; proximoId?: number;
      };
      if (!d || !Array.isArray(d.comunidades)) return false;
      this.reiniciar();
      this.comunidades = d.comunidades;
      this.construcoes = Array.isArray(d.construcoes) ? d.construcoes : [];
      this.estradas = Array.isArray(d.estradas) ? d.estradas : [];
      this.rotas = Array.isArray(d.rotas) ? d.rotas : this.estradas.map((e) => ({
        id: e.id, deId: e.deId, paraId: e.paraId, tipo: 'estrada' as const,
        recursoPrincipal: 'comida' as const, volume: 0, criadaEm: e.construidaEm,
      }));
      this.veiculos = Array.isArray(d.veiculos) ? d.veiculos : [];
      this.radiacao = Array.isArray(d.radiacao) ? d.radiacao : [];
      this.migracoes = Array.isArray(d.migracoes) ? d.migracoes : [];
      if (d.precos) this.precos = { ...PRECO_BASE, ...d.precos };
      this.proximoId = d.proximoId ?? 1000;
      for (const c of this.comunidades) {
        c.estoque = { ...estoqueVazio(), ...c.estoque };
        c.historiaLocal ??= [];
        c.bombas ??= 0;
        // Save antigo: população de fundo nasce do tamanho da vila
        c.populacaoFundo ??= 120;
        c.aprovacao ??= 58;
        c.desemprego ??= 0.08;
        c.balancoComercial ??= 0;
        c.especialidade ??= 'comida';
        c.barcos ??= 0;
        c.anguloUrbano ??= 0;
        c.ultimaColonizacao ??= -999;
      }
      return true;
    } catch {
      return false;
    }
  }
}
