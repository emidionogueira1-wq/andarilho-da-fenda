# Direção de combate — Andarilho da Fenda

## Objetivo e estado desta revisão

### Correção 1.1.1 — empunhadura e braço contínuo

O relato do usuário sobre a espada cobrindo a mão revelou dois problemas: o equipamento era desenhado inteiro sobre os dedos, e as trocas de poses deslocavam a empunhadura de uma vez. Os pontos de mão dos dois corpos foram conferidos visualmente; a recuperação feminina, por exemplo, apontava para o cinto.

Na versão 1.1.1, o cabo da espada usa um pivô central e escala compatível com a palma, com os pixels originais dos dedos restaurados em primeiro plano. Nos ataques e poderes do Guerreiro, a ilustração de espera fornece torso e dois segmentos do braço. `sword-rig.mjs` calcula ombro, cotovelo, pulso e mão a cada instante do relógio da ação, preservando os comprimentos e o sentido da dobra do cotovelo. A espada acompanha a mão resolvida; o braço original é removido do torso antes do desenho. A cabeça, os pés e o torso não são dissolvidos entre duas imagens.

Os três golpes mantêm trajetórias distintas e voltam à mesma postura neutra. O contato coincide com `attackReleaseAt`; dano, alcance, consumo de recursos, fila de combo e salvamento continuam sob as regras existentes. As outras classes e os atlas sem rig usam transições curtas entre conjuntos completos de corpo e equipamento. A opacidade final é aplicada depois da composição, inclusive durante ferimento e rastros.

Uma tentativa intermediária de dissolver também o Guerreiro foi rejeitada na inspeção porque duplicava rosto e espada. O braço articulado reutiliza recortes da arte existente: não são desenhos intermediários novos nem um esqueleto completo de corpo inteiro. Ver [VALIDACAO_1_1_1.md](VALIDACAO_1_1_1.md).

### Base da revisão 1.1

Transformar a intenção do usuário — ataques com corpo, peso e identidade, especiais reconhecíveis e uma Suprema visível — em ações concretas para o jogo ilustrado em Canvas2D. A comparação com Hades, Summoners War: Sky Arena e Silksong orienta a conversa; os personagens, nomes, desenhos e a coreografia deste projeto são próprios.

Esta revisão reutiliza os dois atlas autorais de vinte poses. Acrescenta cronologia por classe, transformação moderada do corpo, movimento independente dos equipamentos e efeitos locais. Não produziu desenhos intermediários, rig esquelético ou animação integral nova para cada poder. Os testes automatizados descritos ao final verificam o contrato e as chamadas Canvas; a qualidade percebida depende da revisão visual no jogo.

## Discussão real entre as frentes

As decisões abaixo resumem mensagens efetivamente trocadas durante esta rodada, sem simular uma conversa de estúdio.

| Frente | Diagnóstico ou contraponto | Decisão aplicada |
|---|---|---|
| Apresentação de combate (`arte3d_pipeline`) | Os poderes diferentes estavam reaproveitando a mesma sequência de quatro poses, e a arma variava quase linearmente ao longo da ação. | Ler a cronologia do motor, escolher poses por classe/poder e separar a preparação da liberação. |
| Motor (`arquitetura_execucao`) | A apresentação precisava conhecer o instante real de emissão; atrasar apenas o desenho faria o dano chegar antes do gesto. | Adicionar `attackReleaseAt` e `attackSerial`; liberar o efeito no motor e reservar custos desde a preparação. |
| Interface e leitura (`design_producao`) | A Suprema é Fúria, não uma explosão ofensiva; mãos pequenas e detalhes encobertos pelos dedos são sinais fracos no celular. | Separar ativação de aparência sustentada; usar silhueta e contraste próximos do corpo; manter a telegrafia inimiga acima dos efeitos do herói. |
| Integração e revisão (`root`) | O gesto não deve afastar a imagem dos pés e da colisão; onda clara pode esconder um aviso inimigo. | Limitar transformações e desenhar avisos depois dos efeitos. Integrar `drawHeroCastGround` e a opção `reducedMotion`. |
| Motor + apresentação | Receber dano não cancela o poder. Suspender toda a animação enquanto `hurtTimer` estiver ativo esconderia uma liberação válida. | A ação continua visível; o ferimento usa um lampejo sobre ela. Esquiva, morte e transição encerram a ação conforme as regras do motor. |

