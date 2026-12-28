// Teste de lógica da Etapa 2 (roda em Node, sem navegador):
// necessidades, decisão por utilidade, família/herança, ensino,
// predador/presa, envelhecimento/morte, casa, salvar/carregar,
// limite de população e desempenho com 200 pessoas.
import { Terreno, rngComSemente } from '../src/mundo/terreno';
import { Simulacao, LIMITE_PESSOAS_CELULAR } from '../src/agentes/simulacao';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};

function novoMundo(semente = 777) {
  const terreno = new Terreno();
  terreno.gerar(semente);
  return { terreno, sim: new Simulacao(terreno, rngComSemente(semente * 3 + 1)) };
}
/** Avança a simulação em dias de mundo, mantendo uma hora fixa do dia */
function avancar(sim: Simulacao, dias: number, hora = 10) {
  let restante = dias;
  while (restante > 0) {
    const dt = Math.min(restante, 0.01);
    sim.atualizar(dt, hora);
    restante -= dt;
  }
}

// --- Vila inicial nasce em terra firme, com casais e casas
{
  const { terreno, sim } = novoMundo();
  const vila = sim.criarVilaInicial();
  ok('🏘️ Vila inicial criada', !!vila && sim.pessoas.length === 12,
    `(${sim.pessoas.length} pessoas, ${sim.casas.length} casas, ${sim.totalCoelhos} coelhos)`);
  ok('Todo mundo nasceu em terra firme',
    sim.pessoas.every((p) => terreno.alturaEm(p.x, p.z) > 0.4));
  ok('Casais formados e profissões distribuídas',
    sim.pessoas.filter((p) => p.parceiroId !== 0).length === 8 &&
    new Set(sim.pessoas.map((p) => p.profissao)).size === 4);
  ok('Cada pessoa tem nome, personalidade e necessidades',
    sim.pessoas.every((p) => p.nome.length > 1 && p.necessidades.fome > 0 && p.fe >= 0));
}

// --- Necessidades decaem e a IA escolhe comer com fome
{
  const { sim } = novoMundo(42);
  sim.criarVilaInicial();
  const p = sim.pessoas[0];
  const fomeAntes = p.necessidades.fome;
  const sonoAntes = p.necessidades.sono;
  avancar(sim, 0.4, 10);
  ok('Necessidades decaem com o tempo',
    p.necessidades.fome < fomeAntes || p.acao === 'comer',
    `(fome ${fomeAntes.toFixed(0)}→${p.necessidades.fome.toFixed(0)}, ação ${p.acao})`);
  ok('Sono também cai acordado (ou dormiu)',
    p.necessidades.sono < sonoAntes || p.acao === 'dormir');

  p.necessidades.fome = 6; p.comida = 1;
  p.necessidades.sono = 90; p.necessidades.amizade = 90; p.necessidades.seguranca = 95;
  sim.hora = 10;
  const acao = sim.decidirPessoa(p);
  ok('🍎 Com muita fome, a decisão é comer', acao === 'comer', `(escolheu ${acao})`);
  avancar(sim, 0.08, 10);
  ok('Depois de comer, a fome sobe', p.necessidades.fome > 40,
    `(fome agora ${p.necessidades.fome.toFixed(0)})`);

  p.necessidades.sono = 4; p.necessidades.fome = 95; p.necessidades.amizade = 95;
  sim.hora = 23;
  const acaoNoite = sim.decidirPessoa(p);
  ok('💤 De noite e exausto, a decisão é dormir', acaoNoite === 'dormir', `(escolheu ${acaoNoite})`);
}

