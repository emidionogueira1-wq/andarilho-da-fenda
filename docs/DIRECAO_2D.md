# Direção de produção — piloto 2D 0.5.0-2d

Revisão: 29/11/2026.

## Decisão e objetivo

O projeto segue temporariamente em **2D ilustrado**, após a revisão do resultado visual 3D. A etapa atual amplia a incursão para duas salas conectadas, mantendo personagens reconhecíveis e resposta clara dos ataques, saltos e esquivas.

O trabalho anterior permanece na branch [archive/3d-v0.2](https://github.com/emidionogueira1-wq/andarilho-da-fenda/tree/archive/3d-v0.2) e no [registro histórico 3D](LEGADO_3D.md). Uma eventual retomada do 3D dependerá de uma nova decisão de produção.

A versão 0.5.0-2d contém um herói, duas salas, seis ondas e o arco O juramento e os nomes perdidos. A campanha de 20 horas, as seis classes, o segundo protagonista jogável e os quatro biomas não fazem parte desta entrega.

O usuário testou a revisão anterior e aprovou a dificuldade, a evolução dos personagens e da sala e o menu inicial. A revisão 0.4 melhorou as passadas, as cartas e a primeira missão. A rodada 0.5 responde ao novo teste com direção ajustável antes do impacto, uma esquiva que aceita pequena curva, sala ampliada, raio e interação ambiental. Os atributos base dos inimigos e as três ondas do Santuário permanecem; os novos poderes, coberturas, recuperação entre salas e encontros da Galeria alteram as possibilidades táticas e precisam de novo retorno do jogador. A composição da abertura permanece como referência para as outras telas.

## Linguagem visual

A direção combina fantasia sombria, contornos de tinta, áreas de cor com sombras definidas e materiais ilustrados. O contraste deve separar o personagem, os perigos, as rotas e os objetivos.

| Elemento | Direção adotada |
| --- | --- |
| Herói Eclipse | Elfo adulto, cabelo prateado, orelhas pontudas, armadura escura, tecido petróleo e espada ciano |
| Sentinela | Silhueta esguia, armadura verde-escura, aparência corrompida e lâmina com detalhes vermelhos |
| Arqueiro | Capuz e capa violetas, arco reconhecível e gesto de preparação legível |
| Veterano | Corpo largo, armadura de ferro, escudo grande e maça |
| Guardião | Armadura violeta, cabelo branco, ombreiras e espada maiores |
| Salas | Pedra ilustrada, luzes quentes, escadaria e galeria legíveis, ruptura como passagem; a segunda área recebe nichos funerários e tons violetas |
| Magia do jogador | Ondas ciano, com contraste suficiente sobre o piso |
| Sinal de perigo | Preparação visível antes do impacto; sinais distintos dos efeitos do jogador |
| Interface | Título e menus ligados à identidade do mundo; texto legível e estados claros |

A câmera mostra uma vista oblíqua da sala. A simulação mantém altura para saltos, escadas e galeria; a imagem é desenhada em Canvas 2D com os pés em `(x, y - z)`.

Hades II e Celeste são **influências declaradas**: composição ilustrada e leitura do combate, junto da intenção de movimentos responsivos. Essas referências não significam equivalência de qualidade, conteúdo ou tecnologia. Não foram importados personagens, cenários, áudio ou código desses jogos.

## Arte que entra no jogo

Os arquivos de produção são:

| Arquivo | Conteúdo |
| --- | --- |
| `web2d/assets/room.webp` | Sala ilustrada |
| `web2d/assets/room-fenda.webp` | Parede com ruptura; somente a região da antiga abertura entra na composição |
| `web2d/assets/title.webp` | Arte do menu inicial |
| `web2d/assets/hero-sheet.webp` | Elfo Eclipse, 12 poses em grade 4 × 3 |
| `web2d/assets/enemies-sheet.webp` | Quatro tipos de inimigo, 16 poses em grade 4 × 4 |
| `web2d/assets/sprites.json` | Retângulos de origem e pivôs dos pés por pose |
| `web2d/assets/hero-move.webp` | Oito poses de corrida, quatro de salto e quatro de repouso |
| `web2d/assets/enemy-move-a.webp` | Oito poses de locomoção de sentinela e oito de arqueiro |
| `web2d/assets/enemy-move-b.webp` | Oito poses de locomoção de veterano e oito de guardião |
| `web2d/assets/animation-atlases.json` | Clips, escala relativa, retângulos e raízes dos novos ciclos |
| `web2d/assets/room-echoes.webp` | Galeria dos Nomes Perdidos, com a mesma geometria de travessia |
| `web2d/assets/environment-props.webp` | Coluna, destroços, braseiro, âncora e grade em seis células transparentes |
| `web2d/assets/environment-props.json` | Pivôs, bounds, altura de referência e abertura da grade |

As ilustrações foram geradas a partir das referências e da direção do projeto. As folhas passaram por uma correção de espaçamento para manter figuras e armas inteiras nas células. Os sprites possuem transparência; sala e título são imagens opacas. Os arquivos carregados pelo jogo são os assets reais desta produção, e não imagens de um possível resultado futuro.

O atlas anterior continua fornecendo guarda, dano, esquiva e quatro fases do ataque do herói, além de preparação, ataque e dano dos inimigos. Os três novos atlases fornecem os ciclos de locomoção. O motor acrescenta ondas, projéteis, sinais de perigo e partículas.

Os pivôs variam entre poses e linhas; o renderer deve usar os metadados. As passadas avançam com a distância realmente percorrida, e não com uma contagem fixa por frame de tela. A mira quase vertical conserva o lado anterior para evitar inversões repentinas. Subida, apogeu, queda e aterrissagem usam poses próprias. Essas mudanças são de apresentação e não acrescentam atraso aos comandos.

Ainda não existe um conjunto de animações para oito direções. As imagens geradas são uma etapa intermediária: algumas fases opostas, sobretudo no guardião, têm silhuetas próximas e precisam de refinamento. Aumentar a quantidade de imagens não comprova por si só qualidade de animação. A continuidade entre locomoção e combate deve ser julgada na execução real.

## Bênçãos e objetivos

As seis bênçãos recebem emblemas SVG originais: onda, bota, coração enraizado, pacto, poço espectral e espada. As cartas combinam metal envelhecido, hachura e fundo petróleo; sua hierarquia mostra primeiro a identidade do poder, depois efeito e valores. As descrições são as mesmas do motor, e os números destacados são extraídos delas. As cores distinguem famílias de efeitos; não representam raridades ou bônus inexistentes.

A missão O juramento do Vigia acrescenta exploração curta e uma fala de ambientação. A primeira onda revela um Eco no oeste. Ele pode ser ouvido durante o combate ou depois. Vencidas as três ondas, o jogador leva o juramento ao Selo da Galeria e atravessa o portal. Objetivo, progresso e indicação de F / direcional para cima aparecem no HUD. A missão não altera recursos de combate nem cria uma pausa entre ondas.

## Magia e identidade da Fenda

A orientação adicional do usuário é representar uma ruptura mágica, sem a aparência de portal construído ou animação tecnológica. O arco e suas colunas foram removidos da região de saída. O renderer compõe apenas `(1105,0,390,335)` da parede nova sobre o cenário original; o restante da sala mantém a imagem anterior.

`magic-fx.mjs` desenha uma fissura vertical assimétrica, com abismo escuro, luz interrompida nas bordas, filamentos que se retorcem e brasas. A magia adormecida aparece como corte latente; a restauração do Selo ativa o efeito. Não há círculos concêntricos ou espirais geométricas nessa abertura.

As ondas e o corte da espada têm uma crista ciano-branca forte que se desfaz nas extremidades, com caudas translúcidas e fragmentos. A trajetória, o alcance e o dano continuam definidos pelo motor. A variação visual é determinística e respeita movimento reduzido; não usa aleatoriedade a cada quadro para simular fluidez.

## Expansão: espaço, interação e história

O mundo passa a 2000 × 1250 unidades, com geometria do piso, escada e patamar multiplicada por 1,25. A câmera mantém a escala de referência de 1600 × 1000 e percorre o espaço adicional. O herói e os inimigos mantêm seus tamanhos e velocidades base; a pintura das salas acompanha a ampliação.

As colunas baixas são cobertura real: bloqueiam corpos e ataques de ambos os lados e podem ser destruídas. Seus fragmentos permanecem visíveis e atravessáveis. O braseiro suspenso tem uma corrente frágil com ponto de ataque acessível perto do chão. Quando solto, o aviso mostra a área real de impacto antes da queda; a peça pode atingir inimigos ou o jogador.

Na segunda sala, duas âncoras impedem o acesso à memória do Vigia. Rompê-las abre a grade. A arte dos objetos é própria e usa o mesmo traço do cenário. A abertura visual da grade corresponde ao estado do motor; os restos da cobertura não continuam com uma colisão invisível.

O raio rúnico ocupa R/RT. Tem corpo pequeno, descarga azul-gelo e filamentos violetas, com um encadeamento curto para um segundo alvo quando há caminho livre. A onda continua em E/Y, a cura em Q/RB e a espada em J/X. O HUD mostra prontidão e recarga.

As falas ligam a exploração à memória de Naev e ficam disponíveis no Diário da Fenda depois da coleta. O [cânone da expansão](LORE_2D.md) distingue o conteúdo jogável das perguntas reservadas às próximas áreas. Vozes e uma língua ficcional completa ainda não foram produzidas.

## Implementação e uso das referências

A implementação usa JavaScript, Canvas 2D e Web Audio. A arte é carregada como arquivos estáticos. Música e efeitos são sintetizados localmente; o navegador não solicita geração de imagens ou serviços de voz para executar a partida.

Referências públicas consultadas em 29/11/2026:

- [Frontend Design — Anthropic Skills](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md): orientação para escolhas visuais específicas do projeto, hierarquia, tipografia, composição e revisão crítica. É uma referência de processo; não é uma biblioteca importada pelo jogo.
- [Phaser Examples](https://github.com/phaserjs/examples): exemplos para estudo de jogos no navegador. Nenhum código ou pacote de arte desse repositório foi incorporado. O piloto usa Canvas 2D diretamente e não inclui Phaser como dependência.
- [Thomas Vasseur / Motion Twin — animação de Dead Cells](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-): o autor descreve o trabalho de poses-chave e timing antes dos quadros adicionais. A aplicação nesta revisão é preservar os tempos de impacto e melhorar continuidade e passadas. O jogo continua 2D; não foi adotado o pipeline 3D do artigo.
- [Supergiant — The Warsong Update](https://www.supergiantgames.com/blog/hades2-warsong-update/): a atualização descreve arte própria para o Altar/Arcana e revisão de menus. A inferência de design aqui é tratar recompensas como parte da direção de arte. Nosso layout e nossos emblemas são originais; não foram extraídos de capturas do jogo.
- [NoelFB/Celeste](https://github.com/NoelFB/Celeste): repositório oficial com algumas classes publicadas para estudo. Foi consultado como fonte de aprendizado, sem importar código ou assets. Sua licença de código não abrange a arte comercial do jogo.
- [MDN — requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame): referência técnica sobre progresso temporal independente da frequência do monitor. A revisão conserva o delta de tempo do motor e testa a fase da passada em amostragens de 30 e 144 Hz; isso não equivale a medir FPS no computador do jogador.

A direção artística deve ser revisada a partir de imagens da execução real. Um painel conceitual pode orientar escolhas, mas não comprova fidelidade ou desempenho do jogo.

## Critérios para continuar a expansão

Em cada expansão, verificar na versão publicada:

1. O herói e os quatro tipos de inimigo permanecem identificáveis durante o combate.
2. As trocas de pose preservam os pés e não cortam espadas, capas ou arcos.
3. As colisões acompanham o piso, a escada e a galeria desenhados.
4. O jogador distingue preparação, golpe, dano, aparo e esquiva.
5. Pulo duplo e esquiva curta funcionam com os controles de uso real.
6. As salas, as seis ondas, as quatro escolhas de bênção, os objetivos e as Fendas formam uma partida concluível.
7. Menu, pausa, salvamento, retomada de áudio e gravação passam por teste de navegador.
8. A avaliação do usuário confirma que esta direção visual justifica continuar o projeto.

Os [resultados e pendências de validação](VALIDACAO_2D.md) devem acompanhar essa decisão. A próxima expansão de conteúdo deve ter rotas e objetivos diferentes, inimigos combinados em situações novas e progressão entre salas, sem alongar artificialmente a sala atual para sugerir uma campanha completa.
