# Andarilho da Fenda

Piloto de ação **2D ilustrado**, versão **0.4.0-2d**, feito em JavaScript com Canvas 2D e Web Audio. A direção atual prioriza personagens élficos legíveis, cenário pintado e combate com movimento ágil.

**[Endereço público do projeto](https://emidionogueira1-wq.github.io/andarilho-da-fenda/)** · **[Repositório](https://github.com/emidionogueira1-wq/andarilho-da-fenda)**

**Revisão de 29/11/2026:** a versão 0.4.0 melhora animações, cartas de bênção, magia e objetivos, preservando os números do combate aprovado pelo usuário. Passaram **60 testes Node** (22 do motor, 12 de missão/migração, 5 de animação, 9 de áudio, 8 do gravador e 4 de entrada) e o empacotamento local. Os resultados da publicação e da inspeção real estão separados no [registro de validação](docs/VALIDACAO_2D.md).

## Escopo atual

A partida percorre uma sala ilustrada com piso inferior, escadaria diagonal, galeria e uma Fenda irregular. O jogador enfrenta três ondas de **4, 6 e 7 inimigos**, totalizando 17 adversários. O Guardião aparece na última onda. Entre as ondas, escolhe uma bênção entre três opções; recebe **duas bênçãos por partida**.

A missão **O juramento do Vigia** começa com a revelação de um Eco após a primeira onda. O jogador pode ouvi-lo junto à parede oeste durante o combate ou depois. Vencidas as três ondas, restaura o Selo da Galeria e atravessa a Fenda. A interação usa **F / direcional para cima**. Essa missão acrescenta exploração e ambientação sem conceder recursos ou modificar a dificuldade do combate.

O piloto inclui:

- Um protagonista masculino Eclipse: elfo de cabelo prateado, armadura escura, tecido petróleo e espada rúnica ciano.
- Sentinelas, arqueiros, veteranos com escudo e o Guardião Rúnico.
- Oito poses de corrida do herói, fases de salto/aterrissagem e ciclos de locomoção dos quatro inimigos, sincronizados com distância percorrida.
- Combo de espada, ondas que atingem vários alvos, especial com energia e recarga.
- Pulo duplo, esquiva curta, defesa, aparo, frascos de cura e Sombra Guia.
- Menu inicial, pausa, controles, ajustes de áudio, escolha de bênção e resultado.
- Seis emblemas próprios nas bênçãos, efeitos e valores em destaque, foco de teclado/controle e respeito à preferência por movimento reduzido.
- Fenda como ruptura na parede e ondas da espada com crista luminosa e bordas que se desfazem em chamas mágicas.
- Arte própria em WebP e folhas de sprites; música e efeitos procedurais.
- Salvamento automático local e continuação da incursão.
- Gravador opcional de testes, com microfone, marcação de erros e salvamento local do vídeo.

**Esta versão não é uma campanha de 20 horas e não contém as seis classes nem os quatro biomas do piloto 3D.** O objetivo imediato é validar uma partida curta com identidade visual e controles consistentes. A migração não importa o salvamento 3D.

## Executar localmente

Na raiz do repositório, com Python 3 e Node.js disponíveis:

```bash
python3 tools/build_web2d.py --out dist
python3 -m http.server 8000 --directory dist
```

Abra [http://localhost:8000](http://localhost:8000) e escolha **Novo jogo**. Sirva a pasta por HTTP/HTTPS: a abertura direta por `file://` não é suportada, pois o jogo usa módulos JavaScript e carrega os metadados dos sprites.

O empacotamento reúne o conteúdo de `web2d/` e o gravador compartilhado de `web/` em `dist/`. Sirva `dist/`; servir `web2d/` diretamente deixa os arquivos do gravador ausentes. O piloto 2D não exige Godot, Blender, WebGL ou instalação de pacotes JavaScript. Um gesto do jogador inicia o desbloqueio do áudio. Se o navegador o bloquear, use **Ativar som**.

O suporte implementado é teclado/mouse e controle com mapeamento padrão. **Comandos de toque não estão implementados.** O uso com controle físico e a apresentação em diferentes telas ainda precisam de validação prática.

## Controles

| Ação | Teclado e mouse | Controle com mapeamento Xbox |
| --- | --- | --- |
| Mover | WASD ou setas | Analógico esquerdo |
| Mirar | Mouse | Analógico direito |
| Espada e onda do combo | J ou botão esquerdo | X ou RT |
| Onda especial | E | Y |
| Pular / pulo duplo | Espaço | A |
| Esquivar | Shift | B |
| Defender / aparar | K ou botão direito | LB ou LT |
| Frasco de cura | Q | RB |
| Sombra Guia | C | Direcional para baixo |
| Interagir | F | Direcional para cima |
| Pausar | Escape, Tab ou P | Start |

Nos menus, o controle usa o direcional/analógico para navegar, A para escolher e B para voltar. A escolha de bênção exige selecionar uma opção.

## Salvamento e gravação

O progresso fica no `localStorage` do navegador e da origem em uso, sob a chave `andarilho_fenda_2d_v1`. O jogo salva durante a partida e em transições relevantes. O formato v2 inclui os objetivos da missão e migra saves v1 válidos sem reiniciar combate ou recompensas. Uma passagem já aberta em um save antigo permanece acessível. Uma vitória, derrota ou nova partida encerra o salvamento daquela incursão. Não há sincronização de progresso em nuvem.

A gravação opcional destina-se a registrar testes e comentários do jogador. Abra **Gravar teste**, escolha o microfone e inicie a captura autorizada pelo navegador. Abrir esse painel pausa o combate; F8 marca um erro. O botão **Parar** permanece acessível se você voltar ao título. O vídeo e as marcações ficam disponíveis para salvar localmente. A lógica do gravador passou por oito testes automatizados; captura, mistura de áudio e reprodução do arquivo ainda precisam de homologação no navegador nesta versão.

## Estrutura e verificação

| Caminho | Responsabilidade |
| --- | --- |
| `web2d/engine.mjs` | Simulação, combate, ondas, terreno e salvamento |
| `web2d/game.mjs` | Canvas 2D, câmera, interface e integração |
| `web2d/animation.mjs` | Ciclos de movimento e poses, sem modificar a simulação |
| `web2d/blessing-ui.mjs` | Cartas, seis emblemas SVG e navegação |
| `web2d/magic-fx.mjs` | Fenda, chamas das ondas e do corte da espada |
| `web2d/input.mjs` | Teclado, mouse, controle e navegação de menus |
| `web2d/audio.mjs` | Música, efeitos e mistura para captura |
| `web2d/index.html`, `web2d/style.css` | Menu e interface |
| `web2d/assets/` | Sala, título, sprites e pivôs |
| `web2d/tests/` | Testes automatizados |
| `web/test-recorder.mjs`, `web/recorder.css` | Gravador compartilhado |
| `tools/build_web2d.py` | Empacotamento de `web2d/` e gravador em `dist/` |
| [Contrato de integração](web2d/CONTRACT.md) | Coordenadas e APIs entre módulos |

Para executar os testes do motor, áudio e gravador com Node.js:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
```

A publicação 2D empacota `web2d/` com o gravador compartilhado em `dist/`; o workflow usa `tools/build_web2d.py`. O pacote da revisão tem cerca de **4,5 MB** de conteúdo estático. Não há exportação de Godot nessa entrega. O build inclui uma identificação de conteúdo nos caminhos de módulos, estilos e imagens para evitar misturar arquivos de publicações diferentes no cache do navegador.

## Direção visual e histórico 3D

A [direção 2D](docs/DIRECAO_2D.md) registra a linguagem visual, as referências e os critérios de continuidade. Hades II e Celeste são influências declaradas de composição, legibilidade e resposta do movimento. O código, os personagens, os cenários e o áudio usados aqui são próprios do projeto; não foram importados desses jogos.

O trabalho 3D está preservado na branch [archive/3d-v0.2](https://github.com/emidionogueira1-wq/andarilho-da-fenda/tree/archive/3d-v0.2). O [README histórico 3D](docs/LEGADO_3D.md) reúne as instruções anteriores de Godot/Blender e os limites daquela versão. Os documentos anteriores sobre classes, biomas e modelos pertencem a esse histórico.

## Autoria e referências

Os sprites e cenários desta etapa foram produzidos a partir da direção e das referências autorais do projeto, com geração de imagem e revisão de enquadramento; os arquivos finais usados pelo navegador são WebP. A música e os efeitos são sintetizados pelo código local. O jogo não gera imagens nem chama serviços de voz durante a partida.

[Frontend Design](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md) e [Phaser Examples](https://github.com/phaserjs/examples) foram consultados como referências de direção e implementação. Não são dependências do piloto, e nenhum código ou pacote de arte desses exemplos foi incorporado.

A licença de redistribuição do código e da arte do jogo será definida pelo titular do projeto. A disponibilidade pública do repositório não substitui essa definição.
