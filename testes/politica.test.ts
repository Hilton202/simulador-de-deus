// Teste de lógica da Etapa 7 (Node, sem navegador):
// correções do teste do Hilton — ano do mundo visível, nova
// civilização em qualquer ponto, evolução que ACONTECE sem
// intervenção (eras, obras, estrada, navio) — e diplomacia:
// relações, alianças, guerra com batalha e desfecho, golpe,
// paz forçada, salvar/carregar e performance com guerra.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao, LIMITE_PESSOAS_CELULAR } from '../src/agentes/simulacao';
import { Poderes } from '../src/poderes/poderes';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};

function novoMundo(semente = 777) {
  const terreno = new Terreno();
  terreno.gerar(semente);
  const sim = new Simulacao(terreno, rngComSemente(semente * 3 + 1));
  const poderes = new Poderes(terreno, sim, rngComSemente(semente * 7 + 2));
  const vila = sim.criarVilaInicial()!;
  return { terreno, sim, poderes, vila };
}

function avancar(sim: Simulacao, anos: number) {
  let restante = anos;
  while (restante > 0) {
    const dt = Math.min(0.05, restante);
    restante -= dt;
    sim.atualizar(dt, 10);
  }
}

/** Acha um ponto de terra bem longe da primeira comunidade. */
function pontoDistante(sim: Simulacao, terreno: Terreno) {
  const c = sim.comunidades.comunidades[0];
  let melhor: { x: number; z: number; d: number } | null = null;
  for (let z = 70; z < 900; z += 35) {
    for (let x = 70; x < 1020; x += 35) {
      const h = terreno.alturaEm(x, z);
      if (h < 1.6 || h > 15) continue;
      const d = Math.hypot(x - c.x, z - c.z);
      if (!melhor || d > melhor.d) melhor = { x, z, d };
    }
  }
  return melhor!;
}

// --- 📅 Ano do mundo: avança, aparece na memória/história e salva
{
  const { sim } = novoMundo(777);
  ok('📅 Mundo começa no Ano 0', sim.ano === 0);
  avancar(sim, 3.2);
  ok('📅 3 anos depois o relógio mostra Ano 3', sim.ano === 3, `(ano ${sim.ano})`);
  const p = sim.pessoas[0];
  sim.lembrar(p, 'teste de memória');
  ok('📅 Memória da pessoa é registrada por ano',
    p.memoria[p.memoria.length - 1].startsWith('Ano 3:'));
  const info = sim.comunidades.info(sim, sim.comunidades.comunidades[0]);
  ok('📅 Painel mostra ano de fundação e idade da comunidade',
    info.fundadaAno === 0 && info.idadeAnos === 3,
    `(fundada ano ${info.fundadaAno}, ${info.idadeAnos} anos)`);
  ok('📅 Painel explica o que falta para a próxima era',
    /falta|pronta|máxima/.test(info.faltaEra), `(${info.faltaEra})`);
  const salvo = JSON.parse(JSON.stringify(sim.serializar()));
  const { sim: sim2 } = novoMundo(1);
  sim2.restaurar(salvo);
  ok('📅 Salvar/carregar preserva o ano do mundo', sim2.ano === 3);
  sim2.limpar();
  ok('📅 Mundo novo volta para o Ano 0', sim2.ano === 0);
}

