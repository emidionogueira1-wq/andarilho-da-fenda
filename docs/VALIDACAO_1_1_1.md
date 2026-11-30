# Validação 1.1.1 — empunhadura e fluidez da espada

Data: **29/11/2026**. Runtime: **1.1.1**. Build de conteúdo: **`3acb98d82b13`**.

## Problema corrigido

O usuário relatou a espada sobre a mão e ataques pouco fluidos. O renderizador desenhava todo o equipamento depois do corpo, cobrindo os dedos. A posição da mão mudava imediatamente entre os quatro desenhos de ataque, enquanto o ângulo da arma era interpolado. Alguns pontos de empunhadura também estavam fora da mão; a recuperação feminina usava um ponto sobre o cinto.

## Alteração

- Foram calibrados os 40 pontos de mão dos dois atlas e adicionadas pequenas máscaras dos dedos nas poses principais.
- O pivô da espada passou ao centro do cabo, com escala compatível com a palma. Os dedos originais são desenhados à frente da empunhadura.
- O Guerreiro usa uma cadeia de ombro, cotovelo e pulso sobre dois recortes rígidos da arte existente. A mão conserva seu deslocamento em relação ao pulso e recebe a espada. A ilustração do torso conserva uma única cabeça e um único braço visível.
- O braço original é excluído do torso. Um pequeno trecho da capa existente preenche a região que ele ocultava.
- Os três golpes, Maré Rúnica, Raio Rúnico e Fúria seguem trajetórias próprias no relógio da ação. Preparação e retorno são contínuos, e o contato ocorre na liberação do motor.
- A composição mantém os dedos opacos antes de aplicar transparência de ferimento/rastros. As superfícies intermediárias são limitadas e reutilizadas.
- A versão exibida e o manifesto passaram a 1.1.1. A identificação por conteúdo continua atualizando conjuntamente módulos e recursos.

Não houve alteração em `engine.mjs`, dano, alcance, duração dos ataques, liberação, recursos ou formato de save. A investigação do combo segurado não encontrou intervalo ocioso no motor; o defeito principal era de apresentação.

## Testes automatizados

Comandos executados:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
python tools/build_web2d.py --out dist
git diff --check
```

**211 testes aprovados; zero falhas, cancelamentos, ignorados ou pendências.** Empacotamento e sintaxe passaram. O pacote tem **45 arquivos de runtime e 11.593.808 bytes**, além do manifesto e `.nojekyll`.

As regressões novas verificam:

- Continuidade e correspondência das poses no relógio real, incluindo amostras a 30, 60 e 144 Hz.
- Neutralidade exata no início/fim da ação e determinismo ao restaurar um estado salvo.
- Comprimentos dos ossos e distância entre pulso e empunhadura constantes, sem inversão do cotovelo.
- Contato no instante de liberação para os três golpes e os poderes.
- Posição da arma igual à mão resolvida, sob o mesmo espelhamento e transformação do corpo.
- Dedos provenientes do mesmo quadro e transformados junto ao antebraço, com o braço original excluído do torso.
- Estado da simulação intacto e equilíbrio de transformações, recortes, opacidade e `save`/`restore` do Canvas.
- Composição opaca antes da transparência final e reutilização das superfícies.

## Revisão visual e navegador

Foram renderizadas sequências do próprio código para os dois corpos, os três golpes e os três poderes, com amostras de preparação, contato, acompanhamento e retorno, incluindo espelhamento. A inspeção rejeitou a dissolução inicial de corpos porque produzia duas espadas; a versão final do Guerreiro usa apenas o braço articulado.

A prévia serviu o pacote construído, com versão 1.1.1. Uma incursão anterior de Guerreiro foi continuada. Foram operados teclado e interface reais para combo segurado, movimento nos dois sentidos, salto, Maré Rúnica, Raio Rúnico, Fúria e pausa. As recargas apareceram depois dos poderes e a Fúria passou ao estado ativo. O jogo continuou desenhando e atualizando a incursão.

Os registros de erro inspecionados mostraram apenas mensagens da extensão do navegador, sem erro da aplicação. A sessão não percorreu novamente toda a campanha.

## Limites

O braço usa recortes e articulações sobre a ilustração aprovada; não é uma nova sequência desenhada quadro a quadro nem animação de corpo inteiro. A leitura da empunhadura conserva os dedos da arte original. Os controles móveis passaram pela suíte existente; esta rodada não é um teste em celular físico ou uma medição de desempenho sustentado nesses aparelhos.
