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

## v0.5 — Galeria dos Nomes Perdidos e objetos interativos

Esta entrega acrescenta dois WebPs e um JSON. Os assets anteriores permanecem intactos. As imagens são assets reais para integração, não quadros de proposta. A produção usou edição/geração pela ferramenta de imagens; FFmpeg apenas converteu o formato. A análise de pixels foi somente leitura.

| Arquivo | Dimensões | Uso e formato |
|---|---:|---|
| `room-echoes.webp` | 1586 × 992 | Segunda sala; WebP opaco, qualidade 90 |
| `environment-props.webp` | 1536 × 1024 | Seis objetos; WebP lossless, alpha preservado |
| `environment-props.json` | 3 colunas × 2 linhas | Células de 512 × 512, limites e pontos de apoio |

### Sala e limite da preservação geométrica

A Galeria dos Nomes Perdidos mantém o piso inferior aberto, a escada diagonal, o patamar direito, as três tochas e a Fenda irregular. Os nichos de memoriais apagados e as bandeiras violeta estão nas paredes; não foram acrescentados objetos soltos às superfícies jogáveis. A câmera e o enquadramento seguem a referência. O runtime pode desenhar o fundo no novo mundo de 2000 × 1250; os atores mantêm sua própria escala.

A inspeção visual encontrou os mesmos contornos de passagem. Uma comparação local de gradientes com o fundo original estimou deslocamento de aproximadamente −1 pixel horizontal e 0 vertical na escada e na frente da galeria. Isso é uma verificação de alinhamento aproximado, não uma declaração de identidade pixel a pixel: materiais, luz e alguns detalhes foram redesenhados. A colisão e a navegação no jogo ainda devem ser verificadas pela integração.

Fonte editada: `exec-1a6e075f-3412-4714-8400-39d44c36a4c3.png`. Resultado: `exec-f17ae2fa-9f22-4d4e-947a-0b5db10f8d04.png`.

### Contrato do atlas de objetos

`rect` contém [x, y, largura, altura] no atlas. `anchorX`, `footY` e `bounds` são locais à célula. `heightReference` mede a altura pintada usada para escala. O ponto do braseiro fica na base do corpo; a corrente sobe a partir dele. Sua altura de referência inclui a corrente, e `bodyHeightReference` informa separadamente a altura aproximada do corpo. Isso permite desenhar o conjunto com altura 185 e aplicar uma queda de 185 unidades como movimento independente.

| Índice / ID | Apoio x / y | Altura de referência | Observação |
|---|---:|---:|---|
| 0 · `coverwhole` | 255 / 485 | 372 | Coluna baixa quebrada |
| 1 · `coverrubble` | 251 / 484 | 216 | Destroços; escala natural ≈ 0,58 da altura da coluna |
| 2 · `hanging` | 257 / 489 | 457 | Corpo ≈ 165 px; corrente começa em y = 32 |
| 3 · `fallenrubble` | 259 / 452 | 194 | Destroços; escala natural ≈ 0,42 da altura do conjunto suspenso |
| 4 · `wardpedestal` | 252 / 455 | 395 | Âncora violeta selada; efeitos ativos ficam no renderer |
| 5 · `gate` | 258 / 448 | 420 | Painel completo sobe junto; intervalos entre barras são transparentes |

As proporções dos destroços são sugestões para manter o zoom da peça original. O renderer pode deliberadamente reduzir sua presença depois da destruição. `openingEnvelope` da grade é apenas um retângulo aproximado dentro da abertura visual; não é uma máscara de colisão nem um contorno exato do arco.

O PNG tem alpha real: cerca de 70% dos pixels são totalmente transparentes. Amostras dos intervalos entre as barras têm alpha 0. Os limites sólidos, medidos com alpha > 64, ficam dentro das seis células; as linhas de separação têm no máximo alpha 1/255, sem desenho atravessando. Há antialiasing suave nas bordas. O fundo escuro da prévia não é um retângulo opaco incorporado.

Fonte do atlas: `exec-95e480c7-46d1-43b8-a05d-e3a60c828fde.png`. Não houve recorte, limpeza ou alteração de desenho por script. A descida, a destruição, o bloqueio e a abertura ainda dependem do código do jogo; esta entrega não declara essas ações testadas no navegador.

### Prompts completos desta entrega

#### Segunda sala

```text
Use case: precise environment reskin edit for a shipped 2D game.
Edit the supplied illustrated dungeon room into a second chamber called the Gallery of Lost Names: an ancient ELVEN FUNERARY ARCHIVE. Return a finished full-frame background, no text of any kind. Preserve the input full framing and aspect ratio (approximately 1600x1000 logical pixels), with the SAME CAMERA, perspective, horizon, floor footprint and playable architecture. The player movement and collisions already use this exact geometry. This is a material-and-wall-decoration reskin, not a redesigned level.
STRICT GEOMETRY TO KEEP: the large open stone lower floor occupies the entire lower half; the diagonal narrow staircase remains at exactly its present position, width, angle, step count and landing height on the right; the upper-right gallery retains exactly its floor polygon, front lip, front wall and supporting shape. Keep all room structural pillars in exactly the same positions. Keep the lower foreground stone edge. Keep the left altar platform and its front ledge in their original positions and silhouettes. All three torch locations stay fixed. Do not crop, zoom, rotate, shift, add a new opening, add steps or change any walkable surface.
ART DIRECTION: same original hand-painted dark fantasy illustration, confident dark ink outlines, faceted cel-shaded worn stone, restrained painted texture, adult fantasy mood. Replace the teal-green masonry feel with charcoal/slate and muted cold violet, balanced by the same warm amber torches. Readable light on the playable floor, no black fog hiding it. Preserve individual floor stone positions and perspective seams; recolor them slightly toward cool violet without adding floor clutter.
FUNERARY ARCHIVE DETAILS: transform ONLY back-wall decorative areas between the existing structural supports into shallow orderly burial/name niches. Each niche holds an old stone memorial tablet whose markings have been worn completely away: blank scarred stone with a few non-linguistic scratch marks, absolutely no readable letters, inscriptions, symbols resembling text, labels or numbers. Slightly pointed elven niche shapes, modest carved leaf/diamond stonework. The left shrine becomes a wall of a few recessed pale memorial slabs, still behind the same existing altar. Keep the two left hanging banners in their exact locations, but make them visibly old and torn, faded dusty violet with subtle blank embroidery. Additional shallow memorial niches in the central wall panel are allowed; they must be FLAT WALL DECORATION, not projecting shelves or obstacles.
UPPER RIGHT: keep the narrow irregular organic black/plum vertical tear in reality in exactly its existing place, around logical x1300,y220. The Fenda is jagged and asymmetric, embedded in torn stone wall, not a constructed doorway. No circular portal, no rings, no arch frame around it, no futuristic light, no swirl, no particles, no glowing core. Static near-black fissure only; the runtime will animate the magic. It must not expand onto the stairs or gallery floor.
Do not add any freestanding column, urn, bookshelf, statue, tomb, crate, rubble pile, braziers, plant, obstacle or prop to the lower floor or walkable gallery. No characters, creatures, weapons, UI, game logo, typography, watermark or overlay. The result must be a clean usable game background that preserves this room's existing collision layout.
```

