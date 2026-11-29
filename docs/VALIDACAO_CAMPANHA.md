# Validação da campanha 1.0.0

Data: 29/11/2026. Runtime: `1.0.0-campaign`.

## Escopo entregue

Quatro biomas, onze passagens principais e uma oficina opcional. A rota principal tem 33 ondas e 167 adversários; o desvio acrescenta três adversários. Há seis classes, duas apresentações de protagonista, três paletas, 24 bênçãos, seis amuletos, quatro linhas de melhorias permanentes, cinco chefes nomeados e Corrupção de 0 a 5. A campanha termina após a memória e o Selo da sala final.

## Testes automatizados

Comando executado:

```bash
node --test web2d/tests/*.test.mjs tests/recording.test.mjs
```

Resultado local: **141 testes aprovados, nenhuma falha**.

- Combate: colisões, alturas, escadaria, combo, correção da direção, invulnerabilidade da esquiva, defesa, aparo, projéteis e cobertura.
- Campanha: todos os objetivos, entrada/retorno da Oficina, artefato e encerramento. O percurso de onze salas mais o desvio alcançou 170 eliminações e 22 bênçãos em Corrupção 0 e 5, com saves válidos em todas as transições.
- Classes: ataques básicos, poder principal e secundário das seis classes causam dano real. Sombra, Fúria, modificadores de bênçãos e amuletos são exercitados separadamente.
- Chefes e perigos: padrões diferentes, segunda fase, avisos, dano bilateral e pausa sem avanço de temporizadores.
- Progresso: compras, capacidade de amuletos, morte, recompensas sem duplicação e desbloqueio de Corrupção.
- Migração: saves v1/v2 e três fixtures reais do motor v0.5 publicado, identificado pelo commit de origem no fixture. Dados inválidos e encerramentos prematuros são rejeitados.
- Interface: vinte testes de contratos de seleção, aparência, mapa, diário, confirmação de substituição, prólogo, encerramento, créditos e fechamento com `hidden`/`inert`.
- Renderização: os quarenta quadros dos protagonistas e dezesseis dos chefes têm recortes/pivôs válidos; armas, perigos e objetivos mantêm coordenadas finitas e não alteram a simulação.
- Áudio/gravador: barramentos independentes, ativação, volume, pausa, mistura, cancelamento e ausência de captura automática.

**Limite dos testes de percurso:** o harness usa fixtures de encontros e a rotina real de morte/recompensa para verificar a sequência completa. Ele não equivale a uma pessoa vencendo todos os combates, nem mede equilíbrio, duração ou diversão. Os ataques, navegação e danos têm testes independentes.

## Verificação real no navegador

Prévia local em Chromium, viewport de 1363 × 936:

1. Menu inicial e entrada no Santuário.
2. Troca entre protagonista masculino/feminino e paletas Eclipse/Lunar/Astral.
3. Seleção do Mago fechando o seletor e retornando à preparação.
4. Equipar Coração de Brasa: Mago com 110 de vida máxima, em vez de 95.
5. Prólogo percorrido em suas três páginas; entrada no combate.
6. Pausa, mapa das quatro regiões e retorno.
7. Recarregar e continuar preservando Mago feminino Astral, amuleto e recursos.
8. Básico, Nova Astral e Lança de Geada em combate. Derrota com três eliminações creditou 12 Essências no Santuário.
9. Nova incursão de Guerreiro masculino Eclipse com 140 de vida máxima, mantendo o amuleto.
10. Primeira onda de quatro adversários concluída com ataques, onda e raio. Três bênçãos foram oferecidas.
11. Vigor Ancestral aplicado: vida máxima passou para 170; a segunda onda iniciou com seis adversários.
12. Nenhum aviso/erro de origem do jogo foi encontrado nos registros consultados. Erros da extensão do ambiente de navegador foram separados dos registros do jogo.

O teste visual corrigiu a espada que obstruía o rosto na preparação. A revisão cruzada corrigiu a barra de vida dos chefes, a numeração das runas e a indicação de interação da Fenda lateral.

