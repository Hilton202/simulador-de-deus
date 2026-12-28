// ============================================================
// SIMULADOR DE DEUS — Etapa 10: minimapa arrastável!
// (Etapa 9: calendário do Ano 0, mapa inteiro, evolução
// ~100 anos/era e celular deitado.)
// main.ts liga tudo: cena 3D, terreno, mar, árvores, tempo,
// câmera, interface recolhível, SIMULAÇÃO de pessoas/animais,
// os PODERES de deus, a CONVERSA por mensagens prontas e a
// RELIGIÃO (profetas, templos, cismas, ateus, livro de história) e
// as COMUNIDADES (vilas autônomas, reino/república, eras, economia,
// estradas/veículos e bomba nuclear com radiação).
// Os módulos ficam separados por assunto:
//   src/mundo/      terreno, mar, árvores, tempo (dia/estações)
//   src/agentes/    pessoas, animais, IA por utilidade, desenho
//   src/poderes/    poderes/clima (lógica) + efeitos visuais
//   src/conversa/   intenções, opções prontas, respostas, provedor
//   src/religiao/   fé, profetas, dogmas, templos, história
//   src/interface/  câmera, UI em gaveta, ficha, chat e painel
//   src/comunidades/ vilas autônomas, governos, eras, economia, desenho
//   src/politica/   (etapa 7) diplomacia e guerras entre comunidades
// ============================================================
import * as THREE from 'three';
import { Terreno, LARGURA, PROFUNDIDADE, type FerramentaTerra } from './mundo/terreno';
import { Mar } from './mundo/mar';
import { Arvores } from './mundo/arvores';
import { Tempo } from './mundo/tempo';
import { SEGUNDOS_POR_ANO, formatarDataTopo, normalizarVelocidade } from './mundo/calendario';
import { devePedirGirarCelular } from './interface/layout';
import {
  CHAVE_PREFERENCIAS_UI, arrastarMinimapa, ehArrasto,
  posicaoMinimapaPx, restaurarPosicaoMinimapa,
  serializarPosicaoMinimapa, type PosicaoMinimapa, type SafeArea,
} from './interface/minimapa-arrastavel';
import { CameraOrbital } from './interface/camera';
import {
  UI, FERRAMENTAS_TERRA, FERRAMENTAS_PODER, PODERES_CONTINUOS, type Ferramenta,
} from './interface/ui';
import { Poderes, type PoderId } from './poderes/poderes';
import { EfeitosPoderes } from './poderes/efeitos';
import type { TipoRecurso } from './agentes/simulacao';
import { FichaPessoa } from './interface/ficha';
import { ChatPessoa } from './interface/chat';
import { PainelReligioes } from './interface/painel-religiao';
import { provedorConversa } from './conversa/provedor';
import { Simulacao, LIMITE_PESSOAS } from './agentes/simulacao';
import { RenderAgentes } from './agentes/renderizacao';
import { RenderComunidades } from './comunidades/renderizacao-comunidades';

const CHAVE_SALVO = 'simulador-deus-mundo-v1';
// 1 ano do calendário = 120s reais a 1x (calendario.ts); velocidades ⏸/1x/3x/5x.

// ---------- Cena e renderizador ----------
const canvas = document.getElementById('cena') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // teto de 2x p/ celular não sofrer
renderer.setSize(window.innerWidth, window.innerHeight);

const cena = new THREE.Scene();
cena.fog = new THREE.Fog(0x87c5e8, 2600, 9500); // visão de mapa inteiro não apaga as ilhas

const orbital = new CameraOrbital(window.innerWidth / window.innerHeight);
const terreno = new Terreno();
const mar = new Mar();
const arvores = new Arvores();
const tempo = new Tempo(cena);
const sim = new Simulacao(terreno);
const poderes = new Poderes(terreno, sim);
const efeitosPoderes = new EfeitosPoderes();
const renderAgentes = new RenderAgentes();
const renderComunidades = new RenderComunidades();
cena.add(terreno.mesh, mar.mesh, arvores.grupo, renderAgentes.grupo,
  renderComunidades.grupo, efeitosPoderes.grupo);

// Mundo inicial: tenta carregar o salvo; senão gera um novo com vilinha
let carregouSalvo = false;
let tinhaAgentesSalvos = false;
try {
  const salvo = localStorage.getItem(CHAVE_SALVO);
  if (salvo) {
    const dados = JSON.parse(salvo);
    carregouSalvo = terreno.restaurar(dados.alturas, dados.semente, 0);
    if (carregouSalvo) {
      tempo.definir(dados.dia ?? 1, dados.hora ?? 9);
      // Save da etapa 1 não tem "agentes" — carrega só o terreno, sem quebrar
      if (dados.agentes) tinhaAgentesSalvos = sim.restaurar(dados.agentes);
      // Calendário = relógio da simulação (save antigo preserva o ano visto)
      if (tinhaAgentesSalvos) tempo.definirAnos(sim.agora, dados.hora ?? 9, sim.anoBase);
      if (dados.poderes) poderes.restaurar(dados.poderes, tempo.estacao);
    }
  }
} catch { /* sem salvo, segue o jogo */ }
if (!carregouSalvo) terreno.gerar(Math.floor(Math.random() * 1_000_000) + 1);
arvores.replantar(terreno, tempo.estacao);
terreno.sujo = false;