#### Objetos

```text
Use case: original transparent 2D game environment sprite atlas, borrowing only the illustrated stone/iron art style from the supplied room reference.
Create one finished game-ready sprite sheet of EXACTLY SIX isolated environment props arranged in a strict invisible grid: 3 equal-width columns by 2 equal-height rows, wide 3:2 canvas, six equal SQUARE cells. Reading order left to right, then next row. Each object entirely within its own cell, generous transparent padding at least 8% on all sides, no touching another cell. TRUE TRANSPARENT BACKGROUND throughout; no checkerboard painted into the image, no page, no scene, no labels, no grid lines, no framing, no text. Do not draw the supplied room.
Style: original hand-inked painted 2D dark fantasy matching the reference's strong dark contours, faceted cel shading, weathered charcoal/slate stone, muted bronze/iron and small cool violet accents. NOT 3D render, not pixel art, not glossy toy models, not photorealistic. Consistent three-quarter frontal view slightly from above: top ellipses/planes visible; objects face the viewer and slightly right, matching the room floor perspective. Small restrained contact shading only, no large oval black ground shadow. Every complete object fully visible.
FRAME 0, upper-left: a LOW BROKEN ELVEN STONE COLUMN used as physical cover. A thick squat chipped octagonal shaft and broken jagged top, about waist height to an adult character, on a broad oval/octagonal perspective base. Ancient shallow nonlinguistic elven groove ornament, dark slate with warm worn edges. Clear substantial blocking silhouette. One object, no duplicate.
FRAME 1, upper-middle: the destroyed state of EXACTLY that column: the same octagonal base broken into a compact low pile, 5–7 chunky pieces with the same chipped ornament and slate material. Keep the same apparent scale and footprint as frame0, not enlarged to fill the cell's height. It is a low rubble pile resting on the common baseline.
FRAME 2, upper-right: a HEAVY STONE-AND-IRON HANGING BRAZIER TRAP. A thick shallow stone bowl with heavy iron binding, a few dull amber coals (no flame plume or glow cloud), suspended by two short side chains joining a central vertical chain above it. The chain is fully drawn up toward the top padding. Total chain+bowl height about 78% of cell; bowl itself about one-third of that height and two-thirds of cell width. Strong readable chain links. The bowl's flat lowest base sits on the same visual baseline as the column base; chain rises ABOVE the bowl. No ceiling hook, beam, room or background. Do not make a lantern or tall standing brazier.
FRAME 3, lower-left: the fallen and shattered state of EXACTLY that heavy brazier: the same stone bowl cracked on its side, broken iron bands, a few short fallen chain links and small amber coal pieces in a compact low rubble pile. Same apparent object scale as frame2, not enlarged. No burning floor or smoke.
FRAME 4, lower-middle: a SEALED RUNIC ANCHOR on a small solid elven stone pedestal. Dark stone octagonal plinth, pointed bevels and inset opaque amethyst/violet stone in a rigid angular clamp. Small subdued engraved diamond/star grooves are okay, but no writing or readable runes. The anchor looks inert and sealed: no magic ring, no energy trails, no particles, no luminous aura. Runtime will supply active magic.
FRAME 5, lower-right: one freestanding detached medieval elven PORTCULLIS GATE PANEL: arched upper silhouette, dark iron with worn bronze braces and five vertical heavy blade-tipped bars. Two simple outer upright rails integrated into the panel, no doorway wall, no broad stone arch, no room floor. Clearly cut-out around and BETWEEN the bars. Suitable for being raised as a whole to open a passage. Slight matching three-quarter perspective. All bars and blade tips complete within cell padding.
CONSISTENT LAYOUT: center each prop in its cell horizontally. Their lowest solid base or blade tips align around 88% cell height in both rows. The two debris props are naturally lower in height and must not be zoomed up. The hanging brazier's base, not chain-top, is its placement pivot. Keep the six silhouettes widely separated, no blended shadows between cells. Only these six props, no extra weapon, person, decorative icon or illustration in empty cells. Deliver the transparent sprite sheet itself, not a mockup.
```

## Campanha — cenários, corpos modulares e quatro chefes

Esta produção acrescenta sete WebPs e dois JSONs. Todos os arquivos anteriores permanecem preservados. O material foi criado para uso real no jogo; a integração e a publicação pertencem ao runtime.

### Entregas