## Publicação e conferência pública

Código publicado no commit [`7af2dd8bebccf71fbfe1da59e6ca61e9c2635f62`](https://github.com/emidionogueira1-wq/andarilho-da-fenda/commit/7af2dd8bebccf71fbfe1da59e6ca61e9c2635f62).

A execução [GitHub Actions 46279902029](https://github.com/emidionogueira1-wq/andarilho-da-fenda/actions/runs/46279902029) terminou com `success` em 29/11/2026. O runner repetiu os **141 testes, com 141 aprovações e zero falhas**, construiu os 38 arquivos do pacote e publicou no GitHub Pages.

Endereço aberto e conferido após o deploy: [jogar a campanha 1.0](https://emidionogueira1-wq.github.io/andarilho-da-fenda/?v=1.0.0). O rodapé exibiu `1.0.0-CAMPAIGN · 2D`.

Conferências adicionais na origem pública, em Chromium a 1363 × 936:

1. Menu inicial e recursos visuais carregados; botão Novo jogo liberado depois da preparação.
2. Entrada no Santuário, com personagem, arma, paletas, melhorias, amuletos e navegação visíveis.
3. Seletor com as seis classes. A escolha do Arqueiro fechou o seletor e atualizou nome, arma, vida base e poderes na preparação.
4. As três páginas do prólogo avançaram até a primeira sala. Arqueiro com 105 de vida máxima e três frascos.
5. Ataque básico e Chuva de Flechas geraram projéteis; o HUD refletiu a recarga e a carga de Fúria.
6. Pausa e mapa funcionaram; o mapa apresentou quatro biomas, onze passagens principais e a Oficina opcional.
7. Recarregar a página exibiu Continuar. A incursão retomou com Arqueiro, 105 de vida máxima e três frascos. A retomada inicia a ação; os inimigos continuam atacando até o jogador pausar.
8. Os registros de aviso/erro consultados continham apenas mensagens da extensão do ambiente de navegador, sem erro de origem do jogo.

Estas capturas foram produzidas na versão pública em execução, sem alteração da interface ou do estado por scripts:

| Tela | Evidência |
| --- | --- |
| Menu inicial com versão | [andarilho-100-menu.jpg](evidencias/andarilho-100-menu.jpg) |
| Preparação no Santuário | [andarilho-100-santuario.jpg](evidencias/andarilho-100-santuario.jpg) |
| Primeira sala, Arqueiro e flechas | [andarilho-100-combate.jpg](evidencias/andarilho-100-combate.jpg) |
| Mapa da campanha | [andarilho-100-mapa.jpg](evidencias/andarilho-100-mapa.jpg) |

## Pacote

Build local validado: `51002b43d6c8`, **38 arquivos de runtime**, **10.534.569 bytes**. A identificação de conteúdo nos caminhos impede a mistura de módulos e artes de revisões diferentes. O pacote é estático e não chama serviços pagos para jogar.

## Limites conhecidos

- A campanha inteira foi validada no motor; o percurso humano completo dos onze ambientes ainda não foi homologado.
- As salas compartilham a geometria de chão, escadaria e galeria. Cenários, objetivos, perigos e encontros variam; não há onze plantas arquitetônicas exclusivas.
- Os protagonistas têm vinte poses por gênero. Os quatro novos chefes têm quatro poses cada, sem ciclo dedicado de caminhada.
- Não há duração comprovada de vinte horas. A duração de uma vitória e da progressão entre tentativas precisam de sessões de jogadores.
- Controle físico Xbox, microfone real, reprodução de vídeo gravado e medição de FPS em aparelhos variados ainda precisam de homologação prática.
- Não há controles de toque, multiplayer, salvamento em nuvem ou dublagem em língua fictícia nesta versão.

As funcionalidades de gravação são opcionais e locais; nenhum teste inicia uma captura sem ação do jogador.
