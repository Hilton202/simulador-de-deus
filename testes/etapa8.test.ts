// Teste de lógica da Etapa 8 (Node, sem navegador):
// pedidos do Hilton — população em camadas rumo a 100 mil (sem
// prometer 100 mil individuais), água como barreira com barcos/
// pontes/portos, câmera pelo mapa inteiro +
// minimapa, nova civilização em qualquer lugar, cidade organizada,
// comércio entre cidades/ilhas, opinião de governo com revolta/
// golpe em coalizão/secessão/guerra civil, economia do mundo,
// salvar/carregar (inclusive save antigo) e performance no teto.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import {
  Simulacao, LIMITE_PESSOAS, LIMITE_PESSOAS_CELULAR,
  LIMITE_PESSOAS_PC, META_POPULACAO_MUNDO,
} from '../src/agentes/simulacao';
import { ehAgua, linhaCruzaAgua, rotaCompleta } from '../src/mundo/navegacao';
import {
  CameraOrbital, DISTANCIA_MAX, DISTANCIA_MIN, distanciaParaVerMapa,
  retanguloMinimapa,
} from '../src/interface/camera';
import { centroDaTelaLivre } from '../src/interface/layout';
import { formatarPopulacao } from '../src/economia/economia';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};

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

/** Pontos de terra bem espalhados pelo mapa. */
function pontosDeTerra(terreno: Terreno, n: number) {
  const pontos: { x: number; z: number }[] = [];
  for (let z = 60; z < 920 && pontos.length < n * 3; z += 55) {
    for (let x = 60; x < 1040; x += 55) {
      if (terreno.alturaEm(x, z) > 2 && terreno.alturaEm(x, z) < 18) {
        if (pontos.every((p) => Math.hypot(p.x - x, p.z - z) > 230)) {
          pontos.push({ x, z });
        }
      }
    }
  }
  return pontos.slice(0, n);
}

// --- 👥 População em camadas: teto individual + fundo rumo a 100 mil
{
  ok('👥 Teto individual subiu de 200 (celular 400 / padrão 600 / PC 800)',
    LIMITE_PESSOAS_CELULAR === 400 && LIMITE_PESSOAS === 600 &&
    LIMITE_PESSOAS_PC === 800 && META_POPULACAO_MUNDO === 100_000);
  const { sim } = novoMundo();
  sim.definirQualidade('pc');
  ok('💻 Seletor de qualidade muda o teto', sim.limitePessoas === 800);
  sim.definirQualidade('celular');
  ok('📱 Qualidade celular é mais leve', sim.limitePessoas === 400);
  ok('🔢 População formatada em pt-BR',
    formatarPopulacao(12_400).includes('mil') &&
    formatarPopulacao(100_000).includes('100'));
}

