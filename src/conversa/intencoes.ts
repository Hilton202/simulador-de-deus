// ============================================================
// CONVERSA / INTENÇÕES — entende o texto livre do deus em pt-BR.
// Motor 100% local (sem API): normaliza o texto (minúsculas,
// sem acentos) e procura padrões de intenção. É simples de
// propósito: rápido, grátis e funciona offline no celular.
// Um modelo de linguagem pode entrar depois pelo provedor
// remoto (ver provedor.ts), sem mudar esta interface.
// ============================================================
import type { Profissao, TipoObjetivo } from '../agentes/pessoa';

export type Intencao =
  | 'saudacao' | 'despedida' | 'elogio' | 'promessa' | 'ameaca'
  | 'pergunta-identidade' | 'pergunta-estado' | 'pergunta-trabalho'
  | 'pergunta-fe' | 'pergunta-familia' | 'pergunta-objetivo'
  | 'pergunta-comunidade'
  | 'pedido-objetivo' | 'pedido-profissao' | 'comando-divino'
  | 'aviso' | 'desconhecido';

export type DadivaDivina = 'ouro' | 'cura' | 'sabedoria' | 'bencao';
export type TipoAviso = 'bondade' | 'perigo' | 'tempestade' | 'observando';

export interface MensagemInterpretada {
  intencao: Intencao;
  objetivo?: TipoObjetivo;
  profissao?: Profissao;
  dadiva?: DadivaDivina;
  aviso?: TipoAviso;
}

/** "Você está bem?" -> "voce esta bem" (para casar padrões sem acento) */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const tem = (t: string, ...trechos: string[]) =>
  trechos.some((trecho) => t.includes(trecho));

/** Objetivos que o deus pode pedir, com as palavras que os revelam */
const OBJETIVOS: [TipoObjetivo, string[]][] = [
  // Fundar vila vem antes de "fugir" (frases parecidas)
  ['fundar-vila', ['funde uma nova vila', 'fundar uma nova vila', 'funde uma vila',
    'crie uma nova vila', 'crie uma vila', 'nova vila', 'nova comunidade',
    'mudem se para longe', 'mude se para longe', 'fundem uma vila',
    'construa uma nova vila', 'comece uma vila']],
  ['riqueza', ['fique rico', 'ficar rico', 'seja rico', 'enriqueca', 'ganhe ouro',
    'ganhe dinheiro', 'junte ouro', 'acumule riqueza', 'quero que voce fique rico']],
  ['familia', ['tenha filhos', 'tenha um filho', 'forme familia', 'case', 'casar',
    'arrume um amor', 'encontre um amor', 'tenha familia', 'seja pai', 'seja mae']],
  ['conhecimento', ['aprenda', 'estude', 'seja sabio', 'busque conhecimento',
    'fique inteligente', 'ensine', 'aprenda tudo']],
  ['casa', ['construa uma casa', 'construa sua casa', 'faca uma casa',
    'tenha uma casa', 'construa um lar']],
  ['felicidade', ['seja feliz', 'fique feliz', 'aproveite a vida', 'divirta se',
    'seja alegre']],
  ['descanso', ['descanse', 'pare de trabalhar', 'nao trabalhe', 'relaxe',
    'tire ferias', 'durma mais']],
  ['fugir', ['fuja', 'va embora', 'saia da vila', 'abandone a vila',
    'fuja da vila', 'parta', 'viaje para longe']],
  ['trabalho', ['trabalhe mais', 'trabalhe duro', 'se esforce', 'produza mais',
    'trabalhe']],
  ['fe', ['tenha fe', 'acredite em mim', 'me adore', 'reze', 'ore',
    'espalhe minha palavra', 'seja meu profeta', 'fale de mim']],
];

const PROFISSOES: [Profissao, string[]][] = [
  ['coletor', ['coletor', 'coletora', 'colha frutas', 'colete']],
  ['lenhador', ['lenhador', 'lenhadora', 'corte madeira', 'corte arvores']],
  ['pescador', ['pescador', 'pescadora', 'pesque', 'va pescar']],
  ['construtor', ['construtor', 'construtora', 'construa casas']],
  ['fazendeiro', ['fazendeiro', 'fazendeira', 'plante comida', 'cuide da fazenda']],
  ['ferreiro', ['ferreiro', 'ferreira', 'forje ferro', 'trabalhe com ferro']],
  ['comerciante', ['comerciante', 'venda no mercado', 'comercie']],
  ['marinheiro', ['marinheiro', 'marinheira', 'navegue', 'trabalhe no porto']],
  ['operario', ['operario', 'operaria', 'trabalhe na fabrica']],
  ['cientista', ['cientista', 'faca ciencia', 'pesquise no laboratorio']],
];