| Arquivo | Dimensões | Bytes | Conteúdo |
|---|---:|---:|---|
| `room-forges.webp` | 1585 × 992 | 383486 | Forjas de Obsidiana: metal, fuligem, cobre e fornos na parede |
| `room-crypt.webp` | 1585 × 992 | 374098 | Cripta dos Ecos: prata, azul e luz fria |
| `room-throne.webp` | 1585 × 992 | 364268 | Trono da Fenda: coroa em relevo e tecido violeta rasgado |
| `hub-sanctuary.webp` | 1585 × 992 | 444530 | Santuário pacífico, com relevo de árvore e pedra restaurada |
| `hero-campaign-male.webp` | 1122 × 1402 | 1088092 | Eclipse masculino desarmado, 20 poses |
| `hero-campaign-female.webp` | 1122 × 1402 | 1099284 | Eclipse feminina desarmada, 20 poses |
| `boss-campaign.webp` | 1254 × 1254 | 897360 | Quatro chefes originais, quatro poses por chefe |

`hero-campaign.json` contém o registro dos protagonistas. `boss-campaign.json` contém o registro dos chefes. Somando os sete WebPs e dois manifests, a entrega ocupa 4680714 bytes.

### Geometria dos fundos

Os quatro cenários usam a composição da Galeria como referência. O piso inferior, a escada diagonal e a galeria continuam nas mesmas posições visuais. A galeria lógica em y430–480 com altura110 é projetada em y320–370; os prompts distinguem essas coordenadas para não deslocar o patamar. Os fundos podem ser desenhados em 2000 × 1250 pelo runtime.

Não foram pintados obstáculos soltos nas áreas jogáveis. A arquitetura e as texturas do fundo são estáticas; cobertura, destrutíveis e personagens ficam em camadas separadas. A Cripta possui tochas frias: o renderer deve escolher a cor da luz ambiente pelo tema para não sobrepor um brilho âmbar incompatível.

A inspeção visual e a comparação local de gradientes com `room-echoes.webp` encontraram deslocamentos estimados entre −1 e −2 pixels horizontais e 0 vertical nos contornos da escada e da frente da galeria. Não há promessa de equivalência pixel a pixel: as superfícies foram redesenhadas. A verificação de colisão acontece no jogo.

### Protagonistas desarmados

Os dois atlases têm 4 colunas × 5 linhas. Como a largura é1122 e a altura1402, algumas células medem280 pixels e outras281. O renderer deve usar os `rect` inteiros do JSON, não presumir células de280 pixels.

| Índices | Uso |
|---|---|
| 0–7 | Corrida: oito poses |
| 8 | Idle / pronto |
| 9 | Guarda |
| 10 | Dano |
| 11 | Esquiva |
| 12–15 | Preparação, golpe, continuação e recuperação do ataque |
| 16–19 | Impulso, ápice, queda e aterrissagem |

Contrato: `atlases.male` e `atlases.female` têm `file`, `width`, `height`, `columns`, `rows`, `referenceHeight`, `portraitRect` e `frames`. Cada quadro tem `rect`, `anchorX`, `footY`, `bounds`, `handX` e `handY`. Os pontos do quadro são locais à célula; `portraitRect` usa coordenadas absolutas do atlas.

A referência anatômica escolhida é232pixels para ambos os gêneros. Para um corpo de165unidades do mundo, usar fator165/232 constante. Não normalizar a altura de cada pose: crouch, esquiva e salto devem conservar a anatomia. Os apoios da corrida e do salto são raízes virtuais registradas, não o pixel mais baixo de cada quadro; isso preserva os momentos em que os pés estão suspensos.

Os centros de mão são uma calibração visual inicial e estão dentro da máscara sólida dos40quadros. O encaixe e a rotação de cada arma precisam ser conferidos no runtime. Não há espada, arco, cajado ou outra arma incorporada nos corpos. Há20poses genéricas por gênero, não um conjunto independente para cada classe.

Os oito quadros de corrida representam fases visíveis, mas algumas fases opostas continuam próximas. Essa entrega não afirma polimento temporal final de animação. Os recortes de retrato são: masculino[83,582,145,175] e feminino[76,573,162,182], ambos a partir do idle de índice8.

### Chefes

O atlas tem4colunas×4linhas. As colunas são `idle`, `windup`, `strike` e `hurt`.

| Linha / ID | Identidade | Altura de referência |
|---|---|---:|
| 0 · `forge_keeper` | Ferrador do Sol Partido, ferreiro de obsidiana com martelo | 185 |
| 1 · `veil_weaver` | Tecelã do Véu, entidade funerária feminina com fios | 208 |
| 2 · `rift_sovereign` | O Nome Vazio, rei sem rosto com coroa e cordas de memória | 216 |
| 3 · `architect` | O Arquiteto da Ausência, sábio de pedra com instrumento de medição | 192 |

`rows` mapeia IDs para linhas. `referenceHeights` contém as quatro alturas; cada quadro repete sua `referenceHeight`. Usar uma escala fixa por chefe conserva a diferença natural entre preparação, ataque e dano. O `referenceHeight` geral208 serve apenas como fallback.

O primeiro resultado tinha duas invasões de margem: coroa do rei e ponta do instrumento. Uma segunda edição pela ferramenta de imagens corrigiu o espaçamento. O resultado escolhido mantém todas as16figuras completas dentro de suas células. **Estes chefes têm quatro poses; não foi produzido um ciclo de caminhada para eles.** O Guardião Rúnico antigo continua com sua arte aprovada.

### Origem e verificações

Fontes visuais: referências élficas fornecidas para o projeto, atlases originais já produzidos nesta conversa e o fundo original da Galeria. Não foram importados assets de jogos comerciais nem pacotes de arte externos. Licenças de arte de terceiros incorporadas nesta entrega: nenhuma; não foi atribuída automaticamente uma licençaCC0 aos resultados.

A geração e a correção raster usaram a ferramenta de imagens. FFmpeg somente converteu os quatro fundos para WebP opaco em qualidade90 e os três atlases para WebP lossless. As análises com Pillow/NumPy foram somente leitura; não houve recorte, pintura, limpeza, redimensionamento ou montagem de bitmap por script.

O alpha dos três WebPs de personagens é idêntico ao PNG escolhido, pixel por pixel. Todos os limites sólidos, medidos com alpha>64, cabem nos respectivos quadros. O alpha máximo nas bordas de célula é3/255 nos protagonistas e2/255 nos chefes. As cores RGB presentes em pixels transparentes podem aparecer em visualizadores que ignoram o alpha; não constituem um fundo opaco no asset.

