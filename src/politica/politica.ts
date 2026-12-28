// ============================================================
// POLÍTICA — Etapa 7: diplomacia e guerra entre comunidades.
// Relações de amizade/hostilidade nascem do comércio, da fé,
// da distância e das guerras passadas. Daí surgem alianças,
// pactos de não-agressão, tributo/vassalagem, guerras com
// batalha visível no mapa, cerco, saque, conquista ou paz
// negociada — e golpes/revoltas que trocam líder e governo.
//
// Lógica pura (sem Three.js), como comunidades.ts: mexe nos
// dados da Simulacao; o desenho dos soldados é o bonequinho
// normal com emote ⚔️ (renderizacao.ts já cuida disso).
// ============================================================
import type { Pessoa } from '../agentes/pessoa';
import type { Simulacao } from '../agentes/simulacao';
import type { Comunidade } from '../comunidades/comunidades';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (ax: number, az: number, bx: number, bz: number) =>
  Math.hypot(ax - bx, az - bz);

export interface RelacaoComunidades {
  aId: number; bId: number;      // sempre aId < bId
  valor: number;                 // -100 (ódio) .. 100 (irmandade)
  alianca: boolean;
  naoAgressaoAte: number;        // ano (sim.agora) até quando vale o pacto
  vassaloId: number;             // comunidade vassala da outra (0 = nenhuma)
  ultimaGuerraEm: number;
  ultimoTributo: number;
}

export interface Guerra {
  id: number;
  atacanteId: number;
  defensorId: number;
  iniciadaEm: number;
  motivo: string;
  soldadosIds: number[];         // exército atacante (marcha p/ o alvo)
  defensoresIds: number[];       // defensores (+ aliados que ajudaram)
  forcaInicialA: number;
  forcaInicialD: number;
  baixasA: number;
  baixasD: number;
  ultimoCombate: number;
}

export interface RelacaoInfo {
  outra: Comunidade;
  valor: number;
  rotulo: string;                // "🤝 Aliada", "⚔️ Em guerra", "😠 Hostil"…
}

export class PoliticaSistema {
  relacoes: RelacaoComunidades[] = [];
  guerras: Guerra[] = [];
  private proximoId = 1;
  private acumulador = 0;
  private ultimaAvaliacao = -10;

  constructor(private rng: () => number = Math.random) {}

  reiniciar() {
    this.relacoes = []; this.guerras = [];
    this.proximoId = 1; this.acumulador = 0; this.ultimaAvaliacao = -10;
  }

  /** Relação entre duas comunidades (cria neutra se não existir). */
  relacao(aId: number, bId: number): RelacaoComunidades {
    const [a, b] = aId < bId ? [aId, bId] : [bId, aId];
    let r = this.relacoes.find((x) => x.aId === a && x.bId === b);
    if (!r) {
      r = {
        aId: a, bId: b, valor: 0, alianca: false,
        naoAgressaoAte: -10, vassaloId: 0, ultimaGuerraEm: -10, ultimoTributo: 0,
      };
      this.relacoes.push(r);
    }
    return r;
  }

  emGuerra(aId: number, bId: number): Guerra | undefined {
    return this.guerras.find((g) =>
      (g.atacanteId === aId && g.defensorId === bId) ||
      (g.atacanteId === bId && g.defensorId === aId));
  }

  /** Relações principais de uma comunidade, p/ o painel. */
  relacoesDe(sim: Simulacao, c: Comunidade): RelacaoInfo[] {
    return sim.comunidades.comunidades
      .filter((o) => o.id !== c.id)
      .map((outra) => {
        const r = this.relacao(c.id, outra.id);
        const guerra = this.emGuerra(c.id, outra.id);
        const rotulo = guerra ? '⚔️ EM GUERRA'
          : r.vassaloId === c.id ? `🏳️ Vassala de ${outra.nome}`
          : r.vassaloId === outra.id ? `👑 Suserana de ${outra.nome}`
          : r.alianca ? '🤝 Aliada'
          : sim.agora < r.naoAgressaoAte ? '🕊️ Pacto de paz'
          : r.valor >= 45 ? '😊 Amiga'
          : r.valor <= -45 ? '😠 Hostil'
          : r.valor <= -18 ? '😐 Desconfiada'
          : '🙂 Neutra';
        return { outra, valor: Math.round(r.valor), rotulo };
      })
      .sort((x, y) => Math.abs(y.valor) - Math.abs(x.valor));
  }

  private avisar(sim: Simulacao, texto: string, x: number, z: number) {
    sim.comunidades.filaAvisos.push({ texto, x, z });
  }

  private historia(sim: Simulacao, icone: string, texto: string) {
    sim.religiao.registrarHistoria(sim, icone, texto);
  }

  // ------------------------------------------------------------
  // Força militar: adultos armados conforme a era
  // (lanças → espadas → armas de fogo → veículos)
  // ------------------------------------------------------------
  forcaDe(sim: Simulacao, ids: number[], era: number): number {
    const arma = 1 + era * 0.45;
    let forca = 0;
    for (const id of ids) {
      const p = sim.pessoaPorId(id);
      if (!p) continue;
      forca += (0.55 + p.habilidade / 70 + p.personalidade.coragem * 0.55) *
        arma * clamp(p.saude / 100, 0.15, 1);
    }
    return forca;
  }