// ---------- Anel do pincel (mostra onde a ferramenta vai agir) ----------
const anel = new THREE.Mesh(
  new THREE.RingGeometry(0.92, 1, 48),
  new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }),
);
anel.rotation.x = -Math.PI / 2;
anel.renderOrder = 10;
anel.visible = false;
cena.add(anel);

// ---------- Estado da interação ----------
let ferramenta: Ferramenta = 'camera';
let recursoSelecionado: TipoRecurso = 'comida';
let ultimoPoderContinuo = 0;
let ultimoAvisoEnergia = 0;
let raioPincel = 55;
let pontoPincel: THREE.Vector3 | null = null; // em coordenadas do mapa (0..1080, 0..960)
let aplicando = false;
let selecionadaId = 0;
let ultimoAvisoLimite = 0;

const chat = new ChatPessoa(
  async (pessoaId, texto) => {
    const pessoa = sim.pessoaPorId(pessoaId);
    if (!pessoa) return 'Essa pessoa não está mais entre nós… 🕊️';
    const resultado = await provedorConversa().responder(
      sim, poderes, pessoa, texto, Math.random);
    ui.atualizarEnergia(poderes.energia, poderes.energiaMax);
    if (resultado.contouPara > 0) {
      ui.mostrarAviso(`💬 ${pessoa.nome} contou para ${resultado.contouPara} pessoa(s)!`);
    }
    ficha.atualizar(pessoa, sim);
    return resultado.resposta;
  },
  () => { /* chat fechado pelo jogador */ },
);

function voarPara(x: number, z: number) {
  orbital.alvo.set(x - LARGURA / 2, 0, z - PROFUNDIDADE / 2);
  orbital.distancia = Math.min(orbital.distancia, 620);
}

const painelReligioes = new PainelReligioes(
  (x, z) => voarPara(x, z),
  (comunidadeId, acao) => {
    // 🕊️/⚔️ Ordens divinas do painel de comunidades (custam energia)
    const c = sim.comunidades.porId(comunidadeId);
    if (!c) return;
    const custo = acao === 'paz' ? 25 : 35;
    if (!poderes.gastarEnergia(custo)) {
      ui.mostrarAviso(`✨ Sem energia divina (custa ${custo}). A fé do povo regenera.`);
      return;
    }
    if (acao === 'paz') {
      const encerradas = sim.politica.forcarPaz(sim, c);
      ui.mostrarAviso(encerradas
        ? `🕊️ A voz do céu parou a guerra de ${c.nome}!`
        : `🕊️ ${c.nome} fez pacto de paz com os vizinhos.`);
    } else {
      const guerra = sim.politica.incitarGuerra(sim, c);
      if (!guerra) {
        poderes.energia = Math.min(poderes.energiaMax, poderes.energia + custo);
        ui.mostrarAviso('⚔️ Nenhuma vizinha para atacar (ou já estão em guerra).');
      }
    }
    ui.atualizarEnergia(poderes.energia, poderes.energiaMax);
    painelReligioes.atualizar(sim);
    const avisoEvento = sim.comunidades.filaAvisos.shift();
    if (avisoEvento) {
      ui.mostrarAviso(avisoEvento.texto, () => voarPara(avisoEvento.x, avisoEvento.z));
    }
  },
);

const ficha = new FichaPessoa((acao) => {
  const pessoa = sim.pessoaPorId(selecionadaId);
  if (acao === 'fechar' || !pessoa) {
    selecionadaId = 0;
    ficha.fechar();
    chat.fechar();
    return;
  }
  if (acao === 'inteligencia') sim.aumentarInteligencia(pessoa.id);
  else if (acao === 'ouro') sim.darOuro(pessoa.id);
  else if (acao === 'curar') sim.curar(pessoa.id);
  else if (acao === 'seguir') ficha.seguindo = !ficha.seguindo;
  else if (acao === 'conversar') { chat.abrir(pessoa); return; }
  ficha.atualizar(pessoa, sim);
});

function selecionar(id: number) {
  selecionadaId = id;
  const pessoa = sim.pessoaPorId(id);
  if (chat.visivel && chat.pessoaId !== id) chat.fechar();
  if (pessoa) ficha.atualizar(pessoa, sim);
  else ficha.fechar();
}

function criarVila(avisar = true) {
  const vila = sim.criarVilaInicial();
  if (!vila) {
    if (avisar) ui.mostrarAviso('🏝️ Não achei terra boa para a vila. Crie uma ilha primeiro!');
    return;
  }
  // Leva a câmera até a vila para o jogador ver a vida acontecendo
  orbital.alvo.set(vila.x - LARGURA / 2, 0, vila.z - PROFUNDIDADE / 2);
  orbital.distancia = Math.min(orbital.distancia, 560);
  if (avisar) {
    ui.mostrarAviso(`🏘️ Uma vila nasceu com ${vila.pessoas} pessoas! Toque numa delas com a 🖐️ Câmera.`);
  }
}

function usaAnel(f: Ferramenta): boolean {
  return FERRAMENTAS_TERRA.includes(f) || FERRAMENTAS_PODER.includes(f);
}

