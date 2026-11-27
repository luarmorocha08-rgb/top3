# TOP III Refrigeração e Equipamentos — Loja virtual

Landing page / vitrine B2B-B2C com a identidade visual da TOP III (Deep Crimson Red, Dark Steel-Grey, Cool Ice-Blue).

Site estático: abra `index.html` no navegador ou publique a pasta em qualquer hospedagem (Vercel, Netlify, GitHub Pages, Hostinger…).

## Seções
Barra superior · Cabeçalho com menu (Início, Vitrine de Produtos, Assistência Técnica, Obras, Orçamentos, Contato) · Hero com selo de 25 anos · Faixa de benefícios · Categorias · Vitrine dividida em seções (Freezers, Expositores, Geladeiras e Balcões, Câmaras Frias, Prateleiras e Gôndolas, Cestinhas e Carrinhos, Checkouts, Peças) com barra de navegação fixa · Faixa CTA · Assistência técnica · 25 anos + números · Obras em andamento · Formulário de orçamento (envia pelo WhatsApp) · FAQ · Rodapé com contato, pagamentos e selos · Botão flutuante do WhatsApp.

Aparência de aplicativo: no celular há uma barra de abas fixa (Início, Produtos, Orçamento, Obras, WhatsApp), busca de produtos, carrosséis por seção e detalhes do produto em painel deslizante. O site pode ser adicionado à tela inicial do celular (manifest.webmanifest).

A lista "Meu orçamento" guarda os produtos escolhidos e envia tudo de uma vez pelo WhatsApp. A empresa não faz entregas: todos os textos indicam retirada na fábrica.

## Painel de administração

O conteúdo do site (produtos com foto, seções, obras e configurações) é editado em **/admin**, sem mexer no código.

- **Banco de dados e fotos:** Supabase (projeto `top3`). A conexão pública fica em `assets/js/config.js`; a chave ali é pública por natureza e quem protege os dados são as regras de acesso do banco: qualquer visitante só lê, e só e-mails cadastrados na tabela `admins` podem alterar.
- **Primeiro acesso:** em /admin, clique em "Primeiro acesso? Criar senha", use o e-mail de administrador e confirme pelo link enviado por e-mail.
- **Novo administrador:** inclua o e-mail na tabela `admins` pelo painel do Supabase.
- **Produtos:** foto (é reduzida automaticamente antes do envio), nome, seção, etiqueta, descrição, especificações, ordem e visibilidade.
- **Seções:** nome, descrição, ordem e a ilustração usada enquanto um produto não tem foto.
- **Obras:** nome, cidade, situação, andamento (%), itens instalados e previsão.
- **Configurações:** WhatsApp, telefone, e-mail, endereço da fábrica, horário, CNPJ, redes sociais e os números da empresa.

O site guarda uma cópia local do conteúdo no navegador do visitante para abrir instantâneo; se o banco estiver fora do ar, mostra as seções padrão.

## Arquivos
- `index.html`, `assets/css/style.css`, `assets/js/main.js` — site
- `admin.html`, `assets/css/admin.css`, `assets/js/admin.js` — painel
- `assets/js/draw.js` — ilustrações das seções (usadas no site e no painel)
- `assets/vendor/` — biblioteca do Supabase (cópia local, versão 2.45.4)
- `vercel.json` — endereço limpo `/admin` e cabeçalhos
