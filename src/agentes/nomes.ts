// ============================================================
// AGENTES / NOMES — nomes brasileiros para as pessoas nascerem
// com identidade própria (e sobrenome de família).
// ============================================================

export const NOMES_FEMININOS = [
  'Maria', 'Ana', 'Francisca', 'Antônia', 'Juliana', 'Fernanda', 'Patrícia', 'Aline',
  'Camila', 'Beatriz', 'Larissa', 'Mariana', 'Gabriela', 'Rafaela', 'Amanda', 'Bruna',
  'Jéssica', 'Letícia', 'Vanessa', 'Cristina', 'Débora', 'Tatiane', 'Renata', 'Simone',
  'Carla', 'Daniela', 'Elaine', 'Michele', 'Priscila', 'Rosana', 'Sandra', 'Luciana',
  'Valéria', 'Adriana', 'Cláudia', 'Rita', 'Helena', 'Alice', 'Laura', 'Sophia',
];

export const NOMES_MASCULINOS = [
  'José', 'João', 'Antônio', 'Francisco', 'Carlos', 'Paulo', 'Pedro', 'Lucas',
  'Luiz', 'Marcos', 'Rafael', 'Gabriel', 'Daniel', 'Marcelo', 'Bruno', 'Eduardo',
  'Felipe', 'Rodrigo', 'Gustavo', 'André', 'Fernando', 'Ricardo', 'Thiago', 'Vinícius',
  'Leandro', 'Fábio', 'Alexandre', 'Roberto', 'Diego', 'Leonardo', 'Matheus', 'Caio',
  'Renan', 'Samuel', 'Davi', 'Miguel', 'Arthur', 'Bernardo', 'Heitor', 'Enzo',
];

export const SOBRENOMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida',
  'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins', 'Rocha',
  'Ribeiro', 'Alves', 'Monteiro', 'Mendes', 'Barros', 'Freitas', 'Barbosa', 'Pinto',
  'Castro', 'Cardoso', 'Teixeira', 'Moreira', 'Correia', 'Cavalcanti',
];

export function sortear<T>(lista: readonly T[], rng: () => number): T {
  return lista[Math.floor(rng() * lista.length) % lista.length];
}
