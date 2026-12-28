// ============================================================
// CONVERSA / PROVEDOR — quem gera a resposta da pessoa.
//
// Por padrão é o provedor LOCAL (motor de intenções em
// intencoes.ts + respostas em conversa.ts): grátis, offline,
// sem chave nenhuma no navegador.
//
// Para plugar um modelo de linguagem depois, o caminho seguro
// é: navegador -> SEU backend -> API do modelo. A chave fica
// só no servidor, nunca no navegador. O provedor remoto abaixo
// já sabe conversar com esse backend (POST JSON) e tem:
//   - limite de uso (quantidade de chamadas por sessão/dia)
//   - fallback automático para o motor local se o backend
//     falhar, demorar ou o limite acabar.
// Nada disso vem ligado: `configurarProvedorRemoto` só é
// chamado se um dia houver backend (ver README).
// ============================================================
import type { Pessoa } from '../agentes/pessoa';
import type { Simulacao } from '../agentes/simulacao';
import { responderLocal, type ResultadoConversa } from './conversa';

export interface EnergiaDivina {
  energia: number;
  gastarEnergia(custo: number): boolean;
}

export interface ProvedorConversa {
  responder(
    sim: Simulacao, energia: EnergiaDivina, pessoa: Pessoa,
    texto: string, rng: () => number,
  ): Promise<ResultadoConversa>;
}

/** Provedor padrão: 100% local, sem rede e sem custo. */
export class ProvedorLocal implements ProvedorConversa {
  async responder(sim: Simulacao, energia: EnergiaDivina, pessoa: Pessoa,
    texto: string, rng: () => number): Promise<ResultadoConversa> {
    return responderLocal(sim, energia, pessoa, texto, rng);
  }
}

export interface ConfigRemoto {
  /** URL do SEU backend (nunca a API do modelo direto, nunca com chave). */
  urlBackend: string;
  /** Teto de chamadas por sessão — o "limite de gastos" do lado do jogo. */
  maxChamadas: number;
  /** Se o backend demorar mais que isso, usa a resposta local. */
  timeoutMs?: number;
}

/**
 * Provedor remoto opcional (desligado por padrão).
 * Espera do backend: POST { pessoa: resumo, historico, texto }
 * -> { resposta: string }. Os efeitos no mundo (objetivo,
 * dádiva, fofoca) continuam sendo decididos localmente a
 * partir da intenção — o modelo só enfeita a fala.
 */
export class ProvedorRemoto implements ProvedorConversa {
  private chamadas = 0;
  private local = new ProvedorLocal();

  constructor(private config: ConfigRemoto) {}

  get chamadasRestantes(): number {
    return Math.max(0, this.config.maxChamadas - this.chamadas);
  }

  async responder(sim: Simulacao, energia: EnergiaDivina, pessoa: Pessoa,
    texto: string, rng: () => number): Promise<ResultadoConversa> {
    // A decisão/efeito local acontece sempre (mundo consistente).
    const resultado = await this.local.responder(sim, energia, pessoa, texto, rng);
    if (this.chamadasRestantes <= 0 || typeof fetch === 'undefined') return resultado;
    try {
      this.chamadas++;
      const controle = new AbortController();
      const timer = setTimeout(() => controle.abort(), this.config.timeoutMs ?? 6000);
      const respostaHttp = await fetch(this.config.urlBackend, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controle.signal,
        body: JSON.stringify({
          pessoa: {
            nome: pessoa.nome, idade: Math.floor(pessoa.idade),
            profissao: pessoa.profissao, fe: Math.round(pessoa.fe),
            personalidade: pessoa.personalidade,
          },
          historico: pessoa.historicoConversa.slice(-8),
          texto,
          respostaLocal: resultado.resposta,
        }),
      });
      clearTimeout(timer);
      if (!respostaHttp.ok) return resultado; // fallback silencioso
      const dados = await respostaHttp.json() as { resposta?: string };
      if (dados.resposta && dados.resposta.trim()) {
        // Troca só a fala; o histórico já gravado é corrigido.
        const ultima = pessoa.historicoConversa[pessoa.historicoConversa.length - 1];
        if (ultima?.de === 'pessoa') ultima.texto = dados.resposta.trim();
        return { ...resultado, resposta: dados.resposta.trim() };
      }
      return resultado;
    } catch {
      return resultado; // sem rede/backend: o motor local responde
    }
  }
}

let provedorAtual: ProvedorConversa = new ProvedorLocal();

export function provedorConversa(): ProvedorConversa {
  return provedorAtual;
}

/** Liga o provedor remoto (só quando existir backend próprio). */
export function configurarProvedorRemoto(config: ConfigRemoto | null) {
  provedorAtual = config ? new ProvedorRemoto(config) : new ProvedorLocal();
}
