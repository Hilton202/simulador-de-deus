// ============================================================
// INTERFACE / UI — Etapa 3.
// Correção pedida pelo Hilton: nada cobrindo o centro da tela.
// O painel vira uma gaveta inferior que começa FECHADA; só um
// botão flutuante no canto (com o ícone da ferramenta atual)
// fica visível. No celular, escolher a ferramenta fecha a gaveta.
// ============================================================
import type { FerramentaTerra } from '../mundo/terreno';
import { PODERES, type PoderId } from '../poderes/poderes';
import type { TipoRecurso } from '../agentes/simulacao';
import { fechaAoEscolherFerramenta, painelComecaAberto } from './layout';

export type Ferramenta =
  | 'camera' | FerramentaTerra | 'pessoa' | 'civilizacao' | 'coelho' | 'lobo' | PoderId;

export const FERRAMENTAS_TERRA: Ferramenta[] = ['criar', 'aumentar', 'elevar', 'abaixar', 'apagar'];
export const FERRAMENTAS_PODER: Ferramenta[] = [
  'sol', 'chuva', 'vento', 'raio', 'terremoto', 'vulcao', 'tsunami',
  'praga', 'cura', 'fertilidade', 'floresta', 'rio', 'recurso', 'bomba',
];
/** Poderes que agem enquanto arrasta (os outros disparam no toque). */
export const PODERES_CONTINUOS: Ferramenta[] = [
  'sol', 'chuva', 'vento', 'cura', 'fertilidade', 'floresta',
];

export interface CallbacksUI {
  aoTrocarFerramenta(f: Ferramenta): void;
  aoTrocarPincel(raio: number): void;
  aoTrocarVelocidade(v: number): void;
  aoTrocarRecurso(tipo: TipoRecurso): void;
  aoNovoMundo(): void;
  aoSalvar(): void;
  aoTrocarQualidade(): string;
  aoCarregar(): void;
  aoCriarVila(): void;
  aoAbrirComunidades(): void;
  aoAbrirReligioes(): void;
  aoAbrirHistoria(): void;
  aoRecolocarMinimapa(): void;
}

interface ItemFerramenta { id: Ferramenta; icone: string; nome: string; custo?: string }
const CATEGORIAS: { id: string; nome: string; itens: ItemFerramenta[] }[] = [
  {
    id: 'terra', nome: '🏝️ Terra', itens: [
      { id: 'camera', icone: '🖐️', nome: 'Câmera' },
      { id: 'criar', icone: '🏝️', nome: 'Criar terra' },
      { id: 'aumentar', icone: '⛰️', nome: 'Aumentar' },
      { id: 'elevar', icone: '⬆️', nome: 'Elevar' },
      { id: 'abaixar', icone: '⬇️', nome: 'Abaixar' },
      { id: 'apagar', icone: '🌊', nome: 'Apagar' },
      { id: 'floresta', icone: '🌲', nome: 'Floresta', custo: '✨6/s' },
      { id: 'rio', icone: '🏞️', nome: 'Criar rio', custo: '✨14' },
    ],
  },
  {
    id: 'vida', nome: '🧍 Vida', itens: [
      { id: 'civilizacao', icone: '🏘️', nome: 'Nova civilização' },
      { id: 'pessoa', icone: '🧍', nome: 'Pessoa' },
      { id: 'coelho', icone: '🐰', nome: 'Coelho' },
      { id: 'lobo', icone: '🐺', nome: 'Lobo' },
    ],
  },
  {
    id: 'poderes', nome: '⚡ Poderes', itens: [
      'sol', 'chuva', 'vento', 'raio', 'terremoto', 'vulcao', 'tsunami',
      'praga', 'cura', 'fertilidade', 'recurso', 'bomba',
    ].map((id) => {
      const info = PODERES[id as PoderId];
      return {
        id: id as Ferramenta, icone: info.icone, nome: info.nome,
        custo: `✨${info.custo}${info.continuo ? '/s' : ''}`,
      };
    }),
  },
];

const RECURSOS: { id: TipoRecurso; rotulo: string }[] = [
  { id: 'comida', rotulo: '🍎 Comida' },
  { id: 'madeira', rotulo: '🪵 Madeira' },
  { id: 'pedra', rotulo: '🪨 Pedra' },
  { id: 'ferro', rotulo: '⛓️ Ferro' },
  { id: 'petroleo', rotulo: '🛢️ Petróleo' },
  { id: 'uranio', rotulo: '☢️ Urânio' },
];

