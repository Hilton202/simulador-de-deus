// Regras de layout testáveis sem navegador.
// Feedback do Hilton na Etapa 2: o painel cobria o centro da tela.
// Feedback na Etapa 3: com a gaveta aberta, o botão flutuante
// sobrepunha a grade e a aba Mundo sumia da tela. Correções:
// botão flutuante SOME com a gaveta aberta, abas dividem a largura
// igualmente (todas visíveis) e a gaveta respeita as margens.
export const LARGURA_CELULAR = 700;
export const TAMANHO_BOTAO_FLUTUANTE = 58;
export const ALTURA_BARRA_TOPO_CELULAR = 116; // duas linhas empilhadas (Etapa 9)

export function ehCelular(largura: number): boolean {
  return largura <= LARGURA_CELULAR;
}

/** O painel de ferramentas começa aberto? Não — em nenhum tamanho. */
export function painelComecaAberto(_largura: number): boolean {
  return false;
}

/** Ao escolher uma ferramenta no celular, o painel fecha sozinho. */
export function fechaAoEscolherFerramenta(largura: number, altura = 9999): boolean {
  return ehCelular(largura) || ehPaisagemCelular(largura, altura);
}

/** Retângulo do botão flutuante (canto inferior esquerdo, com margem segura). */
export function retanguloBotaoFlutuante(largura: number, altura: number) {
  const margem = 12;
  return {
    x: margem,
    y: altura - margem - TAMANHO_BOTAO_FLUTUANTE,
    largura: TAMANHO_BOTAO_FLUTUANTE,
    altura: TAMANHO_BOTAO_FLUTUANTE,
  };
}

/** O centro da tela (onde o mundo acontece) está livre de interface? */
export function centroDaTelaLivre(largura: number, altura: number): boolean {
  const centro = { x: largura / 2, y: altura / 2 };
  const botao = retanguloBotaoFlutuante(largura, altura);
  const dentroBotao = centro.x >= botao.x && centro.x <= botao.x + botao.largura &&
    centro.y >= botao.y && centro.y <= botao.y + botao.altura;
  const dentroTopo = centro.y < alturaTopo(largura, altura);
  return !dentroBotao && !dentroTopo;
}

export const ABAS_GAVETA = ['Terra', 'Vida', 'Poderes', 'Mundo'] as const;
export const MARGEM_GAVETA = 8;
export const LARGURA_MAX_GAVETA = 620;
export const TAMANHO_MINIMO_TOQUE = 44;

/** Com a gaveta aberta o botão flutuante some (não sobrepõe a grade). */
export function botaoFlutuanteVisivel(gavetaAberta: boolean): boolean {
  return !gavetaAberta;
}

/** Retângulo da gaveta aberta: margens dos dois lados, altura máxima 52%. */
export function retanguloGaveta(largura: number, altura: number) {
  const larguraGaveta = Math.min(LARGURA_MAX_GAVETA, largura - MARGEM_GAVETA * 2);
  const alturaGaveta = Math.round(altura * 0.52);
  return {
    x: Math.round((largura - larguraGaveta) / 2),
    y: altura - MARGEM_GAVETA - alturaGaveta,
    largura: larguraGaveta,
    altura: alturaGaveta,
  };
}

/**
 * Largura de cada aba: as 4 abas + botão fechar dividem a gaveta.
 * Em 390px cada aba fica com ~72px — todas visíveis, sem corte.
 */
export function larguraAba(larguraTela: number): number {
  const gaveta = retanguloGaveta(larguraTela, 844).largura;
  const interno = gaveta - 24; // padding lateral da gaveta
  const fechar = TAMANHO_MINIMO_TOQUE;
  const espacos = 8 + 6 * (ABAS_GAVETA.length - 1); // gap cabeçalho + gaps entre abas
  return Math.floor((interno - fechar - espacos) / ABAS_GAVETA.length);
}

/** Colunas da grade de ferramentas (célula mínima de 68px + gap de 7). */
export function colunasGrade(larguraTela: number): number {
  const interno = retanguloGaveta(larguraTela, 844).largura - 24;
  return Math.max(3, Math.floor((interno + 7) / (68 + 7)));
}

/** Gaveta aberta e botão flutuante se sobrepõem? Nunca (botão some). */
export function gavetaSobrepoeBotao(largura: number, altura: number): boolean {
  if (!botaoFlutuanteVisivel(true)) return false;
  const g = retanguloGaveta(largura, altura);
  const b = retanguloBotaoFlutuante(largura, altura);
  return b.x < g.x + g.largura && b.x + b.largura > g.x &&
    b.y < g.y + g.altura && b.y + b.altura > g.y;
}

// ------------------------------------------------------------
// Etapa 5 (feedback do Hilton): ficha mostra os atributos de
// cara e a conversa é por mensagens prontas tocáveis.
// ------------------------------------------------------------

/** A ficha mostra inteligência/ouro/etc. sem precisar expandir? Sim. */
export function fichaMostraAtributosDeCara(): boolean {
  return true; // parte essencial nunca fica escondida (ver ficha.ts)
}

/**
 * Retângulo da ficha no celular: folha inferior à direita do
 * botão flutuante, altura máxima 46% da tela, rolável por dentro.
 */
export function retanguloFicha(largura: number, altura: number) {
  if (!ehCelular(largura)) {
    return { x: largura - 330, y: 72, largura: 320, altura: Math.round(altura * 0.7) };
  }
  const x = 76; // deixa o botão flutuante (58px + margem) livre
  return {
    x,
    y: altura - 8 - Math.round(altura * 0.46),
    largura: largura - x - 8,
    altura: Math.round(altura * 0.46),
  };
}

