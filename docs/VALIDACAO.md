# Validação — Andarilho da Fenda

Revisão de 29/11/2026 · versão de desenvolvimento `0.2.0-dev`.

Este relatório descreve o que foi exercitado no código atual e o que ainda depende de validação. Uma bateria automatizada aprovada não demonstra qualidade visual, equilíbrio, duração de campanha ou funcionamento em todos os navegadores.

## Resultado observado

Ambiente: Godot `4.7.2.stable.official.ed1daf0bf`, host Linux e execução nativa headless. O projeto usa o renderizador GL Compatibility. O runner foi executado novamente após a adaptação dos testes para `tests/`.

| Grupo | Resultado | Evidência reproduzível | O que o resultado permite concluir |
|---|---:|---|---|
| Combate | 49/49 | [combat_contract_test.gd](../tests/combat_contract_test.gd) | As condições de combate enumeradas pelo teste respeitam seus contratos de dano, estado e recurso. |
| Fluxo | 39/39 | [flow_regression.gd](../tests/flow_regression.gd) | As transições exercitadas de preparação, encontros, recompensas, retomada e encerramento produzem o estado esperado. |
| Travessia | 17/17 | [traversal_regression.gd](../tests/traversal_regression.gd) | O controlador real consegue percorrer as junções e passagens testadas nos quatro biomas. |
| Persistência nativa | 227/227 | [persistence_probe.gd](../tests/persistence_probe.gd) e [run_persistence.py](../tests/run_persistence.py) | Escrita, leitura em processos novos e recuperação das falhas injetadas preservam os dados esperados. |
| Contrato visual | 27/27 | [visual_contract_test.gd](../tests/visual_contract_test.gd) | Os modelos, equipamentos, clipes e estados visuais exercitados respeitam o contrato; não avalia qualidade artística. |
| Total de asserções | **359/359** | Relatórios dos grupos | Soma de verificações de contratos; não representa 359 sessões de jogo ou cobertura total do código. |

O preset e os arquivos de uma exportação Web foram produzidos no fluxo de integração. Em 29/11/2026, a [execução 46231192666](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46231192666), do commit `699fdf7517a12391128306657a94f9b7529b49c1`, concluiu construção e deploy com sucesso. A rotina repetiu fluxo, travessia e os seis testes Node do gravador, extraiu os modelos validados e exportou o jogo.

