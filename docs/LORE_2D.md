# Andarilho da Fenda — os nomes que voltaram

**Edição narrativa e interface: `1.0.0-campaign`.** Este documento acompanha os dados de `web2d/campaign.mjs`, a apresentação de `web2d/campaign-ui.mjs` e as missões executadas pelo motor. A campanha tem onze salas principais, organizadas em quatro biomas, e uma oficina opcional. O identificador de versão não representa uma duração comprovada de vinte horas.

## Premissa

A Fenda apaga os nomes que ligam a memória ao corpo. Os edifícios permanecem, mas as pessoas esquecem por quem voltariam para casa. Nas ruínas, juramentos, canções e inscrições sobreviveram de maneiras incompletas.

O Andarilho consegue ouvir essas lembranças e transportá-las até um Selo. O jogador começa com uma tarefa pequena e concreta: escutar um vigia sem nome e preservar sua promessa. O que parecia uma passagem abandonada leva a um sistema inteiro de aprisionamento, criado por pessoas que confundiram o controle da memória com a proteção contra a perda.

As seis classes representam formas de enfrentar a mesma travessia. Gênero e paleta não mudam a história, a identidade das pessoas resgatadas ou o encerramento. A narrativa não depende de uma aparência específica do protagonista.

## Prólogo apresentado antes da primeira incursão

O prólogo tem três telas curtas, com avanço manual, texto legível e opção de pular. Ele pode ser revisto no Santuário. Não revela o nome do Vigia antes da Galeria.

### I — Quando os nomes se apagaram

**A lembrança que resistiu:**

> A Fenda não tomou primeiro as muralhas. Tomou os nomes. As casas ficaram de pé, mas ninguém sabia por quem voltar.

### II — Um juramento entre as pedras

**O Vigia:**

> No Santuário, alguém continuou a guardar a passagem. Esqueceu o rosto, a casa e a própria voz. Só a promessa permaneceu.

### III — Leve uma lembrança consigo

**A travessia:**

> Você consegue ouvir o que ficou. Atravesse as ruínas, liberte suas vozes e devolva cada lembrança a um Selo. A primeira espera junto à parede oeste.

O texto permanece até o jogador avançar. Pular não impede a entrada na campanha nem a leitura posterior das memórias encontradas.

## O percurso principal

A coluna de ações descreve as tarefas próprias de cada sala. O combate continua sendo condição para concluir a passagem; o Selo e a Fenda fazem a ligação com a sala seguinte. Os textos de missão, interações e diário têm como fonte o catálogo do motor.

| Bioma e sala | Ação que torna a lembrança jogável | Descoberta narrativa |
| --- | --- | --- |
| **I · Santuário das Marés Rúnicas** — Santuário | Escutar o Eco no oeste depois de abrir a primeira etapa do combate; levar o juramento ao Selo | O Vigia perdeu o próprio nome, mas manteve sua promessa |
| **I** — Galeria dos Nomes Perdidos | Destruir as duas âncoras, abrir a passagem e recuperar a memória; enfrentar o Guardião Rúnico Corrompido | O Vigia se chamava **Naev**. As correntes impediam que alguém o recordasse |
| **II · Forjas do Sol Partido** — Cisterna das Brasas | Girar duas válvulas entre os perigos da forja | Os nomes roubados alimentam as chamas. O fogo pode voltar a servir às pessoas |
| **II** — Coro das Cinzas | Romper a prisão e libertar a memória de Ilyra | **Ilyra** preservava canções usadas para temperar o metal; sua voz foi transformada em combustível |
| **II** — Bigorna do Sol Partido | Vencer o Ferrador, recuperar a Chave Solar e abrir a passagem | O Ferrador chamou de ordem o silêncio que impôs. A chave conserva o calor das mãos que a criaram |
| **III · Cripta das Vozes** — Limiar dos Ecos | Ativar as runas na ordem **Lua → Maré → Nome** | A sequência reúne ver, voltar e permanecer. Recordar tem uma ordem que a pedra ainda conhece |
| **III** — Jardim Sem Voz | Romper a prisão de Oren e libertar sua memória | **Oren** plantava uma pedra para cada nome devolvido. A própria lápide havia ficado vazia |
| **III** — Observatório do Véu | Destruir as âncoras e vencer a Tecelã do Véu | Apagar os mortos não trouxe paz aos vivos. As vozes precisavam de alguém que as carregasse |
| **IV · Trono da Fenda** — Ponte dos Juramentos | Desatar os dois nós que sustentam a corrente inversa | Os juramentos esquecidos viraram correntes; lembrados, podem conduzir de volta |
| **IV** — Coração das Memórias | Reunir novamente Lua, Maré e Nome | Naev, Ilyra e Oren deixam de ser ecos isolados. A lembrança agora pode ser compartilhada |
| **IV** — Trono do Nome Vazio | Vencer o último guardião, escutar a primeira memória e concluir o último Selo | **O Nome Vazio era Eiran.** Ele apagou a própria identidade para não sentir a perda, depois passou a devorar as demais |

