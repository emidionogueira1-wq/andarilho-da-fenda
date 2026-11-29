# Piloto 2D 0.4.0-2d — contratos de integração

Implementação em JavaScript com Canvas 2D. Esta rodada contém uma sala ilustrada, um herói Eclipse masculino, três ondas de 4/6/7 inimigos, duas bênçãos e a missão O juramento do Vigia, que abre o portal final. A gravação é opcional. O salvamento 3D não é migrado; saves do piloto 2D anterior são migrados.

## Arquivos e distribuição

| Origem | Responsabilidade |
| --- | --- |
| `engine.mjs`, `tests/engine.test.mjs` | Simulação, combate, geometria, ondas e snapshots |
| `input.mjs` | Teclado, mouse, controle e navegação de menus |
| `audio.mjs`, `tests/audio.test.mjs` | Música/SFX procedurais, volumes, retomada e captura da mistura |
| `index.html`, `style.css` | Menu, HUD, pausa, controles, áudio, bênção e resultado |
| `game.mjs` | Integração, câmera e renderização Canvas 2D |
| `animation.mjs` | Passadas por distância, fases do salto e seleção de poses, sem alterar a simulação |
| `blessing-ui.mjs` | Cartas de recompensa, emblemas SVG originais e navegação por teclado |
| `assets/` | WebP e metadados dos sprites |
| `../web/test-recorder.mjs`, `../web/recorder.css` | Gravador compartilhado, copiado pelo empacotamento |
| `../tools/build_web2d.py` | Verificação de sintaxe e preparação da distribuição estática |

O diretório a servir/publicar é a saída do empacotamento, normalmente `dist/`. Servir apenas `web2d/` não inclui os arquivos compartilhados do gravador.

## Mundo e coordenadas

A fonte de verdade é `WORLD` em `engine.mjs`. A tela lógica mede **1600 × 1000**. A posição de cada ator é `(x,y,z)`; o renderer desenha os pés em `(x,y-z)`. Altura de salto e altura do piso usam a mesma coordenada `z`.

| Elemento | Geometria atual |
| --- | --- |
| Limites gerais | `x=100..1510`, `y=430..930` |
| Piso inferior | `x=100..1500`, `y=520..930`, `z=0` |
| Galeria | `x=1080..1510`, `y=430..480`, `z=110` |
| Patamar da escada | `x=1030..1120`, `y=450..480`, `z=110` |
| Base da escada | `(920,580,0)` |
| Topo da escada | `(1050,460,110)` |
| Escada | Corredor diagonal de largura 120, nove degraus desenhados |
| Portal | `(1300,445,110)`, raio declarado 45 |
| Entrada do herói | `(570,800,0)` |
| Obstáculos decorativos | `WORLD.obstacles=[]` |

O polígono da escada no plano dos pés é `[(860,580),(980,580),(1110,460),(990,460)]`. Para `460 ≤ y ≤ 580`, a rampa usa `t=clamp((580-y)/120,0,1)`, centro horizontal `920+130*t` e altura `110*t`, dentro de 60 unidades de cada lado. A rampa tem prioridade sobre a galeria/patamar na região de sobreposição.

`floorAt(x,y)` devolve a altura transitável ou `null` para parede/área sem piso. Os limites gerais não tornam todo o retângulo caminhável. O deslocamento considera o raio do ator, a altura do piso e uma tolerância de degrau de 15 unidades. As faces da galeria e as quedas são tratadas pelo motor; não acrescentar colisões invisíveis para objetos apenas pintados.

O portal só fica ativo depois da terceira onda, com o Eco recuperado e o Selo restaurado. A vitória exige diferença de altura menor que 30 e distância plana menor que 35. F interage com os alvos da missão e não amplia o alcance da travessia. O centro pintado do portal é uma posição de desenho, distinta da coordenada de apoio em `WORLD.portal`.

## Motor e estado

Exports: `WORLD`, `MISSION`, `getMissionView`, `BLESSINGS`, `Dungeon`, `floorAt`, `groundHeightAt`, `segmentCylinderHit` e `validateSnapshot`.

Construção: `new Dungeon({seed=1,saved=null})`.

Métodos públicos: `start()`, `pause()`, `resume()`, `tick(dt,input)`, `chooseBlessing(id)`, `restart()`, `serialize()`, `drainEvents()`.

`state` contém:

- `status`: `ready`, `playing`, `paused`, `blessing`, `won` ou `dead`.
- `time, roomName, wave, kills, totalEnemies, waveEnemyTotal, waveKills, waveCleared, portalActive`.
- `player, enemies, projectiles, effects, blessingChoices, blessings, message`.
- `mission: {echoRecovered:boolean, sealRestored:boolean}`.

`player` contém posição/altura, velocidade vertical, recursos, colisão, direção, animação e temporizadores. Os campos consumidos pelo renderer incluem `facing, anim, animTime, attackTimer, attackElapsed, attackDuration, attackKind, attackFacing, dashTimer, hurtTimer, shadow, shadowEssence, cooldowns`.

Inimigos usam `type` em `sentinel|archer|brute|warden`; estados em `approach|flank|guard|windup|attack|recover|stunned|dead`. Conservam `id,x,y,z,hp,maxHp,facing,state,timer,animTime,dead,shield,maxShield,attackDirection,attackTarget,hurtTimer` e os campos necessários à simulação.

Projéteis usam `type=wave|bolt` e `owner=player|enemy`; carregam `x,y,z,vx,vy,vz,ttl,damage,radius,heightRadius,hitIds,special,combo,sourceId`. A onda do corte recebe os IDs já atingidos no corpo a corpo. Um projétil não reaplica dano a um ID já registrado.