  /** Adultos aptos a lutar (não leva líder, grávidas nem velhos). */
  private recrutar(sim: Simulacao, c: Comunidade, maximo: number): Pessoa[] {
    const membros = sim.comunidades.membros(sim, c.id)
      .filter((p) => p.idade >= 17 && p.idade <= 52 && p.saude > 45 &&
        p.gestacao === 0 && p.id !== c.liderId && p.acao !== 'migrar' &&
        p.acao !== 'guerreiro')
      .sort((a, b) => (b.personalidade.coragem + b.habilidade / 100) -
        (a.personalidade.coragem + a.habilidade / 100));
    // Nunca leva mais de ~45% dos adultos: a vila precisa continuar viva.
    const teto = Math.max(2, Math.floor(membros.length * 0.45));
    return membros.slice(0, Math.min(maximo, teto));
  }

  private mandarSoldados(sim: Simulacao, soldados: Pessoa[],
    alvoX: number, alvoZ: number) {
    soldados.forEach((p, i) => {
      // Rota de verdade: contorna a água ou embarca nos barcos da
      // comunidade — exército não anda sobre o mar (Etapa 8).
      sim.irPara(p, 'guerreiro',
        alvoX + ((i % 4) - 1.5) * 20,
        alvoZ + (Math.floor(i / 4) - 1) * 20, 3);
      p.proxDecisao = sim.agora + 3;
      p.necessidades.seguranca = clamp(p.necessidades.seguranca - 18, 0, 100);
    });
  }

  private liberarSoldados(sim: Simulacao, ids: number[], texto?: string) {
    for (const id of ids) {
      const p = sim.pessoaPorId(id);
      if (!p) continue;
      if (p.acao === 'guerreiro') {
        sim.irPara(p, 'voltar', p.larX, p.larZ, 0.1);
        p.proxDecisao = sim.agora + 0.05;
      }
      if (texto) sim.lembrar(p, texto);
    }
  }

  // ------------------------------------------------------------
  // Diplomacia: aliança, pacto, tributo, rompimento
  // ------------------------------------------------------------
  formarAlianca(sim: Simulacao, a: Comunidade, b: Comunidade): boolean {
    const r = this.relacao(a.id, b.id);
    if (r.alianca || this.emGuerra(a.id, b.id)) return false;
    r.alianca = true;
    r.valor = clamp(r.valor + 22, -100, 100);
    r.naoAgressaoAte = Math.max(r.naoAgressaoAte, sim.agora + 8);
    this.historia(sim, '🤝', `${a.nome} e ${b.nome} formaram uma ALIANÇA! Comércio e defesa mútua.`);
    this.avisar(sim, `🤝 ${a.nome} e ${b.nome} viraram aliadas! Toque para ver.`,
      (a.x + b.x) / 2, (a.z + b.z) / 2);
    return true;
  }

  romperAlianca(sim: Simulacao, a: Comunidade, b: Comunidade, motivo = 'desconfiança') {
    const r = this.relacao(a.id, b.id);
    if (!r.alianca) return;
    r.alianca = false;
    r.valor = clamp(r.valor - 30, -100, 100);
    this.historia(sim, '💔', `A aliança entre ${a.nome} e ${b.nome} foi rompida (${motivo}).`);
  }

  /** Tributo anual do vassalo para o suserano. */
  private cobrarTributo(sim: Simulacao, r: RelacaoComunidades) {
    if (!r.vassaloId || sim.agora - r.ultimoTributo < 1) return;
    r.ultimoTributo = sim.agora;
    const vassalo = sim.comunidades.porId(r.vassaloId);
    const suserano = sim.comunidades.porId(r.aId === r.vassaloId ? r.bId : r.aId);
    if (!vassalo || !suserano) return;
    const ouro = Math.min(vassalo.tesouro * 0.14, 60);
    const comida = Math.min(vassalo.estoque.comida * 0.12, 24);
    vassalo.tesouro -= ouro; suserano.tesouro += ouro;
    vassalo.estoque.comida -= comida; suserano.estoque.comida += comida;
    vassalo.descontentamento = clamp(vassalo.descontentamento + 4, 0, 100);
  }

