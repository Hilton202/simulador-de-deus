# 🌍 Simulador de Deus

Jogo 3D de "simulador de deus" para navegador — **Three.js + TypeScript + Vite**, interface em português, funciona no computador (mouse) e no celular (toque).

**Jogar agora:** https://simulador-de-deus-hilton.netlify.app

## ✅ Etapa 10 (pronta): Minimapa arrastável!

Último pedido do Hilton, com foto: o minimapa aberto ficava no canto
superior direito **cobrindo os botões de velocidade** (5x/20x/50x/100x
escondidos atrás dele) — *"se vc me de a opção de arrasta o icone do
mapa para qualquer lugar ja resolve todos os problemas"*.

- **Arraste o minimapa para qualquer lugar da tela**: segure a alça
  **"⠿ Mapa"** no topo do painel — ou arraste o próprio mapa — com o
  dedo ou o mouse. Ele **fica onde você deixar**, mesmo fechando e
  reabrindo o jogo (posição salva nas preferências do navegador).
- **Toque curto no mapa continua voando a câmera** até lá; só vira
  arrasto depois de mover o dedo/mouse um pouquinho (limiar de 8px).
- O painel **nunca sai da tela**: encosta nas bordas respeitando a
  safe-area (notch do iPhone), em qualquer layout — celular deitado,
  tablet ou PC. Virar o celular mantém a posição (guardada em fração
  da tela) com clamp.
- **Recolhido também arrasta**: vira ícone pequeno (alça + 🗺️) e dá
  para levar para qualquer canto.
- Se ele se perder: 🌍 **Mundo → 🗺️ Recolocar minimapa** traz de
  volta ao canto padrão.

### ⏩ Velocidades: pausa, 1x, 3x e 5x (máxima 5x)

Pedido do Hilton: *"a velocidade maxima do jogo deve ser 5x"* — depois
ajustado para **"1x 3x e 5x"**. Saíram 20x/50x/100x da interface e do
motor de tempo; save antigo com velocidade maior volta para a válida
mais próxima (100x → 5x) sem quebrar. O ritmo foi recalibrado para
**acompanhar a história, não pular séculos**:

| Velocidade | 1 ano do calendário | Uma geração (~25 anos) | Uma era (~100 anos) |
|---|---|---|---|
| **1x** (assistir o dia a dia) | 2 minutos | ~50 minutos | ~3h20 |
| **3x** | 40 segundos | ~17 minutos | ~1h07 |
| **5x** (ver os anos passarem) | 24 segundos | ~10 minutos | ~40 minutos |

A evolução continua em **~100 anos por era** (Etapa 9): a 5x, uma era
inteira passa em ~40 minutos assistindo. A data completa (dia · mês ·
estação) fica legível em todas as velocidades.

## ✅ Etapa 9 (pronta): Calendário do Ano 0, celular deitado e ~100 anos por era!

Pedidos do Hilton depois de testar a Etapa 8 no iPhone: o bloco do ano
cobria as informações do jogo; ele queria **dias, meses e anos passando
desde o Ano 0**, o **mapa todo explorado** e a evolução em **~100 anos
por era** — e, no celular, o jogo **com a tela deitada**.

### 📱 No celular, jogue deitado

- Celular em **retrato** mostra a tela **"📱 Vire o celular"** (ícone
  animado) e o mundo **pausa atrás** até deitar. O botão tenta travar a
  orientação onde a API existe; no iPhone/Safari quem resolve é virar o
  aparelho mesmo.
- **Paisagem (~844x390)** tem layout próprio: topo numa linha só
  (população + data + todas as velocidades, nada cortado), minimapa
  pequeno e recolhível à esquerda, gaveta de ferramentas **lateral
  compacta**, ficha da pessoa **lateral à direita** sem cobrir o centro
  nem o botão Ferramentas, safe-area dos dois lados (notch).
- PC e tablet continuam como estavam (tablet em retrato não recebe o
  aviso). Em qualquer largura o topo **nunca se sobrepõe**: telas
  estreitas empilham população e data em duas linhas limpas.

