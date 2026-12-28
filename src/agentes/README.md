# Agentes (Etapa 2 — pronta)

Pessoas e animais vivos no mundo, com IA por utilidade 100% local (sem API):

- `pessoa.ts` — dados de cada habitante: nome, idade, personalidade, necessidades
  (fome, sono, segurança, amizade), profissão, memória, relações, riqueza,
  inteligência e fé. Herança de traços dos pais para os filhos.
- `animal.ts` — coelhos (presas) e lobos (predadores).
- `simulacao.ts` — o cérebro: cada pessoa pontua comer/dormir/trabalhar/
  socializar/cortejar/construir conforme necessidades e personalidade e escolhe
  a maior pontuação. Ciclo de vida completo (nascer, crescer, casar, ter filhos,
  envelhecer, morrer), aprendizado trabalhando e ensinando, casas construídas,
  caça/fuga dos animais e população que se regula. Grade espacial para vizinhos
  sem comparar todo mundo com todo mundo (200 pessoas a ~0,4ms/quadro).
- `renderizacao.ts` — bonequinhos, animais e casas com InstancedMesh +
  emojis de ação sobre a cabeça (sprites com textura compartilhada).
- `nomes.ts` — nomes e sobrenomes brasileiros.

Tempo: 1 dia de jogo = 1 ano de vida. Limites: 200 pessoas, 120 coelhos, 40 lobos.
Salvar/carregar inclui agentes (save da Etapa 1 continua carregando o terreno).
