# VimoBr

Site para preparar arquivos MP3 de faixas cujo download você tem autorização, via Tokito.

## Vercel
Importe este repositório como projeto (preset Other). Em Settings → Environment Variables, adicione `TOKITO_API_KEY` com seu token. Faça o deploy novamente após alterações nas variáveis. Não coloque o token no frontend.

A integração precisa ser validada com um token real. Use apenas conteúdos autorizados.

## Diagnóstico HTTP 403
- Se a interface indicar `A Tokito recusou o acesso (403)`, a requisição chegou à função Vercel, mas a Tokito negou o acesso. Confirme validade, permissões e autorização de acesso da infraestrutura com o fornecedor.
- Se o navegador receber HTTP 403 sem JSON da função, consulte Firewall, Deployment Protection e logs do projeto Vercel.
- Os logs da função incluem status de origem e região, sem registrar o token. O token continua exclusivamente em `TOKITO_API_KEY`.

## Vimo AI
Abra o painel lateral pelo ícone no cabeçalho. Cada conversa é salva no localStorage do navegador. Ao recarregar, um novo chat vazio é aberto quando o painel é acionado; o histórico anterior pode ser recuperado pelo botão de histórico. Não há sincronização entre dispositivos. O backend usa `TOKITO_API_KEY` e envia até 16 mensagens recentes (até 4500 caracteres) à rota Gemini Pro da Tokito. Não envie informações sensíveis. Para produção pública, configure limites de uso e controles de segurança adequados na Vercel e no fornecedor; esta integração não inclui autenticação nem moderação independente. Valide o formato real de resposta da API com seu token.

## Resiliência das rotas Tokito
As rotas de chat e MP3 compartilham `lib/tokito.js`. O cliente faz no máximo duas novas tentativas em HTTP 500, 502, 503 ou 504, respeitando o prazo total de 50 segundos e `Retry-After`. O backend devolve 401, 403 e 429 ao site sem repetir. Ao receber o 403 da Tokito ou perder a conexão com a API, a interface aguarda 1,5 segundo e repete o mesmo pedido uma vez. Se houver `Retry-After`, respeita o intervalo indicado e oferece a tentativa manual se a espera ultrapassar 10 segundos. Em caso de desafio, solicite ao fornecedor autorização de acesso para a integração servidor-servidor. Uma repetição em erro 5xx pode consumir outra requisição da cota do fornecedor.

### Markdown e novas tentativas
O chat renderiza Markdown básico (títulos, ênfase, listas, citações, tabelas, links HTTP(S), código e separadores) criando elementos DOM, sem interpretar HTML fornecido pelo modelo. Se a solicitação continuar falhando, o botão **Tentar novamente** repete a faixa ou a última mensagem da conversa.

### Imagens no Markdown
A sintaxe de imagem HTTPS aceita texto alternativo e título/legenda, inclusive links redundantes exportados pelo editor. Imagens externas HTTPS carregam automaticamente quando visíveis, sem cabeçalho Referer; o provedor da imagem ainda pode receber o IP do visitante. Não há proxy de imagens. Bloqueios HTTP 403 são registrados no backend e exibidos com uma mensagem genérica de indisponibilidade.

Blocos Markdown/MD usados como embalagem em respostas do assistente são normalizados antes da exibição; blocos de código de outras linguagens são preservados. Para exemplos literais de sintaxe Markdown, o assistente é instruído a usar blocos text. O histórico original permanece intacto.

## Instagram
A aba Instagram aceita links HTTPS de vídeos públicos/Reels (use apenas mídia autorizada). POST `/api/instagram` usa `TOKITO_API_KEY` exclusivamente no servidor, a rota `/api/insta-video` e o cliente compartilhado de tentativas 5xx. O player é independente do Spotify. Respostas MP4 são transmitidas em streaming e formatos JSON reconhecidos continuam suportados. Links externos podem abrir o vídeo em nova aba em vez de forçar download, conforme o servidor remoto. Novas abas podem ser adicionadas com `role=tab`, `data-tool` e `aria-controls` apontando para um painel próprio.

