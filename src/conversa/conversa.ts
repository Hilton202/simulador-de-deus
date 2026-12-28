// ============================================================
// CONVERSA — o deus fala, a pessoa entende, responde conforme
// quem ela é, lembra depois e pode obedecer, duvidar ou
// recusar. Pedidos aceitos viram OBJETIVO e mudam as decisões
// dela de verdade (ver simulacao.ts). Dádivas no chat ("te dou
// ouro") alteram o mundo e custam energia divina, como os
// poderes. E a pessoa pode CONTAR aos outros (fofoca).
//
// Tudo local e determinístico o bastante para testar em Node.
// ============================================================
import {
  NOMES_PROFISSAO, descreverPersonalidade,
  type Pessoa, type TipoObjetivo,
} from '../agentes/pessoa';
import type { Simulacao } from '../agentes/simulacao';
import { interpretar, type Intencao } from './intencoes';
import type { EnergiaDivina } from './provedor';

export type ReacaoPedido = 'aceitou' | 'duvidou' | 'recusou';

export interface ResultadoConversa {
  resposta: string;
  intencao: Intencao;
  reacao?: ReacaoPedido;
  objetivo?: TipoObjetivo;
  /** Energia divina gasta (dádivas) */
  custoEnergia: number;
  /** Quantas pessoas ouviram a fofoca */
  contouPara: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const DESCRICAO_OBJETIVO: Record<TipoObjetivo, string> = {
  riqueza: 'ficar rico(a)',
  familia: 'formar uma família',
  conhecimento: 'aprender e ensinar',
  casa: 'construir uma casa',
  felicidade: 'ser feliz',
  descanso: 'descansar mais',
  fugir: 'partir da vila',
  trabalho: 'trabalhar duro',
  fe: 'espalhar a palavra do céu',
  'fundar-vila': 'fundar uma nova vila',
};

/** Custo "social" de cada pedido: fugir da vila é bem mais difícil de aceitar. */
const CUSTO_PEDIDO: Record<TipoObjetivo, number> = {
  riqueza: 18, familia: 22, conhecimento: 12, casa: 16, felicidade: 6,
  descanso: 14, fugir: 46, trabalho: 16, fe: 24, 'fundar-vila': 34,
};

/** Custo em energia divina das dádivas ditas no chat. */
export const CUSTO_DADIVA = { ouro: 8, cura: 8, sabedoria: 10, bencao: 5 } as const;

function escolher<T>(opcoes: T[], rng: () => number): T {
  return opcoes[Math.floor(rng() * opcoes.length)];
}

/** Tom da fala conforme personalidade e fé (prefixo curto). */
function tom(p: Pessoa, rng: () => number): string {
  if (p.idade < 14) return escolher(['Oi, voz do céu! ', 'Uau! ', ''], rng);
  if (p.fe > 72) return escolher(['Ó voz dos céus! ', 'Senhor… ', 'Aleluia! '], rng);
  if (p.fe < 28 && p.inteligencia > 58) {
    return escolher(['Hmm, quem fala? ', 'Isso é um truque? ', ''], rng);
  }
  if (p.personalidade.sociavel < 0.3) return escolher(['…oi. ', 'Quem é? ', ''], rng);
  if (p.personalidade.coragem > 0.72) return escolher(['Fala, voz! ', 'Estou ouvindo. '], rng);
  return escolher(['Olá… ', 'Estou ouvindo. ', ''], rng);
}

function estadoResumo(p: Pessoa): string {
  const n = p.necessidades;
  const partes: string[] = [];
  if (n.fome < 30) partes.push('estou com muita fome');
  else if (n.fome > 75) partes.push('estou de barriga cheia');
  if (n.sono < 30) partes.push('estou exausto(a)');
  if (p.doenca > 0) partes.push('estou doente');
  else if (p.saude < 45) partes.push('não estou muito bem de saúde');
  if (n.amizade < 30) partes.push('me sinto sozinho(a)');
  if (n.seguranca < 35) partes.push('estou com medo');
  if (!partes.length) return 'estou bem, levando a vida na vila';
  return partes.join(', ');
}

function familiaResumo(sim: Simulacao, p: Pessoa): string {
  const parceiro = sim.pessoaPorId(p.parceiroId);
  const filhos = sim.pessoas.filter((o) => o.paiId === p.id || o.maeId === p.id);
  const mae = sim.pessoaPorId(p.maeId);
  const pai = sim.pessoaPorId(p.paiId);
  const partes: string[] = [];
  if (parceiro) partes.push(`sou casado(a) com ${parceiro.nome}`);
  else if (p.idade >= 16) partes.push('ainda não casei');
  if (filhos.length) {
    partes.push(`tenho ${filhos.length} filho(s): ${filhos.map((f) => f.nome).join(', ')}`);
  }
  if (mae || pai) {
    partes.push(`meus pais são ${[mae?.nome, pai?.nome].filter(Boolean).join(' e ')}`);
  }
  return partes.length ? partes.join('; ') : 'não tenho família por perto… ainda';
}

/**
 * Quanto a pessoa tende a obedecer: fé + relação com o deus +
 * personalidade, menos o custo do pedido. Criança obedece mais
 * fácil pedidos leves e não entende os pesados.
 */
export function disposicaoParaObedecer(p: Pessoa, objetivo: TipoObjetivo): number {
  let pontos = p.fe * 0.55 + (p.relacaoDeus ?? 0) * 0.35 +
    p.personalidade.gentil * 12 + p.personalidade.sociavel * 6;
  // Personalidade combina ou briga com o pedido:
  if (objetivo === 'trabalho' || objetivo === 'riqueza') {
    pontos += (p.personalidade.trabalhador - 0.5) * 26;
  }
  if (objetivo === 'descanso') pontos += (0.5 - p.personalidade.trabalhador) * 26;
  if (objetivo === 'conhecimento') pontos += (p.personalidade.curioso - 0.5) * 26;
  if (objetivo === 'familia' || objetivo === 'felicidade') {
    pontos += (p.personalidade.sociavel - 0.5) * 20;
  }
  if (objetivo === 'fugir') pontos += (p.personalidade.coragem - 0.5) * 22;
  if (objetivo === 'fundar-vila') {
    pontos += (p.personalidade.coragem - 0.5) * 20 + (p.personalidade.sociavel - 0.5) * 12;
  }
  if (objetivo === 'fe') pontos += (p.fe - 50) * 0.35;
  if (p.idade < 14) pontos += objetivo === 'fugir' || objetivo === 'riqueza' || objetivo === 'fundar-vila' ? -45 : 14;
  if (p.idade > 62 && (objetivo === 'trabalho' || objetivo === 'fugir')) pontos -= 18;
  // Ateu resiste a ordens da voz — principalmente "espalhe minha palavra".
  if (p.ateu) pontos -= objetivo === 'fe' ? 42 : 12;
  // Fiel devoto obedece mais fácil ao pedido de espalhar a palavra.
  if (objetivo === 'fe' && p.religiaoId !== 0) pontos += 10;
  return pontos - CUSTO_PEDIDO[objetivo];
}

function registrar(sim: Simulacao, p: Pessoa, textoDeus: string, resposta: string) {
  p.historicoConversa.push(
    { de: 'deus', texto: textoDeus, dia: sim.ano },
    { de: 'pessoa', texto: resposta, dia: sim.ano },
  );
  if (p.historicoConversa.length > 30) {
    p.historicoConversa.splice(0, p.historicoConversa.length - 30);
  }
}

/** Motor local de conversa: interpreta, decide, age no mundo e responde. */
export function responderLocal(
  sim: Simulacao, energia: EnergiaDivina, p: Pessoa,
  textoOriginal: string, rng: () => number = Math.random,
): ResultadoConversa {
  const texto = textoOriginal.trim().slice(0, 280);
  const { intencao, objetivo, profissao, dadiva, aviso } = interpretar(texto);
  const prefixo = tom(p, rng);
  let resposta = '';
  let reacao: ReacaoPedido | undefined;
  let custoEnergia = 0;
  let contouPara = 0;
  const nome = p.nome;

  switch (intencao) {
    case 'saudacao':
      resposta = prefixo + escolher([
        `Sou ${nome}. Você é a voz que falam na vila?`,
        `Oi! Eu sou ${nome}. O que você quer de mim?`,
        `Ouvi você, ${nome} está aqui.`,
      ], rng);
      p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 2, -100, 100);
      break;

    case 'despedida':
      resposta = escolher([
        'Vai com os céus, voz… vou lembrar disso.',
        'Até logo. Ficarei de olho no céu.',
      ], rng);
      break;

    case 'elogio':
      resposta = prefixo + escolher([
        'Obrigado(a)! Isso me dá força.',
        'Você acha mesmo? Vou contar pra todo mundo!',
      ], rng);
      p.fe = clamp(p.fe + 4, 0, 100);
      p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 8, -100, 100);
      p.necessidades.amizade = clamp(p.necessidades.amizade + 12, 0, 100);
      if (p.personalidade.sociavel > 0.45) {
        contouPara = sim.espalharFofoca(p, 'A voz do céu me elogiou!', 0.8);
      }
      break;

