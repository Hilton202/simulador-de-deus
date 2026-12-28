// ============================================================
// INTERFACE / MINIMAPA ARRASTÁVEL — Etapa 10.
// Pedido do Hilton (com foto): o minimapa aberto ficava no
// canto superior direito COBRINDO os botões de velocidade
// (5x/20x/50x/100x escondidos atrás dele). A solução que ele
// pediu: "me de a opção de arrasta o icone do mapa para
// qualquer lugar ja resolve todos os problemas".
//
// Este módulo é a lógica pura (sem DOM), testável no Node:
// - posição salva em FRAÇÃO da tela (0..1), para sobreviver a
//   virar o celular / mudar o tamanho da janela;
// - clamp nas bordas respeitando a safe-area (notch);
// - distinguir TOQUE (voa a câmera) de ARRASTO (move o painel)
//   por distância percorrida;
// - voltar à posição padrão de cada layout.
// O desenho/eventos ficam no main.ts.
// ============================================================
import { ehPaisagemCelular, type Retangulo } from './layout';

/** Posição do canto superior esquerdo do painel, em fração da tela. */
export interface PosicaoMinimapa { fx: number; fy: number }

/** Distância (px) que separa um toque de um arrasto. */
export const LIMIAR_ARRASTO_PX = 8;

/** Chave das preferências de interface no localStorage. */
export const CHAVE_PREFERENCIAS_UI = 'simulador-deus-ui-v1';

/** Margem mínima até a borda da tela (além da safe-area). */
export const MARGEM_MINIMAPA = 4;

/** Safe-area (notch/barra) em px, por lado. */
export interface SafeArea { topo: number; direita: number; baixo: number; esquerda: number }
export const SEM_SAFE_AREA: SafeArea = { topo: 0, direita: 0, baixo: 0, esquerda: 0 };

/**
 * Posição padrão do minimapa em cada layout (a mesma de antes
 * da Etapa 10): paisagem de celular = esquerda abaixo do topo;
 * tela larga = canto superior direito abaixo do topo; telas
 * estreitas empilhadas = direita abaixo das duas linhas do topo.
 */
export function posicaoPadraoMinimapa(
  larguraTela: number, alturaTela: number,
  larguraPainel: number, alturaPainel: number,
): PosicaoMinimapa {
  let x: number, y: number;
  if (ehPaisagemCelular(larguraTela, alturaTela)) {
    x = 8; y = 60;
  } else if (larguraTela > 820) {
    x = larguraTela - 8 - larguraPainel; y = 72;
  } else {
    x = larguraTela - 8 - larguraPainel; y = 116;
  }
  return { fx: x / larguraTela, fy: y / alturaTela };
}

/**
 * Converte a posição em fração para px já com clamp: o painel
 * nunca sai da tela nem entra na safe-area, em nenhum layout.
 * Se o painel for maior que a área útil, encosta no canto.
 */
export function posicaoMinimapaPx(
  pos: PosicaoMinimapa,
  larguraTela: number, alturaTela: number,
  larguraPainel: number, alturaPainel: number,
  safe: SafeArea = SEM_SAFE_AREA,
): { x: number; y: number } {
  const minX = MARGEM_MINIMAPA + safe.esquerda;
  const minY = MARGEM_MINIMAPA + safe.topo;
  const maxX = Math.max(minX, larguraTela - MARGEM_MINIMAPA - safe.direita - larguraPainel);
  const maxY = Math.max(minY, alturaTela - MARGEM_MINIMAPA - safe.baixo - alturaPainel);
  return {
    x: Math.min(maxX, Math.max(minX, pos.fx * larguraTela)),
    y: Math.min(maxY, Math.max(minY, pos.fy * alturaTela)),
  };
}

/** Retângulo do minimapa já clampado (para testes de layout). */
export function retanguloMinimapaArrastavel(
  pos: PosicaoMinimapa,
  larguraTela: number, alturaTela: number,
  larguraPainel: number, alturaPainel: number,
  safe: SafeArea = SEM_SAFE_AREA,
): Retangulo {
  const { x, y } = posicaoMinimapaPx(pos, larguraTela, alturaTela, larguraPainel, alturaPainel, safe);
  return { x, y, largura: larguraPainel, altura: alturaPainel };
}

/** O gesto já virou arrasto? (senão ainda é toque) */
export function ehArrasto(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > LIMIAR_ARRASTO_PX;
}

/**
 * Nova posição (fração) depois de arrastar dx/dy px a partir da
 * posição inicial em px — já clampada nas bordas/safe-area.
 */
export function arrastarMinimapa(
  inicioPx: { x: number; y: number }, dx: number, dy: number,
  larguraTela: number, alturaTela: number,
  larguraPainel: number, alturaPainel: number,
  safe: SafeArea = SEM_SAFE_AREA,
): PosicaoMinimapa {
  const alvo = {
    fx: (inicioPx.x + dx) / larguraTela,
    fy: (inicioPx.y + dy) / alturaTela,
  };
  const px = posicaoMinimapaPx(alvo, larguraTela, alturaTela, larguraPainel, alturaPainel, safe);
  return { fx: px.x / larguraTela, fy: px.y / alturaTela };
}

/** Serializa a posição para guardar nas preferências. */
export function serializarPosicaoMinimapa(pos: PosicaoMinimapa): { fx: number; fy: number } {
  return { fx: pos.fx, fy: pos.fy };
}

/**
 * Lê a posição salva com segurança: qualquer lixo (save antigo,
 * número fora do intervalo, NaN) volta null = usar o padrão.
 */
export function restaurarPosicaoMinimapa(dados: unknown): PosicaoMinimapa | null {
  if (!dados || typeof dados !== 'object') return null;
  const { fx, fy } = dados as { fx?: unknown; fy?: unknown };
  if (typeof fx !== 'number' || typeof fy !== 'number') return null;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  if (fx < -0.5 || fx > 1.5 || fy < -0.5 || fy > 1.5) return null;
  return { fx, fy };
}
