# Escopo e produção — Andarilho da Fenda

Revisão de 29/11/2026 · versão `0.2.0-dev`.

## Objetivo e estado atual

O objetivo é um roguelite de ação em **3D**, executável no navegador, com personagens élficos originais, combate responsivo, progressão permanente e uma jornada de duração substancial. A preferência expressa é preservar o 3D; 2.5D permanece uma alternativa caso uma restrição demonstrada de produção ou desempenho a torne necessária.

A entrega atual é uma base jogável com início, progressão e encerramento. Há uma incursão encadeada pelos quatro biomas e sistemas de combate, recompensas e salvamento integrados. **Não há evidência de 20 horas de conteúdo entregue.** A existência de quatro biomas, seis classes ou vários níveis de Corrupção não permite deduzir essa duração.

### O que está implementado

| Área | Implementação atual | Limite relevante |
|---|---|---|
| Personagem | Seis classes, gênero masculino/feminino e três paletas; alterações no Santuário. | Trocar classe não cria uma campanha nova com conteúdo exclusivo. |
| Combate | Ataques, esquiva, aparo/defesa, poderes, Fúria, cura, Sombra com recurso, salto duplo, ataque descendente e bênçãos. | Contratos automatizados aprovados; sensação, dificuldade e combinações exigem sessões humanas. |
| Inimigos | Sentinela, atirador, veterano com escudo, Guardião e Arquiteto; avisos prévios e fase adicional do Guardião. | Os chefes dos biomas usam a base do Guardião. Ainda faltam quatro confrontos com mecânicas exclusivas completas. |
| Mundo | Santuário e quatro biomas, chave no Oeste, galeria elevada no Leste, perigos, portão e portal de saída. | **Os quatro biomas compartilham a planta principal**, com variações de altura, cor, obstáculos e decoração. |
| Conteúdo de incursão | Até três encontros normais por bioma, um chefe por bioma e prova opcional do Arquiteto no primeiro. | É um conjunto inicial de encontros; não uma campanha longa nem um catálogo amplo de salas. |
| Recompensas | Uma bênção entre três por sala normal concluída, essência, artefato único, melhorias, amuletos e Corrupção. | Economia e necessidade de repetição ainda não foram calibradas com jogadores. |
| Salvamento | Perfil permanente e checkpoint de incursão; retomada de salas, recursos, objetivos e inimigos vivos. | Persistência nativa exercitada; persistência Web ainda requer teste no navegador. |
| Arte e áudio | Personagens e kit 3D piloto autorais produzidos por código, materiais, animações, VFX e ambiência/efeitos procedurais. | São **assets piloto**, sem equivalência demonstrada ao acabamento das imagens conceituais. |
| Lore e língua | Premissa ligada aos biomas, língua Maviri com 20 raízes e oito falas contextuais com legendas PT. | Vocalização por formantes experimental; não é TTS natural nem dublagem final. Ver [LORE_E_LINGUA.md](LORE_E_LINGUA.md). |
| Distribuição | Projeto Godot, preset e arquivos de exportação Web. | O funcionamento Web não estava validado nesta revisão; exportação não equivale a publicação testada. |

O mapa atual é construído por código. A semente participa das ofertas e variações; não representa um gerador completo de plantas de masmorra. Reutilizar componentes será útil na produção, mas o conteúdo principal ainda precisa ganhar rotas, encontros e ritmo próprios. A implementação pode ser conferida em [test_world.gd](../scripts/test_world.gd), [player.gd](../scripts/player.gd), [enemy.gd](../scripts/enemy.gd) e [globals.gd](../scripts/globals.gd).

## Requisitos a preservar nas próximas etapas