export function interpretar(textoOriginal: string): MensagemInterpretada {
  const t = normalizar(textoOriginal);
  if (!t) return { intencao: 'desconhecido' };

  // Dádivas diretas primeiro: "te dou ouro" altera o mundo de verdade.
  if (tem(t, 'te dou ouro', 'dou ouro', 'ouro para voce', 'receba ouro', 'tome ouro')) {
    return { intencao: 'comando-divino', dadiva: 'ouro' };
  }
  if (tem(t, 'te curo', 'vou te curar', 'seja curado', 'seja curada', 'curo voce')) {
    return { intencao: 'comando-divino', dadiva: 'cura' };
  }
  if (tem(t, 'te dou sabedoria', 'dou sabedoria', 'receba sabedoria',
    'te dou inteligencia', 'seja mais inteligente')) {
    return { intencao: 'comando-divino', dadiva: 'sabedoria' };
  }
  if (tem(t, 'te abencoo', 'te abencoe', 'minha bencao', 'seja abencoado',
    'seja abencoada', 'receba minha bencao')) {
    return { intencao: 'comando-divino', dadiva: 'bencao' };
  }

  // Avisos divinos (menu de mensagens prontas, Etapa 5)
  if (tem(t, 'seja bom', 'seja boa', 'seja gentil', 'ajude os outros',
    'trate bem')) {
    return { intencao: 'aviso', aviso: 'bondade' };
  }
  if (tem(t, 'cuidado com os lobos', 'cuidado com o lobo', 'lobos por perto',
    'perigo por perto')) {
    return { intencao: 'aviso', aviso: 'perigo' };
  }
  if (tem(t, 'tempestade vem', 'vem tempestade', 'vem uma tempestade',
    'chuva forte vem')) {
    return { intencao: 'aviso', aviso: 'tempestade' };
  }
  if (tem(t, 'estou te observando', 'estou observando voce', 'eu te vejo',
    'meus olhos estao em voce')) {
    return { intencao: 'aviso', aviso: 'observando' };
  }

  // Perguntas sobre a pessoa (respondidas com o estado real dela)
  if (tem(t, 'quem e voce', 'seu nome', 'como voce se chama', 'quantos anos')) {
    return { intencao: 'pergunta-identidade' };
  }
  if (tem(t, 'como voce esta', 'voce esta bem', 'ta bem', 'como vai',
    'como se sente', 'esta feliz', 'esta com fome', 'esta cansado', 'esta cansada')) {
    return { intencao: 'pergunta-estado' };
  }
  if (tem(t, 'o que voce faz', 'qual seu trabalho', 'sua profissao',
    'voce trabalha', 'com o que trabalha')) {
    return { intencao: 'pergunta-trabalho' };
  }
  if (tem(t, 'voce acredita', 'acredita em deus', 'acredita em mim',
    'sua fe', 'voce reza', 'quem sou eu')) {
    return { intencao: 'pergunta-fe' };
  }
  if (tem(t, 'sua familia', 'seus filhos', 'voce e casado', 'voce e casada',
    'tem filhos', 'seus pais', 'sua mae', 'seu pai', 'seu amor', 'sua esposa', 'seu marido')) {
    return { intencao: 'pergunta-familia' };
  }
  if (tem(t, 'seu objetivo', 'o que voce quer', 'seus sonhos', 'seu sonho',
    'maior sonho', 'o que deseja', 'o que voce deseja')) {
    return { intencao: 'pergunta-objetivo' };
  }
  if (tem(t, 'sua vila', 'sua comunidade', 'onde voce mora', 'sua cidade',
    'quem manda', 'seu lider', 'seu rei', 'sua rainha', 'seu prefeito',
    'seu presidente', 'seu reino', 'sua republica')) {
    return { intencao: 'pergunta-comunidade' };
  }

  // Pedidos que viram objetivo (profissão antes de objetivo genérico)
  if (tem(t, 'vire', 'seja', 'mude', 'troque', 'trabalhe como', 'quero que voce')) {
    for (const [profissao, palavras] of PROFISSOES) {
      if (tem(t, ...palavras)) return { intencao: 'pedido-profissao', profissao };
    }
  }
  for (const [objetivo, palavras] of OBJETIVOS) {
    if (tem(t, ...palavras)) return { intencao: 'pedido-objetivo', objetivo };
  }

  if (tem(t, 'vou te ajudar', 'te protejo', 'prometo', 'cuidarei de voce',
    'estou com voce', 'nao tema', 'fique tranquilo', 'fique tranquila')) {
    return { intencao: 'promessa' };
  }
  if (tem(t, 'vou te punir', 'te castigo', 'se nao obedecer', 'ira divina',
    'vou destruir', 'tenha medo')) {
    return { intencao: 'ameaca' };
  }
  if (tem(t, 'parabens', 'muito bem', 'estou orgulhoso', 'estou orgulhosa',
    'voce e especial', 'te amo', 'gosto de voce')) {
    return { intencao: 'elogio' };
  }
  if (tem(t, 'tchau', 'adeus', 'ate logo', 'vou embora agora')) {
    return { intencao: 'despedida' };
  }
  if (tem(t, 'ola', 'oi', 'bom dia', 'boa tarde', 'boa noite', 'salve',
    'escute', 'ouca', 'preste atencao')) {
    return { intencao: 'saudacao' };
  }
  return { intencao: 'desconhecido' };
}