### 📅 Calendário de verdade, começando do Ano 0

Mundo novo nasce em **1º de janeiro do Ano 0** e o topo mostra a data
andando — ex.: **📅 Ano 0 · 15 de março · Primavera 🌸** (360 dias/ano,
12 meses de 30, estações ligadas aos meses). **1 ano do calendário =
1 ano de vida**: idade, eras, memórias e história contam pelo mesmo
relógio. Salvar/carregar preserva a data;
**save antigo converte sem quebrar** (quem estava no "Ano 182" continua
no Ano 182).

### ⏳ Evolução em ~100 anos por era (medido)

Simulação de **450 anos sem intervenção** (semente 777, uma vila
inicial): **Renascimento ano 102, Industrial ano 201, Moderna ano 296,
Futura ano 397** — intervalos de **102/99/95/101 anos**. Comércio,
população grande e recursos do deus aceleram um pouco; guerra e praga
atrasam. Governo, templo, estradas, barcos e comércio **não esperam a
era** (são vida social): na mesma simulação, primeiro barco no ano 4 e
governo (reino/república) no ano 39, ainda na Idade Média.

### 🗺️ Mapa todo explorável + colonização

Zoom afasta até o **mapa 1080x960 caber inteiro** na tela (com margem),
o arraste alcança qualquer canto, o **minimapa** voa para qualquer
ponto e o botão **🗺️ Ver mapa inteiro** enquadra tudo de uma vez. As
**nuvens quase somem** na visão de mapa, para não cobrir as ilhas. E o
mundo não fica preso numa ilha só: com barcos, **colonos fundam vilas
em outras ilhas** sozinhos (na simulação de 450 anos: primeira vila em
outra ilha no ano 49; **4 ilhas ocupadas**, 24 comunidades e
**183 mil habitantes** no ano 450 — passa dos 100 mil sem explodir).

## ✅ Etapa 8 (pronta): Mundo vivo — barcos, cidades, comércio e revoltas!

Pedidos do Hilton depois de testar a Etapa 7: tirar o limite de 200
(queria 100 mil), ninguém atravessar rio andando (barcos!), evolução
em **~40 anos por era** (a Etapa 9 mudou para ~100), percorrer o **mapa 100%**, nova vila em
qualquer lugar funcionando, vilas organizadas virando cidades,
**comércio entre cidades**, **opinião de governo com revolta/golpe**
e **economia do mundo** — "algo parecido com o nosso mundo".

### 👥 População em camadas (a verdade sobre os 100 mil)

100 mil bonequinhos individuais, cada um com nome, ficha, família e
cérebro decidindo o que fazer, **não roda em celular nem em PC comum**
— travaria tudo. Jogos de simulação resolvem assim, e o jogo agora faz
igual:

- **Pessoas individuais** (nome, ficha, conversa, família): até **400
  no modo 📱 Celular / 800 no modo 💻 PC** (troca em 🌍 Mundo →
  Qualidade). Medido: 780 individuais + população de fundo =
  **1,75 ms por quadro a 20x** — leve.
- **População de fundo**: cada cidade tem milhares de habitantes
  estatísticos que nascem, morrem, comem, trabalham, pagam imposto e
  julgam o governo pelas mesmas regras — representados por números,
  casas/prédios enchendo os bairros e ruas. O mundo cresce rumo a
  **100 mil habitantes** (simulação longa sem intervenção: **~54 mil no
  ano 220** com uma só vila inicial; com várias cidades passa de 100 mil).
- Cidade grande **promove** habitantes do fundo a personagens
  individuais, então sempre há líder/famílias para acompanhar. No topo:
  total de habitantes + individuais. Painel 🏰 mostra os dois números.

### ⛵ Água é barreira

Ninguém anda sobre rio/mar: o caminho **contorna pela terra**, usa
**🌉 ponte** sobre rio estreito (a comunidade constrói) ou **embarca**
— comunidade costeira constrói **canoas/barcos** e **⚓ porto**.
Comércio, migração e guerra atravessam navegando (barco visível).
Quem cai na água sem barco nada devagar e pode se afogar. Animais
terrestres idem (lobo não atravessa mar atrás de coelho).

