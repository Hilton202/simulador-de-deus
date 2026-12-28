// Teste de lógica da Etapa 6 (Node, sem navegador):
// comunidades autônomas (migração por insatisfação e por ordem
// divina), vila → cidade → reino (herdeiro) ou república
// (eleição), eras tecnológicas aceleradas por recursos,
// economia (preços, impostos, comércio, obras, estradas e
// veículos), bomba nuclear + radiação, painel de comunidades,
// salvar/carregar e performance com 200 pessoas.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao } from '../src/agentes/simulacao';
import { Poderes } from '../src/poderes/poderes';
import { interpretar } from '../src/conversa/intencoes';
import { responderLocal } from '../src/conversa/conversa';
import { TODAS_OPCOES } from '../src/conversa/opcoes';
import { ATRIBUTOS_ESSENCIAIS_FICHA } from '../src/interface/ficha';
import {
  TAMANHO_MINIMO_TOQUE, centroDaTelaLivre, retanguloChat,
} from '../src/interface/layout';
import { ERAS } from '../src/comunidades/comunidades';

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

function avancar(sim: Simulacao, dias: number) {
  let restante = dias;
  while (restante > 0) {
    const dt = Math.min(0.05, restante);
    restante -= dt;
    sim.atualizar(dt, 10);
  }
}

/** Coloca gente nova ao redor do centro até a comunidade ter N membros. */
function povoar(sim: Simulacao, alvo: number) {
  const c = sim.comunidades.comunidades[0];
  let tentativas = 0;
  while (sim.comunidades.membros(sim, c.id).length < alvo && tentativas++ < 260) {
    const angulo = tentativas * 2.4;
    const raio = 30 + (tentativas % 7) * 22;
    sim.adicionarPessoa(c.x + Math.cos(angulo) * raio, c.z + Math.sin(angulo) * raio,
      { idade: 20 + (tentativas % 25) });
  }
  return c;
}

// --- Vila inicial nasce como comunidade com líder e informações
{
  const { sim } = novoMundo(777);
  const c = sim.comunidades.comunidades[0];
  const info = sim.comunidades.info(sim, c);
  ok('🏘️ Vila inicial vira comunidade com nome, líder e membros',
    sim.comunidades.comunidades.length === 1 && info.populacao === 12 &&
    !!info.lider && info.lider.cargo === 'líder' && c.nome.length > 2,
    `(${c.nome}, líder ${info.lider?.nome}, ${info.rotuloNivel})`);
  ok('📋 Painel de comunidades tem os dados reais',
    info.eraNome.includes('Idade Média') && info.progressoEra >= 0 &&
    info.rotuloNivel.includes('Vila') && typeof info.religiaoNome === 'string');
  ok('📋 Ficha mostra a comunidade da pessoa de cara',
    (ATRIBUTOS_ESSENCIAIS_FICHA as readonly string[]).includes('comunidade'));
  const chat = retanguloChat(390, 844);
  const larguraAbaPainel = Math.floor((390 - 16 - 24 - 12) / 3);
  ok('📱 Painel (3 abas) cabe em 390×844, abas tocáveis, centro livre',
    chat.x + chat.largura <= 390 && larguraAbaPainel >= TAMANHO_MINIMO_TOQUE &&
    centroDaTelaLivre(390, 844), `(aba ~${larguraAbaPainel}px)`);
}

// --- Autonomia: povo insatisfeito migra e funda vila nova sozinho
{
  const { sim } = novoMundo(42);
  const c = povoar(sim, 18);
  for (const p of sim.pessoas) {
    p.necessidades.fome = 12;
    p.necessidades.seguranca = 18;
    p.necessidades.amizade = 25;
    p.comida = 5; p.saude = 100;
  }
  sim.comunidades.recalcular(sim, c);
  const migracao = sim.comunidades.avaliarMigracaoAutonoma(sim, true);
  ok('🧭 Grupo insatisfeito decide migrar por conta própria',
    !!migracao && migracao.membrosIds.length >= 3,
    migracao ? `(${migracao.membrosIds.length} pessoas, motivo: ${migracao.motivo})` : '');
  avancar(sim, 1.4);
  const nova = sim.comunidades.comunidades.find((o) => o.id !== c.id);
  ok('🏘️ Migrantes fundaram uma comunidade nova ao chegar',
    !!nova && sim.comunidades.membros(sim, nova.id).length >= 3,
    nova ? `(${nova.nome} com ${sim.comunidades.membros(sim, nova.id).length} habitantes)` : '');
  ok('📖 Migração e fundação entraram no livro de história',
    sim.religiao.historia.some((e) => /fundar|comunidade/i.test(e.texto)));
}

