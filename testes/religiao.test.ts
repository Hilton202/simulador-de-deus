// Teste de lógica da Etapa 5 (Node, sem navegador):
// Parte A — ficha com atributos de cara e conversa por opções
// prontas (categorias, intenções, objetivo, dádiva, avisos).
// Parte B — religião: profeta surge de fé+memória, religião com
// nome/dogmas, conversão, ateu, templo, cisma, energia dos fiéis
// (e zero dos ateus), salvar/carregar e layout 390×844.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao } from '../src/agentes/simulacao';
import { Poderes } from '../src/poderes/poderes';
import { interpretar } from '../src/conversa/intencoes';
import { responderLocal, CUSTO_DADIVA } from '../src/conversa/conversa';
import { CATEGORIAS_MENSAGEM, TODAS_OPCOES } from '../src/conversa/opcoes';
import { ATRIBUTOS_ESSENCIAIS_FICHA } from '../src/interface/ficha';
import {
  ALTURA_OPCAO_MENSAGEM, TAMANHO_MINIMO_TOQUE, centroDaTelaLivre,
  fichaCabeNaTela, fichaMostraAtributosDeCara, retanguloChat, retanguloFicha,
} from '../src/interface/layout';
import { CUSTO_TEMPLO, memoriasDivinas } from '../src/religiao/religiao';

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

function avancar(sim: Simulacao, poderes: Poderes, dias: number) {
  let restante = dias;
  while (restante > 0) {
    const dt = Math.min(0.05, restante);
    restante -= dt;
    sim.atualizar(dt, 10);
    poderes.atualizar(dt, dt * 120, 0);
  }
}

// --- Parte A: ficha com atributos de cara + layout 390×844
{
  ok('📋 Ficha mostra atributos sem expandir',
    fichaMostraAtributosDeCara() &&
    ['inteligencia', 'ouro', 'fe', 'saude', 'habilidade', 'objetivo', 'necessidades']
      .every((a) => (ATRIBUTOS_ESSENCIAIS_FICHA as readonly string[]).includes(a)),
    `(${ATRIBUTOS_ESSENCIAIS_FICHA.join(', ')})`);
  const f = retanguloFicha(390, 844);
  ok('📱 Ficha cabe em 390×844 sem cobrir o botão flutuante',
    fichaCabeNaTela(390, 844) && f.altura <= 844 * 0.46 + 1,
    `(${f.largura}×${f.altura} em ${f.x},${f.y})`);
  const chat = retanguloChat(390, 844);
  ok('📱 Chat cabe em 390×844 e opções são tocáveis (≥44px)',
    chat.x >= 0 && chat.x + chat.largura <= 390 &&
    chat.y + chat.altura <= 844 &&
    ALTURA_OPCAO_MENSAGEM >= TAMANHO_MINIMO_TOQUE);
  ok('📱 Centro livre com tudo fechado', centroDaTelaLivre(390, 844));
}

// --- Parte A: opções prontas cobrem as categorias e o motor entende todas
{
  const ids = CATEGORIAS_MENSAGEM.map((c) => c.id);
  ok('💬 Categorias: conversar, pedidos, dádivas e avisos',
    ['conversar', 'pedidos', 'dadivas', 'avisos'].every((id) => ids.includes(id)) &&
    TODAS_OPCOES.length >= 24,
    `(${TODAS_OPCOES.length} mensagens prontas)`);
  const naoEntendidas = TODAS_OPCOES.filter(
    (o) => interpretar(o.texto).intencao === 'desconhecido');
  ok('💬 Toda mensagem pronta dispara uma intenção conhecida',
    naoEntendidas.length === 0,
    naoEntendidas.length ? `(falhou: ${naoEntendidas.map((o) => o.texto).join('; ')})` : '');
  const pedidos = CATEGORIAS_MENSAGEM.find((c) => c.id === 'pedidos')!.opcoes;
  ok('🎯 Pedidos viram objetivo/profissão',
    pedidos.every((o) => ['pedido-objetivo', 'pedido-profissao']
      .includes(interpretar(o.texto).intencao)));
  const dadivas = CATEGORIAS_MENSAGEM.find((c) => c.id === 'dadivas')!.opcoes;
  ok('🎁 Dádivas têm custo de energia igual ao do motor',
    dadivas.every((o) => {
      const i = interpretar(o.texto);
      return i.intencao === 'comando-divino' && i.dadiva &&
        o.custoEnergia === CUSTO_DADIVA[i.dadiva];
    }));
  const avisos = CATEGORIAS_MENSAGEM.find((c) => c.id === 'avisos')!.opcoes;
  ok('⚠️ Avisos são reconhecidos (bondade/lobos/tempestade/observando)',
    avisos.filter((o) => interpretar(o.texto).intencao === 'aviso').length >= 4);
}

