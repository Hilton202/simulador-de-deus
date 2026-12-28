// ============================================================
// CONVERSA / OPÇÕES PRONTAS — Etapa 5 (feedback do Hilton):
// a mensagem de texto livre não funcionou bem no iPhone dele,
// então a conversa vira um MENU de mensagens prontas, tocáveis,
// organizadas por categoria. Cada opção é um texto que o motor
// de intenções (intencoes.ts) já entende — obedecer/duvidar/
// recusar, memória, fofoca e custo de energia continuam iguais.
// O campo de texto livre continua como extra opcional.
// ============================================================

export interface OpcaoMensagem {
  /** Rótulo do botão (curto, tocável) */
  rotulo: string;
  /** Texto enviado ao motor de conversa */
  texto: string;
  /** Custo em energia divina, quando é dádiva */
  custoEnergia?: number;
}

export interface CategoriaMensagem {
  id: string;
  nome: string;
  opcoes: OpcaoMensagem[];
}

export const CATEGORIAS_MENSAGEM: CategoriaMensagem[] = [
  {
    id: 'conversar', nome: '👋 Conversar', opcoes: [
      { rotulo: 'Quem é você?', texto: 'Quem é você?' },
      { rotulo: 'Como você está?', texto: 'Como você está?' },
      { rotulo: 'O que você faz?', texto: 'O que você faz?' },
      { rotulo: 'Me conta da sua família', texto: 'Me conta da sua família' },
      { rotulo: 'Você acredita em deus?', texto: 'Você acredita em deus?' },
      { rotulo: 'Qual é o seu maior sonho?', texto: 'Qual é o seu maior sonho?' },
      { rotulo: '🏘️ Como é a sua vila?', texto: 'Como é a sua vila?' },
      { rotulo: 'Olá!', texto: 'Olá!' },
      { rotulo: 'Parabéns, estou orgulhoso de você', texto: 'Parabéns, estou orgulhoso de você' },
    ],
  },
  {
    id: 'pedidos', nome: '🎯 Pedidos', opcoes: [
      { rotulo: '💰 Fique rico', texto: 'Quero que você fique rico' },
      { rotulo: '👶 Tenha filhos', texto: 'Tenha filhos' },
      { rotulo: '💍 Case-se', texto: 'Case e forme família' },
      { rotulo: '🪓 Trabalhe mais', texto: 'Trabalhe mais' },
      { rotulo: '😴 Descanse', texto: 'Descanse, pare de trabalhar' },
      { rotulo: '🏠 Construa uma casa', texto: 'Construa uma casa' },
      { rotulo: '📚 Aprenda e ensine', texto: 'Aprenda e ensine os outros' },
      { rotulo: '😊 Seja feliz', texto: 'Seja feliz' },
      { rotulo: '🙏 Espalhe minha palavra', texto: 'Espalhe minha palavra' },
      { rotulo: '🍎 Vire coletor', texto: 'Vire coletor' },
      { rotulo: '🪵 Vire lenhador', texto: 'Vire lenhador' },
      { rotulo: '🎣 Vire pescador', texto: 'Vire pescador' },
      { rotulo: '🔨 Vire construtor', texto: 'Vire construtor' },
      { rotulo: '🏃 Fuja da vila', texto: 'Fuja da vila' },
      { rotulo: '🧭 Funde uma nova vila', texto: 'Funde uma nova vila' },
      { rotulo: '🌾 Vire fazendeiro', texto: 'Vire fazendeiro' },
      { rotulo: '⚒️ Vire ferreiro', texto: 'Vire ferreiro' },
      { rotulo: '🧺 Vire comerciante', texto: 'Vire comerciante' },
      { rotulo: '🔬 Vire cientista', texto: 'Vire cientista' },
    ],
  },
  {
    id: 'dadivas', nome: '🎁 Dádivas', opcoes: [
      { rotulo: '🪙 Te dou ouro', texto: 'Te dou ouro', custoEnergia: 8 },
      { rotulo: '💚 Te curo', texto: 'Te curo', custoEnergia: 8 },
      { rotulo: '🧠 Te dou sabedoria', texto: 'Te dou sabedoria', custoEnergia: 10 },
      { rotulo: '✨ Te abençoo', texto: 'Te abençoo', custoEnergia: 5 },
    ],
  },
  {
    id: 'avisos', nome: '⚠️ Avisos', opcoes: [
      { rotulo: '💛 Seja bom com os outros', texto: 'Seja bom com os outros' },
      { rotulo: '🐺 Cuidado com os lobos', texto: 'Cuidado com os lobos' },
      { rotulo: '⛈️ Uma tempestade vem aí', texto: 'Uma tempestade vem aí' },
      { rotulo: '👁️ Eu estou te observando', texto: 'Eu estou te observando' },
      { rotulo: '🕊️ Não tema, estou com você', texto: 'Não tema, estou com você' },
    ],
  },
];

/** Todas as opções prontas (para testes e contagem). */
export const TODAS_OPCOES: OpcaoMensagem[] =
  CATEGORIAS_MENSAGEM.flatMap((c) => c.opcoes);