### ⏳ Ritmo de ~40 anos por era (substituído na Etapa 9)

Na Etapa 8 o ritmo medido era **Renascimento ano 43, Industrial ano 77,
Moderna ano 111** (média **37 anos/era**). A pedido do Hilton, a
**Etapa 9 recalibrou para ~100 anos por era** (ver acima).

### 🗺️ Mapa inteiro + minimapa

Zoom afasta até ver o **mapa inteiro (1080x960)**, aproxima até o chão
e arrasta até qualquer borda. **Minimapa** no canto (recolhível) mostra
terra, comunidades e onde a câmera está; **tocar nele voa até lá** —
e, desde a **Etapa 10**, dá para **arrastar o minimapa para qualquer
lugar da tela** (ver acima). Botão **🗺️ Ver mapa inteiro** enquadra tudo.

### 🏘️ Nova civilização em qualquer lugar

Toque em qualquer terra (até ilha distante/pequena) e a vila nasce
ali, com nome, líder e lotes organizados. Tocou na água/montanha? O
jogo **planta no ponto bom mais perto e avisa o motivo** — nada de
falhar em silêncio.

### 🏙️ Cidades organizadas + comércio + economia

Praça central, **ruas radiais e bairros em anéis**, mercado/prédios no
centro, fazenda na terra fértil, porto na costa, fábrica afastada.
**Rotas comerciais** por estrada (🐴 caravanas) e pelo mar (⛵ navios)
movem mercadoria de onde sobra para onde falta, com **preço local por
escassez**, **especialização** (pescador vende peixe, mineradora vende
ferro), balanço comercial e conhecimento viajando junto. Economia:
impostos (também da população de fundo), salários, **desemprego** nas
eras industriais, crises de escassez → preço dispara → fome → revolta,
e **ranking** de comunidades por população/riqueza no painel.

### 😡 Opinião de governo, revolta, golpe, secessão

Cada pessoa e comunidade tem **aprovação do governo** (imposto, fome,
guerra, desigualdade, desemprego, preço da comida). Aprovação baixa
vira ação: **protesto**, **golpe com apoio de outra vila** (coalizão
financia e manda soldados), **secessão** (grupo se separa e funda vila
ou se junta a outra) e **guerra civil** quando a comunidade racha.
Líder cai, governo troca reino ↔ república, imposto muda. Tudo no
livro de história e nos avisos tocáveis.

## ✅ Etapa 7 (pronta): Diplomacia e guerra!