export class UI {
  private relogioEl: HTMLElement;
  private populacaoEl: HTMLElement;
  private energiaEl: HTMLElement;
  private energiaBarraEl: HTMLElement;
  private avisoEl: HTMLElement;
  private painelEl: HTMLElement;
  private botaoFlutuante: HTMLButtonElement;
  private iconeAtualEl: HTMLElement;
  private avisoTimer = 0;
  private botoesFerramenta = new Map<Ferramenta, HTMLButtonElement>();
  private botoesVelocidade = new Map<number, HTMLButtonElement>();
  private botoesRecurso = new Map<TipoRecurso, HTMLButtonElement>();
  private linhaPincel: HTMLElement;
  private linhaRecurso: HTMLElement;
  ferramentaAtual: Ferramenta = 'camera';
  painelAberto = false;

  constructor(private cb: CallbacksUI) {
    const topo = document.getElementById('topo')!;
    this.painelEl = document.getElementById('ferramentas')!;
    const ajuda = document.getElementById('ajuda')!;
    this.avisoEl = document.getElementById('aviso')!;
    this.populacaoEl = document.getElementById('populacao')!;
    this.botaoFlutuante = document.getElementById('botao-ferramentas') as HTMLButtonElement;

    topo.innerHTML = `
      <span id="relogio"></span>
      <span class="velocidades">
        <button data-vel="0" title="Pausar" aria-label="Pausar">⏸️</button>
        <button data-vel="1" class="ativo">1x</button>
        <button data-vel="3">3x</button>
        <button data-vel="5">5x</button>
      </span>`;
    this.relogioEl = topo.querySelector('#relogio')!;
    topo.querySelectorAll<HTMLButtonElement>('[data-vel]').forEach((b) => {
      const v = Number(b.dataset.vel);
      this.botoesVelocidade.set(v, b);
      b.addEventListener('click', () => {
        this.botoesVelocidade.forEach((x) => x.classList.remove('ativo'));
        b.classList.add('ativo');
        this.cb.aoTrocarVelocidade(v);
      });
    });

    this.populacaoEl.innerHTML = `
      <span id="pop-texto">🧍 0</span>
      <span id="energia" title="Energia divina (vem da fé do povo)">
        ✨ <span id="energia-valor">85</span>
        <span class="energia-trilho"><span id="energia-barra"></span></span>
      </span>`;
    this.energiaEl = this.populacaoEl.querySelector('#energia-valor')!;
    this.energiaBarraEl = this.populacaoEl.querySelector('#energia-barra')!;

    this.botaoFlutuante.innerHTML =
      `<span class="flutuante-icone">🖐️</span><span class="flutuante-rotulo">Ferramentas</span>`;
    this.iconeAtualEl = this.botaoFlutuante.querySelector('.flutuante-icone')!;
    this.botaoFlutuante.addEventListener('click', () => this.alternarPainel());
    this.painelAberto = painelComecaAberto(window.innerWidth);
    this.aplicarPainel();

    this.painelEl.innerHTML = `
      <div class="gaveta-cabecalho">
        <div class="abas" role="tablist">
          ${CATEGORIAS.map((c, i) =>
            `<button class="aba${i === 0 ? ' ativa' : ''}" data-aba="${c.id}">${c.nome}</button>`).join('')}
          <button class="aba" data-aba="mundo">🌍 Mundo</button>
        </div>
        <button id="fechar-gaveta" aria-label="Fechar ferramentas">✕</button>
      </div>
      ${CATEGORIAS.map((c, i) =>
        `<div class="grade-ferramentas" data-grade="${c.id}" ${i ? 'hidden' : ''}></div>`).join('')}
      <div class="grade-ferramentas" data-grade="mundo" hidden>
        <button class="ferramenta acao-mundo" id="btn-vila"><span class="icone">🏘️</span><span class="nome">Vila inicial</span></button>
        <button class="ferramenta acao-mundo" id="btn-comunidades"><span class="icone">🏰</span><span class="nome">Comunidades</span></button>
        <button class="ferramenta acao-mundo" id="btn-religioes"><span class="icone">🙏</span><span class="nome">Religiões</span></button>
        <button class="ferramenta acao-mundo" id="btn-historia"><span class="icone">📖</span><span class="nome">História</span></button>
        <button class="ferramenta acao-mundo" id="btn-novo"><span class="icone">🎲</span><span class="nome">Novo mundo</span></button>
        <button class="ferramenta acao-mundo" id="btn-salvar"><span class="icone">💾</span><span class="nome">Salvar</span></button>
        <button class="ferramenta acao-mundo" id="btn-carregar"><span class="icone">📂</span><span class="nome">Carregar</span></button>
        <button class="ferramenta acao-mundo" id="btn-ajuda"><span class="icone">❓</span><span class="nome">Ajuda</span></button>
        <button class="ferramenta acao-mundo" id="btn-qualidade"><span class="icone">📱</span><span class="nome">Qualidade: Celular</span></button>
        <button class="ferramenta acao-mundo" id="btn-minimapa"><span class="icone">🗺️</span><span class="nome">Recolocar minimapa</span></button>
      </div>
      <div id="linha-recurso" hidden>
        <span>⛏️ Recurso:</span>
        <span class="chips-recurso">
          ${RECURSOS.map((r) =>
            `<button class="chip-recurso${r.id === 'comida' ? ' ativo' : ''}" data-recurso="${r.id}">${r.rotulo}</button>`).join('')}
        </span>
      </div>
      <div id="linha-pincel" style="display:none">
        <span>🖌️ Pincel</span>
        <input id="tamanho-pincel" type="range" min="18" max="150" value="55" aria-label="Tamanho do pincel" />
        <span id="valor-pincel">55</span>
      </div>`;
    this.linhaPincel = this.painelEl.querySelector('#linha-pincel')!;
    this.linhaRecurso = this.painelEl.querySelector('#linha-recurso')!;

    for (const categoria of CATEGORIAS) {
      const grade = this.painelEl.querySelector(`[data-grade="${categoria.id}"]`)!;
      for (const item of categoria.itens) {
        const b = document.createElement('button');
        b.className = 'ferramenta' + (item.id === 'camera' ? ' ativa' : '');
        b.dataset.ferramenta = item.id;
        b.innerHTML = `<span class="icone">${item.icone}</span><span class="nome">${item.nome}</span>` +
          (item.custo ? `<span class="custo">${item.custo}</span>` : '');
        b.addEventListener('click', () => this.selecionarFerramenta(item.id));
        this.botoesFerramenta.set(item.id, b);
        grade.appendChild(b);
      }
    }
    this.painelEl.querySelectorAll<HTMLButtonElement>('.aba').forEach((aba) => {
      aba.addEventListener('click', () => {
        this.painelEl.querySelectorAll('.aba').forEach((x) => x.classList.toggle('ativa', x === aba));
        this.painelEl.querySelectorAll<HTMLElement>('[data-grade]').forEach((grade) => {
          grade.hidden = grade.dataset.grade !== aba.dataset.aba;
        });
      });
    });
    this.painelEl.querySelector('#fechar-gaveta')!
      .addEventListener('click', () => this.alternarPainel(false));

    const slider = this.painelEl.querySelector<HTMLInputElement>('#tamanho-pincel')!;
    const valor = this.painelEl.querySelector('#valor-pincel')!;
    slider.addEventListener('input', () => {
      valor.textContent = slider.value;
      this.cb.aoTrocarPincel(Number(slider.value));
    });
    this.painelEl.querySelectorAll<HTMLButtonElement>('[data-recurso]').forEach((b) => {
      const tipo = b.dataset.recurso as TipoRecurso;
      this.botoesRecurso.set(tipo, b);
      b.addEventListener('click', () => {
        this.botoesRecurso.forEach((x) => x.classList.toggle('ativo', x === b));
        this.cb.aoTrocarRecurso(tipo);
      });
    });
    const fecharEAbrir = (fn: () => void) => () => { this.alternarPainel(false); fn(); };
    this.painelEl.querySelector('#btn-vila')!.addEventListener('click', fecharEAbrir(() => this.cb.aoCriarVila()));
    this.painelEl.querySelector('#btn-comunidades')!.addEventListener('click', fecharEAbrir(() => this.cb.aoAbrirComunidades()));
    this.painelEl.querySelector('#btn-religioes')!.addEventListener('click', fecharEAbrir(() => this.cb.aoAbrirReligioes()));
    this.painelEl.querySelector('#btn-historia')!.addEventListener('click', fecharEAbrir(() => this.cb.aoAbrirHistoria()));
    this.painelEl.querySelector('#btn-novo')!.addEventListener('click', fecharEAbrir(() => this.cb.aoNovoMundo()));
    this.painelEl.querySelector('#btn-salvar')!.addEventListener('click', fecharEAbrir(() => this.cb.aoSalvar()));
    const btnQualidade = this.painelEl.querySelector('#btn-qualidade') as HTMLButtonElement;
    btnQualidade.addEventListener('click', () => {
      const rotulo = this.cb.aoTrocarQualidade();
      btnQualidade.innerHTML = `<span class="icone">${rotulo.includes('PC') ? '💻' : '📱'}</span><span class="nome">Qualidade: ${rotulo}</span>`;
    });
    this.painelEl.querySelector('#btn-carregar')!.addEventListener('click', fecharEAbrir(() => this.cb.aoCarregar()));
    this.painelEl.querySelector('#btn-minimapa')!.addEventListener('click', fecharEAbrir(() => this.cb.aoRecolocarMinimapa()));
    this.painelEl.querySelector('#btn-ajuda')!.addEventListener('click', () => {
      this.alternarPainel(false);
      ajuda.classList.add('visivel');
    });

    ajuda.innerHTML = `
      <h2>🌍 Simulador de Deus — Etapa 9: Calendário e mundo inteiro!</h2>
      <h3>📅 O tempo e a evolução (dúvida do teste!)</h3>
      <ul>
        <li><b>📅 Calendário de verdade, começando do Ano 0:</b> dias, meses e anos passam no topo (ex.: <b>Ano 0 · 15 de março · Primavera</b>), com as estações ligadas aos meses. <b>1 ano do calendário = 1 ano de vida</b> das pessoas. Velocidades: <b>⏸️ pausa, 1x, 3x e 5x</b> (máxima 5x, para acompanhar a história de perto). A <b>1x</b> um ano leva <b>2 minutos</b> — dá para assistir o dia a dia; a <b>3x</b>, 40 segundos; a <b>5x</b>, 24 segundos por ano, uma geração em ~10 minutos.</li>
        <li>A civilização evolui devagar, <b>cerca de 100 anos por era</b>: Medieval → <b>Renascimento ~ano 100</b> → <b>Industrial ~ano 200</b> → <b>Moderna (prédios!) ~ano 300</b> → <b>Futura ~ano 400</b>. Governo (reino/república), templo, estradas, barcos e comércio aparecem bem antes — são vida social, não tecnologia.</li>
        <li><b>Não precisa depositar recurso</b> para evoluir — o povo produz ferro e pedra sozinho. Depositar ⛓️ ferro/🛢️ petróleo/☢️ urânio só <b>acelera</b>.</li>
        <li>No painel 🏰 Comunidades, cada vila mostra a <b>barra da era e o que falta</b> para a próxima. Quando algo grande acontece (era nova, estrada, coroação, guerra), aparece um <b>aviso tocável</b> — toque e a câmera voa até lá.</li>
        <li><b>Estradas, navios, carros e aviões</b> aparecem quando existem <b>duas comunidades</b> para ligar. Monte outra civilização em outra ilha!</li>
      </ul>
      <h3>🏘️ Monte civilizações diferentes</h3>
      <ul>
        <li>🧍 Vida → <b>🏘️ Nova civilização</b>: toque em qualquer terra (até ilha distante!) e nasce uma vila completa ali. Se tocar na água/montanha, o jogo planta no ponto bom mais perto e avisa.</li>
        <li><b>👥 População em camadas:</b> centenas de pessoas individuais com nome/ficha/conversa + <b>população de fundo</b> de milhares por cidade, rumo a <b>100 mil habitantes</b> no mundo. 100 mil bonequinhos individuais travariam qualquer celular — é assim que jogos de simulação fazem. No topo: total + individuais.</li>
        <li><b>⛵ Água é barreira:</b> ninguém anda sobre rio/mar. O povo contorna, constrói <b>canoas/barcos</b>, <b>pontes</b> sobre rios estreitos e <b>portos</b> na costa. Comércio, migração e guerra atravessam navegando.</li>
        <li><b>⏳ Ritmo realista:</b> cada era leva <b>~100 anos</b>. Comércio e cidade grande aceleram um pouco; guerra e praga atrasam. A <b>5x</b> uma era inteira passa em <b>~40 minutos</b> assistindo — história para acompanhar, não para pular.</li>
        <li><b>🗺️ Mapa todo explorável:</b> afaste o zoom até o mapa inteiro caber na tela, arraste até qualquer canto, toque no <b>minimapa</b> para voar até lá ou use <b>"Ver mapa inteiro"</b>. Com barcos, colonos fundam vilas em <b>outras ilhas</b> sozinhos ao longo dos séculos.</li>
        <li><b>⠿ Minimapa arrastável:</b> segure a alça <b>"⠿ Mapa"</b> (ou arraste o próprio mapa) e leve o minimapa para <b>qualquer lugar da tela</b> — ele fica onde você deixar, mesmo fechando o jogo. Toque curto no mapa continua voando a câmera. Se ele se perder, 🌍 Mundo → <b>🗺️ Recolocar minimapa</b> traz de volta.</li>
        <li><b>🏙️ Cidades organizadas:</b> praça central, ruas, bairros, mercado no centro, fazenda na terra boa, fábrica longe das casas, prédios no centro. <b>Comércio</b> por estrada (caravanas) e pelo mar (navios), com preços por escassez e especialização.</li>
        <li><b>😡 Opinião de governo:</b> imposto alto, fome, desemprego e guerra derrubam a aprovação → protesto, <b>golpe com apoio de outra vila</b>, <b>secessão</b> e até <b>guerra civil</b>. Veja aprovação/rotas/balanço em 🏰 Comunidades.</li>
        <li>Ou coloque <b>3+ pessoas juntas</b> longe de tudo com a ferramenta 🧍 Pessoa: elas fundam um povoado sozinhas.</li>
      </ul>
      <h3>⚔️ Diplomacia e guerra</h3>
      <ul>
        <li>Comunidades têm <b>relações</b>: comércio e mesma fé aproximam; fé rival, vizinhança apertada e guerras passadas afastam. Veja no painel 🏰 Comunidades.</li>
        <li>Relações boas viram <b>🤝 aliança</b> (comércio e defesa mútua); relações péssimas podem virar <b>⚔️ guerra</b> — soldados marcham, lutam no mapa, e o vencedor saqueia e faz o perdedor <b>vassalo</b> (paga tributo) ou o absorve.</li>
        <li>Povo infeliz pode dar <b>golpe 😡</b>: depõe o líder e às vezes troca o governo (reino ↔ república).</li>
        <li>No painel de cada comunidade: <b>🕊️ Forçar paz</b> (✨25) e <b>⚔️ Incitar guerra</b> (✨35) — ordens suas, custando energia divina.</li>
      </ul>
      <h3>🏘️ Comunidades com autonomia</h3>
      <ul>
        <li>Cada vila é uma <b>comunidade</b> com nome, líder, tesouro, felicidade e era. Veja tudo em 🌍 Mundo → <b>🏰 Comunidades</b> (com botão <b>🗺️ Ver no mapa</b>).</li>
        <li>Se o povo estiver <b>infeliz</b> (fome, medo, conflito de fé, vila apertada), um grupo <b>parte sozinho</b> e funda uma vila nova. Você também pode mandar: 💬 Conversar → 🎯 <b>"🧭 Funde uma nova vila"</b>.</li>
        <li>Vila que cresce vira <b>cidade</b> e depois escolhe: <b>👑 Reino</b> (rei/rainha com herdeiro) ou <b>🗳️ República</b> (eleição com candidatos e propostas — o voto depende das necessidades de cada um).</li>
        <li><b>Impostos</b> enchem o tesouro e pagam obras; imposto alto + desigualdade geram <b>revolta 😡</b>.</li>
      </ul>
      <h3>🏭 Eras, cidades e economia</h3>
      <ul>
        <li>Cada comunidade avança de era: <b>🏰 Medieval → 🎨 Renascimento → 🏭 Industrial → 🏙️ Moderna → 🚀 Futura</b>, conforme população, conhecimento e recursos. <b>Dar ferro/petróleo/urânio acelera!</b></li>
        <li>Constroem <b>mercado, fazenda, oficina, porto, fábrica, usina, prédios</b> e ligam-se por <b>estradas</b>, com <b>navios, carros e aviões</b> de comércio. Preços sobem e descem com a escassez.</li>
        <li>Cidade Moderna/Futura com urânio pode construir <b>bomba nuclear ☢️</b>. Detone com o poder ☢️ em ⚡ Poderes — destruição e <b>radiação</b> que adoece quem ficar na zona.</li>
      </ul>
      <h3>🙏 Religião nasce do que você faz</h3>
      <h3>🙏 Religião nasce do que você faz</h3>
      <ul>
        <li>Quem presencia um poder seu interpreta como <b>milagre, castigo ou coincidência</b>, conforme a fé e o conhecimento.</li>
        <li>Quem tem fé forte e memória de milagre pode virar <b>profeta</b> e fundar uma <b>religião</b> com nome, dogmas e rituais. Fiéis juntam madeira e pedra e erguem um <b>templo 🏛️</b>.</li>
        <li>Céticos inteligentes podem virar <b>ateus 🧠</b> — debatem com os fiéis e <b>não geram energia</b> para você.</li>
        <li>Religiões grandes podem <b>rachar (cisma 💔)</b> e rivais intolerantes <b>brigam</b> na vila.</li>
        <li>A <b>fé dos fiéis e os rituais</b> geram sua ✨ energia divina. Veja tudo em 🌍 Mundo → <b>🙏 Religiões</b> e <b>📖 História</b>.</li>
      </ul>
      <h3>💬 Fale com os personagens</h3>
      <ul>
        <li>Toque numa pessoa (🖐️ Câmera): a ficha já mostra <b>inteligência, ouro, fé, saúde</b> e necessidades de cara.</li>
        <li>Em <b>💬 Conversar</b>, toque nas <b>mensagens prontas</b> por categoria: 👋 Conversar, 🎯 Pedidos, 🎁 Dádivas e ⚠️ Avisos. Escrever texto é opcional.</li>
        <li>Pedidos como <b>"fique rico"</b> ou "espalhe minha palavra" viram <b>objetivo</b> — se a pessoa aceitar. Pode também <b>duvidar ou recusar</b>.</li>
        <li><b>Te dou ouro / te curo / te dou sabedoria / te abençoo</b> alteram o mundo e custam ✨ energia.</li>
      </ul>
      <p>Toque no botão <b>🛠️ Ferramentas</b> no canto para abrir a gaveta.
      Ela fecha sozinha ao escolher, para o mundo ficar visível.</p>
      <h3>⚡ Poderes de deus</h3>
      <ul>
        <li><b>☀️ Sol, 🌧️ Chuva, 💨 Vento</b> — clima na área do pincel. Chuva molha a terra, ajuda a comida e manda o povo procurar abrigo.</li>
        <li><b>⚡ Raio, 🌍 Terremoto, 🌋 Vulcão, 🌊 Tsunami</b> — desastres no ponto tocado. Derrubam casas e assustam quem vê.</li>
        <li><b>🦠 Praga</b> adoece e se espalha entre vizinhos; <b>💚 Cura</b> resolve na área.</li>
        <li><b>🌱 Fertilidade</b> faz terra, gente e animais florescerem; <b>🌲 Floresta</b> planta árvores; <b>🏞️ Rio</b> escava um rio até o mar.</li>
        <li><b>⛏️ Recurso</b> deposita comida, madeira, pedra, ferro, petróleo ou urânio para o povo coletar.</li>
      </ul>
      <p>Os poderes custam <b>✨ energia divina</b> (barra no topo), que regenera
      com a <b>fé do povo</b>: mais gente e mais fé, mais energia. Quem presencia
      um poder guarda na memória — milagre, castigo ou coincidência.</p>
      <h3>🧍 Vida e terra</h3>
      <ul>
        <li><b>🧍 Pessoa / 🐰 Coelho / 🐺 Lobo</b> — toque no mapa para colocar.</li>
        <li>Com a <b>🖐️ Câmera</b>, toque numa pessoa para ver a ficha dela.</li>
        <li><b>🏝️ Criar terra, ⛰️ Aumentar, ⬆️ Elevar, ⬇️ Abaixar, 🌊 Apagar</b> moldam as ilhas.</li>
      </ul>
      <h3>📱 Celular / 🖱️ Computador</h3>
      <ul>
        <li><b>Um dedo / clique esquerdo</b> usa a ferramenta. <b>Dois dedos</b>: pinça = zoom, girar = câmera, arrastar = mover.</li>
        <li>No computador, <b>botão direito</b> gira, <b>roda</b> dá zoom, <b>WASD</b> move.</li>
      </ul>
      <p><b>📅 Calendário do Ano 0</b> no topo (dia · mês · estação). Velocidades: ⏸️ pausa, 1x, 3x e 5x (1 ano = 2 min a 1x, 24s a 5x). <b>📱 No celular, jogue com a tela deitada.</b></p>
      <button id="fechar-ajuda">Entendi, vamos criar! ✨</button>`;
    ajuda.querySelector('#fechar-ajuda')!.addEventListener('click', () => ajuda.classList.remove('visivel'));
  }

