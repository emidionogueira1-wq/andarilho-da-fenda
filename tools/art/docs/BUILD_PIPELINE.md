# Geração local dos assets

## Requisitos

As quatro etapas foram verificadas com Blender **4.3.2**. O orquestrador usa apenas a biblioteca padrão do Python; a modelagem e a exportação usam o Python incorporado do Blender e seu exportador glTF. Não há conta, chave de API, download de modelos, serviço remoto ou dependência Python adicional.

## Executar

Na raiz do projeto:

```sh
python tools/build_assets.py --skip-render
```

Se Blender não estiver no PATH:

```sh
python tools/build_assets.py --blender /caminho/para/blender --skip-render
```

Para conferir a geração sem trocar os assets do jogo:

```sh
python tools/build_assets.py --output-dir /pasta/isolada --skip-render --no-copy
```

`--output-dir` tem precedência sobre `RIFT_ART_OUTPUT`. Sem ambos, a saída é `generated-art` na raiz do projeto, independentemente do diretório de onde as fontes de Blender são executadas. `--skip-render` ou `RIFT_SKIP_RENDER=1` pula os PNGs. Sem essa opção, as mesmas etapas produzem os renders de inspeção. Os `.blend` intermediários são sempre salvos, porque a etapa seguinte os utiliza.

As fontes auxiliares são resolvidas pelo `__file__` em `tools/art`; não precisam ser copiadas para a pasta de saída. A semente 23 e os parâmetros de animação permanecem explícitos na fonte.

## Etapas e destinos

1. `build_elf_pilot.py`: corpos masculino/feminino, armaduras, cabelo, rig e animações de base.
2. `build_equipment_enemies.py`: equipamentos das seis classes e cinco inimigos.
3. `build_room_kit.py`: sete módulos e objetos de cenário.
4. `build_animation_refinement.py`: oito animações adicionais e GLBs animados versionados.

Ao final, o orquestrador verifica os cabeçalhos GLB, a presença dos 18 arquivos, as malhas, os rigs de 19 ossos, os nomes de clips e a preservação dos tempos das sete animações originais. Depois copia onze GLBs de personagens para `assets/models` e sete de cenário para `assets/models/environment`. Assets idênticos por SHA-256 não são regravados. Os diferentes são substituídos de forma atômica para evitar leitura de arquivos incompletos pelo editor.

Cada etapa tem seu próprio log na pasta de saída. Uma falha Python do Blender encerra o build com erro; o comando usa `--python-exit-code 1`. `build_manifest.json` registra versão, tempos, tamanhos, hashes, destinos e clips. A pasta de saída é material gerado, e os scripts são a fonte a preservar.

## Verificação desta entrega

Um build completo foi executado em diretório isolado, com renders desativados, em **35,2 segundos** neste ambiente. Os 18 GLBs foram gerados e validados; todos ficaram **idênticos byte a byte** aos assets anteriores produzidos com Blender 4.3.2. Nenhum PNG foi gerado, e os quatro `.blend` intermediários foram preservados. O relatório detalhado é `reproducibility_report.json`.

Esse tempo é uma medição local, não uma promessa para outra máquina ou versão do Blender. Reprodutibilidade entre versões diferentes do exportador não foi verificada. Os renders e a avaliação de animação no jogo continuam necessários para julgar mudanças futuras de geometria ou movimento; a verificação estrutural do build não substitui essa revisão visual.