// --- Família: casal tem filho que herda traços dos pais
{
  const { sim } = novoMundo(99);
  sim.criarVilaInicial();
  const mae = sim.pessoas.find((p) => p.sexo === 'F' && p.parceiroId !== 0)!;
  const pai = sim.pessoaPorId(mae.parceiroId)!;
  mae.idade = 25; pai.idade = 27;
  // Traços bem marcados para enxergar a herança
  pai.personalidade.coragem = 0.95; mae.personalidade.coragem = 0.85;
  pai.personalidade.sociavel = 0.1; mae.personalidade.sociavel = 0.2;
  let bebe = sim.pessoas.find((p) => p.maeId === mae.id);
  for (let dia = 0; dia < 14 && !bebe; dia++) {
    for (const p of [mae, pai]) {
      p.necessidades.fome = 92; p.necessidades.sono = 90;
      p.necessidades.seguranca = 95; p.necessidades.amizade = 90;
      p.comida = 3;
    }
    avancar(sim, 1, 11);
    bebe = sim.pessoas.find((p) => p.maeId === mae.id);
  }
  ok('👶 Casal teve um bebê', !!bebe,
    bebe ? `(${bebe.nome} ${bebe.sobrenome}, nascimentos=${sim.estatisticas.nascimentos})` : '');
  if (bebe) {
    ok('Bebê herdou os traços dos pais (com variação)',
      bebe.personalidade.coragem > 0.68 && bebe.personalidade.sociavel < 0.38,
      `(coragem ${bebe.personalidade.coragem.toFixed(2)} dos pais 0.95/0.85; ` +
      `sociável ${bebe.personalidade.sociavel.toFixed(2)} dos pais 0.10/0.20)`);
    ok('Bebê sabe quem são pai e mãe', bebe.paiId === pai.id && bebe.maeId === mae.id);
  }
}

// --- Ensino: quem sabe menos aprende socializando
{
  const { sim } = novoMundo(7);
  sim.criarVilaInicial();
  const aprendiz = sim.pessoas[0];
  const mestre = sim.pessoas[1];
  aprendiz.habilidade = 5;
  mestre.habilidade = 90;
  aprendiz.x = mestre.x + 4; aprendiz.z = mestre.z;
  const antes = aprendiz.habilidade;
  for (let i = 0; i < 30; i++) {
    aprendiz.necessidades.amizade = 5;
    aprendiz.necessidades.fome = 95; aprendiz.necessidades.sono = 95;
    aprendiz.acao = 'parado';
    sim.hora = 10;
    sim.decidirPessoa(aprendiz);
    avancar(sim, 0.25, 10);
    aprendiz.x = mestre.x + 4; aprendiz.z = mestre.z;
    if (aprendiz.habilidade > antes + 2) break;
  }
  ok('📚 Aprendiz aprende com quem sabe mais', aprendiz.habilidade > antes + 1,
    `(habilidade ${antes}→${aprendiz.habilidade.toFixed(1)})`);
}

// --- Construir casa
{
  const { sim } = novoMundo(123);
  sim.criarVilaInicial();
  const solteiro = sim.pessoas.find((p) => p.parceiroId === 0)!;
  solteiro.casaId = 0;
  solteiro.madeira = 6;
  solteiro.profissao = 'construtor';
  const casasAntes = sim.casas.length;
  for (let dia = 0; dia < 5 && sim.casas.length === casasAntes; dia++) {
    solteiro.necessidades.fome = 90; solteiro.necessidades.sono = 90;
    solteiro.necessidades.amizade = 90; solteiro.comida = 3; solteiro.madeira = 6;
    avancar(sim, 1, 10);
  }
  ok('🏠 Sem-teto com madeira constrói a própria casa',
    sim.casas.length > casasAntes && solteiro.casaId !== 0,
    `(${casasAntes}→${sim.casas.length} casas)`);
}

