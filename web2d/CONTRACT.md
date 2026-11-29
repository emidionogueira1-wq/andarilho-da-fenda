# Piloto 2D 0.5.0-2d — contratos de integração

Implementação em JavaScript com Canvas 2D. Esta rodada contém duas salas de uma mesma incursão, um herói Eclipse masculino, seis ondas e **32 inimigos**: 4/6/7 no Santuário das Marés Rúnicas e 4/5/6 na Galeria dos Nomes Perdidos. Há quatro escolhas de bênção em um conjunto de seis, ataque direcionável, raio encadeado, coberturas destrutíveis, braseiro suspenso e duas missões ligadas à memória do Vigia Naev. A gravação permanece opcional. A expansão não é apresentada como um bioma novo ou campanha completa de 20 horas. Saves 2D v1/v2 são migrados; o salvamento 3D não é migrado.

## Arquivos e distribuição

| Origem | Responsabilidade |
| --- | --- |
| `engine.mjs`, `tests/engine.test.mjs`, `tests/mission.test.mjs`, `tests/expansion.test.mjs` | Simulação, combate, geometria, objetos, salas, missões e snapshots |
| `input.mjs` | Teclado, mouse, controle e navegação de menus |
| `audio.mjs`, `tests/audio.test.mjs` | Música/SFX procedurais, volumes, retomada e captura da mistura |
| `index.html`, `style.css` | Menu, HUD, pausa, controles, áudio, bênção e resultado |
| `game.mjs` | Integração, câmera e renderização Canvas 2D |
| `animation.mjs` | Passadas por distância, fases do salto e seleção de poses, sem alterar a simulação |
| `blessing-ui.mjs` | Cartas de recompensa, emblemas SVG originais e navegação por teclado |
| `environment-renderer.mjs` | Objetos, avisos de queda e efeitos do raio; sem aplicar dano |
| `magic-fx.mjs` | Fenda orgânica, ondas e corte mágico; sem mutação de gameplay |
| `assets/` | WebP e metadados dos sprites |
| `../web/test-recorder.mjs`, `../web/recorder.css` | Gravador compartilhado, copiado pelo empacotamento |
| `../tools/build_web2d.py` | Verificação de sintaxe e preparação da distribuição estática |

O diretório a servir/publicar é a saída do empacotamento, normalmente `dist/`. Servir apenas `web2d/` não inclui os arquivos compartilhados do gravador.

## Mundo e coordenadas

A fonte de verdade é `WORLD` em `engine.mjs`. O mundo mede **2000 × 1250**: geometria e posições antigas foram multiplicadas por 1,25, resultando em 56,25% mais área. Os atores, raios de colisão, velocidades base e alcances de combate mantêm suas unidades anteriores. A posição é `(x,y,z)`; o renderer desenha os pés em `(x,y-z)`. A câmera pertence à integração, com a referência visual de 1600 × 1000 e acompanhamento do herói.

| Elemento | Geometria atual |
| --- | --- |
| Limites gerais | `x=125..1887.5`, `y=537.5..1162.5` |
| Piso inferior | `x=125..1875`, `y=650..1162.5`, `z=0` |
| Galeria | `x=1350..1887.5`, `y=537.5..600`, `z=137.5` |
| Patamar da escada | `x=1287.5..1400`, `y=562.5..600`, `z=137.5` |
| Base da escada | `(1150,725,0)` |
| Topo da escada | `(1312.5,575,137.5)` |
| Escada | Corredor diagonal de largura 150, nove degraus desenhados |
| Fenda | `(1625,556.25,137.5)`, raio declarado 45 |
| Entrada do herói | `(712.5,1000,0)` |

O polígono da escada é `[(1075,725),(1225,725),(1387.5,575),(1237.5,575)]`. Para `575 ≤ y ≤ 725`, a rampa usa `t=clamp((725-y)/150,0,1)`, centro `1150+162.5*t` e altura `137.5*t`, até 75 unidades de cada lado. A rampa tem prioridade sobre o patamar na sobreposição.

