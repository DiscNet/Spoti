# Spoti

Site para preparar arquivos MP3 de faixas cujo download você tem autorização, via Tokito.

## Vercel
Importe este repositório como projeto (preset Other). Em Settings → Environment Variables, adicione `TOKITO_API_KEY` com seu token. Faça o deploy novamente após alterações nas variáveis. Não coloque o token no frontend.

A integração precisa ser validada com um token real. Use apenas conteúdos autorizados.

## Diagnóstico HTTP 403
- Se a interface indicar `A Tokito recusou o acesso (403)`, a requisição chegou à função Vercel, mas a Tokito negou o acesso. Confirme validade, permissões e autorização de acesso da infraestrutura com o fornecedor.
- Se o navegador receber HTTP 403 sem JSON da função, consulte Firewall, Deployment Protection e logs do projeto Vercel.
- Os logs da função incluem status de origem e região, sem registrar o token. O token continua exclusivamente em `TOKITO_API_KEY`.