// --- Ordem divina: "Funde uma nova vila" (opção pronta) é obedecida
{
  const { sim, poderes } = novoMundo(123);
  ok('🧭 Opção pronta "Funde uma nova vila" existe e é entendida',
    TODAS_OPCOES.some((o) => /nova vila/i.test(o.texto)) &&
    interpretar('Funde uma nova vila').objetivo === 'fundar-vila');
  const p = sim.pessoas[0];
  p.fe = 94; p.relacaoDeus = 65;
  p.personalidade.coragem = 0.9; p.personalidade.sociavel = 0.85;
  const r = responderLocal(sim, poderes, p, 'Funde uma nova vila', rngComSemente(9));
  ok('🧭 Ordem aceita: pessoa reúne o grupo e parte de verdade',
    r.reacao === 'aceitou' && p.acao === 'migrar' &&
    sim.comunidades.migracoes.length >= 1, `("${r.resposta}")`);
  avancar(sim, 1.4);
  ok('🏘️ Vila fundada por ordem divina existe no mapa',
    sim.comunidades.comunidades.length >= 2,
    `(${sim.comunidades.comunidades.map((c) => c.nome).join(', ')})`);
  const q = sim.pessoas.find((o) => o.comunidadeId !== 0)!;
  const pergunta = responderLocal(sim, poderes, q, 'Como é a sua vila?', rngComSemente(2));
  ok('💬 Pessoa sabe dizer onde mora (comunidade, líder, era)',
    /Moro em/.test(pergunta.resposta), `("${pergunta.resposta}")`);
}

// --- Vila → cidade → REINO com herdeiro e sucessão
{
  const { sim } = novoMundo(555);
  const c = povoar(sim, 34);
  c.era = 1; c.conhecimento = 60;
  c.populacaoFundo = 600; c.fundadaEm = sim.agora - 20; // cidade madura (Etapa 9: governo é vida social, sem esperar era)
  sim.comunidades.recalcular(sim, c);
  ok('🏙️ Vila grande vira cidade', c.nivel === 'cidade',
    `(${sim.comunidades.membros(sim, c.id).length} habitantes)`);
  ok('👑 Cidade madura pode virar governo', sim.comunidades.podeVirarGoverno(sim, c));
  sim.comunidades.instaurarGoverno(sim, c, 'monarquia');
  const rei = sim.pessoaPorId(c.liderId)!;
  ok('👑 Reino instaurado com rei/rainha coroado(a)',
    c.governo === 'monarquia' && (rei.cargo === 'rei' || rei.cargo === 'rainha') &&
    sim.comunidades.rotuloNivel(c).includes('Reino'), `(${rei.nome}, ${rei.cargo})`);
  // Herdeiro: filho adulto do monarca
  const herdeiro = sim.pessoas.find((p) => p.id !== rei.id && p.idade >= 18)!;
  herdeiro.paiId = rei.id;
  sim.comunidades.atualizarHerdeiro(sim, c);
  ok('👑 Herdeiro definido na monarquia', c.herdeiroId === herdeiro.id &&
    herdeiro.cargo === 'herdeiro(a)', `(${herdeiro.nome})`);
  sim.matarPessoa(rei.id, 'Morreu de velhice 🕊️');
  ok('👑 Sucessão: herdeiro assume o trono quando o rei morre',
    c.liderId === herdeiro.id &&
    (herdeiro.cargo === 'rei' || herdeiro.cargo === 'rainha'));
}

// --- REPÚBLICA: eleição com propostas, prefeito e presidente
{
  const { sim } = novoMundo(888);
  const c = povoar(sim, 34);
  c.era = 1; c.conhecimento = 60;
  c.populacaoFundo = 600; c.fundadaEm = sim.agora - 20; // cidade madura (Etapa 9: governo é vida social, sem esperar era)
  sim.comunidades.recalcular(sim, c);
  sim.comunidades.instaurarGoverno(sim, c, 'republica');
  const prefeito = sim.pessoaPorId(c.liderId)!;
  ok('🗳️ República elege prefeito(a) com proposta',
    c.governo === 'republica' && prefeito.cargo === 'prefeito(a)' &&
    c.propostaAtual.length > 2 &&
    sim.religiao.historia.some((e) => /REPÚBLICA|Eleição/.test(e.texto)),
    `(${prefeito.nome}, "${c.propostaAtual}")`);
  c.era = 3;
  const presidente = sim.comunidades.realizarEleicao(sim, c);
  ok('🗳️ República avançada elege presidente',
    presidente?.cargo === 'presidente', `(${presidente?.nome})`);
}