    case 'promessa':
      resposta = prefixo + escolher([
        'Vou confiar em você, então.',
        'Suas palavras me acalmam. Obrigado(a).',
      ], rng);
      p.necessidades.seguranca = clamp(p.necessidades.seguranca + 18, 0, 100);
      p.fe = clamp(p.fe + 3, 0, 100);
      p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 7, -100, 100);
      break;

    case 'ameaca':
      resposta = p.fe > 55
        ? 'Perdão! Farei o que você mandar, não me castigue…'
        : escolher([
          'Isso é ameaça? Não tenho medo de voz nenhuma.',
          'Calma… eu não fiz nada!',
        ], rng);
      p.necessidades.seguranca = clamp(p.necessidades.seguranca - 22, 0, 100);
      p.fe = clamp(p.fe + (p.fe > 55 ? 5 : -4), 0, 100);
      p.relacaoDeus = clamp((p.relacaoDeus ?? 0) - 10, -100, 100);
      contouPara = sim.espalharFofoca(p, 'A voz do céu ameaçou castigo!', 0.6);
      break;

    case 'pergunta-identidade':
      resposta = `Sou ${nome} ${p.sobrenome}, tenho ${Math.floor(p.idade)} anos. ` +
        `Dizem que sou ${descreverPersonalidade(p)}.`;
      break;

    case 'pergunta-estado':
      resposta = `${prefixo}Agora ${estadoResumo(p)}. ` +
        `Minha saúde está em ${Math.round(p.saude)} e tenho ${Math.floor(p.riqueza)} de ouro.`;
      break;

    case 'pergunta-trabalho':
      resposta = p.idade < 14
        ? 'Eu ainda sou criança! Brinco, aprendo e ajudo em casa.'
        : `Trabalho como ${NOMES_PROFISSAO[p.profissao].toLowerCase()}. ` +
          `Minha habilidade é ${Math.round(p.habilidade)} e guardo ${p.comida} de comida e ${p.madeira} de madeira.`;
      break;

    case 'pergunta-fe': {
      const religiao = sim.religiao.porId(p.religiaoId);
      if (p.ateu) {
        resposta = 'Não acredito em deus nenhum. Essa voz… deve ser minha imaginação.';
      } else if (religiao) {
        resposta = sim.religiao.ehProfeta(p.id)
          ? `Sou profeta da ${religiao.nome} ${religiao.simbolo}! Eu ouço você, Senhor!`
          : `Sou da ${religiao.nome} ${religiao.simbolo}. Acredito de coração!`;
      } else {
        resposta = p.fe > 70
          ? 'Acredito com todo o meu coração. Você é real, eu sinto!'
          : p.fe > 42
            ? 'Acredito… acho. Já vi coisas estranhas acontecerem aqui.'
            : p.inteligencia > 58
              ? 'Sinceramente? Acho que é coincidência. Mas essa voz me intriga.'
              : 'Não sei no que acreditar. A vida aqui já é difícil demais.';
      }
      break;
    }

    case 'pergunta-familia':
      resposta = `Minha família: ${familiaResumo(sim, p)}.`;
      break;

    case 'pergunta-objetivo':
      resposta = p.objetivo && sim.agora < p.objetivo.expiraEm
        ? `Meu objetivo agora é ${p.objetivo.descricao}. Foi você quem me pediu, lembra?`
        : escolher([
          'Quero viver bem, comer, ter amigos e talvez uma família.',
          'Meu sonho é uma vida tranquila aqui na vila.',
        ], rng);
      break;

    case 'pergunta-comunidade': {
      const comunidade = sim.comunidades.porId(p.comunidadeId);
      if (!comunidade) {
        resposta = 'Ainda não tenho comunidade… vivo por aqui, sem vila nem líder.';
      } else {
        const info = sim.comunidades.info(sim, comunidade);
        const liderTexto = info.lider
          ? (info.lider.id === p.id
            ? `Eu sou ${p.cargo || 'líder'} daqui!`
            : `Quem manda é ${info.lider.nome}, ${info.lider.cargo || 'líder'}.`)
          : 'Estamos sem líder no momento.';
        resposta = `Moro em ${comunidade.nome}, ${info.rotuloNivel.toLowerCase()} ` +
          `com ${info.populacao} habitantes, na era ${info.eraNome}. ${liderTexto}`;
      }
      break;
    }

    case 'comando-divino': {
      const custo = CUSTO_DADIVA[dadiva!];
      if (!energia.gastarEnergia(custo)) {
        resposta = 'Você prometeu… mas nada aconteceu. Será que era só imaginação?';
        p.fe = clamp(p.fe - 5, 0, 100);
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) - 6, -100, 100);
        sim.lembrar(p, 'A voz prometeu uma dádiva, mas nada veio…');
        break;
      }
      custoEnergia = custo;
      if (dadiva === 'ouro') sim.darOuro(p.id, 60);
      else if (dadiva === 'cura') { p.doenca = 0; sim.curar(p.id); }
      else if (dadiva === 'bencao') {
        p.fe = clamp(p.fe + 9, 0, 100);
        p.saude = clamp(p.saude + 16, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca + 22, 0, 100);
        p.necessidades.amizade = clamp(p.necessidades.amizade + 10, 0, 100);
        sim.lembrar(p, 'Recebi uma bênção da voz do céu ✨🙏');
        sim.efeitos.push({ x: p.x, z: p.z, tipo: 'milagre' });
      }
      else sim.aumentarInteligencia(p.id);
      p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 14, -100, 100);
      resposta = dadiva === 'ouro'
        ? 'OURO! Caiu ouro do céu! Você é de verdade!! ✨🪙'
        : dadiva === 'cura'
          ? 'Estou curado(a)! A dor sumiu! Obrigado(a), voz dos céus! 💚'
          : dadiva === 'bencao'
            ? 'Uma paz tomou meu coração… obrigado(a) pela bênção! ✨🙏'
            : 'Minha mente clareou… consigo entender tudo agora! 🧠✨';
      contouPara = sim.espalharFofoca(
        p, `Recebi uma dádiva da voz do céu: ${dadiva}!`, 1.2);
      break;
    }

    case 'pedido-profissao': {
      if (p.idade < 14) {
        reacao = 'recusou';
        resposta = 'Eu ainda sou criança… quando crescer, quem sabe!';
        break;
      }
      const disposicao = disposicaoParaObedecer(p, 'trabalho');
      if (disposicao >= 26) {
        reacao = 'aceitou';
        p.profissao = profissao!;
        p.objetivo = {
          tipo: 'trabalho', descricao: `trabalhar como ${NOMES_PROFISSAO[profissao!].toLowerCase()}`,
          forca: 0.8, criadoEm: sim.agora, expiraEm: sim.agora + 6,
        };
        resposta = `Está bem! A partir de hoje sou ${NOMES_PROFISSAO[profissao!].toLowerCase()}.`;
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 6, -100, 100);
        sim.lembrar(p, `A voz do céu me mandou virar ${NOMES_PROFISSAO[profissao!].toLowerCase()}`);
      } else if (disposicao >= 8) {
        reacao = 'duvidou';
        resposta = `Virar ${NOMES_PROFISSAO[profissao!].toLowerCase()}? Não sei… gosto do que faço. Vou pensar.`;
      } else {
        reacao = 'recusou';
        resposta = 'Não. Eu escolho meu próprio caminho.';
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) - 4, -100, 100);
      }
      break;
    }

    case 'pedido-objetivo': {
      const disposicao = disposicaoParaObedecer(p, objetivo!);
      const descricao = DESCRICAO_OBJETIVO[objetivo!];
      if (disposicao >= 30) {
        reacao = 'aceitou';
        p.objetivo = {
          tipo: objetivo!, descricao,
          forca: clamp(0.55 + disposicao / 130, 0.55, 1),
          criadoEm: sim.agora, expiraEm: sim.agora + 7,
        };
        p.proxDecisao = sim.agora; // já muda o que vai fazer agora
        resposta = prefixo + escolher([
          `Está bem! Vou ${descricao}. Você vai ver!`,
          `Se é o seu desejo… vou ${descricao} com todas as forças.`,
          `Aceito! ${descricao[0].toUpperCase() + descricao.slice(1)} virou meu objetivo.`,
        ], rng);
        p.fe = clamp(p.fe + 3, 0, 100);
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 7, -100, 100);
        sim.lembrar(p, `A voz do céu me pediu para ${descricao}. Aceitei! ✨`);
        if (objetivo === 'fundar-vila') {
          // Ordem aceita: reúne família/seguidores e parte de verdade.
          const migracao = sim.comunidades.ordemFundarVila(sim, p);
          if (migracao) {
            p.objetivo = null;
            resposta = prefixo +
              `Está bem! Vou reunir ${migracao.membrosIds.length} pessoa(s) ` +
              `e fundar uma nova vila longe daqui. 🧭🏘️`;
          }
        }
        if (p.personalidade.sociavel > 0.4) {
          contouPara = sim.espalharFofoca(
            p, `A voz do céu falou comigo e me pediu para ${descricao}!`, 1);
        }
      } else if (disposicao >= 10) {
        reacao = 'duvidou';
        // Dúvida: objetivo fraco e curto — talvez tente, sem convicção.
        p.objetivo = {
          tipo: objetivo!, descricao, forca: 0.32,
          criadoEm: sim.agora, expiraEm: sim.agora + 2.5,
        };
        resposta = escolher([
          `Hmm… ${descricao}? Não sei se consigo. Vou tentar, mas sem promessas.`,
          'Você fala comigo mesmo ou estou sonhando? …Vou pensar nisso.',
        ], rng);
        sim.lembrar(p, `Uma voz me pediu para ${descricao}. Ainda duvido…`);
        if (p.personalidade.sociavel > 0.55) {
          contouPara = sim.espalharFofoca(
            p, 'Ouvi uma voz estranha… será que era o céu?', 0.5);
        }
      } else {
        reacao = 'recusou';
        resposta = p.fe < 30 && p.inteligencia > 55
          ? 'Não recebo ordens de uma voz. Minha vida é minha.'
          : escolher([
            'Não consigo fazer isso… me perdoe.',
            'Isso não é para mim. Não vou fazer.',
          ], rng);
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) - 5, -100, 100);
        sim.lembrar(p, `Recusei o pedido da voz para ${descricao}.`);
      }
      break;
    }

    case 'aviso': {
      // Avisos divinos do menu pronto: reação real conforme o tipo.
      if (aviso === 'bondade') {
        resposta = prefixo + escolher([
          'Vou ser bom(boa) com todo mundo, prometo.',
          'Está bem… vou dividir o que tenho e ajudar os vizinhos.',
        ], rng);
        p.necessidades.amizade = clamp(p.necessidades.amizade + 10, 0, 100);
        p.fe = clamp(p.fe + 2, 0, 100);
        for (const o of sim.pessoas) {
          if (o.id !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < 130) {
            p.relacoes[o.id] = clamp((p.relacoes[o.id] ?? 0) + 5, -100, 100);
            o.relacoes[p.id] = clamp((o.relacoes[p.id] ?? 0) + 5, -100, 100);
          }
        }
        sim.lembrar(p, 'A voz do céu me pediu para ser bom(boa) com os outros 💛');
      } else if (aviso === 'perigo') {
        resposta = escolher([
          'Lobos?! Vou ficar perto de casa e avisar os outros!',
          'Obrigado(a) pelo aviso! Vou redobrar o cuidado.',
        ], rng);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 14, 0, 100);
        p.perigo = Math.max(p.perigo, 0.55);
        p.acao = 'parado'; p.proxDecisao = sim.agora;
        p.fe = clamp(p.fe + 3, 0, 100);
        sim.lembrar(p, 'A voz do céu me avisou dos lobos 🐺');
        contouPara = sim.espalharFofoca(p, 'A voz do céu avisou: cuidado com os lobos!', 0.7);
      } else if (aviso === 'tempestade') {
        resposta = escolher([
          'Tempestade?! Vou correr para casa e guardar comida!',
          'Vou me abrigar e avisar a vila inteira!',
        ], rng);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 12, 0, 100);
        p.acao = 'parado'; p.proxDecisao = sim.agora; // decide voltar p/ casa
        p.fe = clamp(p.fe + 3, 0, 100);
        sim.lembrar(p, 'A voz do céu avisou que uma tempestade vem aí ⛈️');
        contouPara = sim.espalharFofoca(p, 'A voz do céu avisou: uma tempestade vem aí!', 0.8);
      } else { // observando
        resposta = p.fe > 55
          ? 'Eu sei, Senhor. Tento viver do jeito certo, sob seus olhos.'
          : escolher([
            'Observando…? Isso me deixa arrepiado(a).',
            'Então você vê tudo mesmo? Vou me comportar.',
          ], rng);
        p.fe = clamp(p.fe + 5, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca - 5, 0, 100);
        p.relacaoDeus = clamp((p.relacaoDeus ?? 0) + 3, -100, 100);
        sim.lembrar(p, 'A voz do céu disse que está me observando 👁️');
      }
      break;
    }

    default:
      // Não entendeu: responde com o que sabe da própria vida.
      resposta = prefixo + escolher([
        `Não entendi bem… mas ${estadoResumo(p)}.`,
        `Suas palavras são um mistério para mim. Sou ${nome}, ${NOMES_PROFISSAO[p.profissao].toLowerCase()}.`,
        'Fale mais simples comigo, voz do céu. Pergunte da minha vida ou me peça algo.',
      ], rng);
      break;
  }

  registrar(sim, p, texto, resposta);
  if (intencao !== 'pedido-objetivo' && intencao !== 'comando-divino') {
    sim.lembrar(p, 'Conversei com a voz do céu 💬');
  }
  return {
    resposta, intencao, reacao,
    objetivo: intencao === 'pedido-objetivo' ? objetivo : undefined,
    custoEnergia, contouPara,
  };
}