  // ------------------------------------------------------------
  // Guerra: declaração, marcha, batalha, cerco e desfecho
  // ------------------------------------------------------------
  declararGuerra(sim: Simulacao, atacante: Comunidade, defensor: Comunidade,
    motivo: string): Guerra | null {
    if (atacante.id === defensor.id || this.emGuerra(atacante.id, defensor.id)) return null;
    const soldados = this.recrutar(sim, atacante, 14);
    if (soldados.length < 2) return null;
    const r = this.relacao(atacante.id, defensor.id);
    r.alianca = false;
    r.valor = clamp(r.valor - 45, -100, 100);
    r.ultimaGuerraEm = sim.agora;
    const defensores = this.recrutar(sim, defensor, 14);
    // Defesa mútua: aliados do defensor mandam soldados ajudar.
    const ajudantes: Pessoa[] = [];
    for (const outra of sim.comunidades.comunidades) {
      if (outra.id === defensor.id || outra.id === atacante.id) continue;
      if (this.relacao(defensor.id, outra.id).alianca) {
        ajudantes.push(...this.recrutar(sim, outra, 4));
        this.historia(sim, '🤝', `${outra.nome} mandou soldados defender a aliada ${defensor.nome}!`);
      }
    }
    const guerra: Guerra = {
      id: this.proximoId++,
      atacanteId: atacante.id, defensorId: defensor.id,
      iniciadaEm: sim.agora, motivo,
      soldadosIds: soldados.map((p) => p.id),
      defensoresIds: [...defensores, ...ajudantes].map((p) => p.id),
      forcaInicialA: 0, forcaInicialD: 0,
      baixasA: 0, baixasD: 0, ultimoCombate: sim.agora,
    };
    guerra.forcaInicialA = Math.max(1, this.forcaDe(sim, guerra.soldadosIds, atacante.era));
    guerra.forcaInicialD = Math.max(1, this.forcaDe(sim, guerra.defensoresIds, defensor.era));
    this.guerras.push(guerra);
    this.mandarSoldados(sim, soldados, defensor.x, defensor.z);
    this.mandarSoldados(sim, [...defensores, ...ajudantes], defensor.x, defensor.z);
    for (const p of soldados) sim.lembrar(p, `Marchando para a guerra contra ${defensor.nome}! ⚔️`);
    for (const p of defensores) sim.lembrar(p, `${atacante.nome} declarou guerra! Defendam ${defensor.nome}! ⚔️`);
    // Civis do defensor entram em pânico
    for (const p of sim.comunidades.membros(sim, defensor.id)) {
      p.necessidades.seguranca = clamp(p.necessidades.seguranca - 30, 0, 100);
    }
    defensor.descontentamento = clamp(defensor.descontentamento + 10, 0, 100);
    this.historia(sim, '⚔️',
      `GUERRA! ${atacante.nome} atacou ${defensor.nome} (${motivo}). ` +
      `${soldados.length} soldados marcharam.`);
    this.avisar(sim, `⚔️ GUERRA: ${atacante.nome} atacou ${defensor.nome}! Toque para ver.`,
      defensor.x, defensor.z);
    return guerra;
  }

  /** Paz (negociada ou forçada pelo deus): soldados voltam para casa. */
  fazerPaz(sim: Simulacao, guerra: Guerra, texto: string, pactoAnos = 5) {
    const atacante = sim.comunidades.porId(guerra.atacanteId);
    const defensor = sim.comunidades.porId(guerra.defensorId);
    this.liberarSoldados(sim, guerra.soldadosIds, 'A guerra acabou. Voltando para casa 🕊️');
    this.liberarSoldados(sim, guerra.defensoresIds, 'A guerra acabou! 🕊️');
    const r = this.relacao(guerra.atacanteId, guerra.defensorId);
    r.naoAgressaoAte = Math.max(r.naoAgressaoAte, sim.agora + pactoAnos);
    r.valor = clamp(r.valor + 18, -100, 100);
    this.guerras = this.guerras.filter((g) => g.id !== guerra.id);
    this.historia(sim, '🕊️', texto);
    if (defensor) {
      this.avisar(sim, `🕊️ Paz entre ${atacante?.nome ?? '?'} e ${defensor.nome}! Toque para ver.`,
        defensor.x, defensor.z);
    }
  }

  /** 🕊️ Ordem divina: força a paz de todas as guerras da comunidade. */
  forcarPaz(sim: Simulacao, c: Comunidade): number {
    const guerras = this.guerras.filter(
      (g) => g.atacanteId === c.id || g.defensorId === c.id);
    for (const g of [...guerras]) {
      const outra = sim.comunidades.porId(
        g.atacanteId === c.id ? g.defensorId : g.atacanteId);
      this.fazerPaz(sim, g,
        `Uma voz do céu ordenou a paz entre ${c.nome} e ${outra?.nome ?? 'o rival'}! 🕊️✨`, 7);
      // Quem ouviu a voz lembra do milagre da paz
      for (const p of sim.comunidades.membros(sim, c.id).slice(0, 6)) {
        p.fe = clamp(p.fe + 6, 0, 100);
        sim.lembrar(p, 'A voz do céu parou a guerra! 🕊️✨');
      }
    }
    // Mesmo sem guerra, a ordem acalma as relações
    for (const outra of sim.comunidades.comunidades) {
      if (outra.id === c.id) continue;
      const r = this.relacao(c.id, outra.id);
      r.valor = clamp(r.valor + 20, -100, 100);
      r.naoAgressaoAte = Math.max(r.naoAgressaoAte, sim.agora + 5);
    }
    return guerras.length;
  }

  /** ⚔️ Ordem divina: incita a comunidade a atacar a vizinha mais hostil. */
  incitarGuerra(sim: Simulacao, c: Comunidade): Guerra | null {
    const candidatas = sim.comunidades.comunidades
      .filter((o) => o.id !== c.id && !this.emGuerra(c.id, o.id) &&
        sim.comunidades.membros(sim, o.id).length >= 4)
      .sort((a, b) => this.relacao(c.id, a.id).valor - this.relacao(c.id, b.id).valor);
    const alvo = candidatas[0];
    if (!alvo) return null;
    const r = this.relacao(c.id, alvo.id);
    r.naoAgressaoAte = -10; // a voz do céu rasga o pacto
    return this.declararGuerra(sim, c, alvo, 'a voz do céu mandou');
  }