O trabalho foi dividido por propriedade de arquivos: motor e regras, apresentação, interface e integração. A passagem de responsabilidade incluiu nomes de campos, tempos e comportamento de cancelamento antes da implementação dependente.

## Brief reutilizável para a próxima iteração

Produza o combate de um adulto élfico original, com armadura escura, cabelo prateado, capa azul-petróleo e detalhes rúnicos. Preserve a pintura 2D, os contornos e a escala anatômica aprovados. O personagem deve parecer executar o poder com o corpo: preparar o peso, conduzir a arma ou gesto, liberar o efeito e recuperar a postura. O movimento decorativo não pode alterar a posição de colisão nem representar uma investida que o motor não executa.

Antes de editar cada ação, registre estes sete itens:

1. **Intenção:** o que o jogador deve sentir e reconhecer — precisão, peso, descarga, proteção, vínculo ou impulso.
2. **Preparação:** silhueta, transferência de peso e direção anunciada antes da liberação.
3. **Corpo e equipamento:** pose disponível, inclinação, mão de apoio, trajetória da arma e retorno.
4. **Efeito real:** projétil, área, dano ou benefício que o motor realmente produz, no tempo `attackReleaseAt`.
5. **Recuperação e cancelamento:** quando a postura retorna e como a esquiva interrompe a ação.
6. **Efeitos visuais:** cor, desenho e intensidade que ajudam a leitura sem encobrir inimigos, chão ou rosto.
7. **Aceitação:** um estado visível e verificável no jogo, não apenas uma descrição ou um teste de código.

Não prolongue a preparação para caber uma animação mais vistosa. Se a pose disponível não comunicar a ação dentro do tempo acordado, reduza a coreografia ou proponha desenhos novos como trabalho separado. A simulação determina quando o dano acontece; o renderizador acompanha esse relógio.

## Cronologia e contrato de integração

Tempos em segundos, definidos para este projeto. Não foram extraídos dos jogos de referência.

| Ação | `attackKind` | Liberação | Duração total |
|---|---|---:|---:|
| Básico, golpe 1 | `sword` | 0,09 | 0,32 |
| Básico, golpe 2 | `sword` | 0,11 | 0,36 |
| Básico, golpe 3 | `sword` | 0,15 | 0,45 |
| Poder principal — E | `special` | 0,16 | 0,44 |
| Poder secundário — R | `lightning` | 0,10 | 0,32 |
| Suprema / ativação da Fúria — T | `ultimate` | 0,24 | 0,52 |

`sword` e `lightning` são identificadores técnicos legados: nas outras classes, o básico pode disparar flechas ou orbes e R pode lançar gelo, brasa ou proteção. O nome visível vem do catálogo da classe.

| Campo/API | Responsabilidade |
|---|---|
| `attackElapsed`, `attackDuration`, `attackTimer` | Relógio da ação mantido pelo motor. O renderizador nunca o incrementa. |
| `attackReleaseAt` | Instante de emissão do efeito, relativo ao início da ação. |
| `attackReleased` | Registro de liberação usado pelo motor; compatibilidade de apresentação para estados anteriores já liberados. |
| `attackSerial` | Identificador crescente da ação; não é contador de quadros. |
| `attackFacing` | Direção travada da ação para equipamento, gesto e emissão. |
| `pendingCost`, `pendingFury` | Reserva serializável de recursos durante a preparação. |
| `furyTimer` | Fúria realmente ativa; o brilho sustentado não depende de a barra estar cheia. |
| `sampleHeroAction(actor, options)` | Função pura que fornece fase, pose, transformação do corpo, arma e assinatura. |
| `drawHeroCastGround(context, actor, state, options)` | Marcas pequenas junto aos pés. Não representam alcance de dano. |
| `drawCampaignHero(..., {reducedMotion})` | Desenho do corpo, equipamento e efeitos locais, sem alterar regras. |