### Instagram: downloads e resiliência
O Instagram usa o cliente compartilhado `postSpotiRequest` para falhas de conexão temporárias; o backend realiza até três tentativas para 5xx transitórios. Bloqueios explícitos (401/403/429 e desafios Cloudflare) não são repetidos automaticamente. O botão de download usa Blob quando o CDN autoriza CORS e fornece MP4; caso contrário, oferece um link para abrir o vídeo sem proxy nem contornar restrições. O backend registra somente nomes de campos de respostas não reconhecidas, nunca URLs ou tokens.

### Streaming de MP4
`/api/instagram` transmite MP4 por `pipeline` do Node.js, com backpressure, cancelamento ao desconectar e limite de 100 MiB. A função tem 120 s de duração e o cliente Tokito 110 s para esta rota; o navegador recebe os blocos e cria o Blob local ao concluir, com progresso e verificação de tamanho quando informado. Isso evita a resposta convencional de 4,5 MB da Vercel; não é reprodução progressiva antes de completar o download. Não há armazenamento de vídeo no servidor. Bloqueios de acesso e limites externos continuam aplicáveis.

### Extrair áudio do Instagram
Após preparar um vídeo, o botão Extrair áudio usa o MP4 recebido (ou busca o link remoto somente quando permitido por CORS), decodifica o áudio no próprio navegador via OfflineAudioContext e gera MP3 a 192 kbps e 44,1 kHz usando LAME, com player e download. Não envia o vídeo novamente à Tokito. Limite de 5 minutos e 100 MiB; disponibilidade depende do codec e do navegador. URLs Blob são descartadas ao preparar outro vídeo.

### Política compartilhada de tentativas
Spotify, Instagram e chat usam até duas requisições do navegador por operação para falhas transitórias, incluindo falhas durante leitura de respostas, JSON inválido e transferências incompletas. O servidor usa até três tentativas dentro do prazo para falhas transitórias da Tokito, inclusive interrupções de rede reconhecidas. Erros de entrada, limites, recusas explícitas de acesso e desafios não são repetidos automaticamente. Não se duplica a mensagem do usuário ou a criação de Blob durante reenvios. O carregamento permanece ativo.

## Categorias e ações do Vimo AI
Downloads reúne Spotify, Instagram e YouTube; Áudio contém o extrator MP3 local. O chat reconhece comandos diretos em português e propõe ações confirmadas pelo usuário, sem depender da API conversacional. Ações não são persistidas como executáveis e verificam o arquivo atual. O modelo recebe apenas estado booleano e aba atual, nunca o arquivo. Consulte AGENTS.md para diretrizes visuais.

## Downloads dentro do chat
Pedidos diretos como `Baixa esse link pra mim https://www.instagram.com/reel/.../` são reconhecidos localmente, com URL normalizada e as mesmas rotas e tentativas do site. O resultado mostra player e botão de download dentro da conversa; extração MP3 usa o vídeo recebido, ou o arquivo remoto se CORS permitir. Nenhuma troca de aba ou confirmação adicional para preparar. Arquivos ficam apenas na sessão (até 3 resultados, 160 MiB retidos, 100 MiB por arquivo); o histórico textual permanece. Links externos podem expirar ou não permitir leitura direta. Apenas conteúdo autorizado.

## Image Lab
Categoria Imagem: halftone local (círculos, quadrados, linhas; PNG/SVG) e ASCII (densidade medida de glifos, conjuntos personalizados, correção de aspecto, dithering; PNG/TXT/HTML/copiar). Presets, comparação original/resultado, prévia automática. PNG/JPEG/WebP até 20 MB e 32 MP; halftone até 1800 px no maior lado, ASCII até 240 colunas/linhas. Nenhuma imagem enviada à API. HTML usa caracteres escapados. A qualidade dos glifos depende da fonte monospace do navegador.