- Prioridade para 3D, sem reduzir o objetivo a uma cena animada sem ações e consequências.
- Identidade visual de fantasia sombria com elfos, proporções adultas e três paletas coerentes; referências servem para direção artística, não para copiar personagens de outras franquias.
- Seis classes com decisões diferentes de alcance, defesa, mobilidade e uso de recursos.
- Santuário para preparação; progressão temporária de incursão separada da progressão permanente.
- Chave, verticalidade, cristal, perigos legíveis, chefe, portal e prova opcional com recompensa única.
- Teclado e controle com menus navegáveis; salvar e retomar sem recompensas duplicadas.
- Publicação gratuita como objetivo de distribuição. Hospedagem, limites do serviço e eventual conta devem ser verificados no momento de escolher o destino.

## O que significará “20 horas”

**Proposta de definição de produto, ainda sujeita à validação de conteúdo:** medir o tempo ativo de um jogador novo até concluir o arco principal, incluindo tentativas e retomadas normais. Registrar separadamente exploração opcional, experimentação com outras classes e Corrupção após a conclusão. Menus, carregamento e tempo parado não devem inflar o número anunciado.

Isso evita misturar três medidas diferentes: tempo da primeira incursão vitoriosa; tempo para concluir o conteúdo principal; e tempo de domínio/rejogabilidade. Se a duração desejada se referir a outra dessas medidas, mudar explicitamente a meta antes de dimensionar conteúdo.

O contador atual `total_active_seconds` registra tempo de incursão sem pausa. Ele ainda pode incluir o jogador parado e **não basta para comprovar a duração de campanha**. A instrumentação necessária deve registrar entrada e conclusão de salas, mortes, retomadas, objetivos principais, eventos opcionais e períodos de inatividade, usando dados de teste sem identificação pessoal.

### Critério para anunciar a duração

Executar sessões com jogadores que não conheçam as rotas. Distinguir experiência prévia com o gênero, classe escolhida e versão da build. Relatar tamanho da amostra, quantos concluíram, mediana e dispersão do tempo, motivos de abandono e quanto veio de repetição. Começar com pilotos de descoberta de problemas; aumentar a amostra quando os defeitos de fluxo estiverem resolvidos.

Só anunciar “aproximadamente 20 horas” quando essa medida estiver sustentada pelas sessões e pela definição publicada. Se o jogo terminar muito antes, acrescentar conteúdo que produza decisões novas; aumentar vida de inimigos, custo de melhorias ou repetição obrigatória por si só não estabelece uma campanha de 20 horas.

## Roteiro de produção com critérios de aceite

As etapas abaixo são propostas de trabalho, não funcionalidades já concluídas. Não há prazo ou orçamento estimado: eles dependem da qualidade aprovada, capacidade de produção e resultados dos testes.

