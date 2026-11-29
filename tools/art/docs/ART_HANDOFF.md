# Andarilho da Fenda — entrega de arte 3D do piloto

## Escopo e autoria

Malhas próprias construídas em Blender 4.3.2 por perfis, superfícies e detalhes desenhados por código, a partir da direção de arte das referências do projeto. Não há modelos de terceiros, downloads de bibliotecas, chamadas a geradores 3D, serviços pagos ou automações de contas nesta entrega. Os arquivos Python são a fonte reproduzível. Os renders são das malhas exportáveis, não imagens conceituais de um resultado futuro.

Esta é arte de piloto funcional. Já oferece rosto élfico, orelhas, cabelo, armadura, capa, mãos, armas e inimigos com silhuetas distintas. Continua distante da ilustração final em anatomia, cabelo, pintura de superfície, acabamento e expressividade. A base foi feita para substituir as cápsulas e caixas visíveis no jogo e permitir avaliação real em movimento.

## Personagens

Use `elfo_eclipse_equipped.glb` e `elfa_eclipse_equipped.glb` para as seis classes. Os arquivos `elfo_eclipse.glb` e `elfa_eclipse.glb` são as versões anteriores somente com espada. Cada versão equipada tem dez malhas: um corpo e nove peças de equipamento, um esqueleto e sete animações. Todas as peças estão visíveis na importação: o código deve ocultar o equipamento e ativar apenas o da classe escolhida.

| Classe | Prefixos de malhas a exibir |
|---|---|
| Guerreiro | `Weapon_Sword_Runic` |
| Tanque | `Weapon_Shield`, `Weapon_Mace` |
| Arqueiro | `Weapon_Bow` |
| Mago | `Weapon_Staff` |
| Bruxo | `Weapon_Grimoire`, `Weapon_Chains` |
| Demônio | `Weapon_Claws_L`, `Weapon_Claws_R` |

Blender pode acrescentar sufixos numéricos, por exemplo `.001`. Comparar pelo prefixo. As armas já estão deformadas pelos ossos das mãos; não acrescentar outra transformação de mão por cima sem remover o vínculo original.

- Origem junto aos pés; eixo vertical Y no GLB; frente -Z para Godot.
- Altura humana aproximadamente 1,9 m; escala 0,9 já exportada na raiz.
- Corpo masculino: 6.313 vértices e 11.964 triângulos; feminino: 6.937 vértices e 13.180 triângulos. Equipamento acrescenta geometria.
- Esqueleto de 19 ossos. `Hand.R` e `Hand.L` disponíveis para BoneAttachment3D. Há ossos de perna, braço, cabeça, tronco e capa.
- Clipes: `idle`, `run`, `attack_01`, `dash`, `jump`, `hit`, `death`. São animações originais simples; não há locomoção de raiz, IK, ajuste a terreno, animação facial ou seis conjuntos de ataques específicos de classe.
- A espada tem orientação de repouso para baixo. Arco, livro e escudo ficam na mão esquerda; cajado, maça e corrente na direita.

## Materiais e paletas

Os materiais são cores de superfície, sem atlas ou texturas externas. Preservar separação para personalização. Principais nomes:

`Cloth_Primary_Eclipse`, `Cloth_Lining_Petrol`, `Leather_Graphite`, `Armor_Obsidian`, `Armor_Faceted_Blue`, `Engraving_Silver_Teal`, `Ink_Inlays`, `Runes_Ice_Cyan`, `Hair_Silver`, `Hair_Highlight`, `Hair_Shadow`, `Skin_Ashen_Elf`, `Skin_Lip_Ear`, `Blade_Satin_Silver`, `Buckle_Antique_Silver`.

Eclipse está pronta como paleta de origem. Sangue Lunar e Crepúsculo devem ser aplicadas por material no jogo. Não alterar tons de pele indiscriminadamente junto com o tecido. As runas têm emissão no material glTF, mas bloom depende do renderizador do jogo.

