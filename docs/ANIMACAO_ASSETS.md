# Assets de locomoção e Fenda — registro de produção

Revisão: 29/11/2026. Os novos assets foram gerados a partir das folhas e da sala já aprovadas. Os três atlases foram convertidos de PNG para WebP por FFmpeg sem filtros, recortes ou redimensionamento, em modo lossless; o alpha dos três foi comparado ao PNG e permaneceu idêntico. Para o fundo opaco da Fenda, a integração definiu WebP com qualidade 90 para reduzir o tamanho. Os bitmaps anteriores foram preservados.

## Entregas

| Arquivo | Conteúdo |
| --- | --- |
| `web2d/assets/hero-move.webp` | 8 quadros de corrida, 4 de salto e 4 de repouso |
| `web2d/assets/enemy-move-a.webp` | 8 passos do sentinela e 8 do arqueiro |
| `web2d/assets/enemy-move-b.webp` | 8 passos do veterano e 8 do guardião |
| `web2d/assets/animation-atlases.json` | Retângulos, raízes virtuais, bounds, clips, escalas e strides |
| `web2d/assets/room-fenda.webp` | Edição da sala: abertura irregular escura no lugar do portal construído |

Os três atlases medem 1254 × 1254, com grade 4 × 4 e alpha. As 48 figuras estão contidas nas células; os bounds de inspeção usam alpha maior que 64. Não foi aplicado threshold ao arquivo de imagem.

## Clips e escala

| Clip | Atlas | Quadros | fps de referência | Stride | scaleToLegacy |
| --- | --- | --- | --- | --- | --- |
| `hero_run` | `heroMove` | 0–7 | 12 | 176 | 1.14285714 |
| `hero_jump` | `heroMove` | 8–11 | 8 | 0 | 1.14285714 |
| `hero_idle` | `heroMove` | 12–15 | 2.5 | 0 | 1.14285714 |
| `sentinel_run` | `enemyMoveA` | 0–7 | 9 | 120 | 0.88 |
| `archer_run` | `enemyMoveA` | 8–15 | 8 | 112 | 0.87745098 |
| `brute_run` | `enemyMoveB` | 0–7 | 7 | 100 | 0.8 |
| `warden_run` | `enemyMoveB` | 8–15 | 7 | 140 | 0.81140351 |

Stride é a distância mundial por ciclo; os valores são pontos de partida para calibração visual. A fase da locomoção deve acompanhar a distância percorrida. O fps de referência não altera a velocidade física do motor. Salto e repouso não usam stride.

`scaleToLegacy` multiplica os fatores já usados pelo renderer: herói 0.62, sentinela 0.79, arqueiro 0.82, veterano 1.05 e guardião 1.17. A comparação de escala é anatômica e aproximada. O fator é constante por personagem; todos os clips do herói usam o mesmo. Não normalizar a altura do corpo em cada quadro: uma pose agachada deve permanecer mais baixa.

## Raízes e apoio

`bounds` mede a ocupação do desenho, incluindo equipamento. `anchorX` e `footY` definem a raiz virtual. Não recalcular a raiz pelo último pixel de capa, arma ou pé.

- Herói: anchorX 182. Corrida: footY 276 na primeira linha e 277 na segunda. Os quadros aéreos mantêm os pés acima da raiz.
- Herói em repouso: footY 270 nos quatro quadros.
- Salto: footY 277, 244, 257 e 277 para impulso, apogeu, queda e aterrissagem. Esses offsets registram o posicionamento da figura na folha; o movimento vertical no cenário continua vindo de `z`.
- Sentinela: anchorX 172, footY 267.
- Arqueiro: anchorX 174, footY 267.
- Veterano: anchorX 169, footY 271.
- Guardião: anchorX 172, footY 266.

Os sprites preservam a identidade e mostram passos diferentes. Algumas fases opostas ainda têm leitura próxima, sobretudo no guardião. Esta entrega é um ciclo inicial para integração; a fluidez temporal, o encaixe entre estados e a ausência de deslizamento dos pés ainda precisam ser avaliados em execução. A inspeção estática não homologa uma animação final.

## Fenda e preservação da geometria

O fundo editado remove o arco da abertura superior direita, seu ornamento em losango e as duas colunas rúnicas. A nova abertura é uma ruptura vertical escura, irregular e assimétrica, sem círculo, turbilhão luminoso ou partículas embutidas. A animação da magia pertence ao Canvas.