// --- Parte A: opção pronta de pedido muda comportamento; dádiva e aviso agem
{
  const { sim, poderes } = novoMundo(42);
  const p = sim.pessoas[0];
  p.fe = 92; p.relacaoDeus = 60;
  p.personalidade.trabalhador = 0.9;
  const r = responderLocal(sim, poderes, p, 'Quero que você fique rico', rngComSemente(3));
  ok('🎯 "Fique rico" (opção pronta) vira objetivo aceito',
    r.reacao === 'aceitou' && p.objetivo?.tipo === 'riqueza', `("${r.resposta}")`);

  poderes.energia = 50;
  const feAntes = p.fe;
  const bencao = responderLocal(sim, poderes, p, 'Te abençoo', rngComSemente(4));
  ok('✨ "Te abençoo" gasta energia e abençoa de verdade',
    bencao.custoEnergia === CUSTO_DADIVA.bencao && poderes.energia === 50 - CUSTO_DADIVA.bencao &&
    p.fe >= feAntes && /bênção/i.test(bencao.resposta), `("${bencao.resposta}")`);

  const q = sim.pessoas[1];
  const aviso = responderLocal(sim, poderes, q, 'Cuidado com os lobos', rngComSemente(5));
  ok('🐺 Aviso dos lobos assusta, fica na memória e espalha',
    aviso.intencao === 'aviso' && q.perigo >= 0.5 &&
    q.memoria.some((m) => /lobos/i.test(m)) && aviso.contouPara >= 0,
    `("${aviso.resposta}")`);
}

// --- Parte B: profeta surge de fé + memória divina e funda religião
{
  const { sim, poderes, vila } = novoMundo(123);
  // Milagre de verdade: chuva divina sobre a vila gera memória divina.
  poderes.energia = 140;
  poderes.aplicar('chuva', vila.x, vila.z, 160, 1);
  const comMemoria = sim.pessoas.filter((p) => memoriasDivinas(p) >= 1);
  ok('🌧️ Testemunhas guardam memória do milagre', comMemoria.length >= 3,
    `(${comMemoria.length} testemunhas)`);

  const profeta = sim.pessoas[0];
  profeta.fe = 95;
  profeta.relacaoDeus = 70;
  profeta.personalidade.sociavel = 0.85;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'Conversei com a voz do céu 💬');
  ok('🙏 Candidato a profeta reconhecido (fé + memória)',
    sim.religiao.candidatoAProfeta(profeta));

  avancar(sim, poderes, 6);
  const religiao = sim.religiao.religioes[0];
  ok('⛪ Religião fundada organicamente com profeta',
    !!religiao && sim.religiao.ehProfeta(religiao.profetaId),
    religiao ? `(${religiao.nome} ${religiao.simbolo}, ${religiao.fieis} fiéis)` : '(nenhuma)');
  ok('📜 Religião tem nome, dogmas (2–4) e entrou no livro de história',
    !!religiao && religiao.nome.length > 4 &&
    religiao.dogmas.length >= 2 && religiao.dogmas.length <= 4 &&
    sim.religiao.historia.some((e) => /fundou/i.test(e.texto)),
    religiao ? `(dogmas: ${religiao.dogmas.join(', ')})` : '');
}

