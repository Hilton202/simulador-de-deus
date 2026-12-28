// Teste de lógica da Etapa 9 (Node, sem navegador):
// pedidos do Hilton — topo sem sobreposição, calendário de
// verdade começando do Ano 0, mapa todo explorável com
// colonização de outras ilhas, evolução ~100 anos por era e,
// no celular, jogo com a TELA DEITADA (retrato pede para virar;
// paisagem tem layout próprio compacto).
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao } from '../src/agentes/simulacao';
import {
  dataDoCalendario, formatarDataTopo, SEGUNDOS_POR_ANO,
} from '../src/mundo/calendario';
import { Tempo } from '../src/mundo/tempo';
import {
  CameraOrbital, DISTANCIA_MAX, distanciaParaVerMapa, mapaCabeNaTela,
  retanguloMinimapa,
} from '../src/interface/camera';
import {
  retangulosTopo, topoSemSobreposicao, devePedirGirarCelular,
  ehPaisagemCelular, retanguloFichaPaisagem, retanguloGavetaPaisagem,
  retanguloBotaoFlutuante, centroDaTelaLivre, fechaAoEscolherFerramenta,
  type Retangulo,
} from '../src/interface/layout';
import { opacidadeNuvens } from '../src/poderes/efeitos';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};
const sobrepoe = (a: Retangulo, b: Retangulo) =>
  a.x < b.x + b.largura && b.x < a.x + a.largura &&
  a.y < b.y + b.altura && b.y < a.y + a.altura;

function novoMundo(semente = 777) {
  const terreno = new Terreno();
  terreno.gerar(semente);
  const sim = new Simulacao(terreno, rngComSemente(semente * 3 + 1));
  const vila = sim.criarVilaInicial()!;
  return { terreno, sim, vila };
}
function avancar(sim: Simulacao, anos: number) {
  let restante = anos;
  while (restante > 0) {
    const dt = Math.min(0.05, restante);
    restante -= dt;
    sim.atualizar(dt, 10);
  }
}

// --- 📱 Celular deitado: retrato pede para virar, paisagem joga
{
  ok('📱 iPhone em retrato (390x844) pede para virar',
    devePedirGirarCelular(390, 844, true));
  ok('📱 iPhone deitado (844x390) NÃO pede para virar',
    !devePedirGirarCelular(844, 390, true) && ehPaisagemCelular(844, 390));
  ok('🖥️ PC estreito em retrato sem toque não recebe aviso',
    !devePedirGirarCelular(390, 844, false));
  ok('📟 Tablet em retrato (768x1024) não recebe aviso',
    !devePedirGirarCelular(768, 1024, true));
  ok('🖥️ Desktop (1440x900) não recebe aviso nem é paisagem de celular',
    !devePedirGirarCelular(1440, 900, false) && !ehPaisagemCelular(1440, 900));
  ok('🧰 Deitado, escolher ferramenta fecha a gaveta lateral',
    fechaAoEscolherFerramenta(844, 390));
}

// --- 🔝 Topo sem sobreposição em todas as larguras
for (const [l, a, nome] of [
  [390, 844, 'celular retrato'], [760, 1024, 'tablet ~760px'],
  [844, 390, 'celular deitado'], [760, 390, 'deitado estreito'],
  [1440, 900, 'desktop'],
] as const) {
  const t = retangulosTopo(l, a);
  ok(`🔝 Topo sem sobreposição (${nome} ${l}x${a})`,
    topoSemSobreposicao(l, a) && !sobrepoe(t.populacao, t.relogio)
    && !sobrepoe(t.minimapa, t.populacao) && !sobrepoe(t.minimapa, t.relogio)
    && t.relogio.x + t.relogio.largura <= l && t.populacao.x >= 0,
    `(pop ${Math.round(t.populacao.largura)}px, relógio ${Math.round(t.relogio.largura)}px)`);
}
// Deitado: data + 4 velocidades (⏸ 1 3 5 — máxima 5x, Etapa 10) cabem na linha
{
  const t = retangulosTopo(844, 390);
  const botoes = 4 * 38 + 3 * 4;
  ok('⏩ Deitado, todas as velocidades cabem ao lado da data',
    t.relogio.largura >= botoes + 190,
    `(relógio ${Math.round(t.relogio.largura)}px p/ botões ${botoes}px + data)`);
  ok('🔝 Deitado, topo é uma linha só (população e data na mesma altura)',
    t.populacao.y === t.relogio.y && t.populacao.altura === t.relogio.altura);
  const ficha = retanguloFichaPaisagem(844, 390);
  const gaveta = retanguloGavetaPaisagem(844, 390);
  const botao = retanguloBotaoFlutuante(844, 390);
  ok('🧍 Ficha lateral não cobre centro nem botão Ferramentas',
    !sobrepoe(ficha, botao) && ficha.x > 844 / 2 && centroDaTelaLivre(844, 390));
  ok('🧰 Gaveta lateral não cobre a ficha',
    !sobrepoe(gaveta, ficha) && gaveta.x + gaveta.largura < 844 / 2 + 60);
  const mini = retanguloMinimapa(844, 390);
  ok('🗺️ Minimapa pequeno deitado, sem cobrir topo/ficha',
    mini.largura <= 110 && !sobrepoe(mini, ficha)
    && mini.y >= t.populacao.y + t.populacao.altura);
}
// CSS/HTML carregam o aviso, a paisagem e o botão do mapa inteiro
{
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/interface/ui.ts', import.meta.url), 'utf8');
  ok('📱 HTML tem aviso "Vire o celular" animado e safe-area',
    html.includes('aviso-girar') && html.includes('girar-celular')
    && html.includes('safe-area-inset-left')
    && html.includes('orientation: landscape'));
  ok('🗺️ Botão "Ver mapa inteiro" existe; velocidades são ⏸/1x/3x/5x',
    html.includes('Ver mapa inteiro')
    && ui.includes('data-vel="3"') && ui.includes('data-vel="5"')
    && !ui.includes('data-vel="20"') && !ui.includes('data-vel="100"'));
}

