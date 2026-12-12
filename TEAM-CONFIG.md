# Equipe vinculada a contas e troca de usuário
## Configuração da equipe
No Vercel, configure VIMO_TEAM_MEMBERS como JSON (somente servidor). Exemplo de formato, não são contas reais:
```json
[{"id":"dev","userId":"00000000-0000-0000-0000-000000000001","kind":"developer"},{"id":"design","userId":"00000000-0000-0000-0000-000000000002","kind":"collaborator","role":"Design","description":"Contribuições visuais"}]
```
Obtenha o UUID real na área Authentication > Users do Supabase ou consulte, como administrador, `select user_id, username from public.vimo_usernames where username = 'USERNAME_CONFIRMADO';`. Não publique UUIDs no frontend. As contas autorizadas precisam escolher o nickname e autorizar sua publicação em Perfil > Personalizar; a foto é opcional e exige autorização separada. O backend verifica consentimento em cada consulta, e usa a chave secreta existente apenas no servidor. Não publique e-mails, login, biografias privadas ou arquivos. A configuração administrativa não depende de nome de usuário mutável.
## Alteração de @
Execute username-rename.sql no editor SQL do Supabase. A função altera somente o username da conta autenticada, preservando o UUID, login por senha e biblioteca. O apelido de exibição já é armazenado nos metadados do usuário e funciona sem essa migração.
