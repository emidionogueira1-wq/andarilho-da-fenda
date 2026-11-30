# Andarilho da Fenda

Aventura de ação **2D ilustrada**, versão **1.1.1**, feita em JavaScript, Canvas 2D e Web Audio. A campanha tem prólogo, quatro regiões, progressão permanente, encontros com chefes e um desfecho para a história dos nomes roubados. Esta correção ajusta a empunhadura da espada e articula o braço do Guerreiro para executar golpes contínuos. Os controles de toque, poderes, papéis inimigos, bênçãos dos Selos e abertura animada continuam disponíveis.

**[Jogar no navegador](https://emidionogueira1-wq.github.io/andarilho-da-fenda/?v=1.1.1)** · **[Repositório](https://github.com/emidionogueira1-wq/andarilho-da-fenda)**

O jogo roda sem conta, instalação ou serviços pagos durante a partida. O progresso fica neste navegador. Consulte a [validação da empunhadura e do braço, 1.1.1](docs/VALIDACAO_1_1_1.md), o [registro da revisão 1.1](docs/VALIDACAO_1_1.md) e a [validação da campanha anterior](docs/VALIDACAO_CAMPANHA.md) para conhecer os testes e os limites de cada entrega.

## Abertura animada

O protagonista da tela inicial respira, move as pontas do cabelo e a capa e ajusta discretamente a espada. O fundo e o herói são imagens separadas; rosto e conjunto antebraço–mão–espada recebem movimentos rígidos para preservar o desenho. A animação usa a ilustração aprovada, sem alterar os botões ou apresentar uma ação de combate nova.

O desenho é atualizado a até 24 quadros por segundo e suspenso ao abrir um painel, entrar na partida ou deixar a aba sem foco. A preferência de movimento reduzido mostra a composição estática. Se uma camada não carregar, a abertura original permanece disponível. A [documentação da arte do título](docs/TITULO_ANIMADO_ASSETS.md) registra os recursos, os prompts e os limites desse movimento por malha.

## A campanha

A Fenda devora os nomes que ligam as pessoas às suas lembranças. O Andarilho começa com o juramento de um Vigia e atravessa as ruínas para devolver as memórias aos Selos. Naev, Ilyra e Oren abrem o caminho até o primeiro nome perdido.

| Região | Passagens | Encontro principal |
| --- | --- | --- |
| Santuário das Marés Rúnicas | Santuário; Galeria dos Nomes Perdidos | Guardião Rúnico Corrompido |
| Forjas de Obsidiana | Cisterna das Brasas; Coro das Cinzas; Bigorna do Sol Partido | Ferrador do Sol Partido |
| Cripta dos Ecos | Limiar dos Ecos; Jardim Sem Voz; Observatório do Véu | Tecelã do Véu |
| Trono da Fenda | Ponte dos Juramentos; Coração das Memórias; Trono do Nome Vazio | O Nome Vazio |
| Desvio opcional | Oficina do Arquiteto | O Arquiteto da Ausência |

São **11 salas principais**, **33 ondas** e **167 adversários** na travessia principal. A Oficina acrescenta uma sala e três adversários. Os chefes de região usam padrões de duas fases; os ataques possuem avisos. As missões envolvem escutar memórias, quebrar âncoras, libertar vozes, girar mecanismos, recolher uma chave e ativar runas na ordem indicada. Fendas conectam as passagens e a última conclui a campanha.

As salas compartilham uma topologia de chão, escadaria e galeria elevada. A identidade de cada região vem da pintura, luz, adversários, perigos e objetivos; ainda não há uma planta exclusiva para cada sala. A câmera acompanha o jogador em um mundo de 2000 × 1250 unidades, mantendo os personagens legíveis.

**Esta é a primeira campanha completa e rejogável. Sua duração não foi homologada como 20 horas.** A quantidade de conteúdo, o tempo para terminar uma incursão e o tempo de progressão entre tentativas são medidas diferentes. Não há promessa de 20 horas de conteúdo inédito nesta versão.

## Preparação e progressão

O Santuário permite escolher entre **Guerreiro Rúnico, Guardião de Ferro, Arqueiro da Fenda, Mago Astral, Bruxo das Memórias e Herdeiro da Brasa**. As classes alteram vida, velocidade, arma visível, ataque, poder principal e magia secundária. Há protagonistas masculino e feminino, com as paletas Eclipse, Lunar e Astral.

As Essências conquistadas ficam guardadas ao terminar ou encerrar uma incursão. Elas compram melhorias permanentes de vida, dano, frascos e espaços de amuletos. Seis amuletos são desbloqueados ao avançar; até três podem ser equipados após melhorar os encaixes. Uma partida salva mantém a preparação com que começou; alterações no Santuário valem para a próxima tentativa.

Ao restaurar um **Selo**, escolha uma de três **Bênçãos Rúnicas**, de um conjunto de 24 efeitos. São dez escolhas na campanha nova; não há painel após cada onda, nem bênção extra no encerramento ou na Oficina do Arquiteto. A memória da sala contextualiza a escolha; cada carta explica como usar o poder, e o Diário conserva as bênçãos da incursão. As ofertas consideram a classe e o tema da região. Ricochete, esquiva explosiva, raio ao aparar, sangramento, queimadura, reserva de energia, cura e modificadores de Fúria têm efeitos reais. As bênçãos duram a incursão; entre ondas permanecem as pequenas recuperações de vida e energia.

A Sombra Guia recupera **2 de vida por segundo** enquanto está invocada e tem essência. Recolhê-la permite recompor a reserva. O Arquiteto guarda um artefato que fortalece movimento, vida e alcance da magia, além de reduzir o dano recebido do chefe final. Ao vencer a campanha, níveis de **Corrupção de 1 a 5** são desbloqueados progressivamente para novas tentativas.

## Combate e cenário

- Espada presa à mão, com os dedos desenhados à frente do cabo. O braço do Guerreiro usa duas articulações sobre a arte existente, com trajetórias contínuas para os três golpes e os poderes; o momento de dano continua determinado pelo motor.
- Combo de três golpes, direção ajustável durante a preparação e ondas de espada com bordas que se desfazem em magia.
- Pulo duplo, ataque aéreo, esquiva curta com invulnerabilidade, bloqueio e aparada.
- Arco, cajado, grimório, martelo/escudo e garras, com projéteis e poderes diferentes.
- Preparação, liberação e recuperação específicas por classe, sincronizadas com o dano. A esquiva cancela uma preparação e devolve o recurso reservado antes da liberação; após liberar, o custo permanece.
- Duelistas que flanqueiam, Rompedores com investida anunciada, Atiradores, Gravadores do Silêncio que marcam o chão, Cantores que protegem aliados e Baluartes com guarda frontal. As funções reutilizam as ilustrações aprovadas, com sinais de postura e cor.
- Fúria acumulada no combate para ativar a Suprema.
- Cobertura destrutível que bloqueia corpos, golpes e projéteis.
- Estruturas suspensas que caem após um aviso, atingindo jogador ou adversários.
- Perigos no chão com aviso visível e dano para ambos os lados.
- Portões, âncoras e objetivos que alteram o acesso à saída.
- Mapa da campanha, diário de memórias, prólogo, encerramento e créditos.
- Música ambiente e de combate, espada, magia, impacto e sinais sonoros sintetizados pelo código.

## Controles

| Ação | Teclado e mouse | Controle com mapeamento padrão Xbox |
| --- | --- | --- |
| Mover | WASD ou setas | Analógico esquerdo |
| Mirar | Mouse | Analógico direito |
| Ataque da classe | J ou clique esquerdo | X |
| Poder principal | E | Y |
| Magia secundária | R | RT |
| Suprema · exige Fúria | T | R3 |
| Pular / pulo duplo | Espaço | A |
| Esquivar | Shift | B |
| Defender / aparar | K ou clique direito | LB / LT |
| Frasco de cura | Q | RB |
| Invocar / recolher Sombra | C | Direcional para baixo |
| Interagir com objetivos | F | Direcional para cima |
| Pausar | Escape, Tab ou P | Start |

J seleciona a direção pelo movimento. Mover ou clicar o mouse devolve a mira ao cursor. Nos menus, Tab/Enter ou o direcional/A permitem escolher; B/Escape voltam. O menu de classes fecha após uma escolha. O ataque secundário está em RT; a Suprema está em R3 para preservar esse mapeamento solicitado nos testes.

No **celular**, jogue na horizontal. O direcional virtual fica à esquerda e as ações à direita. Segure Ataque para repetir o básico; arraste esse botão para mirar independentemente do movimento. Os dois poderes exibem o nome da classe, energia e recarga. Interagir aparece perto de um objetivo disponível. Girar para a vertical pausa a incursão e mostra a orientação para retornar à horizontal.

O botão **Tela cheia** entra e sai desse modo quando o navegador oferece suporte. A tentativa de travar a orientação é opcional: se o aparelho não permitir, gire-o manualmente. Um gesto do jogador libera o áudio; use **Ativar som** se o navegador o bloquear. Teclado/mouse e controle continuam disponíveis.

## Salvamento e gravação dos testes

O navegador guarda a incursão na chave `andarilho_fenda_2d_v1` e a progressão permanente em `andarilho_campaign_profile_v1`. O snapshot de incursão usa formato v5. Saves válidos v1/v2/v3/v4 passam por verificação e migração antes de serem continuados. Bênçãos já conquistadas são preservadas; uma escolha antiga que estava aberta pode ser concluída uma vez. O progresso 3D antigo não é importado.

A migração distingue uma vitória do piloto antigo de uma conclusão da campanha atual. A recompensa permanente é registrada uma única vez por incursão, evitando duplicação ao recarregar. Não há sincronização em nuvem: trocar de navegador ou limpar os dados do site pode remover esse progresso.

O botão **Gravar teste** abre a captura opcional da aba, com microfone e áudio do jogo quando disponíveis. O navegador solicita a autorização de captura. F8 marca um instante do teste; **Parar** gera o vídeo e um arquivo de marcações para salvar. A gravação não é enviada automaticamente e não cria acompanhamento ao vivo por esta conversa.

## Executar e verificar

Com Python 3 e Node.js disponíveis:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
python3 tools/build_web2d.py --out dist
python3 -m http.server 8000 --directory dist
```

Abra [http://localhost:8000](http://localhost:8000). Sirva `dist/` por HTTP/HTTPS; abrir `index.html` diretamente por `file://` não suporta os módulos e metadados usados pelo jogo. O empacotador reúne `web2d/` e o gravador de `web/`, confere a sintaxe JavaScript e grava `build-manifest.json` com tamanhos e hashes. As referências a recursos recebem um identificador de conteúdo para evitar misturar revisões no cache.

A publicação no GitHub Pages é feita por `.github/workflows/pages.yml`: testes, empacotamento e deploy. Não exige Godot, Blender, WebGL ou instalação de pacotes JavaScript para jogar.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `web2d/campaign.mjs` | Regiões, classes, missões, chefes, amuletos e narrativa |
| `web2d/engine.mjs` | Simulação, combate, perigos, objetivos e snapshot |
| `web2d/profile.mjs` | Melhorias, preparação e recompensas permanentes |
| `web2d/game.mjs` | Canvas, câmera, entrada, áudio e integração |
| `web2d/campaign-ui.mjs` | Santuário, classes, forja, mapa, diário e história |
| `web2d/campaign-renderer.mjs` | Corpos, paletas, armas, objetivos e perigos |
| `web2d/animation.mjs` | Ciclos sincronizados com deslocamento e fases de ação |
| `web2d/blessing-ui.mjs` | Cartas, emblemas e navegação das bênçãos |
| `web2d/blessings.mjs` | Efeitos, contexto, aplicação e ofertas por classe |
| `web2d/magic-fx.mjs` | Ruptura mágica, espada, raio e encadeamento |
| `web2d/environment-renderer.mjs` | Cobertura, estruturas, âncoras e portão |
| `web2d/input.mjs`, `web2d/audio.mjs` | Dispositivos de entrada e som |
| `web2d/touch-controls.mjs` | Direcional, múltiplos dedos, orientação e tela cheia |
| `web2d/title-scene.mjs` | Protagonista animado da abertura, camadas e movimento reduzido |
| `web2d/assets/` | Artes WebP, atlases e pivôs |
| `web2d/tests/` | Testes automatizados |
| `web/test-recorder.mjs` | Gravação opcional |
| `tools/build_web2d.py` | Pacote estático para publicação |

O [contrato de integração](web2d/CONTRACT.md), a [direção visual](docs/DIRECAO_2D.md), a [lore](docs/LORE_2D.md) e as [notas de arte/animação](docs/ANIMACAO_ASSETS.md) documentam o projeto. O [roteiro de direção de combate](docs/PROMPT_DIRECAO_DE_COMBATE.md) registra a revisão entre agentes, as referências consultadas e os critérios por classe. A validação das versões iniciais permanece em [VALIDACAO_2D.md](docs/VALIDACAO_2D.md).

## Autoria

Concepção e direção de **Emídio Nogueira**, com desenvolvimento assistido por IA. As artes foram produzidas para o projeto a partir de sua direção visual; armas, partículas e composição são integradas por código. Hades e Celeste são referências de legibilidade e resposta, sem importação de personagens, sons ou pacotes de arte desses jogos. As falas narrativas aparecem em português; dublagem em língua fictícia não está implementada.

O histórico 3D está preservado na branch [archive/3d-v0.2](https://github.com/emidionogueira1-wq/andarilho-da-fenda/tree/archive/3d-v0.2), com instruções em [LEGADO_3D.md](docs/LEGADO_3D.md). A licença de redistribuição do código e das artes será definida pelo titular do projeto.
