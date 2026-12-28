# Política (Etapa 7) — pronta ✅

Diplomacia, alianças e guerras entre comunidades, em `politica.ts`
(lógica pura, testável em Node):

- **Relações** (-100..100) derivam de comércio/estrada, fé igual ou rival,
  distância, diferença de era, vassalagem e memória de guerras.
- **Alianças** com comércio preferencial e defesa mútua (aliado manda
  soldados); rompem se a relação desabar.
- **Guerras** por fome, fé, ambição, vingança ou território: soldados
  marcham (emote ⚔️), batalha com baixas conforme força/era, cerco com
  destruição e saque, desfecho em **vassalagem** (tributo anual),
  **absorção** de comunidade pequena ou **paz negociada**.
- **Golpes/revoltas**: protesto visível 😡 no centro, troca de líder e,
  às vezes, de governo (reino ↔ república).
- Ordens divinas no painel de comunidades: 🕊️ Forçar paz (✨25) e
  ⚔️ Incitar guerra (✨35).
