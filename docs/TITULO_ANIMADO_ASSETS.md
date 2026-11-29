# Assets para animação da abertura

## Entrega e limites

Foram produzidas duas edições da arte autoral aprovada `web2d/assets/title.webp`, usando a skill imagegen e a ferramenta nativa de edição. O original permanece intacto. Os arquivos novos são `title-background.webp`, `title-hero.webp` e `title-scene.json`.

O fundo não contém o protagonista, sua capa ou sua espada. O recorte transparente conserva a identidade, a pose e a grande escala da figura à direita, incluindo o corte natural do corpo no rodapé. Não é uma segmentação pixel a pixel: a edição reconstruiu pequenos traços do cabelo e da capa. Não foram produzidos novos quadros, poses, pernas ou pés.

A animação integrada é uma ilustração articulada por malha: respiração curta no tronco, movimento nas pontas do cabelo e extremidades da capa, com rosto/orelhas e o conjunto antebraço–mão–espada rígidos. Não simula caminhada ou uma ação de combate nova. O módulo `title-scene.mjs` integra o movimento; estes assets sozinhos são duas imagens estáticas.

A implementação final usa uma grade regular de 10×10 células e 200 triângulos. A amostragem recebe uma margem de 2 pixels para eliminar as costuras visíveis entre recortes. Essa grade substituiu faixas estreitas que esticavam a roupa durante o gesto da espada; os sete testes geométricos e de ciclo de vida passaram com os limites originais. A composição foi inspecionada no navegador em 1363×936 e em um iframe de 667×375. O registro completo está em [VALIDACAO_1_1.md](VALIDACAO_1_1.md).

## Dimensões e registro

| Arquivo | Dimensões reais | Formato | Tamanho |
|---|---|---|---:|
| `title-background.webp` | 1585 × 992 | WebP opaco, qualidade90 | 220836 bytes |
| `title-hero.webp` | 1585 × 992 | WebP com alpha, lossless | 684846 bytes |
| `title.webp` original | 1586 × 992 | WebP opaco preservado | — |

Os dois novos arquivos usam o mesmo quadro completo, sem recorte adicional. O palco lógico permanece1586 × 992: a largura é mapeada pelo fator1586/1585; a altura não muda. `title-scene.json` especifica o tamanho real das imagens, a colocação no palco e as zonas de proteção. As coordenadas de proteção estão no espaço do palco. O retângulo `sourceBounds` está em pixels do arquivo e foi medido com alpha>8: x472,y11,largura1023,altura981.

O alpha do protagonista foi verificado: 68,57% dos pixels têm alpha zero; o interior é praticamente opaco, com alpha típico253/255. A conversão PNG→WebP preservou exatamente o canal alpha e os valores RGB dos pixels visíveis. Não foi pintada uma textura quadriculada nem inserido fundo preto.

As regiões rígidas são limites conservadores inspecionados na saída final, não máscaras anatômicas perfeitas. O rosto deve receber uma transformação única e sem deformação local. O polígono da arma protege antebraço, mão, punho, guarda e lâmina no mesmo grupo. Com essa rigidez garantida pelo módulo de integração, o gesto da arma foi aprovado com rotação máxima de **1,4°**, mantendo a translação máxima de **2 unidades**. A última faixa inferior permanece fixa, já que os pés não aparecem, exceto na região da arma: sua transformação rígida tem prioridade para que a ponta da lâmina não se dobre. As demais amplitudes do JSON permanecem inalteradas e foram conferidas na revisão do movimento integrado.

A troca do título estático pelo composto deve acontecer somente após o fundo e o recorte estarem carregados. Em falha de carregamento, conservar a abertura original. Não desenhar o original e o recorte animado simultaneamente: isso duplicaria o personagem.

## Proveniência

Referência editada: arte própria já usada pelo projeto. Nenhum personagem, imagem ou áudio comercial foi importado. Geração da dupla em cerca de67segundos nesta execução; duração não é garantia para chamadas futuras. PNGs intermediários ficaram fora do repositório.

- Fundo: `exec-db4cff61-67be-4d0a-bfcf-c4a63bbc5800.png`.
- Protagonista: `exec-0eb6fa4b-7339-4d73-82c6-07817fe271bd.png`.
- Conversão: FFmpeg/libwebp, apenas formato/compressão; nenhum redesenho posterior.

## Prompts utilizados

### Fundo sem protagonista

```text
Use case: precise-object-edit. Asset type: production background plate for the existing illustrated browser-game title screen. Image1 is the EXACT edit target and composition to preserve. Remove ONLY the large silver-haired elf protagonist in the foreground: remove his whole head, hair, body, every hand, cape, sword, hilt and all character-associated outlines. Reconstruct the stone architecture, flagstone floor, stair area, atmospheric mist and restrained existing lighting that were occluded by his silhouette. Preserve the entire camera, framing, canvas aspect, all existing architectural edges, cyan opening at upper right, torches, perspective, dark left negative space and painted ink/cel-shaded illustration style. Original canvas is1586x992 (wide16:10); output the SAME full canvas and registration, not a crop or zoom. The lower edge is the same image boundary. Keep the deep dark left half clean for the existing menu text, but do not add any text, logos or UI. Retain exactly the current environment color mood: charcoal stone, dark petroleum shadows, amber torches, cyan magical light. No characters, silhouettes, ghosts, weapons, floating armor, new props, changes of architecture or new composition. This is a clean scene plate for compositing the original hero back over it, so the reconstructed region should look naturally continuous rather than leave a human-shaped dark patch. Do not change any visible pre-existing scene region unnecessarily. Opaque finished image.
```

### Recorte transparente

```text
Use case: background-extraction, identity-preserve. Asset type: production transparent foreground layer for the supplied existing illustrated game title. Image1 is the EXACT edit target, not a loose inspiration. Isolate ONLY the large foreground silver-haired adult elf protagonist AND his complete cape, hair, ears, armor, hands, sword and hilt, keeping the subject's existing pixels/design as faithfully as possible. Remove ALL stone architecture, stairway, torches, magical opening, floor, mist and background light rays. TRUE alpha-transparent background, no colored fill, no checkerboard texture, no shadow ellipse and no background glow remnants. Preserve the same mature angular face and expression, cyan facial markings, swept silver hair, pointed ears, engraved dark armor, dark petroleum-blue cloth, shoulder silhouette, sword runes, lighting, detailed ink contours and painted shading. DO NOT redraw him as a smaller gameplay sprite or full-body character. PRESERVE the exact original pose, scale, shape, placement and camera. CANVAS REGISTRATION IS CRITICAL: original full canvas1586x992 (wide16:10); retain that entire canvas, with the figure still large on the RIGHT and extensive EMPTY TRANSPARENT SPACE on the LEFT. Hero silhouette roughly starts at x480, head top near y20, sword point near x1490,y965. The lower body/cape is naturally CUT OFF by the BOTTOM image edge in the original; preserve that original cutoff. Do NOT invent missing legs or feet, do not move/center/shrink/zoom the figure to fit it all. Keep even fine stray hair tips and torn cape edges but remove attached environment fragments. Retain the original rim-light already painted on the character; do not invent a new halo or particles. No text, UI, extra characters or detached copies. Output a single exact-position foreground character layer usable over the clean background plate.
```