| Marco | Trabalho concreto | Critério de aceite | Dependência |
|---|---|---|---|
| 1. Fechar a base Web | Rodar a build real em navegador; validar entrada, áudio, controle, salvamento, retomada e finalização. Registrar dispositivos e custos de carregamento. | Rota completa jogada com comandos normais; saves retomados sem perda indevida ou duplicação; erros bloqueadores resolvidos; matriz de suporte documentada. | Build atual e destino acessível de teste. |
| 2. Aprovar uma amostra de qualidade | Polir um trecho completo com movimento, combate, encontro elevado, perigo, recompensa e chefe. Revisar câmera, silhuetas, animações, impacto e UI. | O trecho é legível para um jogador novo e atende a uma referência de acabamento aprovada. Os modelos são avaliados dentro do jogo, em movimento. | Marco 1 e direção visual escolhida. |
| 3. Tornar o conteúdo expansível | Extrair definições de salas, encontros e progressão para dados; separar composição visual de regras; criar validação das conexões e objetivos. | Uma sala pode ser acrescentada sem editar o combate central; rotas sempre oferecem entrada/saída válidas; saves antigos têm migração ou política explícita de incompatibilidade. | Contratos estabilizados no marco 2. |
| 4. Diferenciar os quatro biomas | Autorizar plantas próprias, rotas opcionais, usos de verticalidade e problemas ambientais distintos; produzir encontros que combinem as mecânicas gradualmente. | Cada bioma exige pelo menos uma decisão de exploração e uma combinação de combate que não sejam simples troca de cor ou aumento de atributos. Todas as rotas obrigatórias são concluíveis. | Ferramentas/dados do marco 3. |
| 5. Completar inimigos e chefes | Criar comportamentos, animações e arenas exclusivos; ensinar avisos de cada golpe; revisar a prova do Arquiteto e sua relação com estátuas/ambiente. | Cada chefe é vencível com as seis classes; padrões têm aviso, reação possível e recuperação; câmera e VFX não ocultam o perigo; recompensa ocorre uma vez. | Bases de arte e arenas aprovadas. |
| 6. Expandir jornada e metaprogressão | Introduzir objetivos, encontros, descobertas, narrativa e recompensas suficientes para sustentar o arco principal; ajustar economia e combinações. | Objetivos são compreensíveis; progressão tem alternativas viáveis; nenhuma classe exige exploração de falha; tarefas repetidas têm propósito além de alongar o relógio. | Conteúdo distinto dos marcos 4 e 5. |
| 7. Medir duração e ajustar ritmo | Instrumentar sessões; acompanhar mortes, recursos, tempo por objetivo, partes opcionais e abandono. Revisar conteúdo a partir das observações. | Duração anunciada baseada em dados; trechos longos sem decisão revisados; dificuldade e recursos coerentes com o público definido. | Arco principal jogável do começo ao fim. |
| 8. Preparar a versão pública | Congelar conteúdo, revisar desempenho, licenças, acessibilidade básica, atualização de saves, instruções e hospedagem; repetir a validação. | Build identificada, testes aprovados, destino gratuito confirmado nas condições atuais, limitações informadas e procedimento de atualização/recuperação documentado. | Evidências dos marcos anteriores. |

A produção pode ser paralela dentro de cada marco, mas a aprovação de uma amostra deve anteceder a multiplicação de assets. Essa ordem reduz a chance de produzir dezenas de modelos ou salas que depois precisem ser refeitos.

## Pipeline paralelo e terceirização das tarefas

A divisão já usada no desenvolvimento separou mundo/UI, combate/persistência e arte 3D, com integração central. Isso é delegação técnica assistida no ambiente; não significa que artistas humanos, estúdios ou serviços pagos tenham sido contratados.

Para novos colaboradores ou ferramentas externas, cada pacote de trabalho deve especificar entrada, entrega editável, formato de integração, autoria/licença e critério de aceite. A substituição de uma ferramenta não deve exigir reescrever o jogo.

| Frente | Insumos e contrato | Entrega revisável | Verificação antes de integrar |
|---|---|---|---|
| Arte de personagens | Folhas de referência aprovadas, escala, silhueta por classe, esqueleto, orientação e lista de ações. | Fontes editáveis e GLB; animações nomeadas; variantes de gênero/paleta; lista de materiais. | Importação real, deformação, pés/arma, proporções, leitura à distância, loops e correspondência do golpe ao dano. |
| Ambiente | Planta da sala, medidas de passagens, alturas, câmera e paleta do bioma. | Kit modular e sala montada; objetos interativos separados de decoração; fontes editáveis. | Percurso pelo controlador real, rampas e escadas, ausência de bloqueios invisíveis e orçamento de renderização medido. |
| Combate e IA | Contrato de dano/recursos, estados, sinais, padrões e cenário de regressão. | Módulos pequenos, parâmetros e demonstração jogável de cada comportamento. | Testes de dano/colisão/estado; equilíbrio humano; nenhuma dependência indevida da aparência. |
| Conteúdo e narrativa | Estrutura do arco principal, decisões a ensinar, entradas/saídas e recompensa esperada. | Grafo de objetivos, dados de sala/encontros, textos e critérios de conclusão. | Ordem compreensível, desbloqueios alcançáveis, ausência de estados sem saída, medição do ritmo. |
| UI e áudio | Controles, estados comunicados ao jogador, hierarquia de informação e identidade sonora. | Interface navegável; ícones; efeitos e loops com arquivos-fonte e procedência. | Teclado/controle, foco, tamanho legível, estados reais refletidos na UI, volume independente, reprodução Web. |
| QA | Build identificada, diferenças desde a anterior, matriz de dispositivos e cenários. | Relatórios com passos, logs, vídeo quando útil, gravidade e versão exata. | Reprodução por outra pessoa; reteste da correção; separação entre falha técnica e decisão de design. |
| Integração | Entregas aprovadas de cada frente e contratos de interface versionados. | Build única, changelog, pacote de fontes e artefatos de teste. | Importação, bateria automatizada, sessão completa e comparação com a amostra de qualidade. |