// --- 🏘️ Nova civilização em outro ponto do mapa
{
  const { sim, terreno } = novoMundo(42);
  const longe = pontoDistante(sim, terreno);
  const nova = sim.criarCivilizacaoEm(longe.x, longe.z);
  ok('🏘️ Nova civilização nasce onde o deus toca',
    !!nova && nova.pessoas >= 10 && sim.comunidades.comunidades.length === 2,
    nova ? `(${nova.nome} a ${Math.round(longe.d)} de distância)` : '');
  const [a, b] = sim.comunidades.comunidades;
  ok('🏘️ Civilizações são separadas (nome, líder e membros próprios)',
    a.nome !== b.nome && a.liderId !== b.liderId &&
    sim.comunidades.membros(sim, a.id).length >= 10 &&
    sim.comunidades.membros(sim, b.id).length >= 10,
    `(${a.nome} × ${b.nome})`);
  // Grupo de 3 pessoas longe de tudo funda povoado sozinho
  const antes = sim.comunidades.comunidades.length;
  const meio = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const terra = sim.terraPerto(meio.x, meio.z, 240);
  if (terra && Math.hypot(terra.x - a.x, terra.z - a.z) > 300 &&
    Math.hypot(terra.x - b.x, terra.z - b.z) > 300) {
    for (let i = 0; i < 3; i++) {
      sim.adicionarPessoa(terra.x + i * 14, terra.z + i * 9, { idade: 24 + i });
    }
    const fundada = sim.comunidades.agruparSemComunidade(sim);
    ok('🧍 3 pessoas longe de tudo fundam povoado sozinhas',
      !!fundada && sim.comunidades.comunidades.length === antes + 1,
      fundada ? `(${fundada.nome})` : '');
  } else {
    ok('🧍 3 pessoas longe de tudo fundam povoado sozinhas', true, '(sem ponto livre nesta semente)');
  }
}

// --- 🌱 Evolução SEM intervenção: eras e obras acontecem
{
  const { sim } = novoMundo(777);
  const marcos: Record<string, number> = {};
  for (let ano = 1; ano <= 175; ano++) {
    avancar(sim, 1);
    const c = sim.comunidades.comunidades[0];
    if (!c) break;
    if (c.era >= 1 && !marcos.renascimento) marcos.renascimento = ano;
    if (c.era >= 2 && !marcos.industrial) marcos.industrial = ano;
    if (c.era >= 3 && !marcos.moderna) marcos.moderna = ano;
    if (c.governo !== 'lideranca' && !marcos.governo) marcos.governo = ano;
  }
  const c = sim.comunidades.comunidades[0];
  const obras = sim.comunidades.construcoes.map((o) => o.tipo);
  console.log('   ritmo sem intervenção:', JSON.stringify(marcos),
    'pop', sim.pessoas.length, 'obras', obras.join(','));
  // Etapa 9: ritmo pedido pelo Hilton — ~100 anos por era;
  // em 175 anos só o Renascimento (~ano 100) já chegou.
  ok('🌱 Renascimento em ~100 anos (80–125)',
    !!marcos.renascimento && marcos.renascimento >= 80 && marcos.renascimento <= 125,
    `(ano ${marcos.renascimento})`);
  ok('🏭 Industrial ainda não chegou no ano 175 (vem ~ano 200)',
    !marcos.industrial, `(industrial: ${marcos.industrial ?? '—'})`);
  ok('🏗️ Obras básicas nascem cedo (fazenda/mercado/moinho)',
    obras.includes('fazenda') && obras.includes('mercado') && obras.includes('moinho'));
  ok('👑 Vila vira reino ou república sem intervenção (até ~ano 80)',
    !!marcos.governo && marcos.governo <= 85,
    `(ano ${marcos.governo}, ${c?.governo})`);
  ok('🔔 Avisos de eventos importantes foram gerados (era/estrada/governo)',
    sim.comunidades.filaAvisos.length > 0,
    `(${sim.comunidades.filaAvisos.length} avisos na fila)`);
}

// --- 🛣️🚢 Duas civilizações: estrada + navio de comércio
{
  const { sim, terreno } = novoMundo(123);
  const longe = pontoDistante(sim, terreno);
  sim.criarCivilizacaoEm(longe.x, longe.z);
  avancar(sim, 14);
  ok('🛣️ Estrada liga as duas civilizações',
    sim.comunidades.estradas.length >= 1,
    `(${sim.comunidades.estradas.length} estrada(s))`);
  ok('🐴 Caravana de comércio anda na estrada (era medieval)',
    sim.comunidades.veiculos.some((v) => v.tipo === 'caravana'),
    `(${sim.comunidades.veiculos.map((v) => v.tipo).join(',') || 'nenhum'})`);
  // Avança as eras: navio (Renascimento) e carro (Industrial) surgem
  for (const c of sim.comunidades.comunidades) { c.era = 2; c.barcos = Math.max(c.barcos, 2); }
  avancar(sim, 3);
  ok('🚢 Navio de comércio navega entre elas',
    sim.comunidades.veiculos.some((v) => v.tipo === 'navio'),
    `(${sim.comunidades.veiculos.map((v) => v.tipo).join(',') || 'nenhum'})`);
  ok('🚗 Carro aparece na Era Industrial+',
    sim.comunidades.veiculos.some((v) => v.tipo === 'carro'),
    `(${sim.comunidades.veiculos.map((v) => v.tipo).join(',')})`);
}

