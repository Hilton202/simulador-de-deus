// Teste de lógica da Etapa 3 (Node, sem navegador):
// interface recolhível, energia da fé, clima e cada poder de deus
// alterando terreno/agentes de verdade.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao } from '../src/agentes/simulacao';
import { Poderes } from '../src/poderes/poderes';
import {
  painelComecaAberto, fechaAoEscolherFerramenta, centroDaTelaLivre,
  retanguloBotaoFlutuante, TAMANHO_BOTAO_FLUTUANTE,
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
function avancar(sim: Simulacao, poderes: Poderes, dias: number, hora = 10, estacao = 0) {
  let restante = dias;
  while (restante > 0) {
    const dt = Math.min(restante, 0.01);
    sim.atualizar(dt, hora);
    poderes.atualizar(dt, dt * 120, estacao);
    restante -= dt;
  }
}

// --- Interface: painel fechado, centro livre no celular 390px
{
  ok('📱 Painel começa fechado no celular e no PC',
    !painelComecaAberto(390) && !painelComecaAberto(1440));
  ok('📱 Escolher ferramenta fecha a gaveta no celular',
    fechaAoEscolherFerramenta(390) && !fechaAoEscolherFerramenta(1440));
  ok('📱 Centro da tela livre em 390×844', centroDaTelaLivre(390, 844));
  const botao = retanguloBotaoFlutuante(390, 844);
  ok('📱 Botão flutuante tocável (≥44px) no canto inferior',
    TAMANHO_BOTAO_FLUTUANTE >= 44 && botao.x < 30 && botao.y > 844 - 90,
    `(${botao.largura}px em ${botao.x},${botao.y})`);
}

// --- Energia: gasta, bloqueia sem energia e regenera com a fé
{
  const { sim, poderes, vila } = novoMundo();
  const antes = poderes.energia;
  const r = poderes.aplicar('raio', vila.x + 220, vila.z + 220, 55);
  ok('✨ Poder gasta energia', r.ok && poderes.energia === antes - 18,
    `(${antes}→${poderes.energia})`);
  poderes.energia = 3;
  const sem = poderes.aplicar('vulcao', vila.x, vila.z, 70);
  ok('✨ Sem energia, poder não dispara e avisa',
    !sem.ok && sem.motivo === 'energia' && poderes.energia === 3);
  for (const p of sim.pessoas) p.fe = 95;
  avancar(sim, poderes, 2);
  ok('🙏 Fé do povo regenera energia', poderes.energia > 12,
    `(energia ${poderes.energia.toFixed(1)} com ${sim.pessoas.length} pessoas)`);
}

// --- Chuva umedece/fertiliza e manda procurar abrigo; sol limpa
{
  const { terreno, sim, poderes, vila } = novoMundo(42);
  const umidadeAntes = terreno.umidadeEm(vila.x, vila.z);
  poderes.aplicar('chuva', vila.x, vila.z, 120, 1);
  ok('🌧️ Chuva aumenta umidade do solo',
    terreno.umidadeEm(vila.x, vila.z) > umidadeAntes + 0.12 && poderes.chuva > 0.7,
    `(umidade ${umidadeAntes.toFixed(2)}→${terreno.umidadeEm(vila.x, vila.z).toFixed(2)})`);
  const longe = sim.pessoas[0];
  longe.x = longe.larX + 150; longe.z = longe.larZ;
  longe.necessidades.fome = 90;
  sim.clima.chuva = 0.9;
  const acao = sim.decidirPessoa(longe);
  ok('🏠 Na chuva forte, pessoa procura abrigo', acao === 'voltar', `(escolheu ${acao})`);
  poderes.aplicar('sol', vila.x, vila.z, 120, 1);
  ok('☀️ Sol limpa a chuva', poderes.chuva < 0.45, `(chuva ${poderes.chuva.toFixed(2)})`);
}

// --- Raio mata no ponto e testemunha guarda memória
{
  const { sim, poderes } = novoMundo(99);
  const vitima = sim.pessoas[0];
  const testemunha = sim.pessoas[1];
  testemunha.x = vitima.x + 80; testemunha.z = vitima.z;
  testemunha.fe = 90; testemunha.ultimoEventoDivino = -10;
  const mortesAntes = sim.estatisticas.mortes;
  poderes.aplicar('raio', vitima.x, vitima.z, 55);
  ok('⚡ Raio mata quem está no ponto',
    !sim.pessoaPorId(vitima.id) && sim.estatisticas.mortes === mortesAntes + 1);
  ok('🙏 Testemunha lembra do castigo e a fé sobe',
    testemunha.memoria.some((m) => m.includes('castigo')) && testemunha.fe >= 90,
    `(${testemunha.memoria.at(-1) ?? 'sem memória'})`);
}

// --- Terremoto derruba casa; vulcão cria cone com lava
{
  const { terreno, sim, poderes, vila } = novoMundo(123);
  const casasAntes = sim.casas.length;
  const r = poderes.aplicar('terremoto', vila.x, vila.z, 90);
  ok('🌍 Terremoto derruba casas', r.casasDestruidas > 0 && sim.casas.length < casasAntes,
    `(${casasAntes}→${sim.casas.length} casas)`);

  const ponto = sim.terraPerto(vila.x + 260, vila.z + 180, 260) ?? vila;
  const alturaAntes = terreno.alturaEm(ponto.x, ponto.z);
  poderes.energia = 140;
  poderes.aplicar('vulcao', ponto.x, ponto.z, 90);
  ok('🌋 Vulcão eleva cone com lava quente',
    terreno.alturaEm(ponto.x, ponto.z) > alturaAntes + 5 &&
    terreno.lavaEm(ponto.x, ponto.z) > 0.5,
    `(altura ${alturaAntes.toFixed(1)}→${terreno.alturaEm(ponto.x, ponto.z).toFixed(1)}, lava ${terreno.lavaEm(ponto.x, ponto.z).toFixed(2)})`);
  avancar(sim, poderes, 8);
  ok('🌋 Lava esfria e fertiliza o solo',
    terreno.lavaEm(ponto.x, ponto.z) < 0.35 && terreno.fertilidadeEm(ponto.x, ponto.z) > 0.2,
    `(lava ${terreno.lavaEm(ponto.x, ponto.z).toFixed(2)}, fertilidade ${terreno.fertilidadeEm(ponto.x, ponto.z).toFixed(2)})`);
}

// --- Tsunami inunda a costa e leva casa baixa
{
  const { terreno, sim, poderes } = novoMundo(55);
  // Acha um ponto de praia e coloca uma pessoa/casa baixa ali.
  let praia: { x: number; z: number } | null = null;
  for (let z = 40; z < 920 && !praia; z += 12) {
    for (let x = 40; x < 1040; x += 12) {
      const h = terreno.alturaEm(x, z);
      if (h > 0.7 && h < 2.1) { praia = { x, z }; break; }
    }
  }
  ok('🏖️ Praia encontrada para o teste', !!praia);
  if (praia) {
    const morador = sim.adicionarPessoa(praia.x, praia.z)!;
    morador.larX = praia.x; morador.larZ = praia.z;
    // Casa baixa manual via vila: usa destruirCasas indiretamente pelo poder.
    const saudeAntes = morador.saude;
    const r = poderes.aplicar('tsunami', praia.x, praia.z, 90);
    ok('🌊 Tsunami inunda e fere/mata na praia',
      r.ok && poderes.inundacao > 0.9 &&
      (!sim.pessoaPorId(morador.id) || morador.saude < saudeAntes),
      `(inundação ${poderes.inundacao.toFixed(2)}, afetados ${r.afetados})`);
  }
}

// --- Praga espalha entre vizinhos; cura resolve
{
  const { sim, poderes, vila } = novoMundo(31);
  // Junta todo mundo para o contágio ser observável.
  sim.pessoas.forEach((p, i) => { p.x = vila.x + (i % 4) * 9; p.z = vila.z + Math.floor(i / 4) * 9; });
  poderes.aplicar('praga', vila.x, vila.z, 30);
  const doentesAntes = sim.pessoas.filter((p) => p.doenca > 0).length;
  // Cura a maioria e deixa um doente para contagiar um saudável distante do foco.
  const foco = sim.pessoas.find((p) => p.doenca > 0)!;
  const saudavel = sim.pessoas.find((p) => p.id !== foco.id)!;
  for (const p of sim.pessoas) if (p.id !== foco.id) p.doenca = 0;
  saudavel.x = foco.x + 12; saudavel.z = foco.z;
  for (const p of sim.pessoas) {
    if (p.id !== foco.id && p.id !== saudavel.id) { p.x += 260; p.z += 260; }
    p.necessidades.fome = 95; p.comida = 4; p.saude = 100;
  }
  foco.doenca = 8;
  let contagiou = false;
  for (let i = 0; i < 80 && !contagiou; i++) {
    foco.x = saudavel.x - 12; foco.z = saudavel.z;
    avancar(sim, poderes, 0.05);
    contagiou = saudavel.doenca > 0;
  }
  ok('🦠 Praga infecta a área e se espalha entre vizinhos',
    doentesAntes > 0 && contagiou, `(${doentesAntes} doentes no foco)`);
  poderes.energia = 140;
  poderes.aplicar('cura', saudavel.x, saudavel.z, 90, 1);
  ok('💚 Cura resolve a doença na área',
    saudavel.doenca === 0 && foco.doenca === 0);
}

// --- Fertilidade: solo, gente e animais; nascimentos aceleram
{
  const { terreno, sim, poderes, vila } = novoMundo(2026);
  poderes.aplicar('fertilidade', vila.x, vila.z, 150, 1);
  ok('🌱 Fertilidade melhora o solo e marca gente/animais',
    terreno.fertilidadeEm(vila.x, vila.z) > 0.15 &&
    sim.pessoas.some((p) => p.fertilidadeAte > sim.agora) &&
    sim.animais.some((a) => a.fertilidadeAte > sim.agora),
    `(fertilidade do solo ${terreno.fertilidadeEm(vila.x, vila.z).toFixed(2)})`);
  const mae = sim.pessoas.find((p) => p.sexo === 'F' && p.parceiroId !== 0)!;
  const pai = sim.pessoaPorId(mae.parceiroId)!;
  mae.idade = 25; pai.idade = 27;
  mae.ultimoFilhoEm = sim.agora; pai.ultimoFilhoEm = sim.agora; // acabou de ter filho
  let bebe = sim.pessoas.find((p) => p.maeId === mae.id);
  for (let dia = 0; dia < 8 && !bebe; dia++) {
    for (const p of [mae, pai]) {
      p.necessidades.fome = 95; p.necessidades.sono = 92;
      p.necessidades.seguranca = 96; p.necessidades.amizade = 92; p.comida = 4;
      p.fertilidadeAte = sim.agora + 7;
    }
    avancar(sim, poderes, 1, 11);
    bebe = sim.pessoas.find((p) => p.maeId === mae.id);
  }
  ok('👶 Fertilidade acelera nascimentos', !!bebe,
    bebe ? `(nasceu ${bebe.nome})` : '(nenhum bebê no prazo)');
}

// --- Floresta plantada, rio escavado e recurso coletável
{
  const { terreno, sim, poderes, vila } = novoMundo(8);
  const umidadeAntes = terreno.umidadeEm(vila.x, vila.z);
  const rFloresta = poderes.aplicar('floresta', vila.x, vila.z, 90, 1);
  ok('🌲 Plantar floresta prepara o solo para árvores',
    rFloresta.afetados > 0 && terreno.umidadeEm(vila.x, vila.z) >= umidadeAntes);

  poderes.energia = 140;
  const caminho = terreno.escavarRio(vila.x, vila.z, 0);
  const fim = caminho[caminho.length - 1];
  ok('🏞️ Rio escava canal até perto do mar',
    caminho.length > 3 && terreno.alturaEm(fim.x, fim.z) < 1.2,
    `(${caminho.length} trechos, altura final ${terreno.alturaEm(fim.x, fim.z).toFixed(2)})`);
  ok('🏞️ Leito do rio fica abaixo da água',
    terreno.alturaEm(caminho[0].x, caminho[0].z) < 0.2);

  const pessoa = sim.pessoas[0];
  pessoa.comida = 0;
  poderes.aplicar('recurso', pessoa.x + 20, pessoa.z, 55, 0.25, 0, 'comida');
  const coletado = sim.coletarRecursoPerto(pessoa, ['comida']);
  ok('⛏️ Recurso depositado é coletável', coletado === 'comida' && pessoa.comida > 0,
    `(comida da pessoa: ${pessoa.comida})`);
  poderes.aplicar('recurso', pessoa.x + 25, pessoa.z, 55, 0.25, 0, 'uranio');
  const uranio = sim.coletarRecursoPerto(pessoa, ['uranio']);
  ok('☢️ Urânio depositado entra no inventário', uranio === 'uranio' && pessoa.uranio === 1);
}

// --- Salvar/carregar poderes, solo, recursos e doença
{
  const { terreno, sim, poderes, vila } = novoMundo(2024);
  poderes.aplicar('chuva', vila.x, vila.z, 100, 1);
  poderes.aplicar('recurso', vila.x + 30, vila.z, 55, 0.25, 0, 'ferro');
  sim.pessoas[0].doenca = 3;
  const dadosPoderes = JSON.parse(JSON.stringify(poderes.serializar()));
  const dadosAgentes = JSON.parse(JSON.stringify(sim.serializar()));

  const terreno2 = new Terreno();
  terreno2.restaurar(terreno.serializar(), terreno.semente, 0);
  const sim2 = new Simulacao(terreno2, rngComSemente(1));
  sim2.restaurar(dadosAgentes);
  const poderes2 = new Poderes(terreno2, sim2, rngComSemente(2));
  const restaurou = poderes2.restaurar(dadosPoderes, 0);
  ok('💾 Salvar/carregar preserva energia, solo, recurso e doença',
    restaurou && Math.abs(poderes2.energia - poderes.energia) < 0.01 &&
    terreno2.umidadeEm(vila.x, vila.z) > 0.55 &&
    sim2.recursos.some((r) => r.tipo === 'ferro') &&
    sim2.pessoas[0].doenca === 3,
    `(energia ${poderes2.energia.toFixed(1)}, recursos ${sim2.recursos.length})`);
}

// --- Clima ambiente muda sozinho e performance com poderes
{
  const { sim, poderes } = novoMundo(64);
  const centro = sim.pessoas[0];
  for (let i = 0; sim.pessoas.length < 200; i++) {
    sim.adicionarPessoa(centro.x + (i % 24) * 7 - 80, centro.z + Math.floor(i / 24) * 7 - 40);
  }
  avancar(sim, poderes, 0.05);
  const dtQuadro = (1 / 60 * 20) / 120;
  const t0 = performance.now();
  const quadros = 600;
  for (let i = 0; i < quadros; i++) {
    sim.atualizar(dtQuadro, 10 + (i % 24) * 0.4);
    poderes.atualizar(dtQuadro, 1 / 60, 2);
  }
  const porQuadro = (performance.now() - t0) / quadros;
  ok('⚡ 200 pessoas + clima/poderes continua leve (<5ms/quadro a 20x)',
    porQuadro < 5, `(${porQuadro.toFixed(2)}ms/quadro, chuva ${poderes.chuva.toFixed(2)}, vento ${poderes.vento.toFixed(2)})`);
}

console.log(falhas === 0 ? '\n🎉 TODOS OS TESTES DA ETAPA 3 PASSARAM' : `\n⚠️ ${falhas} teste(s) falharam`);
process.exit(falhas === 0 ? 0 : 1);
