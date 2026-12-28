// ============================================================
// AGENTES / SIMULAÇÃO — o cérebro do mundo vivo (Etapa 2).
// IA por utilidade, 100% local, sem chamar API nenhuma:
// cada pessoa pontua o que pode fazer (comer, dormir,
// trabalhar, socializar…) conforme as necessidades e a
// personalidade, e escolhe a maior pontuação.
//
// Tempo do jogo: o calendário tem dias, meses e anos desde o
// Ano 0, e 1 ano do calendário = 1 ano de vida. Assim uma
// geração inteira nasce, cresce e morre em tempo jogável.
// A simulação é dado puro (sem Three.js) para rodar em
// testes no Node e salvar em JSON.
// ============================================================
import type { Bioma } from '../mundo/terreno';
import {
  criarPessoa, herdarPersonalidade,
  type Pessoa, type AcaoPessoa, type Profissao, type OpcoesPessoa,
} from './pessoa';
import { criarAnimal, INFO_ESPECIE, type Animal, type Especie } from './animal';
import { ReligiaoSistema } from '../religiao/religiao';
import { ComunidadesSistema } from '../comunidades/comunidades';
import { PoliticaSistema } from '../politica/politica';
import {
  ehAgua, linhaCruzaAgua, rotaCompleta, rotaTerra,
  type Ponte, type PontoRota,
} from '../mundo/navegacao';

/** O que a simulação precisa saber do terreno (o Terreno cumpre isso) */
export interface Solo {
  alturaEm(x: number, z: number): number;
  biomaEm(x: number, z: number, estacao?: number): Bioma;
  umidadeEm?(x: number, z: number): number;
  fertilidadeEm?(x: number, z: number): number;
}

export type TipoRecurso = 'comida' | 'madeira' | 'pedra' | 'ferro' | 'petroleo' | 'uranio';
export interface RecursoDepositado {
  id: number; tipo: TipoRecurso; x: number; z: number; quantidade: number;
}
export interface ClimaSimulacao { chuva: number; vento: number; inundacao: number }

export interface Casa { id: number; x: number; z: number; donoId: number; angulo: number }
export interface Efeito { x: number; z: number; tipo: 'morte' | 'nascimento' | 'milagre' }
export interface Estatisticas {
  nascimentos: number; mortes: number;
  nascimentosAnimais: number; mortesAnimais: number;
}

/** Agentes INDIVIDUAIS completos (nome, ficha, família, conversa).
 *  100 mil assim não roda em celular nenhum — a população rumo a
 *  100 mil é a de FUNDO, por comunidade (ver comunidades.ts).
 *  Celular: 400 individuais · padrão: 600 · PC: 800 (qualidade). */