  /** Uma rodada de combate entre os exércitos que se encontraram. */
  private combater(sim: Simulacao, g: Guerra, dt: number) {
    const atacante = sim.comunidades.porId(g.atacanteId);
    const defensor = sim.comunidades.porId(g.defensorId);
    if (!atacante || !defensor) { this.fazerPaz(sim, g, 'A guerra acabou sem vencedor.'); return; }
    const vivosA = g.soldadosIds.filter((id) => sim.pessoaPorId(id));
    const vivosD = g.defensoresIds.filter((id) => sim.pessoaPorId(id));
    g.soldadosIds = vivosA; g.defensoresIds = vivosD;
    // Soldado em marcha tem suprimento: não morre de fome no caminho
    for (const id of [...vivosA, ...vivosD]) {
      const p = sim.pessoaPorId(id)!;
      p.necessidades.fome = Math.max(p.necessidades.fome, 34);
      p.necessidades.sono = Math.max(p.necessidades.sono, 30);
    }
    // Atacantes ainda marchando? Espera chegarem perto do alvo.
    const chegados = vivosA.filter((id) => {
      const p = sim.pessoaPorId(id)!;
      return dist(p.x, p.z, defensor.x, defensor.z) < 175;
    });
    const duracao = sim.agora - g.iniciadaEm;
    if (chegados.length < Math.max(1, vivosA.length * 0.5) && duracao < 1.6) return;

    const forcaA = this.forcaDe(sim, vivosA, atacante.era);
    const forcaD = this.forcaDe(sim, vivosD, defensor.era) * 1.18; // quem defende tem vantagem
    // Baixas proporcionais à força inimiga, com teto por rodada
    const aplicarBaixas = (ids: number[], forcaInimiga: number): number => {
      let mortes = 0;
      const esperado = clamp(forcaInimiga * 0.16 * dt * 8, 0, 2.2);
      for (const id of ids) {
        const p = sim.pessoaPorId(id);
        if (!p) continue;
        const dano = (6 + this.rng() * 16) * clamp(forcaInimiga / 9, 0.35, 2.2) * dt * 8;
        p.saude = clamp(p.saude - dano, 0, 100);
        p.necessidades.seguranca = 4;
        if ((p.saude <= 0 || this.rng() < esperado / Math.max(1, ids.length)) &&
          mortes < 2) {
          sim.matarPessoa(id, 'Morri na guerra ⚔️🕊️');
          mortes++;
        }
      }
      return mortes;
    };
    if (vivosD.length) g.baixasD += aplicarBaixas(vivosD, forcaA);
    if (vivosA.length) g.baixasA += aplicarBaixas(vivosA, forcaD);
    g.ultimoCombate = sim.agora;

    const restA = g.soldadosIds.filter((id) => sim.pessoaPorId(id));
    const restD = g.defensoresIds.filter((id) => sim.pessoaPorId(id));
    const forcaRestA = this.forcaDe(sim, restA, atacante.era);
    const forcaRestD = this.forcaDe(sim, restD, defensor.era);
    const moralA = forcaRestA / g.forcaInicialA;
    const moralD = forcaRestD / g.forcaInicialD;

    // Defensor quebrado (ou sem defensores): cerco, saque e conquista
    if (!restD.length || moralD < 0.34 || (moralD < 0.5 && forcaRestA > forcaRestD * 1.7)) {
      this.conquistar(sim, g, atacante, defensor);
      return;
    }
    // Atacante quebrado: foge e pede paz
    if (!restA.length || moralA < 0.34) {
      const reparacao = Math.min(atacante.tesouro * 0.2, 90);
      atacante.tesouro -= reparacao; defensor.tesouro += reparacao;
      this.fazerPaz(sim, g,
        `${defensor.nome} repeliu o ataque de ${atacante.nome}! ` +
        `Baixas: ${g.baixasA} × ${g.baixasD}. Reparação de ${Math.floor(reparacao)} 🪙.`);
      return;
    }
    // Guerra longa e equilibrada: paz negociada
    if (duracao > 2.6) {
      this.fazerPaz(sim, g,
        `Cansados de lutar, ${atacante.nome} e ${defensor.nome} negociaram a paz ` +
        `(baixas ${g.baixasA} × ${g.baixasD}).`);
    }
  }