A geração retornou **1585 × 992**, enquanto o original mede **1586 × 992**. A inspeção visual preserva o enquadramento geral da escada/patamar, mas a geração também modificou discretamente texturas fora da região solicitada. Não há garantia de identidade pixel a pixel no quadro inteiro.

Para preservar exatamente o piso e as demais áreas do fundo original, usar somente este recorte no renderer:

- Destino no mundo lógico: `[1105, 0, 390, 335]`.
- Origem no novo WebP: `[1094.640625, 0, 386.34375, 332.32]`.

O arquivo entregue é o quadro inteiro. Não foi feita composição ou alteração manual do bitmap. O renderer pode compor essa região sobre `room.webp`, mantendo o restante do fundo e as colisões existentes.

## Origem das gerações

Ferramenta: `image_gen` integrada. Os PNGs originais selecionados são preservados pela geração:

- Herói: `exec-f1e16271-90c5-4b0d-99a4-e3a6fed95706.png`.
- Sentinela/arqueiro: `exec-87afd3a9-b296-40f8-83cb-6a79654fbb96.png`.
- Veterano/guardião: `exec-000a155e-1a5e-43bf-8850-6033f2a87e82.png`.
- Sala/Fenda: `exec-1a6e075f-3412-4714-8400-39d44c36a4c3.png`.

As referências são os PNGs autorais anteriores do projeto. Não foi incorporada arte comercial externa. Os prompts abaixo documentam a intenção e as restrições; nova geração não garante reprodução idêntica dos mesmos pixels.

## Prompts completos

### Herói

```text
Use case: identity-preserve. Production animation atlas, not a design board.
Use the attached existing ELF sprite sheet as the EXACT identity/costume/style reference. Produce NEW sequential animation frames of that SAME adult male Eclipse elf, not redesigned variants: swept silver hair, pale angular face and pointed ears, obsidian asymmetric armor, petrol scarf/torn cloak, dark boots, engraved cyan longsword. Same linework, painterly cel shading, proportions and color palette. No pixel art, no 3D.
OUTPUT: exactly 16 sprites in an invisible 4-column x 4-row grid on a square TRANSPARENT canvas (prefer 2048x2048). One full-body sprite per square cell. Exactly the same camera, body scale, head size, sword size and facing in ALL 16 cells: front three-quarter view angled toward screen RIGHT, very slightly viewed from above. No camera rotations, facial redesign, costume changes, extra weapons, captions, grid lines or background.
REGISTRATION: use the same actor root and ground plane in every cell: root horizontally centered at 50% and ground baseline at 82% cell height. Standing neutral body height is 57% of cell height, the identical anatomical scale for every frame. Leave broad transparent padding: EVERY hair, cape, blade, hand and boot fully inside 12% inset cell margins. Keep feet aligned to the local ground plane in contact poses. Run bob only small, about 1% of cell height. Do not fit or resize individual poses to fill the cell.
ANIMATION IS THE PRIORITY. These are neighboring frames of a coherent cycle, with alternating near/far legs and gradual continuity of torso, head, hands, sword and cloak. Do not give eight copies of one pose. Do not give eight unrelated stances. Preserve the same runner's lean and direction. The sword stays held low and slightly trailing in the SAME hand throughout the run. It never switches hands or jumps from front to back. Free arm counterbalances the legs. Cloak streams behind without obscuring the lower legs.
ROWS 1 AND 2 = ONE 8-FRAME LOOPING RUN, read left-to-right:
1 near leg forward contact, far leg back at push-off;
2 near knee compresses under weight, far foot lifts and advances;
3 near leg supporting under hip, far knee passing forward;
4 near foot pushes off, far knee raised forward, small airborne phase;
5 far leg forward contact, near leg back at push-off (opposite of frame1);
6 far knee compresses under weight, near foot lifts and advances;
7 far leg supporting under hip, near knee passing forward;
8 far foot pushes off, near knee raised forward; flows back into frame1.
ROW 3 = FOUR JUMP PHASES, same scale and orientation: crouched impulse with bent knees; airborne apex with knees softly tucked; descent with legs extending toward landing; compressed landing with bent knees. Keep weapon safely held, no attack and no vertical movement through the cell; game code moves the root.
ROW 4 = FOUR SUBTLE IDLE BREATH FRAMES: same ready stance with sword lowered across front, inhale, highest breath, exhale, only slight chest/shoulder movement and tiny cloak movement. Feet stay planted in identical places, face and head size unchanged.
Genuine transparent alpha everywhere except the art. No drop shadows, floor, ground ellipses, particles, waves, streaks, blur or effects. No words or numbers. Entire clean isolated sprites usable directly in a 2D game.
```