// --- Eras: conhecimento avança; recurso dado pelo deus acelera
{
  const a = novoMundo(2024);
  const b = novoMundo(2024);
  const ca = a.sim.comunidades.comunidades[0];
  const cb = b.sim.comunidades.comunidades[0];
  ca.conhecimento = 754; cb.conhecimento = 754; // limiar do Renascimento: 760 (Etapa 9: ~100 anos/era)
  // No mundo B, o deus deposita ferro e urânio perto da vila
  b.sim.depositarRecurso('ferro', cb.x + 40, cb.z, 30);
  b.sim.depositarRecurso('uranio', cb.x - 40, cb.z, 20);
  a.sim.comunidades.avancarTecnologia(a.sim, ca, 1);
  b.sim.comunidades.avancarTecnologia(b.sim, cb, 1);
  ok('🏭 Recurso dado pelo deus acelera o avanço de era',
    cb.conhecimento > ca.conhecimento && cb.era === 1 && ca.era === 0,
    `(sem recurso: ${ca.conhecimento.toFixed(1)}/${ERAS[ca.era].nome}; ` +
    `com recurso: ${cb.conhecimento.toFixed(1)}/${ERAS[cb.era].nome})`);
  ok('🔬 Profissões novas surgem com a era',
    !a.sim.comunidades.profissoesDaEra(0).includes('cientista') &&
    a.sim.comunidades.profissoesDaEra(3).includes('cientista') &&
    a.sim.comunidades.profissoesDaEra(2).includes('operario'));
}

// --- Economia: impostos, preços por escassez, obras, estrada e comércio
{
  const { sim } = novoMundo(314);
  const c = povoar(sim, 20);
  for (const p of sim.pessoas) p.riqueza = 100;
  c.tesouro = 0;
  const arrecadado = sim.comunidades.cobrarImpostos(sim, c);
  ok('🪙 Imposto enche o tesouro da comunidade',
    arrecadado > 0 && c.tesouro === arrecadado, `(tesouro ${c.tesouro.toFixed(1)})`);

  // Preço da comida: escassez sobe, fartura desce
  for (const p of sim.pessoas) p.comida = 0;
  c.estoque.comida = 0;
  sim.recursos = sim.recursos.filter((r) => r.tipo !== 'comida');
  for (let i = 0; i < 6; i++) sim.comunidades.atualizarPrecos(sim);
  const precoEscasso = sim.comunidades.precos.comida;
  c.estoque.comida = 400;
  for (let i = 0; i < 6; i++) sim.comunidades.atualizarPrecos(sim);
  ok('💹 Preço sobe na escassez e desce na fartura',
    precoEscasso > sim.comunidades.precos.comida,
    `(escasso ${precoEscasso.toFixed(1)} → farto ${sim.comunidades.precos.comida.toFixed(1)})`);

  // Obras públicas com tesouro + estoque
  c.era = 3; c.tesouro = 900;
  c.estoque.madeira = 80; c.estoque.pedra = 90; c.estoque.ferro = 60;
  let obras = 0;
  for (let i = 0; i < 12; i++) if (sim.comunidades.tentarConstruir(sim, c)) obras++;
  const tipos = sim.comunidades.construcoes.map((k) => k.tipo);
  ok('🏗️ Comunidade constrói obras da era (mercado, fábrica, prédio…)',
    obras >= 5 && tipos.includes('mercado') && tipos.includes('fabrica'),
    `(${tipos.join(', ')})`);

  // Segunda comunidade + estrada + veículos + comércio
  const fundadores = sim.pessoas.slice(0, 4);
  const outra = sim.comunidades.fundar(sim, fundadores, c.x + 380, c.z + 120,
    'teste de comércio', c.id);
  outra.era = 2; outra.tesouro = 200; outra.estoque.comida = 0;
  c.estoque.comida = 60;
  sim.comunidades.atualizar(sim, 0.25);
  sim.comunidades.atualizar(sim, 0.25);
  ok('🛣️ Estrada liga comunidades e veículos de comércio circulam',
    sim.comunidades.estradas.length >= 1 && sim.comunidades.veiculos.length >= 1,
    `(${sim.comunidades.veiculos.map((v) => v.tipo).join(', ')})`);
  ok('🧺 Comércio move estoque entre comunidades ligadas',
    outra.estoque.comida > 0, `(estoque da outra: ${outra.estoque.comida})`);

  // Desigualdade e revolta
  for (const p of sim.comunidades.membros(sim, c.id)) p.riqueza = 0;
  sim.comunidades.membros(sim, c.id)[0].riqueza = 900;
  sim.comunidades.recalcular(sim, c);
  const impostoAntes = c.impostoTaxa;
  c.tesouro = 300;
  sim.comunidades.revolta(sim, c);
  ok('😡 Desigualdade alta é medida e revolta redistribui/baixa imposto',
    c.desigualdade > 0.45 && c.impostoTaxa < impostoAntes,
    `(desigualdade ${Math.round(c.desigualdade * 100)}%)`);
}