Durante E, R e Suprema, o básico não interrompe nem entra em uma fila escondida. A esquiva pode cancelar. Cancelar antes da liberação devolve o recurso reservado e remove a recarga daquela ação; depois da liberação, não há devolução. A mobilidade não é alongada para favorecer a apresentação. A Suprema somente ativa a Fúria na liberação.

A preparação ocupa o tempo anterior a `attackReleaseAt`. A pose de liberação dura até 65 ms, limitada também pelo tempo restante. Depois vêm acompanhamento e recuperação. O equipamento percorre a trajetória com interpolação; o corpo ainda troca desenhos discretos do atlas. Uma retomada no meio da ação usa os mesmos tempos gravados, sem reiniciar um ritual visual.

## Ações por classe

### Guerreiro Rúnico — precisão e corte

**Básico:** primeiro corte diagonal, segundo retorno em sentido distinto, terceiro extensão mais direta. A espada deve conduzir a leitura; o corpo inclina pouco e recupera o apoio. Não repetir a mesma rotação para os três golpes.

**Maré Rúnica, E:** recolher a espada, carregar o ombro e estender o braço para conduzir a onda que o motor emite em 0,16 s. A luz prepara a arma antes da emissão; a onda pertence ao sistema de projéteis. Na recuperação, o braço acompanha o corte e volta à prontidão.

**Raio Rúnico, R:** preparação mais contida, gesto apontado e breve extensão em 0,10 s. O encadeamento aparece nos alvos reais. Evitar uma grande roda de energia ao redor do herói.

**Suprema:** erguer a intenção do corte e acender dois traços junto aos ombros. Após 0,24 s, uma versão discreta desses traços indica Fúria ativa; não há dano adicional de ativação.

**Critério:** reconhecer os três básicos por direção da arma; distinguir onda e raio antes de observar o HUD.

### Guardião de Ferro — peso e guarda

**Básico:** martelo recua e desce; joelhos e tronco absorvem o peso. O escudo conserva uma silhueta frontal, sem girar junto com o martelo.

**Ruptura do Solo, E:** preparar alto, comprometer o martelo e comprimir a postura no impacto em 0,16 s. O motor produz a área e o atordoamento; a apresentação não desenha um alcance extra. A recuperação passa por uma pose baixa antes de voltar à guarda.

**Égide, R:** partir da guarda e avançar o escudo moderadamente em 0,10 s. A proteção real é governada pelo motor. O martelo permanece legível e não atravessa o rosto para ornamentar o gesto.

**Suprema:** firmar a guarda e formar contornos angulares junto ao tronco. A assinatura sustentada sugere resistência, sem afirmar uma nova barreira física.

**Critério:** escudo reconhecível em preparação, impacto e recuperação; corpo assentado em vez de um salto artificial.

### Arqueiro da Fenda — tensão e soltura

**Básico:** armar o arco, puxar a corda e soltar. A flecha na mão desaparece no mesmo instante em que o motor emite o projétil; a corda relaxa e o corpo recua poucos pixels.

**Chuva de Flechas, E:** preparação aberta, corda tensionada e liberação do leque real de cinco flechas em 0,16 s. O leque anuncia amplitude sem fazer o personagem girar inteiro.

**Flecha Perfurante, R:** corpo mais alinhado à mira, tensão concentrada e uma soltura seca em 0,10 s. O rastro acompanha a flecha real, sem uma segunda flecha decorativa prolongada na mão.

**Suprema:** pequenas formas de penas junto aos ombros, pulso na ativação e contorno mais fraco durante Fúria.

**Critério:** diferenciar corda puxada e solta sem HUD; nenhum projétil sair antes da soltura visual.

### Mago Astral — concentração e expansão

**Básico:** o cajado acompanha a emissão de orbes. A gema ganha intensidade na preparação, sem cobrir o rosto.

**Nova Astral, E:** recolher o centro do corpo, elevar discretamente a postura e abrir o gesto em 0,16 s. Os oito orbes reais comunicam a expansão; curvas finas junto ao corpo apenas reforçam a preparação. O deslocamento decorativo vertical permanece pequeno.

**Lança de Geada, R:** apontar o cajado e liberar o projétil em 0,10 s; a desaceleração pertence ao impacto no alvo. A animação volta ao repouso por uma trajetória curta.