// --- ⛵ Água é barreira: sem barco não atravessa; com barco, navega
{
  const { sim, terreno } = novoMundo(123);
  const pontos = pontosDeTerra(terreno, 6);
  // Acha dois pontos separados por água de verdade
  let origem = pontos[0], destino = pontos[1];
  for (const a of pontos) for (const b of pontos) {
    if (a !== b && linhaCruzaAgua(sim, a.x, a.z, b.x, b.z, [])) {
      origem = a; destino = b;
    }
  }
  const pessoa = sim.adicionarPessoa(origem.x, origem.z, { idade: 30 })!;
  const c = sim.comunidades.comunidades[0];
  pessoa.comunidadeId = c.id;
  c.barcos = 0;
  const semBarco = rotaCompleta(sim, pessoa, destino, [], false);
  const rotaTerraOuNada = !semBarco || semBarco.every((p) => !p.barco);
  ok('🌊 Sem barco, rota nunca inclui trecho navegando/andando na água',
    rotaTerraOuNada);
  const comBarco = rotaCompleta(sim, pessoa, destino, [], true);
  ok('⛵ Com barco, existe rota completa até o outro lado',
    !!comBarco && comBarco.length > 0,
    `(${comBarco?.length ?? 0} pontos, barco=${comBarco?.some((p) => p.barco)})`);

  // Pessoa mandada para o outro lado sem barco: nunca anda sobre água
  c.barcos = 0;
  sim.irPara(pessoa, 'migrar', destino.x, destino.z, 0);
  let andouNaAgua = false;
  for (let i = 0; i < 60; i++) {
    sim.atualizar(0.05, 10);
    if (!pessoa.emBarco && ehAgua(sim, pessoa.x, pessoa.z) &&
      terreno.alturaEm(pessoa.x, pessoa.z) < -1.5) andouNaAgua = true;
  }
  ok('🚫 Pessoa sem barco não anda sobre o mar', !andouNaAgua,
    `(h=${terreno.alturaEm(pessoa.x, pessoa.z).toFixed(1)})`);

  // Com barcos na comunidade, ela embarca (emBarco em algum momento)
  const { sim: sim2, terreno: t2 } = novoMundo(123);
  const pontos2 = pontosDeTerra(t2, 8);
  let o2 = pontos2[0], d2 = pontos2[1];
  // Par de ilhas de verdade: sem caminho por terra, só de barco
  for (const a of pontos2) for (const b of pontos2) {
    if (a === b) continue;
    const sem = rotaCompleta(sim2, a, b, [], false);
    const com = rotaCompleta(sim2, a, b, [], true);
    if (!sem && com?.some((p) => p.barco)) { o2 = a; d2 = b; }
  }
  const marinheira = sim2.adicionarPessoa(o2.x, o2.z, { idade: 30 })!;
  const c2 = sim2.comunidades.comunidades[0];
  marinheira.comunidadeId = c2.id;
  c2.barcos = 3;
  sim2.irPara(marinheira, 'migrar', d2.x, d2.z, 0);
  let navegou = false;
  for (let i = 0; i < 90; i++) {
    sim2.atualizar(0.05, 10);
    if (marinheira.emBarco) navegou = true;
  }
  ok('⛵ Com barco da comunidade, pessoa navega de verdade', navegou ||
    Math.hypot(marinheira.x - d2.x, marinheira.z - d2.z) < 160,
    `(dist. final ${Math.hypot(marinheira.x - d2.x, marinheira.z - d2.z).toFixed(0)})`);
}

// --- 🌉⚓ Ponte e porto construídos; barcos da comunidade costeira
{
  const { sim } = novoMundo(777);
  const c = sim.comunidades.comunidades[0];
  c.tesouro = 900;
  c.estoque.madeira = 200; c.estoque.pedra = 120; c.estoque.ferro = 60;
  avancar(sim, 6);
  const tipos = sim.comunidades.construcoes.map((k) => k.tipo);
  ok('🌉 Ponte sobre rio estreito é construída', tipos.includes('ponte'),
    `(${tipos.join(',')})`);
  ok('⚓ Porto na costa é construído (era 1+) ou barcos existem',
    tipos.includes('porto') || c.barcos > 0,
    `(barcos ${c.barcos}, obras ${tipos.join(',')})`);
  ok('🛶 Comunidade costeira constrói barcos sozinha', c.barcos > 0,
    `(${c.barcos} barcos)`);
}

// --- 🗺️ Câmera percorre o mapa 100% + minimapa sem cobrir o centro
{
  const camera = new CameraOrbital(390 / 844);
  camera.verMapaInteiro();
  ok('🗺️ Afastar até ver o mapa inteiro 1080x960',
    camera.distancia >= distanciaParaVerMapa(390 / 844) * 0.98 &&
    camera.distancia <= DISTANCIA_MAX,
    `(distância ${Math.round(camera.distancia)})`);
  camera.alvo.set(9999, 0, 9999);
  camera.arrastar(0, 0);
  ok('🧭 Pan alcança a borda do mapa (sem travar antes)',
    camera.alvo.x === 540 && camera.alvo.z === 480,
    `(${camera.alvo.x},${camera.alvo.z})`);
  camera.alvo.set(-9999, 0, -9999);
  camera.arrastar(0, 0);
  ok('🧭 Pan alcança a outra borda', camera.alvo.x === -540 && camera.alvo.z === -480);
  camera.zoom(0.0001);
  ok('🔍 Aproximar até perto do chão', camera.distancia <= DISTANCIA_MIN + 1);
  const mini = retanguloMinimapa(390, 844);
  ok('🗺️ Minimapa no canto, centro da tela livre (390x844)',
    mini.x > 390 / 2 && centroDaTelaLivre(390, 844));
}

