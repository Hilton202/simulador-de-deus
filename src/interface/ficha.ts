// ============================================================
// INTERFACE / FICHA — cartão da pessoa selecionada.
// Feedback do Hilton na Etapa 4: ao clicar no personagem tem
// que aparecer de cara quanto ela tem de inteligência, ouro e
// outros atributos — sem precisar expandir. Então a ficha tem
// uma parte ESSENCIAL sempre visível (atributos + necessidades)
// e uma parte EXTRA recolhível (personalidade, inventário,
// família, amigos, memórias). Botões de deus + 💬 Conversar.
// ============================================================
import { NOMES_PROFISSAO, descreverPersonalidade, type Pessoa } from '../agentes/pessoa';
import type { Simulacao } from '../agentes/simulacao';

/** Atributos que a ficha mostra de cara, sem expandir (feedback Etapa 4). */
export const ATRIBUTOS_ESSENCIAIS_FICHA = [
  'inteligencia', 'ouro', 'fe', 'saude', 'habilidade',
  'objetivo', 'religiao', 'comunidade', 'necessidades',
] as const;

export type AcaoFicha = 'inteligencia' | 'ouro' | 'curar' | 'seguir' | 'conversar' | 'fechar';

const ROTULO_ACAO: Record<string, string> = {
  parado: 'descansando', comer: 'comendo 🍎', dormir: 'dormindo 💤',
  trabalhar: 'trabalhando 🪓', socializar: 'conversando 💬', cortejar: 'cortejando ❤️',
  reproduzir: 'com o amor ❤️', construir: 'construindo a casa 🔨', fugir: 'fugindo! 😱',
  passear: 'passeando 🌿', seguir: 'seguindo a família', brincar: 'brincando 🎈',
  voltar: 'voltando para casa 🏠', migrar: 'migrando para fundar vila 🧭',
  guerreiro: 'lutando na guerra ⚔️', protestar: 'protestando 😡',
};

function barra(rotulo: string, valor: number, cor: string): string {
  const v = Math.max(0, Math.min(100, Math.round(valor)));
  return `<div class="ficha-linha"><span>${rotulo}</span>
    <div class="ficha-barra"><div style="width:${v}%;background:${cor}"></div></div>
    <b>${v}</b></div>`;
}

export class FichaPessoa {
  private el: HTMLElement;
  seguindo = false;
  /** Só a parte EXTRA nasce recolhida; os atributos aparecem de cara. */
  private recolhida = true;