// --- Predador e presa
{
  const { sim } = novoMundo(55);
  const vila = sim.criarVilaInicial()!;
  const coelho = sim.adicionarAnimal('coelho', vila.x + 60, vila.z)!;
  const lobo = sim.adicionarAnimal('lobo', coelho.x + 45, coelho.z)!;
  // Isola o par: os outros coelhos da vila vão para longe, senão o
  // lobo caça outro e o teste vira loteria da sequência aleatória.
  for (const o of sim.animais) {
    if (o.especie === 'coelho' && o.id !== coelho.id) { o.x = 80; o.z = 80; }
  }
  lobo.fome = 25;
  let fugiu = false;
  for (let i = 0; i < 6; i++) {
    avancar(sim, 0.01, 10);
    if (coelho.acao === 'fugindo' || !sim.animalPorId(coelho.id)) fugiu = true;
  }
  ok('🐰 Coelho foge do lobo', fugiu,
    `(ação do coelho: ${coelho.acao})`);
  const fomeLoboAntes = lobo.fome;
  for (let i = 0; i < 40 && sim.animalPorId(coelho.id); i++) avancar(sim, 0.1, 10);
  ok('🐺 Lobo caça e come o coelho',
    !sim.animalPorId(coelho.id) && lobo.fome > fomeLoboAntes,
    `(fome do lobo ${fomeLoboAntes.toFixed(0)}→${lobo.fome.toFixed(0)})`);

  // Pessoa foge de lobo
  const pessoa = sim.pessoas[0];
  pessoa.personalidade.coragem = 0.1;
  const lobo2 = sim.adicionarAnimal('lobo', pessoa.x + 30, pessoa.z)!;
  sim.hora = 10;
  const acao = sim.decidirPessoa(pessoa);
  ok('😱 Pessoa medrosa foge do lobo', acao === 'fugir', `(escolheu ${acao}, lobo ${lobo2.id})`);
}

// --- Envelhecimento e morte
{
  const { sim } = novoMundo(31);
  sim.criarVilaInicial();
  const idoso = sim.pessoas[0];
  idoso.idade = 114;
  const idadeAntes = idoso.idade;
  avancar(sim, 0.5, 10);
  ok('🎂 Idade avança (1 dia = 1 ano)',
    !sim.pessoaPorId(idoso.id) || idoso.idade > idadeAntes);
  avancar(sim, 3, 10);
  ok('🕊️ Velhice extrema leva à morte', !sim.pessoaPorId(idoso.id),
    `(mortes=${sim.estatisticas.mortes})`);

  const faminto = sim.pessoas[0];
  faminto.saude = 12;
  // Sem conseguir comer (fome zerada à força), a saúde desaba até morrer
  for (let i = 0; i < 30 && sim.pessoaPorId(faminto.id); i++) {
    faminto.necessidades.fome = 0;
    faminto.comida = 0;
    faminto.acao = 'parado';
    faminto.proxDecisao = sim.agora + 10;
    avancar(sim, 0.05, 10);
  }
  ok('💀 Fome extrema mata', !sim.pessoaPorId(faminto.id));
}

// --- Poderes da ficha
{
  const { sim } = novoMundo(8);
  sim.criarVilaInicial();
  const p = sim.pessoas[0];
  const riquezaAntes = p.riqueza, intelAntes = p.inteligencia;
  p.saude = 40;
  sim.darOuro(p.id);
  sim.aumentarInteligencia(p.id);
  sim.curar(p.id);
  ok('✨ Poderes de deus funcionam (ouro, inteligência, cura)',
    p.riqueza === riquezaAntes + 50 && p.inteligencia > intelAntes && p.saude === 100);
  ok('Pessoa lembra do milagre', p.memoria.some((m) => m.includes('céu') || m.includes('luz')));
}