### Paletas de cor do Image Lab
16 paletas de duotone e tritom (contrastes, editorial, análogas/monocromáticas, Sunset, Vaporwave, Retro e Neon). Aplicáveis aos dois estilos, com amostras de cor, inversão traço/fundo e edição manual. A terceira tinta varia conforme a cobertura tonal do ponto ou caractere; o mesmo cálculo alimenta PNG, SVG e HTML. TXT mantém apenas caracteres. A escolha de paleta é independente do preset de textura e permanece ao alternar Halftone/ASCII; editar cores manualmente volta ao modo personalizado.

### Cyber Print / dithering ordenado
No Image Lab, selecione Halftone → preset Cyber Print, ou método Dithering ordenado (Bayer). Usa pixels quadrados de tamanho inteiro, paleta de quatro cores chapadas inspirada na referência (#0D0222, #DF2B6D, #30C5D8, #D0F9FE), matrizes Bayer 2/4/8, limiares de sombras/meios-tons/luzes e acento frio dependente da cor original. PNG e SVG usam a mesma geometria. O padrão aproxima a referência sem copiar a imagem original; resultado depende da foto e dos ajustes. Paletas adicionais e cores editáveis.

### LED Matrix
Em Imagem → Image Lab → Halftone, escolha o preset LED Matrix · âmbar ou o método LED Matrix. Simulação de display com grade regular de emissores de tamanho constante, 33 níveis de intensidade, pontos apagados configuráveis, centros brilhantes e halos radiais. Paletas âmbar, vermelho, verde, azul-gelo, violeta e branco quente; parâmetros de densidade, diâmetro, glow, nível desligado, intensidade e corte de sombras. PNG e SVG são produzidos com a mesma geometria e gradientes; o processamento é local. O resultado é inspirado na referência, não uma reconstrução pixel a pixel dela.

### Codificação MP3 local

O pacote `@breezystack/lamejs@1.2.7` (LGPL-3.0) é copiado sem modificações para `vendor/lamejs.js` na instalação. A licença acompanha o arquivo em `vendor/lamejs-LICENSE.txt`. Fonte e instruções de compilação: https://github.com/shijinyu/lamejs ; distribuição exata: https://www.npmjs.com/package/@breezystack/lamejs/v/1.2.7 . Para substituir o codificador, mantenha o export `Mp3Encoder` compatível. `npm install` prepara o bundle e executa testes de assinatura MPEG em mono e estéreo. O código de conversão roda no dispositivo, sem enviar o áudio a outro serviço.


### Video Studio: Corte
Edição local de duração, proporção e dimensões, com prévia Canvas e exportação MediaRecorder em tempo real (MP4 quando suportado, WebM caso contrário), incluindo áudio via Web Audio. Arquivos de até 100 MiB e trechos de até 5 minutos, dimensões pares e até 2.073.600 pixels. Não envia arquivos ao Blob ou à Okarun. Não é corte sem recodificação nem precisão garantida de quadro; mantenha a aba ativa. O antigo endpoint de upscale de vídeo foi removido.

### Video Lab
Editor local de efeitos: velocidade 0,5–2× com ajuste de tom, blur gaussiano, direcional e radial (zoom espacial, não fluxo óptico), ASCII sobreposto ou isolado com máscara de luz, saturação e tons quentes. Prévia Canvas até 640 px; exportação em tempo real 24 fps solicitados, até 720/1080 px no lado maior, áudio via Web Audio e MP4/WebM conforme suporte do navegador. Limites de 100 MiB na entrada e 5 minutos na saída. Não envia mídia a serviços externos.

### Image Lab: Glyph Matrix
Matriz geométrica de seis símbolos de 7 × 7, escolhidos por luminância e intensidade cromática. Paleta espectral violeta/azul/ciano, cores originais ou monocromática; bloom em camadas, emissão residual, suavidade e separação RGB ajustáveis. Exportação PNG (efeitos ópticos raster), sem alterar os outros modos de impressão.

### Image Lab: Data Mosaic
Mosaico tonal com caracteres independentes (um ou dois por célula), contraste adaptativo, paleta abissal, original ou personalizada, bloom em camadas, dispersão, suavidade, atmosfera, ruído, scanlines e vinheta. Padrão determinístico com seed editável. Exportação PNG; processamento local. Reconstrução visual, não o algoritmo original da referência.

### Image Lab: Pixel Gradient
Gerador local de fundos com campos cromáticos suaves, máscara em degraus, granulação determinística e grade fina; opção de estilizar imagem importada, paleta editável, presets e PNG até 3600 px no lado maior. A referência visual orienta a técnica, não inclui sua tipografia ou arte original.

## Pesquisa Pinterest no Image Lab

A busca usa a rota GET `/api/pinterest` da Okarun com os parâmetros `text` e `apikey`. O backend do VimoBr usa `OKARUN_API_KEY`, nunca expõe o token no cliente e valida respostas JPEG, PNG e WebP (até 4 MB). O Image Lab mantém até sete resultados distintos: quando o provedor devolve uma única imagem por chamada, o cliente faz no máximo sete chamadas sequenciais, descartando duplicatas. O formato JSON de URLs diretas do Pinterest permanece compatível. Não há garantia de sete imagens se o provedor repetir resultados ou recusar solicitações.

### Vimo AI — integração atual
A rota de chat usa `OKARUN_API_KEY` e GET `/api/openai/gpt5`, com o prompt completo no parâmetro `text` (alternativamente `OKARUN_GPT5_PROMPT_FIELD=query` se o fornecedor exigir). A memória seleciona mensagens recentes e recupera até seis lembranças relevantes da própria conversa, respeitando o orçamento de URL. Histórico e preferência são locais, mantendo a chave de armazenamento antiga. Não há garantia de retenção externa nem confirmação independente do modelo. As descrições anteriores da integração Gemini são históricas.

### Seletor de modelos Vimo AI
O catálogo público da Okarun (`/api/docs/routes`) documenta as oito rotas GET textuais listadas em `chat-models.js`. O modelo selecionado é salvo por conversa, sem reiniciar a memória. Copilot 2 utiliza o valor de exemplo `claude-3-5-sonnet` documentado pelo fornecedor. Os nomes identificam rotas, não garantem o modelo subjacente. A chave e a escolha da rota permanecem validadas no servidor. A disponibilidade real depende do fornecedor; outros endpoints com corpo POST não documentado não são habilitados.

## Vimo Arcade — PlayStation 2

The dedicated `/ps2/index.html` page uses the experimental Play! 0.77-13-gd44bfa18 web build. The static build verifies pinned SHA-256 digests, includes the upstream license, and serves the emulator locally with COOP/COEP only under `/ps2/`. Disc images are read in slices in the browser; no commercial games or external BIOS are bundled. Keyboard, virtual controls and standard Gamepad API are mapped to the core's digital inputs. Persistent memory cards are not implemented. `npm install` then `node scripts/build-site.mjs` generates `dist/`.

PSP: shared isolated console page `/ps2/index.html?console=psp` uses EmulatorJS 4.2.3 PPSSPP with threads. ISO9660 root detection routes PSP_GAME + UMD_DATA.BIN to PSP, SYSTEM.CNF to PS2. Compressed images use preferred console. PSP memory limit 2 GiB; core assets loaded from official CDN. No game images uploaded. Switch engine after boot by restarting.

## Jelly Arena
Original browser menu and basic local physics playground at `/jelly/index.html`. No Bopl Battle code or assets are used. Supports local setup, settings, keyboard, touch, and standard gamepad mappings. This is not a port of the original game; no online service or combat system.