  constructor(private aoClicar: (acao: AcaoFicha) => void) {
    this.el = document.getElementById('ficha')!;
    this.el.addEventListener('click', (e) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest('[data-recolher]')) {
        this.recolhida = !this.recolhida;
        this.el.classList.toggle('recolhida', this.recolhida);
        const botao = this.el.querySelector('[data-recolher]');
        if (botao) botao.textContent = this.recolhida ? '▴' : '▾';
        return;
      }
      const botao = alvo.closest<HTMLButtonElement>('[data-ficha]');
      if (botao) this.aoClicar(botao.dataset.ficha as AcaoFicha);
    });
  }

  fechar() {
    this.el.classList.remove('visivel');
    this.seguindo = false;
  }

  get visivel(): boolean { return this.el.classList.contains('visivel'); }

  atualizar(p: Pessoa, sim: Simulacao) {
    const parceiro = sim.pessoaPorId(p.parceiroId);
    const pai = sim.pessoaPorId(p.paiId);
    const mae = sim.pessoaPorId(p.maeId);
    const filhos = sim.pessoas.filter((o) => o.paiId === p.id || o.maeId === p.id);
    const amigos = Object.entries(p.relacoes)
      .map(([id, valor]) => ({ pessoa: sim.pessoaPorId(Number(id)), valor }))
      .filter((r) => r.pessoa && r.pessoa.id !== p.parceiroId)
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 3);
    const n = p.necessidades;
    const idadeTexto = p.idade < 1
      ? `${Math.max(1, Math.floor(p.idade * 12))} meses`
      : `${Math.floor(p.idade)} anos`;
    const familia: string[] = [];
    if (parceiro) familia.push(`💍 ${parceiro.nome}`);
    if (mae) familia.push(`mãe: ${mae.nome}`);
    if (pai) familia.push(`pai: ${pai.nome}`);
    if (filhos.length) familia.push(`filhos: ${filhos.map((f) => f.nome).join(', ')}`);
    const memoria = p.memoria.slice(-3).reverse()
      .map((m) => `<div class="ficha-memoria">${m}</div>`).join('');
    const comunidade = sim.comunidades.porId(p.comunidadeId);
    const comunidadeTexto = comunidade
      ? `${sim.comunidades.rotuloNivel(comunidade)} ${comunidade.nome}` +
        `${p.cargo ? ` · 👑 ${p.cargo}` : ''}`
      : 'sem comunidade';
    const religiao = sim.religiao.porId(p.religiaoId);
    const religiaoTexto = p.ateu
      ? '🧠 Ateu'
      : religiao
        ? `${religiao.simbolo} ${religiao.nome}${sim.religiao.ehProfeta(p.id) ? ' (profeta!)' : ''}`
        : 'sem religião';

    this.el.innerHTML = `
      <button class="ficha-recolher" data-recolher title="Ver mais / recolher">${this.recolhida ? '▴' : '▾'}</button>
      <button class="ficha-fechar" data-ficha="fechar" title="Fechar">✕</button>
      <h2>${p.sexo === 'F' ? '👩' : '👨'} ${p.nome} ${p.sobrenome}</h2>
      <div class="ficha-sub">${idadeTexto} · ${p.idade < 14 ? 'Criança' : NOMES_PROFISSAO[p.profissao]}
        · agora: <b>${ROTULO_ACAO[p.acao] ?? p.acao}</b>${p.gestacao > 0 ? ' · 🤰 grávida' : ''}${p.doenca > 0 ? ' · 🦠 doente' : ''}</div>
      <div class="ficha-essencial">
        <div class="ficha-grade ficha-atributos">
          <span>🧠 Inteligência <b>${Math.round(p.inteligencia)}</b></span>
          <span>🪙 Ouro <b>${Math.floor(p.riqueza)}</b></span>
          <span>🙏 Fé <b>${Math.round(p.fe)}</b></span>
          <span>💚 Saúde <b>${Math.round(p.saude)}</b></span>
          <span>🛠️ Habilidade <b>${Math.round(p.habilidade)}</b></span>
          <span>🍞 Comida <b>${p.comida}</b></span>
        </div>
        <div class="ficha-sub">🏘️ Comunidade: <b>${comunidadeTexto}</b></div>
        <div class="ficha-sub">⛪ Religião: <b>${religiaoTexto}</b></div>
        ${p.objetivo ? `<div class="ficha-sub">🎯 Objetivo: <b>${p.objetivo.descricao}</b></div>` : ''}
        ${barra('🍎 Fome', n.fome, '#e08a1e')}
        ${barra('💤 Sono', n.sono, '#5b7fc2')}
        ${barra('🛡️ Segurança', n.seguranca, '#3f9e4d')}
        ${barra('💬 Amizade', n.amizade, '#d96a9e')}
      </div>
      <div class="ficha-extra">
        <div class="ficha-sub">Personalidade: <b>${descreverPersonalidade(p)}</b></div>
        <div class="ficha-grade">
          <span>🪵 Madeira <b>${p.madeira}</b></span>
          <span>🪨 Pedra <b>${p.pedra}</b></span>
          <span>⛓️ Ferro <b>${p.ferro}</b></span>
          <span>🛢️ Petróleo <b>${p.petroleo}</b></span>
          <span>☢️ Urânio <b>${p.uranio}</b></span>
          <span>🏠 Casa <b>${p.casaId ? 'sim' : 'não'}</b></span>
        </div>
        ${familia.length ? `<div class="ficha-sub">${familia.join(' · ')}</div>` : ''}
        ${amigos.length ? `<div class="ficha-sub">Amigos: ${amigos.map((a) => `${a.pessoa!.nome} (${Math.round(a.valor)})`).join(', ')}</div>` : ''}
        ${memoria ? `<div class="ficha-memorias">${memoria}</div>` : ''}
      </div>
      <div class="ficha-botoes">
        <button data-ficha="inteligencia">🧠 +Inteligência</button>
        <button data-ficha="ouro">🪙 Dar ouro</button>
        <button data-ficha="curar">💚 Curar</button>
        <button data-ficha="seguir" class="${this.seguindo ? 'ativo' : ''}">🎥 ${this.seguindo ? 'Seguindo' : 'Seguir'}</button>
        <button data-ficha="conversar">💬 Conversar</button>
      </div>`;
    this.el.classList.toggle('recolhida', this.recolhida);
    this.el.classList.add('visivel');
  }
}
