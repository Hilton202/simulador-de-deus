// ============================================================
// AGENTES / ANIMAL — coelhos (presas) e lobos (predadores).
// Comportamento próprio: pastar, caçar, fugir, reproduzir.
// A população se regula sozinha: muito coelho atrai lobo,
// muito lobo passa fome e diminui.
// ============================================================
import type { Sexo } from './pessoa';
import type { PontoRota } from '../mundo/navegacao';

export type Especie = 'coelho' | 'lobo';
export type AcaoAnimal = 'parado' | 'pastar' | 'cacando' | 'fugindo' | 'dormir' | 'passear';

export interface Animal {
  id: number;
  especie: Especie;
  sexo: Sexo;
  idade: number; // anos (1 dia de jogo = 1 ano)
  x: number; z: number;
  angulo: number;
  andando: boolean;
  fome: number;  // 100 = cheio, 0 = faminto
  saude: number; // 0..100
  gestacao: number; // dias restantes (0 = não)
  doenca: number;
  fertilidadeAte: number;
  acao: AcaoAnimal;
  alvoX: number; alvoZ: number;
  alvoId: number; // presa sendo caçada (lobo)
  tempoAcao: number;
  rota: PontoRota[]; // caminho por terra (animal não atravessa o mar)
  proxDecisao: number;
  ultimoFilhoEm: number;
}

export const INFO_ESPECIE: Record<Especie, {
  nome: string; icone: string; velocidade: number; vidaMax: number; gestacaoDias: number;
}> = {
  coelho: { nome: 'Coelho', icone: '🐰', velocidade: 1300, vidaMax: 9, gestacaoDias: 0.9 },
  lobo: { nome: 'Lobo', icone: '🐺', velocidade: 1980, vidaMax: 14, gestacaoDias: 1.6 },
};

export function criarAnimal(
  id: number, especie: Especie, x: number, z: number, agora: number,
  rng: () => number, idade?: number,
): Animal {
  return {
    id, especie,
    sexo: rng() < 0.5 ? 'F' : 'M',
    idade: idade ?? 1 + rng() * 3,
    x, z,
    angulo: rng() * Math.PI * 2,
    andando: false,
    fome: 60 + rng() * 35,
    saude: 90 + rng() * 10,
    gestacao: 0,
    doenca: 0,
    fertilidadeAte: -10,
    acao: 'parado',
    alvoX: x, alvoZ: z,
    alvoId: 0,
    tempoAcao: 0,
    rota: [],
    proxDecisao: agora + rng() * 0.02,
    ultimoFilhoEm: -10,
  };
}
