# Refinamento de animação — versão 2

## Troca de asset

Os novos `elfo_eclipse_animated.glb` e `elfa_eclipse_animated.glb` substituem as versões equipadas quando a integração estiver pronta. Cada um preserva as dez malhas, o esqueleto de 19 ossos, equipamentos, materiais e as sete animações anteriores; acrescenta oito animações, totalizando quinze. Os arquivos antigos não foram sobrescritos.

Origem, altura e orientação são as mesmas da entrega anterior: pés na origem, altura aproximada de 1,9 m, vertical Y e frente -Z. A animação não move a raiz pelo cenário. Física, colisões e deslocamento continuam no controlador do jogador.

## Novos clipes

Tempos na reprodução 1×, em segundos. O instante principal serve para alinhamento visual; dano, projéteis e invulnerabilidade permanecem na lógica do jogo.

| Nome | Duração | Gesto principal | Modo e equipamento |
|---|---:|---:|---|
| `attack_02` | 1,125 | 0,542 | Corte lateral; espada/garras/maça |
| `attack_03` | 1,417 | 0,750 | Preparação acima da cabeça e golpe descendente |
| `block` | 1,667 | Guarda desde o início | Loop; escudo adiante do peito |
| `parry` | 0,833 | 0,292 | Aparo curto com braço do escudo |
| `cast` | 1,333 | 0,750 | Cajado erguido e gesto de canalização |
| `bow_shot` | 1,417 | 0,917 | Erguer arco, puxar mão e soltar |
| `plunge` | 1,250 | 0,708 | Pernas recolhidas e arma para baixo |
| `ladder` | 1,667 | Ciclo contínuo | Loop; ocultar todas as armas |

As durações dos sete clipes antigos foram comparadas no GLB e permanecem iguais às versões equipadas. A fonte usa 24 FPS, como a base original. `block` e `ladder` precisam receber `Animation.LOOP_LINEAR` no Godot, assim como `idle` e `run` já recebem.

## Ajuste do hook de runtime

O hook observado em `actor_visual.gd` ainda direcionava todas as classes para `attack_01`. Para usar esta revisão, selecionar o novo arquivo e mapear cada ação ao clip correspondente. Sugestão de mapeamento: Arqueiro → `bow_shot`; Mago/Bruxo → `cast`; combo 2/3 → `attack_02`/`attack_03`; defesa → `block`; aparo → `parry`; mergulho → `plunge`.

O hook observado libera a locomoção após no máximo 0,65 s. Para que isso não interrompa o gesto principal, uma configuração inicial possível é 1,3× para combos, 1,4× para `cast`, 1,6× para `bow_shot` e 1,2× para `plunge`. Outra opção é ajustar o bloqueio à duração da ação. O jogo deve escolher a velocidade final pelo ritmo do combate; estes valores são pontos de partida para o teste integrado.

Para manter guarda, o estado de defesa precisa controlar o loop, não apenas disparar a animação uma vez. `ladder` deve acompanhar o movimento vertical e parar quando não houver deslocamento. Esses estados não são adicionados automaticamente pela importação do asset. Os cinco GLBs de inimigos ainda têm apenas os sete clips originais; preservar fallback para `attack_01` onde um nome novo não existir.

## Produção e verificação

`build_animation_refinement.py` é a fonte incremental, com semente 23, nomes e tempos parametrizados em `CLIPS`. Ele carrega o `.blend` de equipamentos, posiciona cadeias de dois ossos analiticamente, grava os movimentos no rig existente e exporta arquivos versionados. Não altera anatomia, inventário ou geometria dos cenários.

Quando os renders estão habilitados, `animacoes_poses_v2.png` mostra oito poses das malhas deformadas, identificadas pelo nome do clip. Na inspeção original, o GLB masculino exportado também foi reimportado e os clips `attack_03`, `bow_shot` e `ladder` foram conferidos visualmente. Essa inspeção pontual é distinta das quatro etapas do orquestrador. O manifesto registra os clips e sua duração; os `.blend` permitem ajustes manuais posteriores.

## Limites restantes

As poses ficaram distintas, mas ainda são animação de piloto. A corda do arco não se deforma e não há flecha incorporada; o runtime produz o projétil. Punhos e dedos não têm articulação individual. A capa tem um osso próprio e deformação simples, sem simulação de tecido. A adequação de alcance de golpe, colisões, transições e contatos no terreno deve ser avaliada em gameplay. O render não substitui essa revisão no jogo.
