# Campanha 2D 1.1.0 — contratos de integração

Campanha com começo, progressão e encerramento: **quatro biomas, onze salas principais, 33 ondas e 167 adversários**. A Oficina do Arquiteto é um desvio opcional de uma onda e três adversários; com ele, a incursão soma **170 adversários**. As duas salas do piloto são a abertura da campanha. Seis classes, dois gêneros, três paletas, 24 bênçãos — dez escolhas por nova incursão —, melhorias permanentes e amuletos compõem as opções de progressão. Sete papéis táticos usam as quatro famílias de inimigos existentes. A simulação é JavaScript puro; apresentação, áudio, gravação e perfil permanecem em módulos separados.

A conclusão implementada não comprova vinte horas de duração. As salas compartilham a mesma topologia de piso/escada/galeria, mas variam objetos, encontros, tarefas e perigos. Esta documentação descreve o comportamento do motor; não substitui a validação manual de navegador, controle físico, áudio ou desempenho.

## Arquivos e distribuição

| Origem | Responsabilidade |
| --- | --- |
| `engine.mjs`, `campaign.mjs`, `blessings.mjs`, testes de motor/missão/expansão/campanha/ritmo | Simulação, combate, geometria, objetos, salas, missões e snapshots |
| `profile.mjs`, `campaign-ui.mjs` | Perfil permanente, transações e interface do Santuário; externos ao motor |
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

## Catálogo, motor e estado

`campaign.mjs` exporta arrays profundamente congelados `CLASSES`, `PALETTES`, `AMULETS`, `UPGRADES`, `BIOMES`, `BOSSES`, `ROOMS` e `JOURNAL`; os objetos `MISSION`, `CAMPAIGN` e `ENEMY_ROLES`; e os helpers `getClassDefinition(id)` / `getPaletteDefinition(id)`. `CAMPAIGN.ending` é o texto canônico do desfecho. O catálogo não consulta nem modifica armazenamento.

O motor reexporta os catálogos e preserva `WORLD`, `LIGHTNING`, `STEERING`, `BLESSINGS`, `Dungeon`, `floorAt`, `groundHeightAt`, `segmentCylinderHit`, `validateSnapshot`, `getRoomDefinition`, `getMissionView`; inclui `getMissionTargets`, `ENEMY_ROLES` e `WAVE_BREATHER=0.9`. `blessings.mjs` é a fonte de `BLESSINGS`, `BLESSING_SOURCES`, `getBlessingContext` e `selectBlessingChoices`.

Construção:

```js
new Dungeon({
  seed: 1, saved: null,
  classId: 'warrior', gender: 'male', paletteId: 'eclipse',
  corruption: 0, upgrades: {}, amulets: [], runId: 'id-unico-da-incursao'
});
```

Um `saved` válido tem precedência sobre a configuração nova. IDs/configurações inválidas de uma partida nova recebem padrões seguros; configurações inconsistentes em um save são rejeitadas. A integração deve gerar `runId` único para cada incursão, pois o perfil usa esse campo para impedir crédito repetido. Sem ID fornecido, o motor usa um ID determinístico derivado da semente para testes. `restart({runId})` aceita novo ID; sem ele, acrescenta `:retry` ao anterior.

Métodos públicos: `start()`, `pause()`, `resume()`, `tick(dt,input)`, `chooseBlessing(id)`, `restart(options?)`, `serialize()`, `drainEvents()`. O motor nunca concede Essência diretamente ao perfil permanente.

Campos de `state`:

- Estado: `status=ready|playing|paused|blessing|won|dead`, `time`, `message`.
- Identidade: `runId,classId,gender,paletteId,corruption,upgrades,amulets`.
- Percurso: `roomIndex,roomName,roomKills,wave,kills,totalEnemies,waveEnemyTotal,waveKills,waveCleared,portalActive`.
- Entidades: `player,enemies,projectiles,effects,props,hazards`.
- Progressão: `blessingChoices,blessings,blessingContext,blessingClaims,legacyBlessingCount,legacyClaimCount,essenceEarned,journalIds,clearedRooms`.
- Ritmo entre ondas: `waveTransitionTimer`, em segundos, de 0 a 0,9; congela em pausa.
- Missão local: `mission:{echoRecovered,sealRestored,activated:Array<string>,runeIndex:0..3}`.
- Desvio: `architectVisited,architectArtifact,optionalKills,returnRoom:null|{roomIndex,mission,props}`.
- Conclusão: `campaignComplete:boolean,ending:null|{id,title,text,epilogue},legacyCompleted:boolean`.