`floorAt(x,y)` devolve a altura do cenário estático ou `null`; não inclui objetos. O motor acrescenta suporte no topo de `cover`, `ward` e `gate` intactos quando um ator chega por cima. Sair da borda ou quebrar o suporte faz o ator cair ao piso. A colisão lateral continua impedindo entrar na peça pelo chão. A tolerância de degrau permanece 15; saltar por cima é permitido.

`WORLD.obstacles=[]` não significa ausência de obstáculos: os objetos visíveis e dinâmicos estão em `state.props`. Não acrescentar colisões independentes no renderer.

## Motor e estado

Exports: `WORLD`, `ROOMS`, `MISSION`, `LIGHTNING`, `STEERING`, `getRoomDefinition`, `getMissionView`, `BLESSINGS`, `Dungeon`, `floorAt`, `groundHeightAt`, `segmentCylinderHit` e `validateSnapshot`.

Construção: `new Dungeon({seed=1,saved=null})`.

Métodos públicos: `start()`, `pause()`, `resume()`, `tick(dt,input)`, `chooseBlessing(id)`, `restart()`, `serialize()`, `drainEvents()`.

`getRoomDefinition(state)` devolve metadados congelados da sala atual: `index,id,name,roomName,enemyCounts,waves,mission,props,lore`. `name` e `roomName` são aliases. `WORLD.enemyCounts` continua descrevendo a primeira sala; para a sala atual, usar a definição retornada.

`state` contém:

- `status`: `ready`, `playing`, `paused`, `blessing`, `won` ou `dead`.
- `time,roomIndex,roomName,roomKills,wave,kills,totalEnemies,waveEnemyTotal,waveKills,waveCleared,portalActive`.
- `player,enemies,projectiles,effects,props,blessingChoices,blessings,message`.
- `mission:{echoRecovered:boolean,sealRestored:boolean}`, reiniciada ao entrar na segunda sala.
- `legacyCompleted:boolean`, reservado à preservação de um save antigo que já terminou a única sala disponível naquela versão.

`roomIndex` usa 0/1; `wave` usa 1/2/3 dentro da sala. `roomKills` é local, `kills` é global e `totalEnemies=32`. A primeira sala soma 17; a segunda, 15.

`player` conserva os campos de posição, recursos, colisão e animação. O renderer usa `facing,anim,animTime,attackTimer,attackElapsed,attackDuration,attackKind,attackFacing,dashTimer,hurtTimer,shadow,shadowEssence,cooldowns`. A expansão acrescenta `dashOrigin` e `cooldowns.lightning`. `attackKind` aceita `''|sword|special|lightning`; especial e raio usam `anim='cast'`.

Inimigos usam `type=sentinel|archer|brute|warden` e os estados anteriores. Seus atributos base continuam iguais; a escala de HP por onda continua `1 + (wave-1)*0.06` em cada sala. A navegação usa a escada e desvia de coberturas sólidas, sem criar deslocamento instantâneo através delas.

`tick()` só avança em `playing` e subdivide o tempo em passos de no máximo 1/120 s. Não depende de DOM, Canvas, armazenamento, rede, áudio ou relógio externo. Uma transição de sala encerra os subpassos restantes daquele comando para não carregar o mesmo movimento/ataque para a entrada seguinte.

## Direcionamento e raio

O movimento atualiza `player.facing` também durante ataques. Uma mira com `pointerActive=true` tem precedência; a integração só deve ativá-la quando há intenção real de mirar. O golpe ainda não liberado gira suavemente, até 18 rad/s. Após a liberação, `attackFacing` e o projétil permanecem fixos; o próximo golpe do combo aceita a nova direção.

O dash continua com velocidade 1000, duração 0,14 s e invulnerabilidade inicial de 0,18 s. O movimento pode curvar sua direção até 5 rad/s, limitado a um cone de ±45° em torno de `dashOrigin`; isso não amplia sua duração ou distância percorrida. A colisão lateral permite deslizar ao redor de peças circulares.

