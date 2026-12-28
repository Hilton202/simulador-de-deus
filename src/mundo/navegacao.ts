// ============================================================
// MUNDO / NAVEGAÇÃO — Etapa 8: água é BARREIRA de verdade.
// Pedido do Hilton: "criei um rio no mapa e as pessoas
// atravessavam pela água; elas não devem fazer isso, têm que
// criar barcos". Aqui mora o caminho: por terra contornando
// rio/mar (A* numa grade grossa), por ponte quando existe, e
// de barco quando a comunidade tem embarcação. Ninguém anda
// sobre a água: quem cair nela nada devagar (e pode se afogar).
// Lógica pura, testável no Node.
// ============================================================

export interface SoloNavegavel {
  alturaEm(x: number, z: number): number;
}

/** Um ponto do caminho; barco=true = trecho navegado. */
export interface PontoRota { x: number; z: number; barco: boolean }

/** Ponte construída por uma comunidade (torna a água atravessável). */
export interface Ponte { x: number; z: number; raio: number }

export const ALTURA_AGUA = 0.35; // até aqui é água (mar/rio)
const CELULA_NAV = 15;           // grade do A*: 72 x 64 células
const GRADE_NAV_X = Math.ceil(1080 / CELULA_NAV);
const GRADE_NAV_Z = Math.ceil(960 / CELULA_NAV);

export function ehAgua(solo: SoloNavegavel, x: number, z: number): boolean {
  return solo.alturaEm(x, z) <= ALTURA_AGUA;
}

function sobrePonte(x: number, z: number, pontes: Ponte[]): boolean {
  return pontes.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 <= p.raio * p.raio);
}

/** A linha reta entre dois pontos cruza água (sem ponte)? */
export function linhaCruzaAgua(
  solo: SoloNavegavel, ax: number, az: number, bx: number, bz: number,
  pontes: Ponte[] = [],
): boolean {
  const distancia = Math.hypot(bx - ax, bz - az);
  const passos = Math.max(2, Math.ceil(distancia / 8));
  for (let i = 1; i < passos; i++) {
    const t = i / passos;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (ehAgua(solo, x, z) && !sobrePonte(x, z, pontes)) return true;
  }
  return false;
}

// ------------------------------------------------------------
// A* genérico na grade grossa. `passavel` decide onde pode pisar
// (terra firme p/ andar; água rasa/praia p/ navegar).
// ------------------------------------------------------------
function buscarCaminho(
  solo: SoloNavegavel,
  origem: { x: number; z: number },
  destino: { x: number; z: number },
  passavel: (x: number, z: number) => boolean,
): { x: number; z: number }[] | null {
  const celulaDe = (x: number, z: number) => ({
    gx: Math.max(0, Math.min(GRADE_NAV_X - 1, Math.floor(x / CELULA_NAV))),
    gz: Math.max(0, Math.min(GRADE_NAV_Z - 1, Math.floor(z / CELULA_NAV))),
  });
  const centro = (gx: number, gz: number) => ({
    x: gx * CELULA_NAV + CELULA_NAV / 2,
    z: gz * CELULA_NAV + CELULA_NAV / 2,
  });
  const inicio = celulaDe(origem.x, origem.z);
  const fim = celulaDe(destino.x, destino.z);
  const chave = (gx: number, gz: number) => gz * GRADE_NAV_X + gx;
  const passavelCelula = (gx: number, gz: number) => {
    const c = centro(gx, gz);
    return passavel(c.x, c.z);
  };
  // Origem/destino podem cair numa célula "ruim" (praia fina):
  // aceita a célula inicial/final mesmo assim, o resto obedece.
  const aberto = new Map<number, number>(); // chave -> f
  const veioDe = new Map<number, number>();
  const custoG = new Map<number, number>();
  const heuristica = (gx: number, gz: number) =>
    Math.hypot(gx - fim.gx, gz - fim.gz);
  const kInicio = chave(inicio.gx, inicio.gz);
  aberto.set(kInicio, heuristica(inicio.gx, inicio.gz));
  custoG.set(kInicio, 0);
  let iteracoes = 0;
  while (aberto.size && iteracoes++ < 9000) {
    // Pega o menor f (grade pequena: varredura simples basta)
    let atual = -1, melhorF = Infinity;
    for (const [k, f] of aberto) if (f < melhorF) { melhorF = f; atual = k; }
    if (atual === chave(fim.gx, fim.gz)) {
      // Reconstrói o caminho
      const celulas: { x: number; z: number }[] = [];
      let k: number | undefined = atual;
      while (k !== undefined) {
        celulas.push(centro(k % GRADE_NAV_X, Math.floor(k / GRADE_NAV_X)));
        k = veioDe.get(k);
      }
      celulas.reverse();
      return simplificar(celulas);
    }
    aberto.delete(atual);
    const gx = atual % GRADE_NAV_X, gz = Math.floor(atual / GRADE_NAV_X);
    const gAtual = custoG.get(atual) ?? Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = gx + dx, nz = gz + dz;
        if (nx < 0 || nz < 0 || nx >= GRADE_NAV_X || nz >= GRADE_NAV_Z) continue;
        const ehFim = nx === fim.gx && nz === fim.gz;
        if (!ehFim && !passavelCelula(nx, nz)) continue;
        // Diagonal não corta quina de água/terra proibida
        if (dx && dz && !passavelCelula(gx + dx, gz) && !passavelCelula(gx, gz + dz)) continue;
        const k = chave(nx, nz);
        const g = gAtual + (dx && dz ? 1.414 : 1);
        if (g < (custoG.get(k) ?? Infinity)) {
          custoG.set(k, g);
          veioDe.set(k, atual);
          aberto.set(k, g + heuristica(nx, nz));
        }
      }
    }
  }
  return null;
}