Não é necessário instalar indiscriminadamente plugins ou MCPs para interpretar código. Uma integração entra quando resolve uma necessidade concreta — gerar/exportar arte, editar código, testar ou distribuir — e permite obter uma entrega controlável. Plugins não substituem a definição das mecânicas, o trabalho de integração ou a avaliação humana do jogo.

## Tickets prontos para o próximo ciclo

| Ticket proposto | Entrega | Aceite verificável |
|---|---|---|
| WEB-01 · Retomada real no navegador | Cenários de recarga e reabertura em combate parcial, seleção de bênção e trial. | Mesmos recursos/objetivos/inimigos vivos; nenhuma essência ou recompensa duplicada; falha de armazenamento comunicada. |
| ART-01 · Amostra final do Andarilho | Um par masculino/feminino com a paleta Eclipse, esqueleto e ações principais aprovadas. | Silhueta e proporções atendem à referência; arma acompanha a mão; deslocamento e golpe são legíveis na câmera de jogo; fonte editável entregue. |
| LVL-01 · Sala de encontro como dado | Definição externa de geometria, spawns, objetivo, recompensa e ligações. | Acrescentar uma sala sem modificar Player/Enemy; teste detecta entrada, saída ou objetivo ausente. |
| LVL-02 · Forjas com planta própria | Um percurso obrigatório e um opcional que usem perigos e verticalidade de forma distinta do Santuário. | Rotas jogáveis com as seis classes; perigos avisados; exploração oferece risco/recompensa compreensível. |
| BOSS-02 · Chefe das Forjas | Confronto com padrões próprios e pelo menos uma decisão de arena, descritos antes da implementação. | Fases identificáveis, oportunidades de reação e recuperação; vitória possível sem receber dano inevitável; transição e recompensa únicas. |
| MET-01 · Evidência de duração | Eventos locais de sessão e relatório por jogador/build. | Separa conteúdo principal, opcional, tentativa, pausa e inatividade; produz distribuição sem somar artificialmente classes ou repetição. |
| QA-01 · Sessão completa sem comandos de teste | Registro de uma partida iniciada com perfil novo até o encerramento. | Nenhum teleporte/morte programática; passos e versão registrados; defeitos bloqueadores reproduzíveis transformados em tickets. |

Esses tickets são um ponto de partida, não uma estimativa de capacidade para um prazo. Os próximos lotes de conteúdo devem ser dimensionados a partir do tempo real para produzir e aprovar a primeira sala e o primeiro personagem com a qualidade escolhida.

## Evidências e condição de conclusão

O relatório [VALIDACAO.md](VALIDACAO.md) registra os 49 testes de combate, 39 de fluxo, 17 de travessia, 227 de persistência nativa e 27 de contrato visual aprovados. Esses resultados sustentam a base de implementação; não encerram o projeto.

O projeto poderá ser considerado completo quando o conteúdo principal estiver produzido, a qualidade da amostra tiver sido mantida, a duração tiver evidência de sessões humanas e a versão publicada tiver passado na matriz real de navegador/controle/dispositivo. Até lá, a descrição correta é **versão de desenvolvimento com uma incursão funcional e conteúdo inicial**, acompanhada das limitações conhecidas.