| Parâmetro do raio | Valor |
| --- | --- |
| Input | `lightningPressed` — integração R/RT |
| Custo | 24 de energia |
| Recarga | 1,6 s |
| Dano inicial | 34, com o multiplicador normal da Sombra quando ativa |
| Velocidade / duração máxima | 1100 / 0,85 s |
| Raio horizontal / tolerância vertical | 12 / 16 |
| Encadeamento | Um inimigo adicional, a até 140 unidades e diferença de altura até 76 |
| Dano encadeado | 65% do dano do raio: 22,1 sem Sombra |

O raio termina no primeiro inimigo ou objeto atingido. Só encadeia a partir de um inimigo e exige linha livre até o alvo seguinte. Coberturas, âncoras, portões e terreno bloqueiam a passagem. Não consome novamente o mesmo alvo nem encadeia indefinidamente.

Projéteis usam `type=wave|bolt|lightning` e `owner=player|enemy`; carregam `x,y,z,vx,vy,vz,ttl,damage,radius,heightRadius,hitIds,barrierIds,special,combo,sourceId`. O raio acrescenta `chainRemaining` e `chainRange`. A onda herda os IDs já atingidos pelo corte. `barrierIds` retém as coberturas atingidas por esse mesmo impacto para impedir que a onda atravesse imediatamente a peça que o próprio corte acabou de destruir.

## Objetos, queda e cobertura

Formato de cada objeto: `{id,key,type,x,y,z,radius,height,hp,maxHp,state,timer}`. `id` é numérico e globalmente único. `key` é estável por sala; `z` é a base no piso. Estados: `intact|falling|broken|open`.

| Key / tipo | Posição | Raio / altura | Vida | Salas |
| --- | --- | --- | --- | --- |
| `cover_west` / `cover` | `(820,930,0)` | 40 / 112 | 90 | Ambas |
| `cover_east` / `cover` | `(1410,1000,0)` | 44 / 120 | 110 | Ambas |
| `hanging_brazier` / `hanging` | `(1200,800,0)` | 26 / 185 | 24 | Ambas |
| `ward_west` / `ward` | `(390,760,0)` | 28 / 88 | 70 | Segunda |
| `ward_east` / `ward` | `(1660,950,0)` | 28 / 88 | 70 | Segunda |
| `gallery_gate` / `gate` | `(1510,565,137.5)` | 30 / 130 | 1, não atacável | Segunda |

Pilares e âncoras intactos bloqueiam corpos e ataques de ambos os lados. Inimigos podem danificar pilares e o tensor do braseiro; somente ataques com `owner='player'` danificam âncoras de história. O portão abre quando ambas as âncoras estão `broken`, passando a `state='open',hp=0`.

O braseiro não bloqueia corpos. O envelope atacável inclui corrente/tensor desde a base; o renderer mostra um elo frágil perto de 35 unidades de altura para corresponder à espada/onda. Campos adicionais: `dropHeight=185,fallDuration=0.8,damageRadius=120,damageEnemy=70,damagePlayer=24`.

Quando HP chega a zero, o braseiro passa a `falling` com `timer=0.8`. O renderer pode usar `progress=1-timer/fallDuration` para a queda; a base XYZ permanece fixa. No fim, aplica uma única vez dano a alvos cujo centro esteja dentro de 120 e cuja diferença de altura para o piso seja até 95. A esquiva conserva suas invulnerabilidades; aparar não bloqueia o impacto vertical. A peça fica `broken,timer=0`; destroços são atravessáveis. Pausa e saves conservam o temporizador.

Contatos varridos são ordenados por distância. Um projétil que destrói cobertura termina no impacto. O corpo a corpo usa a oclusão anterior à quebra da peça, impedindo dano através dela no mesmo golpe. Dano de efeitos visuais nunca deve ser reaplicado pelo renderer.

## Salas, missões e memória

| Sala | Missão / sequência |
| --- | --- |
| 0 — Santuário das Marés Rúnicas | Primeira onda revela Eco; três ondas + Eco liberam restauração do Selo; a Fenda leva à sala 1 |
| 1 — Galeria dos Nomes Perdidos | Quebrar duas âncoras abre o portão e libera o Nome; Nome + três ondas permitem restaurar o Selo; a Fenda final conclui a incursão |