/** Dispara um poder no ponto e mostra o resultado (ou falta de energia). */
function aplicarPoderNoPonto(ponto: THREE.Vector3, dtSegundos = 0.25, avisar = true) {
  const resultado = poderes.aplicar(
    ferramenta as PoderId, ponto.x, ponto.z, raioPincel,
    dtSegundos, tempo.estacao, recursoSelecionado,
  );
  if (ferramenta === 'terremoto' && resultado.ok) orbital.tremer(1);
  if (ferramenta === 'bomba' && resultado.ok) orbital.tremer(1.6);
  if (ferramenta === 'vulcao' && resultado.ok) orbital.tremer(0.55);
  if (!resultado.ok) {
    const agoraMs = performance.now();
    if (agoraMs - ultimoAvisoEnergia > 2600) {
      ultimoAvisoEnergia = agoraMs;
      ui.mostrarAviso(resultado.mensagem);
    }
  } else if (avisar) {
    ui.mostrarAviso(resultado.mensagem);
  }
  ui.atualizarEnergia(poderes.energia, poderes.energiaMax);
  return resultado;
}

let velocidadeEscolhida = 1;
let pausadoPorGirar = false;
const ui = new UI({
  aoTrocarFerramenta: (f) => {
    ferramenta = f;
    anel.visible = usaAnel(f) && !!pontoPincel;
  },
  aoTrocarRecurso: (tipo) => { recursoSelecionado = tipo; },
  aoTrocarPincel: (r) => { raioPincel = r; },
  aoTrocarVelocidade: (v) => {
    velocidadeEscolhida = normalizarVelocidade(v); // máxima 5x (pedido do Hilton)
    tempo.velocidade = pausadoPorGirar ? 0 : velocidadeEscolhida;
  },
  aoCriarVila: () => criarVila(),
  aoAbrirComunidades: () => painelReligioes.abrir(sim, 'comunidades'),
  aoAbrirReligioes: () => painelReligioes.abrir(sim, 'religioes'),
  aoAbrirHistoria: () => painelReligioes.abrir(sim, 'historia'),
  aoRecolocarMinimapa: () => recolocarMinimapa(),
  aoNovoMundo: () => {
    terreno.gerar(Math.floor(Math.random() * 1_000_000) + 1);
    tempo.definirAnos(0, 9, 0); // mundo novo começa no Ano 0
    sim.limpar();
    poderes.reiniciar();
    selecionar(0);
    arvores.replantar(terreno, tempo.estacao);
    terreno.sujo = false;
    painelReligioes.fechar();
    criarVila(false);
    ui.mostrarAviso('🎲 Um novo arquipélago nasceu no Ano 0 — e já tem uma vilinha vivendo nele!');
  },
  aoTrocarQualidade: () => {
    const proxima = sim.qualidade === 'celular' ? 'pc' : 'celular';
    sim.definirQualidade(proxima);
    ui.mostrarAviso(proxima === 'pc'
      ? '💻 Qualidade PC: até 800 pessoas individuais (a população de fundo segue rumo a 100 mil).'
      : '📱 Qualidade Celular: até 400 pessoas individuais, mais leve (fundo rumo a 100 mil).');
    return proxima === 'pc' ? 'PC' : 'Celular';
  },
  aoSalvar: () => {
    try {
      localStorage.setItem(CHAVE_SALVO, JSON.stringify({
        alturas: terreno.serializar(), semente: terreno.semente,
        dia: tempo.dia, hora: tempo.hora,
        anosCalendario: tempo.anosDecorridos, anoBase: tempo.anoBase,
        agentes: sim.serializar(),
        poderes: poderes.serializar(),
      }));
      ui.mostrarAviso(`💾 Mundo salvo com ${sim.pessoas.length} pessoas e ${sim.animais.length} animais!`);
    } catch {
      ui.mostrarAviso('⚠️ Não consegui salvar (armazenamento cheio?).');
    }
  },
  aoCarregar: () => {
    try {
      const salvo = localStorage.getItem(CHAVE_SALVO);
      if (!salvo) { ui.mostrarAviso('📂 Nenhum mundo salvo ainda.'); return; }
      const dados = JSON.parse(salvo);
      if (terreno.restaurar(dados.alturas, dados.semente, tempo.estacao)) {
        tempo.definir(dados.dia ?? 1, dados.hora ?? 9);
        sim.limpar();
        poderes.reiniciar();
        selecionar(0);
        if (dados.agentes) sim.restaurar(dados.agentes);
        tempo.definirAnos(sim.agora, dados.hora ?? 9, sim.anoBase);
        if (dados.poderes) poderes.restaurar(dados.poderes, tempo.estacao);
        arvores.replantar(terreno, tempo.estacao);
        terreno.sujo = false;
        ui.mostrarAviso(`📂 Mundo carregado com ${sim.pessoas.length} pessoas!`);
      } else ui.mostrarAviso('⚠️ O mundo salvo estava corrompido.');
    } catch {
      ui.mostrarAviso('⚠️ Não consegui carregar.');
    }
  },
});
if (carregouSalvo) {
  ui.mostrarAviso(tinhaAgentesSalvos
    ? `📂 Seu mundo salvo voltou, com ${sim.pessoas.length} pessoas vivendo nele!`
    : '📂 Seu mundo da Etapa 1 foi carregado! Use 🏘️ Vila inicial para criar vida.');
} else {
  criarVila(false);
  ui.mostrarAviso('🏘️ Bem-vindo, deus! Sua vila pode crescer, virar reino ou república — veja em 🌍 Mundo → 🏰 Comunidades!');
}