`roomIndex=0..10` descreve salas principais e `11` a Oficina. `clearedRooms` é um prefixo ordenado das salas principais atravessadas, sem o desvio 11; o perfil pode registrar a Oficina ao observar `architectArtifact`. `kills` é global, `roomKills` local, e `optionalKills` registra os três adversários opcionais. `totalEnemies` começa em 167 e passa a 170 ao entrar na Oficina. Só a passagem final da sala 10 produz `won`, `campaignComplete=true` e `ending`. O perfil deve conceder conclusão e desbloqueio de Corrupção somente para essa campanha terminada.

`getRoomDefinition(state)` devolve a definição congelada: `index,id,name,roomName,biomeIndex,enemyCounts,waves,encounters,mission,props,hazards,lore,echoText,sealText,journalId`, mais `bossId`, `optional` ou `final` quando aplicáveis. `name`/`roomName` são aliases. Cada `encounters[wave-1]` contém `{title,intent,roles}`; `roles` acompanha a ordem da respectiva lista `waves`, sem acrescentar inimigos. `WORLD.enemyCounts` continua sendo a primeira sala; usar a definição da sala para HUD e contagens atuais.

`tick()` só avança em `playing`, limita cada chamada a 0,25 s e subdivide em passos de até 1/120 s. Não há temporizadores externos. Uma transição encerra os subpassos restantes do comando atual, evitando levar o mesmo input à sala seguinte. Pausa conserva ações, perigos e recursos sem avançá-los.

## Classes, aparência e progressão permanente

| Classe / arma | Vida base / velocidade | Especial E/Y | Secundária R/RT |
| --- | --- | --- | --- |
| `warrior` / espada | 125 / ×1 | Onda larga que atravessa inimigos | Raio que encadeia um segundo alvo |
| `tank` / martelo | 165 / ×0,90 | Impacto circular e atordoamento | Explosão frontal e proteção de 1,2 s |
| `ranger` / arco | 105 / ×1,12 | Leque de cinco flechas | Flecha pesada perfurante |
| `mage` / cajado | 95 / ×1 | Oito orbes em todas as direções | Lança de geada que desacelera |
| `warlock` / grimório | 115 / ×1 | Onda espiritual com drenagem | Vínculo encadeado e sangramento |
| `demon` / garras | 110 / ×1,15 | Explosão circular com queimadura | Projétil de fogo que explode |

Os básicos de Guerreiro/Guardião/Herdeiro usam corpo a corpo e ondas com elementos distintos; Arqueiro/Mago/Bruxo lançam flechas ou orbes. O terceiro disparo do combo das classes à distância atravessa inimigos. As janelas de ataque continuam 0,32/0,36/0,45 s, com liberação em 0,09/0,11/0,15 s. Especiais custam 35 de energia e recarregam em 3,2 s. Secundárias custam 24 e recarregam em 1,6 s; a Égide usa 2,4 s. Bênçãos podem alterar custo/recarga. Descrições e valores canônicos estão em `CLASSES`.

### Preparação, liberação e recuperação

A apresentação lê o relógio do motor, sem criar um segundo momento de dano:

| Ação | `attackKind` | `attackReleaseAt` | `attackDuration` | Animação |
| --- | --- | --- | --- | --- |
| Combo básico | `sword` | 0,09 / 0,11 / 0,15 s | 0,32 / 0,36 / 0,45 s | `attack` |
| Especial E/Y | `special` | 0,16 s | 0,44 s | `cast` |
| Secundária R/RT | `lightning` | 0,10 s | 0,32 s | `cast` |
| Ativação de Fúria T/R3 | `ultimate` | 0,24 s | 0,52 s | `cast` |

`attackElapsed` conta desde o início; `attackTimer` é o restante; `attackSerial` cresce uma vez por ação aceita, inclusive combos do mesmo tipo. `attackReleased` é a autoridade no limiar de precisão numérica: se já for `true`, a apresentação não deve mostrar uma preparação ainda sem impacto por diferença de um erro de ponto flutuante. `attackFacing` aceita giro até a liberação e permanece fixa depois. Movimento, salto e esquiva continuam disponíveis.

O custo e a recarga são reservados ao aceitar o comando. `pendingCost` registra energia reservada e `pendingFury` a carga reservada da Fúria. Uma esquiva, morte ou transição cancela a ação pendente: antes da liberação devolve a reserva e zera a recarga desse poder; depois da liberação não devolve custo nem remove projéteis já lançados. A regeneração natural de energia segue seu ritmo normal, sem ganho extra por cancelar. Pausa e retomada conservam exatamente a reserva, a direção e o momento futuro de liberação. Dano recebido produz lampejo de ferimento e não cancela a ação; a pose de cast/ataque tem prioridade enquanto ativa.

Uma ação em curso não é substituída por outro cast. O básico só enfileira outro básico; não invade nem enfileira um golpe durante um especial, secundária ou Fúria. `special`, `lightning` e `fury` são emitidos apenas na liberação. `attack_start` informa `{kind,serial,releaseAt,duration,classId}` e pode iniciar preparação visual/sonora. A Suprema ativa o estado de Fúria, sem dano de área adicional inventado.