  /** Vitória do atacante: saque + vassalagem ou absorção. */
  private conquistar(sim: Simulacao, g: Guerra,
    atacante: Comunidade, defensor: Comunidade) {
    // Cerco: casas e obras do defensor sofrem
    const casas = sim.destruirCasas(defensor.x, defensor.z, 150, 0.45);
    sim.comunidades.destruirConstrucoes(defensor.x, defensor.z, 130);
    // Saque: tesouro e estoque mudam de dono
    const saqueOuro = defensor.tesouro * 0.55;
    defensor.tesouro -= saqueOuro; atacante.tesouro += saqueOuro;
    for (const tipo of ['comida', 'madeira', 'pedra', 'ferro'] as const) {
      const qtd = defensor.estoque[tipo] * 0.5;
      defensor.estoque[tipo] -= qtd; atacante.estoque[tipo] += qtd;
    }
    const membrosDefensor = sim.comunidades.membros(sim, defensor.id);
    const r = this.relacao(atacante.id, defensor.id);
    if (membrosDefensor.length <= 8) {
      // Comunidade pequena é absorvida: o povo vira membro do vencedor
      for (const p of membrosDefensor) {
        p.comunidadeId = atacante.id;
        p.larX = atacante.x + (this.rng() - 0.5) * 90;
        p.larZ = atacante.z + (this.rng() - 0.5) * 90;
        const terra = sim.terraPerto(p.larX, p.larZ, 90);
        if (terra) { p.larX = terra.x; p.larZ = terra.z; }
        p.casaId = 0; p.cargo = '';
        sim.lembrar(p, `${defensor.nome} caiu… agora moro em ${atacante.nome} 🏳️`);
      }
      this.removerComunidade(sim, defensor.id);
      this.historia(sim, '🏳️',
        `${atacante.nome} conquistou e absorveu ${defensor.nome}! ` +
        `${casas} casas destruídas, saque de ${Math.floor(saqueOuro)} 🪙.`);
      this.avisar(sim, `🏳️ ${atacante.nome} conquistou ${defensor.nome}! Toque para ver.`,
        defensor.x, defensor.z);
    } else {
      // Vassalagem: continua existindo, mas paga tributo ao vencedor
      r.vassaloId = defensor.id;
      r.ultimoTributo = sim.agora;
      defensor.descontentamento = clamp(defensor.descontentamento + 26, 0, 100);
      for (const p of membrosDefensor.slice(0, 8)) {
        sim.lembrar(p, `Perdemos a guerra… ${defensor.nome} virou vassala de ${atacante.nome} 🏳️`);
      }
      this.historia(sim, '🏳️',
        `${atacante.nome} venceu a guerra: ${defensor.nome} virou sua VASSALA e pagará tributo. ` +
        `Saque de ${Math.floor(saqueOuro)} 🪙, ${casas} casas destruídas.`);
      this.avisar(sim, `🏳️ ${defensor.nome} virou vassala de ${atacante.nome}! Toque para ver.`,
        defensor.x, defensor.z);
    }
    this.liberarSoldados(sim, g.soldadosIds, 'Vitória! Voltando para casa ⚔️🏆');
    this.liberarSoldados(sim, g.defensoresIds);
    r.naoAgressaoAte = Math.max(r.naoAgressaoAte, sim.agora + 6);
    r.valor = clamp(r.valor - 10, -100, 100);
    this.guerras = this.guerras.filter((x) => x.id !== g.id);
  }

  /** Apaga uma comunidade absorvida e limpa estradas/veículos/relações. */
  private removerComunidade(sim: Simulacao, id: number) {
    const sistema = sim.comunidades;
    sistema.comunidades = sistema.comunidades.filter((c) => c.id !== id);
    sistema.construcoes = sistema.construcoes.filter((k) => k.comunidadeId !== id);
    sistema.estradas = sistema.estradas.filter((e) => e.deId !== id && e.paraId !== id);
    sistema.veiculos = sistema.veiculos.filter((v) => v.deId !== id && v.paraId !== id);
    this.relacoes = this.relacoes.filter((r) => r.aId !== id && r.bId !== id);
  }