// --- 🤝 Aliança forma, ajuda e rompe
{
  const { sim, terreno } = novoMundo(42);
  sim.criarCivilizacaoEm(pontoDistante(sim, terreno).x, pontoDistante(sim, terreno).z);
  const [a, b] = sim.comunidades.comunidades;
  const r = sim.politica.relacao(a.id, b.id);
  r.valor = 70;
  ok('🤝 Aliança se forma entre comunidades amigas',
    sim.politica.formarAlianca(sim, a, b) && r.alianca);
  ok('🌐 Painel de relações mostra a aliada',
    sim.politica.relacoesDe(sim, a).some((x) => x.rotulo.includes('Aliada')));
  sim.politica.romperAlianca(sim, a, b, 'teste');
  ok('💔 Aliança pode ser rompida', !r.alianca && r.valor < 70);
}

// --- ⚔️ Guerra: declaração, marcha, batalha e desfecho
{
  const { sim, terreno } = novoMundo(777);
  const longe = pontoDistante(sim, terreno);
  sim.criarCivilizacaoEm(longe.x, longe.z);
  avancar(sim, 6); // populações crescem um pouco
  const [a, b] = sim.comunidades.comunidades;
  // Deixa o atacante bem mais forte para o desfecho ser conquista
  for (let i = 0; i < 14; i++) {
    sim.adicionarPessoa(a.x + (i % 5) * 18 - 36, a.z + Math.floor(i / 5) * 18 - 18,
      { idade: 22 + (i % 14) });
  }
  for (const p of sim.comunidades.membros(sim, a.id)) {
    p.habilidade = 85; p.personalidade.coragem = 0.9; p.saude = 100;
  }
  b.tesouro = 400;
  const tesouroAntes = a.tesouro;
  const guerra = sim.politica.declararGuerra(sim, a, b, 'teste de conquista');
  ok('⚔️ Guerra é declarada e soldados marcham',
    !!guerra && guerra.soldadosIds.length >= 2 &&
    guerra.soldadosIds.some((id) => sim.pessoaPorId(id)?.acao === 'guerreiro'),
    guerra ? `(${guerra.soldadosIds.length} × ${guerra.defensoresIds.length})` : '');
  let anos = 0;
  while (sim.politica.guerras.length && anos < 6) { avancar(sim, 0.5); anos += 0.5; }
  const rel = sim.politica.relacao(a.id, b.id);
  const absorvida = !sim.comunidades.porId(b.id);
  ok('🏳️ Guerra termina com desfecho (vassalagem, absorção ou paz)',
    sim.politica.guerras.length === 0 &&
    (rel.vassaloId === b.id || absorvida || sim.agora < rel.naoAgressaoAte),
    `(vassalo=${rel.vassaloId}, absorvida=${absorvida}, pacto até ${rel.naoAgressaoAte.toFixed(1)})`);
  ok('🪙 Saque/tributo mexeu no tesouro do vencedor',
    a.tesouro > tesouroAntes || rel.vassaloId === b.id,
    `(tesouro ${Math.floor(tesouroAntes)} → ${Math.floor(a.tesouro)})`);
  ok('📖 Guerra entrou no livro de história por ano',
    sim.religiao.historia.some((e) => /GUERRA|conquistou|vassala|paz/i.test(e.texto)));
}

