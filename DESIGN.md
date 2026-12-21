---
version: alpha
name: VimoBr
description: Estúdio de mídia com superfícies abertas e ondas inspiradas nas três faixas da marca.
colors:
  primary: "#7D39EB"
  accent: "#BA9AFA"
  accentLightTheme: "#6335AE"
  action: "#C6FF33"
  background: "#000000"
  silver: "#D4D9E1"
  secondaryText: "#A4AAB4"
  graphite: "#101115"
typography:
  display:
    fontFamily: "Space Grotesk, DM Sans, sans-serif"
  sans:
    fontFamily: "DM Sans, system-ui, sans-serif"
  mono:
    fontFamily: "ui-monospace, monospace"
rounded:
  DEFAULT: "4px"
  section: "0px"
spacing:
  home-gutter: "clamp(20px, 5.8vw, 90px)"
  home-max: "1220px"
  target: "44px"
components:
  button: {}
  heading: {}
  list: {}
  preview: {}
---

# VimoBr

## Direção visual

A marca tem três faixas com duas cristas. O traçado em `assets/vimo-wave.svg` repete essas curvas em linhas finas, em escalas e direções diferentes. A abertura usa vidro canelado, o eclipse e prata sobre preto. Em Ferramentas, as linhas passam atrás do símbolo 3D original. Nas telas de trabalho elas ficam restritas aos títulos e deixam o conteúdo em primeiro plano.

## Tipografia e cor

Os títulos usam Space Grotesk em pé, com espaçamento justo e mudança de peso ou de cor para dar ênfase. DM Sans dá legibilidade às ações e aos textos em português. Os arquivos variáveis e suas licenças ficam em `assets/fonts`. A fonte Vimo Setas fornece três glifos de direção. Caminhos de API e exemplos de código conservam a fonte monoespaçada. A escolha de fonte para o apelido continua disponível no perfil.

O prata identifica o conteúdo da página inicial. O violeta indica seleção, foco e ênfase. O verde-lima destaca ações principais nas ferramentas e alguns indicadores de estado. O tema claro usa violeta mais escuro. Os valores de base estão em `vimo-identity.css`. As folhas de cada área e o compilador de paleta mantêm os temas e as cores personalizadas.

## Composição

- Separar grupos por espaço e linhas de um pixel. Recursos, atalhos, dados de diagnóstico e rotas da API usam o fundo da página.
- Reservar contornos para campos, regiões de soltura e prévias. Manter o recorte dos avatares, as formas dos ícones e os controles de arraste.
- Manter alvos de toque de pelo menos 44 px. Em telas estreitas, empilhar colunas e manter o texto de cada ação visível.
- Exibir o conteúdo real da ferramenta nas prévias. Atualizar as quatro capturas com `scripts/capture-home-showcase.mjs` depois de alterações visuais.

## Movimento

Usar o eixo horizontal para separar planos. A rolagem move as curvas e as duas linhas do título em direções opostas. O ponteiro fino acrescenta uma variação curta. A aproximação acende a borda da ação, mantendo sua área clicável no lugar. Ver os critérios de interação em [UX-CONTRACT.md](UX-CONTRACT.md).
