# Validação — piloto 2D 0.5.0-2d

## Revisão 0.5.0 — 29/11/2026

A revisão responde ao novo teste do usuário: acompanhar inimigos durante os ataques, espaço maior, interação ambiental, outra magia e continuidade narrativa. A incursão passa a duas salas conectadas, com seis ondas, 32 adversários, quatro bênçãos e o arco do Vigia Naev.

**Verificação local:** 94 testes aprovados, zero falhas/ignorados. São 22 do motor, 12 de missão/migração, 20 de expansão, 5 de animação, 9 de desenho ambiental/magia, 9 de áudio, 9 de entrada e 8 do gravador. Sintaxe dos oito módulos principais válida, IDs HTML sem duplicatas, referências de runtime presentes e `git diff --check` sem erros.

O build publicado reúne **25 arquivos de runtime**, com **5.681.067 bytes** (cerca de 5,7 MB), além do manifesto. Identificação: `2db00bf8a39a`. Build e deploy concluíram com sucesso no [run 46275721351](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46275721351), commit de runtime `dd9b5ef0306860f14b3c55e08185f80d36dd76d4`. A incursão publicada foi concluída pelas entradas reais de teclado e mouse, conforme o registro abaixo.

| Mudança | Verificação realizada | Limite |
| --- | --- | --- |
| Direção da espada | Preparação pode acompanhar movimento/mira; direção liberada fica fixa; próximo golpe aceita nova direção | A sensação de controle físico precisa de retorno do jogador |
| Esquiva | Curva limitada ao cone; duração, distância, recarga e invulnerabilidade não aumentam | Não é teste com um Xbox conectado |
| Mira | Cursor é reprojetado quando a câmera anda; J encerra mira antiga de mouse; ataques em direções diferentes exercitados na partida | A troca de dispositivo e o controle físico têm cobertura automatizada, sem homologação física |
| Espaço | Geometria, spawns, alvos e navegação multiplicados por 1,25; tamanhos e velocidades base preservados | Não equivale a novo layout autoral para cada sala |
| Cobertura | Intercepta projéteis e golpes dos dois lados, inclusive no impacto que a destrói; NPC contorna; destruição e destroços observados no navegador | O bloqueio exato de todos os ângulos tem cobertura de simulação, sem percurso manual exaustivo |
| Pouso sobre objetos | Salto pousa no topo, recarga conserva apoio, saída/quebra devolvem queda ao piso | Correção do travamento identificado pela revisão independente |
| Estrutura suspensa | Aviso de 0,8 s, impacto único nos dois lados e destroços atravessáveis | Tempo de reação deve ser avaliado pelo jogador |
| Raio | Custo, recarga, colisão contínua, diferença de altura e um encadeamento livre de obstáculo | Desempenho e timbre não foram medidos por esses testes |
| Objetivos/expansão | Somente jogador quebra âncoras; grade/Nome/Selo respeitam ordem; duas salas acabam em 32 inimigos | Reutiliza os quatro arquétipos; não são dois biomas completos |
| Persistência | Saves v1/v2 validados antes da migração; v3 conserva sala, perigos, objetos, raio e recursos | LocalStorage segue restrito ao navegador/origem |
| Menu e história | Tab abriu a pausa e navegou até o Diário; fragmentos ocultos antes da coleta e três textos desbloqueados depois | Texto narrativo implementado; não há dublagem dos fragmentos |

### Correções encontradas durante a revisão

A segunda leitura detectou que um salto podia terminar dentro de uma coluna. O motor agora reconhece o topo dos objetos sólidos como apoio; há regressão cobrindo o roteiro exato reportado, a retomada do save e a saída/quebra da coluna. Também foram corrigidos Tab na pausa, que antes fechava o painel em vez de navegar entre botões, e a referência de câmera em telas largas, para não reduzir os atores ao ampliar o mundo.

### Publicação e execução 0.5.0