// --- Bomba nuclear: construção, detonação, radiação e poder divino
{
  const { sim, poderes } = novoMundo(999);
  const c = sim.comunidades.comunidades[0];
  poderes.energia = 120;
  const semBomba = poderes.aplicar('bomba', c.x, c.z, 70);
  ok('☢️ Poder da bomba sem bomba construída não gasta energia',
    !semBomba.ok && poderes.energia === 120, `("${semBomba.mensagem.slice(0, 60)}…")`);
  c.era = 3; c.conhecimento = 2900; c.estoque.uranio = 5; // limiar Moderna: 2850 (Etapa 9: ~100 anos/era)
  const construiu = sim.comunidades.tentarConstruirBomba(sim, c);
  ok('☢️ Cidade moderna com urânio constrói a bomba',
    construiu && c.bombas === 1 && c.estoque.uranio === 2 &&
    sim.religiao.historia.some((e) => /bomba nuclear/i.test(e.texto)));
  const pontoVitima = sim.terraPerto(c.x + 260, c.z + 200, 300) ?? { x: c.x, z: c.z };
  const vitima = sim.adicionarPessoa(pontoVitima.x, pontoVitima.z, { idade: 30 })!;
  const pontoSobrevivente = sim.terraPerto(vitima.x + 105, vitima.z, 160) ?? vitima;
  const sobrevivente = sim.adicionarPessoa(pontoSobrevivente.x, pontoSobrevivente.z, { idade: 30 })!;
  sobrevivente.saude = 100;
  sobrevivente.necessidades = { fome: 100, sono: 100, seguranca: 100, amizade: 100 };
  const resultado = poderes.aplicar('bomba', vitima.x, vitima.z, 70);
  ok('☢️ Detonação mata, destrói e deixa radiação',
    resultado.ok && !sim.pessoaPorId(vitima.id) &&
    sim.comunidades.radiacao.length === 1 && c.bombas === 0,
    `("${resultado.mensagem}")`);
  avancar(sim, 0.6);
  ok('☢️ Radiação adoece quem fica na zona',
    (sim.pessoaPorId(sobrevivente.id)?.saude ?? 100) < 100,
    `(saúde ${Math.round(sim.pessoaPorId(sobrevivente.id)?.saude ?? -1)})`);
}

// --- Salvar/carregar tudo + save antigo sem comunidades
{
  const { terreno, sim } = novoMundo(4242);
  const c = povoar(sim, 34);
  c.era = 2; c.conhecimento = 200; c.tesouro = 321;
  sim.comunidades.recalcular(sim, c);
  sim.comunidades.instaurarGoverno(sim, c, 'monarquia');
  c.estoque.ferro = 17;
  sim.comunidades.radiacao.push({
    x: c.x + 300, z: c.z, raio: 135, intensidade: 0.8,
    criadaEm: sim.agora, expiraEm: sim.agora + 10,
  });
  const dados = JSON.parse(JSON.stringify(sim.serializar()));
  const sim2 = new Simulacao(terreno, rngComSemente(5));
  const carregou = sim2.restaurar(dados);
  const c2 = sim2.comunidades.comunidades[0];
  ok('💾 Salvar/carregar preserva comunidade, reino, era, tesouro e radiação',
    carregou && !!c2 && c2.nome === c.nome && c2.governo === 'monarquia' &&
    c2.era === 2 && Math.floor(c2.tesouro) === 321 && c2.estoque.ferro === 17 &&
    sim2.comunidades.radiacao.length === 1 &&
    sim2.pessoas.every((p) => p.comunidadeId === c2.id),
    c2 ? `(${c2.nome}, ${sim2.comunidades.rotuloNivel(c2)})` : '');

  const antigo = JSON.parse(JSON.stringify(sim.serializar()));
  delete antigo.comunidades;
  for (const p of antigo.pessoas) { delete p.comunidadeId; delete p.cargo; }
  const sim3 = new Simulacao(terreno, rngComSemente(6));
  ok('💾 Save antigo sem comunidades carrega e reconstrói a comunidade',
    sim3.restaurar(antigo) && sim3.comunidades.comunidades.length === 1 &&
    sim3.pessoas.every((p) => p.comunidadeId !== 0));
}

// --- Performance: 200 pessoas + comunidades por 1 dia de mundo
{
  const { sim } = novoMundo(60606);
  povoar(sim, 200);
  const inicio = Date.now();
  avancar(sim, 1);
  const ms = Date.now() - inicio;
  ok('⚡ 200 pessoas + comunidades: 1 dia de mundo rápido',
    sim.pessoas.length >= 190 && ms < 700,
    `(${sim.pessoas.length} pessoas, ${ms}ms/dia a 20x ≈ ${(ms / 20).toFixed(1)}ms/quadro)`);
}

console.log(falhas === 0
  ? '\n🎉 Todos os testes da Etapa 6 passaram!'
  : `\n💥 ${falhas} teste(s) da Etapa 6 falharam.`);
if (falhas > 0) process.exit(1);