Correções do teste do Hilton (*"preciso ter noção de quantos anos se
passaram… colocar pessoas em outros pontos do mapa… não vi eles
construindo estradas, barcos, carros, prédios"*) + a etapa final:

- **📅 Ano do mundo bem visível no topo** — **1 dia de jogo = 1 ano de
  vida**. Memórias, livro de história e painel de comunidades também
  contam por ano (fundação e idade de cada comunidade).
- **🏘️ Nova civilização onde você tocar** (🧍 Vida): nasce uma vila
  completa naquele ponto, com nome e líder próprios, mesmo já existindo
  outras. Colocar **3+ pessoas juntas longe de tudo** também funda um
  povoado sozinho. Limite de 200 pessoas no mundo (com aviso).
- **🌱 Evolução que acontece de verdade** — o diagnóstico era: população
  travava em ~18 e caía, pedra quase não era produzida e os limiares de
  era/governo exigiam gente que nunca chegava. Balanceamento corrigido:
  **Renascimento ~ano 5, Industrial ~ano 14, Moderna com prédios
  ~ano 24, reino/república ~ano 20** — sem depositar recurso nenhum
  (recurso do deus só acelera). Painel mostra **barra da era e o que
  falta**; eventos grandes geram **aviso tocável** que voa a câmera até lá.
- **⚔️ Diplomacia e guerra** (`src/politica/politica.ts`): relações por
  comércio, fé, distância e guerras passadas; **🤝 alianças** com defesa
  mútua; guerras por fome, fé, ambição ou vingança, com **soldados
  marchando e lutando no mapa**, cerco, saque, **vassalagem com tributo**
  ou absorção, e paz negociada. **Golpes 😡** depõem líderes e podem
  trocar o governo. No painel: **🕊️ Forçar paz** (✨25) e
  **⚔️ Incitar guerra** (✨35).

### 🌱 Como a civilização evolui (explicação simples)

1. **Gente + conhecimento + recursos** fazem a era avançar. Conhecimento
   vem de população e inteligência (cientistas e laboratório aceleram).
2. Ritmo de uma vila saudável **sozinha, sem ajuda**: fazenda/mercado nos
   primeiros anos → **Renascimento ~ano 5** → **Industrial (fábrica)
   ~ano 14** → **Moderna (prédios, usina) ~ano 24** → **Futura** depois,
   com população e ferro/petróleo/urânio. (Ritmo antigo da Etapa 6;
   desde a Etapa 9 são ~100 anos por era — ver acima.)
3. **Estradas, navios, carros e aviões** só aparecem quando há **duas
   comunidades** para ligar — monte outra civilização em outra ilha!
4. Depositar **⛓️ ferro / 🛢️ petróleo / ☢️ urânio** perto da vila
   **acelera** a era, mas **não é obrigatório**: ferreiro e construtor
   produzem ferro e pedra sozinhos.
5. Quer ver os anos passarem? Ponha **5x** (a máxima), crie uma
   **segunda civilização** e acompanhe pelo painel 🏰 Comunidades
   (barra da era + o que falta).

## ✅ Etapa 6 (pronta): Comunidades, tecnologia, cidades e economia!

Pedido do Hilton: *"quero ter informações das comunidades; eles têm
autonomia para criar vilas caso não se sintam bem ou caso eu mande, e ao
passar dos anos essa vila pode virar um reino ou uma república"*.

- **Comunidades de verdade**: cada vila tem **nome, território, líder,
  religião predominante, tesouro, estoque, felicidade, desigualdade,
  nível e era**. Painel em 🌍 Mundo → **🏰 Comunidades** lista todas com
  os dados e botão **🗺️ Ver no mapa** (a câmera voa até lá). A ficha da
  pessoa mostra a comunidade e o cargo dela.
- **Autonomia para fundar vilas**: grupo insatisfeito (fome, medo,
  conflito de fé, vila apertada, desigualdade) **parte sozinho**,
  caminha pelo mapa e funda uma comunidade nova. O deus também pode
  mandar: 💬 Conversar → 🎯 **"🧭 Funde uma nova vila"** — a pessoa
  reúne família e seguidores e parte (se aceitar a ordem).
- **Reino ou república**: vila que cresce vira **cidade** e, madura,
  escolhe o governo conforme a cultura — fé forte e líder rico puxam
  para **👑 Reino** (rei/rainha coroado, com **herdeiro** e sucessão);
  inteligência, ateus e desigualdade puxam para **🗳️ República**
  (**eleição** com candidatos e propostas; o voto depende das
  necessidades, relações e crenças; prefeito vira **presidente**).
- **Eras tecnológicas por comunidade**: 🏰 Medieval → 🎨 Renascimento →
  🏭 Industrial → 🏙️ Moderna → 🚀 Futura, conforme população,
  conhecimento acumulado e recursos. **Dar ferro/petróleo/urânio
  acelera** o avanço. Profissões novas por era: fazendeiro, ferreiro,
  comerciante, marinheiro, operário, cientista.
- **Cidades que mudam de cara**: mercado, fazenda, moinho, oficina,
  porto, fábrica com chaminé, usina, prédios altos, laboratório e torre
  do futuro — pagos com **impostos** (tesouro) e materiais do estoque.
  **Estradas** ligam comunidades, com **navios, carros e aviões** de
  comércio conforme a era.
- **Economia viva**: preços sobem na escassez e descem na fartura,
  comércio entre comunidades ligadas, impostos por governo/proposta,
  desigualdade medida — e **revolta 😡** se o povo apertar demais.
- **Bomba nuclear ☢️**: cidade Moderna/Futura com urânio no estoque
  constrói a bomba (entra no livro de história). Detone com o poder
  **☢️ Bomba nuclear** em ⚡ Poderes (custa ✨55 e consome a bomba):
  destruição em área, cratera e **radiação** que adoece quem ficar na
  zona por anos. Uso autônomo só em conflito gravíssimo entre rivais.
- Salvar/carregar preserva comunidades, governos, eras, tesouro,
  estradas, veículos e radiação; saves das etapas 1–5 continuam
  carregando (a comunidade é reconstruída a partir das pessoas).

## ✅ Etapa 5 (pronta): Religião!

- **Ficha com atributos de cara** (feedback do teste no celular): ao tocar
  numa pessoa, a ficha já mostra **inteligência, ouro, fé, saúde,
  habilidade, religião, objetivo e as barrinhas de necessidades** — sem
  precisar expandir. O botão ▴ abre o resto (personalidade, inventário,
  família, amigos, memórias).
- **Conversa por mensagens prontas**: como o texto livre não funcionou bem
  no iPhone, o chat virou um **menu tocável por categoria** — 👋 Conversar,
  🎯 Pedidos, 🎁 Dádivas (com custo ✨ no botão) e ⚠️ Avisos — 31 mensagens
  prontas, sem depender de teclado. O campo de texto continua embaixo como
  extra opcional. Avisos novos: "seja bom com os outros", "cuidado com os
  lobos", "uma tempestade vem aí", "eu estou te observando"; dádiva nova:
  **"te abençoo"** ✨5.
- **Profetas e religiões orgânicas**: quem presencia um poder interpreta
  como milagre, castigo ou coincidência. Quem tem fé forte e memória divina
  pode virar **profeta** e fundar uma religião com **nome conforme o evento**
  ("Igreja do Deus que Fala", "Culto da Chuva Eterna"…), **2–4 dogmas** que
  mudam o comportamento de verdade (trabalho sagrado, chuva é bênção, lobos
  são demônios…), símbolo e cor.
- **Conversão, rituais e templo**: o profeta prega e converte vizinhos;
  rituais periódicos juntam os fiéis (fé/amizade sobem, dízimo); com 6+
  fiéis eles juntam **18 🪵 + 10 🪨** do próprio estoque e erguem um
  **templo 🏛️** maior que as casas, com telhado na cor da religião.
  Filhos herdam a religião dos pais.
- **Ateus 🧠**: céticos inteligentes que perderam a fé se declaram ateus,
  debatem com fiéis de fé morna e **não geram energia** para o deus.
- **Cisma e conflitos**: religião grande (14+ fiéis) pode rachar com um
  profeta rival ("Igreja Reformada de…", dogma trocado); religiões rivais
  intolerantes brigam na vila.
- **Energia da fé de verdade**: fiéis geram ✨ conforme a fé, templo e
  ritual aumentam; ateus geram zero. Painel em 🌍 Mundo → **🙏 Religiões**
  (nome, fiéis, profeta, dogmas, templo) e **📖 Livro de história** com os
  grandes acontecimentos (fundação, cisma, templo, desastres).
- Salvar/carregar preserva religiões, fiéis, profetas, templos, ateus e
  história; saves das etapas 1–4 continuam carregando.

## ✅ Etapa 4 (pronta): Mensagens e memória!

- **Layout corrigido (feedback do teste no celular)**: com a gaveta aberta o
  botão flutuante **some** (não sobrepõe mais a grade), as 4 abas
  (Terra/Vida/Poderes/Mundo) dividem a largura e aparecem todas, a gaveta
  respeita margens e safe-area do iPhone, e o topo ficou mais compacto em
  telas estreitas. Paisagem também conferida por regras de layout testáveis.
- **💬 Conversar com qualquer personagem** (toque na pessoa → 💬 Conversar):
  texto livre em português, com bolhas de chat, sugestões rápidas e painel
  recolhível que não cobre o mundo.
- **Motor de diálogo 100% local** (sem API, sem custo): interpreta intenções
  (saudação, perguntas sobre nome/estado/trabalho/fé/família, pedidos,
  promessas, ameaças, elogios) e responde a partir do **estado real** da
  pessoa, com tom conforme personalidade e fé.
- **Pedidos viram objetivo**: "quero que você fique rico", "tenha filhos",
  "construa uma casa", "aprenda", "descanse", "fuja da vila" etc. A pessoa
  pode **obedecer, duvidar ou recusar** conforme fé, relação com o deus,
  personalidade e custo do pedido. Objetivo aceito pesa na IA por utilidade
  e muda o comportamento de verdade; dúvida vira objetivo fraco e curto.
- **Dádivas no chat alteram o mundo**: "te dou ouro", "te curo" e
  "te dou sabedoria" custam ✨ energia divina, como os poderes.
- **Memória e fofoca**: a pessoa lembra da conversa, o histórico fica no
  chat e ela pode **contar aos outros** — a fama do "deus que fala" se
  espalha e mexe com a fé da vila. Salvar/carregar preserva objetivo,
  relação com o deus, histórico e memórias.
- **Arquitetura pronta para LLM depois** (`src/conversa/provedor.ts`):
  provedor local por padrão; provedor remoto opcional fala com um **backend
  próprio** (a chave fica só no servidor, nunca no navegador), com limite de
  chamadas configurável e fallback automático para o motor local. Desligado
  por padrão — nenhum backend ou chave é necessário para jogar.

### Como plugar um modelo de linguagem depois (opcional)

1. Crie um backend simples (ex.: Node/Express) com a chave da API guardada
   em variável de ambiente **no servidor**.
2. O backend recebe `POST { pessoa, historico, texto, respostaLocal }` e
   devolve `{ resposta }`.
3. No jogo, chame `configurarProvedorRemoto({ urlBackend, maxChamadas })`
   (em `src/conversa/provedor.ts`). O limite de chamadas é o teto de gastos
   do lado do jogo; se o backend falhar ou o limite acabar, o motor local
   responde normalmente. Os efeitos no mundo continuam locais.

## ✅ Etapa 3 (pronta): Poderes e clima!

- **Interface recolhível (correção do teste no celular)**: o painel de
  ferramentas virou uma **gaveta inferior que começa fechada**. Só um botão
  flutuante no canto (com o ícone da ferramenta atual) fica visível; no celular,
  escolher a ferramenta fecha a gaveta sozinha. Topo compacto nos cantos
  (população/energia e relógio/velocidade) e ficha da pessoa recolhível —
  **o centro da tela fica livre** para ver o mundo.
- **Poderes de deus** (gaveta ⚡ Poderes, custo mostrado no botão):
  ☀️ Sol, 🌧️ Chuva, 💨 Vento, ⚡ Raio, 🌍 Terremoto, 🌋 Vulcão, 🌊 Tsunami,
  🦠 Praga, 💚 Cura, 🌱 Fertilidade, 🌲 Plantar floresta, 🏞️ Criar rio e
  ⛏️ Colocar recursos (comida, madeira, pedra, ferro, petróleo, urânio).
  Todos alteram o mundo de verdade: chuva umedece o solo e manda o povo
  procurar abrigo; terremoto treme a câmera e derruba casas; lava esfria e
  vira terra fértil; praga se espalha entre vizinhos e a cura resolve;
  rio escava um canal até o mar; depósitos são coletados pelo povo.
- **Energia divina ✨**: a fé do povo gera energia (barra no topo); poderes
  grandes custam mais e, sem energia, não disparam. Quem presencia um poder
  guarda na memória como **milagre, castigo ou coincidência**, conforme a fé
  e o conhecimento — semente da religião da Etapa 5.
- **Clima ambiente**: nuvens passando (mais escuras na chuva), chuva ocasional
  conforme a estação e vento variando que balança as copas das árvores.
- Salvar/carregar inclui energia, clima, solo úmido/fértil/lava, recursos
  depositados e doença ativa. Saves das Etapas 1–2 continuam carregando.

## ✅ Etapa 2 (pronta): Vida!

- **Pessoas com IA por utilidade (100% local, sem API)**: cada uma tem nome,
  idade, personalidade (coragem, sociável, trabalhador, curioso, gentil),
  necessidades (fome, sono, segurança, amizade), profissão (coletor, lenhador,
  pescador, construtor), memória, relações, riqueza, inteligência e fé.
- **Decidem sozinhas**: comer (frutas na floresta, peixe na praia), dormir à
  noite, trabalhar, socializar, fugir de lobo, cortejar, casar e ter filhos.
- **Ciclo de vida**: 1 dia de jogo = 1 ano de vida. Nascem, crescem, aprendem
  trabalhando e ensinando uns aos outros, herdam traços dos pais, constroem
  casas, envelhecem e morrem.
- **Ferramentas 🧍 Pessoa / 🐰 Coelho / 🐺 Lobo** (toque ou arraste no mapa) e
  botão **🏘️ Vila inicial** (12 pessoas, casais, casas e coelhos).
- **Toque numa pessoa** (ferramenta 🖐️ Câmera) para ver a ficha completa e usar
  poderes: 🧠 +inteligência, 🪙 dar ouro, 💚 curar, 🎥 seguir.
  (💬 Conversar chegou na Etapa 4.)
- **Animais com comportamento próprio**: coelhos pastam, fogem e se reproduzem;
  lobos caçam coelhos (e, morrendo de fome, ameaçam quem estiver sozinho).
  A população se regula sozinha.
- **Painel de população** (pessoas, animais, nascimentos, mortes) e
  salvar/carregar incluindo todo mundo vivo. Limite de 200 pessoas.

## ✅ Etapa 1 (pronta): O Mundo

- **Mapa de 1080 × 960 unidades** com mar e ilhas geradas por ruído procedural (cada mundo é diferente).
- **Biomas**: praia, floresta (com árvores low poly), montanha com neve no topo e deserto — definidos por altura e umidade.
- **Ferramentas de terra** com pincel de tamanho ajustável:
  - 🏝️ **Criar terra** — levanta terra nova do fundo do mar
  - ⛰️ **Aumentar** — alarga a ilha puxando a costa para fora
  - ⬆️ **Elevar** / ⬇️ **Abaixar** — esculpe o relevo
  - 🌊 **Apagar** — afunda a terra de volta ao mar
- **Câmera orbital**: girar, zoom e mover o mapa (mouse e toque, com pinça de dois dedos).
- **Dia e noite** com sol, lua, estrelas e luz que muda; **estações do ano** (neve desce no inverno, floresta dourada no outono).
- **Relógio do mundo**: pausar, 1x, 3x, 5x (máxima 5x desde a Etapa 10).
- 🎲 **Novo mundo**, 💾 **salvar** e 📂 **carregar** o terreno no navegador (localStorage).

### Controles

| Ação | Computador | Celular (tela deitada 📱) |
|---|---|---|
| Usar ferramenta | Clique esquerdo + arrastar | Um dedo |
| Girar câmera | Botão direito + arrastar (ou ferramenta 🖐️) | Dois dedos girando |
| Zoom | Roda do mouse | Pinça de dois dedos |
| Mover mapa | W A S D / setas | Dois dedos arrastando |

## ▶️ Como rodar

O build gera **um único arquivo** `dist/index.html` (~750 KB) com tudo dentro — dá para hospedar grátis (Netlify Drop, GitHub Pages) ou abrir direto no navegador.

Para desenvolver:

```bash
npm install
npm run dev     # abre o jogo em modo de desenvolvimento
npm run build   # gera dist/index.html (arquivo único)
```

## 🗂️ Estrutura do código

```
src/
  main.ts            liga tudo: cena, pincel, loop do jogo
  mundo/
    terreno.ts       grade de alturas, geração das ilhas, biomas, pincel, salvar/carregar
    mar.ts           plano de água translúcido
    arvores.ts       floresta com InstancedMesh (milhares de árvores, 2 desenhos)
    tempo.ts         dia/noite, estações, sol, lua e estrelas
    calendario.ts    dias/meses/anos desde o Ano 0 (Etapa 9)
    navegacao.ts     água como barreira: rotas, barcos, pontes (Etapa 8)
  interface/
    camera.ts        câmera orbital (mouse + toque) + tremor de terremoto
    ui.ts            gaveta de ferramentas recolhível, energia, relógio, ajuda
    layout.ts        regras de layout testáveis (painel fechado, centro livre)
    ficha.ts         ficha com atributos de cara + parte extra recolhível
    chat.ts          conversa em bolhas + menu de mensagens prontas
    painel-religiao.ts  painel do mundo: comunidades + religiões + história
  conversa/          Etapa 4: conversa com os personagens
    intencoes.ts     entende o texto livre em pt-BR (motor local)
    opcoes.ts        menu de mensagens prontas por categoria (Etapa 5)
    conversa.ts      respostas, obedecer/duvidar/recusar, objetivos, fofoca
    provedor.ts      provedor local (padrão) + remoto opcional via backend
  religiao/          Etapa 5: religião
    religiao.ts      profetas, dogmas, conversão, rituais, templos, cisma,
                     ateus, energia da fé e livro de história
  poderes/           Etapa 3: poderes de deus e clima
    poderes.ts       energia da fé, clima ambiente e efeito real de cada poder
    efeitos.ts       nuvens, chuva, vento, raio, onda, auras e recursos (desenho)
  agentes/           pessoas, animais, IA por utilidade e desenho (Etapa 2)
    pessoa.ts        dados do habitante + herança de traços
    animal.ts        coelhos e lobos
    simulacao.ts     o cérebro: decisões, ciclo de vida, caça, casas
    renderizacao.ts  bonequinhos/casas/templos com InstancedMesh + emojis
    nomes.ts         nomes brasileiros
  comunidades/       Etapa 6: vilas autônomas, reino/república, eras,
                     economia, estradas/veículos, bomba e radiação
    comunidades.ts   a lógica pura (testável em Node)
    renderizacao-comunidades.ts  obras/estradas/veículos/radiação/coroas
  politica/          Etapa 7: diplomacia e guerras entre comunidades
    politica.ts      relações, alianças, guerras/batalhas, vassalagem, golpes
  economia/          população de fundo, preços, salários (Etapa 8)
  tecnologia/        (incorporado em comunidades/ na Etapa 6)
```

Ideias centrais, para quem está aprendendo:

- O mapa é uma **grade de alturas** (216 × 192 células de 5 unidades). Altura acima de 0 = terra; abaixo = fundo do mar. Editar a terra é só mudar números nessa grade — por isso é rápido.
- A cor de cada ponto vem do **bioma** (altura + umidade + estação).
- Árvores usam **InstancedMesh**: a placa de vídeo desenha milhares de cópias de uma vez.
- O clique no terreno usa **marcha pelo campo de alturas** em vez de testar todos os triângulos — muito mais leve no celular.
- Poderes são **lógica pura separada do desenho**: `poderes.ts` muda terreno e
  agentes (testável em Node) e deixa efeitos numa fila que `efeitos.ts` desenha
  com orçamento fixo de partículas.
- A IA é **por utilidade**: cada ação ganha uma pontuação conforme as necessidades
  e a personalidade; a pessoa faz a de maior pontuação. Decisões são escalonadas
  (nem todo mundo decide no mesmo quadro) e vizinhos vêm de uma **grade espacial**,
  então 200 pessoas custam ~0,4ms por quadro.

## 🔜 Próximas etapas

Todas as etapas do pedido original estão prontas (e mais os ajustes das Etapas 8–9)! 🎉 Ideias futuras
(opcionais): modelo de linguagem de verdade nas conversas (arquitetura
pronta em `src/conversa/provedor.ts`), árvore genealógica visual e
publicação da demo para compartilhar.