A primeira sala mantém 4/6/7 inimigos, começo imediato e as duas escolhas de bênção. A segunda usa 4/5/6, também com duas escolhas. As seis bênçãos são únicas por incursão: no quarto oferecimento ainda restam três opções. Os bônus anteriores das escolhas permanecem.

A travessia preserva atributos, recursos e bênçãos, acrescentando uma recuperação única: **20% da vida máxima, 25 de energia, 20 de essência e um frasco**, respeitando cada máximo. Reinicia posição, ações, velocidades verticais e recargas; recolhe a Sombra e reinicia a missão local. A primeira onda da segunda sala começa imediatamente. `room_enter.recovery` informa os ganhos reais após os limites.

Alvos da primeira sala: Eco `(350,750,0)`, Selo `(1493.75,562.5,137.5)`, Fenda `WORLD.portal`. Na segunda, o Eco se chama **Nome Perdido** e fica em `(1770,565,137.5)`; Selo e Fenda mantêm as posições. O Nome fica disponível assim que ambas as âncoras forem destruídas, inclusive durante a primeira onda. Não condicionar sua aparição apenas a `wave>=2`.

F / direcional para cima interage a distância horizontal `<=70` e diferença de altura `<=35`, somente em `playing`. Eco/Nome e Selo não concedem recursos. A Fenda ativa exige distância horizontal `<35` e diferença de altura `<30`; F não aumenta esse alcance.

`getMissionView(state)` é puro e retorna `{title,roomTitle,objective,progress,step,target,canInteract,optional,secondary,extraObjectives}`. `progress` é `0/2..2/2` na primeira sala e `0/4..4/4` na segunda. `step` aceita `combat|wards|echo|seal|portal|complete`. `target` é uma cópia ou `null`; no passo `wards`, aponta à âncora intacta mais próxima e `canInteract=false`, pois exige ataque. `secondary` mostra `Âncoras x/2`; `extraObjectives` contém registros `{id,text,current,total,complete}` para âncoras e ondas.

Cânone: a Fenda devora os nomes que ligam memória e corpo; as âncoras impedem que a lembrança retorne. O juramento da primeira sala pertence ao Vigia **Naev**, cujo nome só é revelado na segunda. A fala de recuperação é: “Naev. Esse era meu nome. Enquanto alguém o guardar, a Fenda não terá levado tudo.” O Diário pode derivar seus desbloqueios dos flags locais e `roomIndex`; o motor não acrescenta um inventário de diário.

## Input

`new InputController(canvas,toWorld)`, onde `toWorld(clientX,clientY)` retorna `{x,y}` mundial. Métodos: `read()`, `clear()`, `destroy()` e `setPlayerPosition({x,y,z})`; callbacks `onPause` e `onInteract` opcional.

Input por frame:

- `moveX,moveY`: eixos de movimento.
- `aimX,aimY,pointerActive`: mira mundial, com intenção gerida pelo controlador.
- `attackPressed,attackHeld,jumpPressed,dashPressed,blockHeld,specialPressed,lightningPressed,healPressed,shadowPressed,interactPressed`.

R/RT lança o raio; J/clique/X mantém espada; E/Y mantém onda; RB mantém cura; LT/LB permanece defesa. O motor não conhece dispositivos. `read()` limpa transições; perda de foco, ocultação e painéis limpam entradas retidas. Superfícies visíveis com `data-input-surface` recebem navegação e bloqueiam ações de combate.

## Eventos e salvamento

`drainEvents()` devolve e esvazia eventos com `type,x,y,z` e campos adicionais. Eventos anteriores continuam disponíveis: `start,wave_start,attack,sword_hit,wave,special,jump,land,dash,block,parry,guard_break,hurt,enemy_hurt,enemy_death,telegraph,bolt,heal,shadow,shadow_empty,blessing,blessing_chosen,portal_open,victory,death,denied,save_invalid,mission_update,echo_recovered,seal_restored`.

Novos contratos:

