// Teste de lógica da Etapa 1 (roda em Node, sem navegador):
// geração do mundo, biomas, cada ferramenta do pincel, tempo/estações,
// salvar/carregar e desempenho do pincel.
import { Terreno, LARGURA, PROFUNDIDADE } from '../src/mundo/terreno';
import { Tempo } from '../src/mundo/tempo';
import * as THREE from 'three';

let falhas = 0;
const ok = (nome: string, cond: boolean, detalhe = '') => {
  console.log(`${cond ? '✅' : '❌'} ${nome} ${detalhe}`);
  if (!cond) falhas++;
};
const contarTerra = (t: Terreno) => { let n = 0; for (const h of t.alturas) if (h > 0.4) n++; return n; };

// --- Geração
const terreno = new Terreno();
terreno.gerar(12345);
const terra = contarTerra(terreno);
const total = terreno.alturas.length;
let max = -99; for (const h of terreno.alturas) max = Math.max(max, h);
ok('Ilhas geradas (terra entre 8% e 60% do mapa)', terra / total > 0.08 && terra / total < 0.6,
  `(${(terra / total * 100).toFixed(1)}% terra, altura máx ${max.toFixed(1)})`);
ok('Bordas do mapa são mar', terreno.alturaEm(5, 5) < 0 && terreno.alturaEm(LARGURA - 5, PROFUNDIDADE - 5) < 0);
ok('Mesma semente = mesmo mundo', (() => {
  const a = terreno.alturaEm(540, 480);
  const t2 = new Terreno(); t2.gerar(12345);
  return Math.abs(a - t2.alturaEm(540, 480)) < 0.001;
})());

// --- Biomas presentes
const biomas = new Set<string>();
for (let z = 20; z < PROFUNDIDADE; z += 15)
  for (let x = 20; x < LARGURA; x += 15) biomas.add(terreno.biomaEm(x, z, 1));
console.log('   biomas encontrados:', [...biomas].join(', '));
ok('Biomas mar/praia/floresta presentes', biomas.has('mar') && biomas.has('praia') && biomas.has('floresta'));

// --- Ferramentas do pincel (2 segundos de aplicação cada)
function aplicar(ferramenta: Parameters<Terreno['aplicarPincel']>[0], x: number, z: number, raio = 70) {
  for (let i = 0; i < 40; i++) terreno.aplicarPincel(ferramenta, x, z, raio, 0.05, 1);
}
// Criar terra no meio do mar (canto do mapa)
const antesCriar = contarTerra(terreno);
aplicar('criar', 130, 130);
ok('🏝️ Criar terra levanta ilha do mar', terreno.alturaEm(130, 130) > 1 && contarTerra(terreno) > antesCriar,
  `(altura no centro ${terreno.alturaEm(130, 130).toFixed(1)})`);
// Aumentar alarga
const antesAumentar = contarTerra(terreno);
aplicar('aumentar', 130, 130, 110);
ok('⛰️ Aumentar alarga a ilha', contarTerra(terreno) > antesAumentar,
  `(${antesAumentar} → ${contarTerra(terreno)} células de terra)`);
// Elevar / abaixar
const h0 = terreno.alturaEm(130, 130);
aplicar('elevar', 130, 130, 45);
const h1 = terreno.alturaEm(130, 130);
aplicar('abaixar', 130, 130, 45);
const h2 = terreno.alturaEm(130, 130);
ok('⬆️ Elevar sobe e ⬇️ Abaixar desce', h1 > h0 + 2 && h2 < h1 - 2, `(${h0.toFixed(1)} → ${h1.toFixed(1)} → ${h2.toFixed(1)})`);
// Apagar afunda
aplicar('apagar', 130, 130, 90);
ok('🌊 Apagar afunda de volta ao mar', terreno.alturaEm(130, 130) < 0,
  `(altura ${terreno.alturaEm(130, 130).toFixed(1)})`);

// --- Desempenho do pincel (quadro de 60fps = 16ms)
const t0 = performance.now();
for (let i = 0; i < 60; i++) terreno.aplicarPincel('elevar', 540, 480, 150, 0.016, 1);
const porQuadro = (performance.now() - t0) / 60;
ok('Pincel grande é rápido (<8ms por quadro)', porQuadro < 8, `(${porQuadro.toFixed(2)}ms)`);

// --- Raio da câmera bate no terreno
const origem = new THREE.Vector3(0, 700, 700);
const dir = new THREE.Vector3(0, -0.7, -0.7).normalize();
const bateu = terreno.raioNoTerreno(origem, dir);
ok('Raio da câmera encontra o chão', !!bateu, bateu ? `(y=${bateu.y.toFixed(1)})` : '');

// --- Salvar / carregar
const texto = terreno.serializar();
const copia = new Terreno();
const restaurou = copia.restaurar(texto, terreno.semente, 1);
ok('Salvar/carregar preserva o terreno', restaurou &&
  Math.abs(copia.alturaEm(540, 480) - terreno.alturaEm(540, 480)) < 0.02 &&
  Math.abs(contarTerra(copia) - contarTerra(terreno)) < total * 0.001, `(${(texto.length / 1024).toFixed(0)} KB salvos)`);

// --- Tempo: dia/noite e estações
const cena = new THREE.Scene();
cena.fog = new THREE.Fog(0x000000, 100, 200);
const tempo = new Tempo(cena);
ok('Começa em 1º de janeiro do Ano 0 de manhã', tempo.dia === 1 && tempo.ano === 0 && tempo.hora >= 9 && tempo.hora < 10, `(${tempo.data.texto})`);
const luzManha = tempo.luzDoDia;
tempo.definir(1, 0);
ok('Meia-noite é escura', tempo.luzDoDia === 0 && luzManha > 0.3);
tempo.definir(1, 12);
ok('Meio-dia é claro', tempo.luzDoDia > 0.95);
tempo.definirAnos(0, 12);
tempo.velocidade = 5;
tempo.avancar(24); // 24s reais a 5x = 1 ano do calendário (120s/ano a 1x)
ok('Velocidade 5x (máxima) avança um ano inteiro', tempo.ano === 1 && tempo.dia === 361, `(${tempo.data.texto})`);
tempo.definirAnos(0.8, 10); // outubro do Ano 0
ok('Outubro é inverno', tempo.nomeEstacao.includes('Inverno'), `(${tempo.data.texto})`);
const ceuDia = tempo.atualizarCena(cena, new THREE.Vector3()).clone();
tempo.definirAnos(0.8, 0);
const ceuNoite = tempo.atualizarCena(cena, new THREE.Vector3()).clone();
ok('Céu da noite é mais escuro que o do dia',
  ceuNoite.r + ceuNoite.g + ceuNoite.b < ceuDia.r + ceuDia.g + ceuDia.b);

// --- Recolorir por estação não quebra
terreno.recoloreTudo(3);
terreno.recoloreTudo(0);
ok('Recolorir por estação (inverno/primavera) roda sem erro', true);

console.log(falhas === 0 ? '\n🎉 TODOS OS TESTES PASSARAM' : `\n⚠️ ${falhas} teste(s) falharam`);
process.exit(falhas === 0 ? 0 : 1);
