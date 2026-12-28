// ============================================================
// INTERFACE / PAINEL DO MUNDO — Etapas 5 e 6.
// Lista recolhível com três abas: 🏘️ Comunidades (nome, nível/
// governo, líder, população, religião, tesouro, felicidade,
// era e botão "ver no mapa"), 🙏 Religiões e 📖 Livro de
// história. Abre pela gaveta 🌍 Mundo; fechado, não cobre nada.
// ============================================================
import type { Simulacao } from '../agentes/simulacao';
import { dogmaPorId } from '../religiao/religiao';
import { ERAS, INFO_CONSTRUCAO } from '../comunidades/comunidades';

export type AbaPainel = 'comunidades' | 'religioes' | 'historia';

export class PainelReligioes {
  private el: HTMLElement;
  private conteudoEl: HTMLElement;
  private aba: AbaPainel = 'comunidades';
  private ultimaSim: Simulacao | null = null;

  constructor(
    private aoVerNoMapa: (x: number, z: number) => void = () => {},
    private aoAcaoPolitica: (comunidadeId: number, acao: 'paz' | 'guerra') => void = () => {},
  ) {
    this.el = document.getElementById('religioes')!;
    this.el.innerHTML = `
      <div class="chat-cabecalho">
        <span id="religioes-titulo">🏘️ Comunidades</span>
        <span class="chat-acoes">
          <button id="religioes-fechar" aria-label="Fechar painel">✕</button>
        </span>
      </div>
      <div class="chat-categorias">
        <button class="chat-categoria ativa" data-aba-painel="comunidades">🏘️ Comunidades</button>
        <button class="chat-categoria" data-aba-painel="religioes">🙏 Religiões</button>
        <button class="chat-categoria" data-aba-painel="historia">📖 História</button>
      </div>
      <div id="religioes-conteudo"></div>`;
    this.conteudoEl = this.el.querySelector('#religioes-conteudo')!;
    this.el.querySelector('#religioes-fechar')!
      .addEventListener('click', () => this.fechar());
    this.el.querySelectorAll<HTMLButtonElement>('[data-aba-painel]').forEach((b) => {
      b.addEventListener('click', () => {
        this.aba = b.dataset.abaPainel as AbaPainel;
        this.el.querySelectorAll('[data-aba-painel]').forEach((x) =>
          x.classList.toggle('ativa', x === b));
        if (this.ultimaSim) this.desenhar(this.ultimaSim);
      });
    });
    // Botões de cada comunidade (delegação de clique)
    this.conteudoEl.addEventListener('click', (e) => {
      if (!this.ultimaSim) return;
      const alvo = e.target as HTMLElement;
      const ver = alvo.closest<HTMLButtonElement>('[data-ver-comunidade]');
      if (ver) {
        const c = this.ultimaSim.comunidades.porId(Number(ver.dataset.verComunidade));
        if (c) {
          this.fechar();
          this.aoVerNoMapa(c.x, c.z);
        }
        return;
      }
      const paz = alvo.closest<HTMLButtonElement>('[data-paz-comunidade]');
      if (paz) { this.aoAcaoPolitica(Number(paz.dataset.pazComunidade), 'paz'); return; }
      const guerra = alvo.closest<HTMLButtonElement>('[data-guerra-comunidade]');
      if (guerra) this.aoAcaoPolitica(Number(guerra.dataset.guerraComunidade), 'guerra');
    });
  }

  get visivel(): boolean { return this.el.classList.contains('visivel'); }

  abrir(sim: Simulacao, aba: AbaPainel = 'comunidades') {
    this.aba = aba;
    this.el.querySelectorAll('[data-aba-painel]').forEach((x) =>
      x.classList.toggle('ativa',
        (x as HTMLElement).dataset.abaPainel === aba));
    this.el.classList.add('visivel');
    this.desenhar(sim);
  }

  fechar() { this.el.classList.remove('visivel'); }

  atualizar(sim: Simulacao) {
    if (this.visivel) this.desenhar(sim);
  }