// --- 📅 Calendário de verdade, começando do Ano 0
{
  const d0 = dataDoCalendario(0);
  ok('📅 Mundo novo começa em 1º de janeiro do Ano 0',
    d0.ano === 0 && d0.diaDoMes === 1 && d0.nomeMes === 'janeiro'
    && d0.nomeEstacao.includes('Primavera'), `(${d0.texto})`);
  const dMarco = dataDoCalendario(74 / 360);
  ok('📅 15 de março é Primavera',
    dMarco.texto.includes('15 de março') && dMarco.nomeEstacao.includes('Primavera'),
    `(${dMarco.texto})`);
  const dOut = dataDoCalendario(0.8);
  ok('📅 Outubro é Inverno e o ano segue 0',
    dOut.nomeMes === 'outubro' && dOut.nomeEstacao.includes('Inverno') && dOut.ano === 0);
  ok('📅 Um ano depois é Ano 1, mesmo dia/mês',
    dataDoCalendario(1).texto === '📅 Ano 1 · 1 de janeiro · Primavera 🌸');
  ok('⏩ Data completa e legível até a máxima (5x)',
    formatarDataTopo(2.4, 5).includes('Ano 2')
    && formatarDataTopo(2.4, 5).includes(' de ')
    && formatarDataTopo(2.4, 1) === formatarDataTopo(2.4, 5),
    `(${formatarDataTopo(2.4, 5)})`);
  const tempo = new Tempo(new THREE.Scene());
  tempo.velocidade = 1;
  tempo.avancar(SEGUNDOS_POR_ANO);
  ok('📅 A 1x, 120s reais = 1 ano do calendário', tempo.ano === 1);
  tempo.velocidade = 5;
  tempo.avancar(SEGUNDOS_POR_ANO / 5);
  ok('⏩ A 5x (máxima), um ano passa em 24s', tempo.ano === 2);
  tempo.definir(182, 9); // save antigo: "dia 182" era o Ano 182
  ok('💾 Save antigo preserva o ano que o jogador via (182)',
    tempo.ano === 182, `(${tempo.data.texto})`);
}

// --- 🧍 Idade bate com o calendário; salvar/carregar preserva a data
{
  const { sim } = novoMundo(777);
  ok('📅 Simulação nova também começa no Ano 0', sim.ano === 0);
  const pessoa = sim.pessoas.find((p) => p.idade >= 20 && p.idade <= 35)!;
  const idadeAntes = pessoa.idade;
  avancar(sim, 1);
  ok('🧍 1 ano do calendário = 1 ano de idade',
    Math.abs(pessoa.idade - (idadeAntes + 1)) < 0.01 && sim.ano === 1,
    `(${idadeAntes.toFixed(1)} → ${pessoa.idade.toFixed(1)} anos)`);
  avancar(sim, 2.4);
  const salvo = JSON.parse(JSON.stringify(sim.serializar()));
  const { sim: sim2 } = novoMundo(999);
  sim2.restaurar(salvo);
  ok('💾 Salvar/carregar preserva data e estado',
    sim2.ano === sim.ano && Math.abs(sim2.agora - sim.agora) < 1e-9
    && sim2.pessoas.length === sim.pessoas.length,
    `(Ano ${sim2.ano}, ${sim2.pessoas.length} pessoas)`);
  const antigo = JSON.parse(JSON.stringify(sim.serializar()));
  delete antigo.anoBase; // save da Etapa 8 não tinha anoBase
  const { sim: sim3 } = novoMundo(999);
  sim3.restaurar(antigo);
  ok('💾 Save antigo converte sem voltar um ano',
    sim3.ano === Math.floor(sim.agora) + 1, `(Ano ${sim3.ano})`);
}