| Evento | Campos adicionais relevantes |
| --- | --- |
| `room_enter` | `roomIndex,roomName,text,recovery:{hp,energy,shadowEssence,potions}` |
| `lightning` | `facing,damage,radius` |
| `lightning_chain` | `from:{x,y,z},to:{x,y,z},enemyId,damage` |
| `prop_hit` | `propId,propType,damage,kind,owner` |
| `prop_fall` | `propId,propType,radius,duration,text` |
| `prop_break` | `propId,propType`; no impacto de queda, também `radius,impact:true` |
| `gate_open` | `propId,text` |

O arco também existe em `state.effects`: `{type:'lightning_chain',x,y,z,to,ttl:0.18,maxTtl:0.18,radius:0,facing,color,id}`. Origem e destino já estão à altura do torso; projetar por `y-z` sem acrescentar outra altura. A integração pode desenhá-lo sem manter uma segunda lista de eventos. O motor produz `fall_impact` como efeito de raio visual 120.

`room_enter` permite reiniciar câmera, animator e inputs, salvar e exibir lore. `mission_update` pode atualizar objetivos/toast; `echo_recovered` e `seal_restored` têm prioridade para a legenda da fala. O motor não transmite dados nem executa captura.

`serialize()` produz snapshot **v3** com estado, semente, RNG e próximo ID. A validação conserva IDs, ações, projéteis, obstáculos, queda pendente, missões e progresso global/local. Inconsistências de gate/âncoras, HP, contagens, timers ou IDs são rejeitadas.

A validação original **v1/v2** roda antes da migração. As posições XYZ de atores, alvos de ataques, projéteis, efeitos e `lastSafe` são multiplicadas uma vez por 1,25. Velocidades, HP, energia, frascos, essência, inimigos vivos, temporizadores, bênçãos, escolhas e RNG não reiniciam. O cabeçalho recebe v3 e novos objetos/campos. Uma cobertura nova que sobreponha um ator antigo nasce quebrada, preservando a posição em vez de aprisioná-lo. Um portal antigo aberto mantém as flags concluídas. Um antigo save já `won` permanece terminal, marcado `legacyCompleted`; isso não simula a conclusão da sala nova.

Saves em combate restauram em pausa; escolhas de bênção mantêm seu painel. Snapshots inválidos retornam uma partida pronta com `restored=false` e `loadError`. A integração mantém `andarilho_fenda_2d_v1` como chave do navegador para encontrar os arquivos anteriores; o motor não faz armazenamento.

## Arte e renderização

| Asset | Dimensões | Organização |
| --- | --- | --- |
| `room.webp` | 1586 × 992 | Fundo desenhado no mundo 2000 × 1250 |
| `title.webp` | 1586 × 992 | Menu inicial |
| `hero-sheet.webp` | 1448 × 1086, RGBA | 4 × 3, células de 362 × 362 |
| `enemies-sheet.webp` | 1254 × 1254, RGBA | 4 × 4, bordas de célula arredondadas individualmente |

Em `sprites.json`, `hero.frames` e `enemies.frames` estão em ordem de linhas. Cada quadro fornece `rect:[x,y,width,height]`, `anchorX` e `footY`. Usar esses pivôs: as linhas não têm a mesma base dos pés.

Herói: linha 0 = idle/guard/hurt/dash; linha 1 = quatro poses de corrida; linha 2 = antecipação/corte/extensão/recuperação. Inimigos: linhas sentinel/archer/brute/warden; colunas idle/windup/attack/hurt.

O renderer usa Canvas 2D, espelhamento horizontal e ordenação dos atores pela posição projetada. Ondas, projéteis, sinais de perigo e partículas são desenhados pelo código.

`animation-atlases.json` descreve os novos `hero-move.webp`, `enemy-move-a.webp` e `enemy-move-b.webp`. Cada atlas fornece `frames` com retângulo e pivô; cada clip fornece `atlas`, `frames`, `scaleToLegacy` e, quando aplicável, `stride`/`fps`. `scaleToLegacy` multiplica a escala visual anterior, sem modificar colisões.

