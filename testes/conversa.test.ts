// Teste de lógica da Etapa 4 (Node, sem navegador):
// layout corrigido (gaveta sem sobreposição/corte), intenções,
// respostas com estado real, objetivo que muda comportamento,
// obedecer/duvidar/recusar, fofoca, dádiva no chat com energia
// e memória/objetivo persistindo no salvar/carregar.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao } from '../src/agentes/simulacao';
import { Poderes } from '../src/poderes/poderes';
import { interpretar, normalizar } from '../src/conversa/intencoes';
import { responderLocal } from '../src/conversa/conversa';
import {
  ABAS_GAVETA, botaoFlutuanteVisivel, centroDaTelaLivre,
  colunasGrade, gavetaSobrepoeBotao, larguraAba, retanguloGaveta,
  TAMANHO_MINIMO_TOQUE,
} from '../src/interface/layout';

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

// --- Layout: gaveta sem sobreposição nem corte em 390×844 e paisagem
{
  ok('📱 Botão flutuante some com a gaveta aberta',
    botaoFlutuanteVisivel(false) && !botaoFlutuanteVisivel(true));
  ok('📱 Gaveta não sobrepõe o botão em 390×844',
    !gavetaSobrepoeBotao(390, 844));
  const g = retanguloGaveta(390, 844);
  ok('📱 Gaveta cabe na tela com margens (390×844)',
    g.x >= 8 && g.x + g.largura <= 390 - 8 && g.y + g.altura <= 844 - 8,
    `(${g.largura}×${g.altura} em ${g.x},${g.y})`);
  ok('📱 As 4 abas cabem e são tocáveis (Terra/Vida/Poderes/Mundo)',
    ABAS_GAVETA.length === 4 && larguraAba(390) >= 62,
    `(cada aba ~${larguraAba(390)}px, fechar ${TAMANHO_MINIMO_TOQUE}px)`);
  ok('📱 Grade de ferramentas com colunas tocáveis em 390px',
    colunasGrade(390) >= 4, `(${colunasGrade(390)} colunas)`);
  const paisagem = retanguloGaveta(844, 390);
  ok('📱 Paisagem 844×390: gaveta dentro da tela',
    paisagem.x >= 8 && paisagem.x + paisagem.largura <= 844 - 8 &&
    paisagem.y >= 0 && paisagem.y + paisagem.altura <= 390 - 8);
  ok('📱 Centro livre com a gaveta fechada', centroDaTelaLivre(390, 844));
}

// --- Intenções em pt-BR (com acento, caixa alta, texto livre)
{
  ok('💬 Normaliza acentos', normalizar('Você está bem?') === 'voce esta bem');
  ok('💬 Intenção: saudação', interpretar('Olá!').intencao === 'saudacao');
  ok('💬 Intenção: identidade', interpretar('Quem é você?').intencao === 'pergunta-identidade');
  ok('💬 Intenção: estado', interpretar('Como você está?').intencao === 'pergunta-estado');
  ok('💬 Intenção: fé', interpretar('Você acredita em mim?').intencao === 'pergunta-fe');
  const rico = interpretar('Quero que você fique rico');
  ok('💬 Intenção: pedido de riqueza',
    rico.intencao === 'pedido-objetivo' && rico.objetivo === 'riqueza');
  ok('💬 Intenção: filhos',
    interpretar('Tenha filhos, por favor').objetivo === 'familia');
  ok('💬 Intenção: dádiva de ouro',
    interpretar('Te dou ouro').dadiva === 'ouro');
  ok('💬 Intenção: profissão',
    interpretar('Vire pescador').profissao === 'pescador');
  ok('💬 Intenção: texto livre desconhecido não quebra',
    interpretar('blablabla xyz').intencao === 'desconhecido');
}

// --- Resposta usa o estado real da pessoa
{
  const { sim, poderes } = novoMundo(42);
  const p = sim.pessoas[0];
  p.necessidades.fome = 8;
  const r = responderLocal(sim, poderes, p, 'Como você está?', rngComSemente(5));
  ok('💬 Resposta reflete a fome real', /fome/.test(r.resposta), `("${r.resposta}")`);
  const quem = responderLocal(sim, poderes, p, 'Quem é você?', rngComSemente(6));
  ok('💬 Resposta diz o nome real', quem.resposta.includes(p.nome));
  ok('💬 Conversa fica no histórico', p.historicoConversa.length >= 4);
  ok('💬 E na memória da pessoa',
    p.memoria.some((m) => m.includes('voz do céu')));
}

