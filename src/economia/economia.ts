// ============================================================
// ECONOMIA + POPULAÇÃO DE FUNDO — Etapa 8.
// O Hilton pediu "tira o limite de 200 e deixa 100k". A verdade
// técnica: 100 mil personagens individuais (nome, ficha,
// família, conversa) não roda em celular nenhum — nem em PC
// comum. Jogos de simulação resolvem com POPULAÇÃO EM CAMADAS:
//   • Individuais completos: até 400 (celular) / 600 / 800 (PC)
//     — são os personagens com nome que o deus acompanha.
//   • População de FUNDO por comunidade: milhares a dezenas de
//     milhares de habitantes estatísticos, que nascem, morrem,
//     migram, trabalham, pagam imposto e comem pelas mesmas
//     regras (comida, moradia, era, guerra, praga). É ela que
//     leva o mundo rumo aos 100 mil habitantes.
// Este módulo guarda as contas puras disso tudo + a economia
// mundial (preços, salários, desemprego, aprovação do governo).
// ============================================================

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Quantos habitantes uma comunidade sustenta em cada era. */
export const CAPACIDADE_POR_ERA = [3_500, 7_000, 14_000, 32_000, 70_000];

/** Produção de comida por habitante de fundo (antes do consumo). */
export function producaoComidaPorHabitante(era: number, especialidade: string): number {
  const base = 0.00155 * (1 + era * 0.38);
  return especialidade === 'comida' ? base * 1.45 : base;
}

/** Consumo de comida por habitante de fundo. */
export const CONSUMO_COMIDA_POR_HABITANTE = 0.00118;

export interface EntradaCrescimento {
  populacaoFundo: number;
  era: number;
  /** 0..1 — comida disponível por habitante (estoque + produção) */
  comidaPorHabitante: number;
  felicidade: number;        // 0..100
  descontentamento: number;  // 0..100
  emGuerra: boolean;
  doencaNaVila: number;      // fração de individuais doentes 0..1
  radiacaoPerto: boolean;
  fertilidadeDivina: boolean;
  /** População do mundo inteiro (freio global depois dos 100 mil) */
  populacaoMundo?: number;
}

/**
 * Taxa anual de crescimento da população de fundo (pode ser
 * negativa: fome, guerra e praga matam de verdade).
 * Saudável: ~2,5–3,5% ao ano — cidade dobra em ~25 anos.
 */
export function taxaCrescimentoFundo(e: EntradaCrescimento): number {
  const capacidade = CAPACIDADE_POR_ERA[e.era] ?? 3_500;
  const lotacao = clamp(1 - e.populacaoFundo / capacidade, -0.4, 1);
  let taxa = 0.031 * lotacao;
  // Comida manda: fartura acelera, escassez mata
  if (e.comidaPorHabitante > 0.55) taxa += 0.006;
  else if (e.comidaPorHabitante < 0.16) taxa -= 0.035;
  else if (e.comidaPorHabitante < 0.30) taxa -= 0.012;
  taxa += (e.felicidade - 55) * 0.00016;
  taxa -= e.descontentamento * 0.00010;
  if (e.emGuerra) taxa -= 0.028;
  taxa -= e.doencaNaVila * 0.09;
  if (e.radiacaoPerto) taxa -= 0.02;
  if (e.fertilidadeDivina) taxa += 0.02;
  // Freio global (Etapa 9): passar de 100 mil é a meta, mas o
  // mundo não vira 600 mil em três séculos — terra/comida mandam.
  const mundo = e.populacaoMundo ?? 0;
  if (taxa > 0 && mundo > 90_000) {
    taxa *= clamp(1 - (mundo - 90_000) / 90_000, 0.04, 1);
  }
  return clamp(taxa, -0.09, 0.055);
}

/** Empregos que a comunidade oferece (obras + comércio + campo). */
export function empregosDaComunidade(
  populacaoFundo: number, era: number, obras: number, rotasComerciais: number,
): number {
  const fatorEra = [0.52, 0.56, 0.62, 0.66, 0.68][era] ?? 0.52;
  return populacaoFundo * fatorEra * 0.82 + obras * 90 + rotasComerciais * 160;
}

/** Desemprego 0..1: eras industriais sem obra geram desempregado. */
export function desempregoDaComunidade(
  populacaoFundo: number, era: number, obras: number, rotasComerciais: number,
): number {
  const forcaTrabalho = Math.max(1, populacaoFundo * 0.5);
  const empregos = empregosDaComunidade(populacaoFundo, era, obras, rotasComerciais);
  return clamp(1 - empregos / forcaTrabalho, 0, 0.85);
}

/** Salário anual típico (ouro) conforme era e desemprego. */
export function salarioDaEra(era: number, desemprego: number): number {
  return (6 + era * 7) * (1 - desemprego * 0.55);
}

export interface EntradaAprovacao {
  felicidade: number;
  impostoTaxa: number;       // 0..0.3
  desemprego: number;        // 0..1
  desigualdade: number;      // 0..1
  comidaPorHabitante: number;
  emGuerra: boolean;
  proposta: string;
  precoComida: number;
  precoBaseComida: number;
}

/**
 * Aprovação do governo 0..100: o povo julga a gestão por
 * imposto, fome, desemprego, guerra, desigualdade e preço da
 * comida. Aprovação baixa demais = revolta, golpe, secessão.
 */
export function aprovacaoAlvo(e: EntradaAprovacao): number {
  let nota = 58 + (e.felicidade - 55) * 0.45;
  nota -= Math.max(0, e.impostoTaxa - 0.08) * 320;
  nota -= e.desemprego * 34;
  nota -= e.desigualdade * 22;
  if (e.comidaPorHabitante < 0.16) nota -= 26;
  else if (e.comidaPorHabitante < 0.30) nota -= 11;
  if (e.emGuerra) nota -= 13;
  if (e.precoComida > e.precoBaseComida * 1.9) nota -= 12; // crise de preços
  if (e.proposta === 'menos impostos' && e.impostoTaxa <= 0.055) nota += 6;
  if (e.proposta === 'comida para todos' && e.comidaPorHabitante > 0.5) nota += 6;
  return clamp(nota, 0, 100);
}

/**
 * Preço LOCAL de um recurso: o preço mundial mexe com a
 * escassez local — é isso que faz o comércio entre cidades
 * valer a pena (comprar onde sobra, vender onde falta).
 */
export function precoLocal(
  precoMundial: number, estoqueLocal: number, populacaoTotal: number,
): number {
  const porHabitante = estoqueLocal / Math.max(40, populacaoTotal);
  return precoMundial * clamp(1.55 / (0.30 + porHabitante * 6), 0.42, 3.2);
}

/** Formata população grande do jeito brasileiro: 12,4 mil / 1,2 mi. */
export function formatarPopulacao(n: number): string {
  const v = Math.round(n);
  if (v < 1000) return String(v);
  if (v < 1_000_000) {
    const mil = v / 1000;
    return `${mil.toFixed(mil < 10 ? 1 : 0).replace('.', ',')} mil`;
  }
  return `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi`;
}