Nenhum desses resultados é uma prova de integração, colisão, encaixe de arma ou animação em navegador. Essas verificações pertencem à etapa seguinte do jogo.

### Fontes PNG e prompts completos

#### room-forges

PNG escolhido: `exec-14218514-768d-4979-a3b3-d8254e881bfe.png`.

```text
Precise environment reskin EDIT of the supplied original illustrated 2D game background. Make a finished new chamber in the SAME hand-inked dark fantasy cel-shaded painted style. Preserve the ENTIRE frame, camera, perspective, structural silhouette and exact walkable geometry of the reference. Logical image coordinates are1600x1000. Do not crop, zoom, pan, widen the room, move pillars or change floor/step/landing geometry.
GEOMETRY LOCK: preserve the broad open lower floor, the entire lower foreground stone lip, and the positions/seams of the floor paving. Keep the diagonal narrow staircase at exactly the same place and angle: its lower end is around x920,y580 and its top meets the right gallery at x1050,projected y350. Keep the right gallery floor at projected y320..370, its front lip and its complete front masonry face. Ground-space gallery coordinates y430..480 have elevation110, so DO NOT mistakenly move the visible gallery down by110pixels. Keep the three torch/light attachment positions near x300,y230; x870,y240; x1530,y230.
Keep the jagged, asymmetric vertical dark Fenda tear on the upper-right wall around x1300,y225, with no constructed frame. It is an organic wound in stone/reality: no circular portal, no ellipse, no gateway arch, no glowing ring, no spiral or machinery. Its core remains dark; the runtime adds active magic.
All new theme details must be BACK-WALL material, shallow niches, wall reliefs, hanging flat banners or changes of lighting. Do not introduce any freestanding furniture, rocks, tombs, rubble piles, statues, crates, weapons, braziers, columns, lava pools, pits or barriers on the lower floor, staircase or gallery walkway. The runtime will place real interactive objects. Keep the playable floor readable with restrained texture and no cloud/fog hiding its borders. No characters, monsters, portraits, text, letters, numbers, readable runes, logo, interface, screenshot frame or watermarks. Full finished background at the reference aspect ratio, approximately1586x992.
THEME: FORGES OF OBSIDIAN. An ancient elven metalworking hall, black glassy volcanic masonry, heavily hammered dark iron braces fitted FLUSH over the existing structural supports, aged bronze seams and ember-copper edge light. Convert the left wall shrine recess into a sealed ancient forge furnace set INSIDE THE WALL, keeping the existing altar ledge in place. Small bright orange magma/fire glimpses behind narrow wall ventilation slits are allowed, all above the floor and contained in masonry. Heat-tinted bronze ornament replaces funeral leaves; subdued soot-red hanging banners at the existing positions. Existing floor and stairs remain solid black/slate flagstone, subtly warm-lit, with NO glowing ground cracks suggesting danger or new collision. Three existing torch positions remain warm amber/orange. Keep the composition clean, readable and richly illustrated, not a photorealistic industrial factory.
```

#### room-crypt

PNG escolhido: `exec-82e7acfc-c6e4-4d4a-8b95-2ae321ab7aff.png`.

```text
Precise environment reskin EDIT of the supplied original illustrated 2D game background. Make a finished new chamber in the SAME hand-inked dark fantasy cel-shaded painted style. Preserve the ENTIRE frame, camera, perspective, structural silhouette and exact walkable geometry of the reference. Logical image coordinates are1600x1000. Do not crop, zoom, pan, widen the room, move pillars or change floor/step/landing geometry.
GEOMETRY LOCK: preserve the broad open lower floor, the entire lower foreground stone lip, and the positions/seams of the floor paving. Keep the diagonal narrow staircase at exactly the same place and angle: its lower end is around x920,y580 and its top meets the right gallery at x1050,projected y350. Keep the right gallery floor at projected y320..370, its front lip and its complete front masonry face. Ground-space gallery coordinates y430..480 have elevation110, so DO NOT mistakenly move the visible gallery down by110pixels. Keep the three torch/light attachment positions near x300,y230; x870,y240; x1530,y230.
Keep the jagged, asymmetric vertical dark Fenda tear on the upper-right wall around x1300,y225, with no constructed frame. It is an organic wound in stone/reality: no circular portal, no ellipse, no gateway arch, no glowing ring, no spiral or machinery. Its core remains dark; the runtime adds active magic.
All new theme details must be BACK-WALL material, shallow niches, wall reliefs, hanging flat banners or changes of lighting. Do not introduce any freestanding furniture, rocks, tombs, rubble piles, statues, crates, weapons, braziers, columns, lava pools, pits or barriers on the lower floor, staircase or gallery walkway. The runtime will place real interactive objects. Keep the playable floor readable with restrained texture and no cloud/fog hiding its borders. No characters, monsters, portraits, text, letters, numbers, readable runes, logo, interface, screenshot frame or watermarks. Full finished background at the reference aspect ratio, approximately1586x992.
THEME: CRYPT OF ECHOES. An ancient elven memorial vault in midnight slate, silver-blue moonlit stone and faint cold opalescent mineral veins. Replace back-wall tablet decoration with shallow sealed burial niches and silver-edged erased memorial reliefs, no readable writing. A few ghostlike abstract wisp engravings are carved in the walls, not actual characters or floating spirits. Existing hanging banners become faded storm-blue and silver. Existing wall lights become cool pale blue-white ghostfire at their unchanged attachment points, balanced by modest warmer reflected stone highlights; no huge blooms. The left altar remains in its exact silhouette but has silver filigree shallowly carved into its front. Lower floor remains open, solid and fully visible, with restrained cool light. The fissure is dark navy-black. Elegiac, quiet and unsettling, not a bright ice cave.
```

#### room-throne

PNG escolhido: `exec-fde1d316-e87a-4bfb-b1ce-274eb5774f84.png`.