`gender=male|female`; `paletteId=eclipse|lunar|astral`. Aparência não muda atributos. `player.classId` e `player.weapon` repetem a identidade necessária à renderização. A integração escolhe a arte pela identidade, sem reconstruir a classe a partir da cor.

Melhorias externas entram como `upgrades:{vitality,power,flasks,slots}`: Vitalidade até 5 (+10 HP/nível), Força até 5 (+6% dano/nível), Frascos até 2 (+1/nível), Laços até 2 (+1 slot/nível, sobre um slot inicial). `UPGRADES` declara `maxLevel,baseCost,costStep`; o perfil compra e valida os custos.

Amuletos: `ember_heart` +15 HP; `wind_knot` +6% movimento; `runic_lens` +10% dano de poderes; `iron_memory` −8% dano recebido; `deep_vessel` +20 energia; `oath_fragment` +15% geração de Fúria. `unlockRoom` determina o desbloqueio permanente; o motor recebe apenas os equipados, limitados aos slots.

Essência de incursão aumenta a cada morte: inimigo comum `4 + 2*biomeIndex`, chefe `60 + 20*biomeIndex`, mais 100 no encerramento. O perfil credita `essenceEarned` ao liquidar morte, abandono ou vitória uma única vez por `runId`. Pausar, salvar e continuar não concede Essência adicional.

## Movimento, Sombra, Fúria e projéteis

O movimento atualiza `player.facing` durante ataques. Mira com `pointerActive=true` tem precedência; a integração só a ativa com intenção real de mirar. O golpe ainda não liberado gira até 18 rad/s. Após a liberação, `attackFacing` e projétil mantêm a direção. O próximo golpe aceita nova mira.

Dash: velocidade 1000, duração 0,14 s, invulnerabilidade inicial 0,18 s; curva até 5 rad/s limitada a ±45° de `dashOrigin`, sem prolongar duração. Velocidade base de caminhada 265, multiplicada pela classe, amuletos e bônus. Pulo duplo, buffer de 0,14 s e coyote de 0,11 s continuam; cobertura sólida suporta pouso no topo e sua quebra provoca queda normal.

Sombra Guia: `shadow` e `shadowEssence/maxShadowEssence`. Ativa, consome 16 essência/s, cura 2 HP/s, multiplica dano por 1,25 e recebido por 0,82. Recolhida, regenera 6 essência/s; cada eliminação dá 9. Capacidade base 100. Ao zerar, recolhe automaticamente e emite `shadow_empty`. Pausa e telas de bênção não regeneram recursos.

Fúria: `player.fury/maxFury=100`, `furyTimer`, input `ultimatePressed` (T/R3). Carrega com dano direto, eliminações, dano recebido e aparadas. Ao atingir 100, o comando reserva a carga; a Fúria começa na liberação em 0,24 s, dura 6 s, aumenta dano em 45% e reduz dano recebido em 30%; não gera carga enquanto a ativação está reservada nem enquanto ativa. `fury_flow` aumenta geração em 35% e duração em 2 s. `wardTimer` é a proteção temporária da Égide do Guardião e reduz dano recebido pela metade durante 1,2 s.

Projéteis: `type=wave|bolt|lightning|arrow|orb`, `owner=player|enemy`; todos usam `id,x,y,z,vx,vy,vz,ttl,damage,radius,heightRadius,hitIds,barrierIds,special,combo,sourceId`. Os do jogador acrescentam `classId,element,color,piercing,drain,burn,bleed,slow,explosiveRadius,ricochetRemaining`. Elementos: `cyan,gold,nature,astral,frost,shadow,fire`. Status são durações em segundos. `attackKind=''|sword|special|lightning|ultimate` permanece para compatibilidade da animação; básicos à distância também usam a janela `sword`, com arma identificada separadamente.

O raio do Guerreiro usa os valores de `LIGHTNING`: dano 34, velocidade 1100, duração 0,85 s, raio 12, tolerância vertical 16, um salto adicional a até 140, causando 65% do dano. `chainRemaining/chainRange` também são usados pelo vínculo do Bruxo. O salto exige linha livre e nunca repete `hitIds`. `chain_master` acrescenta um salto; nas secundárias sem cadeia, aumenta dano em 20%.

A onda herda os IDs atingidos pelo corte. `barrierIds` retém coberturas do impacto, impedindo que a onda atravesse a peça que o mesmo corte acabou de quebrar. Contatos são varridos e ordenados. Explosão também usa a oclusão anterior à quebra. Dano de área exige alcance, altura e linha livre; efeitos visuais não causam dano novamente.

## Bênçãos