**Suprema:** gesto ascendente e curvas quebradas nas laterais. Não simular voo, teleporte nem nova explosão de dano.

**Critério:** reconhecer expansão radial versus lançamento direcionado pela postura e pelo efeito real.

### Bruxo das Memórias — condução e vínculo

**Básico:** gesto assimétrico que conduz o orbe; o livro permanece abaixo da linha do rosto. Os elos ornamentais são curtos.

**Colheita de Almas, E:** abrir o grimório, recolher o braço e conduzir a onda espiritual em 0,16 s. O retorno de vida decorre do dano causado, não do aparecimento de fios decorativos.

**Vínculo Sombrio, R:** gesto curto de laçar em 0,10 s. A conexão e a maldição só devem destacar alvos realmente atingidos. Não desenhar uma linha permanente até um adversário que o motor não vinculou.

**Suprema:** fios curvos próximos ao tronco convergem e se aquietam. A assinatura sustentada é mais fraca que o pulso de ativação.

**Critério:** livro, rosto e mão principal não se encobrem; preparação legível no corpo, não apenas em caracteres minúsculos do livro.

### Herdeiro da Brasa — compressão e impulso

**Básico:** garras alternam o sentido do gesto, com inclinação mais incisiva e retorno rápido. A silhueta mantém os pés próximos da posição real.

**Coração Infernal, E:** comprimir em pose baixa e abrir o corpo em 0,16 s. A explosão e a queimadura são as do motor. No instante de liberação, no máximo duas pós-imagens muito fracas, a quatro e oito unidades, reforçam o impulso.

**Lança de Brasa, R:** apontar o braço e lançar em 0,10 s. O projétil produz sua explosão no impacto real. Não mostrar um avanço longo do corpo se não existir movimento correspondente no motor.

**Suprema:** partir de compressão baixa, abrir a silhueta e acender pequenas chamas laterais. Chamas sustentadas indicam Fúria ativa, sem sugerir dano de contato novo.

**Critério:** impulso visível sem um personagem fantasma cem pixels adiante; modo de movimento reduzido remove as pós-imagens.

## Inimigos: função e resposta legível

As funções reutilizam desenhos aprovados. Uma cor ajuda, mas forma e comportamento precisam comunicar a resposta.

| Função | Preparação e efeito real | Resposta que deve ficar clara |
|---|---|---|
| Duelista | Peso recuado antes de corte curto. | Espaçar, aparar ou aproveitar a recuperação. |
| Rompedor da Ruptura | Linha fixa; aviso de 0,62 s; deslocamento real por até 0,42 s a 660 unidades/s; recuperação de 0,95 s. | Sair de lado. O sprite não finge o avanço: acompanha a posição do motor. |
| Atirador da Fenda | Mira em linha e soltura de projétil. | Mudar de direção ou usar cobertura. |
| Gravador do Silêncio | Gesto de marca; círculo de raio 82, com aviso próprio de 0,9 s. | Sair da marca antes do impacto. |
| Cantor das Âncoras | Gesto sustentado e ligação com um aliado realmente protegido. | Atacar o cantor para remover o escudo associado. |
| Baluarte de Ferro | Guarda frontal e compromisso do golpe pesado. | Contornar, quebrar a guarda ou punir a recuperação. |
| Chefes | Poses e padrões próprios da fase atual. | Ler o formato do aviso e o intervalo entre ações. |

O aviso inimigo deve continuar visível sobre a onda, as partículas e a assinatura do herói. O corpo não pode ser a única pista quando o personagem ou a mão ficam sob os controles de toque.

## Critérios de revisão e limites

### Verificações automatizadas desta frente

`node --test web2d/tests/animation.test.mjs web2d/tests/campaign-renderer.test.mjs`: **21 testes passaram** nesta rodada. Os onze adicionais cobrem liberação, variantes de gesto, cancelamento, ferimento, retomada, limites de transformações, emissão do arco, geometria local da ativação e congelamento do relógio na pausa. Uma regressão usa seis atualizações reais do motor a 60 Hz para garantir que a flecha deixe a mão no mesmo quadro da emissão, mesmo quando a soma numérica resulta em `0.09999999999999999` em vez de `0.1`.