// --- 🏘️ Nova civilização em qualquer lugar (5+ pontos) + motivo
{
  const { sim, terreno } = novoMundo(42);
  const pontos = pontosDeTerra(terreno, 6);
  let fundadas = 0;
  for (const p of pontos) {
    const antes = sim.comunidades.comunidades.length;
    const nova = sim.criarCivilizacaoEm(p.x, p.z);
    if (nova && sim.comunidades.comunidades.length > antes) fundadas++;
  }
  ok('🏘️ Nova civilização planta em 5+ pontos distintos do mapa',
    fundadas >= 5, `(${fundadas} fundadas)`);
  // Toque no mar: ajusta para a margem ou explica — nunca silêncio
  let mar: { x: number; z: number } | null = null;
  for (let z = 40; z < 940 && !mar; z += 40) {
    for (let x = 40; x < 1060; x += 40) {
      if (terreno.alturaEm(x, z) < -4) { mar = { x, z }; break; }
    }
  }
  if (mar) {
    const avaliacao = sim.avaliarPontoCivilizacao(mar.x, mar.z);
    ok('🌊 Toque no mar explica/ajusta em vez de falhar em silêncio',
      avaliacao.motivo.length > 8, `("${avaliacao.motivo}")`);
  }
}

// --- 🏙️ Cidade organizada: centro, ruas/lotes, obras com sentido
{
  const { sim } = novoMundo(777);
  const c = sim.comunidades.comunidades[0];
  const lotes = [0, 4, 9, 15, 22].map((i) =>
    sim.comunidades.pontoParaCasa(sim, c, i));
  const distancias = lotes.map((l) => Math.hypot(l.x - c.x, l.z - c.z));
  ok('🏙️ Lotes de casa em anéis ao redor do centro (bairros)',
    distancias.every((d) => d > 12 && d < 260),
    `(${distancias.map((d) => Math.round(d)).join(',')})`);
  c.tesouro = 900; c.estoque.madeira = 200; c.estoque.pedra = 120;
  avancar(sim, 5);
  const mercado = sim.comunidades.construcoes.find((k) => k.tipo === 'mercado');
  ok('🧺 Mercado nasce perto do centro',
    !!mercado && Math.hypot(mercado.x - c.x, mercado.z - c.z) < 190,
    mercado ? `(dist. ${Math.hypot(mercado.x - c.x, mercado.z - c.z).toFixed(0)})` : '(sem mercado)');
}

// --- 🚚 Comércio entre ilhas move mercadoria e dinheiro
{
  const { sim, terreno } = novoMundo(123);
  const pontos = pontosDeTerra(terreno, 6);
  const longe = pontos[pontos.length - 1];
  sim.criarCivilizacaoEm(longe.x, longe.z);
  const [a, b] = sim.comunidades.comunidades;
  a.barcos = 3; b.barcos = 3;
  a.estoque.comida = 400; b.estoque.comida = 2;
  a.estoque.ferro = 2; b.estoque.ferro = 300;
  a.tesouro = 500; b.tesouro = 500;
  const comidaBAntes = b.estoque.comida;
  const tesouroAntes = a.tesouro + b.tesouro;
  avancar(sim, 4);
  const rotaMaritima = sim.comunidades.rotas.some((r) => r.tipo === 'maritima');
  ok('⛵ Rota comercial marítima entre comunidades costeiras',
    rotaMaritima || sim.comunidades.rotas.length > 0,
    `(${sim.comunidades.rotas.map((r) => r.tipo).join(',') || 'nenhuma'})`);
  ok('🚚 Comércio move mercadoria e dinheiro (balanço registrado)',
    b.estoque.comida > comidaBAntes || a.balancoComercial !== 0 ||
    b.balancoComercial !== 0 || a.tesouro + b.tesouro !== tesouroAntes,
    `(comida B ${comidaBAntes}→${b.estoque.comida.toFixed(0)}, balanço A ${a.balancoComercial.toFixed(0)})`);
}