  private desenhar(sim: Simulacao) {
    this.ultimaSim = sim;
    const titulo = this.el.querySelector('#religioes-titulo')!;
    if (this.aba === 'historia') {
      titulo.textContent = '📖 Livro de história';
      const eventos = [...sim.religiao.historia].reverse();
      this.conteudoEl.innerHTML = eventos.length
        ? eventos.map((e) =>
          `<div class="historia-evento"><b>Ano ${e.dia}</b> ${e.icone} ${e.texto}</div>`).join('')
        : `<div class="historia-evento">Ainda nada aconteceu… faça um milagre, ` +
          `fale com alguém ou mande um desastre e a história começa. ✨</div>`;
      return;
    }
    if (this.aba === 'comunidades') {
      titulo.textContent = '🏘️ Comunidades';
      this.desenharComunidades(sim);
      return;
    }
    titulo.textContent = '🙏 Religiões';
    const ateus = sim.pessoas.filter((p) => p.ateu).length;
    const semReligiao = sim.pessoas.filter((p) => !p.ateu && p.religiaoId === 0).length;
    if (!sim.religiao.religioes.length) {
      this.conteudoEl.innerHTML =
        `<div class="historia-evento">Nenhuma religião ainda. Quem presencia um ` +
        `milagre e tem fé forte pode virar profeta e fundar uma. ` +
        `Ateus: <b>${ateus}</b> · sem religião: <b>${semReligiao}</b>.</div>`;
      return;
    }
    const ordenadas = [...sim.religiao.religioes].sort((a, b) => b.fieis - a.fieis);
    this.conteudoEl.innerHTML = ordenadas.map((r) => {
      const profeta = sim.pessoaPorId(r.profetaId);
      const dogmas = r.dogmas
        .map((id) => dogmaPorId(id)?.texto ?? id)
        .map((t) => `<li>${t}</li>`).join('');
      const templo = r.templo
        ? '🏛️ templo erguido'
        : r.fieis >= 6
          ? `🏗️ juntando material do templo (${r.progressoMadeira}/18 🪵, ${r.progressoPedra}/10 🪨)`
          : 'sem templo ainda';
      return `<div class="religiao-cartao">
        <div class="religiao-nome">${r.simbolo} ${r.nome}</div>
        <div class="ficha-sub">🧍 <b>${r.fieis}</b> fiéis · profeta: <b>${profeta ? `${profeta.nome} ${profeta.sobrenome}` : '—'}</b> · ${templo}</div>
        <ul class="religiao-dogmas">${dogmas}</ul>
      </div>`;
    }).join('') +
      `<div class="historia-evento">🧠 Ateus: <b>${ateus}</b> · sem religião: <b>${semReligiao}</b>. ` +
      `A fé dos fiéis gera sua ✨ energia divina; ateus não geram nada.</div>`;
  }