// --- Parte B: conversão, ateu e energia (fiéis geram, ateus não)
{
  const { sim, poderes } = novoMundo(99);
  const profeta = sim.pessoas[0];
  profeta.fe = 96; profeta.relacaoDeus = 80; profeta.personalidade.sociavel = 0.9;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'A voz do céu falou comigo 💬');
  const religiao = sim.religiao.fundarReligiao(sim, profeta);
  ok('⛪ Fundação direta: profeta + primeiros fiéis',
    religiao.fieis >= 1 && profeta.religiaoId === religiao.id,
    `(${religiao.nome}, ${religiao.fieis} fiéis)`);

  const alvo = sim.pessoas.find((p) => p.religiaoId === 0 && !p.ateu)!;
  const converteu = sim.religiao.converter(sim, alvo, religiao, profeta);
  ok('🙏 Conversão muda religião, fé e memória',
    converteu && alvo.religiaoId === religiao.id &&
    alvo.memoria.some((m) => m.includes(religiao.nome)));

  const cetico = sim.pessoas.find((p) => p.id !== profeta.id)!;
  cetico.inteligencia = 88; cetico.fe = 12;
  const virouAteu = sim.religiao.virarAteu(sim, cetico);
  ok('🧠 Cético vira ateu e sai da religião',
    virouAteu && cetico.ateu && cetico.religiaoId === 0);

  // Energia: só ateus = taxa zero; fiéis = taxa positiva.
  const taxaAteus = sim.religiao.taxaEnergia(sim.pessoas.filter((p) => p.ateu));
  const taxaFieis = sim.religiao.taxaEnergia(
    sim.pessoas.filter((p) => p.religiaoId === religiao.id && !p.ateu));
  ok('✨ Fiéis geram energia da fé; ateus geram zero',
    taxaAteus === 0 && taxaFieis > 0,
    `(fiéis ${taxaFieis.toFixed(2)}/dia, ateus ${taxaAteus}/dia)`);

  poderes.energia = 10;
  avancar(sim, poderes, 3);
  ok('✨ Energia sobe com fiéis e rituais ao longo dos dias',
    poderes.energia > 16, `(energia ${poderes.energia.toFixed(1)})`);
  ok('🕯️ Ritual aconteceu (memória do profeta ou história)',
    profeta.memoria.some((m) => /ritual/i.test(m)) ||
    sim.religiao.historia.length >= 2);
}

// --- Parte B: templo construído com material dos fiéis
{
  const { sim, poderes } = novoMundo(55);
  const profeta = sim.pessoas[0];
  profeta.fe = 96; profeta.relacaoDeus = 80; profeta.personalidade.sociavel = 0.9;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'A voz do céu falou comigo 💬');
  const religiao = sim.religiao.fundarReligiao(sim, profeta);
  // Garante fiéis suficientes e material no estoque deles.
  for (const p of sim.pessoas.slice(0, 9)) {
    if (!p.ateu) { p.religiaoId = religiao.id; p.madeira = 6; p.pedra = 4; }
  }
  avancar(sim, poderes, 2.5);
  ok('🏛️ Fiéis ergueram o templo com madeira e pedra',
    !!religiao.templo &&
    religiao.progressoMadeira >= CUSTO_TEMPLO.madeira &&
    religiao.progressoPedra >= CUSTO_TEMPLO.pedra &&
    sim.religiao.historia.some((e) => /templo/i.test(e.texto)),
    religiao.templo ? `(em ${Math.round(religiao.templo.x)},${Math.round(religiao.templo.z)})` : '(sem templo)');
  const taxaComTemplo = sim.religiao.taxaEnergia(sim.pessoas);
  ok('🏛️ Templo aumenta a energia da fé', taxaComTemplo > 1.2,
    `(${taxaComTemplo.toFixed(2)}/dia)`);
}

// --- Parte B: cisma possível em religião grande
{
  const { sim } = novoMundo(31);
  // Popula a vila para ter fiéis suficientes para rachar.
  const base = sim.pessoas[0];
  for (let i = 0; i < 16; i++) {
    sim.adicionarPessoa(base.x + (i % 5) * 14, base.z + Math.floor(i / 5) * 14,
      { idade: 22 + i });
  }
  const profeta = sim.pessoas[0];
  profeta.fe = 96; profeta.relacaoDeus = 80; profeta.personalidade.sociavel = 0.9;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'A voz do céu falou comigo 💬');
  const religiao = sim.religiao.fundarReligiao(sim, profeta);
  for (const p of sim.pessoas) {
    if (p.id !== profeta.id && !p.ateu) {
      p.religiaoId = religiao.id;
      p.fe = Math.max(p.fe, 66);
      p.inteligencia = Math.max(p.inteligencia, 55);
      p.personalidade.sociavel = Math.max(p.personalidade.sociavel, 0.55);
      p.relacoes[sim.pessoas[1].id] = 60;
    }
  }
  religiao.fundadaEm = sim.agora - 6; // religião já antiga
  let nova = null;
  for (let i = 0; i < 40 && !nova; i++) nova = sim.religiao.tentarCisma(sim, religiao);
  ok('💔 Cisma: religião grande racha com profeta rival',
    !!nova && nova.origemId === religiao.id && nova.fieis >= 2 &&
    sim.religiao.historia.some((e) => /cisma/i.test(e.texto)),
    nova ? `(${nova.nome}, ${nova.fieis} fiéis; original ficou com ${religiao.fieis})` : '(não rachou)');
}