// --- 🗺️ Mapa todo explorável + nuvens somem na visão de mapa
for (const [l, a] of [[844, 390], [760, 1024], [1440, 900], [390, 844]] as const) {
  const aspecto = l / a;
  const d = distanciaParaVerMapa(aspecto);
  ok(`🗺️ Zoom out enquadra o mapa 1080x960 inteiro (${l}x${a})`,
    d <= DISTANCIA_MAX && mapaCabeNaTela(aspecto, d),
    `(distância ${Math.round(d)} de ${DISTANCIA_MAX})`);
}
{
  const camera = new CameraOrbital(844 / 390);
  camera.verMapaInteiro();
  ok('🗺️ "Ver mapa inteiro" centra e enquadra tudo',
    camera.alvo.x === 0 && camera.alvo.z === 0
    && mapaCabeNaTela(844 / 390, camera.distancia));
  camera.arrastar(-100000, -100000);
  const canto1 = { x: camera.alvo.x, z: camera.alvo.z };
  camera.arrastar(200000, 200000);
  ok('🧭 Pan alcança os cantos opostos do mapa',
    canto1.x !== camera.alvo.x && canto1.z !== camera.alvo.z
    && Math.abs(canto1.x) >= 500 && Math.abs(camera.alvo.x) >= 500,
    `(${Math.round(canto1.x)},${Math.round(canto1.z)} → ${Math.round(camera.alvo.x)},${Math.round(camera.alvo.z)})`);
  ok('☁️ Nuvens quase somem na visão de mapa (não cobrem as ilhas)',
    opacidadeNuvens(3000, 0.5) < 0.05
    && opacidadeNuvens(500, 0.5) > opacidadeNuvens(3000, 0.5) * 4,
    `(perto ${opacidadeNuvens(500, 0.5).toFixed(2)}, mapa ${opacidadeNuvens(3000, 0.5).toFixed(3)})`);
}

// --- ⏳ 450 anos sem intervenção: ~100 anos/era, outra ilha, 100 mil
{
  const { sim, vila } = novoMundo(777);
  const ilhaOrigem = sim.comunidades.identificarIlha(sim, vila.x, vila.z);
  const idOrigem = sim.comunidades.comunidades[0]?.id ?? 0;
  const marcos: Record<number, number> = {};
  let outraIlha = -1; let governo = -1; let barco = -1;
  for (let ano = 1; ano <= 450; ano++) {
    avancar(sim, 1);
    const c = sim.comunidades.porId(idOrigem) ?? sim.comunidades.comunidades[0];
    if (c && marcos[c.era] === undefined && c.era > 0) marcos[c.era] = ano;
    if (governo < 0 && sim.comunidades.comunidades.some((x) => x.governo !== 'lideranca')) governo = ano;
    if (barco < 0 && sim.comunidades.comunidades.some((x) => (x.barcos ?? 0) > 0)) barco = ano;
    if (outraIlha < 0 && sim.comunidades.comunidades.some((x) =>
      sim.comunidades.identificarIlha(sim, x.x, x.z) !== ilhaOrigem)) outraIlha = ano;
  }
  const intervalos = [marcos[1], marcos[2] - marcos[1],
    marcos[3] - marcos[2], marcos[4] - marcos[3]];
  const pop = Math.round(sim.comunidades.populacaoMundo(sim));
  const ilhas = new Set(sim.comunidades.comunidades.map((x) =>
    sim.comunidades.identificarIlha(sim, x.x, x.z)));
  console.log('   450 anos sem intervenção: eras', JSON.stringify(marcos),
    'intervalos', intervalos.join('/'), 'população', pop,
    'comunidades', sim.comunidades.comunidades.length,
    'ilhas ocupadas', ilhas.size, 'governo ano', governo,
    'barco ano', barco, 'outra ilha ano', outraIlha);
  ok('⏳ Cada era leva ~100 anos (intervalos entre 78 e 128)',
    intervalos.every((v) => v >= 78 && v <= 128),
    `(intervalos ${intervalos.join('/')} anos)`);
  ok('⛵ Colonização alcança outra ilha sem intervenção',
    outraIlha > 0 && ilhas.size >= 2, `(ano ${outraIlha}, ${ilhas.size} ilhas)`);
  ok('👑 Governo e barcos acontecem cedo (vida social, não tecnologia)',
    governo > 0 && governo <= 80 && barco > 0 && barco <= 30,
    `(governo ano ${governo}, barco ano ${barco})`);
  ok('👥 População passa de 100 mil sem explodir',
    pop > 100_000 && pop < 320_000, `(${pop.toLocaleString('pt-BR')} habitantes)`);
}

// --- ⚡ Performance: quadros a 5x (máxima) no mundo povoado
{
  const { sim } = novoMundo(777);
  avancar(sim, 30);
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) sim.atualizar((5 / 60) / SEGUNDOS_POR_ANO, 10);
  const ms = Date.now() - t0;
  ok('⚡ 60 quadros a 5x rodam sem travar', ms < 3000,
    `(${ms}ms p/ 1s de jogo a 5x, ${sim.pessoas.length} individuais)`);
}

console.log(falhas === 0 ? '\n🎉 Etapa 9: todos os testes passaram!'
  : `\n💥 ${falhas} teste(s) falharam`);
process.exit(falhas === 0 ? 0 : 1);