// --- Pedido aceito vira objetivo e muda o comportamento
{
  const { sim, poderes } = novoMundo(99);
  const p = sim.pessoas.find((o) => o.idade >= 18)!;
  p.fe = 95; p.relacaoDeus = 60;
  p.personalidade.trabalhador = 0.9; p.personalidade.sociavel = 0.8;
  p.necessidades = { fome: 88, sono: 88, seguranca: 92, amizade: 88 };
  p.riqueza = 5; p.comida = 3;
  const r = responderLocal(sim, poderes, p, 'Quero que você fique rico', rngComSemente(7));
  ok('🎯 Pessoa fiel aceita o pedido', r.reacao === 'aceitou', `("${r.resposta}")`);
  ok('🎯 Objetivo de riqueza registrado',
    p.objetivo?.tipo === 'riqueza' && p.objetivo.forca > 0.5);
  sim.hora = 10;
  const acao = sim.decidirPessoa(p);
  ok('🎯 Objetivo muda a decisão (vai trabalhar)', acao === 'trabalhar',
    `(escolheu ${acao})`);
  ok('💬 Contou para os outros (fofoca)', r.contouPara > 0,
    `(contou para ${r.contouPara})`);
  const ouvinte = sim.pessoas.find((o) => o.id !== p.id &&
    o.memoria.some((m) => m.includes('contou')));
  ok('💬 Quem ouviu guardou na memória', !!ouvinte);
}

// --- Dúvida e recusa conforme fé/personalidade
{
  const { sim, poderes } = novoMundo(123);
  const cetica = sim.pessoas.find((o) => o.idade >= 18)!;
  cetica.fe = 4; cetica.inteligencia = 92; cetica.relacaoDeus = -30;
  cetica.personalidade.coragem = 0.1; cetica.personalidade.sociavel = 0.2;
  cetica.personalidade.gentil = 0.2;
  const r = responderLocal(sim, poderes, cetica, 'Fuja da vila agora', rngComSemente(8));
  ok('🤔 Cética recusa pedido pesado', r.reacao === 'recusou', `("${r.resposta}")`);
  ok('🤔 Recusa não cria objetivo forte',
    !cetica.objetivo || cetica.objetivo.forca < 0.4);

  const morna = sim.pessoas.find((o) => o.id !== cetica.id && o.idade >= 18)!;
  morna.fe = 46; morna.relacaoDeus = 0;
  morna.personalidade.trabalhador = 0.5; morna.personalidade.gentil = 0.5;
  morna.personalidade.sociavel = 0.5;
  const r2 = responderLocal(sim, poderes, morna, 'Quero que você fique rico', rngComSemente(9));
  ok('🤔 Fé morna duvida (objetivo fraco)',
    r2.reacao === 'duvidou' && morna.objetivo?.forca === 0.32,
    `("${r2.resposta}")`);
}

// --- Dádiva no chat altera o mundo e gasta energia
{
  const { sim, poderes } = novoMundo(55);
  const p = sim.pessoas[0];
  const riquezaAntes = p.riqueza;
  const energiaAntes = poderes.energia;
  const r = responderLocal(sim, poderes, p, 'Te dou ouro', rngComSemente(10));
  ok('🪙 "Te dou ouro" enriquece de verdade', p.riqueza === riquezaAntes + 60);
  ok('🪙 Dádiva gasta energia divina',
    r.custoEnergia > 0 && poderes.energia === energiaAntes - r.custoEnergia);
  poderes.energia = 0;
  const sem = responderLocal(sim, poderes, p, 'Te curo', rngComSemente(11));
  ok('✨ Sem energia, a dádiva não acontece',
    sem.custoEnergia === 0 && /nada aconteceu/.test(sem.resposta));
}

// --- Salvar/carregar: objetivo, relação, histórico e memória persistem
{
  const { terreno, sim, poderes } = novoMundo(2024);
  const p = sim.pessoas.find((o) => o.idade >= 18)!;
  p.fe = 95; p.relacaoDeus = 50; p.personalidade.sociavel = 0.9;
  responderLocal(sim, poderes, p, 'Tenha filhos', rngComSemente(12));
  const salvo = JSON.parse(JSON.stringify(sim.serializar())) as unknown;
  const sim2 = new Simulacao(terreno, rngComSemente(1));
  ok('💾 Save carrega', sim2.restaurar(salvo));
  const p2 = sim2.pessoaPorId(p.id)!;
  ok('💾 Objetivo persiste', p2.objetivo?.tipo === 'familia');
  ok('💾 Relação com o deus persiste', p2.relacaoDeus === p.relacaoDeus);
  ok('💾 Histórico da conversa persiste', p2.historicoConversa.length >= 2);
  ok('💾 Memória persiste', p2.memoria.length > 0);
}

// --- Desempenho: conversa não trava (200 pessoas seguem leves)
{
  const { sim, poderes } = novoMundo(31337);
  const centro = sim.pessoas[0];
  while (sim.pessoas.length < 200) {
    sim.adicionarPessoa(centro.x + (sim.pessoas.length % 24) * 7 - 80,
      centro.z + Math.floor(sim.pessoas.length / 24) * 7 - 40);
  }
  const inicio = performance.now();
  for (let i = 0; i < 40; i++) {
    responderLocal(sim, poderes, sim.pessoas[i], 'Como você está?', rngComSemente(i));
  }
  for (let i = 0; i < 60; i++) sim.atualizar(1 / 60 / 6, 10); // ~1s a 20x
  const ms = performance.now() - inicio;
  ok('⚡ 40 conversas + 1s de simulação com 200 pessoas é leve',
    ms < 900, `(${ms.toFixed(0)}ms no total)`);
}

console.log(falhas === 0
  ? '\n🎉 Todos os testes da Etapa 4 passaram!'
  : `\n⚠️ ${falhas} teste(s) falharam.`);
process.exit(falhas ? 1 : 0);
