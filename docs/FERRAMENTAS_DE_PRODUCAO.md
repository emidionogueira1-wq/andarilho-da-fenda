# Ferramentas e repositórios para continuar a produção

Pesquisa e estado observados em 29/11/2026. O pipeline atual gera modelos, animações, cenário e áudio sem contratar APIs. O custo de trabalho, hardware e serviços de hospedagem deve ser separado do preço das licenças das ferramentas.

## Já usados no projeto

| Recurso | Papel | Fonte |
| --- | --- | --- |
| Godot 4.7.2 Standard | Jogo, física, UI, áudio, importação de GLB e exportação Web | [Versão oficial](https://godotengine.org/download/archive/4.7.2-stable/) · [Exportação Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) |
| Blender 4.3.2 / Python | Malhas, materiais, rig, equipamentos, animações e exportação GLB | [Downloads oficiais](https://download.blender.org/release/Blender4.3/) · [API Python](https://docs.blender.org/api/4.3/) |
| Python padrão | Orquestração, validação de arquivos, empacotamento e testes | Fontes em `tools/` e `tests/` |
| MediaRecorder / Screen Capture API | Gravação opcional do teste, dentro do navegador | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder) |
| GitHub / GitHub Actions / Pages | Destino de fontes, reconstrução e publicação | Workflow em `.github/workflows/pages.yml`; execução e endereço dependem de publicação confirmada |

A presença de um script não garante a qualidade do resultado. O ciclo usado aqui é: gerar, validar estrutura, importar no motor, renderizar/inspecionar e corrigir. Colisão, sincronização de ataques e leitura do cenário também precisam de teste em jogo.

## Próxima opção para vozes: Kokoro

[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) e sua [biblioteca](https://github.com/hexgrad/kokoro) têm licença Apache-2.0. A [lista oficial de vozes](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) inclui português brasileiro. O código admite execução em CPU e entrada fonética.

É candidato para gerar arquivos de fala durante a produção e incluí-los no jogo. Não foi instalado nem medido neste projeto. Uma língua inventada exige especificar pronúncia e revisar o resultado; suporte a português não comprova pronúncia correta de Maviri. As vozes predefinidas também não são exclusivas do jogo.

O piloto atual usa um sintetizador próprio por formantes. Seu objetivo é experimentar timbre, ritmo e relação entre fala e legenda; não deve ser descrito como dublagem natural concluída.

## Outras opções verificadas

| Recurso | Quando ajuda | Limite ou condição |
| --- | --- | --- |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng) | Pronúncia controlada, dicionários e vocalização estilizada | Motor GPL-3.0 ou posterior; voz deliberadamente sintética. Não instalado. |
| [Piper](https://github.com/OHF-Voice/piper1-gpl) | TTS local com modelos ONNX | Motor GPL-3.0-or-later. A licença e a procedência de cada modelo de voz precisam ser verificadas no MODEL_CARD e na [documentação própria](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md). Não instalado. |
| [Ink](https://github.com/inkle/ink) e [inkjs](https://github.com/y-lohse/inkjs) | Autoria de diálogos com condições, escolhas e consequências | MIT. Não geram áudio nem conectam automaticamente a história ao Godot. Introduzir quando a complexidade justificar o adaptador. |
| [Yarn Spinner](https://yarnspinner.dev/docs/) | Autoria e execução de diálogos | A [FAQ](https://yarnspinner.dev/license/) distingue core MIT e integração Godot GDScript sob YSPL. Verificar a licença do componente específico. Não integrado ao piloto. |
| [MPFB](https://github.com/makehumancommunity/mpfb2) | Base humana parametrizada e automatizada no Blender | Ver [exemplos por script](https://github.com/makehumancommunity/mpfb2/blob/master/script_samples/index.md). Ferramenta e assets têm licenças distintas; [assets centrais MakeHuman são CC0](https://static.makehumancommunity.org/about/license.html), assets externos exigem conferência individual. Não usado nos elfos atuais. |

## Plugins catalogados, ainda não conectados

A busca no catálogo encontrou AI Voice Generator (`create_audio`), fal (busca e execução de modelos), HeyGen (fala e design de voz) e Speechify (leitura de texto). A presença dessas ferramentas não comprova gratuidade, permissão de exportar assets ou licença adequada de uma voz. Nenhum foi contratado ou usado para a entrega atual.

Kokoro e Yarn Spinner não apareceram como plugins nessa pesquisa. Podem ser integrados por código, sem depender de um conector de conversa. A primeira versão não depende da instalação de nenhum desses serviços.

## Formato da narrativa

As falas têm ID estável, personagem, texto Maviri, tradução canônica e parâmetros de voz. A tradução é escrita junto da fala; não depende de reconhecimento automático de uma língua fictícia. Uma gravação melhor poderá substituir a síntese preservando os IDs e as legendas. Consulte [LORE_E_LINGUA.md](LORE_E_LINGUA.md).