Há 24 bênçãos únicas e **dez escolhas por nova incursão**, uma ao restaurar cada Selo das salas 0 a 9. O Selo final encerra a preparação do desfecho; a Oficina recompensa com o artefato. Nenhuma onda abre um modal de bênção. Depois da primeira e da segunda onda de cada sala principal, o motor concede uma única vez os mesmos **12 HP e 30 de energia** da versão anterior, limitados aos máximos, e avança após um respiro de **0,9 s** em `playing`. O herói pode se mover e interagir nesse intervalo. Projéteis remanescentes da onda são limpos uma vez; pausar congela o respiro. Essa mudança preserva a recuperação básica entre ondas, mas passar de 22 para dez bênçãos altera a construção do personagem e ainda precisa de avaliação de equilíbrio pelo jogador.

`blessingContext` é `null` fora de uma escolha e `{source,title,reason,roomIndex,kind:'seal'|'legacy_wave'}` durante ela. `source` é o `journalId` da memória que chegou ao Selo. A interface mostra o motivo da recompensa junto às três cartas, sem abrir outra janela narrativa. `BLESSING_SOURCES` descreve as dez origens e seus grupos preferenciais.

Cada carta/catálogo contém `{id,name,description,group,howToUse,origin,lore,classes}`. `group=offense|technique|sustain`; `howToUse` explica a ação que ativa o efeito e o ganho prático. A seleção prefere a memória da sala e oferece grupos distintos quando disponíveis. Só oferece efeitos compatíveis com a classe: por exemplo, Maré Rúnica exige um kit que realmente produza ondas; Lâmina Luminosa prioriza as três classes de corpo a corpo. IDs obtidos nunca reaparecem. Se um save antigo já possui todo o grupo preferencial daquela memória, outras lembranças elegíveis completam três opções. Nomes e descrições dos IDs antigos foram preservados para validar o legado.

`chooseBlessing(id)` concede somente o efeito da carta e encerra o painel; não inicia uma onda nem acrescenta outra cura de 12 HP. O portal já aberto continua disponível depois da escolha. `blessingClaims` registra os índices 0..9 dos Selos resolvidos, sem duplicação. `legacyBlessingCount` e `legacyClaimCount` conciliam as bênçãos anteriores à migração: saves antigos podem conservar mais de dez efeitos. Esses campos são internos ao registro da incursão; a integração não deve sintetizar recompensas alterando-os.

As seis originais permanecem: `cyan_surge,fleetfoot,vigor,lifesteal,shadow_well,keen_edge`. As outras dezoito: `explosive_dash,ricochet,parry_lightning,shadow_bleed,double_cast,fury_flow,arcane_reach,shield_echo,frost_bite,ember_edge,resilience,deep_reserve,potion_master,blood_rush,quicksilver,chain_master,executioner,last_stand`. Nomes e números exibidos devem vir de `BLESSINGS`.

Os efeitos incluem explosão no fim do dash, ricochete real com colisão, raio em aparada perfeita, dano periódico de Sombra/Brasa, segundo especial a 45% da força, desaceleração, recursos e modificadores condicionais. Bênçãos não são apenas flags visuais. Sangramento causa 6/s; queimadura 4/s. Nenhum atordoamento pode substituir o estado de um inimigo já morto.

## Objetos, queda e cobertura

Formato de cada objeto: `{id,key,type,x,y,z,radius,height,hp,maxHp,state,timer}`. `id` é numérico e globalmente único. `key` é estável por sala; `z` é a base no piso. Estados: `intact|falling|broken|open`.

A tabela abaixo conserva o arranjo das duas primeiras salas. Os arranjos das demais salas estão em `ROOMS[index].props` e usam os mesmos tipos e regras.

| Key / tipo | Posição | Raio / altura | Vida | Salas |
| --- | --- | --- | --- | --- |
| `cover_west` / `cover` | `(820,930,0)` | 40 / 112 | 90 | Ambas |
| `cover_east` / `cover` | `(1410,1000,0)` | 44 / 120 | 110 | Ambas |
| `hanging_brazier` / `hanging` | `(1200,800,0)` | 26 / 185 | 24 | Ambas |
| `ward_west` / `ward` | `(390,760,0)` | 28 / 88 | 70 | Segunda |
| `ward_east` / `ward` | `(1660,950,0)` | 28 / 88 | 70 | Segunda |
| `gallery_gate` / `gate` | `(1510,565,137.5)` | 30 / 130 | 1, não atacável | Segunda |

Pilares e âncoras intactos bloqueiam corpos e ataques de ambos os lados. Inimigos podem danificar pilares e o tensor do braseiro; somente ataques com `owner='player'` danificam âncoras de história. Em missões de âncoras, o portão abre quando elas estão `broken`, passando a `state='open',hp=0`; a sala da Chave Solar exige recolher a chave.

O braseiro não bloqueia corpos. O envelope atacável inclui corrente/tensor desde a base; o renderer mostra um elo frágil perto de 35 unidades de altura para corresponder à espada/onda. Campos adicionais: `dropHeight=185,fallDuration=0.8,damageRadius=120,damageEnemy=70,damagePlayer=24`.