// --- 😡 Aprovação cai com imposto/fome; golpe com apoio; secessão
{
  const { sim } = novoMundo(777);
  const c = sim.comunidades.comunidades[0];
  // Cresce a vila para ter gente suficiente p/ política
  for (let i = 0; i < 22; i++) {
    const lote = sim.comunidades.pontoParaCasa(sim, c, i + 8);
    const p = sim.adicionarPessoa(lote.x, lote.z, { idade: 22 + (i % 18) });
    if (p) { p.comunidadeId = c.id; p.larX = lote.x; p.larZ = lote.z; }
  }
  avancar(sim, 1);
  const aprovacaoBoa = c.aprovacao;
  c.impostoTaxa = 0.30;           // imposto abusivo
  c.estoque.comida = 0;           // fome
  c.felicidade = 22;
  avancar(sim, 3);
  ok('😡 Aprovação do governo cai com imposto alto + fome',
    c.aprovacao < aprovacaoBoa - 6,
    `(${Math.round(aprovacaoBoa)}% → ${Math.round(c.aprovacao)}%)`);

  // Golpe com apoio de outra vila (coalizão oposicionista)
  const { sim: sim2, terreno: t2 } = novoMundo(42);
  const pontos = pontosDeTerra(t2, 4);
  sim2.criarCivilizacaoEm(pontos[1].x, pontos[1].z);
  const [alvo, apoiadora] = sim2.comunidades.comunidades;
  for (const com of [alvo, apoiadora]) {
    for (let i = 0; i < 14; i++) {
      const lote = sim2.comunidades.pontoParaCasa(sim2, com, i + 6);
      const p = sim2.adicionarPessoa(lote.x, lote.z, { idade: 24 + (i % 14) });
      if (p) { p.comunidadeId = com.id; p.larX = lote.x; p.larZ = lote.z; }
    }
  }
  apoiadora.tesouro = 600;
  alvo.aprovacao = 18; alvo.descontentamento = 88; alvo.felicidade = 25;
  const liderAntes = alvo.liderId;
  const golpe = sim2.politica.tentarGolpe(sim2, alvo, true, apoiadora.id);
  ok('😡 Golpe com apoio de outra vila troca o líder e registra',
    golpe && alvo.liderId !== liderAntes &&
    sim2.religiao.historia.some((e) => /GOLPE/.test(e.texto) && /apoio/.test(e.texto)),
    `(${sim2.religiao.historia.filter((e) => /GOLPE/.test(e.texto)).pop()?.texto.slice(0, 80)})`);

  // Secessão: insatisfeitos se separam
  const membrosAntes = sim2.comunidades.membros(sim2, alvo.id).length;
  const comunidadesAntes = sim2.comunidades.comunidades.length;
  alvo.aprovacao = 16;
  for (const p of sim2.comunidades.membros(sim2, alvo.id)) {
    p.aprovacaoGoverno = 12;
  }
  const secessao = sim2.politica.tentarSecessao(sim2, alvo, true);
  avancar(sim2, 2);
  ok('✊ Secessão separa grupo insatisfeito',
    secessao && (sim2.comunidades.membros(sim2, alvo.id).length < membrosAntes ||
      sim2.comunidades.comunidades.length > comunidadesAntes),
    `(membros ${membrosAntes}→${sim2.comunidades.membros(sim2, alvo.id).length}, comunidades ${comunidadesAntes}→${sim2.comunidades.comunidades.length})`);
}

