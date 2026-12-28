// ============================================================
// INTERFACE / CHAT — conversa com a pessoa selecionada.
// Feedback do Hilton na Etapa 4: o texto livre não funcionou
// bem no iPhone dele — então o caminho principal é o MENU de
// mensagens prontas por categoria (👋 Conversar, 🎯 Pedidos,
// 🎁 Dádivas, ⚠️ Avisos), tudo tocável, sem teclado. O campo
// de texto continua embaixo como extra opcional.
// Painel inferior recolhível, bolhas de conversa, histórico
// por pessoa, sem cobrir o mundo inteiro.
// ============================================================
import type { Pessoa } from '../agentes/pessoa';
import { CATEGORIAS_MENSAGEM } from '../conversa/opcoes';

export class ChatPessoa {
  private el: HTMLElement;
  private historicoEl: HTMLElement;
  private campoEl: HTMLInputElement;
  private tituloEl: HTMLElement;
  private opcoesEl: HTMLElement;
  private recolhido = false;
  private categoriaAtual = CATEGORIAS_MENSAGEM[0].id;
  pessoaId = 0;

  constructor(
    private aoEnviar: (pessoaId: number, texto: string) => Promise<string>,
    private aoFechar: () => void,
  ) {
    this.el = document.getElementById('chat')!;
    this.el.innerHTML = `
      <div class="chat-cabecalho">
        <span id="chat-titulo">💬 Conversa</span>
        <span class="chat-acoes">
          <button id="chat-recolher" aria-label="Recolher conversa">▾</button>
          <button id="chat-fechar" aria-label="Fechar conversa">✕</button>
        </span>
      </div>
      <div class="chat-corpo">
        <div id="chat-historico" aria-live="polite"></div>
        <div class="chat-categorias" role="tablist">
          ${CATEGORIAS_MENSAGEM.map((c) =>
            `<button class="chat-categoria${c.id === this.categoriaAtual ? ' ativa' : ''}"
              data-categoria="${c.id}">${c.nome}</button>`).join('')}
        </div>
        <div id="chat-opcoes"></div>
        <form id="chat-formulario">
          <input id="chat-campo" type="text" maxlength="280" autocomplete="off"
            enterkeyhint="send" placeholder="Ou escreva… (opcional)" />
          <button id="chat-enviar" type="submit">Enviar</button>
        </form>
      </div>`;
    this.historicoEl = this.el.querySelector('#chat-historico')!;
    this.campoEl = this.el.querySelector('#chat-campo')!;
    this.tituloEl = this.el.querySelector('#chat-titulo')!;
    this.opcoesEl = this.el.querySelector('#chat-opcoes')!;
    this.desenharOpcoes();

    this.el.querySelector('#chat-fechar')!.addEventListener('click', () => {
      this.fechar();
      this.aoFechar();
    });
    this.el.querySelector('#chat-recolher')!.addEventListener('click', (e) => {
      this.recolhido = !this.recolhido;
      this.el.classList.toggle('recolhido', this.recolhido);
      (e.currentTarget as HTMLButtonElement).textContent = this.recolhido ? '▴' : '▾';
    });
    this.el.querySelectorAll<HTMLButtonElement>('.chat-categoria').forEach((botao) => {
      botao.addEventListener('click', () => {
        this.categoriaAtual = botao.dataset.categoria!;
        this.el.querySelectorAll('.chat-categoria').forEach((x) =>
          x.classList.toggle('ativa', x === botao));
        this.desenharOpcoes();
      });
    });
    this.el.querySelector('#chat-formulario')!.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.enviarTexto(this.campoEl.value);
    });
    // Teclado do celular (extra opcional): campo visível ao focar.
    this.campoEl.addEventListener('focus', () => {
      setTimeout(() => this.campoEl.scrollIntoView({ block: 'nearest' }), 250);
    });
  }

  /** Grade de mensagens prontas da categoria escolhida. */
  private desenharOpcoes() {
    const categoria = CATEGORIAS_MENSAGEM.find((c) => c.id === this.categoriaAtual)
      ?? CATEGORIAS_MENSAGEM[0];
    this.opcoesEl.innerHTML = '';
    for (const opcao of categoria.opcoes) {
      const botao = document.createElement('button');
      botao.className = 'chip-opcao';
      botao.textContent = opcao.custoEnergia
        ? `${opcao.rotulo} · ✨${opcao.custoEnergia}`
        : opcao.rotulo;
      botao.addEventListener('click', () => void this.enviarTexto(opcao.texto));
      this.opcoesEl.appendChild(botao);
    }
  }

  get visivel(): boolean { return this.el.classList.contains('visivel'); }

  abrir(p: Pessoa) {
    this.pessoaId = p.id;
    this.tituloEl.textContent = `💬 Conversando com ${p.nome} ${p.sobrenome}`;
    this.recolhido = false;
    this.el.classList.remove('recolhido');
    this.el.classList.add('visivel');
    this.desenharHistorico(p);
  }

  fechar() {
    this.el.classList.remove('visivel');
    this.pessoaId = 0;
  }

  private desenharHistorico(p: Pessoa) {
    if (!p.historicoConversa.length) {
      this.historicoEl.innerHTML =
        `<div class="bolha sistema">Você é a voz do céu. Toque numa mensagem ` +
        `pronta abaixo: ${p.nome} responde conforme a personalidade — e pode ` +
        `obedecer, duvidar ou contar aos outros.</div>`;
      return;
    }
    this.historicoEl.innerHTML = p.historicoConversa.map((fala) =>
      `<div class="bolha ${fala.de === 'deus' ? 'deus' : 'pessoa'}"></div>`).join('');
    [...this.historicoEl.children].forEach((bolha, i) => {
      bolha.textContent = p.historicoConversa[i].texto;
    });
    this.historicoEl.scrollTop = this.historicoEl.scrollHeight;
  }

  private adicionarBolha(classe: string, texto: string): HTMLElement {
    const bolha = document.createElement('div');
    bolha.className = `bolha ${classe}`;
    bolha.textContent = texto;
    this.historicoEl.appendChild(bolha);
    this.historicoEl.scrollTop = this.historicoEl.scrollHeight;
    return bolha;
  }

  private async enviarTexto(textoBruto: string) {
    const texto = textoBruto.trim();
    if (!texto || !this.pessoaId) return;
    this.campoEl.value = '';
    // Remove a bolha de boas-vindas na primeira mensagem.
    this.historicoEl.querySelector('.bolha.sistema')?.remove();
    this.adicionarBolha('deus', texto);
    const digitando = this.adicionarBolha('pessoa digitando', '…');
    try {
      const resposta = await this.aoEnviar(this.pessoaId, texto);
      digitando.remove();
      this.adicionarBolha('pessoa', resposta);
    } catch {
      digitando.remove();
      this.adicionarBolha('sistema', 'A voz se perdeu no vento… tente de novo.');
    }
  }
}