// ---------- Ponteiro: mouse e toque unificados ----------
const raycaster = new THREE.Raycaster();
const ponteiros = new Map<number, { x: number; y: number; botao: number; inicio: number }>();
let gestoDoisDedos: { dist: number; angulo: number; cx: number; cy: number } | null = null;
let ultimoColocado = { x: -999, z: -999, quando: 0 };

function pontoNoMapa(clientX: number, clientY: number): THREE.Vector3 | null {
  const ndc = new THREE.Vector2(
    (clientX / window.innerWidth) * 2 - 1,
    -(clientY / window.innerHeight) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, orbital.camera);
  const bateu = terreno.raioNoTerreno(raycaster.ray.origin, raycaster.ray.direction);
  if (!bateu) return null;
  // Cena é centrada na origem; mapa vai de 0..1080 / 0..960
  return new THREE.Vector3(bateu.x + LARGURA / 2, bateu.y, bateu.z + PROFUNDIDADE / 2);
}

/** Coloca pessoa/animal no ponto (com espaçamento ao arrastar) */
function colocarVida(ponto: THREE.Vector3, forcado = false) {
  const agoraMs = performance.now();
  const longe = Math.hypot(ponto.x - ultimoColocado.x, ponto.z - ultimoColocado.z) > 16;
  if (!forcado && (!longe || agoraMs - ultimoColocado.quando < 110)) return;
  ultimoColocado = { x: ponto.x, z: ponto.z, quando: agoraMs };

  if (ferramenta === 'civilizacao') {
    if (!forcado) return; // fundar é no toque, não arrastando

    if (sim.limitePessoas - sim.pessoas.length < 4) {
      ui.mostrarAviso(`🧍 Já são ${sim.pessoas.length} pessoas individuais (limite ${sim.limitePessoas} nesta qualidade). A população de fundo continua crescendo rumo a 100 mil!`);
      return;
    }
    const avaliacao = sim.avaliarPontoCivilizacao(ponto.x, ponto.z);
    if (!avaliacao.ok) { ui.mostrarAviso(avaliacao.motivo); return; }
    const nova = sim.criarCivilizacaoEm(ponto.x, ponto.z);
    if (!nova) ui.mostrarAviso('🏘️ Não deu para fundar aí. Toque numa terra com espaço para casas.');
    else {
      ui.mostrarAviso(`🏘️ Nasceu ${nova.nome} com ${nova.pessoas} pessoas${avaliacao.ajustado ? ` (${avaliacao.motivo})` : ''}!`);
      voarPara(nova.x, nova.z);
    }
    return;
  }
  if (ferramenta === 'pessoa') {
    if (sim.pessoas.length >= sim.limitePessoas) {
      if (agoraMs - ultimoAvisoLimite > 4000) {
        ultimoAvisoLimite = agoraMs;
        ui.mostrarAviso(`🧍 ${sim.limitePessoas} pessoas individuais é o teto desta qualidade (a população de fundo segue até 100 mil). Troque p/ 💻 PC em 🌍 Mundo se quiser mais.`);
      }
      return;
    }
    const pessoa = sim.adicionarPessoa(ponto.x, ponto.z);
    if (!pessoa) ui.mostrarAviso('🌊 Aí é mar aberto! Toque numa terra (ou crie terra com 🏝️).');
    else if (sim.pessoas.length >= sim.limitePessoas - 10) {
      ui.mostrarAviso(`🧍 ${sim.pessoas.length}/${sim.limitePessoas} pessoas individuais — perto do teto!`);
    } else if (pessoa.comunidadeId === 0) {
      // Longe de tudo: 3+ juntos fundam povoado na hora
      const fundada = sim.comunidades.agruparSemComunidade(sim);
      if (fundada) ui.mostrarAviso(`🏘️ Eles fundaram ${fundada.nome}! Nova comunidade no mapa.`);
      else {
        const perto = sim.pessoas.filter((o) => o.comunidadeId === 0 &&
          Math.hypot(o.x - pessoa.x, o.z - pessoa.z) < 260).length;
        ui.mostrarAviso(`🧍 Longe de qualquer vila! Coloque mais ${Math.max(1, 3 - perto)} pessoa(s) perto dela para fundarem um povoado.`);
      }
    }
  } else if (ferramenta === 'coelho' || ferramenta === 'lobo') {
    const animal = sim.adicionarAnimal(ferramenta, ponto.x, ponto.z);
    if (!animal) {
      ui.mostrarAviso(ferramenta === 'lobo'
        ? '🐺 Já há lobos demais (ou aí é mar)!'
        : '🐰 Já há coelhos demais (ou aí é mar)!');
    }
  }
}

