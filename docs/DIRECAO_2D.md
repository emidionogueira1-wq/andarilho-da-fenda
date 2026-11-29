# Direção de produção — piloto 2D 0.3.1-2d

Revisão: 29/11/2026.

## Decisão e objetivo

O projeto segue temporariamente em **2D ilustrado**, após a revisão do resultado visual 3D. A meta desta etapa é validar uma sala jogável com personagens reconhecíveis, vários adversários e resposta clara dos ataques, saltos e esquivas.

O trabalho anterior permanece na branch [archive/3d-v0.2](https://github.com/emidionogueira1-wq/andarilho-da-fenda/tree/archive/3d-v0.2) e no [registro histórico 3D](LEGADO_3D.md). Uma eventual retomada do 3D dependerá de uma nova decisão de produção.

A versão 0.3.1-2d contém um herói, uma sala e três ondas. A campanha de 20 horas, as seis classes, o segundo protagonista jogável e os quatro biomas não fazem parte desta entrega.

## Linguagem visual

A direção combina fantasia sombria, contornos de tinta, áreas de cor com sombras definidas e materiais ilustrados. O contraste deve separar o personagem, os perigos, as rotas e os objetivos.

| Elemento | Direção adotada |
| --- | --- |
| Herói Eclipse | Elfo adulto, cabelo prateado, orelhas pontudas, armadura escura, tecido petróleo e espada ciano |
| Sentinela | Silhueta esguia, armadura verde-escura, aparência corrompida e lâmina com detalhes vermelhos |
| Arqueiro | Capuz e capa violetas, arco reconhecível e gesto de preparação legível |
| Veterano | Corpo largo, armadura de ferro, escudo grande e maça |
| Guardião | Armadura violeta, cabelo branco, ombreiras e espada maiores |
| Sala | Pedra ilustrada, luzes quentes, escadaria e galeria legíveis, portal como ponto de chegada |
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
| `web2d/assets/title.webp` | Arte do menu inicial |
| `web2d/assets/hero-sheet.webp` | Elfo Eclipse, 12 poses em grade 4 × 3 |
| `web2d/assets/enemies-sheet.webp` | Quatro tipos de inimigo, 16 poses em grade 4 × 4 |
| `web2d/assets/sprites.json` | Retângulos de origem e pivôs dos pés por pose |

As ilustrações foram geradas a partir das referências e da direção do projeto. As folhas passaram por uma correção de espaçamento para manter figuras e armas inteiras nas células. Os sprites possuem transparência; sala e título são imagens opacas. Os arquivos carregados pelo jogo são os assets reais desta produção, e não imagens de um possível resultado futuro.

O herói tem poses de repouso, guarda, dano, esquiva, quatro passos de corrida e quatro fases de ataque. Cada inimigo tem repouso, preparação, ataque e dano. O motor acrescenta ondas, projéteis, sinais de perigo e partículas.

Os pivôs variam entre poses e linhas; o renderer deve usar os metadados. O movimento atual usa essas poses e espelhamento horizontal. Ainda não existe um conjunto completo de animações para oito direções, nem quadros próprios para todas as transições. A continuidade visual precisa ser avaliada durante a partida.

## Implementação e uso das referências

A implementação usa JavaScript, Canvas 2D e Web Audio. A arte é carregada como arquivos estáticos. Música e efeitos são sintetizados localmente; o navegador não solicita geração de imagens ou serviços de voz para executar a partida.

Duas referências públicas foram consultadas em 29/11/2026:

- [Frontend Design — Anthropic Skills](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md): orientação para escolhas visuais específicas do projeto, hierarquia, tipografia, composição e revisão crítica. É uma referência de processo; não é uma biblioteca importada pelo jogo.
- [Phaser Examples](https://github.com/phaserjs/examples): exemplos para estudo de jogos no navegador. Nenhum código ou pacote de arte desse repositório foi incorporado. O piloto usa Canvas 2D diretamente e não inclui Phaser como dependência.

A direção artística deve ser revisada a partir de imagens da execução real. Um painel conceitual pode orientar escolhas, mas não comprova fidelidade ou desempenho do jogo.

## Critérios para seguir além desta sala

Antes de ampliar o conteúdo, verificar na versão publicada:

1. O herói e os quatro tipos de inimigo permanecem identificáveis durante o combate.
2. As trocas de pose preservam os pés e não cortam espadas, capas ou arcos.
3. As colisões acompanham o piso, a escada e a galeria desenhados.
4. O jogador distingue preparação, golpe, dano, aparo e esquiva.
5. Pulo duplo e esquiva curta funcionam com os controles de uso real.
6. As três ondas, duas escolhas de bênção e o portal formam uma partida concluível.
7. Menu, pausa, salvamento, retomada de áudio e gravação passam por teste de navegador.
8. A avaliação do usuário confirma que esta direção visual justifica continuar o projeto.

Os [resultados e pendências de validação](VALIDACAO_2D.md) devem acompanhar essa decisão. Mais salas, protagonistas, equipamentos ou horas de jogo só entram no escopo depois desse marco.