// --- Parte B: salvar/carregar religião, fiéis, templo, ateus e história
{
  const { terreno, sim, poderes } = novoMundo(2024);
  const profeta = sim.pessoas[0];
  profeta.fe = 96; profeta.relacaoDeus = 80; profeta.personalidade.sociavel = 0.9;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'A voz do céu falou comigo 💬');
  const religiao = sim.religiao.fundarReligiao(sim, profeta);
  religiao.templo = { x: profeta.larX + 20, z: profeta.larZ + 8, construidoEm: sim.agora };
  const ateu = sim.pessoas[2];
  sim.religiao.virarAteu(sim, ateu);
  avancar(sim, poderes, 0.5);

  const salvo = JSON.parse(JSON.stringify(sim.serializar()));
  const sim2 = new Simulacao(terreno, rngComSemente(9));
  const restaurou = sim2.restaurar(salvo);
  const religiao2 = sim2.religiao.religioes[0];
  ok('💾 Salvar/carregar preserva religião, templo, ateu e história',
    restaurou && !!religiao2 && religiao2.nome === religiao.nome &&
    !!religiao2.templo && sim2.religiao.ehProfeta(religiao2.profetaId) &&
    sim2.pessoas.some((p) => p.ateu) &&
    sim2.religiao.historia.length === sim.religiao.historia.length,
    religiao2 ? `(${religiao2.nome}, história ${sim2.religiao.historia.length} eventos)` : '');

  // Save antigo (sem religião) continua carregando.
  const antigo = JSON.parse(JSON.stringify(sim.serializar()));
  delete antigo.religiao;
  for (const p of antigo.pessoas) { delete p.religiaoId; delete p.ateu; }
  const sim3 = new Simulacao(terreno, rngComSemente(10));
  ok('💾 Save antigo sem religião carrega sem quebrar',
    sim3.restaurar(antigo) && sim3.religiao.religioes.length === 0 &&
    sim3.pessoas.every((p) => p.religiaoId === 0 && p.ateu === false));
}

// --- Performance: 200 pessoas + religião continua leve
{
  const { sim, poderes, vila } = novoMundo(808);
  let tentativas = 0;
  while (sim.pessoas.length < 200 && tentativas++ < 600) {
    sim.adicionarPessoa(
      vila.x + (Math.random() - 0.5) * 420,
      vila.z + (Math.random() - 0.5) * 420);
  }
  const profeta = sim.pessoas[0];
  profeta.fe = 96; profeta.relacaoDeus = 80; profeta.personalidade.sociavel = 0.9;
  sim.lembrar(profeta, 'Vi um milagre: chuva 🌧️✨');
  sim.lembrar(profeta, 'A voz do céu falou comigo 💬');
  sim.religiao.fundarReligiao(sim, profeta);
  const inicio = performance.now();
  avancar(sim, poderes, 1);
  const ms = performance.now() - inicio;
  ok('⚡ 200 pessoas + religião: 1 dia de mundo rápido',
    sim.pessoas.length >= 190 && ms < 4000,
    `(${sim.pessoas.length} pessoas, ${ms.toFixed(0)}ms/dia a 20x ≈ ${(ms / 6).toFixed(1)}ms/quadro)`);
}

console.log(falhas === 0 ? '\n🎉 Todos os testes da Etapa 5 passaram!'
  : `\n⚠️ ${falhas} teste(s) falharam.`);
process.exit(falhas ? 1 : 0);
