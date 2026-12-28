// ============================================================
// AGENTES / PESSOA — os dados de cada habitante do mundo.
// Tudo aqui é dado puro (serializável em JSON) para poder
// salvar/carregar e testar em Node sem navegador.
// A inteligência (decisões) fica em simulacao.ts.
// ============================================================
import { NOMES_FEMININOS, NOMES_MASCULINOS, SOBRENOMES, sortear } from './nomes';
import type { PontoRota } from '../mundo/navegacao';

export type Sexo = 'F' | 'M';
export type Profissao =
  | 'coletor' | 'lenhador' | 'pescador' | 'construtor'
  // Profissões que surgem com as eras (Etapa 6)
  | 'fazendeiro' | 'ferreiro' | 'comerciante' | 'marinheiro'
  | 'operario' | 'cientista' | 'nenhuma';

export const NOMES_PROFISSAO: Record<Profissao, string> = {
  coletor: 'Coletor(a) de frutas',
  lenhador: 'Lenhador(a)',
  pescador: 'Pescador(a)',
  construtor: 'Construtor(a)',
  fazendeiro: 'Fazendeiro(a)',
  ferreiro: 'Ferreiro(a)',
  comerciante: 'Comerciante',
  marinheiro: 'Marinheiro(a)',
  operario: 'Operário(a)',
  cientista: 'Cientista',
  nenhuma: 'Sem profissão',
};

/** O que a pessoa está fazendo agora (a IA por utilidade escolhe) */
export type AcaoPessoa =
  | 'parado' | 'comer' | 'dormir' | 'trabalhar' | 'socializar'
  | 'cortejar' | 'reproduzir' | 'construir' | 'fugir' | 'passear'
  | 'seguir' | 'brincar' | 'voltar' | 'migrar'
  | 'guerreiro' | 'protestar'; // Etapa 7: guerra e revolta

/** Emoji que aparece sobre a cabeça conforme a ação */
export const EMOTE_ACAO: Partial<Record<AcaoPessoa, string>> = {
  comer: '🍎', dormir: '💤', trabalhar: '🪓', socializar: '💬',
  cortejar: '❤️', reproduzir: '❤️', construir: '🔨', fugir: '😱',
  brincar: '🎈', passear: '🌿', voltar: '🏠', migrar: '🧭',
  guerreiro: '⚔️', protestar: '😡',
};

/** Personalidade: cada traço vai de 0 a 1 e pesa nas decisões */
export interface Personalidade {
  coragem: number;     // enfrenta lobo ou foge?
  sociavel: number;    // precisa de amigos com que frequência?
  trabalhador: number; // gosta de trabalhar ou de descansar?
  curioso: number;     // aprende rápido?
  gentil: number;      // divide comida, ensina os outros?
}

/** Objetivo pessoal dado numa conversa com o deus (Etapa 4) */
export type TipoObjetivo =
  | 'riqueza' | 'familia' | 'conhecimento' | 'casa' | 'felicidade'
  | 'descanso' | 'fugir' | 'trabalho' | 'fe' | 'fundar-vila';

export interface ObjetivoPessoal {
  tipo: TipoObjetivo;
  descricao: string;
  /** 0..1 — quanto o objetivo pesa nas decisões */
  forca: number;
  criadoEm: number; // dia da simulação
  expiraEm: number; // dia em que o objetivo é esquecido
}

/** Uma fala guardada da conversa com o deus */
export interface FalaConversa { de: 'deus' | 'pessoa'; texto: string; dia: number }

export interface Necessidades {
  fome: number;      // 100 = barriga cheia, 0 = faminto
  sono: number;      // 100 = descansado, 0 = exausto
  seguranca: number; // 100 = seguro, 0 = em pânico
  amizade: number;   // 100 = cercado de amigos, 0 = solitário
}