A [página pública](https://emidionogueira1-wq.github.io/andarilho-da-fenda/) respondeu HTTP 200 e exibiu a tela inicial. O clique para iniciar encontrou a mensagem de recurso ausente **WebGL2** no navegador remoto de QA. O motor não iniciou nesse ambiente; não houve teste de partida por comandos manuais, de áudio, captura real ou salvamento Web. Não foram alteradas as configurações de segurança do navegador. Essa limitação do ambiente não comprova falha no computador do jogador, nem autoriza afirmar compatibilidade sem teste.

## Como reproduzir

Pré-requisitos: Python 3.10 ou superior, Godot 4.7.2 e um host Linux ou WSL. Não é necessário instalar pacotes Python adicionais. A portabilidade verificada é entre caminhos de checkout nesse ambiente; o isolamento de perfil em Windows nativo e macOS ainda não foi validado.

Na raiz do projeto:

```bash
python3 tests/run_checks.py
```

O runner localiza o projeto a partir do próprio arquivo, importa recursos, executa os cinco grupos e informa a pasta dos relatórios. Por padrão, cria uma pasta temporária exclusiva. Não depende do caminho da máquina em que os testes originais foram escritos.

Para indicar o executável ou preservar evidências numa pasta escolhida:

```bash
python3 tests/run_checks.py --godot /caminho/para/godot --out /tmp/andarilho-validacao-revisao01
```

A pasta informada deve ser nova ou estar vazia. Para investigar apenas uma regressão depois da importação inicial:

```bash
python3 tests/run_checks.py --suite combat --skip-import
python3 tests/run_checks.py --suite flow --skip-import
python3 tests/run_checks.py --suite traversal --skip-import
python3 tests/run_checks.py --suite persistence --skip-import
python3 tests/run_checks.py --suite visual --skip-import
```

`--skip-import` só deve ser usado quando os recursos desse checkout já foram importados. A primeira execução após clonar ou receber novos GLBs deve incluir a importação.

### Isolamento e evidências

Cada grupo recebe `XDG_DATA_HOME` e `ANDARILHO_TEST_OUT` exclusivos. Os scripts recusam executar mutações se a pasta de usuário não corresponder ao isolamento esperado. A injeção de corrupção e falhas de gravação opera apenas no perfil de teste; não deve ser executada sobre o perfil do jogador.

O relatório principal `summary.json` contém versão do Godot, data UTC, resultados, caminhos dos logs e hashes SHA-256 dos principais fontes. Os grupos geram relatórios JSON e logs completos. Esse conjunto deve acompanhar a identificação de cada build avaliada.

Os quatro grupos iniciais foram reexecutados pelo runner portátil: 332/332. O contrato visual foi acrescentado depois e reexecutado separadamente: 27/27. Após a camada de lore/voz, importação e fluxo afetado foram novamente verificados, com 39/39; as verificações específicas dessa camada estão em [LORE_E_LINGUA.md](LORE_E_LINGUA.md). Não houve uma nova execução conjunta de todos os grupos após essa última camada.

O runner retorna código de saída diferente de zero para asserções reprovadas, relatório ausente ou erro de script detectado. Mensagens de falha de arquivo deliberadamente produzidas pela suíte de persistência são avaliadas pelas asserções correspondentes.

## Cobertura e limites dos grupos

### Combate — 49 verificações

Exercita atributos das classes; atualização de aparência sem cura gratuita; aplicação única do artefato; reinício dos modificadores; esquiva e invulnerabilidade; aparo frontal; defesa e vulnerabilidade pelas costas; alcance e direção do ataque; bloqueio por paredes; projéteis rápidos e obstáculos finos; escudo do veterano; recurso finito da Sombra; frascos; Fúria; dois saltos; ataque descendente; bênçãos; snapshots; cancelamento de conjuração; poderes das seis classes; emissão única de morte; mudança de fase do Guardião; e avisos prévios de ataques.

Há injeção de um evento de controle com índice de dispositivo 2. Isso verifica o mapeamento lógico; **não substitui um teste com controle Xbox 360 físico**, reconexão, zona morta e latência. Parte das verificações chama métodos diretamente e avança temporizadores de forma controlada.

### Fluxo — 39 verificações

Exercita pausa inicial; confirmação de classe/gênero/paleta; bloqueio de troca durante incursão; entrada no primeiro bioma; exigência da chave; uma bênção por sala; cristal consumido uma vez; Arquiteto em arena separada; artefato único e retorno; abertura do portal pelo chefe; encadeamento dos quatro biomas; transferência dos modificadores temporários; limpeza na vitória e derrota; guarda de 100%/60% da essência; liberação de Corrupção; encerramento voluntário de uma incursão salva; e volumes independentes.

Também verifica que o checkpoint conserva HP dos inimigos vivos e não recria um inimigo que já concedeu essência. As mortes são programáticas para examinar o fluxo; esse teste **não mede se um jogador consegue vencer os encontros de forma equilibrada**.

### Travessia — 17 verificações

Usa o Player real e `Input.action_press()` durante frames de física. Em cada bioma, sobe a escadaria, sobe e desembarca da escada vertical, confirma que o portão fechado impede a passagem e atravessa após sua abertura. A verificação adicional cobre a subida à arena do Trono.

Esse teste encontrou uma falha real: a rampa entrava no volume do piso elevado antes de alcançar sua altura, formando um degrau que prendia o personagem. As junções foram corrigidas e as 17 verificações passaram. Os inimigos são retirados da equação desse grupo para isolar a navegação; queda sob ataque, todas as bordas, câmera e rotas alternativas continuam exigindo QA de jogo.

### Persistência — 227 verificações

Executa um processo de escrita e oito cenários em processos novos: leitura principal; leitura pelo backup após corrupção; principal ausente; recuperação seguida de nova gravação; esquema principal inválido; falha na cópia do backup; falha na gravação temporária; e ambas as cópias corrompidas. Compara campos do perfil, incursão, aparência e checkpoint aninhado, além dos modificadores derivados de melhorias e amuletos.

Os arquivos principais e de backup do fixture são restaurados após a injeção de falhas. O cenário de falha de backup produz intencionalmente um erro de abertura de `.backup.tmp`; a aprovação depende de sinalizar a falha e preservar ambos os saves, não de silenciar essa mensagem.

O grupo testa o ramo nativo de [globals.gd](../scripts/globals.gd). **O ramo Web com armazenamento do navegador não está coberto por essa aprovação.**

## Avisos conhecidos

Execuções headless muito curtas emitiram avisos de objetos `AudioStreamPlaybackWAV`/`AudioStreamWAV` ao encerrar enquanto sons ainda estavam em reprodução. O diagnóstico verbose dessas execuções apontou recursos de áudio. Os grupos aprovaram suas asserções, mas esse resultado não deve ser descrito como “sem avisos”. Encerramento normal e sessões prolongadas devem confirmar a liberação de áudio no ambiente de distribuição.

## Próximas verificações obrigatórias para a distribuição Web

| Verificação | Procedimento de aceite | Situação nesta revisão |
|---|---|---|
| Publicação e tela inicial | Abrir a URL HTTPS retornada pelo deploy e confirmar a tela inicial. | Confirmado: deploy concluído, HTTP 200 e tela inicial visível |
| Carregamento real | Abrir a build por HTTP/HTTPS, concluir o carregamento e entrar na partida sem erro de script no console. | Bloqueado no navegador remoto por ausência de WebGL2; pendente em computador compatível |
| Jogabilidade completa | Vencer a sequência com comandos normais; repetir morte, retomada, trial e encerramento pelo menu. | Pendente |
| Persistência Web | Recarregar a página em encontros parciais, bênçãos pendentes e trial; reabrir o navegador e comparar os dados. | Pendente |
| Falha de armazenamento | Verificar a mensagem legível e a continuidade da sessão quando o navegador recusar o save. | Pendente |
| Áudio | Iniciar após interação, variar música/efeitos independentemente, silenciar e retomar foco. | Pendente |
| Teclado e controle | Navegar em todos os menus, escolher bênçãos, jogar, desconectar/reconectar o controle e verificar conflitos. | Pendente |
| Visual e câmera | Inspecionar silhuetas, animações, chão, colisões, transparências, portais e leitura de sinais sob combate. | Pendente |
| Desempenho | Registrar dispositivo, navegador, resolução, carga inicial, memória e tempos de frame em cenas de maior carga. | Pendente |
| Duração e equilíbrio | Sessões humanas instrumentadas, começando com perfil novo; publicar distribuição observada e condições do teste. | Pendente |

A matriz de navegadores e dispositivos deve ser definida antes de prometer compatibilidade. O escopo atual não inclui validação de interface touch nem multiplayer.

## Fontes internas e atualização

Os contratos estão em [player.gd](../scripts/player.gd), [enemy.gd](../scripts/enemy.gd) e [globals.gd](../scripts/globals.gd); as rotas e transições em [test_world.gd](../scripts/test_world.gd); as colisões modulares em [ruin_builder.gd](../scripts/world/ruin_builder.gd). O planejamento restante está em [ESCOPO_E_PRODUCAO.md](ESCOPO_E_PRODUCAO.md).

Após qualquer alteração que afete um contrato, executar o grupo correspondente. Antes de uma distribuição, executar a bateria completa, registrar os hashes e atualizar as pendências acima com evidências. Excluir `tests/` e os scripts de regressão do pacote de jogo distribuído.


## Validação do contrato visual

O teste [visual_contract_test.gd](../tests/visual_contract_test.gd) passou em **27/27 verificações de integração**, em Godot 4.7.2 headless. A evidência está em [results.json](../tests/evidence/visual/results.json) e [godot.log](../tests/evidence/visual/godot.log).

A verificação carrega os GLBs reais dos dois gêneros, reproduz os 15 clipes de cada herói e confirma que suas trilhas referenciam nós e ossos existentes. Também confere os seis conjuntos de equipamento, as três paletas aplicadas aos materiais, os mapeamentos de ataque e poder e os limites de reprodução dos clipes. As verificações são agrupadas; não representam 27 sessões humanas de jogo.

Os cenários de estado cobrem bloqueio mantido sem reiniciar a animação a cada frame, escada em movimento e parada, ocultação e restauração das armas, morte, reset e troca de modelo. Os cinco modelos de inimigos têm sete clipes próprios e usam fallbacks para ações adicionais; o teste verifica esses fallbacks e a preparação de ataque. Um modelo antigo sem cajado também é exercitado para conferir a espada de fallback.

A revisão corrigiu o bloqueio de animação infinito que persistia após trocar um modelo morto, a saída indevida da animação de escada durante atualização da locomoção e o uso de um ataque como fallback para a preparação defensiva de inimigos.

**Este resultado verifica a ligação entre código, recursos e estados. Não constitui QA visual em navegador**, avaliação de iluminação, leitura de silhueta, qualidade estética das animações ou desempenho Web. Essas pendências permanecem na matriz de distribuição acima.
