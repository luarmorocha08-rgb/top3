/* TOP III — mapa do conteúdo editável (usado pelo site e pelo painel).
   Textos aceitam marcadores trocados automaticamente:
   {anos} {desde} {endereco} {telefone} {email} {horario} */
(function () {
  'use strict';

  var TEXTS = [
    // Topo
    { g: 'Topo do site', key: 'topo_faixa', label: 'Faixa fina acima do menu', def: '{anos} anos de experiência · Retirada na fábrica · Instalação e assistência técnica própria' },
    { g: 'Topo do site', key: 'hero_eyebrow', label: 'Frase pequena acima do título', def: '{anos} anos em refrigeração comercial e industrial' },
    { g: 'Topo do site', key: 'hero_titulo', label: 'Título principal', def: 'Soluções completas em refrigeração para o seu negócio' },
    { g: 'Topo do site', key: 'hero_texto', label: 'Texto de apresentação', multi: true, def: 'Há {anos} anos equipando mercados, padarias e restaurantes: freezers, expositores, câmaras frias, gôndolas, cestinhas e checkouts com pronta retirada na fábrica, instalação e assistência técnica.' },
    { g: 'Topo do site', key: 'hero_busca', label: 'Dica no campo de busca', def: 'Buscar freezer, cestinha…' },
    { g: 'Topo do site', key: 'hero_botao', label: 'Botão principal', def: 'Solicite seu orçamento' },
    { g: 'Topo do site', key: 'hero_botao_wpp', label: 'Botão do WhatsApp', def: 'Falar no WhatsApp' },
    { g: 'Topo do site', key: 'hero_selo_titulo', label: 'Selo sobre as geladeiras (título)', def: 'anos de mercado' },
    { g: 'Topo do site', key: 'hero_selo_texto', label: 'Selo sobre as geladeiras (texto)', def: 'Refrigerando o comércio desde {desde}' },
    // Categorias e vitrine
    { g: 'Categorias e vitrine', key: 'cat_eyebrow', label: 'Categorias: frase pequena', def: 'Categorias' },
    { g: 'Categorias e vitrine', key: 'cat_titulo', label: 'Categorias: título', def: 'Encontre o equipamento ideal' },
    { g: 'Categorias e vitrine', key: 'cat_texto', label: 'Categorias: texto', multi: true, def: 'Tudo para montar ou renovar o seu negócio: da refrigeração às prateleiras, cestinhas e checkouts.' },
    { g: 'Categorias e vitrine', key: 'vit_eyebrow', label: 'Vitrine: frase pequena', def: 'Vitrine de produtos' },
    { g: 'Categorias e vitrine', key: 'vit_titulo', label: 'Vitrine: título', def: 'Equipamentos a pronta retirada' },
    { g: 'Categorias e vitrine', key: 'vit_texto', label: 'Vitrine: texto', multi: true, def: 'Navegue pelas seções, adicione os modelos ao seu orçamento e receba as melhores condições de pagamento.' },
    { g: 'Categorias e vitrine', key: 'vit_vazio_titulo', label: 'Seção sem produtos: título', def: 'Novos modelos em breve' },
    { g: 'Categorias e vitrine', key: 'vit_vazio_texto', label: 'Seção sem produtos: texto', multi: true, def: 'Estamos atualizando as fotos desta linha. Consulte os modelos disponíveis na fábrica.' },
    // Faixa vermelha
    { g: 'Faixa vermelha', key: 'faixa_titulo', label: 'Título', def: 'Precisa de um projeto sob medida?' },
    { g: 'Faixa vermelha', key: 'faixa_texto', label: 'Texto', multi: true, def: 'Dimensionamos câmaras frias e linhas completas de refrigeração para a sua operação.' },
    { g: 'Faixa vermelha', key: 'faixa_botao', label: 'Botão', def: 'Falar com um especialista' },
    // Assistência
    { g: 'Assistência técnica', key: 'assist_eyebrow', label: 'Frase pequena', def: 'Assistência técnica' },
    { g: 'Assistência técnica', key: 'assist_titulo', label: 'Título', def: 'Seu equipamento funcionando sem parar' },
    { g: 'Assistência técnica', key: 'assist_texto', label: 'Texto', multi: true, def: 'Equipamento parado é produto perdido. Nossa equipe técnica atende contratos de manutenção preventiva e chamados corretivos para todas as marcas.' },
    { g: 'Assistência técnica', key: 'assist_card_valor', label: 'Cartão vermelho: destaque', def: '24h' },
    { g: 'Assistência técnica', key: 'assist_card_texto', label: 'Cartão vermelho: texto', def: 'para atendimento de chamados emergenciais*' },
    { g: 'Assistência técnica', key: 'assist_card2_texto', label: 'Cartão cinza: texto (o número é os anos de empresa)', def: 'anos de experiência em refrigeração' },
    { g: 'Assistência técnica', key: 'assist_botao', label: 'Botão', def: 'Agendar visita técnica' },
    // Números
    { g: 'Bloco dos anos e números', key: 'numeros_titulo', label: 'Título', def: '{anos} anos refrigerando o comércio' },
    { g: 'Bloco dos anos e números', key: 'numeros_texto', label: 'Texto', multi: true, def: 'Desde {desde} a TOP III projeta, vende, instala e mantém equipamentos para quem vive de vender bem: mercados, padarias, açougues, bares, restaurantes e indústrias.' },
    // Obras
    { g: 'Obras', key: 'obras_eyebrow', label: 'Frase pequena', def: 'Obras em andamento' },
    { g: 'Obras', key: 'obras_titulo', label: 'Título', def: 'Projetos que estamos executando agora' },
    { g: 'Obras', key: 'obras_texto', label: 'Texto', multi: true, def: 'Acompanhe algumas das instalações em andamento. Do projeto à conclusão, nossa equipe cuida de tudo.' },
    { g: 'Obras', key: 'obras_cta_texto', label: 'Chamada abaixo das obras', def: 'Vai abrir ou reformar sua loja? Fazemos o projeto completo.' },
    { g: 'Obras', key: 'obras_cta_botao', label: 'Botão abaixo das obras', def: 'Quero um projeto para minha obra' },
    // Orçamento
    { g: 'Orçamento', key: 'orc_eyebrow', label: 'Frase pequena', def: 'Orçamentos' },
    { g: 'Orçamento', key: 'orc_titulo', label: 'Título', def: 'Receba seu orçamento sem compromisso' },
    { g: 'Orçamento', key: 'orc_texto', label: 'Texto', multi: true, def: 'Preencha o formulário e um consultor retorna em até 1 hora útil com valores, prazos e condições especiais para o seu CNPJ.' },
    { g: 'Orçamento', key: 'orc_form_titulo', label: 'Título do formulário', def: 'Solicitar orçamento' },
    { g: 'Orçamento', key: 'orc_form_botao', label: 'Botão do formulário', def: 'Enviar pelo WhatsApp' },
    // Perguntas e rodapé
    { g: 'Perguntas e rodapé', key: 'faq_eyebrow', label: 'Perguntas: frase pequena', def: 'Dúvidas frequentes' },
    { g: 'Perguntas e rodapé', key: 'faq_titulo', label: 'Perguntas: título', def: 'Perguntas frequentes' },
    { g: 'Perguntas e rodapé', key: 'rodape_texto', label: 'Rodapé: texto sobre a empresa', multi: true, def: 'Há {anos} anos fornecendo refrigeração e equipamentos comerciais com qualidade, garantia e assistência técnica especializada.' }
  ];

  var LISTS = {
    beneficios: [
      { titulo: 'Retirada na fábrica', texto: 'Pronta retirada, direto da fábrica' },
      { titulo: 'Garantia total', texto: 'Equipamentos com garantia de fábrica' },
      { titulo: 'Assistência própria', texto: 'Instalação e manutenção especializada' },
      { titulo: 'Pagamento facilitado', texto: 'Pix, boleto e até 12x no cartão' }
    ],
    segmentos: ['Supermercados', 'Padarias', 'Açougues', 'Bares e restaurantes', 'Hortifrútis', 'Distribuidoras', 'Conveniências', 'Indústrias'],
    assist_itens: ['Instalação de expositores, balcões e câmaras frias', 'Manutenção preventiva e contratos mensais', 'Troca de compressores, motores e controladores', 'Recarga de gás e reparo de vazamentos', 'Peças de reposição originais em estoque'],
    orc_itens: ['Atendimento personalizado', 'Condições especiais para revenda e redes', 'Retirada agendada na fábrica'],
    faq: [
      { q: 'Vocês fazem entrega?', a: 'Não. Os equipamentos são retirados direto na nossa fábrica ({endereco}). Combine o dia e o horário com um consultor; nossa equipe separa o pedido e ajuda no carregamento. Se preferir, você pode contratar o frete de sua confiança para retirar.' },
      { q: 'Quais são as formas de pagamento?', a: 'Pix, boleto à vista, cartão de crédito em até 12x e faturamento para CNPJ mediante análise de crédito.' },
      { q: 'Os equipamentos têm garantia?', a: 'Todos os equipamentos novos têm garantia de fábrica de 12 meses. Os serviços de assistência técnica têm garantia de 90 dias.' },
      { q: 'Vocês fazem a instalação?', a: 'Sim. Fazemos instalação, start-up e orientação de uso para expositores, balcões, câmaras frias e sistemas com unidade condensadora remota.' },
      { q: 'Vocês fazem o projeto completo de uma loja nova?', a: 'Sim. Em {anos} anos já concluímos mais de mil obras. Projetamos o layout, fornecemos refrigeração, gôndolas, cestinhas e checkouts, e fazemos a instalação completa.' },
      { q: 'Atendem equipamentos de outras marcas?', a: 'Sim. Nossa assistência técnica atende as principais marcas do mercado de refrigeração comercial.' }
    ]
  };

  // Blocos que podem ser escondidos no painel
  var SECTIONS = [
    { key: 'beneficios', label: 'Faixa de vantagens (4 itens abaixo do topo)', sel: '.benefits' },
    { key: 'segmentos', label: 'Faixa em movimento com os segmentos atendidos', sel: '.marquee' },
    { key: 'categorias', label: 'Atalhos de categorias', sel: '#categorias' },
    { key: 'faixa', label: 'Faixa vermelha "projeto sob medida"', sel: '.band' },
    { key: 'assistencia', label: 'Assistência técnica', sel: '#assistencia', nav: '#assistencia' },
    { key: 'numeros', label: 'Bloco dos anos e números', sel: '.stats' },
    { key: 'obras', label: 'Obras em andamento', sel: '#obras', nav: '#obras' },
    { key: 'faq', label: 'Perguntas frequentes', sel: '#faq' }
  ];

  function fill(text, s) {
    s = s || {};
    return String(text == null ? '' : text).replace(/\{(anos|desde|endereco|telefone|email|horario)\}/g, function (_, k) {
      var v = s[k];
      if (v === undefined || v === null || v === '') v = { anos: 25, desde: 2001, endereco: 'Rua Doutor Antônio Nogueira Ribeiro, 186 — Área Industrial, Itanhaém/SP' }[k] || '';
      return String(v);
    });
  }

  function text(settings, key) {
    var t = settings && settings.textos && settings.textos[key];
    if (t === undefined || t === null || String(t).trim() === '') {
      for (var i = 0; i < TEXTS.length; i++) if (TEXTS[i].key === key) { t = TEXTS[i].def; break; }
    }
    return fill(t, settings);
  }

  function list(settings, key) {
    var l = settings && settings.listas && settings.listas[key];
    return Array.isArray(l) && l.length ? l : LISTS[key];
  }

  window.TOP3_CONTENT = { TEXTS: TEXTS, LISTS: LISTS, SECTIONS: SECTIONS, fill: fill, text: text, list: list };
})();