```text
Precise environment reskin EDIT of the supplied original illustrated 2D game background. Make a finished new chamber in the SAME hand-inked dark fantasy cel-shaded painted style. Preserve the ENTIRE frame, camera, perspective, structural silhouette and exact walkable geometry of the reference. Logical image coordinates are1600x1000. Do not crop, zoom, pan, widen the room, move pillars or change floor/step/landing geometry.
GEOMETRY LOCK: preserve the broad open lower floor, the entire lower foreground stone lip, and the positions/seams of the floor paving. Keep the diagonal narrow staircase at exactly the same place and angle: its lower end is around x920,y580 and its top meets the right gallery at x1050,projected y350. Keep the right gallery floor at projected y320..370, its front lip and its complete front masonry face. Ground-space gallery coordinates y430..480 have elevation110, so DO NOT mistakenly move the visible gallery down by110pixels. Keep the three torch/light attachment positions near x300,y230; x870,y240; x1530,y230.
Keep the jagged, asymmetric vertical dark Fenda tear on the upper-right wall around x1300,y225, with no constructed frame. It is an organic wound in stone/reality: no circular portal, no ellipse, no gateway arch, no glowing ring, no spiral or machinery. Its core remains dark; the runtime adds active magic.
All new theme details must be BACK-WALL material, shallow niches, wall reliefs, hanging flat banners or changes of lighting. Do not introduce any freestanding furniture, rocks, tombs, rubble piles, statues, crates, weapons, braziers, columns, lava pools, pits or barriers on the lower floor, staircase or gallery walkway. The runtime will place real interactive objects. Keep the playable floor readable with restrained texture and no cloud/fog hiding its borders. No characters, monsters, portraits, text, letters, numbers, readable runes, logo, interface, screenshot frame or watermarks. Full finished background at the reference aspect ratio, approximately1586x992.
THEME: THRONE OF THE FENDA. The innermost royal hall of a ruined elven sovereign, obsidian-black stone, bruised violet and aged pale gold. Back-wall shallow reliefs suggest an elongated crown and thornlike elven ornament, with NO physical throne placed on any walkable floor. The existing left wall shrine recess becomes a tall FLAT carved throne/crown memorial relief behind the unchanged altar ledge. Existing torn banners become long black-plum ceremonial cloth with ragged edges. Small folds of torn magical fabric are incorporated as subtle flat veil-like textures against the upper back wall; they must not obscure geometry or look like solid new obstacles. The same upper-right irregular fissure is near-black with very restrained violet edge tint and torn wall texture, no animated trails. The three existing lights remain ember-amber with small violet reflections nearby. The broad open floor and stairs are solid purple-black stone with pale worn edges and the same seams. A climactic dark-fantasy room, high craftsmanship, no neon sci-fi.
```

#### hub-sanctuary

PNG escolhido: `exec-e6f914db-cd9f-4cd2-a716-bb0149cc82f2.png`.

```text
Precise environment reskin EDIT of the supplied original illustrated 2D game background. Make a finished new chamber in the SAME hand-inked dark fantasy cel-shaded painted style. Preserve the ENTIRE frame, camera, perspective, structural silhouette and exact walkable geometry of the reference. Logical image coordinates are1600x1000. Do not crop, zoom, pan, widen the room, move pillars or change floor/step/landing geometry.
GEOMETRY LOCK: preserve the broad open lower floor, the entire lower foreground stone lip, and the positions/seams of the floor paving. Keep the diagonal narrow staircase at exactly the same place and angle: its lower end is around x920,y580 and its top meets the right gallery at x1050,projected y350. Keep the right gallery floor at projected y320..370, its front lip and its complete front masonry face. Ground-space gallery coordinates y430..480 have elevation110, so DO NOT mistakenly move the visible gallery down by110pixels. Keep the three torch/light attachment positions near x300,y230; x870,y240; x1530,y230.
Keep the jagged, asymmetric vertical dark Fenda tear on the upper-right wall around x1300,y225, with no constructed frame. It is an organic wound in stone/reality: no circular portal, no ellipse, no gateway arch, no glowing ring, no spiral or machinery. Its core remains dark; the runtime adds active magic.
All new theme details must be BACK-WALL material, shallow niches, wall reliefs, hanging flat banners or changes of lighting. Do not introduce any freestanding furniture, rocks, tombs, rubble piles, statues, crates, weapons, braziers, columns, lava pools, pits or barriers on the lower floor, staircase or gallery walkway. The runtime will place real interactive objects. Keep the playable floor readable with restrained texture and no cloud/fog hiding its borders. No characters, monsters, portraits, text, letters, numbers, readable runes, logo, interface, screenshot frame or watermarks. Full finished background at the reference aspect ratio, approximately1586x992.
THEME: PEACEFUL SANCTUARY HUB. A restored ancient elven refuge in warm pale slate, muted sage/petroleum blue, soft silver ornament and gentle amber light. Preserve the same hall and all its walkable geometry. The existing left shrine niche becomes a calm blank carved tree/leaf memorial relief behind the same fixed altar ledge. Existing wall banners become repaired dusty teal fabric with modest geometric leaf embroidery, no words. A few small carved stone leaves and very shallow moss along non-walkable back-wall seams suggest care and renewal, but NO vegetation, vases or objects on the open floor. Keep the upper-right organic fissure in the same place but narrow, dormant and almost closed, a dark hairline wound with a faint desaturated silver edge; not a portal door. Clean readable floor, no hostile corruption, no monsters, no NPCs; they will be placed by the game. Serene hand-painted lighting and a safe rest-place mood, keeping the same visual universe.
```

#### hero-campaign-male

PNG escolhido: `exec-95d9d3a5-f928-477d-bcce-9c4043a78a31.png`.