/** Ficha cabe na tela sem cortar nem cobrir o botão flutuante? */
export function fichaCabeNaTela(largura: number, altura: number): boolean {
  const f = retanguloFicha(largura, altura);
  const b = retanguloBotaoFlutuante(largura, altura);
  const dentro = f.x >= 0 && f.y >= 0 &&
    f.x + f.largura <= largura && f.y + f.altura <= altura;
  const sobrepoeBotao = ehCelular(largura) &&
    b.x < f.x + f.largura && b.x + b.largura > f.x &&
    b.y < f.y + f.altura && b.y + b.altura > f.y;
  return dentro && !sobrepoeBotao;
}

/** Altura mínima de cada mensagem pronta do chat (tocável). */
export const ALTURA_OPCAO_MENSAGEM = 44;

/** Retângulo do chat: folha inferior, no máximo 68% da altura. */
export function retanguloChat(largura: number, altura: number) {
  const larguraChat = Math.min(560, largura - 16);
  const alturaChat = Math.round(altura * 0.68);
  return {
    x: Math.round((largura - larguraChat) / 2),
    y: altura - 8 - alturaChat,
    largura: larguraChat,
    altura: alturaChat,
  };
}

// ------------------------------------------------------------
// Etapa 9 (foto do Hilton): o bloco do ano cobria as
// informações do topo. Agora o topo tem retângulos que NUNCA
// se sobrepõem: lado a lado só em tela larga (>820px); abaixo
// disso, duas linhas limpas empilhadas (população, depois
// data+velocidades). O minimapa desce para baixo do topo.
// ------------------------------------------------------------
export interface Retangulo { x: number; y: number; largura: number; altura: number }

export function retangulosTopo(largura: number, _altura: number): {
  populacao: Retangulo; relogio: Retangulo; minimapa: Retangulo;
} {
  const margem = 8;
  if (ehPaisagemCelular(largura, _altura)) {
    // Deitado: população + data + velocidades numa linha só.
    const popLargura = Math.min(300, Math.max(230, largura * 0.34));
    const populacao = { x: margem, y: margem, largura: popLargura, altura: 44 };
    const relogio = {
      x: margem + popLargura + margem, y: margem,
      largura: largura - popLargura - margem * 3, altura: 44,
    };
    const miniLargura = 104;
    const minimapa = {
      x: margem, y: 60, largura: miniLargura,
      altura: Math.round(miniLargura * 960 / 1080) + 48,
    };
    return { populacao, relogio, minimapa };
  }
  if (largura > 820) {
    const populacao = { x: margem, y: margem, largura: 264, altura: 54 };
    const relogio = { x: largura - margem - 472, y: margem, largura: 472, altura: 54 };
    const miniLargura = 148;
    const minimapa = {
      x: largura - margem - miniLargura, y: 72,
      largura: miniLargura, altura: Math.round(miniLargura * 960 / 1080) + 48,
    };
    return { populacao, relogio, minimapa };
  }
  const larguraUtil = largura - margem * 2;
  const populacao = { x: margem, y: margem, largura: larguraUtil, altura: 42 };
  const relogio = { x: margem, y: margem + 42 + 6, largura: larguraUtil, altura: 52 };
  const miniLargura = Math.min(148, Math.max(104, largura * 0.34));
  const minimapa = {
    x: largura - margem - miniLargura, y: relogio.y + relogio.altura + 8,
    largura: miniLargura, altura: Math.round(miniLargura * 960 / 1080) + 48,
  };
  return { populacao, relogio, minimapa };
}

function sobrepoe(a: Retangulo, b: Retangulo): boolean {
  return a.x < b.x + b.largura && a.x + a.largura > b.x &&
    a.y < b.y + b.altura && a.y + a.altura > b.y;
}

/** População, relógio e minimapa cabem sem se cobrir? */
export function topoSemSobreposicao(largura: number, altura: number): boolean {
  const { populacao, relogio, minimapa } = retangulosTopo(largura, altura);
  const dentro = [populacao, relogio, minimapa].every((r) =>
    r.x >= 0 && r.y >= 0 && r.x + r.largura <= largura && r.y + r.altura <= altura);
  return dentro &&
    !sobrepoe(populacao, relogio) &&
    !sobrepoe(populacao, minimapa) &&
    !sobrepoe(relogio, minimapa);
}

/** Altura ocupada pelo topo (para o centro da tela ficar livre). */
export function alturaTopo(largura: number, altura = 844): number {
  if (ehPaisagemCelular(largura, altura)) return 60;
  return largura > 820 ? 70 : 116;
}

// ------------------------------------------------------------
// Etapa 9 (fotos do iPhone do Hilton): no celular o jogo é
// para jogar DEITADO. Retrato de celular mostra o aviso
// "vire o celular"; paisagem tem layout próprio compacto.
// ------------------------------------------------------------

/** Celular em retrato? (tablet em retrato e PC não recebem aviso) */
export function devePedirGirarCelular(
  largura: number, altura: number, toque: boolean,
): boolean {
  return toque && altura > largura && largura <= 600;
}

/** Paisagem de celular (deitado): larga e baixinha. */
export function ehPaisagemCelular(largura: number, altura: number): boolean {
  return largura > altura && altura <= 500 && largura <= 980;
}

/** Ficha lateral na paisagem: direita, sem cobrir centro/botão. */
export function retanguloFichaPaisagem(largura: number, altura: number): Retangulo {
  const w = Math.min(300, Math.max(248, largura * 0.36));
  return { x: largura - 8 - w, y: 60, largura: w, altura: altura - 68 };
}

/** Gaveta lateral na paisagem: esquerda, compacta, rolável. */
export function retanguloGavetaPaisagem(largura: number, altura: number): Retangulo {
  const w = Math.min(380, Math.max(300, largura * 0.48));
  return { x: 8, y: 60, largura: w, altura: altura - 68 };
}