  // ------------------------------------------------------------
  // Golpe e revolta: povo infeliz troca líder (e até o governo)
  // ------------------------------------------------------------
  tentarGolpe(sim: Simulacao, c: Comunidade, forcar = false,
    apoiadorId = 0): boolean {
    const membros = sim.comunidades.membros(sim, c.id);
    if (membros.length < 10) return false;
    // Opinião de governo manda: aprovação baixa = pressão por mudança
    const pressao = c.descontentamento + (46 - c.felicidade) +
      Math.max(0, 45 - (c.aprovacao ?? 58)) * 1.3;
    if (!forcar && pressao < 62) return false;
    if (!forcar && this.rng() > clamp(pressao / 150, 0.1, 0.65)) return false;
    // Coalizão oposicionista: outra vila financia/manda soldados
    const apoiador = apoiadorId
      ? sim.comunidades.porId(apoiadorId)
      : sim.comunidades.comunidades.find((o) => o.id !== c.id &&
        this.relacao(c.id, o.id).valor > 28 &&
        sim.comunidades.membros(sim, o.id).length >= 10);
    let apoioTexto = '';
    if (apoiador && apoiador.id !== c.id) {
      const financiamento = Math.min(apoiador.tesouro * 0.12, 70);
      apoiador.tesouro -= financiamento;
      c.tesouro += financiamento * 0.7;
      const soldadosApoio = this.recrutar(sim, apoiador, 3);
      this.mandarSoldados(sim, soldadosApoio, c.x, c.z);
      apoioTexto = ` com apoio de ${apoiador.nome} (${soldadosApoio.length} soldados e financiamento)`;
      const r = this.relacao(c.id, apoiador.id);
      r.valor = clamp(r.valor + 16, -100, 100);
    }
    const rival = membros
      .filter((p) => p.idade >= 20 && p.id !== c.liderId)
      .sort((a, b) => sim.comunidades.pontuacaoLider(b) -
        sim.comunidades.pontuacaoLider(a))[0];
    if (!rival) return false;
    const antigo = sim.pessoaPorId(c.liderId);
    // Multidão no centro: protesto visível 😡
    for (const p of membros.filter((o) => o.idade >= 14).slice(0, 10)) {
      if (p.acao === 'guerreiro' || p.acao === 'migrar') continue;
      sim.irPara(p, 'protestar',
        c.x + (this.rng() - 0.5) * 60, c.z + (this.rng() - 0.5) * 60, 0.16);
      p.proxDecisao = sim.agora + 0.2;
    }
    if (antigo) {
      antigo.cargo = '';
      sim.lembrar(antigo, 'Fui deposto pelo povo! 😡👑');
    }
    // Às vezes a revolta muda a forma de governo
    const feMedia = membros.reduce((s, p) => s + p.fe, 0) / membros.length;
    const intMedia = membros.reduce((s, p) => s + p.inteligencia, 0) / membros.length;
    let trocouGoverno = '';
    if (c.governo === 'monarquia' && intMedia > feMedia + 12) {
      c.governo = 'republica';
      trocouGoverno = ' O reino virou REPÚBLICA 🗳️';
    } else if (c.governo === 'republica' && feMedia > intMedia + 18) {
      c.governo = 'monarquia';
      trocouGoverno = ' A república caiu e nasceu um REINO 👑';
    }
    c.liderId = rival.id;
    rival.cargo = c.governo === 'monarquia'
      ? (rival.sexo === 'F' ? 'rainha' : 'rei')
      : c.governo === 'republica' ? 'prefeito(a)' : 'líder';
    if (c.governo === 'republica') c.proximaEleicao = sim.agora + 2;
    if (c.governo === 'monarquia') sim.comunidades.atualizarHerdeiro(sim, c);
    c.descontentamento = 30;
    c.aprovacao = clamp((c.aprovacao ?? 58) + 18, 0, 100);
    c.impostoTaxa = Math.max(0.03, c.impostoTaxa - 0.02);
    sim.lembrar(rival, 'O povo me colocou no poder! 😡✊');
    this.historia(sim, '😡',
      `GOLPE em ${c.nome}: ${rival.nome} ${rival.sobrenome} depôs ` +
      `${antigo ? antigo.nome : 'o líder'} e assumiu o poder${apoioTexto}.${trocouGoverno}`);
    this.avisar(sim, `😡 Golpe em ${c.nome}! ${rival.nome} assumiu o poder. Toque para ver.`,
      c.x, c.z);
    return true;
  }

  /**
   * SECESSÃO (Etapa 8): bairro/minoria insatisfeita se separa —
   * vira comunidade nova ali perto ou se junta a outra vila.
   */
  tentarSecessao(sim: Simulacao, c: Comunidade, forcar = false): boolean {
    const membros = sim.comunidades.membros(sim, c.id);
    if (membros.length < 16) return false;
    if (!forcar && (c.aprovacao ?? 58) > 34) return false;
    // Grupo: os mais insatisfeitos com o governo + famílias
    const ordenados = [...membros]
      .filter((p) => p.idade >= 16 && p.id !== c.liderId)
      .sort((a, b) => (a.aprovacaoGoverno ?? 55) - (b.aprovacaoGoverno ?? 55));
    const grupo = new Set<Pessoa>();
    for (const p of ordenados) {
      if (grupo.size >= 8) break;
      if (!forcar && (p.aprovacaoGoverno ?? 55) > 42) break;
      grupo.add(p);
      const parceiro = sim.pessoaPorId(p.parceiroId);
      if (parceiro && parceiro.id !== c.liderId) grupo.add(parceiro);
      for (const o of membros) {
        if (o.paiId === p.id || o.maeId === p.id) grupo.add(o);
      }
    }
    if (grupo.size < 4) return false;
    const lista = [...grupo];
    // Junta-se a uma vizinha amiga, se houver uma perto e acolhedora
    const acolhedora = sim.comunidades.comunidades.find((o) =>
      o.id !== c.id && dist(o.x, o.z, c.x, c.z) < 520 &&
      this.relacao(c.id, o.id).valor > 20);
    if (acolhedora && this.rng() < 0.55) {
      for (const p of lista) {
        p.comunidadeId = acolhedora.id;
        p.casaId = 0;
        sim.irPara(p, 'migrar', acolhedora.x + (this.rng() - 0.5) * 70,
          acolhedora.z + (this.rng() - 0.5) * 70, 0);
        sim.lembrar(p, `Saí de ${c.nome} e me juntei a ${acolhedora.nome} ✊`);
      }
      acolhedora.populacaoFundo += c.populacaoFundo * 0.06;
      c.populacaoFundo *= 0.94;
      this.historia(sim, '✊',
        `SECESSÃO: ${lista.length} pessoas deixaram ${c.nome} (aprovação ${Math.round(c.aprovacao ?? 0)}%) e se juntaram a ${acolhedora.nome}!`);
      this.avisar(sim, `✊ Secessão em ${c.nome}! Um grupo se juntou a ${acolhedora.nome}. Toque para ver.`, c.x, c.z);
      return true;
    }
    // Mundo já cheio de comunidades: secessão não funda outra
    // (teto de performance da Etapa 9; juntar-se a vizinha segue).
    if (sim.comunidades.comunidades.length >= 24) return false;
    // Senão, funda comunidade nova ali perto (bairro que vira vila)
    const destino = sim.comunidades.procurarDestino(sim, c) ??
      sim.terraPerto(c.x + 260, c.z + 180, 220);
    if (!destino) return false;
    const migracao = sim.comunidades.iniciarMigracao(sim, lista, destino,
      'secessão: o povo não aprovava o governo', c.id);
    if (!migracao) return false;
    c.populacaoFundo *= 0.93;
    this.historia(sim, '✊',
      `SECESSÃO em ${c.nome}: ${lista.length} pessoas romperam com o governo e partiram para fundar a própria vila!`);
    this.avisar(sim, `✊ Secessão em ${c.nome}! Toque para ver.`, c.x, c.z);
    return true;
  }