`MotionAnimator.update(state,dt)` registra a distância realmente percorrida. Corrida/locomoção avança por distância dividida pelo comprimento da passada; não avança com o ator bloqueado. A pose de combate tem prioridade; o salto distingue subida, apogeu, queda e aterrissagem. A troca esquerda/direita tem uma zona estável perto da mira vertical. O módulo nunca modifica o estado do motor e é reiniciado ao começar/continuar uma partida.

Na arte original de 1600 × 1000, o renderer compõe a região `[1105,0,390,335]` de `room-fenda.webp` sobre a sala; a composição atual é escalada para o mundo de 2000 × 1250 para retirar o arco da saída. `drawFissure(ctx,time,{active,reducedMotion})` usa o centro visual original `(1300,225)`, escalado para `(1625,281.25)` na sala atual. `drawMagicWave(ctx,p,time,{reducedMotion})` e `drawMagicSlash(ctx,p,time,{reducedMotion})` respeitam posição, direção, raio e janela de vida/ataque do motor. As funções guardam/restauram o Canvas; as irregularidades e brasas são apenas visuais.

## UI e áudio

Os painéis `title-screen,pause-panel,controls-panel,settings-panel,blessing-panel,result-panel` são superfícies de input. O atributo `hidden` precisa prevalecer no CSS. A UI de partida só deve alterar seus painéis enquanto `inGame` estiver ativo.

Pausa: `resume-button,restart-button,menu-button,pause-controls,pause-settings`. Áudio: `music-volume,sfx-volume,mute-audio,test-audio,enable-audio,audio-state,audio-level`. Bênção: `blessing-options`. Resultado: `retry-button,result-menu-button`.

HUD de missão: `mission-title,mission-progress,objective-text,interaction-hint`; `wave-text` conserva onda e adversários restantes. `renderBlessingChoices(target,choices,onChoose,{owned=[]})` gera botões nativos; `onChoose(id,choice)` pode devolver `false` para rejeitar a seleção. A integração fecha o painel somente após `game.chooseBlessing()` confirmar, salva e devolve foco ao Canvas. Os valores exibidos nas cartas vêm das descrições do motor.

`RiftAudio` oferece `unlock(),setVolumes(),play(),setActive(),setIntensity(),getCaptureStream(),getLevel(),destroy()`, além de `settings` e `state`. A chave de preferências é `andarilho.2d.audio.v1`.

O módulo de áudio é responsável por reconciliar foco e visibilidade. A integração não deve exigir que um contexto suspenso já esteja em execução para reativá-lo. Evitar listeners duplicados em `test-audio` e `enable-audio`. O medidor deve usar o nível real da saída, não uma animação decorativa.

## Gravação

`window.__riftGameAudio()` fornece a mistura do jogo quando disponível. O gravador compartilhado é copiado para a distribuição como `test-recorder.mjs` e `recorder.css`.

IDs de integração: `test-tools,record-panel,record-summary,record-mic,record-start,record-close,record-status,record-results,record-video,record-report,record-mark,record-stop`.

Abrir o painel do gravador pausa o combate. O jogador escolhe a captura e o microfone; fechar o painel não deve disparar ações da partida. Durante uma gravação, o botão Parar permanece acessível mesmo ao voltar ao título. A captura precisa de verificação real no navegador; testes de lógica não confirmam permissões, áudio capturado ou reprodução do arquivo final.

## Validação e fonte de verdade

O gate do motor tem 54 testes Node: 22 de combate/geometria, 12 de missão/migração e 20 de expansão. Inclui fixture real do motor v0.4, obstáculos, queda, direcionamento, raio, navegação e conclusão das duas salas. Os gates de integração, animação, entrada, renderer, áudio e gravador são contabilizados na validação agregada. O build versiona as referências locais com uma identificação de conteúdo. A validação visual da publicação e seus limites são registrados separadamente em [VALIDACAO_2D.md](../docs/VALIDACAO_2D.md).

Alterações de geometria devem começar em `WORLD` e ser refletidas nesta documentação e na composição da sala. Alterações de APIs devem manter consumidores, testes e este contrato consistentes.