/** Remove pontos redundantes (mesma direção) para andar suave. */
function simplificar(pontos: { x: number; z: number }[]): { x: number; z: number }[] {
  if (pontos.length <= 2) return pontos;
  const saida = [pontos[0]];
  for (let i = 1; i < pontos.length - 1; i++) {
    const a = saida[saida.length - 1], b = pontos[i], c = pontos[i + 1];
    const cruz = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
    if (Math.abs(cruz) > 1) saida.push(b);
  }
  saida.push(pontos[pontos.length - 1]);
  return saida;
}

/** Rota andando: só terra firme (e pontes). Null = ilha separada. */
export function rotaTerra(
  solo: SoloNavegavel,
  origem: { x: number; z: number },
  destino: { x: number; z: number },
  pontes: Ponte[] = [],
): PontoRota[] | null {
  if (!linhaCruzaAgua(solo, origem.x, origem.z, destino.x, destino.z, pontes)) {
    return [{ x: destino.x, z: destino.z, barco: false }];
  }
  const caminho = buscarCaminho(solo, origem, destino,
    (x, z) => !ehAgua(solo, x, z) || sobrePonte(x, z, pontes));
  if (!caminho) return null;
  const rota = caminho.slice(1).map((p) => ({ ...p, barco: false }));
  rota.push({ x: destino.x, z: destino.z, barco: false });
  return rota;
}

/** Ponto de embarque: terra perto da água, perto de onde a pessoa está. */
export function pontoDeEmbarque(
  solo: SoloNavegavel, x: number, z: number, raioMax = 260,
): { x: number; z: number } | null {
  let melhor: { x: number; z: number; d: number } | null = null;
  for (let r = 12; r <= raioMax; r += 14) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (px < 10 || pz < 10 || px > 1070 || pz > 950) continue;
      if (ehAgua(solo, px, pz)) continue;
      // Precisa ter água bem do lado (é uma costa, não o miolo da ilha)
      const temAguaPerto = [[16, 0], [-16, 0], [0, 16], [0, -16]]
        .some(([dx, dz]) => ehAgua(solo, px + dx, pz + dz));
      if (!temAguaPerto) continue;
      const d = Math.hypot(px - x, pz - z);
      if (!melhor || d < melhor.d) melhor = { x: px, z: pz, d };
    }
    if (melhor) return { x: melhor.x, z: melhor.z };
  }
  return null;
}

/**
 * Rota completa: tenta andar contornando; se a água separa e a
 * comunidade tem barco, embarca, navega e desembarca do outro
 * lado. Sem barco e sem caminho por terra: null (não atravessa).
 */
export function rotaCompleta(
  solo: SoloNavegavel,
  origem: { x: number; z: number },
  destino: { x: number; z: number },
  pontes: Ponte[] = [],
  temBarco = false,
): PontoRota[] | null {
  const porTerra = rotaTerra(solo, origem, destino, pontes);
  if (porTerra) return porTerra;
  if (!temBarco) return null;
  const embarque = pontoDeEmbarque(solo, origem.x, origem.z);
  const desembarque = pontoDeEmbarque(solo, destino.x, destino.z);
  if (!embarque || !desembarque) return null;
  // Trecho de água entre as duas costas (pode passar por praia rasa)
  const agua = buscarCaminho(solo, embarque, desembarque,
    (x, z) => solo.alturaEm(x, z) <= 1.6);
  if (!agua) return null;
  const rota: PontoRota[] = [];
  const ateEmbarque = rotaTerra(solo, origem, embarque, pontes);
  if (ateEmbarque) rota.push(...ateEmbarque);
  else rota.push({ ...embarque, barco: false });
  for (const p of agua.slice(1)) rota.push({ ...p, barco: true });
  rota.push({ ...desembarque, barco: true });
  const ateDestino = rotaTerra(solo, desembarque, destino, pontes);
  if (ateDestino) rota.push(...ateDestino);
  else rota.push({ x: destino.x, z: destino.z, barco: false });
  return rota;
}

/** Largura aproximada da água num ponto (p/ decidir ponte). */
export function larguraDaAgua(
  solo: SoloNavegavel, x: number, z: number,
): number {
  if (!ehAgua(solo, x, z)) return 0;
  let menor = Infinity;
  for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
    let largura = 0;
    for (const sinal of [1, -1]) {
      for (let d = 6; d <= 180; d += 6) {
        if (!ehAgua(solo, x + dx * d * sinal, z + dz * d * sinal)) break;
        largura = d;
      }
    }
    menor = Math.min(menor, largura);
  }
  return menor === Infinity ? 180 : menor;
}