### Sentinela e arqueiro

```text
Use case: identity-preserve. Production locomotion animation atlas, not a concept collection.
The attached sheet contains four established original enemy designs. Preserve the EXACT identity, face, clothing, weapon proportions, ink contours and cel-painted 2D style of its FIRST ROW (fallen sentinel) and SECOND ROW (hooded archer). Do not include the brute or guardian in this new sheet. Do not redesign or simplify into 3D/pixel art.
OUTPUT: one square transparent 2048x2048-preferred sprite atlas with precisely 4 columns x 4 rows, sixteen full-body sprites in invisible square cells. TOP TWO ROWS are an eight-frame walk/jog cycle of the SAME SENTINEL. BOTTOM TWO ROWS are an eight-frame cycle of the SAME ARCHER.
LOCKED CAMERA AND SIZE: all figures face screen RIGHT in the SAME slightly elevated front three-quarter view. Same camera zoom, head size and anatomical scale within each eight-frame cycle. No rotation across the cycle. Ground baseline at local 82% cell height, actor root at 50% width. Neutral standing body height 57% of cell; ample negative space. Every weapon/cape/foot/head stays inside the central 76% of its cell, leaving at least 12% transparent padding on every edge. No contact with grid boundaries.
SENTINEL: adult lean corrupted elf, ashen sharp face, long dark swept-back hair, pointed ears, layered dark teal and black armor with muted brass edges, tattered teal cloth, jagged sword with small red runes. Keep the sword in his SAME hand, held low at a steady angle during movement, no attack swing. Natural purposeful jog with moderate stride, knees clearly alternating and torso mildly leaned forward.
ARCHER: adult slender pale elf in deep violet hood and cloak, bronze forearm armor, attached quiver, original purple-rune bow. Carry the bow lowered in the SAME hand at a stable angle, with no arrow drawn or firing. Same walking/jogging direction and restrained torso lean throughout. Hood and face silhouette stay consistent. Cloak must not hide the leg alternation.
EACH 8-FRAME CYCLE uses precisely this order, reading across its first row then second row:
1 near leg forward heel/contact, far leg behind at toe push-off;
2 near knee bends and torso lowers slightly, far foot begins forward swing;
3 near leg vertical support under hip, far knee passes;
4 near toe pushes off behind as far foot extends forward;
5 far leg forward heel/contact, near leg behind (opposite frame1);
6 far knee bends and torso lowers slightly, near foot begins forward swing;
7 far leg vertical support under hip, near knee passes;
8 far toe pushes off behind as near foot extends forward, ready to reconnect to frame1.
These must be consecutive loop frames with leg movement, not eight idle/attack poses and not eight near-identical duplicates. Foot positions follow an elliptical gait cycle. Keep the upper body, face, bow/sword and armor highly stable. Cloth responds modestly. Max body bob about 1% of cell height.
TRUE transparent alpha, not a checkerboard. No scenery, pedestal, ground shadow, labels, text, grid, panels, effects, particles, speed lines or slash arcs. Exactly sixteen separated whole sprites, each within its own cell.
```

### Veterano e guardião