  private aplicarPainel() {
    this.painelEl.classList.toggle('aberto', this.painelAberto);
    this.botaoFlutuante.classList.toggle('aberto', this.painelAberto);
    this.botaoFlutuante.setAttribute('aria-expanded', String(this.painelAberto));
  }

  alternarPainel(abrir?: boolean) {
    this.painelAberto = abrir ?? !this.painelAberto;
    this.aplicarPainel();
  }

  selecionarFerramenta(f: Ferramenta) {
    this.ferramentaAtual = f;
    this.botoesFerramenta.forEach((x, id) => x.classList.toggle('ativa', id === f));
    const item = CATEGORIAS.flatMap((c) => c.itens).find((i) => i.id === f);
    if (item) this.iconeAtualEl.textContent = item.icone;
    this.botaoFlutuante.title = item ? `Ferramenta atual: ${item.nome}. Toque para trocar.` : 'Ferramentas';
    const usaPincel = FERRAMENTAS_TERRA.includes(f) || FERRAMENTAS_PODER.includes(f);
    this.linhaPincel.style.display = usaPincel ? 'flex' : 'none';
    this.linhaRecurso.hidden = f !== 'recurso';
    this.cb.aoTrocarFerramenta(f);
    if (fechaAoEscolherFerramenta(window.innerWidth, window.innerHeight)) this.alternarPainel(false);
  }