## Inimigos

| GLB | Geometria e equipamento | Porte |
|---|---|---|
| `enemy_sentinel.glb` | Espadachim corrompido, espigões de ombro, espada | Humano |
| `enemy_archer.glb` | Capuz sem cabelo atravessando, arco | Humano esguio |
| `enemy_veteran.glb` | Visor/elmo, corpo mais largo, escudo e maça | Largo |
| `enemy_guardian.glb` | Coroa com chifres, armadura violeta, espada | Gigante |
| `enemy_architect.glb` | Capuz, máscara de pedra, cajado e grimório | Alto |

Todos têm um esqueleto e os sete clipes acima. Escalas de porte já constam na raiz. Reutilizam a base élfica e não representam cinco produções independentes completas. Cada inimigo usa cópias próprias dos materiais com prefixo de arquétipo.

## Kit de cenário

GLBs estáticos sem colisões, scripts, luzes ou lógica de interação. O portal contém arco de pedra e runas; o efeito energético deve ser acrescentado no jogo. A tocha tem chama em geometria, sem animação ou luz incorporada. A chave faz parte do GLB do pedestal e pode ser localizada pela malha com prefixo `Golden_Key`.

| GLB | Dimensões aproximadas |
|---|---|
| `stone_wall.glb` | 4 m de largura, 3 m de altura, 0,5 m de profundidade |
| `stone_floor.glb` | Módulo 4 × 4 m; superfície no nível zero |
| `runic_pillar.glb` | 2,86 m de altura |
| `portal_arch.glb` | 3,76 m de largura, 3,98 m de altura |
| `key_pedestal.glb` | Pedra de 1,02 m, chave até 1,5 m |
| `heal_crystal.glb` | Cristais até 1,46 m |
| `torch_sconce.glb` | Aproximadamente 1 m de altura; frente +Z |

Os módulos de cenário têm frente +Z, origem no centro da base e eixo Y vertical. Suas peças foram consolidadas por material para evitar uma chamada de desenho por pedra. Para ambientes grandes, instanciar os módulos repetidos e medir draw calls. Não instanciar centenas de cópias sem orçamento de desempenho.

## Validação e limites

Os três scripts foram executados em Blender headless, exportaram GLBs e produziram os renders de inspeção `elfos_eclipse_piloto.png`, `elfos_detalhe_piloto.png`, `bestiario_piloto.png` e `santuario_kit_piloto.png`. Metadados GLB foram inspecionados para malhas, skins e nomes de clipes. A validação de importação, movimento, paletas, colisão e desempenho no Godot/navegador cabe ao teste integrado do jogo.

A qualidade visual atual é deliberadamente descrita como piloto. Ainda é necessário ajustar poses de mãos por arma, contatos dos pés, interpenetração da capa, transições e ataques específicos, suavizar anatomia/cabelo, melhorar UV/pintura e reduzir materiais/draw calls. Não há LODs prontos, texturas pintadas, animação de tecido ou certificação de desempenho móvel.

## Reproduzir

Executar, nesta ordem, com Blender 4.3.2:

1. `build_elf_pilot.py` — base masculina/feminina, rig, animações, GLBs e render.
2. `build_equipment_enemies.py` — equipamentos, variantes de inimigos e render.
3. `build_room_kit.py` — módulos de cenário, props e render.

As fontes em `tools/art` resolvem seus helpers a partir de `__file__`. `RIFT_ART_OUTPUT` define a pasta de saída; o padrão é `generated-art` na raiz do projeto. `RIFT_SKIP_RENDER=1` pula os renders e preserva os arquivos `.blend` intermediários necessários entre etapas. O comando `python tools/build_assets.py --skip-render` executa as quatro etapas, valida os GLBs e os copia para o jogo. Os renders opcionais usam Cycles CPU, sem denoising, para compatibilidade com Blender sem OpenImageDenoise.