### Os quatro guardiões

O **Guardião Rúnico Corrompido** protege a primeira prisão. O **Ferrador do Sol Partido** transformou vozes em recurso. A **Tecelã do Véu** confundiu esquecimento com cuidado. **O Nome Vazio** levou essa lógica ao extremo, acumulando outras memórias para evitar a sua.

Os nomes e descrições de combate vêm de `BOSSES`. A interface possui um espaço próprio para nome, fase e vida do chefe; ela não determina suas transições nem seus ataques.

## A oficina opcional

A **Oficina do Arquiteto** é um desvio com retorno à travessia principal. Seu personagem construiu as primeiras âncoras para conter a Fenda. Seu erro não foi a falta de intenção de proteger: foi tratar uma pessoa como a medida de sua ausência.

Depois do confronto, ele admite:

> A medida estava errada. Um nome lembrado ocupa mais espaço que a ausência. Leve esta última obra.

A visita pode conceder o Artefato do Arquiteto conforme as regras do motor. O mapa a apresenta como rota opcional, separada da contagem de onze salas principais. O encerramento da história não exige sua visita. A interface não cria uma segunda recompensa, um teleporte ou uma nova rota por conta própria.

## Encerramento canônico

O epílogo só deve ser apresentado quando o motor indicar a vitória final da campanha. Superar o primeiro bioma, entrar na oficina ou concluir uma onda não dispara esse encerramento.

**Os nomes voltaram:**

> A Fenda se fecha sem levar outra lembrança. Naev volta a vigiar a passagem. Ilyra acende um fogo que aquece; Oren planta um jardim onde cada pedra tem um nome. Eiran encontra, por fim, espaço para sua própria perda. O Andarilho parte levando o que escolheu guardar.

**Depois da travessia:**

> As cicatrizes da Fenda ainda podem ser revisitadas em Corrupção. Esta história chegou ao fim; os nomes permanecem.

O encerramento pode mostrar o número de adversários vencidos, as regiões percorridas e as Essências que efetivamente retornaram ao Santuário. Os valores vêm do estado e do registro de conclusão fornecidos pelo jogo. O painel oferece créditos e retorno ao Santuário; uma nova incursão reabre o percurso, sem apagar as melhorias permanentes.

## O Santuário entre incursões

O Santuário é a preparação da próxima travessia. Ele reúne seis classes, gênero masculino ou feminino, três paletas, quatro categorias de melhoria, três espaços possíveis de amuletos e os níveis de Corrupção.

As classes são Guerreiro Rúnico, Guardião de Ferro, Arqueiro da Fenda, Mago Astral, Bruxo das Memórias e Herdeiro da Brasa. As descrições de classe, armas e poderes são lidas de `CLASSES`; a UI não mantém uma segunda tabela de balanceamento. Escolher uma classe fecha o seletor e devolve o jogador à preparação.