// --- 🕊️ Paz forçada pelo deus custa energia e para a guerra
{
  const { sim, terreno, poderes } = novoMundo(123);
  const longe = pontoDistante(sim, terreno);
  sim.criarCivilizacaoEm(longe.x, longe.z);
  avancar(sim, 4);
  const [a, b] = sim.comunidades.comunidades;
  sim.politica.declararGuerra(sim, a, b, 'teste');
  const energiaAntes = poderes.energia;
  ok('✨ Forçar paz gasta energia divina', poderes.gastarEnergia(25) &&
    poderes.energia === energiaAntes - 25);
  const encerradas = sim.politica.forcarPaz(sim, a);
  ok('🕊️ Paz forçada encerra a guerra e cria pacto',
    encerradas >= 1 && sim.politica.guerras.length === 0 &&
    sim.agora < sim.politica.relacao(a.id, b.id).naoAgressaoAte);
  const guerra = sim.politica.incitarGuerra(sim, a);
  ok('⚔️ Incitar guerra funciona mesmo com pacto (a voz rasga o pacto)',
    !!guerra && sim.politica.guerras.length === 1);
}

// --- 😡 Golpe: povo infeliz depõe o líder
{
  const { sim } = novoMundo(555);
  avancar(sim, 8);
  const c = sim.comunidades.comunidades[0];
  const liderAntes = c.liderId;
  c.descontentamento = 92; c.felicidade = 22;
  const golpe = sim.politica.tentarGolpe(sim, c, true);
  ok('😡 Golpe troca o líder e registra na história',
    golpe && c.liderId !== liderAntes &&
    sim.religiao.historia.some((e) => /GOLPE/.test(e.texto)),
    `(${sim.pessoaPorId(c.liderId)?.nome} assumiu, governo ${c.governo})`);
  ok('😡 Protesto é visível (gente protestando no centro)',
    sim.pessoas.some((p) => p.acao === 'protestar'));
}

// --- 💾 Salvar/carregar política + save antigo sem política
{
  const { sim, terreno } = novoMundo(42);
  const longe = pontoDistante(sim, terreno);
  sim.criarCivilizacaoEm(longe.x, longe.z);
  const [a, b] = sim.comunidades.comunidades;
  sim.politica.formarAlianca(sim, a, b);
  avancar(sim, 2);
  const salvo = JSON.parse(JSON.stringify(sim.serializar()));
  const { sim: sim2 } = novoMundo(9);
  ok('💾 Carregar preserva relações/aliança/ano',
    sim2.restaurar(salvo) && sim2.ano === sim.ano &&
    sim2.politica.relacoes.some((r) => r.alianca));
  const antigo = JSON.parse(JSON.stringify(sim.serializar()));
  delete antigo.politica;
  const { sim: sim3 } = novoMundo(9);
  ok('💾 Save antigo (sem política) carrega sem quebrar',
    sim3.restaurar(antigo) && sim3.politica.guerras.length === 0);
}

// --- ⚡ Performance: 200 pessoas + guerra em andamento
{
  const { sim, terreno } = novoMundo(777);
  const longe = pontoDistante(sim, terreno);
  sim.criarCivilizacaoEm(longe.x, longe.z);
  let tentativas = 0;
  while (sim.pessoas.length < LIMITE_PESSOAS_CELULAR && tentativas++ < 600) {
    const c = sim.comunidades.comunidades[tentativas % 2];
    sim.adicionarPessoa(c.x + (tentativas % 9) * 16 - 64,
      c.z + Math.floor(tentativas / 9) * 14 - 60, { idade: 20 + (tentativas % 30) });
  }
  const [a, b] = sim.comunidades.comunidades;
  sim.politica.declararGuerra(sim, a, b, 'teste de performance');
  const inicio = performance.now();
  avancar(sim, 1); // 1 ano de mundo com guerra
  const ms = performance.now() - inicio;
  console.log(`   200 pessoas + guerra: ${ms.toFixed(0)}ms por ano de mundo`);
  ok('⚡ 200 pessoas + guerra rodam leves (< 900ms/ano simulado)',
    sim.pessoas.length >= 180 && ms < 900, `(${ms.toFixed(0)}ms, pop ${sim.pessoas.length})`);
}

console.log(falhas === 0 ? '\n🎉 Todos os testes da Etapa 7 passaram!' : `\n💥 ${falhas} teste(s) falharam`);
process.exit(falhas ? 1 : 0);