/** Toque curto com a câmera: seleciona a pessoa mais perto do toque */
function tocarPessoa(clientX: number, clientY: number) {
  const vetor = new THREE.Vector3();
  let melhorId = 0;
  let melhorDist = 46; // pixels de tolerância (dedo no celular)
  for (const p of sim.pessoas) {
    vetor.set(p.x - LARGURA / 2,
      Math.max(terreno.alturaEm(p.x, p.z), 0) + 2.4,
      p.z - PROFUNDIDADE / 2).project(orbital.camera);
    if (vetor.z > 1) continue;
    const sx = (vetor.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-vetor.y * 0.5 + 0.5) * window.innerHeight;
    const d = Math.hypot(sx - clientX, sy - clientY);
    if (d < melhorDist) { melhorDist = d; melhorId = p.id; }
  }
  selecionar(melhorId);
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, botao: e.button, inicio: performance.now() });
  if (ponteiros.size === 2) {
    aplicando = false;
    const [a, b] = [...ponteiros.values()];
    gestoDoisDedos = {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      angulo: Math.atan2(b.y - a.y, b.x - a.x),
      cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
    };
  } else if (ponteiros.size === 1) {
    pontoPincel = pontoNoMapa(e.clientX, e.clientY);
    if (e.button === 0 && pontoPincel) {
      if (FERRAMENTAS_TERRA.includes(ferramenta)) aplicando = true;
      else if (ferramenta === 'pessoa' || ferramenta === 'civilizacao' || ferramenta === 'coelho' || ferramenta === 'lobo') {
        aplicando = true;
        colocarVida(pontoPincel, true);
      } else if (FERRAMENTAS_PODER.includes(ferramenta)) {
        aplicando = PODERES_CONTINUOS.includes(ferramenta);
        ultimoPoderContinuo = performance.now();
        // Instantâneo dispara no toque; contínuo começa já com um toque curto.
        aplicarPoderNoPonto(pontoPincel, PODERES_CONTINUOS.includes(ferramenta) ? 0.3 : 0.25);
      }
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const anterior = ponteiros.get(e.pointerId);
  const dx = anterior ? e.clientX - anterior.x : 0;
  const dy = anterior ? e.clientY - anterior.y : 0;
  if (anterior) {
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, botao: anterior.botao, inicio: anterior.inicio });
  }

  if (ponteiros.size === 2 && gestoDoisDedos) {
    // Dois dedos: pinça = zoom, torcer = girar, arrastar = mover mapa
    const [a, b] = [...ponteiros.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const angulo = Math.atan2(b.y - a.y, b.x - a.x);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    if (dist > 0 && gestoDoisDedos.dist > 0) orbital.zoom(gestoDoisDedos.dist / dist);
    orbital.girar(-(angulo - gestoDoisDedos.angulo), 0);
    orbital.arrastar(cx - gestoDoisDedos.cx, cy - gestoDoisDedos.cy);
    gestoDoisDedos = { dist, angulo, cx, cy };
    return;
  }

  pontoPincel = pontoNoMapa(e.clientX, e.clientY);
  if (ponteiros.size === 1 && anterior) {
    const girandoCamera = ferramenta === 'camera' && anterior.botao === 0;
    const botaoDireito = anterior.botao === 2 || anterior.botao === 1;
    if (girandoCamera || botaoDireito) orbital.girar(dx * 0.005, dy * 0.005);
    // Arrastando com ferramenta de vida: vai colocando mais
    if (aplicando && pontoPincel &&
      (ferramenta === 'pessoa' || ferramenta === 'coelho' || ferramenta === 'lobo')) {
      colocarVida(pontoPincel);
    }
    // Arrastando com ⛏️ Recurso: deposita vários, espaçados.
    if (ponteiros.size === 1 && anterior?.botao === 0 && ferramenta === 'recurso' && pontoPincel) {
      const longe = Math.hypot(pontoPincel.x - ultimoColocado.x, pontoPincel.z - ultimoColocado.z) > 42;
      if (longe && performance.now() - ultimoColocado.quando > 350) {
        ultimoColocado = { x: pontoPincel.x, z: pontoPincel.z, quando: performance.now() };
        aplicarPoderNoPonto(pontoPincel, 0.25, false);
      }
    }
  }
});

function soltarPonteiro(e: PointerEvent) {
  const registro = ponteiros.get(e.pointerId);
  ponteiros.delete(e.pointerId);
  if (ponteiros.size < 2) gestoDoisDedos = null;
  if (ponteiros.size === 0) aplicando = false;
  // Toque curto e parado com a câmera = selecionar pessoa
  if (registro && ferramenta === 'camera' && registro.botao === 0 &&
    performance.now() - registro.inicio < 450 &&
    Math.hypot(e.clientX - registro.x, e.clientY - registro.y) < 8) {
    tocarPessoa(e.clientX, e.clientY);
  }
}
canvas.addEventListener('pointerup', soltarPonteiro);
canvas.addEventListener('pointercancel', soltarPonteiro);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  orbital.zoom(e.deltaY > 0 ? 1.12 : 0.89);
}, { passive: false });