Quando HP chega a zero, o braseiro passa a `falling` com `timer=0.8`. O renderer pode usar `progress=1-timer/fallDuration` para a queda; a base XYZ permanece fixa. No fim, aplica uma única vez dano a alvos cujo centro esteja dentro de 120 e cuja diferença de altura para o piso seja até 95. A esquiva conserva suas invulnerabilidades; aparar não bloqueia o impacto vertical. A peça fica `broken,timer=0`; destroços são atravessáveis. Pausa e saves conservam o temporizador.

Contatos varridos são ordenados por distância. Um projétil que destrói cobertura termina no impacto. O corpo a corpo usa a oclusão anterior à quebra da peça, impedindo dano através dela no mesmo golpe. Dano de efeitos visuais nunca deve ser reaplicado pelo renderer.

## Biomas, salas, missões e desfecho

| Índices | Bioma / salas | Tarefas |
| --- | --- | --- |
| 0–1 | Santuário das Marés Rúnicas / Galeria dos Nomes Perdidos | Eco após primeira onda; duas âncoras; Nome de Naev; Selos |
| 2–4 | Forjas de Obsidiana: Cisterna das Brasas, Coro das Cinzas, Bigorna do Sol Partido | Duas válvulas; romper prisão e libertar Ilyra; chave após combate |
| 5–7 | Cripta dos Ecos: Limiar dos Ecos, Jardim Sem Voz, Observatório do Véu | Runas Lua→Maré→Nome; resgatar Oren; duas âncoras |
| 8–10 | Trono da Fenda: Ponte dos Juramentos, Coração das Memórias, Trono do Nome Vazio | Dois nós; sequência de runas; primeira memória de Eiran após o combate final |
| 11 opcional | Oficina do Arquiteto | Enfrentar o Arquiteto, recolher artefato e retornar |

A sala 0 conserva ondas 4/6/7; sala 1 conserva 4/5/6. As demais principais usam 4/5/6, e a Oficina usa uma onda de três. A primeira onda começa na entrada. Entre ondas há o respiro automático de 0,9 s e a recuperação fixa descritos acima; as escolhas acontecem nos Selos. A travessia principal preserva recursos e bônus e concede uma vez 20% da vida máxima, 25 energia, 20 essência da Sombra e um frasco, limitados aos máximos. `room_enter.recovery` informa ganhos reais. O desvio opcional e seu retorno não concedem essa recuperação.

Missão local: `kind=echo|wards|valves|rescue|key|runes|final|artifact`.

- `echo`: Eco disponível após primeira onda; Eco + ondas completas permitem Selo.
- `wards`: destruir as duas âncoras abre o portão; escutar o Nome e vencer ondas permitem Selo.
- `valves`: F em dois mecanismos distintos interrompe perigos fixos da sala e recupera memória. A ordem é livre.
- `rescue`: destruir a prisão com ataques libera F para escutar a memória.
- `key`: a chave só fica disponível após as ondas; recolhê-la abre o portão.
- `runes`: F na sequência Lua→Maré→Nome. Escolher uma runa futura fora de ordem reinicia a sequência, sem tirar vida. O progresso persiste.
- `final`: depois do último chefe, escutar a Primeira Memória e restaurar o Selo libera a Fenda do encerramento.
- `artifact`: depois da onda opcional, recolher a última obra abre diretamente a Fenda de retorno.

Interação por F/direcional para cima exige distância horizontal ≤70, diferença de altura ≤35 e `playing`. Cada interação completa acontece uma vez. A travessia da Fenda principal exige distância <35 e altura <30. A Fenda roxa do oeste fica disponível após restaurar o Selo de uma das duas primeiras salas. Usa F, é opcional e só pode ser visitada uma vez. O retorno restaura exatamente a sala concluída, seus objetos e sua missão; não reinicia adversários nem repete bênçãos/recuperação.

Artefato: +30% movimento, +80% duração/alcance dos projéteis, +40 HP máximo e redução de 40% **somente contra ataques do Nome Vazio**, o chefe final. A origem `bossId='rift_sovereign'` acompanha os projéteis/marcas, inclusive após a morte do chefe. Não reduz perigos ambientais ou ataques dos outros chefes. Obter novamente é impossível e os bônus não se acumulam em reload.

`getMissionView(state)` retorna `{title,roomTitle,biomeTitle,objective,progress,step,target,canInteract,optional,secondary,extraObjectives}`. `step` inclui `combat,wards,echo,seal,portal,complete,valves,runes,rescue,key,artifact,side_portal`. Ao se aproximar da Fenda roxa ativa, `target` muda para ela e `canInteract=true`, permitindo mostrar F no HUD. `extraObjectives` usa `{id,text,current,total,complete}`.

