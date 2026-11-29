# Lore e língua — primeiro piloto

Revisão de 29/11/2026 · camada narrativa inicial da versão `0.2.0-dev`.

Esta entrega acrescenta uma língua autoral curta, oito falas contextuais e legendas em português à incursão existente. As vozes são **vocalizações experimentais sintetizadas por formantes**, não TTS natural, gravação de atores ou dublagem final. Nenhuma missão ou sala nova foi criada nesta etapa.

## Premissa narrativa

Os guardiões élficos mantinham uma rede de limiares por meio da essência: lembranças capazes de tomar forma. O Santuário preservava as origens, as Forjas fixavam os selos na pedra, a Cripta guardava os ecos e o Trono organizava os caminhos entre eles. Quando a rede se rompeu, as lembranças começaram a repetir suas últimas ordens. Os guardiões passaram a defender passagens que já não compreendiam.

O Andarilho atravessa esses lugares para recompor os vínculos. Sua Sombra Guia é um fragmento de memória que ainda reconhece a direção de volta. Ela pode sustentar o corpo por algum tempo, mas precisa recuperar sua energia. A essência recolhida permite que algo da tentativa sobreviva ao retorno; as bênçãos são formas transitórias assumidas durante a travessia.

O Arquiteto participou da criação dos selos. Sua prova examina quem deseja usar o poder da Fenda sem apagar as memórias que o mantêm. O artefato concedido ao vencedor é uma autorização para atravessar os vínculos antigos. Já os Guardiões Rúnicos seguem sua ordem fragmentada: impedir a passagem a qualquer custo.

Vencer o último guardião permite selar a ruptura principal. As cicatrizes da rede permanecem como desafios de Corrupção, separados da conclusão inicial. Essa premissa conecta as mecânicas atuais; uma narrativa extensa, personagens adicionais e missões continuam sendo produção futura.

## Maviri

**Maviri** é o nome de trabalho desta língua ficcional. O vocabulário e as frases foram compostos para este projeto; não foram adaptados de dicionários ou falas de Tolkien, Hollow Knight ou Valiriano. É um sistema pequeno para dar consistência às falas iniciais, não uma língua completa.

### Fonética proposta

- Cinco vogais: `a`, `e`, `i`, `o`, `u`, pronunciadas de forma estável, sem nasalização. Como aproximação para falantes de português: “a”, “ê”, “i”, “ô”, “u”.
- Sílabas simples, predominantemente consoante + vogal. Duas vogais consecutivas, se surgirem em expansões, devem ser pronunciadas separadamente.
- `k` sempre representa o som de “casa”; `t` e `d` permanecem secos, sem virar “tch” e “dj”; `r` representa uma batida breve da língua; `v`, `m`, `n`, `s` e `z` mantêm valores estáveis.
- Acentuação lexical proposta na penúltima sílaba: **MA**-vi, **ZU**-ra, **KE**-ta, **VE**-mi. Partículas monossilábicas não recebem ênfase própria.
- O sintetizador atual aproxima vogais por ressonâncias e consoantes por excitação sonora/ruído. Ainda não reproduz articulação, coarticulação ou prosódia naturais; a descrição acima também serve de direção para uma voz futura.

### Gramática mínima

A ordem básica é sujeito–objeto–verbo. No imperativo, o sujeito é omitido: `Keta pavi` significa “atravesse o limiar”. Com verbo intransitivo, sujeito–verbo basta: `Mavi neri`, “a memória retorna”. A partícula `ki` nega o verbo que vem em seguida. `ta` marca resultado concluído. `X ri Y` indica posse, “X de Y”; a cópula pode ficar implícita em uma frase nominal.

As raízes não mudam por gênero. O contexto e as partículas indicam os participantes. A tradução portuguesa privilegia uma frase natural sem acrescentar objetivos que não existam no jogo.

### Léxico inicial — 20 raízes

| Raiz | Sentido | Raiz | Sentido |
|---|---|---|---|
| mavi | memória, origem | zura | fenda |
| keta | limiar, portal | navo | caminho |
| sevi | sombra | kori | luz |
| tavu | vida | nima | essência |
| daku | chave | venu | selo; selar |
| peka | pedra | rava | chama |
| senu | eco | kavu | coroa |
| temi | guardar, proteger | pavi | atravessar |
| zeki | romper | vemi | lembrar |
| zavu | escolher | neri | retornar |