```text
Use case: identity-preserve. Production locomotion animation atlas, not a concept page.
The attached sheet contains four established enemy designs. Preserve EXACTLY the identity, face/helmet, armor, clothing, weapons, ink contours and painterly cel-shaded 2D art of its THIRD ROW (iron veteran/brute) and FOURTH ROW (runic guardian). Do not include the sentinel or archer in this new sheet. No pixel art or 3D, no new visual direction.
OUTPUT: a square transparent sprite sheet (prefer 2048x2048), exactly four equal columns x four equal rows of invisible square cells. TOP TWO ROWS = eight consecutive walking frames of the SAME BRUTE. BOTTOM TWO ROWS = eight consecutive walking frames of the SAME GUARDIAN. 16 complete sprites total.
LOCK CAMERA/PROPORTIONS: all face RIGHT in one slightly elevated front three-quarter view. Same zoom, head size, armor plate arrangement, limb length and weapon size within each eight-frame cycle. Actor root at local 50% width, ground at local 82% cell height. Brute standing body about 54% of cell height, guardian about 60%, with their reference proportions retained. Entire weapons/boots/hair/cape inside central 76% of cell (at least 12% clear padding all sides). Keep the same physical scale in every frame, never enlarge a crouch. Do not rotate the camera.
BRUTE: stocky gray-skinned heavily armored veteran, broad torso, original black iron armor with rounded spiked shoulders and muted brass fittings. Large angular shield attached to the SAME left forearm, mace in the SAME right hand. Shield held firmly near torso and mace lowered, with modest arm movement. Heavy grounded walk, controlled alternating steps; no attacking and no shielding lunges.
GUARDIAN: tall imposing armored knight, same angular violet hornlike crown/helmet, long silver-white hair, broad black-violet armor, deep purple cloak and large violet-engraved greatsword. Carry the greatsword low and diagonally forward in the SAME hands throughout the cycle; no overhead attacks and no changing weapon angle abruptly. A steady weighty stride, restrained upper-body sway. Let the legs remain visible below the cloak.
For EACH character, make a real eight-frame walking cycle, read left-to-right across two rows:
1 near foot forward contact, far foot rear toe support;
2 weight settles onto near bent knee, far heel lifts;
3 near leg supports under the hip, far leg swings through;
4 near foot moves to rear push-off, far foot reaches forward;
5 far foot forward contact, near foot rear toe support (opposite frame1);
6 weight settles onto far bent knee, near heel lifts;
7 far leg supports under the hip, near leg swings through;
8 far foot moves to rear push-off, near foot reaches forward and flows into frame1.
Neighboring frames should differ mainly in leg articulation and small weight transfer, with consistent face, armor, shield, sword and overall shape. Make both feet truly alternate; avoid a row of duplicated static stances. Moderate stride suitable for their weight. Max torso bob about 1% cell height. No motion blur or displacement across cell.
TRUE transparent alpha. No background, floor, shadows, grid lines, text, captions, particles, trails or magic waves. No detached weapons. Exactly sixteen whole isolated game sprites, within their cells.
```

### Edição da Fenda

```text
Use case: precise-object-edit.
Edit the attached ORIGINAL illustrated dungeon background. This is an in-game background whose geometry is already used by collision code, so preserve the full frame, perspective, scale and all architecture outside the specified edit region exactly. Produce the complete image at the same aspect ratio and framing as the input (native 1586x992, logical game space1600x1000). No crop, zoom, reframing, resizing of objects, new camera or style change. Keep the exact hand-painted dark ink / cel-shaded stone style.
ONLY EDIT REGION: the constructed doorway/portal on the upper-right wall, approximately logical x=1105..1495, y=0..335. This includes the COMPLETE rounded stone doorway arch, its cyan diamond ornament at the top, both narrow rune-carved door pillars and the black doorway inside. Remove that entire artificial portal frame. Do not touch the large room supports outside this region.
REPLACEMENT: extend matching irregular dark teal/slate wall masonry into the removed doorway region, then create a narrow ORGANIC RUPTURE IN REALITY and in the wall at approximately logical x=1300,y=220. It is a jagged asymmetrical vertical black fissure with rough torn edges, approximately150 pixels at maximum width and250 pixels high, from about y=80 to the back edge of the gallery around y=330. The fissure curves and forks irregularly like an ancient wound pulled open by distorted magic. Its interior is nearly black, with restrained very dark plum/indigo depth. Small cracked stone slivers embedded at the torn edges are okay.
The fissure is NOT a circular portal, NOT a ring or ellipse, NOT a regular arch or rectangular doorway, NOT a modern/sci-fi gateway. No symmetrical frame, no neon tubing, no shiny machinery, no concentric circles, no swirl, no spiral, no radiating energy lines, no luminous core, no particles or moving-looking magical trails. This static background supplies the dark opening; the game code will animate magic separately.
STRICT INVARIANTS: keep every existing torch in its exact place with the same flame and lighting; keep the entire lower floor pattern, the diagonal stairs, the complete gallery floor and its front face, the left shrine, banners, surrounding masonry, room supports and foreground stones unchanged. Do not change any walkable surface, step count or landing shape. The upper-right gallery surface begins around logical y=330, so leave that surface intact. Preserve the same overall brightness and palette outside the edited wall patch. No characters, no text, no UI. Deliver the complete background image.
```