`getMissionTargets(state)` retorna cópias de todos os marcadores: `{id,name,x,y,z,action,type,active,complete,interactable,order?}`. Tipos: `echo,ward,valve,rune,rescue,key,artifact,seal,portal,side_portal`. Runas têm ordem 1/2/3. O renderer deve respeitar esses campos em vez de inferir disponibilidade pelo número da onda. Âncoras exigem ataque, não F. O catálogo fornece todas as posições e nomes.

Cânone: Naev guarda o juramento; Ilyra devolve a voz ao fogo; Oren planta nomes; o Nome Vazio lembra que foi Eiran. O Arquiteto reconhece que sua medida de ausência estava errada. `journalIds` desbloqueia os fragmentos de `JOURNAL` ao recuperar memórias; `clearedRooms` marca travessias. O desfecho devolve os nomes ao mundo e encerra a história. Corrupção é uma possibilidade de novas incursões, não uma condição para ver o final.

## Papéis dos inimigos e leitura dos encontros

`enemy.type=sentinel|archer|brute|warden` continua escolhendo os atributos básicos e a família de arte. `enemy.role` determina a decisão tática; `ENEMY_ROLES` fornece nome, cor, descrição e resposta recomendada. As primeiras duas salas conservam suas posições iniciais; as outras nove usam ângulos de entrada próprios. Quantidades e combinações de tipos básicos por onda foram conservadas: não há aumento escondido de HP/dano por acrescentar um papel.

| Papel | Família | Comportamento e oportunidade |
| --- | --- | --- |
| `duelist` / Duelista | `sentinel` | Aproxima-se por um flanco e corta de perto; admite aparada ou contra-ataque na recuperação. |
| `charger` / Rompedor da Ruptura | `sentinel` | Fixa a direção durante 0,62 s de aviso; avança em linha durante até 0,42 s a 660 u/s, no máximo 277,2 unidades. A linha declarada mede 280. Não acompanha desvios do jogador nem desliza em torno de cobertura. Após atacar, recupera por 0,95 s. |
| `marksman` / Atirador da Fenda | `archer` | Fixa a posição do alvo, avisa e dispara uma linha; recua quando pressionado de perto. Cobertura ou mudança lateral evita o disparo. |
| `hexer` / Gravador do Silêncio | `archer` | Prepara por 0,65 s e coloca uma marca fixa de raio 82 no piso; há mais 0,9 s de aviso antes do impacto. A marca atinge uma vez o jogador, com dano base 12 escalado pelo bioma/Corrupção e tolerância vertical 65. Recuar para fora ou saltar evita o círculo. Recuperação de 1,15 s. |
| `cantor` / Cantor das Âncoras | `archer` | Prepara por 0,8 s e dá 18 de escudo por até quatro segundos a um único aliado, a até 360 e com linha livre/altura ≤65. Não cura, não protege a si próprio/outro cantor, não empilha nem renova uma ligação ativa. Morrer ou ser atordoado remove a proteção imediatamente. Sem aliado elegível, pode atirar. |
| `bulwark` / Baluarte de Ferro | `brute` | Conserva guarda frontal e escudo base; a janela `recover` agora deixa a guarda aberta, assim como ataque e atordoamento. Contornar ou esperar a abertura são alternativas reais. |
| `boss` / Guardião | `warden` | Conserva os padrões por `bossId` e duas fases; o guardião menor do Santuário continua sem ID de chefe. |

Os tempos de preparação acima são base; o modificador de Corrupção já existente continua aplicado. Movimento normal, HP, dano, alcance básico, regras de altura e contagens originais não foram aumentados. A investida é um ataque novo com seu próprio deslocamento; seu golpe varrido acerta no máximo uma vez, para na cobertura e pode ser aparado. Ela não persegue o herói depois do aviso.

Campos de apresentação: `role,attackKind,attackWindup,attackRange,attackRadius,attackDirection,attackTarget`. Novos `attackKind`: `charge|hex|ward`. `attackWindup` é a duração real após modificadores; `timer` é o tempo restante do estado. O Rompedor usa `state='attack'` durante o avanço; não deslocar o sprite por fora da posição física. A marca do Gravador fixa a altura do **piso**, mesmo se o herói estava saltando.

Proteção: `supportShield:0..18`, `supportTimer:0..4`, `supportSourceId`; zero indica ausência. `wardTargetId` preserva o aliado escolhido durante a preparação. `chargeRemaining` e `chargeHit` preservam a investida em saves. A ligação `ward_link` em `effects` usa a origem `{x,y,z}` mais `to:{x,y,z}` na altura do torso, `ttl/maxTtl/color`; o evento correspondente contém também `from`, `sourceId`, `enemyId`, `shield`, `duration`. Para desenhar uma ligação sustentada, o renderer consulta os campos reais do escudo e encontra o cantor por ID.