Versão e identificação dos módulos confirmadas no [jogo público 0.5.0](https://emidionogueira1-wq.github.io/andarilho-da-fenda/?v=0.5.0). Ambiente: Chrome remoto, janela de **1363 × 936**, teclado e mouse. O percurso usou somente os controles da interface; não houve injeção ou alteração do estado interno da partida.

| Fluxo | Resultado observado |
| --- | --- |
| Abertura, pausa e Diário | Novo jogo abriu o Santuário ampliado. Tab abriu a pausa; três Tab e Enter abriram o Diário. As três memórias estavam ocultas. Escape voltou à pausa e à partida. |
| Espada e magia | Cliques sustentados executaram combos, alternando alvos à esquerda, direita e em altura. E soltou a onda e R acionou o raio com indicador de recarga. Cura Q e Sombra C continuaram funcionando. |
| Ambiente | Colunas foram destruídas e deixaram destroços. Na Galeria, R atingiu a corrente: o aviso de impacto apareceu, o braseiro caiu e eliminou o arqueiro da escadaria. |
| Primeiro percurso | Três ondas e 17 adversários concluídos. Pacto da Fenda e Vigor Ancestral escolhidos; vida máxima passou a 155. F recolheu o Eco no oeste, depois restaurou o Selo em altura, completando 2/2. |
| Transição | A primeira Fenda levou à Galeria dos Nomes Perdidos, com missão 0/4 e âncoras 0/2. A vida passou de 94 para 125 e os frascos de dois para três. |
| Salvamento entre salas | Recarregar mostrou Continuar. A retomada preservou a segunda sala, as bênçãos, 125/155 de vida, três frascos e quatro adversários na primeira onda. |
| Segundo percurso | Três ondas de 4, 5 e 6 adversários concluídas. Lâmina Luminosa e Maré Rúnica foram as terceira e quarta escolhas da incursão. |
| Objetivos da Galeria | Ataques romperam cada âncora, atualizando 1/2 e 2/2. A grade abriu visualmente. F recolheu o Nome Perdido além da passagem, completando 3/4. |
| História | O Diário exibiu O juramento, As âncoras do esquecimento e Naev. As legendas corresponderam aos eventos de recuperação e restauração. |
| Encerramento | F restaurou o Selo, completando 4/4. Atravessar a Fenda abriu “Um nome voltou à luz”, com **32 adversários derrotados**. Voltar ao início retornou ao título sem incursão pendente. |
| Console | Nenhum erro de origem do jogo apareceu nos logs consultados. As mensagens da extensão do ambiente foram separadas. |

Evidências reais: [combate na Galeria](evidencias/andarilho-050-galeria-combate.jpg), [aviso da queda acionada pelo raio](evidencias/andarilho-050-raio.jpg), [Diário desbloqueado](evidencias/andarilho-050-diario.jpg) e [vitória com 32 adversários](evidencias/andarilho-050-vitoria.jpg).

**Limites:** a sessão confirma que o percurso pode ser concluído e que os novos fluxos principais funcionam. Não mede FPS, duração representativa ou sensação de um controle Xbox físico. A audição humana, a captura real de microfone/vídeo e diferentes equipamentos permanecem sem homologação nesta rodada. Pouso em cada objeto e todas as combinações de colisão não foram repetidos manualmente; os casos de regressão estão na suíte. As duas salas usam a mesma topologia e os quatro arquétipos existentes. As 20 horas de campanha continuam como meta, não como conteúdo entregue.

---

## Revisão 0.4.0 — 29/11/2026

A revisão responde ao teste do usuário: dificuldade e abertura aprovadas; prioridade para fluidez, bênçãos, missão e magia orgânica. O balanceamento não foi recalibrado. Foram acrescentados três atlas de movimento, seleção de poses por deslocamento, cartas ilustradas, O juramento do Vigia e efeitos de Fenda/espada.

**Verificação local concluída:** 60 testes aprovados, zero falhas/ignorados; sintaxe dos sete módulos principais válida; empacotamento de 21 arquivos de runtime com **4.523.802 bytes**, além do manifesto. Build e deploy concluíram com sucesso no [run 46273374464](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46273374464), commit `7afd0b991393a2fa1d46cefcc33528f117105007`, build `a5192a87b5be`. A versão pública foi carregada e concluída por controles reais de teclado e mouse no Chrome remoto, em 1363 × 936.

| Área nova | Evidência local | Limite |
| --- | --- | --- |
| Dificuldade preservada | STATS e WAVES comparados byte a byte; métodos de dano, movimento, IA e recompensa mantidos | Percepção e equilíbrio precisam da sessão do jogador |
| Animação | 5 testes: distância a 30/144 Hz, bloqueio, direção, salto, prioridade de combate, imutabilidade e reinício | Não é medição de FPS; poses do Guardião ainda precisam de refinamento |
| Missão e salvamento | 12 testes: ordem Eco/Selo, distância/altura, interação única, pausa, portal e migração v1/v2 | A simulação não confirma o enquadramento da UI |
| Bênçãos | Seis SVGs válidos; nomes/descrições do motor preservados; foco e callback revisados | Aparência completa depende do navegador |
| Magia | Funções determinísticas, objetos de jogo não modificados, Canvas restaurado e movimento reduzido respeitado | Não demonstra a aparência em movimento ou desempenho do equipamento |
| Fundo da Fenda | Imagem editada inspecionada; somente região lógica `(1105,0,390,335)` é composta sobre o cenário original | A geração alterou texturas fora da região; por isso o restante da imagem nova não é usado |

Uma revisão de integração também corrigiu a geração de rastros durante pausa e a instrução da Sombra, que descrevia uma cura/recarga passiva inexistente no motor. Essas correções não mudam atributos ou recursos.

### Execução completa da revisão 0.4.0

Foram concluídas as três ondas, com os 17 inimigos eliminados. O teste escolheu Pacto da Fenda com setas/Enter e Vigor Ancestral com clique; o segundo aumentou a vida máxima para 155. A interação F recolheu o Eco durante o combate, atualizando 1/2. Após o Guardião, o jogador subiu a escada, restaurou o Selo (2/2) e atravessou a ruptura. A tela de vitória informou o juramento cumprido e os 17 adversários. Voltar ao início funcionou.

O teste também exerceu salto, espada, especial, cura, Sombra, pausa e retomada. A continuação do save anterior carregou antes da nova partida. Não foram observados erros originados pelo jogo nos logs consultados; erros da extensão do ambiente foram separados. A captura real de microfone, o controle físico e a medição de desempenho permanecem pendentes.

Imagens reais da execução: [bênçãos](evidencias/andarilho-040-bencoes.jpg), [combate](evidencias/andarilho-040-combate.jpg), [Fenda aberta](evidencias/andarilho-040-fenda.jpg).

## Histórico da revisão 0.3.1-2d

Registro de 29/11/2026. Esta revisão descreve o piloto em `web2d/` e a versão publicada no GitHub Pages.

**Situação:** publicação e teste básico da partida confirmados. Passaram **43 testes Node**: 22 do motor, 9 de áudio, 8 do gravador e 4 de entrada. O build e o deploy passaram. O pacote contém 13 arquivos de runtime, totalizando **1.606.583 bytes**, além do pequeno manifesto. A vitória completa em sessão manual, a avaliação auditiva humana, o controle físico e a captura real permanecem pendentes.

## Escopo verificado

O piloto tem uma sala ilustrada, um herói Eclipse masculino e três ondas de 4, 6 e 7 inimigos. Duas escolhas de bênção separam as ondas. O objetivo final é vencer o Guardião e alcançar o portal elevado. Não representa a campanha de 20 horas, as seis classes ou os quatro biomas do histórico 3D.

| Área | Evidência disponível | Limite da evidência |
| --- | --- | --- |
| Motor | 22 testes automatizados aprovados, nenhuma falha | Simulação sem interface ou navegador |
| Sintaxe JavaScript | `node --check` nos quatro módulos principais | Não prova funcionamento das APIs do navegador |
| Integração estática | Leitura de motor, renderer, input, áudio, HTML e CSS | Não substitui interação real |
| Arte e pivôs | 12 quadros do herói e 16 dos inimigos; retângulos e pivôs válidos nos WebP | Continuidade visual depende do renderer e do tempo dos quadros |
| Fluxos de UI | Título, pausa, retorno ao menu, ajustes de áudio e continuação exercitados no navegador | Resultado final de vitória/derrota ainda sem sessão manual completa |
| Música e efeitos | Nove testes aprovados; sinal real no analisador durante música e teste de efeito isolado; mute zerou a saída | Qualidade auditiva e saída física do equipamento não avaliadas por uma pessoa |
| Gravação | Oito testes aprovados; painel abriu/fechou; controles retornaram ao jogo | Captura, mistura, microfone e arquivo final ainda sem homologação 2D |
| Entrada | Quatro testes da regressão de foco, além de movimento, salto, ataque e pausa exercitados no navegador | Controle físico ainda não testado |
| Build estático | Local e CI aprovados; referências de runtime versionadas por conteúdo | Desempenho não medido |
| Publicação | Build e deploy concluídos; versão 0.3.1 carregada e partida iniciada no endereço público | A duração e o equilíbrio dependem de sessões reais |

## Resultado dos testes automatizados

Comando da validação integrada na raiz do projeto:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
```

Resultado integrado observado: **43 testes aprovados, 0 falhas, 0 ignorados**. O mesmo conjunto passou no GitHub Actions. O motor responde por 22 casos; áudio por 9; gravador por 8; entrada por 4.

A suíte de 22 testes do motor cobre:

- Geometria da sala, continuidade da escada, paredes e perseguição até a galeria.
- Dois impulsos de salto, entrada antecipada do comando e tolerância ao sair da borda.
- Esquiva curta, invulnerabilidade durante sua janela e vulnerabilidade posterior.
- Onda atingindo vários alvos uma vez, sem somar o dano do corte da mesma ação no mesmo inimigo.
- Colisão contínua de projéteis, diferença de altura e bloqueio pela face da galeria.
- Especial com custo e recarga; progressão dos três golpes do combo.
- Redução de dano frontal pelo escudo e preparação do ataque do arqueiro.
- Pausa, recursos da Sombra e consumo de frasco.
- Três opções únicas por recompensa, duas bênçãos por partida e restauração da tela de escolha.
- Três ondas, Guardião e necessidade de alcançar o portal após vencer.
- Salvamento do estado de combate, rejeição de dados inconsistentes e reinício determinístico.

Os testes do motor usam a simulação diretamente; os testes de áudio e gravação verificam seus contratos em ambiente controlado. Eles não medem FPS, não verificam a imagem final, não executam controle físico e não demonstram áudio audível ou um vídeo capturado pelo navegador.

## Revisão estática de integração

Foram conferidos os imports e APIs consumidos em `game.mjs`, os IDs obrigatórios do HTML, os estados de menu e as chamadas de áudio. Não havia IDs HTML duplicados. A regra `[hidden]{display:none!important}` impede que painéis ocultos permaneçam bloqueando a interface.

A revisão encontrou e encaminhou duas correções prioritárias:

1. Após vitória ou derrota, o tratamento de resultado voltava a abrir o painel sobre o menu inicial. A atualização da UI agora respeita se há uma partida em exibição.
2. Ao voltar de uma aba oculta, a reativação do áudio exigia que o contexto já estivesse executando. A retomada do estado lógico foi corrigida para permitir a reconciliação do contexto de áudio.

Também foram removidos listeners duplicados do teste de áudio, unificada a chave de preferências de som e ligados os eventos de preparação de ataque e quebra de guarda. A pausa recebeu botões de áudio e controles, e o painel de áudio recebeu um medidor da saída real. Abrir o gravador pausa o combate; Parar permanece acessível ao voltar ao título durante a captura. O painel e o retorno aos comandos foram exercitados; a captura real ainda não foi homologada.

O teste publicado encontrou um caso que a revisão estática não detectara: conteúdo de um `details` fechado ainda informava retângulo e visibilidade no Chrome. O gravador oculto era tratado como menu ativo e bloqueava o teclado. A seleção da superfície agora rejeita ancestrais `details` fechados. Quatro testes de regressão cobrem o caso, e os comandos funcionaram no reteste publicado.

A publicação também podia conservar um módulo anterior no cache. O empacotamento agora aplica uma identificação de conteúdo a todas as referências locais de módulos, estilos e imagens. O pacote `c576f6220169` teve 12 referências locais verificadas; a abertura e os scripts versionados foram confirmados no navegador.

A inspeção do combate confirmou as proteções previstas: a onda recebe a lista de inimigos já atingidos pelo corte e cada projétil conserva seus alvos atingidos; ataques inimigos usam um estado de liberação para evitar repetição.

## Observações no navegador publicado

Ambiente: Chrome remoto, com janela observada em **1363 × 936**, usando teclado e mouse. As ações foram executadas pelos controles da página, sem alterar o estado interno da partida.

| Fluxo | Resultado observado |
| --- | --- |
| Abertura e sala | Título, arte do elfo, fundo ilustrado, herói, sentinelas, arqueiro, bruto, HUD e portal renderizados; versão 0.3.1 visível |
| Movimento e salto | D/W e Espaço produziram mudanças visíveis de posição e altura |
| Espada e onda | J e clique esquerdo produziram ataque, arco ciano e projéteis de onda |
| Dano e eliminação | Números de dano 14 e 33 apareceram; contador da primeira onda caiu de quatro para três adversários |
| Pausa | Escape e Tab permitiram interromper/retomar; ajustes de áudio acessíveis durante a pausa |
| Salvamento | Após eliminar um inimigo, recarregar mostrou Continuar; retomada conservou três adversários, 125 HP e três frascos |
| Retorno ao início | O título e as opções de navegação apareceram, com continuação disponível |
| Gravador | Painel abriu e fechou; instruções, microfone opcional e botões visíveis; retorno ao jogo liberou comandos |
| Console | Não foram observados erros do jogo nos logs consultados; mensagens da extensão do ambiente foram separadas |

O painel de áudio leu amostras reais depois do volume principal: música ligada apresentou RMS de aproximadamente **0,047**; silenciar levou a leitura a **0**. Com música em **0%** e efeitos em **90%**, Ouvir teste produziu aproximadamente **0,090** durante o efeito de aparo. A preferência de volume persistiu após recarga, e o painel durante a pausa mostrou saída ativa.

Essas leituras comprovam produção de sinal pelo navegador. **Não equivalem a uma avaliação auditiva humana** da trilha, do timbre da espada, da mixagem ou da saída física de um equipamento. A retomada após foco/visibilidade tem cobertura automatizada; uma sequência manual controlada entre abas não foi homologada nesta rodada.

## Roteiro para ampliar a validação

Os fluxos básicos acima foram exercitados. A tabela abaixo mantém os critérios completos a cobrir em sessões práticas; os 22 testes de simulação não substituem concluir as três ondas e atravessar o portal pela interface.

| Fluxo | Resultado a confirmar |
| --- | --- |
| Carregar e iniciar | Sala, herói e quatro tipos de inimigo sem erros de carregamento |
| Combater | Movimento, mira, combo, onda, especial, defesa, aparo, cura e Sombra |
| Percorrer o cenário | Pulo duplo, esquiva, escadaria e galeria coerentes com a arte |
| Pausar | Teclado, mouse e controle retomam sem entradas presas |
| Áudio | Desbloqueio por gesto, música, efeitos, volumes, mute e retorno após trocar de aba |
| Salvar e continuar | Recarga durante combate e na escolha de bênção preserva a incursão |
| Vencer | Três ondas, duas bênçãos, Guardião e chegada ao portal |
| Encerrar | Derrota/vitória permitem voltar ao menu e começar outra partida |
| Gravar | Consentimento, captura, som do jogo, microfone opcional, parada e arquivo reproduzível |
| Apresentação | Sprites inteiros, pés estáveis, HUD legível, enquadramento e fluidez no equipamento testado |

Registrar navegador, sistema, controles usados, resolução e resultado observado. Só registrar métricas de desempenho após medi-las.

## Publicação e atualização deste registro

O build usa `python3 tools/build_web2d.py --out dist`. Ele reúne o conteúdo de `web2d/` e os arquivos compartilhados `web/test-recorder.mjs` e `web/recorder.css`. A execução local e a publicação devem servir `dist/`, não apenas `web2d/`.

- URL mantida: [emidionogueira1-wq.github.io/andarilho-da-fenda](https://emidionogueira1-wq.github.io/andarilho-da-fenda/).
- Repositório: [emidionogueira1-wq/andarilho-da-fenda](https://github.com/emidionogueira1-wq/andarilho-da-fenda).
- Commit jogável: `8f335d138eabeb29de24901a3f77a381ad313d95`.
- [CI e deploy 46234656771](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46234656771): **concluídos com sucesso**.
- Partida 2D publicada: **teste básico confirmado**, conforme as observações acima.

Ainda precisam de sessão prática: vitória completa e portal; ritmo e dificuldade; continuidade das animações; qualidade auditiva; captura real e reprodução do arquivo; controle físico; diferentes resoluções e equipamentos. Não foi medida uma taxa de quadros nesta rodada. Controles de toque não estão implementados.

A publicação e os testes do piloto 3D descritos em [LEGADO_3D.md](LEGADO_3D.md) pertencem ao histórico preservado na branch `archive/3d-v0.2`.
