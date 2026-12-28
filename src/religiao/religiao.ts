// ============================================================
// RELIGIÃO — Etapa 5: fé com consequência social.
// Quem presencia um poder interpreta como milagre, castigo ou
// coincidência (Etapa 3). Quem tem fé forte e memória divina
// pode virar PROFETA e fundar uma religião com nome, dogmas,
// rituais e templo. Céticos inteligentes podem virar ATEUS.
// A fé dos fiéis (e os rituais) gera a energia divina; ateus
// não geram nada. Religiões grandes podem rachar (cisma) e
// rivais intolerantes entram em conflito.
//
// Lógica pura (sem Three.js): recebe a Simulacao e mexe nos
// dados. A Simulacao chama atualizar() a cada passo; a energia
// gerada fica acumulada para os Poderes consumirem.
// ============================================================
import type { AcaoPessoa, Pessoa } from '../agentes/pessoa';
import type { Simulacao } from '../agentes/simulacao';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist2 = (ax: number, az: number, bx: number, bz: number) =>
  (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

// ------------------------------------------------------------
// Dogmas: crenças simples que mudam o comportamento de verdade
// (pesam na IA por utilidade, na conversão e nos conflitos).
// ------------------------------------------------------------
export interface Dogma {
  id: string;
  texto: string;
  /** Quanto soma/subtrai na utilidade de cada ação dos fiéis */
  utilidade: Partial<Record<AcaoPessoa, number>>;
}

export const DOGMAS: Dogma[] = [
  { id: 'trabalho-sagrado', texto: 'O Deus recompensa quem trabalha',
    utilidade: { trabalhar: 11, passear: -4 } },
  { id: 'compartilhar', texto: 'Compartilhar comida é sagrado',
    utilidade: { socializar: 9, trabalhar: 3 } },
  { id: 'lobos-demonios', texto: 'Lobos são demônios da noite',
    utilidade: { voltar: 9, passear: -7 } },
  { id: 'chuva-bencao', texto: 'A chuva é bênção do céu',
    utilidade: { passear: 6, socializar: 4 } },
  { id: 'familia-sagrada', texto: 'Família grande é dádiva divina',
    utilidade: { cortejar: 11, reproduzir: 11, socializar: 5 } },
  { id: 'conhecimento', texto: 'Aprender é orar com a mente',
    utilidade: { socializar: 7, passear: 8, trabalhar: 3 } },
  { id: 'riqueza-pecado', texto: 'Acumular ouro afasta do céu',
    utilidade: { trabalhar: -6, socializar: 9 } },
  { id: 'natureza-sagrada', texto: 'A floresta é o templo vivo',
    utilidade: { passear: 10, comer: 4, trabalhar: -3 } },
  { id: 'deus-que-fala', texto: 'O Deus fala com quem escuta',
    utilidade: { socializar: 8 } },
  { id: 'tolerancia', texto: 'Todos os caminhos levam ao céu',
    utilidade: { socializar: 6 } },
  { id: 'intolerancia', texto: 'Só a nossa fé é a verdadeira',
    utilidade: { socializar: -3, voltar: 4 } },
];

export const dogmaPorId = (id: string): Dogma | undefined =>
  DOGMAS.find((d) => d.id === id);

export interface Templo { x: number; z: number; construidoEm: number }

export interface Religiao {
  id: number;
  nome: string;
  simbolo: string;
  cor: number;               // cor do templo/fiéis (hex)
  profetaId: number;         // 0 = sem profeta vivo
  fundadorId: number;
  fundadaEm: number;         // dia da simulação
  eventoFundador: string;    // o que o profeta presenciou
  dogmas: string[];          // ids em DOGMAS
  templo: Templo | null;
  /** Materiais já entregues pelos fiéis para erguer o templo */
  progressoMadeira: number;
  progressoPedra: number;
  proximoRitual: number;     // dia do próximo ritual
  origemId: number;          // cisma: religião de onde saiu (0 = original)
  fieis: number;             // contagem (atualizada na simulação)
}

export interface EventoHistoria {
  dia: number;
  icone: string;
  texto: string;
}

/** Materiais para erguer um templo (coletados pelos fiéis). */
export const CUSTO_TEMPLO = { madeira: 18, pedra: 10 } as const;
/** Fiéis mínimos para começar a juntar material do templo. */
export const FIEIS_PARA_TEMPLO = 6;

const SIMBOLOS = ['🕯️', '☀️', '🌧️', '⚡', '🌙', '🔥', '🌊', '🌿', '✨', '🕊️'];
const CORES = [0xf5b921, 0x7ee8fa, 0xd96a9e, 0x9be15d, 0xb388ff, 0xff8a5c, 0x5cc8ff, 0xffe27a];

/** Nome da religião conforme o evento que o profeta presenciou. */
function nomePorEvento(evento: string, profeta: Pessoa, existentes: Religiao[]): string {
  const e = evento.toLowerCase();
  let base: string;
  if (e.includes('chuva')) base = 'Culto da Chuva Eterna';
  else if (e.includes('raio')) base = 'Igreja do Raio Divino';
  else if (e.includes('ouro')) base = 'Culto do Ouro Celeste';
  else if (e.includes('cura') || e.includes('curad')) base = 'Culto da Cura Sagrada';
  else if (e.includes('vulcão') || e.includes('lava')) base = 'Culto da Montanha de Fogo';
  else if (e.includes('tsunami') || e.includes('onda') || e.includes('mar')) base = 'Culto da Onda Sagrada';
  else if (e.includes('fertilidade') || e.includes('floresceu')) base = 'Culto da Terra Fértil';
  else if (e.includes('voz') || e.includes('conversei') || e.includes('palavra')) base = 'Igreja do Deus que Fala';
  else if (e.includes('terremoto')) base = 'Culto da Terra que Treme';
  else if (e.includes('sabedoria') || e.includes('mente')) base = 'Igreja da Mente Iluminada';
  else base = `Culto de ${profeta.nome}, o(a) Escolhido(a)`;
  if (!existentes.some((r) => r.nome === base)) return base;
  return `${base} de ${profeta.nome}`;
}

/** Dogmas sorteados conforme o evento fundador + personalidade do profeta. */
function dogmasPorEvento(evento: string, profeta: Pessoa, rng: () => number): string[] {
  const e = evento.toLowerCase();
  const escolhidos = new Set<string>();
  if (e.includes('chuva') || e.includes('fertilidade')) escolhidos.add('chuva-bencao');
  if (e.includes('voz') || e.includes('palavra') || e.includes('conversei')) escolhidos.add('deus-que-fala');
  if (e.includes('ouro')) escolhidos.add(rng() < 0.5 ? 'trabalho-sagrado' : 'riqueza-pecado');
  if (profeta.personalidade.gentil > 0.62) escolhidos.add('compartilhar');
  if (profeta.personalidade.trabalhador > 0.62) escolhidos.add('trabalho-sagrado');
  if (profeta.personalidade.curioso > 0.62) escolhidos.add('conhecimento');
  if (profeta.personalidade.coragem < 0.35) escolhidos.add('lobos-demonios');
  if (profeta.personalidade.sociavel > 0.65) escolhidos.add('familia-sagrada');
  // Completa com 2–4 dogmas; tolerância/intolerância são exclusivas.
  const restantes = DOGMAS.map((d) => d.id).filter((id) => !escolhidos.has(id));
  const alvo = 2 + Math.floor(rng() * 3); // 2..4
  while (escolhidos.size < alvo && restantes.length) {
    const id = restantes.splice(Math.floor(rng() * restantes.length), 1)[0];
    if (id === 'tolerancia' && escolhidos.has('intolerancia')) continue;
    if (id === 'intolerancia' && escolhidos.has('tolerancia')) continue;
    escolhidos.add(id);
  }
  return [...escolhidos];
}

/** Quantas memórias divinas a pessoa carrega (milagre, voz, dádiva…). */
export function memoriasDivinas(p: Pessoa): number {
  return p.memoria.filter((m) =>
    /milagre|castigo|voz do céu|dádiva|sobrenatural|ouro caiu|curado|clareou/i.test(m)).length;
}

export class ReligiaoSistema {
  religioes: Religiao[] = [];
  historia: EventoHistoria[] = [];
  private proximoId = 1;
  private acumulador = 0;      // relógio das avaliações periódicas
  private acumuladorCisma = 0;

  constructor(private rng: () => number = Math.random) {}

  reiniciar() {
    this.religioes = [];
    this.historia = [];
    this.proximoId = 1;
    this.acumulador = 0;
    this.acumuladorCisma = 0;
  }

  porId(id: number): Religiao | undefined {
    return this.religioes.find((r) => r.id === id);
  }

  ehProfeta(pessoaId: number): boolean {
    return this.religioes.some((r) => r.profetaId === pessoaId);
  }

  temDogma(p: Pessoa, dogmaId: string): boolean {
    const r = this.porId(p.religiaoId);
    return !!r && r.dogmas.includes(dogmaId);
  }

  /** Peso dos dogmas na utilidade de uma ação (usado pela IA). */
  modificadorAcao(p: Pessoa, acao: AcaoPessoa): number {
    const r = this.porId(p.religiaoId);
    if (!r || p.ateu) return 0;
    let total = 0;
    for (const id of r.dogmas) total += dogmaPorId(id)?.utilidade[acao] ?? 0;
    // Profeta pregando: socializar vale mais (ele junta o povo).
    if (r.profetaId === p.id && acao === 'socializar') total += 16;
    return total;
  }

  registrarHistoria(sim: Simulacao, icone: string, texto: string) {
    this.historia.push({ dia: sim.ano, icone, texto });
    if (this.historia.length > 120) this.historia.splice(0, this.historia.length - 120);
  }

  // ----------------------------------------------------------
  // Energia da fé: fiéis geram, ateus não. Templo e ritual
  // aumentam. Retorna a taxa por dia de mundo.
  // ----------------------------------------------------------
  taxaEnergia(pessoas: Pessoa[]): number {
    let taxa = 0;
    const comTemplo = new Set(
      this.religioes.filter((r) => r.templo).map((r) => r.id));
    for (const p of pessoas) {
      if (p.ateu || p.religiaoId === 0) continue; // ateu/sem religião: zero
      taxa += (p.fe / 100) * 0.55 * (comTemplo.has(p.religiaoId) ? 1.35 : 1);
    }
    for (const r of this.religioes) if (r.templo) taxa += 1.2;
    return taxa;
  }

  // ----------------------------------------------------------
  // Fundação: profeta surge de fé forte + memória divina
  // ----------------------------------------------------------
  /** A pessoa tem perfil de profeta? (fé, memória, idade, carisma) */
  candidatoAProfeta(p: Pessoa): boolean {
    return !p.ateu && p.religiaoId === 0 && p.idade >= 16 && p.idade <= 72 &&
      p.fe >= 70 && p.personalidade.sociavel >= 0.32 &&
      ((p.relacaoDeus ?? 0) >= 20 || memoriasDivinas(p) >= 2 ||
        (p.objetivo?.tipo === 'fe' && p.objetivo.forca >= 0.5));
  }

  /** Funda uma religião com o profeta dado. Retorna a religião criada. */
  fundarReligiao(sim: Simulacao, profeta: Pessoa): Religiao {
    const evento = [...profeta.memoria].reverse()
      .find((m) => /milagre|castigo|voz|dádiva|sobrenatural|ouro|cura|mente/i.test(m))
      ?? 'uma luz no céu';
    const id = this.proximoId++;
    const religiao: Religiao = {
      id,
      nome: nomePorEvento(evento, profeta, this.religioes),
      simbolo: SIMBOLOS[(id - 1) % SIMBOLOS.length],
      cor: CORES[(id - 1) % CORES.length],
      profetaId: profeta.id,
      fundadorId: profeta.id,
      fundadaEm: sim.agora,
      eventoFundador: evento,
      dogmas: dogmasPorEvento(evento, profeta, this.rng),
      templo: null,
      progressoMadeira: 0,
      progressoPedra: 0,
      proximoRitual: sim.agora + 0.8,
      origemId: 0,
      fieis: 1,
    };
    this.religioes.push(religiao);
    profeta.religiaoId = id;
    profeta.ateu = false;
    profeta.fe = clamp(profeta.fe + 8, 0, 100);
    sim.lembrar(profeta, `Fundei a ${religiao.nome} ${religiao.simbolo} Sou o(a) profeta!`);
    sim.efeitos.push({ x: profeta.x, z: profeta.z, tipo: 'milagre' });
    this.registrarHistoria(sim, religiao.simbolo,
      `${profeta.nome} ${profeta.sobrenome} fundou a ${religiao.nome} e virou profeta.`);
    // Quem já é próximo do profeta e tem fé tende a seguir de imediato.
    for (const o of sim.pessoas) {
      if (o.id === profeta.id || o.ateu || o.religiaoId !== 0 || o.idade < 10) continue;
      const perto = dist2(profeta.x, profeta.z, o.x, o.z) < 240 * 240;
      const amigo = (profeta.relacoes[o.id] ?? 0) > 30;
      if ((perto || amigo) && o.fe > 48 && this.rng() < 0.55) {
        this.converter(sim, o, religiao, profeta);
      }
    }
    this.recontarFieis(sim);
    return religiao;
  }

  /** Converte uma pessoa para a religião (pregação, família, templo…). */
  converter(sim: Simulacao, p: Pessoa, religiao: Religiao, quemConvidou?: Pessoa): boolean {
    if (p.ateu || p.religiaoId === religiao.id) return false;
    const anterior = this.porId(p.religiaoId);
    p.religiaoId = religiao.id;
    p.fe = clamp(p.fe + 6, 0, 100);
    if (quemConvidou) {
      p.relacoes[quemConvidou.id] = clamp((p.relacoes[quemConvidou.id] ?? 0) + 12, -100, 100);
    }
    sim.lembrar(p, anterior
      ? `Deixei a ${anterior.nome} e entrei para a ${religiao.nome} ${religiao.simbolo}`
      : `Entrei para a ${religiao.nome} ${religiao.simbolo}`);
    return true;
  }

  /** Vira ateu: cético inteligente que perdeu a fé. */
  virarAteu(sim: Simulacao, p: Pessoa): boolean {
    if (p.ateu) return false;
    const anterior = this.porId(p.religiaoId);
    p.ateu = true;
    p.religiaoId = 0;
    p.fe = clamp(Math.min(p.fe, 22), 0, 100);
    sim.lembrar(p, anterior
      ? `Deixei a ${anterior.nome}. Não acredito mais em deus nenhum.`
      : 'Concluí que não existe deus nenhum. Sou ateu.');
    this.registrarHistoria(sim, '🧠', `${p.nome} ${p.sobrenome} se declarou ateu.`);
    return true;
  }

  private recontarFieis(sim: Simulacao) {
    for (const r of this.religioes) r.fieis = 0;
    for (const p of sim.pessoas) {
      const r = this.porId(p.religiaoId);
      if (r && !p.ateu) r.fieis++;
    }
  }

  // ----------------------------------------------------------
  // Cisma: religião grande racha com profeta rival
  // ----------------------------------------------------------
  tentarCisma(sim: Simulacao, religiao: Religiao): Religiao | null {
    const fieis = sim.pessoas.filter((p) => p.religiaoId === religiao.id && !p.ateu);
    if (fieis.length < 14 || sim.agora - religiao.fundadaEm < 3) return null;
    const rival = fieis
      .filter((p) => p.id !== religiao.profetaId && p.idade >= 18 &&
        p.fe >= 62 && p.inteligencia >= 48 && p.personalidade.sociavel >= 0.4)
      .sort((a, b) => (b.fe + b.inteligencia) - (a.fe + a.inteligencia))[0];
    if (!rival) return null;
    // Chance cresce com o tamanho; intolerância racha mais fácil.
    const chance = 0.10 + fieis.length * 0.008 +
      (religiao.dogmas.includes('intolerancia') ? 0.10 : 0) -
      (religiao.dogmas.includes('tolerancia') ? 0.07 : 0);
    if (this.rng() >= chance) return null;

    const id = this.proximoId++;
    const dogmas = [...religiao.dogmas];
    // O cisma muda um dogma: é a briga teológica da vez.
    const trocavel = dogmas.findIndex((d) => d !== 'deus-que-fala');
    if (trocavel >= 0) {
      const alternativas = DOGMAS.map((d) => d.id)
        .filter((d) => !dogmas.includes(d) &&
          !(d === 'tolerancia' && dogmas.includes('intolerancia')) &&
          !(d === 'intolerancia' && dogmas.includes('tolerancia')));
      if (alternativas.length) {
        dogmas[trocavel] = alternativas[Math.floor(this.rng() * alternativas.length)];
      }
    }
    const nova: Religiao = {
      id,
      nome: `Igreja Reformada de ${rival.nome}`,
      simbolo: SIMBOLOS[(id - 1) % SIMBOLOS.length],
      cor: CORES[(id - 1) % CORES.length],
      profetaId: rival.id,
      fundadorId: rival.id,
      fundadaEm: sim.agora,
      eventoFundador: `cisma da ${religiao.nome}`,
      dogmas,
      templo: null,
      progressoMadeira: 0,
      progressoPedra: 0,
      proximoRitual: sim.agora + 0.8,
      origemId: religiao.id,
      fieis: 0,
    };
    this.religioes.push(nova);
    // Parte dos fiéis (quem é próximo do rival) vai junto.
    let foram = 0;
    for (const p of fieis) {
      if (p.id === religiao.profetaId) continue;
      const afinidade = (rival.relacoes[p.id] ?? 0) > 25 ||
        dist2(rival.x, rival.z, p.x, p.z) < 200 * 200;
      if (p.id === rival.id || (afinidade && this.rng() < 0.62) || this.rng() < 0.16) {
        p.religiaoId = nova.id;
        foram++;
        sim.lembrar(p, `Segui ${rival.nome} no cisma: agora sou da ${nova.nome} ${nova.simbolo}`);
      }
    }
    sim.lembrar(rival, `Rompi com a ${religiao.nome} e fundei a ${nova.nome}! ${nova.simbolo}`);
    this.registrarHistoria(sim, '💔',
      `Cisma! ${rival.nome} rompeu com a ${religiao.nome} e fundou a ${nova.nome} com ${foram} fiéis.`);
    this.recontarFieis(sim);
    return nova;
  }

  // ----------------------------------------------------------
  // Atualização periódica (orçamento: avalia a cada ~0,04 dia)
  // Retorna a energia gerada neste passo (taxa + rituais).
  // ----------------------------------------------------------
  atualizar(sim: Simulacao, dtDias: number): number {
    let energia = this.taxaEnergia(sim.pessoas) * dtDias;
    this.acumulador += dtDias;
    this.acumuladorCisma += dtDias;
    if (this.acumulador < 0.04) return energia;
    const passo = this.acumulador;
    this.acumulador = 0;

    this.recontarFieis(sim);
    this.herdarReligiaoDosPais(sim);
    this.sucederProfetas(sim);
    energia += this.rituais(sim);
    this.construirTemplos(sim);
    this.pregarEConverter(sim, passo);
    this.surgirAteusEDebates(sim, passo);

    // Profeta novo? (limite de religiões conforme a população)
    const maxReligioes = 1 + Math.floor(sim.pessoas.length / 45);
    if (this.religioes.length < maxReligioes) {
      const candidatos = sim.pessoas.filter((p) => this.candidatoAProfeta(p));
      for (const c of candidatos) {
        const forca = clamp((c.fe - 68) / 32, 0, 1) *
          (0.4 + c.personalidade.sociavel) * (memoriasDivinas(c) >= 2 ? 1.4 : 1);
        if (this.rng() < 0.05 * forca * (passo / 0.04)) {
          this.fundarReligiao(sim, c);
          break;
        }
      }
    }

    if (this.acumuladorCisma >= 0.5) {
      this.acumuladorCisma = 0;
      for (const r of [...this.religioes]) this.tentarCisma(sim, r);
      this.conflitos(sim);
    }
    this.recontarFieis(sim);
    return energia;
  }

  /** Filho herda a religião dos pais; filho de ateus tende a ateu. */
  private herdarReligiaoDosPais(sim: Simulacao) {
    for (const p of sim.pessoas) {
      if (p.idade >= 12 || p.religiaoId !== 0 || p.ateu) continue;
      const mae = sim.pessoaPorId(p.maeId);
      const pai = sim.pessoaPorId(p.paiId);
      const religiaoPais = mae?.religiaoId || pai?.religiaoId || 0;
      if (religiaoPais && this.porId(religiaoPais)) {
        p.religiaoId = religiaoPais;
      } else if ((mae?.ateu || pai?.ateu) && this.rng() < 0.6) {
        p.ateu = true;
        p.fe = clamp(Math.min(p.fe, 30), 0, 100);
      }
    }
  }

  /** Profeta morreu? O fiel mais devoto assume (ou a fé esfria). */
  private sucederProfetas(sim: Simulacao) {
    for (const r of this.religioes) {
      if (r.profetaId && sim.pessoaPorId(r.profetaId)) continue;
      const herdeiro = sim.pessoas
        .filter((p) => p.religiaoId === r.id && !p.ateu && p.idade >= 16)
        .sort((a, b) => b.fe - a.fe)[0];
      r.profetaId = herdeiro?.id ?? 0;
      if (herdeiro) {
        sim.lembrar(herdeiro, `Virei profeta da ${r.nome} ${r.simbolo}`);
        this.registrarHistoria(sim, r.simbolo,
          `${herdeiro.nome} ${herdeiro.sobrenome} virou profeta da ${r.nome}.`);
      }
    }
  }

  /** Ritual periódico: fiéis oram juntos, fé/amizade sobem, energia jorra. */
  private rituais(sim: Simulacao): number {
    let energia = 0;
    for (const r of this.religioes) {
      if (sim.agora < r.proximoRitual || r.fieis < 3) continue;
      r.proximoRitual = sim.agora + 0.9 + this.rng() * 0.4;
      const fieis = sim.pessoas.filter((p) => p.religiaoId === r.id && !p.ateu);
      for (const p of fieis) {
        p.fe = clamp(p.fe + 2.4, 0, 100);
        p.necessidades.amizade = clamp(p.necessidades.amizade + 7, 0, 100);
        p.necessidades.seguranca = clamp(p.necessidades.seguranca + 5, 0, 100);
        // Dízimo: quem tem ouro doa um pouco (dogma riqueza-pecado doa mais).
        if (p.riqueza >= 12 && this.rng() < (r.dogmas.includes('riqueza-pecado') ? 0.7 : 0.3)) {
          p.riqueza -= 2;
          energia += 0.22;
        }
      }
      energia += fieis.length * 0.34 * (r.templo ? 1.5 : 1);
      const profeta = sim.pessoaPorId(r.profetaId);
      if (profeta) {
        sim.lembrar(profeta, `Conduzi o ritual da ${r.nome} ${r.simbolo} com ${fieis.length} fiéis`);
        sim.efeitos.push({ x: profeta.x, z: profeta.z, tipo: 'milagre' });
      }
    }
    return energia;
  }

  /** Fiéis juntam madeira/pedra até erguer o templo. */
  private construirTemplos(sim: Simulacao) {
    for (const r of this.religioes) {
      if (r.templo) {
        // Templo engolido pelo mar (terra apagada) deixa de existir.
        if (sim.alturaSolo(r.templo.x, r.templo.z) < 0.4) {
          r.templo = null;
          r.progressoMadeira = 0;
          r.progressoPedra = 0;
          this.registrarHistoria(sim, '🌊', `O templo da ${r.nome} foi engolido pelo mar.`);
        }
        continue;
      }
      if (r.fieis < FIEIS_PARA_TEMPLO) continue;
      const fieis = sim.pessoas.filter((p) => p.religiaoId === r.id && !p.ateu && p.idade >= 14);
      // Cada avaliação, alguns fiéis entregam material do próprio estoque.
      for (const p of fieis) {
        if (r.progressoMadeira < CUSTO_TEMPLO.madeira && p.madeira > 1 && this.rng() < 0.5) {
          p.madeira--; r.progressoMadeira++;
        }
        if (r.progressoPedra < CUSTO_TEMPLO.pedra && p.pedra > 0 && this.rng() < 0.5) {
          p.pedra--; r.progressoPedra++;
        }
      }
      if (r.progressoMadeira >= CUSTO_TEMPLO.madeira &&
        r.progressoPedra >= CUSTO_TEMPLO.pedra) {
        const profeta = sim.pessoaPorId(r.profetaId);
        const centro = profeta
          ? { x: profeta.larX, z: profeta.larZ }
          : fieis.length
            ? { x: fieis[0].larX, z: fieis[0].larZ }
            : { x: 540, z: 480 };
        const ponto = sim.terraPerto(centro.x + 26, centro.z + 10, 130) ?? centro;
        r.templo = { x: ponto.x, z: ponto.z, construidoEm: sim.agora };
        for (const p of fieis) sim.lembrar(p, `Nosso templo ficou pronto! ${r.simbolo}🏛️`);
        sim.efeitos.push({ x: ponto.x, z: ponto.z, tipo: 'milagre' });
        this.registrarHistoria(sim, '🏛️',
          `Os fiéis ergueram o templo da ${r.nome} ${r.simbolo}.`);
      }
    }
  }

  /** Profeta prega; fiéis convidam; templo atrai quem tem fé. */
  private pregarEConverter(sim: Simulacao, passo: number) {
    for (const r of this.religioes) {
      const profeta = sim.pessoaPorId(r.profetaId);
      const pregadores: Pessoa[] = [];
      if (profeta) pregadores.push(profeta);
      // Alguns fiéis devotos também espalham a palavra.
      for (const p of sim.pessoas) {
        if (pregadores.length >= 4) break;
        if (p.religiaoId === r.id && !p.ateu && p.fe > 68 && p.idade >= 14 &&
          p.id !== r.profetaId && this.rng() < 0.3) pregadores.push(p);
      }
      for (const pregador of pregadores) {
        if (this.rng() >= 0.16 * (passo / 0.04)) continue;
        const alvo = sim.pessoas
          .filter((o) => o.id !== pregador.id && !o.ateu && o.idade >= 12 &&
            o.religiaoId !== r.id &&
            dist2(pregador.x, pregador.z, o.x, o.z) < 230 * 230)
          .sort((a, b) => dist2(pregador.x, pregador.z, a.x, a.z) -
            dist2(pregador.x, pregador.z, b.x, b.z))[0];
        if (!alvo) continue;
        // Quem já tem religião resiste mais; tolerância alheia facilita.
        const religiaoAlvo = this.porId(alvo.religiaoId);
        let chance = 0.16 + (alvo.fe - 45) * 0.006 +
          pregador.personalidade.sociavel * 0.14 +
          (r.templo ? 0.07 : 0) +
          ((pregador.relacoes[alvo.id] ?? 0) > 30 ? 0.14 : 0);
        if (religiaoAlvo) {
          chance *= religiaoAlvo.dogmas.includes('tolerancia') ? 0.55 : 0.28;
          if (alvo.fe > 72) chance *= 0.4;
        }
        if (alvo.inteligencia > 68 && alvo.fe < 40) chance *= 0.35;
        if (this.rng() < clamp(chance, 0.02, 0.85)) {
          this.converter(sim, alvo, r, pregador);
          sim.lembrar(pregador, `${alvo.nome} entrou para a ${r.nome} ${r.simbolo}`);
        } else if (this.rng() < 0.25) {
          sim.lembrar(alvo, `${pregador.nome} tentou me converter para a ${r.nome}…`);
        }
      }
    }
  }

  /** Céticos viram ateus; ateus debatem e podem esfriar a fé alheia. */
  private surgirAteusEDebates(sim: Simulacao, passo: number) {
    for (const p of sim.pessoas) {
      if (p.ateu || p.idade < 16) continue;
      const cetico = p.inteligencia >= 66 && p.fe <= 30;
      const coincidencia = p.memoria.some((m) => /coincidência/i.test(m));
      if (cetico && (coincidencia || p.religiaoId === 0) &&
        this.rng() < 0.012 * (passo / 0.04) * (coincidencia ? 2.2 : 1)) {
        this.virarAteu(sim, p);
      }
    }
    // Debate: ateu inteligente perto de fiel de fé morna esfria a fé dele.
    const ateus = sim.pessoas.filter((p) => p.ateu && p.idade >= 14);
    for (const ateu of ateus.slice(0, 6)) {
      if (this.rng() >= 0.10 * (passo / 0.04)) continue;
      const alvo = sim.pessoas.find((o) =>
        o.id !== ateu.id && !o.ateu && o.religiaoId !== 0 && o.fe < 55 &&
        dist2(ateu.x, ateu.z, o.x, o.z) < 150 * 150);
      if (!alvo) continue;
      alvo.fe = clamp(alvo.fe - 7, 0, 100);
      sim.lembrar(alvo, `${ateu.nome} debateu comigo e abalou minha fé… 🧠`);
      if (alvo.fe < 24 && alvo.inteligencia > 58 && this.rng() < 0.3) {
        this.virarAteu(sim, alvo);
      }
    }
  }

  /** Religiões rivais intolerantes perto uma da outra: tensão e briga. */
  private conflitos(sim: Simulacao) {
    for (let i = 0; i < this.religioes.length; i++) {
      for (let j = i + 1; j < this.religioes.length; j++) {
        const a = this.religioes[i], b = this.religioes[j];
        const intolerante = a.dogmas.includes('intolerancia') ||
          b.dogmas.includes('intolerancia');
        const tolerante = a.dogmas.includes('tolerancia') &&
          b.dogmas.includes('tolerancia');
        if (!intolerante || tolerante) continue;
        const fieisA = sim.pessoas.filter((p) => p.religiaoId === a.id && !p.ateu);
        const fieisB = sim.pessoas.filter((p) => p.religiaoId === b.id && !p.ateu);
        if (!fieisA.length || !fieisB.length) continue;
        // Acha um par de fiéis rivais perto um do outro.
        let par: [Pessoa, Pessoa] | null = null;
        for (const pa of fieisA) {
          const pb = fieisB.find((o) => dist2(pa.x, pa.z, o.x, o.z) < 90 * 90);
          if (pb) { par = [pa, pb]; break; }
        }
        if (!par || this.rng() >= 0.45) continue;
        const [pa, pb] = par;
        for (const [p, outro, rel] of [[pa, pb, b], [pb, pa, a]] as const) {
          p.necessidades.seguranca = clamp(p.necessidades.seguranca - 16, 0, 100);
          p.necessidades.amizade = clamp(p.necessidades.amizade - 8, 0, 100);
          p.relacoes[outro.id] = clamp((p.relacoes[outro.id] ?? 0) - 18, -100, 100);
          p.fe = clamp(p.fe + 2, 0, 100); // briga também reforça a própria fé
          sim.lembrar(p, `Briguei com ${outro.nome}, da ${rel.nome} rival! 😤`);
        }
        if (this.rng() < 0.22) {
          const ferido = this.rng() < 0.5 ? pa : pb;
          ferido.saude = clamp(ferido.saude - 9, 1, 100);
          sim.lembrar(ferido, 'Saí machucado(a) da briga de religião… 🤕');
        }
        this.registrarHistoria(sim, '😤',
          `Fiéis da ${a.nome} e da ${b.nome} brigaram na vila.`);
      }
    }
  }

  // ----------------------------------------------------------
  // Salvar / carregar
  // ----------------------------------------------------------
  serializar(): unknown {
    return {
      proximoId: this.proximoId,
      religioes: this.religioes,
      historia: this.historia,
    };
  }

  restaurar(dados: unknown): boolean {
    try {
      const d = dados as {
        proximoId?: number; religioes?: Religiao[]; historia?: EventoHistoria[];
      };
      if (!d || !Array.isArray(d.religioes)) return false;
      this.religioes = d.religioes;
      this.historia = Array.isArray(d.historia) ? d.historia : [];
      this.proximoId = d.proximoId ??
        (Math.max(0, ...this.religioes.map((r) => r.id)) + 1);
      for (const r of this.religioes) {
        r.templo ??= null;
        r.progressoMadeira ??= 0;
        r.progressoPedra ??= 0;
        r.dogmas ??= [];
        r.fieis ??= 0;
      }
      return true;
    } catch { return false; }
  }
}