## Chefes, corrupção e perigos

Todos os chefes conservam `type='warden'` para compatibilidade de renderização e têm `bossId`, `phase=1|2` e `patternIndex`. IDs: `runic_guardian,forge_keeper,veil_weaver,rift_sovereign,architect`. Passar de metade da vida inicia a segunda fase com aviso visual. Guardião usa cortes/leques; Ferrador marca quedas no chão; Tecelã usa leques cruzados e círculos de silêncio; Nome Vazio combina anéis, marcas e leques; Arquiteto alterna anéis e marcas. A segunda fase amplia padrões ou acelera recuperação.

HP de inimigos: `round(baseHP * (1 + (wave-1)*0.06) * (1 + biomeIndex*0.12) * (1 + corruption*0.13))`. HP base especial dos chefes: 330/430/490/620/410 respectivamente. Corrupção 0..5 também aumenta dano em `+6%*nível`, movimento em `+2,5%*nível`, reduz o tempo de aviso em `2,5%*nível` e, a partir de 3, acrescenta dois projéteis aos anéis. Um novo inimigo nunca nasce dentro de objeto sólido: o motor procura deterministicamente um ponto próximo livre.

`state.hazards`: `{id,key,type:'floor'|'boss'|'enemy',x,y,z,radius,color,state:'idle'|'warning'|'active',timer,period,windup,activeDuration,damage,enemyDamage,sourceId,oneShot,triggered,bossId?}`. `radius` é o alcance real. `warning` conta regressivamente a partir de `windup`; ao entrar em `active`, o dano é aplicado uma única vez em ambos os lados, se altura ≤65. `triggered=true` indica que esse pulso já aconteceu. Um perigo fixo volta a `idle`; marca `oneShot` desaparece. `type='boss'` não significa imunidade dos inimigos ao impacto. Marcas de Gravador usam `type='enemy',role='hexer',enemyDamage=0`, e só atingem o jogador; os perigos fixos e dos chefes continuam atingindo ambos. A pausa congela o ciclo; o save conserva sua fase. As válvulas concluídas desativam os perigos fixos da respectiva sala.

## Input

`new InputController(canvas,toWorld)`, onde `toWorld(clientX,clientY)` retorna `{x,y}` mundial. Métodos: `read()`, `clear()`, `destroy()` e `setPlayerPosition({x,y,z})`; callbacks `onPause` e `onInteract` opcional.

Input por frame:

- `moveX,moveY`: eixos de movimento.
- `aimX,aimY,pointerActive`: mira mundial, com intenção gerida pelo controlador.
- `attackPressed,attackHeld,jumpPressed,dashPressed,blockHeld,specialPressed,lightningPressed,healPressed,shadowPressed,interactPressed,ultimatePressed`.

R/RT usa a secundária da classe; T/R3 ativa Fúria; J/clique/X mantém espada; E/Y mantém onda; RB mantém cura; LT/LB permanece defesa. O motor não conhece dispositivos. `read()` limpa transições; perda de foco, ocultação e painéis limpam entradas retidas. Superfícies visíveis com `data-input-surface` recebem navegação e bloqueiam ações de combate.

## Eventos e salvamento

`drainEvents()` devolve e esvazia dados `{type,x,y,z,...}` sem referências ao estado. Eventos de combate anteriores continuam. `room_enter` traz `roomIndex,roomName,text,recovery`. A integração limpa entradas/câmera/animação e persiste o estado após a transição. `wave_start` pode ocorrer antes de `room_enter`; também contém `title,intent` do encontro para uma indicação breve, sem modal. `wave_cleared` contém `wave,nextWave,duration,recovery:{hp,energy}` com ganhos reais.

Eventos táticos: `attack_start`, `enemy_attack`, `ward_link`, `ward_broken`, `support_block`. `telegraph` informa `enemyId,enemyType,role,kind,duration,target,facing,range,radius`; a geometria deve vir desses dados/estado. `special/lightning/fury` são eventos de liberação real.

Eventos de campanha: `mechanism_activated`, `rune_activated`, `rune_reset`, `echo_recovered`, `seal_restored`, `mission_update`, `artifact_obtained`, `fury`, `hazard_warning`, `hazard_impact`, `ricochet`. Falas/avisos contêm `text`; hazards contêm `radius,duration,color` quando aplicável. `echo_recovered` inclui `journalId`; `enemy_death` inclui `bossId` e `essenceEarned`; `victory` inclui `ending,essenceEarned,kills`. `lightning`/`special` incluem `classId,ability` para apresentação. `mission_update` serve ao objetivo; recuperação de memória e Selo têm prioridade para legenda.