`tick()` só avança em `playing` e subdivide o tempo em passos de no máximo 1/120 s. O motor não depende de DOM, Canvas, armazenamento, rede ou áudio.

## Missão

`MISSION` define o Eco em `(280,600,0)`, o Selo em `(1195,450,110)` e o portal existente. O Eco fica disponível depois da primeira onda; a próxima onda continua começando imediatamente após a bênção. F / direcional para cima interage a distância plana `<=70` e diferença de altura `<=35`, somente durante `playing`. O Eco pode ser recuperado durante ou após o combate. O Selo exige o Eco e as três ondas concluídas. Nenhuma interação concede atributos ou recursos.

`getMissionView(state)` é puro e retorna `{title,objective,progress,step,target,canInteract,optional}`. `progress` é texto `0/2`, `1/2` ou `2/2`; `step` é `combat|echo|seal|portal|complete`; `target` é uma cópia dos metadados ou `null`. Não modificar o estado a partir do renderer.

## Input

`new InputController(canvas,toWorld)`, onde `toWorld(clientX,clientY)` retorna posição mundial `{x,y}`.

Métodos: `read()`, `clear()`, `destroy()` e `setPlayerPosition({x,y,z})`. Callbacks: `onPause` e `onInteract` opcional.

Input por frame:

- `moveX,moveY`: eixos de movimento.
- `aimX,aimY,pointerActive`: mira em posição mundial.
- `attackPressed,attackHeld,jumpPressed,dashPressed,blockHeld,specialPressed,healPressed,shadowPressed,interactPressed`.

`read()` limpa as transições de pressionamento. Perda de foco, ocultação e mudanças de painel limpam entradas retidas. Superfícies com `data-input-surface` visíveis recebem navegação de menu e impedem comandos de combate.

## Eventos e salvamento

`drainEvents()` devolve e esvazia eventos com `type,x,y,z` e campos adicionais conforme a ação. Nomes: `start,wave_start,attack,sword_hit,wave,special,jump,land,dash,block,parry,guard_break,hurt,enemy_hurt,enemy_death,telegraph,bolt,heal,shadow,shadow_empty,blessing,blessing_chosen,portal_open,victory,death,denied,save_invalid,mission_update,echo_recovered,seal_restored`.

A integração consome esses eventos para áudio, efeitos e interface. Efeitos visuais não devem aplicar dano novamente.

`serialize()` produz snapshot versionado com estado, semente, RNG e próximo ID. `validateSnapshot()` valida o conteúdo; restauração inválida retorna uma partida pronta com `restored=false` e `loadError`.

Um snapshot de combate é restaurado em pausa e retomado por `start()/resume()`. Um snapshot de bênção conserva o painel e suas opções. A integração usa `localStorage` com a chave `andarilho_fenda_2d_v1`; o motor permanece independente do armazenamento.

O formato atual é v2. A chave de armazenamento permanece igual para encontrar saves v1; a validação verifica primeiro as regras antigas e migra os dados sem reiniciar o combate. Um portal antigo já aberto recebe ambas as flags da missão concluídas. Saves v2 rejeitam selo restaurado antes do Eco ou portal aberto antes da conclusão das ondas.

## Arte e renderização

| Asset | Dimensões | Organização |
| --- | --- | --- |
| `room.webp` | 1586 × 992 | Fundo desenhado no espaço lógico 1600 × 1000 |
| `title.webp` | 1586 × 992 | Menu inicial |
| `hero-sheet.webp` | 1448 × 1086, RGBA | 4 × 3, células de 362 × 362 |
| `enemies-sheet.webp` | 1254 × 1254, RGBA | 4 × 4, bordas de célula arredondadas individualmente |

Em `sprites.json`, `hero.frames` e `enemies.frames` estão em ordem de linhas. Cada quadro fornece `rect:[x,y,width,height]`, `anchorX` e `footY`. Usar esses pivôs: as linhas não têm a mesma base dos pés.

Herói: linha 0 = idle/guard/hurt/dash; linha 1 = quatro poses de corrida; linha 2 = antecipação/corte/extensão/recuperação. Inimigos: linhas sentinel/archer/brute/warden; colunas idle/windup/attack/hurt.

O renderer usa Canvas 2D, espelhamento horizontal e ordenação dos atores pela posição projetada. Ondas, projéteis, sinais de perigo e partículas são desenhados pelo código.

`animation-atlases.json` descreve os novos `hero-move.webp`, `enemy-move-a.webp` e `enemy-move-b.webp`. Cada atlas fornece `frames` com retângulo e pivô; cada clip fornece `atlas`, `frames`, `scaleToLegacy` e, quando aplicável, `stride`/`fps`. `scaleToLegacy` multiplica a escala visual anterior, sem modificar colisões.

`MotionAnimator.update(state,dt)` registra a distância realmente percorrida. Corrida/locomoção avança por distância dividida pelo comprimento da passada; não avança com o ator bloqueado. A pose de combate tem prioridade; o salto distingue subida, apogeu, queda e aterrissagem. A troca esquerda/direita tem uma zona estável perto da mira vertical. O módulo nunca modifica o estado do motor e é reiniciado ao começar/continuar uma partida.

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

O conjunto atual tem 60 testes Node: 22 do motor, 12 da missão/migração, 5 da animação, 9 de áudio, 8 do gravador e 4 de entrada. O build versiona as referências locais com uma identificação de conteúdo. A validação visual da publicação e seus limites são registrados separadamente em [VALIDACAO_2D.md](../docs/VALIDACAO_2D.md).

Alterações de geometria devem começar em `WORLD` e ser refletidas nesta documentação e na composição da sala. Alterações de APIs devem manter consumidores, testes e este contrato consistentes.
