# Validação da revisão 1.1 — controles, combate e memórias

Data: **29/11/2026**. Runtime: **1.1.0**. Build de conteúdo: **`9cc56f3224ec`**.

Esta revisão continua a campanha 1.0. O objetivo foi tornar o jogo utilizável pelo toque, diferenciar decisões de combate, ligar as recompensas aos objetivos da história e animar o protagonista da tela inicial. O roteiro resultante da revisão entre agentes está em [PROMPT_DIRECAO_DE_COMBATE.md](PROMPT_DIRECAO_DE_COMBATE.md).

## Resultado automatizado

Comando executado após integrar as três frentes:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
python3 tools/build_web2d.py --out dist
git diff --check
```

**199 testes aprovados; zero falhas, cancelamentos, ignorados ou pendências.** O empacotamento e a verificação de sintaxe passaram. O pacote contém **44 arquivos de runtime e 11.564.380 bytes**, além do manifesto e `.nojekyll`. A identificação de conteúdo nos caminhos mantém módulos e recursos da mesma revisão.

Os grupos cobrem:

- **Motor — 87 testes:** ataques das seis classes, liberação e cancelamento, custo reservado, aparada, colisão, altura, perigos, objetivos, portais, campanha, Oficina, recompensas e persistência. Os 18 casos novos verificam especificamente os papéis, o respiro entre ondas, as dez escolhas nos Selos e os saves v4.
- **Animação e apresentação de campanha — 21 testes:** preparação e liberação no relógio do motor, arma e corpo por classe, três cortes, flecha solta no instante do disparo, Fúria sem área de dano inventada, movimento reduzido e retomada de ação. A regressão de arredondamento executa seis atualizações reais a 60 Hz.
- **Entrada — 15 testes:** teclado/mouse/controle, foco e menus, incorporação dos comandos móveis, mira independente, normalização e limpeza de comandos. Tocar o Canvas não vira um ataque de mouse acidental.
- **Toque — 17 testes:** vários ponteiros independentes, movimento mais ataque e salto, captura, cancelamento, disponibilidade por recursos, orientação, tela cheia suportada ou recusada, retorno ao jogo e limpeza dos eventos.
- **Título animado — 7 testes:** regiões rígidas, limite de deformação, resolução, cadência, foco, movimento reduzido, carregamento tardio, troca completa de camadas e recuperação após erro.
- Os demais testes mantêm cobertura de interface da campanha, perfil permanente, áudio, cenário, efeitos e gravação opcional.

O percurso automatizado usa transições e regras reais, com eliminações aceleradas para alcançar todas as salas. **Não representa uma partida humana completa nem uma medição de duração ou equilíbrio.**

## Continuidade dos saves

O snapshot passa a v5, mantendo a chave externa `andarilho_fenda_2d_v1`. A progressão permanente continua em `andarilho_campaign_profile_v1`.

Foram preservadas seis amostras geradas pelo motor v4 publicado: painel de bênção aberto, poder já lançado, Selo restaurado, artefato na Oficina, runas parcialmente resolvidas e vitória. Os testes verificam a migração sem perder recursos, objetivos, inimigos ou recompensas. Um poder já liberado não é disparado outra vez. Uma escolha antiga aberta pode ser resolvida uma vez; as escolhas seguintes obedecem à nova cadência. Bênçãos antigas não são removidas por excederem dez.

No navegador da prévia também foi continuado um save existente: Guerreiro, segunda onda da primeira sala, vida máxima 170 e Vigor Ancestral já conquistado. A continuação preservou o progresso e permitiu jogar normalmente.

## Verificação pelo navegador

### Runtime integrado

A prévia serviu o pacote estático construído a partir do repositório. Foram usados controles reais da interface e teclado/mouse, sem comandos de depuração para alterar a simulação.

1. O menu carregou com versão 1.1.0.
2. O botão entrou em tela cheia e voltou ao modo normal; o rótulo acompanhou o estado real.
3. A partida salva foi continuada. Pausa e retorno conservaram a incursão.
4. Foram executados deslocamento, combo, poder principal, cura, Sombra e ativação da Fúria.
5. Os inimigos restantes da segunda onda foram eliminados. A terceira começou após o respiro, **sem abrir um painel de bênção**; o aviso mostrou a intenção do encontro.
6. O Eco do Vigia foi recuperado por F. O objetivo passou de 0/2 para 1/2 e pediu vencer as ondas restantes para despertar o Selo; a fala narrativa apareceu em português.
7. Não foram observados erros da aplicação nos registros de console inspecionados. Mensagens da extensão do ambiente foram separadas dos registros do jogo.

Esta sessão manual não percorreu novamente os onze ambientes nem concluiu o chefe final. Essa rota e o encerramento foram verificados em simulação e tinham validação anterior documentada em [VALIDACAO_CAMPANHA.md](VALIDACAO_CAMPANHA.md).

### Protagonista da abertura

A arte aprovada foi separada em cenário e protagonista transparente. O módulo `title-scene.mjs` usa a cadência de atualização existente para respirar, mover cabelo/capa e ajustar a espada. As imagens de origem são estáticas; não se trata de uma nova sequência de poses desenhadas. Rosto e antebraço–mão–espada são grupos rígidos. Os prompts e a proveniência constam em [TITULO_ANIMADO_ASSETS.md](TITULO_ANIMADO_ASSETS.md).

A troca de camadas só ocorre após o desenho completo, preservando a ilustração anterior se um recurso não carregar. O Canvas decorativo não recebe cliques nem foco. O limite é de 24 desenhos por segundo, DPR 1,5 e 1,6 milhão de pixels. O movimento pausa durante a partida, sobreposições e perda de foco; com preferência de movimento reduzido, a composição fica estática. Isso limita o trabalho do desenho, sem afirmar desempenho medido em aparelhos físicos.

Na prévia, o título composto carregou, o painel Controles abriu e fechou e a incursão salva pôde ser continuada. A opção Voltar ao início retornou ao protagonista. Não foram observados erros da aplicação nos registros inspecionados. A inspeção encontrou pequenas linhas entre recortes da malha; a margem de amostragem foi corrigida e a composição ficou contínua na nova captura.

A malha final usa 200 triângulos. Um ajuste na distribuição das células corrigiu o esticamento da roupa ao mover a espada; as mesmas asserções de geometria passaram sem relaxar os limites. A composição final foi inspecionada em 1363×936 e 667×375. Duas capturas sucessivas confirmam mudança nos pixels do herói, com a região de fundo de comparação estável.

- [Título, quadro A](evidencias/andarilho-110-titulo-a.jpg) e [quadro B](evidencias/andarilho-110-titulo-b.jpg).
- [Título horizontal em 667×375](evidencias/andarilho-110-titulo-667.jpg), inspecionado por iframe.

### Layout móvel

O navegador remoto impediu o uso de DevTools por política do ambiente. Não foram alteradas configurações ou permissões para contornar essa restrição.

A inspeção visual usou uma página temporária de QA com iframes de dimensões CSS reais: **844×390**, **667×375** e **390×844**. Na cópia do jogo dessa página, a única alteração comportamental foi `forceTouch: true` para deixar os controles visíveis. Os demais módulos, dados, estilos e imagens vieram do build. Teclado e menus foram operados normalmente; **não houve emulação de dedos nem teste em Android/iPhone físico**.

Foram conferidos o direcional esquerdo, o conjunto de ações à direita, energia/recarga, a guarda de orientação em retrato e os painéis roláveis. A disposição deixa a parte central disponível para o combate, embora o conjunto completo de ações ocupe espaço significativo no lado direito de telas pequenas.

Dois problemas visuais encontrados foram corrigidos e revistos:

- A missão invadia a área de Pausa/Tela cheia em 667×375. Agora a coluna de texto reserva o espaço das ferramentas e pode quebrar linhas.
- Tela cheia cobria a terceira carta ao rolar. Nos menus móveis, o botão tem 44×44 pixels com nome acessível, e a área rolável começa abaixo da faixa de ferramentas. O texto “Como usar” permanece com 14 pixels.

As páginas de Bênçãos e Diário no QA foram **fixtures declaradas**, com os componentes e dados reais. Serviram para conferir leitura e rolagem; não foram apresentadas como recompensas conquistadas durante a sessão manual. Esse QA não integra o manifesto nem a publicação.

| Evidência | O que mostra |
| --- | --- |
| [andarilho-110-layout-667.jpg](evidencias/andarilho-110-layout-667.jpg) | Partida em viewport 667×375, com controles visíveis, Sombra e Fúria; entradas realizadas por teclado |
| [andarilho-110-bencaos-667.jpg](evidencias/andarilho-110-bencaos-667.jpg) | Fixture de cartas após rolar até “Como usar” e “Receber bênção”, sem sobreposição do botão superior |
| [andarilho-110-retrato.jpg](evidencias/andarilho-110-retrato.jpg) | Guarda visual para girar o aparelho em viewport 390×844 |

## Mudanças de ritmo e seus limites

A campanha nova tem **dez escolhas nos Selos**, em vez de 22 painéis entre ondas. Cada escolha liga a memória restaurada a uma técnica e explica sua aplicação. As ondas prosseguem após 0,9 segundo, preservando os ganhos limitados de 12 de vida e 30 de energia entre a primeira/segunda onda e a seguinte. O Diário conserva os poderes adquiridos na incursão.

Os papéis diferenciam pressão e resposta: desviar de uma investida fixa, sair de uma marca, interromper quem protege um aliado, flanquear a guarda e aproveitar uma recuperação. As contagens permanecem **167 adversários na rota principal e 170 com a Oficina**. As funções compartilham os quatro tipos ilustrados anteriores; não são sete famílias de arte novas.

A coreografia usa os atlas existentes de vinte poses por corpo e acrescenta gestos, trajetórias do equipamento e sincronização. Não foram produzidos novos desenhos intermediários ou um esqueleto animado completo. A fluidez percebida continua sendo um critério visual, além dos testes de relógio e geometria.

Reduzir recompensas e alterar a composição modifica o equilíbrio da incursão. Preservar HP, dano base, recuperação e contagens não comprova que a dificuldade total ficou idêntica. **Não há homologação de 20 horas de conteúdo variado.** Planta exclusiva por sala, mais animações desenhadas e novos conteúdos permanecem trabalhos de expansão.

Tela cheia e trava de orientação dependem do navegador. Quando não há suporte, o jogo explica o limite e mantém a opção de jogar na horizontal. Multitoque físico, conforto com os polegares, desempenho sustentado em aparelhos modestos, Safari/iOS e controles físicos ainda precisam de testes nos respectivos dispositivos.

## Publicação

A revisão foi publicada em **29/11/2026** pelo fluxo existente do GitHub Pages.

- Commit de runtime: `8c42ceea662989b3592924d6b8d7a3d356da2f0a`.
- [Execução do GitHub Actions 46285957910](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46285957910): **concluída com sucesso**, incluindo build e deploy.
- O log do build confirmou **199 testes aprovados, zero falhas** e os mesmos **44 arquivos / 11.564.380 bytes** do pacote local.
- [Endereço público verificado](https://emidionogueira1-wq.github.io/andarilho-da-fenda/?v=1.1.0).

A página pública apresentou a versão **1.1.0**, o módulo `game.mjs?v=9cc56f3224ec` e o Canvas do protagonista visível após a troca completa das camadas. Foi continuado o save anterior de Arqueiro da Fenda: a entrada conservou vida 79/105, três frascos, Fúria 21% e a primeira onda. Pausa e Voltar ao início funcionaram. A abertura ficou disponível para o teste do usuário. Não foram observados erros da aplicação no console inspecionado; os avisos da extensão do ambiente foram separados.

![Abertura da versão 1.1 no endereço público](evidencias/andarilho-110-publicado.jpg)

Esta captura é um quadro do título animado. A comparação de movimento fica nos quadros A/B da prévia, e a validação de geometria e suspensão consta dos sete testes específicos. A publicação não transforma a inspeção de layout em um teste de aparelho móvel físico.