Partículas e pronomes: `mi` = eu; `va` = você; `ki` = negação; `ri` = posse/de; `ta` = resultado concluído. Não são contados entre as 20 raízes.

## Falas integradas

| Contexto e falante | Maviri | Legenda em português |
|---|---|---|
| Santuário · Eco do Santuário | Mavi vemi. Navo zavu. | Recorde suas origens. Escolha seu caminho. |
| Entrada/retomada · Sombra Guia | Keta pavi. Tavu temi. | Atravesse o limiar. Preserve sua vida. |
| Chave obtida · Andarilho/Andarilha | Daku venu zeki. | A chave rompe o selo. |
| Entrada na prova · Arquiteto da Fenda | Nima zavu. Mavi ki zeki. | Escolha sua essência. Não rompa a memória. |
| Artefato e retorno · Eco do Arquiteto | Venu ri va. Keta pavi. | O selo agora é seu. Atravesse o limiar. |
| Encontro com chefe · Guardião da região | Mi keta temi. Va ki pavi. | Eu guardo o limiar. Você não passará. |
| Vitória final · Sombra Guia | Zura ta venu. Mavi neri. | A Fenda está selada. A memória retorna. |
| Retorno após encerramento · Sombra Guia | Tavu neri. Navo ki zeki. | Retorne à vida. Não abandone o caminho. |

“Recorde suas origens” é a tradução contextual de “lembre a memória”; “não abandone o caminho” é a forma idiomática de “não rompa o caminho”. A fala de retorno também pode acompanhar o encerramento voluntário de uma incursão.

## Comportamento no jogo

O áudio aguarda um gesto de teclado, mouse ou botão de controle. A abertura automática do menu não inicia música nem voz. As falas são geradas sob demanda e armazenadas em memória para reutilização; não há chamada de API de voz ou download de modelo.

As legendas exibem o falante, a frase em Maviri e a tradução portuguesa, na parte inferior central, acima dos controles. Permanecem por pelo menos quatro segundos para permitir leitura, mesmo quando a vocalização termina antes. O painel não recebe cliques e não pausa o jogador. A identificação do Guardião acompanha o chefe do bioma; a fala da chave acompanha o gênero selecionado.

Vozes usam o canal de efeitos e respeitam seu volume e o silêncio geral. **As legendas aparecem independentemente do volume**, inclusive com o áudio silenciado. Ao abrir menu ou escolher bênção, uma fala em andamento é suspensa e volta à fila; ao fechar o painel, pode ser repetida desde o começo. Transições de mapa limpam falas antigas para não apresentar diálogo fora de contexto.

A implementação não usa sincronização labial, atuação emocional nem vozes humanas. Os narradores podem ser entendidos como ecos: o nome na legenda identifica quem fala, mesmo sem um personagem em primeiro plano.

## Validação desta camada

A importação do projeto passou após a integração. O grupo de fluxo continuou aprovado em **39/39**. Um smoke test nativo gerou as oito vocalizações e verificou dados de áudio e duração; as durações observadas ficaram entre **1,42 e 2,19 segundos**. Também confirmou que, antes do desbloqueio por gesto, a música ainda não tinha stream e o áudio permanecia bloqueado.

Outro smoke test abriu os resultados de derrota e vitória com a árvore pausada e confirmou fala ativa e legenda visível em ambos. Com silêncio geral ativado, a legenda continuou visível e a voz permaneceu parada. A atualização das falas ocorre antes da interrupção do processamento por pausa; o modal de resultado é permitido explicitamente.

Essa verificação não avalia naturalidade ou inteligibilidade. A escuta e a leitura das legendas durante a build Web continuam sendo parte do teste de navegador. A vocalização do piloto deve ser apresentada como experimental.

## Arquivos e evolução

O léxico e os diálogos ficam em [rift_lore.gd](../scripts/world/rift_lore.gd). A síntese e o controle de áudio ficam em [rift_audio.gd](../scripts/world/rift_audio.gd); a fila contextual em [test_world.gd](../scripts/test_world.gd); e o painel de legendas em [rift_ui.gd](../scripts/ui/rift_ui.gd).

Para evoluir, primeiro aprovar pronúncia e identidade sonora de uma fala. Depois substituí-la por gravação dirigida ou síntese mais expressiva, preservando os IDs, a tradução, os controles de volume e o comportamento das legendas. Expandir o léxico somente quando houver um novo contexto narrativo definido, mantendo um glossário de origem e evitando frases que contradigam as regras do mundo.