  atualizarRelogio(dataCalendario: string) {
    // 📅 Calendário de verdade a partir do Ano 0 (pedido do Hilton)
    this.relogioEl.innerHTML = dataCalendario.replace(
      /(Ano \d+)/, '<b style="font-size:1.22em;color:#ffe27a">$1</b>');
  }

  atualizarPopulacao(pessoas: number, coelhos: number, lobos: number,
    nascimentos: number, mortes: number, populacaoTotal = pessoas) {
    const texto = this.populacaoEl.querySelector('#pop-texto');
    if (texto) {
      const total = populacaoTotal >= 10000
        ? `${(populacaoTotal / 1000).toFixed(1).replace('.', ',')} mil`
        : String(Math.round(populacaoTotal));
      texto.innerHTML =
        `<span id="pop-principal">👥 ${total} hab. · 🧍 ${pessoas}</span>`
        + `<span id="pop-detalhe">🐰 ${coelhos} · 🐺 ${lobos} · 👶 ${nascimentos} · 🕊️ ${mortes}</span>`;
    }
  }

  atualizarEnergia(energia: number, energiaMax: number) {
    this.energiaEl.textContent = String(Math.floor(energia));
    this.energiaBarraEl.style.width =
      `${Math.max(0, Math.min(100, (energia / energiaMax) * 100))}%`;
    for (const [id, botao] of this.botoesFerramenta) {
      if (id in PODERES) {
        const info = PODERES[id as PoderId];
        botao.classList.toggle('sem-energia', energia < info.custo);
      }
    }
  }

  private aoClicarAviso: (() => void) | null = null;

  mostrarAviso(texto: string, aoClicar?: () => void) {
    this.avisoEl.textContent = texto;
    this.aoClicarAviso = aoClicar ?? null;
    this.avisoEl.style.pointerEvents = aoClicar ? 'auto' : 'none';
    this.avisoEl.style.cursor = aoClicar ? 'pointer' : 'default';
    this.avisoEl.onclick = aoClicar
      ? () => { this.avisoEl.classList.remove('visivel'); aoClicar(); }
      : null;
    this.avisoEl.classList.add('visivel');
    window.clearTimeout(this.avisoTimer);
    this.avisoTimer = window.setTimeout(() => this.avisoEl.classList.remove('visivel'),
      aoClicar ? 6500 : 3400);
  }
}