```text
Create a finished ORIGINAL GAME SPRITE ATLAS, not an illustration board. Use the supplied original hero sprite sheet as the exact clothing, anatomy, palette and rendering reference. Remove every weapon from the character in every frame. This is a modular UNARMED animation body for attaching six different weapons later in game code.
OUTPUT: TRUE transparent background, portrait4:5 canvas, EXACTLY4equal columns by5equal rows =20 SQUARE invisible cells. Approx1280x1600 if available. Uniform camera and anatomical scale in every cell. Every complete figure remains inside its own cell with generous transparent padding (at least8% sides,10%top/bottom). No text, labels, grids, arrows, extra figures or scene. Transparent pixels outside the figures, no baked shadow ellipses or checkerboard.
STYLE/DESIGN: original adult elf, silver hair, long pointed ears, pale ash skin, sharp mature face, blackened asymmetrical plate shoulder armor, engraved silver bracers and greaves, dark petrol-blue fitted tunic and torn cape, small restrained cyan details. Strong dark ink contours, rich hand-painted cel shading, same illustrated2D game style as reference; NOT3D rendering, not pixel art, not chibi, not a child, not green tunic. Same face, hair, ear length, proportions, armor pieces, cape length and boot design through all20frames. Face and body look to screen-RIGHT in a consistent three-quarter frontal view. Do not turn the character around or mirror the costume halfway through the cycle.
ABSOLUTELY NO SWORD, BLADE, DAGGER, STAFF, BOW, SHIELD, SCABBARD OR HELD OBJECT anywhere. No weapon strapped on the back, no sword hilt, no blade-shaped magic, no slash trail, particles or spell effect. Both hands visible and EMPTY, naturally curled fingers with a plausible grip opening for a future weapon added by the renderer. The figure must still read as an experienced armored warrior. Do not let the input reference's sword survive in any frame.
EXACT FRAME LAYOUT in reading order:
ROW1, cells0..3: first HALF of an eight-frame RUN CYCLE.0right-leg forward contact with rear foot back;1down/recoil with forward knee flexed under body;2passing with rear knee swinging through;3up/push-off with brief airborne phase. Natural shoulder/hip counter-rotation and arm swing, no costume changes.
ROW2, cells4..7: SECOND HALF of that same RUN CYCLE, opposite legs.4left-leg forward contact;5down/recoil on left leg;6opposite passing;7up/push-off. It must alternate the two legs, not repeat the same four drawings. Keep the torso root horizontally registered within each cell, with only modest natural vertical run motion; cape follows and never extends into other cells.
ROW3, cells8..11:8standing ready idle with hands empty near the waist;9braced guard with both empty forearms raised at chest height;10hurt recoil with torso leaning back;11low forward dash to the right, cape flowing behind.
ROW4, cells12..15: four phases of ONE MELEE ATTACK using an empty dominant hand where a separate weapon can be attached.12anticipation, dominant fist raised near/above rear shoulder;13diagonal strike toward the right, dominant arm extending;14follow-through with body weight forward and hand reaching right;15recovery, empty hand returning toward waist. Make the attack phases visibly different while preserving anatomy and camera. Do not paint an invisible-weapon outline, slash arc or effect.
ROW5, cells16..19:16jump impulse/crouched launch;17airborne apex with legs tucked moderately;18descent with one leg preparing to land;19soft landing crouch. Anatomical size remains unchanged; crouched poses are naturally lower, never enlarged to fill the cell.
Use a coherent animation cycle with stable head size and root placement, not twenty unrelated character illustrations.
GENDER/IDENTITY: the same masculine Eclipse adult elf as the original gameplay sprites, with short swept-back silver hair, broad angular brow and athletic adult proportions. Keep his original silhouette and armor. References with weapons specify style only; every output hand is empty.
```

#### hero-campaign-female

PNG escolhido: `exec-49fdab15-692a-4b19-a705-7e46442f7a16.png`.

```text
Create a finished ORIGINAL GAME SPRITE ATLAS, not an illustration board. Use the supplied original hero sprite sheet as the exact clothing, anatomy, palette and rendering reference. Remove every weapon from the character in every frame. This is a modular UNARMED animation body for attaching six different weapons later in game code.
OUTPUT: TRUE transparent background, portrait4:5 canvas, EXACTLY4equal columns by5equal rows =20 SQUARE invisible cells. Approx1280x1600 if available. Uniform camera and anatomical scale in every cell. Every complete figure remains inside its own cell with generous transparent padding (at least8% sides,10%top/bottom). No text, labels, grids, arrows, extra figures or scene. Transparent pixels outside the figures, no baked shadow ellipses or checkerboard.
STYLE/DESIGN: original adult elf, silver hair, long pointed ears, pale ash skin, sharp mature face, blackened asymmetrical plate shoulder armor, engraved silver bracers and greaves, dark petrol-blue fitted tunic and torn cape, small restrained cyan details. Strong dark ink contours, rich hand-painted cel shading, same illustrated2D game style as reference; NOT3D rendering, not pixel art, not chibi, not a child, not green tunic. Same face, hair, ear length, proportions, armor pieces, cape length and boot design through all20frames. Face and body look to screen-RIGHT in a consistent three-quarter frontal view. Do not turn the character around or mirror the costume halfway through the cycle.
ABSOLUTELY NO SWORD, BLADE, DAGGER, STAFF, BOW, SHIELD, SCABBARD OR HELD OBJECT anywhere. No weapon strapped on the back, no sword hilt, no blade-shaped magic, no slash trail, particles or spell effect. Both hands visible and EMPTY, naturally curled fingers with a plausible grip opening for a future weapon added by the renderer. The figure must still read as an experienced armored warrior. Do not let the input reference's sword survive in any frame.
EXACT FRAME LAYOUT in reading order:
ROW1, cells0..3: first HALF of an eight-frame RUN CYCLE.0right-leg forward contact with rear foot back;1down/recoil with forward knee flexed under body;2passing with rear knee swinging through;3up/push-off with brief airborne phase. Natural shoulder/hip counter-rotation and arm swing, no costume changes.
ROW2, cells4..7: SECOND HALF of that same RUN CYCLE, opposite legs.4left-leg forward contact;5down/recoil on left leg;6opposite passing;7up/push-off. It must alternate the two legs, not repeat the same four drawings. Keep the torso root horizontally registered within each cell, with only modest natural vertical run motion; cape follows and never extends into other cells.
ROW3, cells8..11:8standing ready idle with hands empty near the waist;9braced guard with both empty forearms raised at chest height;10hurt recoil with torso leaning back;11low forward dash to the right, cape flowing behind.
ROW4, cells12..15: four phases of ONE MELEE ATTACK using an empty dominant hand where a separate weapon can be attached.12anticipation, dominant fist raised near/above rear shoulder;13diagonal strike toward the right, dominant arm extending;14follow-through with body weight forward and hand reaching right;15recovery, empty hand returning toward waist. Make the attack phases visibly different while preserving anatomy and camera. Do not paint an invisible-weapon outline, slash arc or effect.
ROW5, cells16..19:16jump impulse/crouched launch;17airborne apex with legs tucked moderately;18descent with one leg preparing to land;19soft landing crouch. Anatomical size remains unchanged; crouched poses are naturally lower, never enlarged to fill the cell.
Use a coherent animation cycle with stable head size and root placement, not twenty unrelated character illustrations.
GENDER/IDENTITY: an adult FEMALE Eclipse elf, based on the silver-haired woman at the LEFT of the attached female concept reference. Preserve her mature sharp elven face, pointed ears and practical full armor. Distinct medium-long silver hair gathered into a high ponytail with loose swept strands; the ponytail and cape follow movement coherently. Athletic female anatomy with slightly narrower shoulders than the masculine reference, fully covered chest/legs and the same practical armor language. Do not merely scale the male smaller, do not sexualize or change into a different costume. Match the gameplay sprite sheet's detail level and three-quarter right-facing camera. Use only the silver/petroleum/cyan palette; ignore the red and violet concept variants. References with weapons specify style only; all output hands empty.
```


