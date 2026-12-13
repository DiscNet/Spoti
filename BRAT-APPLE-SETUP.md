# Emojis Apple no BRAT

O conjunto padrão usa `emoji-datasource-apple@16.0.0`, que disponibiliza imagens por código Unicode. O responsável do projeto informou que possui autorização para utilizar os gráficos. A licença do pacote de dados não equivale a uma licença da arte da Apple. O código não modifica ou publica os arquivos brutos em rotas estáticas.

A imagem final permanece 512 × 512; texto, autenticação e contadores continuam inalterados. O servidor não redesenha expressões, não aplica desfoque adicional aos emojis e não recorre a outros fabricantes. A versão específica do conjunto usada pela Okarun não foi confirmada.

## Conjunto privado opcional

Se for necessário utilizar outra versão autorizada, configure um bucket R2 privado separado dos uploads públicos. Carregue PNGs em `apple-emoji/`, com nomes Unicode hexadecimais minúsculos sem FE0F nem zeros à esquerda: `1f621.png`, `1f975.png`, `1f61e.png`. PNGs de até 1 MiB e 1024 pixels por dimensão. Configure `BRAT_APPLE_EMOJI_BUCKET`, `BRAT_APPLE_EMOJI_ACCESS_KEY_ID` e `BRAT_APPLE_EMOJI_SECRET_ACCESS_KEY` com credenciais de leitura do bucket privado. O servidor utiliza o `R2_ACCOUNT_ID` existente. Sem estas variáveis, usa o pacote local. Não há fallback para desenhos de terceiros se faltar um emoji.
