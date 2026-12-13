# Conjunto original licenciado para BRAT

O servidor suporta PNGs de um conjunto original cuja licença permita o uso nesta API. Nenhuma arte proprietária foi incluída neste commit. O modo padrão continua funcionando até que o administrador configure um conjunto autorizado.

1. Crie um bucket Cloudflare R2 separado e privado, sem domínio público nem r2.dev habilitado. Não use o bucket público de uploads.
2. Carregue os PNGs autorizados na pasta `apple-emoji/`. Nomeie pelos pontos de código Unicode em hexadecimal minúsculo, separados por hífen, sem FE0F e sem zeros à esquerda. Exemplos: 😡 = `1f621.png`, 🇧🇷 = `1f1e7-1f1f7.png`, 👩‍💻 = `1f469-200d-1f4bb.png`. Use transparência, PNG até 1 MiB e dimensões até 1024.
3. Crie credenciais R2 somente de leitura limitadas ao novo bucket. Na Vercel configure `BRAT_APPLE_EMOJI_BUCKET`, `BRAT_APPLE_EMOJI_ACCESS_KEY_ID`, `BRAT_APPLE_EMOJI_SECRET_ACCESS_KEY`. O ID da conta usa o `R2_ACCOUNT_ID` existente.
4. Faça novo deploy. Teste a rota com uma API Key VimoBr válida. A falta de um emoji no conjunto retorna 503, sem substituir o desenho por outro.
   
O servidor não publica os assets brutos, não modifica os uploads existentes, não recebe URLs de assets pela query string e não altera a resolução/justificação do texto. O modo licenciado preserva a arte sem aplicar desfoque adicional aos emojis; o texto continua com seu desfoque padrão.
