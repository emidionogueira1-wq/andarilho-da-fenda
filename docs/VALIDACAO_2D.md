# Validação — piloto 2D 0.3.0-2d

Registro de 29/11/2026. Esta revisão descreve o código local do piloto em `web2d/`.

**Situação:** passaram 39 testes Node: 22 do motor, 9 de áudio e 8 do gravador. O build estático também passou, com cerca de 1,6 MB de conteúdo. **Execução real no navegador, escuta, captura, CI e deploy 2D ainda pendentes.** Não foi confirmada uma sessão jogável publicada desta versão.

## Escopo verificado

O piloto tem uma sala ilustrada, um herói Eclipse masculino e três ondas de 4, 6 e 7 inimigos. Duas escolhas de bênção separam as ondas. O objetivo final é vencer o Guardião e alcançar o portal elevado. Não representa a campanha de 20 horas, as seis classes ou os quatro biomas do histórico 3D.

| Área | Evidência disponível | Limite da evidência |
| --- | --- | --- |
| Motor | 22 testes automatizados aprovados, nenhuma falha | Simulação sem interface ou navegador |
| Sintaxe JavaScript | `node --check` nos quatro módulos principais | Não prova funcionamento das APIs do navegador |
| Integração estática | Leitura de motor, renderer, input, áudio, HTML e CSS | Não substitui interação real |
| Arte e pivôs | 12 quadros do herói e 16 dos inimigos; retângulos e pivôs válidos nos WebP | Continuidade visual depende do renderer e do tempo dos quadros |
| Fluxos de UI | Correções de retorno ao menu e retomada de áudio incorporadas; áudio/controles disponíveis na pausa | Regressão no navegador pendente |
| Música e efeitos | Nove testes automatizados aprovados; síntese, volumes e medidor de saída implementados | Audição, permissões e retomada na execução publicada pendentes |
| Gravação | Oito testes automatizados aprovados; toolbar e gravador integrados | Captura, mistura, microfone e arquivo final ainda sem homologação 2D |
| Build estático | Empacotamento local aprovado, cerca de 1,6 MB, incluindo gravador compartilhado | Não demonstra publicação nem funcionamento no navegador |
| Publicação | URL/repositório preservados e workflow atualizado para o build 2D | CI e novo deploy não confirmados nesta revisão |

## Resultado dos testes automatizados

Comando da validação integrada na raiz do projeto:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
```

Resultado integrado informado pela etapa de implementação: **39 testes aprovados, 0 falhas**. O comando específico `node --test web2d/tests/engine.test.mjs` também foi executado na revisão documental: **22 testes, 22 aprovados, 0 falhas, 0 ignorados**.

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

Também foram removidos listeners duplicados do teste de áudio, unificada a chave de preferências de som e ligados os eventos de preparação de ataque e quebra de guarda. A pausa recebeu botões de áudio e controles, e o painel de áudio recebeu um medidor da saída real. Abrir o gravador pausa o combate; Parar permanece acessível ao voltar ao título durante a captura. Essas mudanças ainda precisam ser exercitadas na versão publicada.

A inspeção do combate confirmou as proteções previstas: a onda recebe a lista de inimigos já atingidos pelo corte e cada projétil conserva seus alvos atingidos; ataques inimigos usam um estado de liberação para evitar repetição.

## Roteiro pendente no navegador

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
- Deploy 2D: **pendente de confirmação**.
- CI do commit da migração: **pendente de confirmação**.
- Partida 2D publicada validada: **pendente**.

Após o deploy, registrar a execução/commit publicado e os resultados efetivamente observados. A publicação e os testes do piloto 3D descritos em [LEGADO_3D.md](LEGADO_3D.md) não validam esta nova implementação.