A Forja mostra Vitalidade, Força Rúnica, Reserva de Frascos e Laços da Memória. Custos, níveis máximos e descrições são apresentados a partir de `UPGRADES`. O jogador começa com um espaço de amuleto e pode ampliar a capacidade até três. Os amuletos se revelam pelo progresso indicado em `AMULETS`; não há uma compra adicional inventada pela interface.

A Corrupção usa os níveis de zero a cinco. Somente os níveis autorizados pelo perfil ficam disponíveis. O primeiro encerramento é a condição de desbloqueio definida pelo jogo. O painel não promete multiplicadores de dano ou de recompensa que não estejam documentados pelo motor.

### Partida salva e preparação

Uma incursão salva conserva seu equipamento e suas regras. Alterar escolhas no Santuário prepara outra incursão. O botão **Continuar incursão** retoma a atual; **Entrar na Fenda**, quando existe uma partida salva, apresenta uma confirmação explícita antes de substituí-la.

Crédito de Essências, validação de compras, limites de equipamentos, confirmação de desbloqueios e persistência pertencem ao perfil e ao motor. A UI recebe um modelo e devolve intenções por callbacks; ela não acessa `localStorage` ou modifica um `Dungeon` diretamente.

## Mapa, diário e descoberta

O mapa mostra os quatro biomas, as onze passagens principais e a Oficina do Arquiteto. Ele indica a posição atual e as passagens recordadas. Não oferece viagem rápida: os deslocamentos continuam acontecendo pelas Fendas dentro das salas.

O diário usa o catálogo `JOURNAL` e a lista `profile.journalIds`. Uma lembrança não encontrada recebe um texto neutro e não revela o nome ou a fala que seria descoberta depois. Entradas recuperadas podem ser relidas integralmente durante a pausa ou no Santuário.

A UI fecha cada superfície com `hidden` e `inert`. Os botões funcionam com mouse, Tab/Enter, direcional e confirmação do controle. Os menus têm retorno identificável para Escape/B. Não há transição narrativa por temporizador, e a preferência de movimento reduzido desativa as animações decorativas.

## Direção visual e sonora

A linguagem visual preserva a fantasia ilustrada aprovada: nanquim, petróleo, bronze, ciano, violeta e brasa. A Fenda é uma ruptura irregular, e as ondas da espada têm núcleo forte e bordas que se desfazem. As emendas de pedra, coberturas, correntes e selos dão função ao cenário.

As bênçãos ampliadas continuam usando gravuras vetoriais originais. Título, descrição e números são recebidos do motor. Uma escolha representa um efeito real na incursão, não uma promessa escrita pela camada de apresentação.

As falas desta campanha são legendadas em português. Música e efeitos são síntese procedural; não se deve apresentar esse sistema como dublagem natural. A frase experimental anterior “Mavi vemi. Navo zavu.” continua sendo uma amostra de sonoridade autoral, sem alegação de idioma completo e sem derivação de línguas ficcionais de outras obras.

## Créditos e limites de produção

A concepção e a direção são de **Emídio Nogueira**. Programação, interface, narrativa, arte, efeitos e integração foram desenvolvidos para o projeto com assistência de IA. Os créditos da campanha distinguem a contribuição humana, a geração de imagens e a síntese sonora.

Esta primeira campanha possui um começo, desenvolvimento e encerramento definidos. As salas reutilizam a base de navegação, os sistemas de combate e arquétipos, variando objetivos, distribuição, perigos e encontros. A contagem de salas ou de inimigos não comprova duração. Vinte horas de jogo só poderão ser afirmadas depois de produção adicional, testes de percurso e medição com jogadores.

A documentação descreve conteúdo e contratos. A confirmação de execução, salvamento e conclusão deve constar dos testes do motor e da revisão da versão publicada; não é substituída por este texto.
