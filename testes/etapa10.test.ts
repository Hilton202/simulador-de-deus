// Teste de lógica da Etapa 10 (Node, sem navegador):
// pedido do Hilton — minimapa ARRASTÁVEL para qualquer lugar
// da tela (ele cobria os botões de velocidade). Arrasto move e
// clampa nas bordas/safe-area, toque curto no mapa ainda voa,
// posição persiste, recolhido também arrasta, dá para voltar
// ao padrão e nenhum layout corta o painel.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  SEGUNDOS_POR_ANO, VELOCIDADES, VELOCIDADE_MAXIMA,
  normalizarVelocidade, segundosReaisPorAno,
} from '../src/mundo/calendario';
import { Tempo } from '../src/mundo/tempo';
import {
  LIMIAR_ARRASTO_PX, MARGEM_MINIMAPA, arrastarMinimapa, ehArrasto,
  posicaoMinimapaPx, posicaoPadraoMinimapa, restaurarPosicaoMinimapa,
  retanguloMinimapaArrastavel, serializarPosicaoMinimapa,
} from '../src/interface/minimapa-arrastavel';
import {
  devePedirGirarCelular, ehPaisagemCelular, retangulosTopo,
  type Retangulo,
} from '../src/interface/layout';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};
const sobrepoe = (a: Retangulo, b: Retangulo) =>
  a.x < b.x + b.largura && b.x < a.x + a.largura &&
  a.y < b.y + b.altura && b.y < a.y + a.altura;
const dentroDaTela = (r: Retangulo, largura: number, altura: number) =>
  r.x >= 0 && r.y >= 0 && r.x + r.largura <= largura && r.y + r.altura <= altura;

// Tamanhos reais do painel (canvas + alça + botões), por layout
const PAINEL_PC = { largura: 156, altura: 212 };       // 148 + padding; alça+132+botões
const PAINEL_PAISAGEM = { largura: 110, altura: 172 }; // 104 + padding
const PAINEL_RECOLHIDO = { largura: 92, altura: 84 };  // alça + botão 🗺️

// --- 🖐️ Toque x arrasto: o limiar separa voar de mover
{
  ok('🖐️ toque curto (3px) NÃO é arrasto — voa a câmera', !ehArrasto(3, 2));
  ok('🖐️ movimento no limiar ainda é toque', !ehArrasto(LIMIAR_ARRASTO_PX, 0));
  ok('🖐️ arrasto de verdade (40px) move o painel', ehArrasto(40, 10));
  ok('🖐️ arrasto diagonal pequeno mas além do limiar move', ehArrasto(7, 7));
}

// --- 🗺️ Arrasto move para onde ele deixar (PC 1280x800)
{
  const inicio = { x: 1280 - 8 - PAINEL_PC.largura, y: 72 }; // canto padrão
  const pos = arrastarMinimapa(inicio, -500, 300, 1280, 800, PAINEL_PC.largura, PAINEL_PC.altura);
  const px = posicaoMinimapaPx(pos, 1280, 800, PAINEL_PC.largura, PAINEL_PC.altura);
  ok('🗺️ arrastar -500/+300 move o painel junto',
    Math.abs(px.x - (inicio.x - 500)) < 1 && Math.abs(px.y - (inicio.y + 300)) < 1,
    `(${Math.round(px.x)},${Math.round(px.y)})`);
  ok('🗺️ posição guardada em fração da tela (0..1)',
    pos.fx > 0 && pos.fx < 1 && pos.fy > 0 && pos.fy < 1);
}