#### boss-campaign — criação

PNG inicial: `exec-ee5e0ba4-6f79-4144-ba0c-1315e14ae763.png`. Este resultado foi substituído pela correção de margens abaixo.

```text
Create a finished ORIGINAL transparent game sprite sheet containing FOUR DISTINCT DARK FANTASY BOSSES, matching the hand-inked painted cel-shaded 2D style of the supplied original enemy atlas. The supplied atlas is STYLE/CAMERA reference only: do not duplicate its four characters, weapons or costume designs. These are four new original major enemies for an elven fantasy action game.
FORMAT: square canvas, STRICT invisible4columns×4rows =16equal square cells, reading order. Each row is one boss in4poses. Each complete figure, weapon, cape and ornament remains fully within its cell with at least8%transparent margin. Never overlap neighboring cells. TRUE alpha-transparent background, no checkerboard texture, no paper, no scene, no opaque colored backdrop, no large shadow oval. No typography, labels, grid lines, UI or watermarks.
CAMERA: consistent three-quarter frontal view, facing screen RIGHT, same anatomical size across all4poses of each boss. Keep the support/root centered horizontally and near88%cell height; the same head/crown/shoulder proportions throughout each row. Bosses may have different anatomy across rows. Rich detailed contour ink, faceted painted shading, worn stone/metal/cloth, mature dark fantasy. Not3D, not pixel art, not chibi, not primitive boxes/capsules.
COLUMNS FOR EVERY ROW:
0idle: poised threatening full-body standing stance.
1windup: unmistakable anticipation, weapon/arms raised, clear opening before the attack.
2strike: committed attack or casting extension toward screen right, a distinct follow-through with readable torso and legs.
3hurt: recoil with body leaning back or one knee flexing; same character and costume, no blood.
Do not paint large attack arcs, lightning, flames, spell explosions, projectiles or particle clouds; the runtime creates those. Small intrinsic emissive details in eyes/armor are okay. Ensure each row is an animation set of the same design, not4variations of the character.

ROW0 — FORGE_KEEPER / FERRADOR DO SOL PARTIDO:
A colossal ancient elven master-smith, thick powerful adult proportions and visible pointed ears, ash-gray weathered face, short iron-gray beard. Broad layered armor forged from black obsidian plates and hammered dark iron, narrow bronze/copper joints, a heavy torn leather forging apron. A broken sun medallion on the chest is an original abstract split-disc engraving, no text. He carries one enormous angular smith's HAMMER with dark stone head, bronze bands, long iron handle and a very restrained ember seam. Both hands control the hammer consistently. Idle holds it low beside the body; windup raises it above the shoulder; strike drives it down-forward toward the right; hurt recoils while keeping the hammer. His body should occupy only about60–65%cell height so the raised hammer always fits. No molten lava puddle or fire plume.

ROW1 — VEIL_WEAVER / TECELÃ DO VÉU:
A tall spectral ADULT FEMALE elven funerary weaver, narrow elegant yet unnerving silhouette, pale silver-blue skin, elongated pointed ears and a calm severe adult face visible beneath a layered translucent dark blue veil. Fully clothed in a long, frayed midnight-blue robe with silver ceremonial lamellae, bone-white thread bobbins and knotted cords integrated into her belt/shoulders. Long slender EMPTY hands with just a few short fine silver threads stretched between the fingers; no floating frame, enormous web or background veil. Feet or pointed robe hem clearly define a stable ground root. Idle gathers her hands; windup lifts both forearms and draws the short threads taut; strike extends the leading arm strongly right; hurt folds back. Her female silhouette and veil must be clearly different from the armored masculine bosses, without sexualization.

ROW2 — RIFT_SOVEREIGN / O NOME VAZIO:
An unnaturally tall FACELESS ELVEN KING whose face is a deep black empty oval within a rigid angular dark crown. No visible eyes, mouth or ordinary skull face. The crown has a split central point and asymmetrical worn pale-gold prongs. Long black-plum royal robes over narrow obsidian ceremonial plate, layered torn mantle, and ROOT-LIKE memory cords wrapped around the lower robe and forearms. The cords are part of his costume, contained inside the sprite; no ground roots extending outside the cell. Hands appear as dark clawlike ceremonial gauntlets, no conventional sword. Idle upright and regal; windup draws one hand to the empty chest and raises the other; strike reaches strongly right with long gloved fingers; hurt bends and clutches the void. Intrinsic violet seams are tiny and muted. The main impression is a crowned absence, not a generic hooded mage or sci-fi alien.

ROW3 — ARCHITECT / O ARQUITETO DA AUSÊNCIA:
A colossal ancient WISE ELVEN STATUE animated into a solemn ritual combatant. Heavy carved gray-lilac stone body with a sculpted mature bearded face, long pointed stone ears, deep engraved angular robes and draped monumental stone cloth, some small worn fractures. The statue has two clear violet eyes and fine original geometric inlays. Distinct from the smith: broad dignified statue silhouette with long carved robe and bare stone hands, no forging armor/apron. Carries a ceremonial RUNIC MEASURING INSTRUMENT, an ancient oversized caliper/compass with two curved engraved stone/bronze arms and a central violet inset; it is an original fantasy surveying tool, not a staff or futuristic gadget. Idle holds the closed instrument low; windup lifts it open before his chest/shoulder; strike extends it right in a decisive geometric gesture; hurt recoils with it close to the body. Preserve the same instrument design in all4poses. NO huge magic circle, no ring around the statue, no floating diagrams or text.

All16figures are fully visible and cleanly separated. Keep feet/root and zoom consistent in each row, including naturally shorter recoils. Original characters, no commercial game characters or logos. Deliver the usable atlas itself.
```

