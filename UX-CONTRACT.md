# Interações do VimoBr

A interface em português brasileiro atende quem quer editar mídia no navegador, consultar a API ou organizar sua biblioteca. Manter os nomes das ferramentas e das rotas reconhecíveis nas telas pequenas. A direção visual está em [DESIGN.md](DESIGN.md).

| Área | Implementação | O que verificar |
| --- | --- | --- |
| Início e navegação | `home.html`, `home-navigation.js`, `index.html` | Categorias acima das ferramentas. O menu, os links diretos e a troca de aba preservam o foco e o estado da ferramenta. |
| Paralaxe | `vimo-parallax.js`, `vimo-identity.css`, `vimo-motion.css` | Curvas decorativas ficam fora da árvore de acessibilidade. Pausar ou usar movimento reduzido remove os deslocamentos. Ao ocultar a página, o agendamento para. |
| Ações | `vimo-feedback.js` | A aproximação de até 26 px destaca um alvo habilitado. Teclado mostra foco. Toque dá resposta no contato. Cancelar o toque ou rolar limpa o efeito. Somente os controles originais executam ações. |
| Comparação | `home-showcase.js` | O controle nativo ajusta as duas camadas alinhadas por arraste e teclado. O paralaxe preserva os limites da imagem. |
| Documentação e dados | `developer-ui.css`, `docs.js`, `api-dashboard.js`, `upload.js` | Preservar busca, abertura de rotas, mensagens de erro, requisitos de acesso e confirmação do envio. |
| Perfil, comunidade e administração | `api/account.js`, `library.js`, `community.js`, `admin.js` | O servidor determina o acesso. A decoração preserva o nome, a capa, o avatar e a privacidade de cada perfil. |

## Verificação de uma alteração

Rodar `npm test` e `node scripts/build-site.mjs`. Conferir os temas claro e escuro, foco por teclado, toque, pausa e movimento reduzido. Conferir em 320, 390, 768, 1024 e 1366 px se os títulos cabem na tela e se o documento não cria uma barra de rolagem horizontal. Os testes de aparência não substituem testes autenticados de conta e publicação.