// --- 🧱 Clamp: nunca sai da tela, em nenhum canto
{
  const cantos: [number, number][] = [
    [-5000, -5000], [5000, -5000], [-5000, 5000], [5000, 5000], [0, -5000], [5000, 0],
  ];
  for (const [dx, dy] of cantos) {
    const pos = arrastarMinimapa({ x: 400, y: 300 }, dx, dy, 844, 390,
      PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
    const r = retanguloMinimapaArrastavel(pos, 844, 390,
      PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
    ok(`🧱 arrasto (${dx},${dy}) no celular deitado fica na tela`,
      dentroDaTela(r, 844, 390), `(${Math.round(r.x)},${Math.round(r.y)})`);
  }
  const pos = arrastarMinimapa({ x: 100, y: 100 }, -5000, -5000, 1280, 800,
    PAINEL_PC.largura, PAINEL_PC.altura);
  const px = posicaoMinimapaPx(pos, 1280, 800, PAINEL_PC.largura, PAINEL_PC.altura);
  ok('🧱 encosta na margem mínima, não some',
    px.x === MARGEM_MINIMAPA && px.y === MARGEM_MINIMAPA);
}

// --- 📱 Safe-area: notch empurra o limite do clamp
{
  const safe = { topo: 0, direita: 47, baixo: 21, esquerda: 47 }; // iPhone deitado
  const pos = arrastarMinimapa({ x: 400, y: 150 }, 5000, 5000, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura, safe);
  const r = retanguloMinimapaArrastavel(pos, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura, safe);
  ok('📱 clamp respeita safe-area direita/baixo (notch)',
    r.x + r.largura <= 844 - 47 - MARGEM_MINIMAPA &&
    r.y + r.altura <= 390 - 21 - MARGEM_MINIMAPA,
    `(direita ${Math.round(r.x + r.largura)}, baixo ${Math.round(r.y + r.altura)})`);
  const pos2 = arrastarMinimapa({ x: 400, y: 150 }, -5000, -5000, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura, safe);
  const r2 = retanguloMinimapaArrastavel(pos2, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura, safe);
  ok('📱 clamp respeita safe-area esquerda', r2.x >= 47 + MARGEM_MINIMAPA);
}

// --- 💾 Posição persiste (serializar/restaurar) e lixo volta ao padrão
{
  const pos = { fx: 0.123, fy: 0.456 };
  const volta = restaurarPosicaoMinimapa(
    JSON.parse(JSON.stringify(serializarPosicaoMinimapa(pos))));
  ok('💾 posição salva e restaurada igual',
    !!volta && Math.abs(volta.fx - pos.fx) < 1e-9 && Math.abs(volta.fy - pos.fy) < 1e-9);
  ok('💾 save antigo sem posição → null (padrão)', restaurarPosicaoMinimapa(undefined) === null);
  ok('💾 lixo no save → null (padrão)',
    restaurarPosicaoMinimapa({ fx: 'oi', fy: null }) === null &&
    restaurarPosicaoMinimapa({ fx: NaN, fy: 0.5 }) === null &&
    restaurarPosicaoMinimapa({ fx: 99, fy: 0.5 }) === null &&
    restaurarPosicaoMinimapa('texto') === null);
  // Virar o celular: a fração sobrevive e o clamp mantém na tela
  const deitado = retanguloMinimapaArrastavel(pos, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
  const emPe = retanguloMinimapaArrastavel(pos, 390, 844,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
  ok('💾 mesma posição cabe deitado e em pé (fração + clamp)',
    dentroDaTela(deitado, 844, 390) && dentroDaTela(emPe, 390, 844));
}

// --- 🏠 Posição padrão de cada layout (voltar ao padrão)
{
  const pc = posicaoPadraoMinimapa(1280, 800, PAINEL_PC.largura, PAINEL_PC.altura);
  const rPc = retanguloMinimapaArrastavel(pc, 1280, 800, PAINEL_PC.largura, PAINEL_PC.altura);
  ok('🏠 padrão PC: canto superior direito abaixo do topo',
    rPc.x === 1280 - 8 - PAINEL_PC.largura && rPc.y === 72);
  const paisagem = posicaoPadraoMinimapa(844, 390, PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
  const rPais = retanguloMinimapaArrastavel(paisagem, 844, 390,
    PAINEL_PAISAGEM.largura, PAINEL_PAISAGEM.altura);
  ok('🏠 padrão celular deitado: esquerda abaixo do topo',
    ehPaisagemCelular(844, 390) && rPais.x === 8 && rPais.y === 60);
  const estreita = posicaoPadraoMinimapa(760, 900, PAINEL_PC.largura, PAINEL_PC.altura);
  const rEst = retanguloMinimapaArrastavel(estreita, 760, 900, PAINEL_PC.largura, PAINEL_PC.altura);
  ok('🏠 padrão tela estreita: direita abaixo das duas linhas do topo',
    rEst.x === 760 - 8 - PAINEL_PC.largura && rEst.y === 116);
  // O problema da foto: no padrão, o minimapa NÃO cobre as velocidades
  const topo = retangulosTopo(760, 900);
  ok('🏠 padrão não cobre relógio/velocidades (foto do Hilton)',
    !sobrepoe(rEst, topo.relogio) && !sobrepoe(rEst, topo.populacao));
}

// --- 🗺️ Recolhido também arrasta (ícone pequeno)
{
  const pos = arrastarMinimapa({ x: 700, y: 60 }, -600, 200, 844, 390,
    PAINEL_RECOLHIDO.largura, PAINEL_RECOLHIDO.altura);
  const r = retanguloMinimapaArrastavel(pos, 844, 390,
    PAINEL_RECOLHIDO.largura, PAINEL_RECOLHIDO.altura);
  ok('🗺️ ícone recolhido arrasta e fica na tela',
    dentroDaTela(r, 844, 390) && Math.abs(r.x - 100) < 1 && Math.abs(r.y - 260) < 1,
    `(${Math.round(r.x)},${Math.round(r.y)})`);
}

// --- 📐 Nenhum layout corta o painel, mesmo arrastado ao extremo
{
  const telas: [string, number, number, { largura: number; altura: number }][] = [
    ['celular deitado 844x390', 844, 390, PAINEL_PAISAGEM],
    ['celular em pé 390x844 (aviso de virar)', 390, 844, PAINEL_PC],
    ['tablet ~760x900', 760, 900, PAINEL_PC],
    ['desktop 1280x800', 1280, 800, PAINEL_PC],
  ];
  for (const [nome, largura, altura, painel] of telas) {
    const extremos = [[-9999, -9999], [9999, 9999], [9999, -9999], [-9999, 9999]];
    const tudoDentro = extremos.every(([dx, dy]) => {
      const pos = arrastarMinimapa({ x: largura / 2, y: altura / 2 }, dx, dy,
        largura, altura, painel.largura, painel.altura);
      return dentroDaTela(
        retanguloMinimapaArrastavel(pos, largura, altura, painel.largura, painel.altura),
        largura, altura);
    });
    ok(`📐 ${nome}: painel nunca cortado`, tudoDentro);
  }
  ok('📱 retrato de celular continua pedindo para virar',
    devePedirGirarCelular(390, 844, true) && !devePedirGirarCelular(844, 390, true));
}

// --- 🔌 Fiação no HTML/main/UI (o arrasto existe de verdade)
{
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/interface/ui.ts', import.meta.url), 'utf8');
  ok('🔌 alça "⠿ Mapa" existe no HTML', html.includes('id="minimapa-alca"'));
  ok('🔌 painel com touch-action:none (arrasto não rola a página)',
    /#minimapa-caixa \{[^}]*touch-action: none/.test(html));
  ok('🔌 arrasto usa Pointer Events com captura (mouse + dedo)',
    main.includes('setPointerCapture') && main.includes('pointermove') &&
    main.includes('pointercancel'));
  ok('🔌 toque curto no mapa ainda voa (voarPara no fim do gesto)',
    main.includes("gesto.origem === 'mapa'") && main.includes('voarPara(fx * 1080'));
  ok('🔌 posição salva nas preferências (localStorage)',
    main.includes('CHAVE_PREFERENCIAS_UI') && main.includes('salvarPosicaoMinimapa()'));
  ok('🔌 🌍 Mundo tem "Recolocar minimapa"',
    ui.includes('btn-minimapa') && ui.includes('Recolocar minimapa') &&
    main.includes('aoRecolocarMinimapa'));
  ok('🔌 arrasto não dispara ferramenta do mundo (stopPropagation)',
    main.includes('evento.stopPropagation()') && main.includes('iniciarGestoMinimapa'));
}

// --- ⏩ Velocidades ⏸/1x/3x/5x (máxima 5x, pedido do Hilton)
{
  ok('⏩ lista oficial é pausa, 1x, 3x e 5x',
    VELOCIDADES.join(',') === '0,1,3,5' && VELOCIDADE_MAXIMA === 5);
  ok('⏩ save antigo 20x/50x/100x volta para 5x sem quebrar',
    normalizarVelocidade(20) === 5 && normalizarVelocidade(50) === 5 &&
    normalizarVelocidade(100) === 5);
  ok('⏩ velocidade fora da lista vai para a mais próxima válida',
    normalizarVelocidade(2) === 1 || normalizarVelocidade(2) === 3);
  ok('⏩ 4x vira 3x ou 5x; 0,4 vira pausa ou 1x; lixo vira 1x',
    [3, 5].includes(normalizarVelocidade(4)) &&
    [0, 1].includes(normalizarVelocidade(0.4)) &&
    normalizarVelocidade(NaN) === 1 && normalizarVelocidade('5') === 1 &&
    normalizarVelocidade(undefined) === 1);
  const tempo = new Tempo(new THREE.Scene());
  tempo.velocidade = 100; // save antigo
  ok('⏩ motor de tempo limita a 5x mesmo recebendo 100', tempo.velocidade === 5);
  tempo.velocidade = 3;
  ok('⏩ 3x é aceito como está', tempo.velocidade === 3);
  tempo.velocidade = 0;
  const antes = tempo.anosDecorridos;
  tempo.avancar(60);
  ok('⏸️ pausa não avança o calendário', tempo.anosDecorridos === antes);
  // Ritmo para acompanhar a história (documentado no README)
  ok('⏩ 1x = 1 ano em 2 minutos (assistir o dia a dia)',
    SEGUNDOS_POR_ANO === 120 && segundosReaisPorAno(1) === 120);
  ok('⏩ 3x = 1 ano em 40s; 5x = 1 ano em 24s',
    segundosReaisPorAno(3) === 40 && segundosReaisPorAno(5) === 24);
  ok('⏩ era (~100 anos) a 5x ≈ 40 min; geração (~25 anos) ≈ 10 min',
    Math.abs(100 * segundosReaisPorAno(5) / 60 - 40) < 1 &&
    Math.abs(25 * segundosReaisPorAno(5) / 60 - 10) < 1);
  const ui = readFileSync(new URL('../src/interface/ui.ts', import.meta.url), 'utf8');
  ok('⏩ interface só tem ⏸/1x/3x/5x (sem 20x/50x/100x)',
    ui.includes('data-vel="0"') && ui.includes('data-vel="1"') &&
    ui.includes('data-vel="3"') && ui.includes('data-vel="5"') &&
    !ui.includes('data-vel="20"') && !ui.includes('data-vel="50"') &&
    !ui.includes('data-vel="100"'));
  ok('⏩ ajuda explica o ritmo novo',
    ui.includes('1x, 3x e 5x') && ui.includes('24 segundos'));
}

console.log(falhas === 0 ? '\n🎉 Etapa 10: todos os testes passaram!'
  : `\n💥 Etapa 10: ${falhas} teste(s) falharam`);
process.exit(falhas === 0 ? 0 : 1);
