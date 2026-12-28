// ============================================================
// MUNDO / CALENDÁRIO — dias, meses e anos de verdade.
// O mundo novo começa em 1º de janeiro do Ano 0. Um ano do
// calendário tem 360 dias (12 meses de 30) e vale exatamente
// 1 ano de vida das pessoas: idade, eras, memórias e história
// contam por este mesmo relógio.
//
// Velocidades (pedido do Hilton na Etapa 10): pausa, 1x, 3x e
// 5x — a máxima é 5x, para ACOMPANHAR a história, não pular
// séculos. Ritmo recalibrado para isso:
//   1x = assistir o dia a dia: 1 ano em 2 minutos reais
//        (um dia do calendário a cada ~0,33s, data legível);
//   3x = 1 ano em 40 segundos;
//   5x = ver os anos passarem: 1 ano em 24 segundos,
//        uma geração (~25 anos) em ~10 minutos e uma era
//        (~100 anos) em ~40 minutos assistindo.
// ============================================================

export const DIAS_POR_MES = 30;
export const MESES_POR_ANO = 12;
export const DIAS_POR_ANO = DIAS_POR_MES * MESES_POR_ANO; // 360
/** Segundos reais de um ano do calendário na velocidade 1x. */
export const SEGUNDOS_POR_ANO = 120;

/** Velocidades do jogo (0 = pausa). Máxima 5x, pedido do Hilton. */
export const VELOCIDADES = [0, 1, 3, 5] as const;
export const VELOCIDADE_MAXIMA = 5;

/**
 * Traz qualquer velocidade (save antigo com 20x/50x/100x,
 * valor quebrado) para a válida mais próxima: 0, 1, 3 ou 5.
 */
export function normalizarVelocidade(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
  let melhor: number = VELOCIDADES[0];
  for (const candidata of VELOCIDADES) {
    if (Math.abs(candidata - v) < Math.abs(melhor - v)) melhor = candidata;
  }
  return melhor;
}

/** Segundos reais para passar 1 ano do calendário nesta velocidade. */
export function segundosReaisPorAno(velocidade: number): number {
  const v = normalizarVelocidade(velocidade);
  return v === 0 ? Infinity : SEGUNDOS_POR_ANO / v;
}

export const NOMES_MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;

export const NOMES_ESTACOES = ['Primavera 🌸', 'Verão ☀️', 'Outono 🍂', 'Inverno ❄️'] as const;

export interface DataCalendario {
  /** Ano mostrado (mundo novo: 0; save antigo preserva a numeração). */
  ano: number;
  /** 0 = janeiro … 11 = dezembro */
  mes: number;
  nomeMes: string;
  /** 1..30 */
  diaDoMes: number;
  /** 1..360 */
  diaDoAno: number;
  /** 0=primavera … 3=inverno (jan–mar, abr–jun, jul–set, out–dez) */
  estacao: number;
  nomeEstacao: string;
  /** "📅 Ano 0 · 15 de março · Primavera 🌸" */
  texto: string;
}

/**
 * Converte anos decorridos da simulação (0 = nascimento do
 * mundo) na data do calendário. `anoBase` só existe para save
 * antigo: quem estava no "Ano 182" continua no Ano 182.
 */
export function dataDoCalendario(anosDecorridos: number, anoBase = 0): DataCalendario {
  const totalDias = Math.max(0, Math.floor(anosDecorridos * DIAS_POR_ANO));
  const ano = Math.floor(totalDias / DIAS_POR_ANO) + anoBase;
  const diaDoAno = totalDias % DIAS_POR_ANO;
  const mes = Math.floor(diaDoAno / DIAS_POR_MES);
  const diaDoMes = (diaDoAno % DIAS_POR_MES) + 1;
  const estacao = Math.floor(mes / 3) % 4;
  const nomeMes = NOMES_MESES[mes];
  const nomeEstacao = NOMES_ESTACOES[estacao];
  return {
    ano, mes, nomeMes, diaDoMes, diaDoAno: diaDoAno + 1, estacao, nomeEstacao,
    texto: `📅 Ano ${ano} · ${diaDoMes} de ${nomeMes} · ${nomeEstacao}`,
  };
}

/** Estação com fração (transição suave das cores do terreno). */
export function estacaoFracionaria(anosDecorridos: number): number {
  const fracaoAno = ((anosDecorridos % 1) + 1) % 1;
  return (fracaoAno * 4) % 4;
}

/**
 * Data para o topo: nas velocidades do jogo (1x/3x/5x) o dia
 * sempre aparece — é para acompanhar a história de perto.
 */
export function formatarDataTopo(
  anosDecorridos: number, velocidade: number, anoBase = 0,
): string {
  void velocidade; // até 5x a data completa continua legível
  return dataDoCalendario(anosDecorridos, anoBase).texto;
}