  private desenharComunidades(sim: Simulacao) {
    const sistema = sim.comunidades;
    if (!sistema.comunidades.length) {
      this.conteudoEl.innerHTML =
        `<div class="historia-evento">Nenhuma comunidade ainda. Crie uma ` +
        `<b>🏘️ Vila inicial</b> na gaveta 🌍 Mundo — ou coloque 3+ pessoas ` +
        `juntas num lugar novo e elas fundam um povoado sozinhas.</div>`;
      return;
    }
    const ordenadas = [...sistema.comunidades].sort((a, b) =>
      sistema.populacaoTotal(sim, b) - sistema.populacaoTotal(sim, a));
    const precos = sistema.precos;
    const cabecalho =
      `<div class="historia-evento">💹 Preços do mercado: ` +
      `🍎 ${precos.comida.toFixed(1)} · 🪵 ${precos.madeira.toFixed(1)} · ` +
      `🪨 ${precos.pedra.toFixed(1)} · ⛓️ ${precos.ferro.toFixed(1)} · ` +
      `🛢️ ${precos.petroleo.toFixed(1)} · ☢️ ${precos.uranio.toFixed(1)}` +
      `${sistema.radiacao.length ? ` · <b>☢️ ${sistema.radiacao.length} zona(s) radioativa(s)!</b>` : ''}</div>` +
      `<div class="historia-evento">👥 Mundo: <b>${Math.round(sim.populacaoTotal).toLocaleString('pt-BR')}</b> habitantes ` +
      `(🧍 ${sim.pessoas.length} individuais + população de fundo) · meta <b>100 mil</b> · ` +
      `🏆 Ranking por população/riqueza abaixo.</div>`;
    this.conteudoEl.innerHTML = cabecalho + ordenadas.map((c) => {
      const info = sistema.info(sim, c);
      const liderTexto = info.lider
        ? `${info.lider.nome} ${info.lider.sobrenome} (${info.lider.cargo || 'líder'})`
        : 'sem líder';
      const herdeiroTexto = c.governo === 'monarquia'
        ? ` · herdeiro(a): <b>${info.herdeiro ? info.herdeiro.nome : 'ninguém ⚠️'}</b>` : '';
      const propostaTexto = c.governo === 'republica' && c.propostaAtual
        ? ` · proposta: "${c.propostaAtual}"` : '';
      const obras = info.construcoes.length
        ? info.construcoes.map((k) => INFO_CONSTRUCAO[k.tipo].icone).join(' ')
        : 'nenhuma obra ainda';
      const proximaEra = c.era < 4
        ? ` → ${ERAS[c.era + 1].icone} ${ERAS[c.era + 1].nome} (${Math.round(info.progressoEra * 100)}%)`
        : ' (era máxima)';
      const historico = c.historiaLocal.slice(-2)
        .map((h) => `<div class="ficha-memoria">• ${h}</div>`).join('');
      const relacoes = sim.politica.relacoesDe(sim, c).slice(0, 4)
        .map((r) => `${r.rotulo} <b>${r.outra.nome}</b> (${r.valor > 0 ? '+' : ''}${r.valor})`)
        .join(' · ');
      const barraEra = `<div class="ficha-barra" style="margin:4px 0"><div style="width:${Math.round(info.progressoEra * 100)}%;background:#f5b921"></div></div>`;
      return `<div class="religiao-cartao">
        <div class="religiao-nome">${info.rotuloNivel} ${c.nome}</div>
        <div class="ficha-sub">👥 <b>${Math.round(info.populacaoTotal).toLocaleString('pt-BR')}</b> habitantes ` +
        `(🧍 ${info.populacao} individuais + ${Math.round(info.populacaoFundo).toLocaleString('pt-BR')} de fundo) · ` +
        `👑 Líder: <b>${liderTexto}</b>${herdeiroTexto}${propostaTexto}</div>
        <div class="ficha-sub">${info.aprovacao >= 55 ? '🟢' : info.aprovacao >= 38 ? '🟡' : '🔴'} ` +
        `Aprovação do governo <b>${Math.round(info.aprovacao)}%</b> · ` +
        `💼 desemprego <b>${Math.round(info.desemprego * 100)}%</b> · ` +
        `🏭 especialidade: <b>${info.especialidade}</b> · ⛵ <b>${info.barcos}</b> barco(s)</div>
        <div class="ficha-sub">🚚 Rotas comerciais: <b>${info.rotas.length}</b>` +
        `${info.rotas.length ? ' (' + info.rotas.map((r) => `${r.tipo === 'maritima' ? '⛵' : '🛣️'} ${sistema.porId(r.deId === c.id ? r.paraId : r.deId)?.nome ?? '?'}`).join(' · ') + ')' : ''} · ` +
        `⚖️ balanço comercial <b>${(c.balancoComercial ?? 0) >= 0 ? '+' : ''}${Math.floor(c.balancoComercial ?? 0)}</b> 🪙</div>
        <div class="ficha-sub">📅 Fundada no <b>Ano ${info.fundadaAno}</b> · ` +
        `tem <b>${info.idadeAnos} ano(s)</b> · ${c.motivoFundacao}</div>
        <div class="ficha-sub">${info.eraNome}${proximaEra}</div>
        ${barraEra}
        <div class="ficha-sub">⏳ Para a próxima era — ${info.faltaEra}</div>
        <div class="ficha-sub">😊 felicidade <b>${Math.round(c.felicidade)}</b> · ` +
        `⚖️ desigualdade <b>${Math.round(c.desigualdade * 100)}%</b></div>
        <div class="ficha-sub">🪙 Tesouro <b>${Math.floor(c.tesouro)}</b> · ` +
        `imposto <b>${Math.round(c.impostoTaxa * 100)}%</b> · ` +
        `⛪ ${info.religiaoNome}${c.bombas ? ` · <b>☢️ ${c.bombas} bomba(s)!</b>` : ''}</div>
        <div class="ficha-sub">📦 Estoque: 🍎${Math.floor(c.estoque.comida)} ` +
        `🪵${Math.floor(c.estoque.madeira)} 🪨${Math.floor(c.estoque.pedra)} ` +
        `⛓️${Math.floor(c.estoque.ferro)} 🛢️${Math.floor(c.estoque.petroleo)} ` +
        `☢️${Math.floor(c.estoque.uranio)} · 🏗️ ${obras}</div>
        ${relacoes ? `<div class="ficha-sub">🌐 Relações: ${relacoes}</div>` : ''}
        ${historico}
        <button class="chip-opcao" data-ver-comunidade="${c.id}">🗺️ Ver no mapa</button>
        <button class="chip-opcao" data-paz-comunidade="${c.id}">🕊️ Forçar paz ✨25</button>
        <button class="chip-opcao" data-guerra-comunidade="${c.id}">⚔️ Incitar guerra ✨35</button>
      </div>`;
    }).join('');
  }
}