Limites programados: translação do corpo de até 10 unidades em X e 12 em Y; rotação de até 0,12 radiano; variação de escala de poucos pontos percentuais. `reducedMotion` reduz a transformação do corpo, remove pós-imagens e o movimento de elos, preservando a fase do poder. O renderizador não aplica dano, custo, colisão, teleporte nem recarga.

### Revisão visual necessária no jogo integrado

Capturar preparação, liberação e recuperação de E/R/T das seis classes, com um inimigo perto e outro aviso no chão. Conferir também espelhamento, corpo feminino, pausa, retomada, dano durante preparação, cancelamento por esquiva e celular horizontal.

O critério proposto pela frente de interface é reconhecer, em um quadro sem HUD, preparação versus liberação versus recuperação. Essa é uma meta de revisão, não um resultado comprovado pelos testes Node. A liberação deve coincidir com emissão/dano; o alvo e o aviso inimigo devem permanecer visíveis. Suprema pronta no botão e Fúria ativa no corpo precisam ter leituras distintas.

Os atlas não contêm vinte desenhos exclusivos de cada poder: são vinte poses gerais por corpo, incluindo locomoção, salto, guarda e quatro poses de ataque. A interpolação da arma e do corpo melhora o acompanhamento do gesto, mas não redesenha cotovelos, punhos, tecido ou uma transição completa entre quaisquer poses. Se a avaliação ainda mostrar recortes duros, o próximo trabalho artístico é um conjunto pequeno de intermediários específicos para as ações que falharem. Isso deve ser validado em uma classe antes de multiplicar a produção.

## Fontes oficiais e limite do que foi observado

Consulta realizada em 29/11/2026. Nenhum personagem, desenho, áudio ou código desses jogos foi importado.

- [Hades — Supergiant Games](https://www.supergiantgames.com/games/hades/): descrição oficial do jogo e catálogo de mídia, incluindo um Gameplay Showcase. Consultamos a página; não medimos quadros do vídeo nem jogamos uma partida por essa consulta. A direção de cadência e legibilidade deste brief é uma decisão nossa.
- [Hades II — Supergiant Games](https://www.supergiantgames.com/games/hades-ii/) e [The Olympic Update](https://www.supergiantgames.com/blog/hades2-olympic-update/): material oficial sobre jogo, armas/aspectos e variedade de encontros. Ajuda a formular objetivos de diferenciação, sem fornecer os tempos usados aqui.
- [Summoners War: Sky Arena — guia oficial de batalha, Com2uS](https://www.summonerswar.com/en/skyarena/game): a revisão de integração abriu os controles de explicação de habilidade e seleção de alvo. Foram observados descrição, ícone de martelo e destaque de alvo/vida/atributo. Ao tentar executar a demonstração, a mídia informou “Unable to play media”. **A animação do ataque não foi observada em execução.** Identidade por habilidade é uma inferência de direção a partir do guia e do pedido do usuário, não uma coreografia copiada ou medida.
- [Hollow Knight: Silksong — Team Cherry](https://hollowknightsilksong.com/): a página oficial apresenta ação acrobática, habilidades de seda, ferramentas e arte 2D. Consultamos descrição e material de divulgação; não validamos controles ou temporização em uma partida. A aplicação aqui é priorizar silhueta e movimento legível.
- [Web Game Foundations — OpenAI/game-studio](https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/web-game-foundations/SKILL.md): referência de organização entre simulação, apresentação, entrada e manifestações de recursos. Usada como referência de arquitetura, sem instalar um novo motor.
- [Game Playtest — OpenAI/game-studio](https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/game-playtest/SKILL.md): orienta verificar os verbos do jogo, estados visuais, obstrução da área jogável e interface em diferentes telas. Testes de chamadas Canvas não substituem capturas da execução real.
- [Handoffs — OpenAI Agents SDK](https://github.com/openai/openai-agents-python/blob/main/docs/handoffs.md): referência de delegação por especialidade e passagem explícita de contexto. A colaboração desta rodada já ocorreu no ambiente disponível; não foi necessário instalar o SDK.

Os repositórios externos servem como referências de processo. A licença de código de um exemplo não foi tomada como autorização automática para usar imagens, personagens ou áudio que o acompanham.