  /**
   * GUERRA CIVIL (Etapa 8): a comunidade racha — rebeldes fundam
   * uma comunidade rival e declaram guerra ao governo.
   */
  tentarGuerraCivil(sim: Simulacao, c: Comunidade, forcar = false): boolean {
    if (!forcar && sim.comunidades.comunidades.length >= 24) return false;
    const membros = sim.comunidades.membros(sim, c.id);
    if (membros.length < 22) return false;
    if (!forcar && ((c.aprovacao ?? 58) > 26 || c.descontentamento < 68)) return false;
    if (this.guerras.some((g) => g.atacanteId === c.id || g.defensorId === c.id)) return false;
    const rebeldes = membros
      .filter((p) => p.idade >= 16 && p.id !== c.liderId &&
        (p.aprovacaoGoverno ?? 55) < 45)
      .sort((a, b) => (a.aprovacaoGoverno ?? 55) - (b.aprovacaoGoverno ?? 55))
      .slice(0, Math.max(6, Math.floor(membros.length * 0.38)));
    if (rebeldes.length < 6) return false;
    const destino = sim.terraPerto(c.x + 150, c.z - 120, 180) ??
      { x: c.x + 120, z: c.z };
    const nova = sim.comunidades.fundar(sim, rebeldes, destino.x, destino.z,
      'rebeldes da guerra civil', c.id);
    nova.populacaoFundo = c.populacaoFundo * 0.22;
    c.populacaoFundo *= 0.78;
    nova.governo = c.governo === 'monarquia' ? 'republica' : 'lideranca';
    const r = this.relacao(c.id, nova.id);
    r.valor = -85;
    r.naoAgressaoAte = -10;
    this.historia(sim, '⚔️',
      `GUERRA CIVIL em ${c.nome}! Rebeldes fundaram ${nova.nome} e pegaram em armas contra o governo.`);
    this.avisar(sim, `⚔️ GUERRA CIVIL em ${c.nome}! Toque para ver.`, c.x, c.z);
    this.declararGuerra(sim, nova, c, 'guerra civil: o povo contra o governo');
    return true;
  }

