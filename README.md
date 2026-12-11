# TOP III Refrigeração e Equipamentos — Loja virtual

Landing page / vitrine B2B-B2C com a identidade visual da TOP III (Deep Crimson Red, Dark Steel-Grey, Cool Ice-Blue).

Site estático: abra `index.html` no navegador ou publique a pasta em qualquer hospedagem (Vercel, Netlify, GitHub Pages, Hostinger…).

## Seções
Barra superior · Cabeçalho com menu (Início, Vitrine de Produtos, Assistência Técnica, Obras, Orçamentos, Contato) · Hero com selo de 25 anos · Faixa de benefícios · Categorias · Vitrine dividida em seções (Freezers, Expositores, Geladeiras e Balcões, Câmaras Frias, Prateleiras e Gôndolas, Cestinhas e Carrinhos, Checkouts, Peças) com barra de navegação fixa · Faixa CTA · Assistência técnica · 25 anos + números · Obras em andamento · Formulário de orçamento (envia pelo WhatsApp) · FAQ · Rodapé com contato, pagamentos e selos · Botão flutuante do WhatsApp.

Aparência de aplicativo: no celular há uma barra de abas fixa (Início, Produtos, Orçamento, Obras, WhatsApp), busca de produtos, carrosséis por seção e detalhes do produto em painel deslizante. O site pode ser adicionado à tela inicial do celular (manifest.webmanifest).

A lista "Meu orçamento" guarda os produtos escolhidos e envia tudo de uma vez pelo WhatsApp. A empresa não faz entregas: todos os textos indicam retirada na fábrica.

## Painel de administração

O conteúdo do site (produtos com foto, seções, obras e configurações) é editado em **/admin**, sem mexer no código.

### Backend: Neon (projeto `top3-site`, região us-east-1)
- **Banco de dados:** Postgres no Neon. O site e o painel acessam pela **Data API** (`dataApiUrl` em `assets/js/config.js`).
  - Visitantes leem sem login (papel `anonymous`, só leitura).
  - Só administradores gravam: regras RLS chamam `private.is_admin()`, que exige e-mail **confirmado** listado na tabela `admins`.
- **Login do painel:** Neon Auth (e-mail + senha, confirmação por **código de 6 dígitos** enviado por e-mail; "Esqueci a senha" também por código).
- **Fotos:** armazenamento do Neon (bucket público `produtos`). O envio passa pela função `fotos` (código em `neon/fotos/index.mjs`):
  - confere o login perguntando à Data API se o usuário é admin;
  - aceita só imagens de até 8 MB;
  - as credenciais do armazenamento são injetadas pelo Neon e nunca vão ao navegador.
- **Biblioteca do navegador:** `assets/vendor/neon-js-0.10.2.min.js` (pacote `@neon/neon-js`, licença Apache-2.0), usada só pelo painel.

### O que dá para editar no painel
- **Início:** resumo do site, checklist "complete seu site", atalhos e produtos alterados recentemente.
- **Produtos:** foto principal, galeria de fotos extras (até 12), nome, seção, etiqueta, descrição, especificações e visibilidade. Também duplicar, reordenar (setas) e filtrar (visíveis, ocultos, sem foto).
- **Seções:** criar, renomear, reordenar e escolher a ilustração.
- **Obras:** com foto, cidade, situação, andamento, previsão e ordem.
- **Textos:** todos os títulos, frases e botões do site. Também as 4 vantagens, os segmentos da faixa em movimento e os itens de assistência e orçamento. Marcadores `{anos}`, `{desde}`, `{endereco}`, `{telefone}`, `{email}` e `{horario}` são trocados automaticamente.
- **Perguntas:** criar, editar, reordenar e excluir.
- **Aparência:** aviso no topo (cor e botão), blocos visíveis, foto principal do topo e título/descrição do Google.
- **Configurações:** contatos, endereço, números da empresa e cópia de segurança (arquivo JSON).

Textos, listas, aviso e aparência ficam em `settings.data` (campos `textos`, `listas`, `aviso`, `secoes`, `hero_imagem`, `seo`). O mapa do que é editável, com os textos originais, está em `assets/js/content.js`.

### Primeiro acesso
Em /admin, clique em "Primeiro acesso? Criar senha", use o e-mail de administrador, escolha a senha e digite o código que chega por e-mail.

### Novo administrador
Inclua o e-mail na tabela `admins` (Neon → SQL Editor: `insert into admins (email) values ('email@exemplo.com');`). A pessoa cria a senha pelo "Primeiro acesso".

### Atualizar a função de fotos
Edite `neon/fotos/index.mjs` e publique com `neon functions deploy fotos --src neon/fotos/index.mjs --no-bundle` (variáveis: `DATA_API_URL`, `BUCKET`, `ALLOWED_ORIGINS`). Se o site mudar de endereço, inclua o novo em `ALLOWED_ORIGINS` e nos "trusted domains" do Neon Auth.

O site guarda uma cópia local do conteúdo no navegador do visitante para abrir instantâneo; se o banco não responder, mostra as seções padrão.

## Arquivos
- `index.html`, `assets/css/style.css`, `assets/js/main.js` — site
- `admin.html`, `assets/css/admin.css`, `assets/js/admin.js` — painel
- `assets/js/config.js` — endereços públicos do Neon
- `assets/js/draw.js` — ilustrações das seções (usadas no site e no painel)
- `assets/js/content.js` — textos e listas editáveis, com os valores originais
- `neon/fotos/index.mjs` — função de envio de fotos (roda no Neon)
- `assets/produtos/` — fotos dos produtos enviadas junto com o site (as fotos enviadas pelo painel ficam no armazenamento do Neon)
- `vercel.json` — endereço limpo `/admin` e cabeçalhos