#### boss-campaign — correção selecionada

PNG escolhido: `exec-198ce899-1a2d-499c-89cf-20b059d11f0e.png`.

```text
Precise sprite-sheet EDIT of the supplied4×4original boss atlas. Preserve ALL FOUR ORIGINAL CHARACTER DESIGNS, every costume/material/palette/face/weapon, the four poses per row, the illustrated ink/cel-shaded style and the transparent background. Do not redesign, swap, add or remove any boss.
The only required correction is SPRITE PACKING SAFETY. Keep exactly4equal columns by4equal rows on the same square canvas. Every complete character AND its weapon/ornament must be contained within its own invisible cell with at least12%transparent padding on ALL FOUR SIDES. Scale down figures as necessary to fit; apply one consistent scale to all4poses in each row, preserving anatomical size through that row. Center their support roots horizontally; set standing foot/robe support baseline around84%of cell height, NOT at the cell edge. Leave generous clear transparent gutters between rows and columns. No invisible remnants/ghost copies in another cell.
Specific defects to correct: the crowned faceless king at row3,column1 currently reaches through the top of its cell; give the entire crown clear top padding. The statue-architect at row4,column3 has a long compass/caliper instrument crossing the RIGHT cell boundary; make the COMPLETE instrument fit with generous right padding, and remove its stray tip from row4,column4. The smith's raised hammer and every robe/cape must also fit comfortably. Prefer a smaller complete figure to any clipped detail.
Row1 remains the obsidian master-smith with hammer; row2 the pale female veil-weaver with fine short threads; row3 the empty-faced crowned king; row4 the wise bearded stone architect with measuring instrument. Columns remain idle,windup,strike,hurt. Do not add any animation trail, shadow disk, floor, background, text, labels or grid. TRUE transparent pixels outside the16clean complete sprites. Deliver the corrected usable atlas.
```

## Revisão de apresentação do combate — 29/11/2026

Esta rodada **não gerou nem substituiu atlas**. Os dois corpos de vinte poses e seus pontos de mão continuam sendo a fonte raster. A implementação acrescenta amostragem de ação em `animation.mjs` e desenho de equipamento/assinatura em `campaign-renderer.mjs`.

- `sampleHeroAction(actor, {classId, reducedMotion})` usa `attackKind`, `attackElapsed`, `attackDuration`, `attackReleaseAt`, `attackSerial` e a direção do motor. Produz preparação, liberação e recuperação; fornece `campaignIndex` para escolher a pose existente.
- As seis classes recebem sequências e trajetórias de equipamento distintas. Os três básicos do guerreiro diferem em sentido e extensão. A flecha deixa a mão no instante da emissão; o escudo mantém sua orientação enquanto o martelo gira; o livro fica abaixo do rosto.
- O corpo usa deslocamento decorativo limitado a 10 unidades em X e 12 em Y, rotação até 0,12 radiano e escala próxima de 1. A colisão não muda. As duas pós-imagens breves do Herdeiro da Brasa são removidas com movimento reduzido.
- E e R acentuam preparação e liberação. A Suprema é ativação da Fúria: pulso próximo do corpo, seguido por assinatura mais fraca enquanto `furyTimer > 0`. Não há explosão de dano ou teleporte fictício.
- `drawHeroCastGround` desenha marcas abertas até 30 unidades dos pés, sem área preenchida de dano. A integração deve preservar os avisos inimigos sobre os efeitos do herói.
- `sampleEnemyPosture` adiciona pequenos sinais de postura para as funções do catálogo. Não cria um avanço visual independente do deslocamento real.
- O relógio de apresentação usa `state.time`, portanto uma pausa não continua animando o grimório ou o brilho. Ferimento não esconde a liberação de uma ação válida. A opção de movimento reduzido conserva os mesmos tempos de ação.

Validação desta frente: **21/21 testes Node** de animação e renderizador passaram, incluindo onze verificações novas do contrato. A regressão final executa o motor a 60 Hz e confirma que a flecha sai da mão na sexta atualização de R; `attackReleased` prevalece sobre o erro de arredondamento do relógio. Isso verifica estado, tempos e chamadas Canvas, não comprova suavidade visual de uma partida. A integração, capturas e revisão da execução são conduzidas separadamente.

O brief reutilizável, os contrapontos reais entre motor/apresentação/interface, os critérios de aceitação e as fontes oficiais estão em [PROMPT_DIRECAO_DE_COMBATE.md](PROMPT_DIRECAO_DE_COMBATE.md). A limitação continua explícita: transformar quatro poses de ataque não equivale a produzir novos desenhos intermediários de braço, mão e tecido para cada poder.