Efeitos novos de área: `earth_shatter,infernal_burst,shield_burst,dash_blast,fury`. O renderer pode usar `radius,facing,color,ttl,maxTtl`, sem causar dano. Encadeamentos permanecem `lightning_chain` com origem XYZ e `to:{x,y,z}` já na altura do torso. Os eventos `prop_hit,prop_fall,prop_break,gate_open` permanecem compatíveis; queda e impacto usam a física documentada acima.

`serialize()` gera **v5**: estado, semente, RNG e próximo ID. Validação cobre configuração, recursos máximos derivados, contagens locais/globais, bênçãos, IDs únicos, ações, inimigos, projéteis, geometria dos objetos, perigos, ordem de objetivos, portões, desvio/retorno e encerramento. Dados inválidos retornam partida pronta com `restored=false,loadError`; não são executados nem interpretados como código.

As regras originais v1/v2/v3/v4 são aplicadas **antes** de qualquer migração. v1/v2 escala XYZ uma vez por 1,25, preservando velocidades, recursos e ações; v3 já usa a geometria atual. Novos campos recebem padrões compatíveis de Guerreiro masculino Eclipse, sem melhorias/amuletos. HP, frascos, energia, Sombra, inimigos, bênçãos, escolhas, IDs e RNG existentes são conservados. Um save do piloto que já estava `won` passa a `paused`, com `legacyCompleted=true`, recursos e portal abertos conservados: Continuar permite seguir à campanha ampliada. Não ganha vitória/corrupção de campanha. Ao continuar a rota ou concluir o final real, o flag legado é limpo.

A migração v4→v5 conserva recursos, ataques/projéteis, adversários atuais, objetivos, bênçãos antigas e conclusão. Inimigos já salvos recebem seus papéis anteriores equivalentes; ondas futuras usam os novos encontros. Um poder que v4 já lançou continua `attackReleased=true`, sem nova emissão. Uma escolha de onda já aberta continua disponível uma vez com `kind='legacy_wave'`, suas opções e a recuperação antiga; depois de escolhida, inicia a onda seguinte. Selos de salas já recompensadas pelo sistema anterior são marcados como resolvidos, impedindo uma recompensa duplicada. As escolhas futuras seguem a nova cadência. Ninguém perde bênçãos por já possuir mais de dez.

Saves ativos retomam em pausa; tela de escolha conserva escolhas e contexto; morte e vitória de campanha v4 permanecem terminais. Snapshots v4/v5 não são escalados novamente. Pausa no respiro, preparação com energia reservada, marcas pendentes e ligações de suporte persistem e são validadas. A integração mantém a chave antiga `andarilho_fenda_2d_v1` para localizar os saves. O perfil permanente é separado e usa transações idempotentes por `runId`; nenhum save/cache de jogador deve integrar o pacote publicado.

## Arte e renderização

Os atlas abaixo são o suporte legado de animação. A integração pode escolher arte específica por gênero, bioma e `bossId`, mantendo os mesmos pés, direção e estados de combate. Arma e poder vêm de `classId/weapon`; trocar a imagem não altera colisão ou dano.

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

O gate do motor tem **87 testes Node**: 22 combate/geometria, 12 missão/migração, 20 expansão, 15 campanha e 18 ritmo/ações/papéis/recompensas. Os testes percorrem as onze salas e a Oficina em Corrupção 0 e 5 com fixtures de encontro que usam a rotina de morte/recompensa; isso verifica o grafo e a integridade, não substitui uma partida humana. Outros casos exercitam ataques reais por input das seis classes, bênçãos, perigos bilaterais, snapshots em mecanismos/runas/Oficina, escolha sem repetição, fases e padrões de chefes, spawn livre e dados corrompidos.

Há fixtures do motor publicado v0.4, três snapshots reais v3 produzidos pelo motor da v0.5 (`tests/fixtures/pilot-v3-saves.json`) e seis snapshots reais do motor v4 da campanha 1.0 (`tests/fixtures/campaign-v4-saves.json`), com commit e SHA-256 de origem. Os novos testes percorrem as dez recompensas nas seis classes, verificam cancelamento antes/depois da liberação, retoma de cast, investida/cobertura/aparada/altura, marca fixa, suporte/remoção, painel legado e uma incursão antiga tardia até o final. A revisão independente de lógica não encontrou outro bloqueio; isso não equivale a equilíbrio aprovado ou QA manual completo da versão 1.1. Testes do perfil/UI/entrada/renderer/áudio/gravador são contabilizados pela integração separadamente. Validação manual e seus limites ficam em [VALIDACAO_2D.md](../docs/VALIDACAO_2D.md); esta etapa do motor não afirma que a campanha inteira já foi jogada no navegador.

Geometria muda primeiro em `WORLD`, depois na composição visual. Conteúdo de sala/classe/missão/papel vem de `campaign.mjs`, cartas e origens de `blessings.mjs`; progressão e dano vêm de `engine.mjs`. Alterar uma API exige manter consumidores, testes e este contrato consistentes.