// --- Salvar / carregar agentes
{
  const { terreno, sim } = novoMundo(2024);
  sim.criarVilaInicial();
  avancar(sim, 2, 12);
  const dados = JSON.parse(JSON.stringify(sim.serializar()));
  const sim2 = new Simulacao(terreno, rngComSemente(1));
  const restaurou = sim2.restaurar(dados);
  ok('💾 Salvar/carregar preserva pessoas, animais e casas',
    restaurou && sim2.pessoas.length === sim.pessoas.length &&
    sim2.animais.length === sim.animais.length && sim2.casas.length === sim.casas.length,
    `(${sim2.pessoas.length} pessoas, ${sim2.animais.length} animais, ${sim2.casas.length} casas)`);
  ok('Nomes e relações sobrevivem ao save',
    sim2.pessoas[0].nome === sim.pessoas[0].nome &&
    sim2.pessoas.some((p) => p.parceiroId !== 0));
  avancar(sim2, 0.5, 10);
  ok('Simulação continua depois de carregar', sim2.agora > sim.agora);
}

// --- Limite de população
{
  const { sim } = novoMundo(64);
  sim.criarVilaInicial();
  const centro = sim.pessoas[0];
  let colocadas = 0;
  for (let i = 0; i < LIMITE_PESSOAS_CELULAR + 30; i++) {
    if (sim.adicionarPessoa(centro.x + (i % 20) * 6 - 60, centro.z + Math.floor(i / 20) * 6 - 30)) colocadas++;
  }
  ok(`🧍 Limite de ${LIMITE_PESSOAS_CELULAR} pessoas respeitado`,
    sim.pessoas.length === LIMITE_PESSOAS_CELULAR, `(${sim.pessoas.length} pessoas, ${colocadas} colocadas)`);
}

// --- Desempenho: 200 pessoas + animais, um quadro a 20x
{
  const { sim } = novoMundo(64);
  sim.criarVilaInicial();
  const centro = sim.pessoas[0];
  for (let i = 0; sim.pessoas.length < LIMITE_PESSOAS_CELULAR; i++) {
    sim.adicionarPessoa(centro.x + (i % 24) * 7 - 80, centro.z + Math.floor(i / 24) * 7 - 40);
  }
  for (let i = 0; i < 60; i++) sim.adicionarAnimal('coelho', centro.x + (i % 12) * 14 - 80, centro.z + 90);
  for (let i = 0; i < 8; i++) sim.adicionarAnimal('lobo', centro.x - 160 + i * 22, centro.z - 120);
  // dt de um quadro a 60fps em velocidade 20x: (1/60 * 20) / 240 anos
  const dtQuadro = (1 / 60 * 20) / 240;
  avancar(sim, 0.05, 10); // aquece
  const t0 = performance.now();
  const quadros = 600;
  for (let i = 0; i < quadros; i++) sim.atualizar(dtQuadro, 10 + (i % 24) * 0.4);
  const porQuadro = (performance.now() - t0) / quadros;
  ok('⚡ Simulação com 200 pessoas é leve (<4ms por quadro a 20x)',
    porQuadro < 4, `(${porQuadro.toFixed(2)}ms/quadro, ${sim.pessoas.length} pessoas, ${sim.animais.length} animais)`);
}

// --- Um ano de vida da vila sem quebrar (população plausível)
{
  const { sim } = novoMundo(2026);
  sim.criarVilaInicial();
  for (let dia = 0; dia < 48; dia++) {
    // Um dia inteiro com relógio girando (manhã→noite→manhã)
    for (let h = 0; h < 24; h += 2) sim.atualizar(2 / 24, h);
  }
  ok('🌱 Vila vive um ano inteiro sem travar nem explodir',
    sim.pessoas.length > 4 && sim.pessoas.length <= LIMITE_PESSOAS_CELULAR + 20,
    `(${sim.pessoas.length} pessoas, 👶${sim.estatisticas.nascimentos} nascimentos, ` +
    `🕊️${sim.estatisticas.mortes} mortes, ${sim.casas.length} casas, ` +
    `🐰${sim.totalCoelhos} 🐺${sim.totalLobos})`);
}

console.log(falhas === 0 ? '\n🎉 TODOS OS TESTES DA ETAPA 2 PASSARAM' : `\n⚠️ ${falhas} teste(s) falharam`);
process.exit(falhas === 0 ? 0 : 1);
