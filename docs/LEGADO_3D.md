# Registro histórico — piloto 3D v0.2

Este documento preserva o README anterior à migração para o piloto 2D 0.3.0-2d. As funcionalidades, instruções de Godot/Blender e verificações abaixo pertencem à versão 3D; não descrevem a versão 2D atual.

O desenvolvimento 3D está preservado na branch [archive/3d-v0.2](https://github.com/emidionogueira1-wq/andarilho-da-fenda/tree/archive/3d-v0.2). O endereço público do projeto é reutilizado, portanto pode exibir uma versão posterior a este registro.

Para a direção atual, consulte o [README](../README.md), a [direção 2D](DIRECAO_2D.md) e a [validação 2D](VALIDACAO_2D.md). Os links relativos para documentos foram ajustados ao arquivar este texto.

---

# Andarilho da Fenda

Action roguelite 3D para navegador, em desenvolvimento. Godot 4.7.2, GDScript e modelos originais gerados por Python no Blender 4.3.2.

**[Abrir a versão de desenvolvimento no navegador](https://emidionogueira1-wq.github.io/andarilho-da-fenda/)** · [Publicação verificada](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46231192666)

O GitHub Pages publicou a versão em 29/11/2026. A tela inicial foi aberta por HTTPS. O navegador remoto de QA não disponibiliza WebGL2 e impediu iniciar o motor; a partida publicada, o áudio e o salvamento Web ainda precisam de teste em um computador compatível. Esta é uma distribuição para testes, não uma versão final homologada.

Esta versão estabelece uma incursão completa, com Santuário, quatro biomas encadeados, chefe opcional e progressão persistente. **Ainda não representa uma campanha de 20 horas.** Os biomas compartilham a planta principal; os personagens e as animações têm acabamento de piloto. Desempenho, equilíbrio, câmera e controles precisam de sessões de jogo na versão publicada.

## Conteúdo atual

- Dois protagonistas élficos, três paletas e seis classes, cada uma com equipamento e ataques próprios.
- Movimento 3D, pulo duplo, combo, ataque descendente, esquiva com invulnerabilidade, defesa e aparo, poder de classe, Fúria e cura.
- Sombra Guia com energia e regeneração; Arquiteto opcional e artefato por incursão.
- Sentinela, arqueiro, veterano com escudo e chefes com mudanças de padrão.
- Alas, escadarias, escada vertical, armadilhas, chave, portão, cura e portais de avanço.
- Doze bênçãos com efeitos, melhorias permanentes, amuletos e níveis de Corrupção após vitória.
- Salvamento no navegador por `localStorage`; em execução nativa, JSON com cópia de recuperação.
- Sons e ambiência procedurais originais, sem downloads durante o jogo.
- Maviri, língua ficcional inicial com oito falas contextuais, vocalização experimental e legendas em português.
- Gravador opcional de tela e microfone, com marcação de erros por F8 e arquivos salvos pelo jogador.

## Jogar e abrir o projeto

Para jogar, abra o link acima em um navegador com WebGL2 e clique em **ATRAVESSAR A FENDA**. Não é necessário instalar Godot ou Blender. A primeira versão usa teclado/mouse ou controle; não há comandos por toque.

Para editar uma cópia deste repositório, execute `python tools/unpack_assets.py`, abra `project.godot` no **Godot 4.7.2 Standard** e aguarde a importação. O conjunto validado de GLBs acompanha o repositório; Blender só é necessário para modificar e reconstruir os modelos.

A pasta `web/` deste repositório contém o shell HTML e o gravador. A exportação estática completa é produzida pelo workflow em `dist/` e publicada no Pages. Ela precisa ser servida por HTTP/HTTPS; abrir `index.html` por `file://` não é uma forma suportada de iniciar o jogo. O preset Web usa Compatibility e uma única thread.

Ao abrir o jogo, confirme uma classe no Santuário. O menu fecha automaticamente. Atravesse o portal azul ou use a opção de iniciar a incursão. O progresso pertence ao navegador e à origem do site usados. Limpar os dados do site remove esse progresso; não existe sincronização em nuvem nesta versão.

## Controles

| Ação | Teclado e mouse | Controle com mapeamento Xbox |
| --- | --- | --- |
| Mover / escada | WASD ou setas | Analógico esquerdo |
| Pular / pulo duplo | Espaço | A |
| Atacar / combo / mergulho aéreo | J ou botão esquerdo | X |
| Esquivar | Shift | B |
| Bloquear / aparar | K ou botão direito | LB |
| Poder da classe | E | Y |
| Fúria | R | RT |
| Frasco de cura | Q | RB |
| Sombra Guia | C | Direcional para baixo |
| Interagir | F | Direcional para cima |
| Menu | Tab ou Esc | Start |
| Girar a câmera | Arrastar botão central | Analógico direito |
| Recentralizar câmera | V | Clique do analógico direito |

A zona morta dos analógicos é 0,18. O mapeamento está implementado; controle Xbox físico e navegadores móveis ainda precisam de validação de uso. Não há interface de toque nesta versão.

O botão **Gravar teste** permite comentar durante a partida. A captura começa somente após o clique e as permissões do navegador. O vídeo fica local até ser salvo; não existe transmissão automática para análise ao vivo. Consulte [o guia de gravação](GRAVACAO_DE_TESTES.md).

## Reconstrução da arte por código

As fontes estão em `tools/art/`. `tools/build_assets.py` executa as quatro etapas, verifica malhas, ossos e animações, e copia os GLBs para os destinos do jogo. Não chama serviços de IA ou APIs pagas.

```bash
python tools/build_assets.py --blender blender --skip-render
```

Para produzir também as pranchas de revisão, omita `--skip-render`. `--output-dir` ou `RIFT_ART_OUTPUT` escolhe a pasta de geração. O padrão é `generated-art/`; os arquivos `.blend` intermediários são preservados. As fontes devem ser executadas com Blender 4.3.2 para reproduzir o ambiente validado.

O repositório inclui os modelos prontos em `assets/generated_models.zip`, com hashes em um manifesto. `python tools/unpack_assets.py` verifica e extrai esse conjunto antes da importação. A rotina de publicação faz essa extração automaticamente e não precisa baixar Blender. Depois de alterar e reconstruir a arte, `python tools/bundle_assets.py` atualiza o conjunto versionado.

## Exportação Web

Instale os templates oficiais da mesma versão do Godot e execute, na pasta do projeto:

```bash
godot --headless --path . --editor --import --quit
godot --headless --path . --export-release Web ../build-web/index.html
python tools/package_web.py ../build-web
```

A exportação deve manter todos os arquivos gerados, incluindo `.wasm`, `.pck`, JavaScript e auxiliares de áudio. A tela de abertura inicia o áudio após uma ação do jogador.

## Publicação automatizada

`.github/workflows/pages.yml` contém a verificação dos modelos prontos, importação, verificações de fluxo, travessia e gravação, exportação e deploy no GitHub Pages. A origem de Pages precisa estar configurada para **GitHub Actions**. A existência do workflow, por si só, não comprova que um deploy ocorreu; confirme a execução e a URL retornada pelo GitHub.

## Verificação e continuidade

Consulte `docs/VALIDACAO.md` para os testes realizados e seus limites, e `docs/ESCOPO_E_PRODUCAO.md` para os próximos marcos. As pranchas geradas em `docs/arte/` no pacote de desenvolvimento mostram os modelos efetivamente produzidos; podem ser reconstruídas pelos scripts de arte.

O jogo foi desenvolvido em uma cópia separada do projeto recuperado. A pasta original do usuário não deve ser sobrescrita por scripts de instalação ou publicação.

## Licenças e autoria

Godot Engine é distribuído sob MIT; o aviso integral está em `third_party/GODOT_LICENSE.txt`. A exportação inclui também os avisos das bibliotecas incorporadas ao motor. Blender é uma ferramenta de produção; não é incorporado ao executável do jogo. Os modelos e sons desta versão foram gerados pelos scripts deste projeto, sem pacotes externos de personagens.

A licença de redistribuição do código e da arte autoral do jogo será definida pelo titular do projeto. A licença do motor não deve ser interpretada como licença automática de todo o conteúdo do jogo.