// ---------- Janela e orientação (celular joga DEITADO) ----------
function atualizarOrientacao() {
  const toque = window.matchMedia('(pointer: coarse)').matches
    || 'ontouchstart' in window;
  const pedir = devePedirGirarCelular(window.innerWidth, window.innerHeight, toque);
  document.body.classList.toggle('pedir-girar', pedir);
  if (pedir && !pausadoPorGirar) {
    pausadoPorGirar = true;
    velocidadeEscolhida = tempo.velocidade || velocidadeEscolhida;
    tempo.velocidade = 0; // o mundo espera o jogador deitar o celular
  } else if (!pedir && pausadoPorGirar) {
    pausadoPorGirar = false;
    tempo.velocidade = velocidadeEscolhida;
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
  orbital.redimensionar(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', atualizarOrientacao);
window.addEventListener('orientationchange', () => window.setTimeout(atualizarOrientacao, 80));
document.getElementById('botao-girar')?.addEventListener('click', async () => {
  // Tenta travar em paisagem onde a API existe; no iPhone/Safari
  // quem resolve é o jogador virando o aparelho (aviso continua).
  try {
    await document.documentElement.requestFullscreen?.();
    const orientacao = screen.orientation as unknown as {
      lock?: (o: string) => Promise<void>;
    };
    await orientacao.lock?.('landscape');
  } catch { /* sem trava: o aviso de virar é o caminho principal */ }
  atualizarOrientacao();
});
atualizarOrientacao();

// ---------- Loop principal ----------
const relogioReal = new THREE.Clock();
let ultimaEstacaoPintada = -10;
let tempoDesdeReplantio = 0;
let tempoRelogioUI = 0;
let tempoFichaUI = 0;
let tempoRealTotal = 0;

function quadro() {
  requestAnimationFrame(quadro);
  const dt = Math.min(relogioReal.getDelta(), 0.05);
  tempoRealTotal += dt;

  tempo.avancar(dt);
  // A vida e o clima andam no mesmo relógio do mundo (pausar/1x/5x/20x)
  const dtDias = (dt * tempo.velocidade) / SEGUNDOS_POR_ANO; // anos de vida
  // LOD: quem está longe da câmera pensa menos vezes (Etapa 8)
  sim.focoCamera = { x: orbital.alvo.x + LARGURA / 2, z: orbital.alvo.z + PROFUNDIDADE / 2 };
  sim.atualizar(dtDias, tempo.hora);
  poderes.atualizar(dtDias, dt, tempo.estacao);

  orbital.atualizarTeclas(dt);
  // Câmera seguindo a pessoa selecionada
  if (ficha.seguindo && selecionadaId) {
    const pessoa = sim.pessoaPorId(selecionadaId);
    if (pessoa) {
      orbital.alvo.x += (pessoa.x - LARGURA / 2 - orbital.alvo.x) * Math.min(1, dt * 3.5);
      orbital.alvo.z += (pessoa.z - PROFUNDIDADE / 2 - orbital.alvo.z) * Math.min(1, dt * 3.5);
    }
  }
  orbital.aplicar(dt);
  tempo.atualizarCena(cena, orbital.alvo);
  mar.atualizar(dt, tempo.luzDoDia);
  // Tsunami levanta o mar por um tempo; vento balança as copas.
  mar.mesh.position.y += poderes.inundacao * 2.6;
  arvores.balancar(tempoRealTotal, poderes.vento);
  efeitosPoderes.atualizar(dt, orbital.alvo, poderes, terreno, sim, tempo.luzDoDia, orbital.distancia);
  renderAgentes.atualizar(sim, terreno, tempoRealTotal, dt, selecionadaId, orbital.distancia);
  renderComunidades.atualizar(sim, terreno, tempoRealTotal);

  // Pincel de terra agindo enquanto o dedo/mouse está apertado
  if (aplicando && pontoPincel && FERRAMENTAS_TERRA.includes(ferramenta)) {
    terreno.aplicarPincel(ferramenta as FerramentaTerra, pontoPincel.x, pontoPincel.z, raioPincel, dt, tempo.estacao);
  }
  // Poder contínuo (chuva, cura…) age enquanto arrasta, cobrando por tempo.
  if (aplicando && pontoPincel && PODERES_CONTINUOS.includes(ferramenta)) {
    const agoraMs = performance.now();
    const dtPoder = (agoraMs - ultimoPoderContinuo) / 1000;
    if (dtPoder >= 0.22) {
      ultimoPoderContinuo = agoraMs;
      aplicarPoderNoPonto(pontoPincel, dtPoder, false);
    }
  }
  // Anel do pincel acompanha o ponteiro (terra e poderes de área)
  if (pontoPincel && usaAnel(ferramenta)) {
    anel.visible = true;
    anel.position.set(
      pontoPincel.x - LARGURA / 2,
      Math.max(terreno.alturaEm(pontoPincel.x, pontoPincel.z), 0) + 0.6,
      pontoPincel.z - PROFUNDIDADE / 2,
    );
    anel.scale.setScalar(raioPincel);
    (anel.material as THREE.MeshBasicMaterial).color.set(
      FERRAMENTAS_PODER.includes(ferramenta) ? 0x7ee8fa : 0xffd75e);
  } else {
    anel.visible = false;
  }

  // Estação mudou o suficiente? Repinta o terreno (neve, outono…)
  if (Math.abs(tempo.estacao - ultimaEstacaoPintada) > 0.04) {
    ultimaEstacaoPintada = tempo.estacao;
    terreno.recoloreTudo(tempo.estacao);
    terreno.sujo = true; // árvores também mudam de cor
  }
  // Árvores se reposicionam no máximo ~3x por segundo (performance)
  tempoDesdeReplantio += dt;
  if (terreno.sujo && tempoDesdeReplantio > 0.35) {
    tempoDesdeReplantio = 0;
    terreno.sujo = false;
    arvores.replantar(terreno, tempo.estacao);
  }

  tempoRelogioUI += dt;
  if (tempoRelogioUI > 0.25) {
    tempoRelogioUI = 0;
    ui.atualizarRelogio(formatarDataTopo(tempo.anosDecorridos, tempo.velocidade || velocidadeEscolhida, tempo.anoBase));
    ui.atualizarPopulacao(sim.pessoas.length, sim.totalCoelhos, sim.totalLobos,
      sim.estatisticas.nascimentos, sim.estatisticas.mortes, sim.populacaoTotal);
    ui.atualizarEnergia(poderes.energia, poderes.energiaMax);
    desenharMinimapa();
    painelReligioes.atualizar(sim);
    const avisoEvento = sim.comunidades.filaAvisos.shift();
    if (avisoEvento) {
      ui.mostrarAviso(avisoEvento.texto, () => voarPara(avisoEvento.x, avisoEvento.z));
    }
  }
  tempoFichaUI += dt;
  if (selecionadaId && tempoFichaUI > 0.25) {
    tempoFichaUI = 0;
    const pessoa = sim.pessoaPorId(selecionadaId);
    if (pessoa) ficha.atualizar(pessoa, sim);
    else {
      ui.mostrarAviso('🕊️ A pessoa selecionada se foi…');
      chat.fechar();
      selecionar(0);
    }
  }

  renderer.render(cena, orbital.camera);
}
ui.atualizarRelogio(formatarDataTopo(tempo.anosDecorridos, tempo.velocidade || velocidadeEscolhida, tempo.anoBase));
ui.atualizarPopulacao(sim.pessoas.length, sim.totalCoelhos, sim.totalLobos,
  sim.estatisticas.nascimentos, sim.estatisticas.mortes, sim.populacaoTotal);
ui.atualizarEnergia(poderes.energia, poderes.energiaMax);
quadro();

// ---------- Minimapa (Etapa 8): desenho; arrasto na Etapa 10 ----------
const minimapa = document.getElementById('minimapa') as HTMLCanvasElement | null;
const caixaMinimapa = document.getElementById('minimapa-caixa');
const alcaMinimapa = document.getElementById('minimapa-alca');
function desenharMinimapa() {
  if (!minimapa || caixaMinimapa?.classList.contains('recolhido')) return;
  const ctx = minimapa.getContext('2d');
  if (!ctx) return;
  const W = minimapa.width, H = minimapa.height;
  ctx.fillStyle = '#1d5f8a';
  ctx.fillRect(0, 0, W, H);
  // Terra (amostragem grossa do relevo)
  ctx.fillStyle = '#5d9e52';
  for (let gx = 0; gx < 54; gx++) {
    for (let gz = 0; gz < 48; gz++) {
      const x = gx * 20 + 10, z = gz * 20 + 10;
      if (terreno.alturaEm(x, z) > 0.7) {
        ctx.fillRect(gx * W / 54, gz * H / 48, W / 54 + 1, H / 48 + 1);
      }
    }
  }
  // Comunidades
  for (const c of sim.comunidades.comunidades) {
    ctx.fillStyle = '#ffd75e';
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath();
    ctx.arc(c.x / 1080 * W, c.z / 960 * H, 4, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  // Onde a câmera está olhando
  const alvo = orbital.alvoAtual;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  const cx = (alvo.x + 540) / 1080 * W, cz = (alvo.z + 480) / 960 * H;
  ctx.beginPath();
  ctx.arc(cx, cz, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - 1, cz - 1, 2, 2);
}
// ---------- Minimapa ARRASTÁVEL (Etapa 10) ----------
// Pedido do Hilton: o minimapa cobria os botões de velocidade;
// agora ele arrasta o ícone do mapa para qualquer lugar da tela
// e fica onde deixar (posição salva nas preferências).
// Toque curto no mapa = voa a câmera; arrasto = move o painel.
let posicaoMinimapa: PosicaoMinimapa | null = null; // null = posição padrão do layout

function safeAreaAtual(): SafeArea {
  // Lê env(safe-area-inset-*) via elemento sonda (notch do iPhone).
  const sonda = document.createElement('div');
  sonda.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top) env(safe-area-inset-right) ' +
    'env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(sonda);
  const estilo = getComputedStyle(sonda);
  const safe = {
    topo: parseFloat(estilo.paddingTop) || 0,
    direita: parseFloat(estilo.paddingRight) || 0,
    baixo: parseFloat(estilo.paddingBottom) || 0,
    esquerda: parseFloat(estilo.paddingLeft) || 0,
  };
  sonda.remove();
  return safe;
}

/** Aplica a posição salva (clampada) ou volta ao padrão do CSS. */
function aplicarPosicaoMinimapa() {
  if (!caixaMinimapa) return;
  if (!posicaoMinimapa) {
    caixaMinimapa.classList.remove('arrastado');
    caixaMinimapa.style.left = '';
    caixaMinimapa.style.top = '';
    return;
  }
  const ret = caixaMinimapa.getBoundingClientRect();
  const px = posicaoMinimapaPx(
    posicaoMinimapa, window.innerWidth, window.innerHeight,
    ret.width, ret.height, safeAreaAtual());
  caixaMinimapa.classList.add('arrastado');
  caixaMinimapa.style.left = `${px.x}px`;
  caixaMinimapa.style.top = `${px.y}px`;
}

function salvarPosicaoMinimapa() {
  try {
    const bruto = localStorage.getItem(CHAVE_PREFERENCIAS_UI);
    const prefs = bruto ? JSON.parse(bruto) : {};
    if (posicaoMinimapa) prefs.minimapa = serializarPosicaoMinimapa(posicaoMinimapa);
    else delete prefs.minimapa;
    localStorage.setItem(CHAVE_PREFERENCIAS_UI, JSON.stringify(prefs));
  } catch { /* sem armazenamento, segue o jogo */ }
}

function carregarPosicaoMinimapa() {
  try {
    const bruto = localStorage.getItem(CHAVE_PREFERENCIAS_UI);
    if (bruto) posicaoMinimapa = restaurarPosicaoMinimapa(JSON.parse(bruto).minimapa);
  } catch { posicaoMinimapa = null; }
  aplicarPosicaoMinimapa();
}

/** 🌍 Mundo → Recolocar minimapa: volta ao canto padrão. */
function recolocarMinimapa() {
  posicaoMinimapa = null;
  salvarPosicaoMinimapa();
  aplicarPosicaoMinimapa();
  ui.mostrarAviso('🗺️ Minimapa de volta ao canto! Arraste pela alça ⠿ Mapa para mover de novo.');
}

// Arrasto unificado (mouse + dedo): começa na alça ou no mapa.
// Só vira arrasto depois do limiar; toque curto no mapa voa.
let gestoMinimapa: {
  id: number; origem: 'alca' | 'mapa';
  inicioX: number; inicioY: number;
  painelX: number; painelY: number;
  arrastando: boolean;
} | null = null;

function iniciarGestoMinimapa(evento: PointerEvent, origem: 'alca' | 'mapa') {
  if (!caixaMinimapa || gestoMinimapa) return;
  evento.stopPropagation();
  evento.preventDefault();
  const ret = caixaMinimapa.getBoundingClientRect();
  gestoMinimapa = {
    id: evento.pointerId, origem,
    inicioX: evento.clientX, inicioY: evento.clientY,
    painelX: ret.left, painelY: ret.top,
    arrastando: false,
  };
  caixaMinimapa.setPointerCapture(evento.pointerId);
}

function moverGestoMinimapa(evento: PointerEvent) {
  if (!gestoMinimapa || evento.pointerId !== gestoMinimapa.id || !caixaMinimapa) return;
  evento.stopPropagation();
  const dx = evento.clientX - gestoMinimapa.inicioX;
  const dy = evento.clientY - gestoMinimapa.inicioY;
  if (!gestoMinimapa.arrastando && ehArrasto(dx, dy)) {
    gestoMinimapa.arrastando = true;
    caixaMinimapa.classList.add('arrastando');
  }
  if (!gestoMinimapa.arrastando) return;
  const ret = caixaMinimapa.getBoundingClientRect();
  posicaoMinimapa = arrastarMinimapa(
    { x: gestoMinimapa.painelX, y: gestoMinimapa.painelY }, dx, dy,
    window.innerWidth, window.innerHeight, ret.width, ret.height, safeAreaAtual());
  aplicarPosicaoMinimapa();
}

function terminarGestoMinimapa(evento: PointerEvent, cancelado = false) {
  if (!gestoMinimapa || evento.pointerId !== gestoMinimapa.id) return;
  const gesto = gestoMinimapa;
  gestoMinimapa = null;
  caixaMinimapa?.classList.remove('arrastando');
  if (gesto.arrastando) {
    salvarPosicaoMinimapa(); // fica onde ele deixar, até na próxima abertura
    return;
  }
  // Toque curto no mapa (sem arrastar): voa a câmera, como antes.
  if (!cancelado && gesto.origem === 'mapa' && minimapa) {
    const ret = minimapa.getBoundingClientRect();
    const fx = (evento.clientX - ret.left) / ret.width;
    const fz = (evento.clientY - ret.top) / ret.height;
    voarPara(fx * 1080, fz * 960);
  }
}

alcaMinimapa?.addEventListener('pointerdown', (e) => iniciarGestoMinimapa(e, 'alca'));
minimapa?.addEventListener('pointerdown', (e) => iniciarGestoMinimapa(e, 'mapa'));
caixaMinimapa?.addEventListener('pointermove', moverGestoMinimapa);
caixaMinimapa?.addEventListener('pointerup', (e) => terminarGestoMinimapa(e));
caixaMinimapa?.addEventListener('pointercancel', (e) => terminarGestoMinimapa(e, true));
// Virar o celular / redimensionar: reposiciona com clamp (nunca some da tela)
window.addEventListener('resize', aplicarPosicaoMinimapa);
carregarPosicaoMinimapa();

document.getElementById('botao-mapa-inteiro')?.addEventListener('click', () => {
  orbital.verMapaInteiro();
  ui.mostrarAviso('🗺️ Mapa inteiro! Arraste para percorrer, pinçe para aproximar.');
});
document.getElementById('botao-minimapa')?.addEventListener('click', (evento) => {
  caixaMinimapa?.classList.toggle('recolhido');
  (evento.currentTarget as HTMLButtonElement).textContent =
    caixaMinimapa?.classList.contains('recolhido') ? '🗺️' : '▾';
  desenharMinimapa();
  aplicarPosicaoMinimapa(); // recolhido é menor: reclampa na tela
});

// Gancho para testes automatizados (não afeta o jogo)
(window as unknown as { __jogo: unknown }).__jogo = { terreno, tempo, orbital, arvores, sim, poderes, ui };