  // ------------------------------------------------------------
  // Avaliação periódica: relações derivam, alianças nascem,
  // guerras estouram por causas plausíveis, golpes acontecem.
  // ------------------------------------------------------------
  private avaliar(sim: Simulacao) {
    const comunidades = sim.comunidades.comunidades
      .filter((c) => sim.comunidades.membros(sim, c.id).length >= 4);
    for (let i = 0; i < comunidades.length; i++) {
      for (let j = i + 1; j < comunidades.length; j++) {
        const a = comunidades[i], b = comunidades[j];
        const r = this.relacao(a.id, b.id);
        this.cobrarTributo(sim, r);
        if (this.emGuerra(a.id, b.id)) continue;
        // Deriva das relações
        let delta = 0;
        const temEstrada = sim.comunidades.estradas.some((e) =>
          (e.deId === a.id && e.paraId === b.id) ||
          (e.deId === b.id && e.paraId === a.id));
        if (temEstrada) delta += 1.6;                       // comércio aproxima
        if (a.religiaoPredominanteId !== 0 &&
          a.religiaoPredominanteId === b.religiaoPredominanteId) delta += 1.8;
        else if (a.religiaoPredominanteId !== 0 && b.religiaoPredominanteId !== 0) {
          delta -= 1.7;                                    // fé rival afasta
        }
        const d = dist(a.x, a.z, b.x, b.z);
        if (d < 300) delta -= 0.9;                          // vizinho perto disputa terra
        if (d > 620) delta += 0.5;                          // longe, sem atrito
        if (Math.abs(a.era - b.era) >= 2) delta -= 0.8;     // inveja tecnológica
        if (r.vassaloId) delta -= 0.7;                      // ressentimento do vassalo
        if (sim.agora - r.ultimaGuerraEm < 6) delta -= 1.2; // memória da guerra
        r.valor = clamp(r.valor + delta + (this.rng() - 0.5) * 2.4, -100, 100);

        // Aliança nasce de relação boa
        if (!r.alianca && !r.vassaloId && r.valor > 52 &&
          sim.comunidades.membros(sim, a.id).length >= 8 &&
          sim.comunidades.membros(sim, b.id).length >= 8 &&
          this.rng() < 0.4) {
          this.formarAlianca(sim, a, b);
          continue;
        }
        // Aliança azeda se a relação desabar
        if (r.alianca && r.valor < 8) {
          this.romperAlianca(sim, a, b);
          continue;
        }
        // Comércio preferencial entre aliadas
        if (r.alianca && temEstrada) {
          const [rico, pobre] = a.tesouro > b.tesouro ? [a, b] : [b, a];
          const ajuda = Math.min(rico.tesouro * 0.03, 14);
          rico.tesouro -= ajuda; pobre.tesouro += ajuda;
        }
        // Vassalo pode se libertar se ficar forte e o suserano fraco
        if (r.vassaloId) {
          const vassalo = r.vassaloId === a.id ? a : b;
          const suserano = r.vassaloId === a.id ? b : a;
          const popV = sim.comunidades.membros(sim, vassalo.id).length;
          const popS = sim.comunidades.membros(sim, suserano.id).length;
          if (popV > popS * 1.25 && this.rng() < 0.3) {
            r.vassaloId = 0;
            r.valor = clamp(r.valor - 18, -100, 100);
            this.historia(sim, '✊', `${vassalo.nome} se libertou de ${suserano.nome}! Não paga mais tributo.`);
            this.avisar(sim, `✊ ${vassalo.nome} se libertou! Toque para ver.`, vassalo.x, vassalo.z);
          }
          continue;
        }
        // Guerra: relação péssima + causa plausível + cooldown
        if (r.alianca || sim.agora < r.naoAgressaoAte) continue;
        if (sim.agora - r.ultimaGuerraEm < 4.5) continue;
        if (r.valor > -42) continue;
        const popA = sim.comunidades.membros(sim, a.id).length;
        const popB = sim.comunidades.membros(sim, b.id).length;
        const [atacante, defensor] = popA >= popB ? [a, b] : [b, a];
        if (Math.max(popA, popB) < 14) continue;
        const lider = sim.pessoaPorId(atacante.liderId);
        const ambicao = lider
          ? lider.personalidade.coragem * 0.6 + Math.min(1, lider.riqueza / 160) * 0.4 : 0.4;
        const chance = clamp((-r.valor - 38) / 130, 0.04, 0.5) * (0.55 + ambicao);
        if (this.rng() > chance) continue;
        const motivo = atacante.estoque.comida < 14 && defensor.estoque.comida > 40
          ? 'fome e disputa por comida'
          : a.religiaoPredominanteId !== 0 && b.religiaoPredominanteId !== 0 &&
            a.religiaoPredominanteId !== b.religiaoPredominanteId
            ? 'guerra de fé'
            : sim.agora - r.ultimaGuerraEm < 12 ? 'vingança pela guerra passada'
            : ambicao > 0.62 ? 'ambição do líder' : 'disputa de território e recursos';
        this.declararGuerra(sim, atacante, defensor, motivo);
      }
    }
    // Opinião de governo vira ação: golpe, secessão ou guerra civil
    for (const c of comunidades) {
      const aprovacao = c.aprovacao ?? 58;
      if (aprovacao < 26 && c.descontentamento > 66 && this.rng() < 0.4) {
        if (this.tentarGuerraCivil(sim, c)) continue;
      }
      if (aprovacao < 34 && this.rng() < 0.35) {
        if (this.tentarSecessao(sim, c)) continue;
      }
      this.tentarGolpe(sim, c);
    }
  }

  atualizar(sim: Simulacao, dt: number) {
    if (dt <= 0) return;
    // Combates andam em ritmo próprio (rodadas curtas)
    this.acumulador += dt;
    if (this.acumulador >= 0.09) {
      const passo = this.acumulador;
      this.acumulador = 0;
      for (const g of [...this.guerras]) this.combater(sim, g, passo);
    }
    // Diplomacia avalia ~2x por ano de jogo
    if (sim.agora - this.ultimaAvaliacao >= 0.5) {
      this.ultimaAvaliacao = sim.agora;
      this.avaliar(sim);
    }
  }

  // ------------------------------------------------------------
  // Salvar / carregar
  // ------------------------------------------------------------
  serializar(): unknown {
    return {
      relacoes: this.relacoes, guerras: this.guerras, proximoId: this.proximoId,
    };
  }

  restaurar(dados: unknown): boolean {
    try {
      const d = dados as {
        relacoes?: RelacaoComunidades[]; guerras?: Guerra[]; proximoId?: number;
      };
      if (!d || !Array.isArray(d.relacoes)) return false;
      this.reiniciar();
      this.relacoes = d.relacoes;
      this.guerras = Array.isArray(d.guerras) ? d.guerras : [];
      this.proximoId = d.proximoId ?? 1000;
      return true;
    } catch {
      return false;
    }
  }
}