export interface Pessoa {
  id: number;
  nome: string;
  sobrenome: string;
  sexo: Sexo;
  idade: number; // em anos (1 dia de jogo = 1 ano de vida)
  x: number; z: number;         // posição no mapa (0..1080, 0..960)
  angulo: number;               // para onde está olhando/andando
  andando: boolean;
  personalidade: Personalidade;
  necessidades: Necessidades;
  profissao: Profissao;
  habilidade: number;  // 0..100, cresce trabalhando e aprendendo com outros
  inteligencia: number; // 0..100
  fe: number;           // 0..100 (a religião em si é a etapa 5)
  saude: number;        // 0..100
  riqueza: number;      // moedas de ouro
  comida: number;       // porções guardadas
  madeira: number;      // toras guardadas
  pedra: number;
  ferro: number;
  petroleo: number;
  uranio: number;
  doenca: number;       // dias restantes de doença (0 = saudável)
  fertilidadeAte: number; // instante da simulação até quando está fértil (poder 🌱)
  ultimoEventoDivino: number;
  larX: number; larZ: number;   // ponto de casa (onde dorme)
  casaId: number;               // 0 = ainda não tem casa construída
  parceiroId: number;           // 0 = solteiro(a)
  paiId: number; maeId: number; // 0 = desconhecido / criado por você
  gestacao: number;             // dias restantes de gravidez (0 = não grávida)
  paiDoBebeId: number;
  relacoes: Record<string, number>; // id do outro -> amizade (-100..100)
  memoria: string[];                // lembranças recentes (mais nova por último)
  // --- conversa com o deus (Etapa 4) ---
  objetivo: ObjetivoPessoal | null; // pedido aceito que guia as decisões
  relacaoDeus: number;              // -100 (medo/raiva) .. 100 (devoção)
  historicoConversa: FalaConversa[];
  // --- religião (Etapa 5) ---
  religiaoId: number;               // 0 = nenhuma religião
  ateu: boolean;                    // não acredita; não gera energia da fé
  // --- comunidades (Etapa 6) ---
  comunidadeId: number;             // 0 = sem comunidade (ainda)
  cargo: string;                    // '', 'líder', 'rei', 'rainha', 'prefeito(a)', 'presidente', 'herdeiro(a)'
  // --- Etapa 8: navegação + opinião de governo ---
  rota: PontoRota[];                // caminho calculado (contorna água / barco)
  emBarco: boolean;                 // navegando agora (não anda sobre a água!)
  aprovacaoGoverno: number;         // 0..100: o que acha da gestão da vila
  // --- estado da IA ---
  acao: AcaoPessoa;
  fase: 'indo' | 'fazendo';
  alvoX: number; alvoZ: number;
  alvoId: number;        // pessoa/animal alvo da ação (0 = nenhum)
  tempoAcao: number;     // dias restantes fazendo a ação
  proxDecisao: number;   // instante (em dias de mundo) da próxima decisão
  tempoIndo: number;     // há quanto tempo está a caminho do alvo
  travadoX: number; travadoZ: number; travadoTempo: number; // detecção de travamento
  perigo: number;        // 0..1, perigo percebido (lobo perto, noite longe de casa)
  ultimoFilhoEm: number; // instante do último filho (para espaçar)
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function personalidadeAleatoria(rng: () => number): Personalidade {
  // Média de dois sorteios = traços mais concentrados no meio (mais realista)
  const traco = () => clamp01((rng() + rng()) / 2);
  return {
    coragem: traco(), sociavel: traco(), trabalhador: traco(),
    curioso: traco(), gentil: traco(),
  };
}

/** Filho herda os traços dos pais, com uma variaçãozinha (mutação) */
export function herdarPersonalidade(pai: Personalidade, mae: Personalidade, rng: () => number): Personalidade {
  const mistura = (a: number, b: number) =>
    clamp01((a + b) / 2 + (rng() - 0.5) * 0.24);
  return {
    coragem: mistura(pai.coragem, mae.coragem),
    sociavel: mistura(pai.sociavel, mae.sociavel),
    trabalhador: mistura(pai.trabalhador, mae.trabalhador),
    curioso: mistura(pai.curioso, mae.curioso),
    gentil: mistura(pai.gentil, mae.gentil),
  };
}

export interface OpcoesPessoa {
  idade?: number;
  sexo?: Sexo;
  sobrenome?: string;
  personalidade?: Personalidade;
  inteligencia?: number;
  fe?: number;
  paiId?: number;
  maeId?: number;
}

export function criarPessoa(
  id: number, x: number, z: number, agora: number,
  rng: () => number, opcoes: OpcoesPessoa = {},
): Pessoa {
  const sexo = opcoes.sexo ?? (rng() < 0.5 ? 'F' : 'M');
  return {
    id,
    nome: sortear(sexo === 'F' ? NOMES_FEMININOS : NOMES_MASCULINOS, rng),
    sobrenome: opcoes.sobrenome ?? sortear(SOBRENOMES, rng),
    sexo,
    idade: opcoes.idade ?? 18 + rng() * 22,
    x, z,
    angulo: rng() * Math.PI * 2,
    andando: false,
    personalidade: opcoes.personalidade ?? personalidadeAleatoria(rng),
    necessidades: {
      fome: 65 + rng() * 30, sono: 70 + rng() * 30,
      seguranca: 85 + rng() * 15, amizade: 55 + rng() * 35,
    },
    profissao: 'nenhuma',
    habilidade: 5 + rng() * 20,
    inteligencia: opcoes.inteligencia ?? 30 + rng() * 45,
    fe: opcoes.fe ?? 25 + rng() * 60,
    saude: 88 + rng() * 12,
    riqueza: Math.floor(rng() * 20),
    comida: 1,
    madeira: 0,
    pedra: 0, ferro: 0, petroleo: 0, uranio: 0,
    doenca: 0,
    fertilidadeAte: -10,
    ultimoEventoDivino: -10,
    larX: x, larZ: z,
    casaId: 0,
    parceiroId: 0,
    paiId: opcoes.paiId ?? 0,
    maeId: opcoes.maeId ?? 0,
    gestacao: 0,
    paiDoBebeId: 0,
    relacoes: {},
    memoria: [],
    objetivo: null,
    relacaoDeus: 0,
    historicoConversa: [],
    religiaoId: 0,
    ateu: false,
    comunidadeId: 0,
    cargo: '',
    rota: [],
    emBarco: false,
    aprovacaoGoverno: 55,
    acao: 'parado',
    fase: 'fazendo',
    alvoX: x, alvoZ: z,
    alvoId: 0,
    tempoAcao: 0,
    proxDecisao: agora + rng() * 0.02,
    tempoIndo: 0,
    travadoX: 0, travadoZ: 0, travadoTempo: 0,
    perigo: 0,
    ultimoFilhoEm: -10,
  };
}

/** Descrição curta da personalidade para a ficha ("corajoso, sociável…") */
export function descreverPersonalidade(p: Pessoa): string {
  const f = p.sexo === 'F';
  const tracos: [number, string][] = [
    [p.personalidade.coragem, f ? 'corajosa' : 'corajoso'],
    [1 - p.personalidade.coragem, f ? 'medrosa' : 'medroso'],
    [p.personalidade.sociavel, 'sociável'],
    [1 - p.personalidade.sociavel, f ? 'tímida' : 'tímido'],
    [p.personalidade.trabalhador, f ? 'trabalhadora' : 'trabalhador'],
    [1 - p.personalidade.trabalhador, f ? 'preguiçosa' : 'preguiçoso'],
    [p.personalidade.curioso, f ? 'curiosa' : 'curioso'],
    [p.personalidade.gentil, 'gentil'],
  ];
  tracos.sort((a, b) => b[0] - a[0]);
  const escolhidos = tracos.filter(([v]) => v > 0.62).slice(0, 3).map(([, nome]) => nome);
  return escolhidos.length ? escolhidos.join(', ') : (f ? 'equilibrada' : 'equilibrado');
}