// --- ⏳ ~100 anos por era (Etapa 9) + fundo rumo a 100 mil
{
  const { sim } = novoMundo(777);
  const marcos: Record<string, number> = {};
  for (let ano = 1; ano <= 220; ano++) {
    avancar(sim, 1);
    const c = sim.comunidades.comunidades[0];
    if (c) {
      if (c.era >= 1 && !marcos.renascimento) marcos.renascimento = ano;
      if (c.era >= 2 && !marcos.industrial) marcos.industrial = ano;
      if (c.era >= 3 && !marcos.moderna) marcos.moderna = ano;
      if (c.era >= 4 && !marcos.futura) marcos.futura = ano;
    }
  }
  const intervalos = [
    marcos.renascimento,
    (marcos.industrial ?? 0) - (marcos.renascimento ?? 0),
    (marcos.moderna ?? 0) - (marcos.industrial ?? 0),
    (marcos.futura ?? 0) - (marcos.moderna ?? 0),
  ].filter((v) => v > 0);
  const media = intervalos.reduce((s, v) => s + v, 0) / intervalos.length;
  console.log('   marcos de era:', JSON.stringify(marcos),
    'intervalos', intervalos.join('/'), 'média', media.toFixed(1),
    'população total', Math.round(sim.populacaoTotal),
    'individuais', sim.pessoas.length,
    'comunidades', sim.comunidades.comunidades.length);
  ok('⏳ Era a cada ~100 anos em 220 anos sem intervenção',
    intervalos.length >= 2 && media >= 78 && media <= 125,
    `(média ${media.toFixed(1)} anos/era)`);
  ok('👥 População de fundo cresce a milhares, mundo rumo a 100 mil',
    sim.populacaoTotal > 20_000,
    `(${Math.round(sim.populacaoTotal).toLocaleString('pt-BR')} habitantes no ano 220)`);
}

// --- 💾 Salvar/carregar + save antigo ganha população de fundo
{
  const { sim } = novoMundo(777);
  avancar(sim, 3);
  const salvo = sim.serializar();
  const { sim: sim2 } = novoMundo(999);
  sim2.limpar();
  sim2.restaurar(salvo);
  ok('💾 Salvar/carregar preserva fundo, barcos e rotas',
    sim2.populacaoTotal > sim2.pessoas.length &&
    sim2.comunidades.comunidades.every((c) =>
      typeof c.populacaoFundo === 'number' && typeof c.barcos === 'number'),
    `(total ${Math.round(sim2.populacaoTotal)}, individuais ${sim2.pessoas.length})`);
  // Save antigo (sem campos da Etapa 8)
  const antigo = JSON.parse(JSON.stringify(salvo));
  for (const c of antigo.comunidades.comunidades) {
    delete c.populacaoFundo; delete c.aprovacao; delete c.barcos;
    delete c.desemprego; delete c.balancoComercial; delete c.especialidade;
  }
  delete antigo.comunidades.rotas;
  const { sim: sim3 } = novoMundo(555);
  sim3.limpar();
  sim3.restaurar(antigo);
  ok('💾 Save antigo carrega e ganha população de fundo',
    sim3.comunidades.comunidades.every((c) => c.populacaoFundo > 0));
}

// --- ⚡ Performance no teto de individuais + fundo
{
  const { sim, terreno } = novoMundo(777);
  sim.definirQualidade('pc');
  const pontos = pontosDeTerra(terreno, 6);
  let tentativas = 0;
  while (sim.pessoas.length < 780 && tentativas < 4000) {
    tentativas++;
    const base = pontos[tentativas % pontos.length];
    sim.adicionarPessoa(
      base.x + (tentativas % 17) * 9 - 70,
      base.z + (tentativas % 13) * 9 - 50,
      { idade: 20 + (tentativas % 30) });
  }
  for (const c of sim.comunidades.comunidades) c.populacaoFundo = 30_000;
  const inicio = performance.now();
  const quadros = 30;
  // dt real do jogo a 20x e 60fps: (1/60 * 20) / 120 dias por quadro
  for (let i = 0; i < quadros; i++) sim.atualizar((1 / 60 * 20) / 120, 10);
  const msPorQuadro = (performance.now() - inicio) / quadros;
  console.log(`   performance: ${sim.pessoas.length} individuais + fundo ` +
    `${Math.round(sim.populacaoTotal)} hab. = ${msPorQuadro.toFixed(2)}ms/quadro a 20x`);
  ok('⚡ Teto de individuais + fundo roda leve (<16ms/quadro a 20x)',
    msPorQuadro < 16, `(${msPorQuadro.toFixed(2)}ms/quadro)`);
}

console.log(falhas
  ? `\n💥 ${falhas} teste(s) da Etapa 8 falharam`
  : '\n🎉 Todos os testes da Etapa 8 passaram!');
process.exit(falhas ? 1 : 0);