export const LIMITE_PESSOAS = 600;
export const LIMITE_PESSOAS_CELULAR = 400;
export const LIMITE_PESSOAS_PC = 800;
/** Meta da população TOTAL do mundo (individuais + fundo). */
export const META_POPULACAO_MUNDO = 100_000;
export const LIMITE_COELHOS = 120;
export const LIMITE_LOBOS = 40;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist2 = (ax: number, az: number, bx: number, bz: number) =>
  (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

interface CelulaGrade { pessoas: Pessoa[]; animais: Animal[] }

export class Simulacao {
  pessoas: Pessoa[] = [];
  animais: Animal[] = [];
  casas: Casa[] = [];
  recursos: RecursoDepositado[] = [];
  clima: ClimaSimulacao = { chuva: 0, vento: 0.25, inundacao: 0 };
  /** Religiões, profetas, templos e livro de história (Etapa 5) */
  religiao: ReligiaoSistema;
  /** Comunidades, governos, eras, economia e bomba (Etapa 6) */
  comunidades: ComunidadesSistema;
  /** Diplomacia, alianças, guerras e golpes (Etapa 7) */
  politica: PoliticaSistema;
  /** Energia gerada pela fé/rituais, aguardando os Poderes consumirem */
  private energiaDaFe = 0;
  /** Efeitos visuais pendentes (a renderização consome e limpa) */
  efeitos: Efeito[] = [];
  estatisticas: Estatisticas = { nascimentos: 0, mortes: 0, nascimentosAnimais: 0, mortesAnimais: 0 };
  /** Relógio da simulação em ANOS decorridos (0 = Ano 0). */
  agora = 0;
  /** Save antigo preserva a numeração antiga (Ano 182 continua 182). */
  anoBase = 0;
  /** Ano do calendário que o jogador vê no topo: Ano 0, 1, 2… */
  get ano(): number { return Math.floor(this.agora) + this.anoBase; }
  hora = 9;
  private proximoId = 1;
  /** Teto de agentes individuais conforme a qualidade escolhida. */
  limitePessoas = LIMITE_PESSOAS_CELULAR; // padrão = rótulo da UI (📱 Celular)
  qualidade: 'celular' | 'pc' = 'celular';
  /** Onde a câmera está (LOD: longe da câmera, decide menos vezes). */
  focoCamera = { x: 540, z: 480 };
  private cacheRotas = new Map<string, { rota: PontoRota[] | null; em: number }>();
  private mapaPessoas = new Map<number, Pessoa>();
  private mapaAnimais = new Map<number, Animal>();
  private grade = new Map<string, CelulaGrade>();
  private static CELULA_GRADE = 80;

  constructor(private solo: Solo, private rng: () => number = Math.random) {
    this.religiao = new ReligiaoSistema(rng);
    this.comunidades = new ComunidadesSistema(rng);
    this.politica = new PoliticaSistema(rng);
  }

  /** Altura do solo num ponto (a religião usa p/ templo engolido pelo mar) */
  alturaSolo(x: number, z: number): number { return this.solo.alturaEm(x, z); }
  /** A simulação também é "solo navegável" p/ navegacao.ts. */
  alturaEm(x: number, z: number): number { return this.solo.alturaEm(x, z); }

  /** Bioma num ponto (as comunidades usam p/ escolher destino de migração) */
  biomaSolo(x: number, z: number): Bioma { return this.solo.biomaEm(x, z); }

  /** Entrega a energia da fé acumulada (os Poderes chamam a cada quadro). */
  consumirEnergiaDaFe(): number {
    const valor = this.energiaDaFe;
    this.energiaDaFe = 0;
    return valor;
  }

  /** Qualidade: celular aguenta menos individuais; PC, mais. */
  definirQualidade(qualidade: 'celular' | 'pc') {
    this.limitePessoas = qualidade === 'pc' ? LIMITE_PESSOAS_PC : LIMITE_PESSOAS_CELULAR;
  }

  /** População TOTAL do mundo: individuais + fundo das comunidades. */
  get populacaoTotal(): number {
    return this.pessoas.length +
      this.comunidades.comunidades.reduce((s, c) => s + (c.populacaoFundo ?? 0), 0);
  }

  /** Pontes construídas pelas comunidades (água atravessável nelas). */
  pontes(): Ponte[] {
    return this.comunidades.construcoes
      .filter((k) => k.tipo === 'ponte')
      .map((k) => ({ x: k.x, z: k.z, raio: 36 }));
  }

  /** A pessoa tem como navegar? Barco da comunidade, porto ou marinheiro. */
  temBarco(p: Pessoa): boolean {
    if (p.profissao === 'marinheiro') return true;
    const c = this.comunidades.porId(p.comunidadeId);
    if (!c) return false;
    if ((c.barcos ?? 0) > 0) return true;
    return this.comunidades.construcoes.some(
      (k) => k.comunidadeId === c.id && k.tipo === 'porto');
  }

  /** Rota com cache curto (terreno muda com poderes; expira em 2 anos). */
  private rotaPara(p: Pessoa, x: number, z: number): PontoRota[] | null {
    if (!linhaCruzaAgua(this.solo, p.x, p.z, x, z, this.pontes())) {
      return [{ x, z, barco: false }];
    }
    const barco = this.temBarco(p);
    const chave = `${Math.round(p.x / 45)},${Math.round(p.z / 45)}>` +
      `${Math.round(x / 45)},${Math.round(z / 45)}|${barco ? 1 : 0}|${this.pontes().length}`;
    const cache = this.cacheRotas.get(chave);
    if (cache && this.agora - cache.em < 2) {
      return cache.rota ? cache.rota.map((r) => ({ ...r })) : null;
    }
    const rota = rotaCompleta(this.solo, p, { x, z }, this.pontes(), barco);
    if (this.cacheRotas.size > 400) this.cacheRotas.clear();
    this.cacheRotas.set(chave, { rota, em: this.agora });
    return rota ? rota.map((r) => ({ ...r })) : null;
  }

  /** Dá para chegar lá (contornando ou de barco)? */
  podeChegar(p: Pessoa, x: number, z: number): boolean {
    return this.rotaPara(p, x, z) !== null;
  }

  pessoaPorId(id: number): Pessoa | undefined { return this.mapaPessoas.get(id); }
  animalPorId(id: number): Animal | undefined { return this.mapaAnimais.get(id); }
  get totalCoelhos(): number { return this.animais.reduce((n, a) => n + (a.especie === 'coelho' ? 1 : 0), 0); }
  get totalLobos(): number { return this.animais.reduce((n, a) => n + (a.especie === 'lobo' ? 1 : 0), 0); }

  limpar() {
    this.agora = 0; this.anoBase = 0; this.hora = 9; // mundo novo = Ano 0 de novo
    this.pessoas = []; this.animais = []; this.casas = []; this.efeitos = []; this.recursos = [];
    this.clima = { chuva: 0, vento: 0.25, inundacao: 0 };
    this.religiao.reiniciar();
    this.comunidades.reiniciar();
    this.politica.reiniciar();
    this.energiaDaFe = 0;
    this.mapaPessoas.clear(); this.mapaAnimais.clear();
    this.estatisticas = { nascimentos: 0, mortes: 0, nascimentosAnimais: 0, mortesAnimais: 0 };
  }

  // ----------------------------------------------------------
  // Criação (ferramentas do deus + vila inicial)
  // ----------------------------------------------------------
  /** Acha terra firme perto de um ponto (para não nascer no mar) */
  terraPerto(x: number, z: number, raioMax = 170): { x: number; z: number } | null {
    const bom = (px: number, pz: number) => {
      if (px < 12 || pz < 12 || px > 1068 || pz > 948) return false;
      const h = this.solo.alturaEm(px, pz);
      return h > 0.7 && h < 24;
    };
    if (bom(x, z)) return { x, z };
    for (let r = 14; r <= raioMax; r += 14) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + this.rng() * 0.5;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (bom(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  }

  adicionarPessoa(x: number, z: number, opcoes: OpcoesPessoa = {}): Pessoa | null {
    if (this.pessoas.length >= this.limitePessoas) return null;
    const ponto = this.terraPerto(x, z, 80);
    if (!ponto) return null;
    const p = criarPessoa(this.proximoId++, ponto.x, ponto.z, this.agora, this.rng, opcoes);
    // Colocada pelo deus perto de uma comunidade? Já nasce membro dela.
    const comunidadePerto = this.comunidades.comunidades
      .filter((c) => dist2(ponto.x, ponto.z, c.x, c.z) < 270 * 270)
      .sort((a, b) => dist2(ponto.x, ponto.z, a.x, a.z) - dist2(ponto.x, ponto.z, b.x, b.z))[0];
    if (comunidadePerto) p.comunidadeId = comunidadePerto.id;
    if (p.idade >= 14) p.profissao = this.escolherProfissao(p);
    this.pessoas.push(p);
    this.mapaPessoas.set(p.id, p);
    return p;
  }

  adicionarAnimal(especie: Especie, x: number, z: number): Animal | null {
    if (especie === 'coelho' && this.totalCoelhos >= LIMITE_COELHOS) return null;
    if (especie === 'lobo' && this.totalLobos >= LIMITE_LOBOS) return null;
    const ponto = this.terraPerto(x, z);
    if (!ponto) return null;
    const a = criarAnimal(this.proximoId++, especie, ponto.x, ponto.z, this.agora, this.rng);
    this.animais.push(a);
    this.mapaAnimais.set(a.id, a);
    return a;
  }

  /** Profissão emergente: equilibra as que faltam + era da comunidade */
  private escolherProfissao(p: Pessoa): Profissao {
    const era = this.comunidades.eraDaPessoa(p);
    const disponiveis = this.comunidades.profissoesDaEra(era)
      .filter((prof) => prof !== 'cientista' || p.inteligencia >= 55);
    const contagem = new Map<Profissao, number>();
    for (const outra of this.pessoas) {
      if (outra.comunidadeId === p.comunidadeId && outra.profissao !== 'nenhuma') {
        contagem.set(outra.profissao, (contagem.get(outra.profissao) ?? 0) + 1);
      }
    }
    const total = Math.max(1, this.pessoas.filter(
      (o) => o.comunidadeId === p.comunidadeId).length);
    const gosto: Partial<Record<Profissao, number>> = {
      coletor: p.personalidade.gentil * 0.3,
      lenhador: p.personalidade.coragem * 0.3,
      pescador: (1 - p.personalidade.sociavel) * 0.3,
      construtor: p.personalidade.curioso * 0.35,
      fazendeiro: p.personalidade.trabalhador * 0.3,
      ferreiro: p.personalidade.coragem * 0.25,
      comerciante: p.personalidade.sociavel * 0.4,
      marinheiro: p.personalidade.coragem * 0.35,
      operario: p.personalidade.trabalhador * 0.35,
      cientista: p.personalidade.curioso * 0.5 + p.inteligencia / 220,
    };
    const pontos = disponiveis.map((prof): [Profissao, number] => [
      prof,
      1.05 - (contagem.get(prof) ?? 0) / total + (gosto[prof] ?? 0) + this.rng() * 0.08,
    ]);
    pontos.sort((a, b) => b[1] - a[1]);
    return pontos[0][0];
  }

  /** Cria uma vilinha pronta (12 pessoas, casais, casas e coelhos) */
  criarVilaInicial(): { x: number; z: number; pessoas: number } | null {
    // Procura o melhor lugar: terra boa com floresta e praia por perto
    let melhor: { x: number; z: number; pontos: number } | null = null;
    for (let z = 90; z < 880; z += 45) {
      for (let x = 90; x < 1000; x += 45) {
        const h = this.solo.alturaEm(x, z);
        if (h < 1.6 || h > 15) continue;
        let pontos = 0;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          for (const r of [60, 130, 200]) {
            const b = this.solo.biomaEm(x + Math.cos(a) * r, z + Math.sin(a) * r);
            if (b === 'floresta') pontos += 2;
            else if (b === 'praia') pontos += 1.4;
            else if (b !== 'mar') pontos += 0.7;
          }
        }
        if (!melhor || pontos > melhor.pontos) melhor = { x, z, pontos };
      }
    }
    if (!melhor) return null;
    return this.povoarPonto(melhor.x, melhor.z);
  }

  /**
   * 🏘️ Nova civilização ONDE O DEUS TOCAR (pedido do Hilton):
   * nasce uma vila completa naquele ponto — mesmo já existindo
   * outras — com nome, líder e cultura próprios ao longo do tempo.
   */
  /**
   * Avalia um ponto para fundar civilização (Etapa 8 — antes
   * "não funcionava muito bem" e falhava em silêncio). Agora:
   * terra boa planta ali; água/montanha sugere o ponto válido
   * mais perto e explica o motivo.
   */
  avaliarPontoCivilizacao(x: number, z: number):
    { ok: boolean; motivo: string; ponto: { x: number; z: number } | null; ajustado: boolean } {
    const h = this.solo.alturaEm(x, z);
    const bom = (px: number, pz: number) => {
      const altura = this.solo.alturaEm(px, pz);
      if (altura <= 0.7 || altura > 20) return false;
      // Precisa de espaço: terra ao redor para as casas/bairros
      let terraAoRedor = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (this.solo.alturaEm(px + Math.cos(a) * 55, pz + Math.sin(a) * 55) > 0.7) {
          terraAoRedor++;
        }
      }
      return terraAoRedor >= 4;
    };
    if (bom(x, z)) {
      return { ok: true, motivo: 'terra boa', ponto: { x, z }, ajustado: false };
    }
    // Procura o ponto válido mais perto (anéis crescentes)
    for (let r = 18; r <= 340; r += 18) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (px < 30 || pz < 30 || px > 1050 || pz > 930) continue;
        if (bom(px, pz)) {
          return {
            ok: true, ajustado: true, ponto: { x: px, z: pz },
            motivo: h <= 0.7 ? 'aí é água — plantei na margem mais perto'
              : h > 20 ? 'aí é montanha íngreme — plantei no vale mais perto'
              : 'aí não tinha espaço — plantei no ponto bom mais perto',
          };
        }
      }
    }
    return {
      ok: false, ponto: null, ajustado: false,
      motivo: h <= 0.7
        ? '🌊 Aí é mar aberto, sem terra por perto. Toque numa ilha (ou crie terra com 🏝️).'
        : '⛰️ Aí é montanha demais, sem lugar para casas. Toque num vale ou praia.',
    };
  }

  criarCivilizacaoEm(x: number, z: number):
    { x: number; z: number; pessoas: number; nome: string; motivo: string } | null {
    const avaliacao = this.avaliarPontoCivilizacao(x, z);
    if (!avaliacao.ok || !avaliacao.ponto) return null;
    if (this.limitePessoas - this.pessoas.length < 4) return null;
    const vila = this.povoarPonto(avaliacao.ponto.x, avaliacao.ponto.z);
    if (!vila) return null;
    const comunidade = this.comunidades.comunidades
      .find((c) => Math.abs(c.x - vila.x) < 4 && Math.abs(c.z - vila.z) < 4)
      ?? this.comunidades.comunidades[this.comunidades.comunidades.length - 1];
    return { ...vila, nome: comunidade?.nome ?? 'Nova vila', motivo: avaliacao.motivo };
  }

  /** Povoa um ponto com vilinha completa e funda a comunidade ali. */
  private povoarPonto(cx: number, cz: number):
    { x: number; z: number; pessoas: number } | null {
    const quantidade = Math.min(12, this.limitePessoas - this.pessoas.length);
    if (quantidade < 4) return null;
    const profissoes: Profissao[] = ['coletor', 'lenhador', 'pescador', 'construtor'];
    const criadas: Pessoa[] = [];
    // Lotes organizados: ruas radiais + anéis ao redor da praça
    // central (planejamento urbano desde a fundação, Etapa 8).
    const anguloUrbano = this.rng() * Math.PI;
    for (let i = 0; i < quantidade; i++) {
      const rua = anguloUrbano + (i % 8) * (Math.PI / 4);
      const anel = 30 + Math.floor(i / 8) * 26;
      const loteX = cx + Math.cos(rua) * anel;
      const loteZ = cz + Math.sin(rua) * anel;
      const terraLote = this.terraPerto(loteX, loteZ, 70);
      if (!terraLote) continue;
      const p = this.adicionarPessoa(terraLote.x, terraLote.z,
        { sexo: i % 2 === 0 ? 'F' : 'M', idade: 19 + this.rng() * 20 });
      if (!p) continue;
      p.profissao = profissoes[i % 4];
      p.comida = 2;
      p.riqueza = 10 + Math.floor(this.rng() * 30);
      p.larX = terraLote.x;
      p.larZ = terraLote.z;
      criadas.push(p);
    }
    if (criadas.length < 4) return null;
    // Casais já formados, com casa; o resto fica solteiro para cortejar
    const casais = Math.floor(criadas.length * 2 / 3 / 2) * 2;
    for (let i = 0; i + 1 < casais; i += 2) {
      const a = criadas[i], b = criadas[i + 1];
      a.parceiroId = b.id; b.parceiroId = a.id;
      const sobrenome = (a.sexo === 'M' ? a : b).sobrenome;
      a.sobrenome = sobrenome; b.sobrenome = sobrenome;
      b.larX = a.larX; b.larZ = a.larZ;
      a.relacoes[b.id] = 70; b.relacoes[a.id] = 70;
      this.criarCasa(a.larX, a.larZ, a);
      this.lembrar(a, `Casei com ${b.nome} 💍`);
      this.lembrar(b, `Casei com ${a.nome} 💍`);
    }
    for (let i = 0; i < 10; i++) {
      this.adicionarAnimal('coelho', cx + (this.rng() - 0.5) * 300, cz + (this.rng() - 0.5) * 300);
    }
    // Nasce como comunidade de verdade, separada das outras
    const comunidadeNova = this.comunidades.fundarInicial(this, criadas, cx, cz);
    comunidadeNova.anguloUrbano = anguloUrbano;
    return { x: cx, z: cz, pessoas: criadas.length };
  }

  private criarCasa(x: number, z: number, dono: Pessoa): Casa {
    const casa: Casa = { id: this.proximoId++, x, z, donoId: dono.id, angulo: this.rng() * Math.PI * 2 };
    this.casas.push(casa);
    dono.casaId = casa.id;
    const parceiro = this.pessoaPorId(dono.parceiroId);
    if (parceiro) parceiro.casaId = casa.id;
    return casa;
  }

  lembrar(p: Pessoa, texto: string) {
    p.memoria.push(`Ano ${this.ano}: ${texto}`);
    if (p.memoria.length > 9) p.memoria.splice(0, p.memoria.length - 9);
  }

  /**
   * Fofoca (Etapa 4): a pessoa conta aos próximos o que ouviu do céu.
   * Quem ouve guarda memória e a fé/relação com o deus se mexem um pouco.
   * Retorna quantas pessoas ouviram.
   */
  espalharFofoca(origem: Pessoa, texto: string, intensidade = 1): number {
    const ouvintes = this.pessoas
      .filter((o) => o.id !== origem.id && o.idade >= 8 &&
        (dist2(origem.x, origem.z, o.x, o.z) < 260 * 260 ||
          (origem.relacoes[o.id] ?? 0) > 25))
      .sort((a, b) => dist2(origem.x, origem.z, a.x, a.z) -
        dist2(origem.x, origem.z, b.x, b.z))
      .slice(0, 5);
    for (const o of ouvintes) {
      this.lembrar(o, `${origem.nome} contou: "${texto}" 💬`);
      o.fe = clamp(o.fe + 2.2 * intensidade, 0, 100);
      o.relacaoDeus = clamp((o.relacaoDeus ?? 0) + 3 * intensidade, -100, 100);
      o.necessidades.amizade = clamp(o.necessidades.amizade + 4, 0, 100);
    }
    return ouvintes.length;
  }

  // ----------------------------------------------------------
  // Poderes diretos sobre uma pessoa (ficha)
  // ----------------------------------------------------------
  darOuro(id: number, quantidade = 50): boolean {
    const p = this.pessoaPorId(id);
    if (!p) return false;
    p.riqueza += quantidade;
    p.fe = clamp(p.fe + 6, 0, 100);
    this.lembrar(p, 'Ouro caiu do céu para mim! ✨🪙');
    this.efeitos.push({ x: p.x, z: p.z, tipo: 'milagre' });
    return true;
  }
  aumentarInteligencia(id: number): boolean {
    const p = this.pessoaPorId(id);
    if (!p) return false;
    p.inteligencia = clamp(p.inteligencia + 8, 0, 100);
    p.fe = clamp(p.fe + 4, 0, 100);
    this.lembrar(p, 'Uma luz clareou minha mente… 🧠✨');
    this.efeitos.push({ x: p.x, z: p.z, tipo: 'milagre' });
    return true;
  }
  curar(id: number): boolean {
    const p = this.pessoaPorId(id);
    if (!p) return false;
    p.saude = 100;
    p.necessidades.fome = Math.max(p.necessidades.fome, 55);
    p.fe = clamp(p.fe + 5, 0, 100);
    this.lembrar(p, 'Fui curado(a) por uma força maior! 💚✨');
    this.efeitos.push({ x: p.x, z: p.z, tipo: 'milagre' });
    return true;
  }

  /** ⛏️ Recurso colocado pelo deus; pessoas coletam comida/madeira/pedra etc. */
  depositarRecurso(tipo: TipoRecurso, x: number, z: number, quantidade = 14): RecursoDepositado {
    const existente = this.recursos.find((r) => r.tipo === tipo &&
      dist2(r.x, r.z, x, z) < 34 * 34);
    if (existente) {
      existente.quantidade += quantidade;
      return existente;
    }
    const recurso = { id: this.proximoId++, tipo, x, z, quantidade };
    this.recursos.push(recurso);
    return recurso;
  }

  /** Coleta 1 unidade de um depósito perto; retorna o tipo coletado. */
  coletarRecursoPerto(p: Pessoa, tipos: TipoRecurso[], raio = 115): TipoRecurso | null {
    let melhor: RecursoDepositado | undefined;
    let melhorD = raio * raio;
    for (const r of this.recursos) {
      if (!tipos.includes(r.tipo) || r.quantidade <= 0) continue;
      const d = dist2(p.x, p.z, r.x, r.z);
      if (d < melhorD) { melhorD = d; melhor = r; }
    }
    if (!melhor) return null;
    melhor.quantidade--;
    if (melhor.quantidade <= 0) this.recursos = this.recursos.filter((r) => r.id !== melhor!.id);
    if (melhor.tipo === 'comida') p.comida = Math.min(8, p.comida + 2);
    else if (melhor.tipo === 'madeira') p.madeira = Math.min(12, p.madeira + 2);
    else if (melhor.tipo === 'pedra') p.pedra += 2;
    else if (melhor.tipo === 'ferro') p.ferro += 1;
    else if (melhor.tipo === 'petroleo') p.petroleo += 1;
    else p.uranio += 1;
    return melhor.tipo;
  }

  /** Derruba casas numa área (terremoto, vulcão, tsunami). */
  destruirCasas(x: number, z: number, raio: number, probabilidade = 1): number {
    let destruidas = 0;
    const restantes: Casa[] = [];
    for (const casa of this.casas) {
      const dentro = dist2(x, z, casa.x, casa.z) <= raio * raio;
      if (dentro && this.rng() < probabilidade) {
        destruidas++;
        for (const p of this.pessoas) {
          if (p.casaId === casa.id) {
            p.casaId = 0;
            p.necessidades.seguranca = Math.min(p.necessidades.seguranca, 18);
            this.lembrar(p, 'Minha casa foi destruída! 😱🏠');
          }
        }
      } else restantes.push(casa);
    }
    this.casas = restantes;
    if (probabilidade >= 0.8) this.comunidades.destruirConstrucoes(x, z, raio);
    return destruidas;
  }

  matarPessoa(id: number, causa: string): boolean {
    const p = this.pessoaPorId(id);
    if (!p) return false;
    this.lembrar(p, causa);
    this.morrerPessoa(p);
    return true;
  }

  matarAnimal(id: number): boolean {
    const a = this.animalPorId(id);
    if (!a) return false;
    this.morrerAnimal(a);
    return true;
  }

  // ----------------------------------------------------------
  // Grade espacial: vizinhos sem comparar todo mundo com todo
  // mundo (é o que permite 200 pessoas sem travar)
  // ----------------------------------------------------------
  private reconstruirGrade() {
    this.grade.clear();
    const cel = Simulacao.CELULA_GRADE;
    const chave = (x: number, z: number) => `${Math.floor(x / cel)},${Math.floor(z / cel)}`;
    for (const p of this.pessoas) {
      const k = chave(p.x, p.z);
      let c = this.grade.get(k);
      if (!c) { c = { pessoas: [], animais: [] }; this.grade.set(k, c); }
      c.pessoas.push(p);
    }
    for (const a of this.animais) {
      const k = chave(a.x, a.z);
      let c = this.grade.get(k);
      if (!c) { c = { pessoas: [], animais: [] }; this.grade.set(k, c); }
      c.animais.push(a);
    }
  }

  private vizinhos(x: number, z: number, raio: number): CelulaGrade {
    const cel = Simulacao.CELULA_GRADE;
    const resultado: CelulaGrade = { pessoas: [], animais: [] };
    const x0 = Math.floor((x - raio) / cel), x1 = Math.floor((x + raio) / cel);
    const z0 = Math.floor((z - raio) / cel), z1 = Math.floor((z + raio) / cel);
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const c = this.grade.get(`${gx},${gz}`);
        if (!c) continue;
        for (const p of c.pessoas) if (dist2(x, z, p.x, p.z) <= raio * raio) resultado.pessoas.push(p);
        for (const a of c.animais) if (dist2(x, z, a.x, a.z) <= raio * raio) resultado.animais.push(a);
      }
    }
    return resultado;
  }

  // ----------------------------------------------------------
  // Busca de lugares (comida, trabalho, passeio)
  // ----------------------------------------------------------
  /** Procura um ponto de um bioma desejado ao redor de (x,z) */
  private procurarBioma(x: number, z: number, biomas: Bioma[], raioMax = 210): { x: number; z: number } | null {
    let melhorPonto: { x: number; z: number } | null = null;
    let melhorNota = -Infinity;
    for (let i = 0; i < 26; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = 18 + this.rng() * raioMax;
      const px = clamp(x + Math.cos(a) * r, 14, 1066);
      const pz = clamp(z + Math.sin(a) * r, 14, 946);
      const indice = biomas.indexOf(this.solo.biomaEm(px, pz));
      if (indice < 0) continue;
      const nota = (biomas.length - indice) * 100 - r * 0.75 + this.rng() * 18;
      if (nota > melhorNota) { melhorNota = nota; melhorPonto = { x: px, z: pz }; }
    }
    return melhorPonto;
  }

  private pontoComida(p: Pessoa): { x: number; z: number } | null {
    // Coletor prefere floresta (frutas); pescador, praia (peixe)
    const ordem: Bioma[] = p.profissao === 'pescador'
      ? ['praia', 'floresta'] : ['floresta', 'praia'];
    return this.procurarBioma(p.x, p.z, ordem) ??
      this.procurarBioma(p.larX, p.larZ, ordem, 330);
  }

  // ----------------------------------------------------------
  // Decisão por utilidade
  // ----------------------------------------------------------
  /**
   * Manda a pessoa para um ponto CALCULANDO O CAMINHO: contorna
   * rio/mar por terra, usa ponte, ou embarca se tiver barco.
   * Sem caminho e sem barco, ela vai até a margem e espera ali
   * (nunca anda sobre a água). Público: política/comunidades usam.
   */
  irPara(p: Pessoa, acao: AcaoPessoa, x: number, z: number, duracao: number, alvoId = 0) {
    p.acao = acao;
    p.alvoX = x; p.alvoZ = z; p.alvoId = alvoId;
    p.tempoAcao = duracao;
    p.tempoIndo = 0;
    const rota = this.rotaPara(p, x, z);
    if (rota) {
      p.rota = rota;
    } else if (acao === 'comer' || acao === 'dormir') {
      // Sobrevivência não espera barco: come o que tem / dorme onde
      // está (senão criança na margem morre de fome olhando o rio).
      p.rota = [];
      p.alvoX = p.x; p.alvoZ = p.z;
      p.emBarco = false;
      p.fase = 'fazendo';
      return;
    } else {
      // Ilha separada e sem barco: vai até a margem mais perto do alvo
      const margem = this.terraPerto(
        p.x + (x - p.x) * 0.85, p.z + (z - p.z) * 0.85, 320) ??
        this.terraPerto(p.x, p.z, 160) ?? { x: p.x, z: p.z };
      p.rota = rotaTerra(this.solo, p, margem, this.pontes()) ??
        [{ x: margem.x, z: margem.z, barco: false }];
      p.alvoX = margem.x; p.alvoZ = margem.z;
    }
    p.emBarco = false;
    p.fase = dist2(p.x, p.z, x, z) < 49 ? 'fazendo' : 'indo';
  }

  /** Escolhe o que a pessoa faz agora. Público para os testes. */
  decidirPessoa(p: Pessoa): AcaoPessoa {
    const n = p.necessidades;
    const noite = this.hora >= 21.5 || this.hora < 5;
    let loboPerto: Animal | undefined;
    let melhorDistLobo = Infinity;
    for (const a of this.animais) {
      if (a.especie !== 'lobo') continue;
      const d = dist2(p.x, p.z, a.x, a.z);
      if (d < melhorDistLobo) { melhorDistLobo = d; loboPerto = a; }
    }
    const distLobo = loboPerto ? Math.sqrt(dist2(p.x, p.z, loboPerto.x, loboPerto.z)) : Infinity;
    p.perigo = clamp(1 - distLobo / 130, 0, 1) * (p.idade < 14 ? 1 : 0.9);

    // Fugir de lobo passa na frente de tudo (a menos que seja muito corajoso)
    if (loboPerto && distLobo < 62 && (p.personalidade.coragem < 0.78 || distLobo < 32)) {
      const dx = p.x - loboPerto.x, dz = p.z - loboPerto.z;
      const d = Math.max(1, Math.hypot(dx, dz));
      const fuga = this.terraPerto(p.x + (dx / d) * 130, p.z + (dz / d) * 130, 200) ??
        { x: p.larX, z: p.larZ };
      this.irPara(p, 'fugir', fuga.x, fuga.z, 0.03, loboPerto.id);
      return p.acao;
    }

    // Chuva forte: procurar abrigo em casa (quem já está em casa fica).
    // Quem crê que "a chuva é bênção" fica na chuva, feliz (Etapa 5).
    if (this.clima.chuva > 0.45 && dist2(p.x, p.z, p.larX, p.larZ) > 42 * 42 &&
      n.fome > 18 && !this.religiao.temDogma(p, 'chuva-bencao')) {
      this.irPara(p, 'voltar', p.larX, p.larZ, 0.08);
      return p.acao;
    }

    if (p.idade < 14) return this.decidirCrianca(p, noite);

    // --- Pontuação de utilidade de cada ação possível
    const urgFome = clamp((72 - n.fome) / 72, 0, 1);
    const urgSono = clamp((65 - n.sono) / 65, 0, 1);
    const urgAmizade = clamp((70 - n.amizade) / 70, 0, 1);
    const parceiro = this.pessoaPorId(p.parceiroId);
    const candidatos: [AcaoPessoa, number][] = [];

    candidatos.push(['comer', Math.pow(urgFome, 1.4) * 105 + (n.fome < 25 ? 28 : 0) + (p.comida > 0 ? 7 : 0)]);
    let pontosDormir = Math.pow(urgSono, 1.3) * 82 + (noite ? 40 + (100 - n.sono) * 0.35 : 0);
    if (!noite && n.sono > 30) pontosDormir *= 0.22;
    candidatos.push(['dormir', pontosDormir]);
    candidatos.push(['socializar',
      urgAmizade * 60 * (0.45 + p.personalidade.sociavel) * (noite ? 0.2 : 1) + (parceiro ? 7 : 0)]);

    let pontosTrabalhar = noite ? 1 : 14 + 32 * p.personalidade.trabalhador;
    if ((p.profissao === 'coletor' || p.profissao === 'pescador') && p.comida < 2) pontosTrabalhar += 28;
    if (p.profissao === 'lenhador' && p.madeira < 4) pontosTrabalhar += 15;
    if (p.profissao === 'construtor' && p.madeira < 3) pontosTrabalhar += 22;
    if (p.casaId === 0 && p.madeira < 3) pontosTrabalhar += 18;
    if (p.riqueza < 30) pontosTrabalhar += 8;
    if (p.idade > 62) pontosTrabalhar *= 0.35;
    candidatos.push(['trabalhar', pontosTrabalhar]);

    if (p.casaId === 0 && !noite && p.madeira >= 3) candidatos.push(['construir', 64]);

    const podeCortejar = !parceiro && p.idade >= 16 && p.idade <= 55 && !noite &&
      n.fome > 32 && n.sono > 28;
    if (podeCortejar) candidatos.push(['cortejar', 44 + p.personalidade.sociavel * 16]);

    const idadeFertil = p.sexo === 'F' ? p.idade <= 44 : p.idade <= 55;
    const podeReproduzir = parceiro && idadeFertil && p.idade >= 18 && p.gestacao === 0 &&
      n.fome > 36 && n.sono > 30 && n.seguranca > 32 &&
      this.agora - p.ultimoFilhoEm > (this.agora < p.fertilidadeAte ? 0.45 : 1.1) && this.pessoas.length < this.limitePessoas;
    if (podeReproduzir) candidatos.push(['reproduzir', 44 + p.personalidade.gentil * 12]);

    if (n.seguranca < 58) candidatos.push(['voltar', 66 - n.seguranca]);
    candidatos.push(['passear', noite ? 2 : 9 + p.personalidade.curioso * 7]);

    // Objetivo dado pelo deus na conversa (Etapa 4) pesa na utilidade.
    if (p.objetivo && this.agora < p.objetivo.expiraEm) {
      const f = p.objetivo.forca;
      const somar = (acao: AcaoPessoa, pontos: number) => {
        const c = candidatos.find(([a]) => a === acao);
        if (c) c[1] += pontos * f;
        else if (pontos > 0) candidatos.push([acao, pontos * f]);
      };
      switch (p.objetivo.tipo) {
        case 'riqueza': case 'trabalho':
          somar('trabalhar', 42); somar('socializar', -8); break;
        case 'familia':
          somar('cortejar', 46); somar('reproduzir', 46); somar('socializar', 16); break;
        case 'conhecimento':
          somar('socializar', 30); somar('passear', 16); somar('trabalhar', 10); break;
        case 'casa':
          somar('construir', 55);
          if (p.madeira < 3) somar('trabalhar', 34);
          break;
        case 'felicidade':
          somar('socializar', 24); somar('passear', 22); somar('trabalhar', -12); break;
        case 'descanso':
          somar('dormir', 40); somar('trabalhar', -34); somar('passear', 12); break;
        case 'fugir':
          somar('passear', 52); somar('voltar', -30); break;
        case 'fe':
          somar('socializar', 26); somar('passear', 10); break;
        case 'fundar-vila':
          somar('passear', 30); somar('socializar', 14); somar('voltar', -24); break;
      }
    }

    // Dogmas da religião da pessoa pesam na utilidade (Etapa 5).
    for (const c of candidatos) c[1] += this.religiao.modificadorAcao(p, c[0]);

    for (const c of candidatos) c[1] += (this.rng() - 0.5) * 4; // um toque de imprevisibilidade
    candidatos.sort((a, b) => b[1] - a[1]);

    // Tenta as ações da maior para a menor pontuação até achar alvo válido
    for (const [acao] of candidatos) {
      if (this.prepararAcao(p, acao, parceiro)) return p.acao;
    }
    this.irPara(p, 'passear', p.larX, p.larZ, 0.05);
    return p.acao;
  }

  private decidirCrianca(p: Pessoa, noite: boolean): AcaoPessoa {
    const n = p.necessidades;
    const responsavel = this.pessoaPorId(p.maeId) ?? this.pessoaPorId(p.paiId);
    if (noite || n.sono < 32) {
      this.irPara(p, 'dormir', p.larX, p.larZ, 0.4);
    } else if (n.fome < 52) {
      if (p.comida > 0) this.irPara(p, 'comer', p.x, p.z, 0.025);
      else if (responsavel) this.irPara(p, 'comer', responsavel.x, responsavel.z, 0.03, responsavel.id);
      else {
        const ponto = this.pontoComida(p);
        if (ponto) this.irPara(p, 'comer', ponto.x, ponto.z, 0.04);
        else this.irPara(p, 'brincar', p.larX, p.larZ, 0.06);
      }
    } else if (n.amizade < 58 || this.rng() < 0.55) {
      const perto = this.vizinhos(p.x, p.z, 260).pessoas
        .filter((o) => o.id !== p.id && o.idade < 20);
      const amigo = perto[Math.floor(this.rng() * perto.length)];
      if (amigo) this.irPara(p, 'brincar', amigo.x, amigo.z, 0.07, amigo.id);
      else this.irPara(p, 'brincar',
        p.larX + (this.rng() - 0.5) * 90, p.larZ + (this.rng() - 0.5) * 90, 0.07);
    } else if (responsavel) {
      this.irPara(p, 'seguir', responsavel.x, responsavel.z, 0.05, responsavel.id);
    } else {
      this.irPara(p, 'passear', p.larX, p.larZ, 0.06);
    }
    return p.acao;
  }

  /** Monta o alvo da ação escolhida; false = sem alvo válido, tenta outra */
  private prepararAcao(p: Pessoa, acao: AcaoPessoa, parceiro?: Pessoa): boolean {
    switch (acao) {
      case 'comer': {
        if (p.comida > 0) { this.irPara(p, 'comer', p.x, p.z, 0.025); return true; }
        const ponto = this.pontoComida(p);
        if (!ponto) return false;
        this.irPara(p, 'comer', ponto.x, ponto.z, 0.045);
        return true;
      }
      case 'dormir':
        this.irPara(p, 'dormir', p.larX, p.larZ, 0.45);
        return true;
      case 'voltar':
        this.irPara(p, 'voltar', p.larX, p.larZ, 0.04);
        return true;
      case 'socializar': {
        const perto = this.vizinhos(p.x, p.z, 430).pessoas
          .filter((o) => o.id !== p.id && o.idade >= 10);
        if (!perto.length) return false;
        perto.sort((a, b) =>
          dist2(p.x, p.z, a.x, a.z) - (p.relacoes[a.id] ?? 0) * 900 -
          (dist2(p.x, p.z, b.x, b.z) - (p.relacoes[b.id] ?? 0) * 900));
        const alvo = parceiro && this.rng() < 0.4 ? parceiro : perto[0];
        this.irPara(p, 'socializar', alvo.x, alvo.z, 0.055, alvo.id);
        return true;
      }
      case 'trabalhar': {
        if (p.profissao === 'nenhuma') p.profissao = this.escolherProfissao(p);
        // Profissões urbanas trabalham no centro/obras da comunidade
        const urbanas: Profissao[] = ['comerciante', 'operario', 'cientista', 'ferreiro'];
        if (urbanas.includes(p.profissao)) {
          const obra = this.comunidades.construcoes.find(
            (k) => k.comunidadeId === p.comunidadeId);
          const comunidade = this.comunidades.porId(p.comunidadeId);
          const destino = obra ?? comunidade;
          if (destino) {
            this.irPara(p, 'trabalhar',
              destino.x + (this.rng() - 0.5) * 26,
              destino.z + (this.rng() - 0.5) * 26, 0.10);
            return true;
          }
        }
        const biomas: Bioma[] =
          p.profissao === 'pescador' || p.profissao === 'marinheiro' ? ['praia', 'floresta'] :
          p.profissao === 'coletor' || p.profissao === 'fazendeiro' ? ['floresta', 'praia'] : ['floresta'];
        const ponto = this.procurarBioma(p.x, p.z, biomas) ??
          this.procurarBioma(p.larX, p.larZ, biomas, 360);
        if (!ponto) return false;
        this.irPara(p, 'trabalhar', ponto.x, ponto.z, 0.10);
        return true;
      }
      case 'construir': {
        // Casa vazia por perto? Ocupa em vez de construir outra
        const vazia = this.casas.find((c) => c.donoId === 0 &&
          dist2(p.larX, p.larZ, c.x, c.z) < 160 * 160);
        if (vazia) {
          vazia.donoId = p.id;
          p.casaId = vazia.id;
          p.larX = vazia.x; p.larZ = vazia.z;
          if (parceiro) { parceiro.casaId = vazia.id; parceiro.larX = vazia.x; parceiro.larZ = vazia.z; }
          this.lembrar(p, 'Me mudei para uma casa vazia 🏠');
          return false; // já resolveu; escolhe outra coisa para fazer
        }
        const ponto = this.terraPerto(p.larX, p.larZ, 60) ?? { x: p.larX, z: p.larZ };
        p.larX = ponto.x; p.larZ = ponto.z;
        this.irPara(p, 'construir', ponto.x, ponto.z, 0.30);
        return true;
      }
      case 'cortejar': {
        const candidatos = this.vizinhos(p.x, p.z, 520).pessoas.filter((o) =>
          o.id !== p.id && o.sexo !== p.sexo && o.parceiroId === 0 &&
          o.idade >= 16 && o.idade <= 55);
        if (!candidatos.length) return false;
        candidatos.sort((a, b) => dist2(p.x, p.z, a.x, a.z) - dist2(p.x, p.z, b.x, b.z));
        const alvo = candidatos[0];
        this.irPara(p, 'cortejar', alvo.x, alvo.z, 0.045, alvo.id);
        return true;
      }
      case 'reproduzir': {
        if (!parceiro) return false;
        this.irPara(p, 'reproduzir', parceiro.x, parceiro.z, 0.05, parceiro.id);
        return true;
      }
      case 'passear': {
        // Objetivo "fugir da vila": passeio vira partida para longe de casa.
        const fugindo = p.objetivo?.tipo === 'fugir' && this.agora < p.objetivo.expiraEm;
        const alcance = fugindo ? 720 : 300;
        const ponto = this.terraPerto(
          p.larX + (this.rng() - 0.5) * alcance, p.larZ + (this.rng() - 0.5) * alcance, 200);
        if (!ponto) return false;
        this.irPara(p, 'passear', ponto.x, ponto.z, 0.06);
        return true;
      }
      default:
        return false;
    }
  }

  // ----------------------------------------------------------
  // Execução das ações
  // ----------------------------------------------------------
  private velocidadePessoa(p: Pessoa): number {
    let v = p.idade < 14 ? 950 : 1250;
    if (p.idade > 62) v *= 0.72;
    if (p.acao === 'fugir') v = 1620;
    if (!p.emBarco && this.solo.alturaEm(p.x, p.z) < 0.4) v *= 0.32; // nadando (devagar!)
    return v;
  }

  /**
   * Move em direção ao alvo; retorna true se chegou.
   * BARREIRA DE ÁGUA (Etapa 8): sem barco, ninguém entra na água
   * andando — desliza pela margem ou para. Quem já está na água
   * (terreno editado/tsunami) nada devagar até a terra. Animal
   * pode nadar rio raso, mas nunca atravessa mar fundo.
   */
  private mover(p: { x: number; z: number; angulo: number; andando: boolean },
    alvoX: number, alvoZ: number, velocidade: number, dt: number,
    opcoes: { barco?: boolean; nadarRaso?: boolean } = {}): boolean {
    const dx = alvoX - p.x, dz = alvoZ - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 5) { p.andando = false; return true; }
    const passo = Math.min(d, velocidade * dt);
    const nx = clamp(p.x + (dx / d) * passo, 8, 1072);
    const nz = clamp(p.z + (dz / d) * passo, 8, 952);
    const jaNaAgua = ehAgua(this.solo, p.x, p.z);
    const destinoAgua = ehAgua(this.solo, nx, nz) &&
      !this.pontes().some((ponte) => (nx - ponte.x) ** 2 + (nz - ponte.z) ** 2 <= ponte.raio ** 2);
    const podeEntrar = opcoes.barco || jaNaAgua ||
      (opcoes.nadarRaso && this.solo.alturaEm(nx, nz) > -2.6);
    if (destinoAgua && !podeEntrar) {
      // Desliza pela margem: tenta só X, depois só Z
      if (!ehAgua(this.solo, nx, p.z)) { p.x = nx; }
      else if (!ehAgua(this.solo, p.x, nz)) { p.z = nz; }
      else { p.andando = false; return false; }
      p.angulo = Math.atan2(dx, dz);
      p.andando = true;
      return false;
    }
    p.x = nx; p.z = nz;
    p.angulo = Math.atan2(dx, dz);
    p.andando = true;
    return d - passo < 5;
  }

  /** Segue a rota calculada (terra/ponte/barco); true = chegou ao destino. */
  private seguirRota(p: Pessoa, dt: number): boolean {
    while (p.rota.length) {
      const ponto = p.rota[0];
      p.emBarco = ponto.barco;
      const velocidade = ponto.barco ? 1500 : this.velocidadePessoa(p);
      if (this.mover(p, ponto.x, ponto.z, velocidade, dt, { barco: ponto.barco })) {
        p.rota.shift();
        continue;
      }
      return false;
    }
    p.emBarco = false;
    return true;
  }

  private concluirAcao(p: Pessoa) {
    const n = p.necessidades;
    switch (p.acao) {
      case 'comer': {
        if (p.comida > 0 && dist2(p.x, p.z, p.alvoX, p.alvoZ) < 100) {
          p.comida--; n.fome = clamp(n.fome + 58, 0, 100);
        } else if (p.idade < 14 && p.alvoId) {
          const responsavel = this.pessoaPorId(p.alvoId);
          if (responsavel && responsavel.comida > 0) {
            responsavel.comida--; n.fome = clamp(n.fome + 60, 0, 100);
          } else n.fome = clamp(n.fome + 30, 0, 100); // frutinhas do caminho
        } else {
          // Colheu e comeu no local; solo úmido/fértil e depósito rendem mais.
          const rendimento = 1 + (this.solo.fertilidadeEm?.(p.x, p.z) ?? 0) * 0.35 +
            Math.max(0, (this.solo.umidadeEm?.(p.x, p.z) ?? 0.5) - 0.5) * 0.25;
          n.fome = clamp(n.fome + 52 * rendimento, 0, 100);
          this.coletarRecursoPerto(p, ['comida']);
          if (p.habilidade > 45 && this.rng() < 0.6) p.comida = Math.min(6, p.comida + 1);
        }
        break;
      }
      case 'trabalhar': {
        p.habilidade = clamp(p.habilidade + 1.1 + p.personalidade.curioso * 1.7, 0, 100);
        p.inteligencia = clamp(p.inteligencia + p.personalidade.curioso * 0.18, 0, 100);
        const bonus = p.habilidade > 55 && this.rng() < 0.55 ? 1 : 0;
        if (p.profissao === 'coletor' || p.profissao === 'pescador') {
          p.comida = Math.min(6, p.comida + 2 + bonus);
          if (p.comida > 4) { p.comida -= 2; p.riqueza += 3 + Math.floor(this.rng() * 4); } // vende o excedente
        } else if (p.profissao === 'lenhador') {
          p.madeira = Math.min(10, p.madeira + 2 + bonus);
          if (p.madeira > 6) { p.madeira -= 3; p.riqueza += 4 + Math.floor(this.rng() * 5); }
        } else if (p.profissao === 'construtor') {
          p.madeira = Math.min(10, p.madeira + 2 + bonus);
          p.pedra += 1 + (this.rng() < 0.45 ? 1 : 0); // quebra pedra p/ as obras
          if (p.casaId !== 0) p.riqueza += 2 + Math.floor(this.rng() * 4);
        } else if (p.profissao === 'fazendeiro') {
          p.comida = Math.min(8, p.comida + 3 + bonus);
          if (p.comida > 5) { p.comida -= 2; p.riqueza += 3 + Math.floor(this.rng() * 4); }
        } else if (p.profissao === 'ferreiro') {
          p.ferro += 1 + bonus;
          p.riqueza += 3 + Math.floor(this.rng() * 5);
        } else if (p.profissao === 'comerciante') {
          // Compra barato, vende caro: lucro conforme os preços do mercado
          p.riqueza += 4 + Math.floor(this.rng() * 6) +
            Math.round(this.comunidades.precos.comida);
        } else if (p.profissao === 'marinheiro') {
          p.comida = Math.min(6, p.comida + 2);
          p.riqueza += 3 + Math.floor(this.rng() * 5);
        } else if (p.profissao === 'operario') {
          p.riqueza += 4 + Math.floor(this.rng() * 5);
          p.pedra += 1 + (this.rng() < 0.5 ? 1 : 0);
        } else if (p.profissao === 'cientista') {
          p.inteligencia = clamp(p.inteligencia + 0.7, 0, 100);
          p.riqueza += 3 + Math.floor(this.rng() * 4);
          const comunidade = this.comunidades.porId(p.comunidadeId);
          if (comunidade) comunidade.conhecimento += 0.30; // pesquisa acelera a era
        }
        // Depósitos do deus entram no trabalho conforme a profissão.
        if (p.profissao === 'coletor' || p.profissao === 'pescador' || p.profissao === 'fazendeiro') this.coletarRecursoPerto(p, ['comida']);
        else if (p.profissao === 'lenhador') this.coletarRecursoPerto(p, ['madeira']);
        else if (p.profissao === 'ferreiro' || p.profissao === 'cientista') this.coletarRecursoPerto(p, ['ferro', 'uranio', 'petroleo', 'pedra']);
        else this.coletarRecursoPerto(p, ['pedra', 'ferro', 'madeira', 'petroleo', 'uranio']);
        // Divide comida com parceiro/filhos famintos por perto (gentileza)
        if (p.comida > 1 && p.personalidade.gentil > 0.35) {
          const familia = this.vizinhos(p.x, p.z, 90).pessoas.find((o) =>
            o.id !== p.id && o.necessidades.fome < 38 && o.comida === 0 &&
            (o.id === p.parceiroId || o.paiId === p.id || o.maeId === p.id));
          if (familia) { p.comida--; familia.comida++; }
        }
        break;
      }
      case 'socializar': {
        const outro = this.pessoaPorId(p.alvoId);
        n.amizade = clamp(n.amizade + 48, 0, 100);
        if (outro) {
          outro.necessidades.amizade = clamp(outro.necessidades.amizade + 30, 0, 100);
          p.relacoes[outro.id] = clamp((p.relacoes[outro.id] ?? 0) + 7 + p.personalidade.gentil * 6, -100, 100);
          outro.relacoes[p.id] = clamp((outro.relacoes[p.id] ?? 0) + 7 + outro.personalidade.gentil * 6, -100, 100);
          // Ensinar/aprender: quem sabe mais ensina quem sabe menos
          if (outro.habilidade > p.habilidade + 8) {
            const ganho = (outro.habilidade - p.habilidade) * 0.07 * (0.5 + p.personalidade.curioso);
            p.habilidade = clamp(p.habilidade + ganho, 0, 100);
            p.inteligencia = clamp(p.inteligencia + ganho * 0.25, 0, 100);
            if (this.rng() < 0.3) this.lembrar(p, `${outro.nome} me ensinou coisas novas 📚`);
          } else if (p.habilidade > outro.habilidade + 8 && p.personalidade.gentil > 0.4) {
            const ganho = (p.habilidade - outro.habilidade) * 0.07 * (0.5 + outro.personalidade.curioso);
            outro.habilidade = clamp(outro.habilidade + ganho, 0, 100);
            if (this.rng() < 0.25) this.lembrar(p, `Ensinei ${outro.nome} hoje 📚`);
          }
        }
        break;
      }
      case 'cortejar': {
        const outro = this.pessoaPorId(p.alvoId);
        if (outro && outro.parceiroId === 0 && p.parceiroId === 0) {
          const chance = 0.55 + ((p.relacoes[outro.id] ?? 0) / 220) + p.personalidade.sociavel * 0.15;
          if (this.rng() < chance) {
            p.parceiroId = outro.id; outro.parceiroId = p.id;
            const sobrenome = (p.sexo === 'M' ? p : outro).sobrenome;
            p.sobrenome = sobrenome; outro.sobrenome = sobrenome;
            const comCasa = p.casaId ? p : outro.casaId ? outro : p;
            p.larX = comCasa.larX; p.larZ = comCasa.larZ;
            outro.larX = comCasa.larX; outro.larZ = comCasa.larZ;
            if (comCasa.casaId) { p.casaId = comCasa.casaId; outro.casaId = comCasa.casaId; }
            p.relacoes[outro.id] = 75; outro.relacoes[p.id] = 75;
            n.amizade = clamp(n.amizade + 40, 0, 100);
            outro.necessidades.amizade = clamp(outro.necessidades.amizade + 40, 0, 100);
            this.lembrar(p, `Casei com ${outro.nome} 💍`);
            this.lembrar(outro, `Casei com ${p.nome} 💍`);
          } else {
            p.relacoes[outro.id] = clamp((p.relacoes[outro.id] ?? 0) + 8, -100, 100);
            if (this.rng() < 0.4) this.lembrar(p, `${outro.nome} ainda não quer casar comigo 💔`);
          }
        }
        break;
      }
      case 'reproduzir': {
        const parceiro = this.pessoaPorId(p.alvoId);
        if (parceiro && dist2(p.x, p.z, parceiro.x, parceiro.z) < 72 * 72) {
          const mae = p.sexo === 'F' ? p : parceiro;
          const pai = p.sexo === 'M' ? p : parceiro;
          if (mae.gestacao === 0 && mae.idade <= 44 && this.rng() < (this.agora < mae.fertilidadeAte ? 0.97 : 0.78)) {
            mae.gestacao = 0.75; // ~9 meses no relógio de anos
            mae.paiDoBebeId = pai.id;
            this.lembrar(mae, 'Estou esperando um bebê! 🤰');
            this.lembrar(pai, `${mae.nome} está esperando nosso bebê! 🤰`);
          }
          n.amizade = clamp(n.amizade + 25, 0, 100);
        }
        break;
      }
      case 'construir': {
        if (p.casaId === 0 && p.madeira >= 3) {
          p.madeira -= 3;
          this.criarCasa(p.larX, p.larZ, p);
          p.habilidade = clamp(p.habilidade + 3, 0, 100);
          this.lembrar(p, 'Construí nossa casa! 🏠');
          const parceiro = this.pessoaPorId(p.parceiroId);
          if (parceiro) this.lembrar(parceiro, `${p.nome} construiu nossa casa! 🏠`);
        }
        break;
      }
      case 'brincar': {
        n.amizade = clamp(n.amizade + 42, 0, 100);
        p.inteligencia = clamp(p.inteligencia + 0.25 + p.personalidade.curioso * 0.4, 0, 100);
        p.habilidade = clamp(p.habilidade + 0.5, 0, 100);
        const amigo = this.pessoaPorId(p.alvoId);
        if (amigo) p.relacoes[amigo.id] = clamp((p.relacoes[amigo.id] ?? 0) + 8, -100, 100);
        break;
      }
      case 'migrar':
        this.comunidades.aoChegarMigrante(this, p);
        break;
      case 'passear':
        n.amizade = clamp(n.amizade + 8, 0, 100);
        n.seguranca = clamp(n.seguranca + 10, 0, 100);
        break;
      case 'voltar':
        n.seguranca = clamp(n.seguranca + 22, 0, 100);
        break;
      default:
        break;
    }
    p.acao = 'parado';
    p.alvoId = 0;
    p.proxDecisao = this.agora + 0.004 + this.rng() * 0.012;
  }

  // ----------------------------------------------------------
  // Atualização principal (dt em dias de mundo)
  // ----------------------------------------------------------
  atualizar(dtDias: number, hora: number) {
    if (dtDias <= 0) { this.hora = hora; return; }
    this.hora = hora;
    this.reconstruirGrade();
    // Subpassos para a simulação não "pular" em velocidade 20x
    let restante = Math.min(dtDias, 0.25);
    while (restante > 0) {
      const dt = Math.min(restante, 0.012);
      restante -= dt;
      this.agora += dt;
      for (const p of [...this.pessoas]) this.atualizarPessoa(p, dt);
      for (const a of [...this.animais]) this.atualizarAnimal(a, dt);
      // Religião: profetas, conversão, rituais, templos, cismas, ateus.
      // A energia da fé fica acumulada para os Poderes consumirem.
      this.energiaDaFe += this.religiao.atualizar(this, dt);
      // Comunidades: migração, governos, eras, economia, radiação.
      this.comunidades.atualizar(this, dt);
      // Política: relações, alianças, guerras, golpes.
      this.politica.atualizar(this, dt);
    }
  }

  private atualizarPessoa(p: Pessoa, dt: number) {
    if (!this.mapaPessoas.has(p.id)) return; // morreu neste passo
    const n = p.necessidades;
    p.idade += dt;
    if (p.objetivo && this.agora >= p.objetivo.expiraEm) {
      this.lembrar(p, `Meu objetivo de ${p.objetivo.descricao} ficou para trás…`);
      p.objetivo = null;
    }

    // --- Necessidades decaem com o tempo
    const trabalhando = p.acao === 'trabalhar' && p.fase === 'fazendo';
    n.fome = clamp(n.fome - (p.idade < 14 ? 47 : 59) * (trabalhando ? 1.18 : 1) * dt, 0, 100);
    if (p.acao === 'dormir' && p.fase === 'fazendo') {
      n.sono = clamp(n.sono + 255 * dt, 0, 100);
    } else {
      n.sono = clamp(n.sono - 55 * dt, 0, 100);
    }
    n.amizade = clamp(n.amizade - (9 + 23 * p.personalidade.sociavel) * dt, 0, 100);

    // Segurança: perigo (lobo), noite longe de casa e solidão derrubam
    const noite = this.hora >= 21.5 || this.hora < 5;
    const longeLar = Math.sqrt(dist2(p.x, p.z, p.larX, p.larZ)) > 190;
    let alvoSeguranca = 92 - p.perigo * 85 - (noite && longeLar ? 26 : 0);
    if (p.casaId !== 0 && !longeLar) alvoSeguranca = Math.max(alvoSeguranca, 88 - p.perigo * 70);
    n.seguranca = clamp(n.seguranca + (alvoSeguranca - n.seguranca) * Math.min(1, dt * 2.6), 0, 100);
    p.perigo = Math.max(0, p.perigo - dt * 1.4);

    // --- Saúde
    if (n.fome <= 0) p.saude -= 27 * dt;
    if (n.sono <= 0) p.saude -= 7 * dt;
    if (!p.emBarco && this.solo.alturaEm(p.x, p.z) < 0.4) p.saude -= 9 * dt; // nadando cansa — e pode afogar
    if (n.fome > 35 && n.sono > 25) {
      const teto = 100 - Math.max(0, p.idade - 60) * 0.75;
      p.saude = Math.min(teto, p.saude + 5.5 * dt);
    }
    p.saude = clamp(p.saude, 0, 100);

    // --- Doença (praga): drena saúde e contagia quem está perto
    if (p.doenca > 0) {
      p.doenca = Math.max(0, p.doenca - dt);
      p.saude = clamp(p.saude - 13 * dt, 0, 100);
      n.seguranca = clamp(n.seguranca - 18 * dt, 0, 100);
      if (this.rng() < dt * 1.8) {
        const vizinho = this.vizinhos(p.x, p.z, 34).pessoas
          .find((o) => o.id !== p.id && o.doenca <= 0);
        if (vizinho) {
          vizinho.doenca = 2.5 + this.rng() * 2.5;
          this.lembrar(vizinho, 'Peguei a doença que está se espalhando… 🦠');
        }
      }
      if (p.doenca === 0 && p.saude > 0) this.lembrar(p, 'Sobrevivi à doença 💚');
    }

    // --- Gravidez e nascimento
    if (p.gestacao > 0) {
      p.gestacao -= dt;
      if (p.gestacao <= 0) this.nascerBebe(p);
    }

    // --- Morte (velhice ou saúde zerada)
    let morreu = p.saude <= 0 || p.idade >= 116;
    if (!morreu && p.idade > 62) {
      const chanceDia = Math.pow((p.idade - 62) / 42, 2) * 0.075 * (p.saude < 45 ? 2.2 : 1);
      if (this.rng() < chanceDia * dt) morreu = true;
    }
    if (morreu) { this.morrerPessoa(p); return; }

    // --- Decisão (escalonada: nem todo mundo decide no mesmo quadro)
    if (this.agora >= p.proxDecisao) {
      const longeDaCamera = dist2(p.x, p.z, this.focoCamera.x, this.focoCamera.z) > 420 * 420;
      const fatorLOD = (longeDaCamera ? 2.6 : 1) *
        (this.pessoas.length > 420 ? 1.7 : this.pessoas.length > 260 ? 1.3 : 1);
      p.proxDecisao = this.agora + (0.02 + this.rng() * 0.018) * fatorLOD;
      const emergencia = p.acao !== 'fugir' &&
        this.vizinhos(p.x, p.z, 62).animais.some((a) => a.especie === 'lobo');
      if ((p.acao === 'parado' || emergencia ||
        (n.fome < 14 && p.acao !== 'comer' && p.acao !== 'fugir')) &&
        p.acao !== 'migrar' && p.acao !== 'guerreiro') {
        this.decidirPessoa(p);
      }
    }

    // --- Movimento e progresso da ação
    if (p.acao === 'parado') { p.andando = false; return; }
    if (p.fase === 'indo') {
      // Alvo é uma pessoa? Acompanha onde ela está (recalcula se longe)
      if (p.alvoId) {
        const alvo = this.pessoaPorId(p.alvoId);
        if (alvo) {
          const mudouMuito = dist2(p.alvoX, p.alvoZ, alvo.x, alvo.z) > 70 * 70;
          p.alvoX = alvo.x; p.alvoZ = alvo.z;
          if (mudouMuito && p.rota.length <= 1) {
            const acao = p.acao, tempo = p.tempoAcao;
            this.irPara(p, acao, alvo.x, alvo.z, tempo, p.alvoId);
          } else if (p.rota.length === 1) {
            p.rota[0] = { x: alvo.x, z: alvo.z, barco: p.rota[0].barco };
          }
        }
      }
      p.tempoIndo += dt;
      // Travou na margem/canto? Sobrevivência executa aqui mesmo;
      // outras ações pulam o ponto ou desistem (nunca loop eterno).
      if (dist2(p.x, p.z, p.travadoX ?? p.x, p.travadoZ ?? p.z) > 30) {
        p.travadoX = p.x; p.travadoZ = p.z; p.travadoTempo = 0;
      } else {
        p.travadoTempo = (p.travadoTempo ?? 0) + dt;
        if (p.travadoTempo > 0.09 && p.tempoIndo > 0.09) {
          p.travadoTempo = 0;
          if (p.acao === 'comer' || p.acao === 'dormir') {
            p.rota = []; p.alvoX = p.x; p.alvoZ = p.z;
            p.fase = 'fazendo'; p.andando = false; p.emBarco = false;
            return;
          }
          if (p.rota.length > 1) p.rota.shift();
          else if (p.acao !== 'migrar' && p.acao !== 'guerreiro') {
            p.acao = 'parado'; p.rota = []; p.emBarco = false;
            p.proxDecisao = this.agora;
            return;
          }
        }
      }
      const chegou = p.rota.length
        ? this.seguirRota(p, dt)
        : this.mover(p, p.alvoX, p.alvoZ, this.velocidadePessoa(p), dt, { barco: p.emBarco });
      if (chegou) { p.fase = 'fazendo'; p.andando = false; p.emBarco = false; }
      else if (p.tempoIndo > (p.acao === 'migrar' || p.acao === 'guerreiro' ? 3.2 : 0.55)) {
        // Cansou de andar: migrante só funda se chegou PERTO do destino;
        // longe (ex.: sem barco p/ atravessar), desiste e volta p/ casa.
        if (p.acao === 'migrar') this.comunidades.aoChegarMigrante(this, p);
        p.acao = 'parado'; p.emBarco = false; p.rota = []; p.proxDecisao = this.agora;
      }
      return;
    }
    // fazendo
    p.andando = false;
    if (p.acao === 'dormir') {
      const manha = this.hora >= 6.3 && this.hora < 20;
      if (n.sono >= 97 || (manha && n.sono > 58)) this.concluirAcao(p);
      return;
    }
    if (p.acao === 'fugir') {
      const lobo = this.animalPorId(p.alvoId);
      const longe = !lobo || dist2(p.x, p.z, lobo.x, lobo.z) > 105 * 105;
      if (longe) { n.seguranca = clamp(n.seguranca + 18, 0, 100); this.concluirAcao(p); }
      else {
        // Continua correndo para longe do lobo
        const dx = p.x - lobo.x, dz = p.z - lobo.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        const fuga = this.terraPerto(p.x + (dx / d) * 120, p.z + (dz / d) * 120, 180);
        if (fuga) { p.alvoX = fuga.x; p.alvoZ = fuga.z; p.fase = 'indo'; p.tempoIndo = 0; }
        else this.concluirAcao(p);
      }
      return;
    }
    p.tempoAcao -= dt;
    if (p.tempoAcao <= 0) this.concluirAcao(p);
  }

  private nascerBebe(mae: Pessoa) {
    const pai = this.pessoaPorId(mae.paiDoBebeId);
    mae.ultimoFilhoEm = this.agora;
    if (pai) pai.ultimoFilhoEm = this.agora;
    if (this.pessoas.length >= this.limitePessoas + 40) return; // fundo cresce no lugar
    const bebe = criarPessoa(this.proximoId++, mae.x + (this.rng() - 0.5) * 6,
      mae.z + (this.rng() - 0.5) * 6, this.agora, this.rng, {
        idade: 0,
        sobrenome: mae.sobrenome,
        personalidade: pai
          ? herdarPersonalidade(pai.personalidade, mae.personalidade, this.rng)
          : { ...mae.personalidade },
        inteligencia: clamp(((pai?.inteligencia ?? mae.inteligencia) + mae.inteligencia) / 2 +
          (this.rng() - 0.5) * 16, 5, 100),
        fe: clamp(((pai?.fe ?? mae.fe) + mae.fe) / 2 + (this.rng() - 0.5) * 20, 0, 100),
        paiId: pai?.id ?? 0,
        maeId: mae.id,
      });
    bebe.larX = mae.larX; bebe.larZ = mae.larZ;
    bebe.casaId = mae.casaId;
    // Filho herda a religião dos pais (Etapa 5); filho de ateus tende a ateu.
    bebe.comunidadeId = mae.comunidadeId || pai?.comunidadeId || 0;
    bebe.religiaoId = mae.religiaoId || pai?.religiaoId || 0;
    bebe.ateu = bebe.religiaoId === 0 && mae.ateu && (pai?.ateu ?? true);
    bebe.comida = 0;
    bebe.necessidades = { fome: 92, sono: 85, seguranca: 95, amizade: 90 };
    bebe.relacoes[mae.id] = 90;
    if (pai) bebe.relacoes[pai.id] = 90;
    this.pessoas.push(bebe);
    this.mapaPessoas.set(bebe.id, bebe);
    this.estatisticas.nascimentos++;
    this.efeitos.push({ x: bebe.x, z: bebe.z, tipo: 'nascimento' });
    this.lembrar(mae, `Nasceu ${bebe.nome}! 👶`);
    if (pai) this.lembrar(pai, `Nasceu ${bebe.nome}! 👶`);
  }

  private morrerPessoa(p: Pessoa) {
    this.mapaPessoas.delete(p.id);
    this.pessoas = this.pessoas.filter((o) => o.id !== p.id);
    this.estatisticas.mortes++;
    this.efeitos.push({ x: p.x, z: p.z, tipo: 'morte' });
    const parceiro = this.pessoaPorId(p.parceiroId);
    if (parceiro) {
      parceiro.parceiroId = 0;
      parceiro.necessidades.amizade = clamp(parceiro.necessidades.amizade - 45, 0, 100);
      this.lembrar(parceiro, `${p.nome}, meu amor, se foi… 🕊️`);
    }
    for (const o of this.pessoas) {
      if (o.paiId === p.id || o.maeId === p.id) {
        o.necessidades.amizade = clamp(o.necessidades.amizade - 30, 0, 100);
        this.lembrar(o, `${p.nome} se foi… 🕊️`);
      }
    }
    const casa = this.casas.find((c) => c.id === p.casaId);
    if (casa && casa.donoId === p.id) casa.donoId = parceiro ? parceiro.id : 0;
    // Se era líder/rei/prefeito, a comunidade resolve a sucessão
    this.comunidades.aoMorrerLider(this, p);
  }

  // ----------------------------------------------------------
  // Animais — também respeitam a água: rota por terra, rio raso
  // nadando devagar, mar fundo NUNCA (Etapa 8).
  // ----------------------------------------------------------
  private moverAnimal(a: Animal, velocidade: number, dt: number): boolean {
    if (!a.rota.length) {
      if (linhaCruzaAgua(this.solo, a.x, a.z, a.alvoX, a.alvoZ, this.pontes())) {
        const rota = rotaTerra(this.solo, a, { x: a.alvoX, z: a.alvoZ }, this.pontes());
        if (!rota) { a.acao = 'parado'; a.andando = false; return true; }
        a.rota = rota;
      } else {
        a.rota = [{ x: a.alvoX, z: a.alvoZ, barco: false }];
      }
    }
    while (a.rota.length) {
      const ponto = a.rota[0];
      if (this.mover(a, ponto.x, ponto.z, velocidade, dt, { nadarRaso: true })) {
        a.rota.shift();
        continue;
      }
      return false;
    }
    return true;
  }
  private atualizarAnimal(a: Animal, dt: number) {
    if (!this.mapaAnimais.has(a.id)) return;
    const info = INFO_ESPECIE[a.especie];
    a.idade += dt;
    a.fome = clamp(a.fome - (a.especie === 'coelho' ? 54 : 42) * dt, 0, 100);
    if (a.doenca > 0) { a.doenca = Math.max(0, a.doenca - dt); a.saude -= 16 * dt; }
    if (a.fome <= 0) a.saude -= 22 * dt;
    else a.saude = Math.min(100, a.saude + 4 * dt);
    if (a.gestacao > 0) {
      a.gestacao -= dt;
      if (a.gestacao <= 0) this.nascerAnimal(a);
    }
    let morreu = a.saude <= 0 || a.idade >= info.vidaMax + 6;
    if (!morreu && a.idade > info.vidaMax * 0.75) {
      if (this.rng() < Math.pow((a.idade - info.vidaMax * 0.75) / (info.vidaMax * 0.5), 2) * 0.12 * dt) {
        morreu = true;
      }
    }
    if (morreu) { this.morrerAnimal(a); return; }

    if (this.agora >= a.proxDecisao) {
      a.proxDecisao = this.agora + 0.02 + this.rng() * 0.02;
      this.decidirAnimal(a);
    }

    // Movimento conforme a ação
    const velocidade = info.velocidade * (a.acao === 'fugindo' && a.especie === 'coelho' ? 1.2 : 1) *
      (a.idade < 0.6 ? 0.55 : 1) *
      (this.solo.alturaEm(a.x, a.z) < 0.4 ? 0.34 : 1); // nadando rio raso: devagar
    if (a.acao === 'cacando') {
      a.tempoAcao -= dt;
      if (a.tempoAcao <= 0) {
        // Cansou da perseguição: descansa antes de tentar de novo
        a.acao = 'parado'; a.andando = false;
        a.proxDecisao = this.agora + 0.22 + this.rng() * 0.15;
        return;
      }
      const presa = this.animalPorId(a.alvoId);
      const pessoaAlvo = presa ? undefined : this.pessoaPorId(a.alvoId);
      const alvo = presa ?? pessoaAlvo;
      if (!alvo) { a.acao = 'parado'; return; }
      const d = Math.sqrt(dist2(a.x, a.z, alvo.x, alvo.z));
      if (presa && d < 7) {
        this.morrerAnimal(presa);
        a.fome = clamp(a.fome + 85, 0, 100);
        a.proxDecisao = this.agora + 0.3; // digerindo a refeição
        a.acao = 'parado';
        a.andando = false;
        return;
      }
      if (pessoaAlvo && d < 7) {
        // Lobo faminto morde e foge (raro: só com muita fome)
        pessoaAlvo.saude = clamp(pessoaAlvo.saude - 10, 1, 100);
        pessoaAlvo.necessidades.seguranca = 4;
        this.lembrar(pessoaAlvo, 'Um lobo me atacou! 🐺😱');
        a.fome = clamp(a.fome + 38, 0, 100);
        a.acao = 'fugindo';
        a.alvoX = a.x + (a.x - pessoaAlvo.x) * 2;
        a.alvoZ = a.z + (a.z - pessoaAlvo.z) * 2;
        return;
      }
      // Presa do outro lado do mar? Lobo não atravessa nadando.
      if (linhaCruzaAgua(this.solo, a.x, a.z, alvo.x, alvo.z, this.pontes()) &&
        !rotaTerra(this.solo, a, alvo, this.pontes())) {
        a.acao = 'parado'; a.andando = false; a.rota = [];
        return;
      }
      a.alvoX = alvo.x; a.alvoZ = alvo.z;
      // Perseguição direta quando não há água no caminho (presa se
      // move!); com água, segue a rota terrestre até a margem.
      if (!linhaCruzaAgua(this.solo, a.x, a.z, alvo.x, alvo.z, this.pontes())) {
        a.rota = [{ x: alvo.x, z: alvo.z, barco: false }];
      } else if (a.rota.length &&
        dist2(a.rota[a.rota.length - 1].x, a.rota[a.rota.length - 1].z, alvo.x, alvo.z) > 120 * 120) {
        a.rota = [];
      }
      this.moverAnimal(a, velocidade, dt);
      return;
    }
    if (a.acao === 'fugindo' || a.acao === 'passear' || a.acao === 'pastar') {
      const chegou = this.moverAnimal(a, velocidade, dt);
      if (a.acao === 'pastar' && chegou) {
        a.tempoAcao -= dt;
        a.fome = clamp(a.fome + 1000 * dt, 0, 100);
        if (a.tempoAcao <= 0 || a.fome >= 96) a.acao = 'parado';
      } else if (chegou) {
        a.acao = 'parado';
      }
      return;
    }
    a.andando = false;
  }

  private decidirAnimal(a: Animal) {
    const perto = this.vizinhos(a.x, a.z, 300); // alcance p/ achar parceiro
    if (a.especie === 'coelho') {
      const lobo = perto.animais
        .filter((o) => o.especie === 'lobo')
        .sort((x, y) => dist2(a.x, a.z, x.x, x.z) - dist2(a.x, a.z, y.x, y.z))[0];
      if (lobo && dist2(a.x, a.z, lobo.x, lobo.z) < 128 * 128) {
        const dx = a.x - lobo.x, dz = a.z - lobo.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        const fuga = this.terraPerto(a.x + (dx / d) * 150, a.z + (dz / d) * 150, 220);
        if (fuga) { a.acao = 'fugindo'; a.alvoX = fuga.x; a.alvoZ = fuga.z; }
        return;
      }
      // Reproduzir: adulto, alimentado, parceiro perto, população sob controle
      if (a.sexo === 'F' && a.idade > 0.8 && a.idade < 7.5 && a.fome > 55 && a.gestacao === 0 &&
        this.agora - a.ultimoFilhoEm > (this.agora < a.fertilidadeAte ? 0.45 : 1.4) && this.totalCoelhos < LIMITE_COELHOS &&
        perto.animais.some((o) => o.especie === 'coelho' && o.sexo === 'M' && o.idade > 0.8) &&
        this.rng() < (this.agora < a.fertilidadeAte ? 0.55 : 0.18) * Math.max(0.02, 1 - this.totalCoelhos / 70)) {
        a.gestacao = INFO_ESPECIE.coelho.gestacaoDias;
        a.ultimoFilhoEm = this.agora;
      }
      if (a.fome < 62) {
        const ponto = this.procurarBioma(a.x, a.z, ['floresta', 'praia'], 330);
        if (ponto) {
          a.acao = 'pastar'; a.alvoX = ponto.x; a.alvoZ = ponto.z; a.tempoAcao = 0.055;
          return;
        }
      }
      if (this.rng() < 0.6) {
        const ponto = this.terraPerto(a.x + (this.rng() - 0.5) * 200, a.z + (this.rng() - 0.5) * 200, 160);
        if (ponto) { a.acao = 'passear'; a.alvoX = ponto.x; a.alvoZ = ponto.z; }
      } else a.acao = 'parado';
      return;
    }
    // Lobo (já caçando? continua a perseguição sem resetar o cansaço)
    if (a.acao === 'cacando' && (this.animalPorId(a.alvoId) || this.pessoaPorId(a.alvoId))) return;
    if (a.fome < 58) {
      // Caça o coelho mais próximo (varredura simples; lobos são poucos)
      let presa: Animal | undefined;
      let melhorD = 390 * 390;
      for (const o of this.animais) {
        if (o.especie !== 'coelho') continue;
        if (a.fome > 25 && this.vizinhos(o.x, o.z, 68).pessoas.length > 0) continue;
        const d = dist2(a.x, a.z, o.x, o.z);
        if (d < melhorD) { melhorD = d; presa = o; }
      }
      if (presa) { a.acao = 'cacando'; a.alvoId = presa.id; a.tempoAcao = 0.15; return; }
      if (a.fome < 16) {
        // Sem coelho e morrendo de fome: pode ameaçar uma pessoa sozinha
        const pessoa = this.vizinhos(a.x, a.z, 320).pessoas
          .filter((p) => p.idade >= 14 &&
            this.vizinhos(p.x, p.z, 78).pessoas.every((o) => o.id === p.id))
          .sort((x, y) => dist2(a.x, a.z, x.x, x.z) - dist2(a.x, a.z, y.x, y.z))[0];
        if (pessoa) { a.acao = 'cacando'; a.alvoId = pessoa.id; return; }
      }
    }
    if (a.sexo === 'F' && a.idade > 1.6 && a.idade < 11 && a.fome > 62 && a.gestacao === 0 &&
      this.agora - a.ultimoFilhoEm > (this.agora < a.fertilidadeAte ? 1.1 : 3.2) && this.totalLobos < LIMITE_LOBOS &&
      perto.animais.some((o) => o.especie === 'lobo' && o.sexo === 'M' && o.idade > 1.6) &&
      this.rng() < 0.12) {
      a.gestacao = INFO_ESPECIE.lobo.gestacaoDias;
      a.ultimoFilhoEm = this.agora;
    }
    if (this.rng() < 0.7) {
      const ponto = this.terraPerto(a.x + (this.rng() - 0.5) * 420, a.z + (this.rng() - 0.5) * 420, 240);
      if (ponto) { a.acao = 'passear'; a.alvoX = ponto.x; a.alvoZ = ponto.z; }
    } else a.acao = 'parado';
  }

  private nascerAnimal(mae: Animal) {
    const limite = mae.especie === 'coelho' ? LIMITE_COELHOS : LIMITE_LOBOS;
    const total = mae.especie === 'coelho' ? this.totalCoelhos : this.totalLobos;
    if (total >= limite) return;
    const filhotes = mae.especie === 'coelho' ? 2 + Math.floor(this.rng() * 3) : 1 + Math.floor(this.rng() * 3);
    mae.ultimoFilhoEm = this.agora;
    for (let i = 0; i < filhotes; i++) {
      if ((mae.especie === 'coelho' ? this.totalCoelhos : this.totalLobos) >= limite) break;
      const filhote = criarAnimal(this.proximoId++, mae.especie,
        mae.x + (this.rng() - 0.5) * 8, mae.z + (this.rng() - 0.5) * 8,
        this.agora, this.rng, 0.05);
      filhote.fome = 85;
      this.animais.push(filhote);
      this.mapaAnimais.set(filhote.id, filhote);
      this.estatisticas.nascimentosAnimais++;
    }
    this.efeitos.push({ x: mae.x, z: mae.z, tipo: 'nascimento' });
  }

  private morrerAnimal(a: Animal) {
    if (!this.mapaAnimais.has(a.id)) return;
    this.mapaAnimais.delete(a.id);
    this.animais = this.animais.filter((o) => o.id !== a.id);
    this.estatisticas.mortesAnimais++;
    this.efeitos.push({ x: a.x, z: a.z, tipo: 'morte' });
  }

  // ----------------------------------------------------------
  // Salvar / carregar (JSON puro; save da etapa 1 não tem
  // "agentes" e continua carregando o terreno normalmente)
  // ----------------------------------------------------------
  serializar(): unknown {
    return {
      versao: 9,
      agora: this.agora,
      anoBase: this.anoBase,
      proximoId: this.proximoId,
      pessoas: this.pessoas,
      animais: this.animais,
      casas: this.casas,
      recursos: this.recursos,
      clima: this.clima,
      estatisticas: this.estatisticas,
      religiao: this.religiao.serializar(),
      comunidades: this.comunidades.serializar(),
      politica: this.politica.serializar(),
    };
  }

  restaurar(dados: unknown): boolean {
    try {
      const d = dados as {
        agora?: number; anoBase?: number; proximoId?: number;
        pessoas?: Pessoa[]; animais?: Animal[]; casas?: Casa[];
        recursos?: RecursoDepositado[]; clima?: ClimaSimulacao;
        estatisticas?: Estatisticas; religiao?: unknown; comunidades?: unknown; politica?: unknown;
      };
      if (!d || !Array.isArray(d.pessoas) || !Array.isArray(d.animais)) return false;
      this.limpar();
      this.agora = d.agora ?? 0;
      // Save antigo (sem anoBase): o ano que ele via era agora+1;
      // preserva essa numeração em vez de voltar um ano.
      this.anoBase = typeof d.anoBase === 'number' ? d.anoBase : 1;
      this.proximoId = d.proximoId ?? 1;
      this.pessoas = d.pessoas;
      this.animais = d.animais;
      this.casas = Array.isArray(d.casas) ? d.casas : [];
      this.recursos = Array.isArray(d.recursos) ? d.recursos : [];
      if (d.clima) this.clima = { chuva: d.clima.chuva ?? 0, vento: d.clima.vento ?? 0.25, inundacao: 0 };
      if (d.estatisticas) this.estatisticas = d.estatisticas;
      for (const p of this.pessoas) {
        // Saves antigos não têm os campos da Etapa 3.
        p.pedra ??= 0; p.ferro ??= 0; p.petroleo ??= 0; p.uranio ??= 0;
        p.doenca ??= 0; p.fertilidadeAte ??= -10; p.ultimoEventoDivino ??= -10;
        // Saves antigos não têm os campos da Etapa 4 (conversa).
        p.objetivo ??= null; p.relacaoDeus ??= 0; p.historicoConversa ??= [];
        // Saves antigos não têm os campos da Etapa 5 (religião).
        p.religiaoId ??= 0; p.ateu ??= false;
        // Saves antigos não têm os campos da Etapa 6 (comunidades).
        p.comunidadeId ??= 0; p.cargo ??= '';
        // Etapa 8: rota/barco/opinião de governo.
        p.rota ??= []; p.emBarco ??= false; p.aprovacaoGoverno ??= 55;
        this.mapaPessoas.set(p.id, p);
        p.proxDecisao = this.agora + this.rng() * 0.03;
        p.andando = false;
      }
      for (const a of this.animais) {
        a.doenca ??= 0; a.fertilidadeAte ??= -10; a.rota ??= [];
        this.mapaAnimais.set(a.id, a);
        a.proxDecisao = this.agora + this.rng() * 0.03;
        a.andando = false;
      }
      // Religiões/templos/história (save antigo: começa sem religião).
      if (d.religiao) this.religiao.restaurar(d.religiao);
      // Comunidades/governos/eras (save antigo: reconstrói das pessoas).
      if (d.comunidades) this.comunidades.restaurar(d.comunidades);
      else this.comunidades.reconstruirDePessoas(this);
      // Diplomacia/guerras (save antigo: começa sem relações).
      if (d.politica) this.politica.restaurar(d.politica);
      return true;
    } catch {
      return false;
    }
  }
}
