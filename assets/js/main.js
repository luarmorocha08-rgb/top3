/* TOP III Refrigeração e Equipamentos — site (conteúdo vem do painel de admin) */
(function () {
  'use strict';

  var CFG = window.TOP3_CONFIG || {};
  var D = window.TOP3_DRAW;
  var C = window.TOP3_CONTENT;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Seções padrão (usadas só se o banco não responder)
  var DEFAULT_CATS = [
    { id: 'freezers', name: 'Freezers', illustration: 'chest', description: 'Freezers horizontais, verticais e ilhas de congelados para conservar com segurança.' },
    { id: 'expositores', name: 'Expositores Refrigerados', illustration: 'v2', description: 'Expositores verticais e cervejeiras com portas de vidro e iluminação LED.' },
    { id: 'geladeiras', name: 'Geladeiras e Balcões', illustration: 'v4s', description: 'Geladeiras comerciais e balcões refrigerados para cozinhas, bares e padarias.' },
    { id: 'camaras', name: 'Câmaras Frias', illustration: 'coldroom', description: 'Câmaras frias modulares projetadas e instaladas sob medida para a sua operação.' },
    { id: 'prateleiras', name: 'Prateleiras e Gôndolas', illustration: 'gondolaWall', description: 'Gôndolas de parede, centrais e estantes de aço para loja e estoque.' },
    { id: 'cestinhas', name: 'Cestinhas e Carrinhos', illustration: 'basketRed', description: 'Cestinhas plásticas, aramadas, com rodinhas e carrinhos de compra.' },
    { id: 'checkouts', name: 'Checkouts', illustration: 'checkoutBelt', description: 'Checkouts simples e com esteira para agilizar o caixa.' },
    { id: 'pecas', name: 'Peças de Reposição', illustration: 'compressor', description: 'Compressores, micromotores, controladores e peças originais em estoque.' }
  ];

  // Obras e endereço padrão (mesmos dados do painel; usados se o banco não responder)
  var DEFAULT_OBRAS = [
    { title: 'Rede Kril', city: '', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '' },
    { title: 'Supermercado Gomes', city: 'RJ', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '' },
    { title: 'Supermercado Atalaia', city: '', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '' },
    { title: 'Supermercado Forte da Barra', city: '', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '' }
  ];
  var DEFAULT_SETTINGS = { endereco: 'Rua Doutor Antônio Nogueira Ribeiro, 186 — Área Industrial, Itanhaém/SP' };

  var CATS = DEFAULT_CATS.slice();
  var PRODUCTS = [];
  var OBRAS = [];
  var SETTINGS = {};
  var LOADED = false;
  var CONFIG = {
    whatsapp: CFG.whatsappPadrao || '5513997603462',
    defaultMsg: 'Olá! Vim pelo site da TOP III e gostaria de um orçamento.'
  };

  // ===== Utilidades =====
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { return typeof u === 'string' && (/^https:\/\//i.test(u) || /^\/assets\/[\w\-./]+$/.test(u)) ? u : ''; }
  function digits(t) { return String(t || '').replace(/\D/g, ''); }
  function wppUrl(msg) { return 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(msg || CONFIG.defaultMsg); }
  function findProduct(id) { for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i]; return null; }
  function catById(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return null; }
  function art(key) { return D ? D.draw(key) : ''; }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2400);
  }

  function bindWpp(root) {
    $all('.js-wpp', root).forEach(function (a) {
      a.href = wppUrl(a.getAttribute('data-msg'));
      a.target = '_blank';
      a.rel = 'noopener';
    });
  }

  // ===== Dados do banco =====
  var CACHE_KEY = 'top3-site-cache-v4';
  // Visitantes leem sem login (papel "anônimo" da Data API do Neon, só leitura).
  // Se o servidor exigir um token anônimo, ele é buscado uma vez no Neon Auth e reaproveitado.
  var anonToken = null;
  function getAnonToken() {
    if (anonToken) return Promise.resolve(anonToken);
    return fetch(CFG.authUrl + '/token/anonymous', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (t) {
        var tok = '';
        try { var j = JSON.parse(t); tok = j.token || j.jwt || j.access_token || ''; } catch (e) { tok = t.trim(); }
        anonToken = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(tok) ? tok : null;
        return anonToken;
      }).catch(function () { return null; });
  }
  function api(path) {
    var url = CFG.dataApiUrl + '/' + path;
    function get(token) {
      return fetch(url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    }
    return get(anonToken).then(function (r) {
      if (r.status !== 401) return r;
      return getAnonToken().then(function (t) { return t ? get(t) : r; });
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  function normalize(raw) {
    var cats = (raw.categories || []).map(function (c) {
      return { id: String(c.id), name: c.name || '', description: c.description || '', illustration: c.illustration || 'v2' };
    });
    var products = (raw.products || []).map(function (p) {
      var cat = null;
      for (var i = 0; i < cats.length; i++) if (cats[i].id === p.category_id) cat = cats[i];
      var specs = Array.isArray(p.specs) ? p.specs.filter(function (s) { return Array.isArray(s) && s[0] && s[1]; }).map(function (s) { return [String(s[0]), String(s[1])]; }) : [];
      return {
        id: String(p.id), cat: p.category_id || '', name: p.name || '', tag: p.tag || '', description: p.description || '',
        specs: specs, photo: safeUrl(p.image_url), img: cat ? cat.illustration : 'v2',
        gallery: (Array.isArray(p.gallery) ? p.gallery : []).map(function (g) { return safeUrl(typeof g === 'string' ? g : g && g.url); }).filter(Boolean).slice(0, 12)
      };
    });
    var obras = (raw.obras || []).map(function (o) {
      return { title: o.title || '', city: o.city || '', description: o.description || '', scope: Array.isArray(o.scope) ? o.scope : [],
        progress: Math.max(0, Math.min(100, +o.progress || 0)), status: o.status || 'andamento', conclusion: o.conclusion || '', photo: safeUrl(o.image_url) };
    });
    var settings = (raw.settings && raw.settings[0] && raw.settings[0].data) || {};
    return { cats: cats, products: products, obras: obras, settings: settings };
  }

  function applyData(d) {
    LOADED = true;
    if (d.cats && d.cats.length) CATS = d.cats;
    PRODUCTS = d.products || [];
    OBRAS = d.obras || [];
    SETTINGS = d.settings || {};
    renderAll();
  }

  function loadData() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { cached = null; }
    if (cached) applyData(cached);
    Promise.all([
      api('categories?select=id,name,description,illustration,sort&order=sort.asc,name.asc'),
      api('products?select=id,category_id,name,tag,description,specs,image_url,gallery,sort&active=eq.true&order=sort.asc,created_at.desc'),
      api('obras?select=title,city,description,scope,progress,status,conclusion,image_url,sort&active=eq.true&order=sort.asc,created_at.desc'),
      api('settings?select=data&id=eq.1')
    ]).then(function (res) {
      var d = normalize({ categories: res[0], products: res[1], obras: res[2], settings: res[3] });
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(d)); } catch (e) { /* sem armazenamento */ }
      applyData(d);
    }).catch(function () {
      if (!cached) applyData({ cats: DEFAULT_CATS, products: [], obras: DEFAULT_OBRAS, settings: DEFAULT_SETTINGS });
    });
  }

  // ===== Configurações do painel → página =====
  function renderSettings() {
    var s = SETTINGS;
    if (digits(s.whatsapp).length >= 10) CONFIG.whatsapp = digits(s.whatsapp);
    $all('[data-s]').forEach(function (el) {
      var k = el.getAttribute('data-s'), v = s[k];
      if (v === undefined || v === null || v === '') { if (el.hasAttribute('data-fallback')) el.textContent = el.getAttribute('data-fallback'); return; }
      el.textContent = String(v);
    });
    var addr = s.endereco || DEFAULT_SETTINGS.endereco;
    $all('[data-maps]').forEach(function (a) { a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr.replace(/\s—\s/g, ', ')); });
    if (s.email) $all('[data-email]').forEach(function (a) { a.href = 'mailto:' + String(s.email).trim(); });
    var tel = digits(s.telefone || s.whatsapp);
    if (tel.length >= 10) $all('[data-tel]').forEach(function (a) { a.href = 'tel:+' + (tel.length <= 11 ? '55' + tel : tel); });
    $all('[data-social]').forEach(function (a) {
      var u = safeUrl(s[a.getAttribute('data-social')]);
      a.hidden = !u;
      if (u) a.href = u;
    });
    $all('[data-s-count]').forEach(function (el) {
      var v = +s[el.getAttribute('data-s-count')];
      if (v > 0) setCount(el, v);
    });
    setCount($('#countLinhas'), CATS.length);
    renderContent(s);
    bindWpp(document);
  }

  // ===== Textos, listas e aparência editados no painel =====
  var BENEFIT_ICONS = ['i-factory', 'i-shield', 'i-tool', 'i-card'];
  function check(t) { return '<li><svg class="ic"><use href="#i-check"/></svg> ' + esc(t) + '</li>'; }
  function renderContent(s) {
    if (!C) return;
    $all('[data-t]').forEach(function (el) {
      var t = C.text(s, el.getAttribute('data-t'));
      if (el.tagName === 'H1') { if (el.getAttribute('aria-label') !== t) { el.textContent = t; el.removeAttribute('data-split'); splitTitle(); } return; }
      el.textContent = t;
    });
    $all('[data-t-ph]').forEach(function (el) { el.placeholder = C.text(s, el.getAttribute('data-t-ph')); });

    var ben = C.list(s, 'beneficios').slice(0, 4);
    $('#benefitsGrid').innerHTML = ben.map(function (b, i) {
      return '<div class="benefit"><svg class="ic"><use href="#' + BENEFIT_ICONS[i % 4] + '"/></svg><div><strong>' + esc(C.fill(b.titulo, s)) + '</strong><span>' + esc(C.fill(b.texto, s)) + '</span></div></div>';
    }).join('');
    var seg = C.list(s, 'segmentos');
    var one = seg.map(function (x) { return '<span>' + esc(x) + '</span><svg aria-hidden="true"><use href="#i-flake"/></svg>'; }).join('');
    $('#marqueeTrack').innerHTML = one + one;
    $('.marquee').setAttribute('aria-label', 'Segmentos atendidos: ' + seg.join(', '));
    $('#assistList').innerHTML = C.list(s, 'assist_itens').map(function (x) { return check(C.fill(x, s)); }).join('');
    $('#orcList').innerHTML = C.list(s, 'orc_itens').map(function (x) { return check(C.fill(x, s)); }).join('');
    $('#faqList').innerHTML = C.list(s, 'faq').filter(function (f) { return f && f.q; }).map(function (f) {
      return '<details><summary>' + esc(C.fill(f.q, s)) + '</summary><p>' + esc(C.fill(f.a, s)) + '</p></details>';
    }).join('');

    var badge = $('.hero__badge');
    if (badge) {
      badge.querySelector('.hero__badge-n').textContent = s.anos || 25;
      badge.querySelector('b').textContent = C.text(s, 'hero_selo_titulo');
      badge.querySelector('.hero__badge-t').textContent = C.text(s, 'hero_selo_texto');
    }

    // Blocos visíveis
    var vis = s.secoes || {};
    C.SECTIONS.forEach(function (sec) {
      var on = vis[sec.key] !== false;
      $all(sec.sel).forEach(function (el) { el.hidden = !on; });
      if (sec.nav) $all('a[href="' + sec.nav + '"]').forEach(function (a) { a.hidden = !on; });
    });

    // Aviso no topo
    var av = s.aviso || {}, bar = $('#announce');
    var dismissed = false;
    try { dismissed = sessionStorage.getItem('top3-aviso-fechado') === String(av.texto || ''); } catch (e) { dismissed = false; }
    if (av.ativo && av.texto && !dismissed) {
      bar.hidden = false;
      bar.className = 'announce announce--' + (/^(vermelho|aco|gelo)$/.test(av.estilo) ? av.estilo : 'vermelho');
      $('#announceText').textContent = C.fill(av.texto, s);
      var link = $('#announceLink'), href = String(av.link || '').trim();
      var okHref = /^https:\/\//i.test(href) || /^#[\w-]+$/.test(href) || href === 'whatsapp';
      link.hidden = !(okHref && av.link_texto);
      if (!link.hidden) {
        link.textContent = av.link_texto;
        if (href === 'whatsapp') { link.className = 'js-wpp'; link.setAttribute('data-msg', 'Olá! Vi o aviso no site: ' + av.texto); }
        else { link.className = ''; link.href = href; link.target = /^https/.test(href) ? '_blank' : ''; link.rel = 'noopener'; }
      }
    } else { bar.hidden = true; }

    // Foto do topo e título no Google
    renderHeroVisual(s);
    var seo = s.seo || {};
    if (seo.titulo) document.title = String(seo.titulo).slice(0, 70);
    if (seo.descricao) { var md = $('meta[name="description"]'); if (md) md.setAttribute('content', String(seo.descricao).slice(0, 170)); }
  }

  $('#announceClose').addEventListener('click', function () {
    $('#announce').hidden = true;
    try { sessionStorage.setItem('top3-aviso-fechado', String((SETTINGS.aviso || {}).texto || '')); } catch (e) { /* sem armazenamento */ }
  });

  function setCount(el, v) {
    if (!el) return;
    el.setAttribute('data-count', v);
    if (el.classList.contains('counted')) {
      var prefix = el.hasAttribute('data-prefix') ? el.getAttribute('data-prefix') : '+';
      el.textContent = prefix + Number(v).toLocaleString('pt-BR');
    }
  }

  // ===== Hero =====
  var heroPhoto = null;
  function badgeHtml() {
    return '<div class="hero__badge" data-depth="36"><span class="hero__badge-n">25</span><span><b>anos de mercado</b><span class="hero__badge-t">Refrigerando o comércio desde 2001</span></span></div>';
  }
  function renderHeroVisual(s) {
    var img = safeUrl(s && s.hero_imagem && s.hero_imagem.url);
    if (img === heroPhoto) return;
    heroPhoto = img;
    var vis = $('#heroVisual');
    var keep = vis.querySelector('.hero__badge');
    var badge = keep ? keep.outerHTML : badgeHtml();
    vis.innerHTML = (img
      ? '<span class="hv hv--photo" data-depth="10"><img src="' + esc(img) + '" alt="" decoding="async"></span>'
      : '<span class="hv hv--main" data-depth="14">' + D.vertical(2, { seed: 41 }) + '</span>' +
        '<span class="hv hv--side" data-depth="26">' + D.vertical(1, { dark: true, seed: 43, header: '#4A5A68' }) + '</span>') + badge;
  }
  function renderHero() {
    heroPhoto = undefined;
    renderHeroVisual(null);
    splitTitle();
  }
  // Título com entrada palavra por palavra
  function splitTitle() {
    var h1 = $('.hero h1');
    if (h1 && !reduceMotion && !h1.getAttribute('data-split')) {
      h1.setAttribute('data-split', '1');
      h1.setAttribute('aria-label', h1.textContent.trim());
      h1.innerHTML = h1.textContent.trim().split(/\s+/).map(function (w, i) {
        return '<span class="w" aria-hidden="true"><span style="animation-delay:' + (0.1 + i * 0.06).toFixed(2) + 's">' + esc(w) + '</span></span>';
      }).join(' ');
    }
  }

  // ===== Categorias (atalhos) =====
  function countIn(catId) { return PRODUCTS.filter(function (p) { return p.cat === catId; }).length; }

  function renderCats() {
    $('#cats').innerHTML = CATS.map(function (c) {
      var n = countIn(c.id);
      return '<a class="cat" data-tilt href="#cat-' + esc(c.id) + '">' +
        '<div class="cat__img">' + art(c.illustration) + '</div><h3>' + esc(c.name) + '</h3>' +
        '<span>' + (n ? n + (n === 1 ? ' modelo' : ' modelos') : 'Consulte modelos') + ' →</span></a>';
    }).join('');
  }

  // ===== Vitrine =====
  function media(p, cls) {
    return p.photo
      ? '<img class="' + (cls || '') + '" src="' + esc(p.photo) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">'
      : art(p.img);
  }

  function photos(p) { return (p.photo ? [p.photo] : []).concat(p.gallery || []); }
  function card(p) {
    var chips = p.specs.slice(0, 2).map(function (s) { return '<span>' + esc(s[1]) + '</span>'; }).join('');
    var pics = photos(p), cat = catById(p.cat);
    return '<article class="card' + (p.photo ? ' card--photo' : '') + (pics.length > 1 ? ' card--multi' : '') + '" data-id="' + esc(p.id) + '" data-tilt tabindex="0" aria-label="' + esc(p.name) + ' — ver detalhes">' +
      '<div class="card__media">' + (p.tag ? '<span class="tag">' + esc(p.tag) + '</span>' : '') + media(p, 'card__img1') +
        (pics.length > 1 ? '<img class="card__img2" src="' + esc(pics[1]) + '" alt="" loading="lazy" decoding="async" aria-hidden="true">' : '') +
        (pics.length > 1 ? '<span class="card__count"><svg class="ic"><use href="#i-camera"/></svg>' + pics.length + '</span>' : '') +
        '<span class="card__view" aria-hidden="true">Ver detalhes</span>' +
        '<span class="card__glare" aria-hidden="true"></span></div>' +
      '<div class="card__body">' +
        (cat ? '<span class="card__cat">' + esc(cat.name) + '</span>' : '') +
        '<h3>' + esc(p.name) + '</h3>' +
        (chips ? '<div class="card__chips">' + chips + '</div>' : '') +
        '<div class="card__foot">' +
          '<span class="card__more">Ver detalhes <svg class="ic"><use href="#i-arrow"/></svg></span>' +
          '<button class="add js-add" data-id="' + esc(p.id) + '" aria-label="Adicionar ' + esc(p.name) + ' ao orçamento"></button>' +
        '</div>' +
      '</div></article>';
  }

  function emptyCard(c) {
    return '<div class="catsec__empty">' +
      '<div class="catsec__empty-art" aria-hidden="true">' + art(c.illustration) + '</div>' +
      '<div><strong>' + esc(C ? C.text(SETTINGS, 'vit_vazio_titulo') : 'Novos modelos em breve') + '</strong>' +
      '<p>' + esc(C ? C.text(SETTINGS, 'vit_vazio_texto') : '') + '</p></div>' +
      '<a class="btn btn--outline btn--sm js-wpp" href="#" data-msg="' + esc('Olá! Quais modelos de ' + c.name + ' vocês têm disponíveis?') + '"><svg class="ic"><use href="#i-wpp"/></svg> Consultar disponibilidade</a>' +
      '</div>';
  }

  function skeletons() {
    var one = '<article class="card card--skeleton" aria-hidden="true"><div class="card__media"></div><div class="card__body"><i></i><i></i><i></i></div></article>';
    return one + one + one;
  }

  var spy;
  function renderCatalog() {
    $('#catnav').innerHTML = '<div class="catnav__inner">' + CATS.map(function (c) {
      return '<a href="#cat-' + esc(c.id) + '" data-id="' + esc(c.id) + '">' + esc(c.name) + '</a>';
    }).join('') + '</div>';

    $('#catalog').innerHTML = CATS.map(function (c, i) {
      var items = PRODUCTS.filter(function (p) { return p.cat === c.id; });
      return '<section class="catsec" id="cat-' + esc(c.id) + '" aria-labelledby="h-' + esc(c.id) + '">' +
        '<div class="catsec__head">' +
          '<div class="catsec__title"><span class="catsec__num">' + (i < 9 ? '0' : '') + (i + 1) + '</span>' +
          '<div><h3 id="h-' + esc(c.id) + '">' + esc(c.name) + '</h3><p>' + esc(c.description) + '</p></div></div>' +
          '<a class="link-wpp js-wpp" href="#" data-msg="' + esc('Olá! Gostaria de um orçamento da linha ' + c.name + '.') + '"><svg class="ic"><use href="#i-wpp"/></svg> Orçamento da linha</a>' +
        '</div>' +
        '<div class="grid">' + (items.length ? items.map(card).join('') : (LOADED ? emptyCard(c) : skeletons())) + '</div>' +
      '</section>';
    }).join('');

    bindWpp($('#catalog'));
    renderProducts();
    buildSearchIndex();
    if (searchInput.value) applySearch(searchInput.value);

    if ('IntersectionObserver' in window) {
      if (spy) spy.disconnect();
      var links = $all('#catnav a');
      spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var id = en.target.id.replace('cat-', '');
          links.forEach(function (a) {
            var on = a.getAttribute('data-id') === id;
            a.classList.toggle('is-active', on);
            if (on && a.parentNode.scrollTo) a.parentNode.scrollTo({ left: a.offsetLeft - 20, behavior: 'smooth' });
          });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      $all('.catsec').forEach(function (s) { spy.observe(s); });
    }
  }

  // Cliques na vitrine (registrados uma vez)
  $('#catalog').addEventListener('click', function (e) {
    var b = e.target.closest('.js-add');
    if (b) { e.stopPropagation(); addToQuote(b.getAttribute('data-id'), b); return; }
    if (e.target.closest('.js-wpp')) return;
    var c = e.target.closest('.card[data-id]');
    if (c) openSheet(c.getAttribute('data-id'));
  });
  $('#catalog').addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-id]')) { e.preventDefault(); openSheet(e.target.getAttribute('data-id')); }
  });

  function renderProducts() {
    $all('.js-add').forEach(function (b) {
      var n = quote[b.getAttribute('data-id')] || 0;
      b.classList.toggle('is-added', n > 0);
      b.innerHTML = n ? '<svg class="ic"><use href="#i-check"/></svg><span>' + n + '</span>' : '<svg class="ic"><use href="#i-plus"/></svg>';
    });
    if (sheetId) renderSheetActions();
  }

  // ===== Obras =====
  var STATUS = { inicio: ['status--start', 'Início de obra'], andamento: ['', 'Em andamento'], final: ['status--final', 'Fase final'], concluida: ['status--final', 'Concluída'] };
  function renderObras() {
    var grid = $('#obrasGrid');
    if (!OBRAS.length) { grid.innerHTML = '<p class="loading-note">Em breve, as obras em andamento.</p>'; return; }
    grid.innerHTML = OBRAS.map(function (o) {
      var st = STATUS[o.status] || STATUS.andamento;
      return '<article class="obra' + (o.photo ? ' obra--photo' : '') + '" data-tilt>' +
        (o.photo ? '<div class="obra__img"><img src="' + esc(o.photo) + '" alt="' + esc(o.title) + '" loading="lazy" decoding="async"></div>' : '') +
        '<div class="obra__top"><span class="status ' + st[0] + '">' + st[1] + '</span>' +
        (o.city ? '<span class="obra__city"><svg class="ic"><use href="#i-pin"/></svg> ' + esc(o.city) + '</span>' : '') + '</div>' +
        '<h3>' + esc(o.title) + '</h3>' +
        (o.description ? '<p>' + esc(o.description) + '</p>' : '') +
        (o.scope.length ? '<ul class="obra__scope">' + o.scope.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (o.progress > 0
          ? '<div class="progress" style="--p:' + o.progress + '%"><span></span></div><div class="obra__foot"><b>' + o.progress + '% concluído</b>' + (o.conclusion ? '<span>Conclusão: ' + esc(o.conclusion) + '</span>' : '') + '</div>'
          : '<div class="obra__foot obra__foot--plain"><span><svg class="ic"><use href="#i-build"/></svg> Instalação em execução pela TOP III</span>' + (o.conclusion ? '<span>Conclusão: ' + esc(o.conclusion) + '</span>' : '') + '</div>') +
      '</article>';
    }).join('');
  }

  // ===== Busca =====
  function norm(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var searchIndex = {};
  function buildSearchIndex() {
    searchIndex = {};
    PRODUCTS.forEach(function (p) {
      var cat = catById(p.cat);
      searchIndex[p.id] = norm([p.name, cat ? cat.name : '', p.tag, p.description].concat(p.specs.map(function (s) { return s[1]; })).join(' '));
    });
  }
  function applySearch(q) {
    var words = norm(q).trim().split(/\s+/).filter(Boolean), any = false;
    $all('#catalog .card').forEach(function (c) {
      if (!words.length) { c.hidden = false; return; }
      var txt = searchIndex[c.getAttribute('data-id')];
      c.hidden = !txt || !words.every(function (w) { return txt.indexOf(w) > -1 || (w.length >= 4 && txt.indexOf(w.slice(0, Math.max(4, w.length - 1))) > -1); });
    });
    $all('.catsec').forEach(function (s) {
      var vis = $all('.card', s).some(function (c) { return !c.hidden; });
      s.hidden = !vis;
      if (vis) any = true;
    });
    $('#emptySearch').hidden = any || !words.length;
    $('#catnav').classList.toggle('is-dim', words.length > 0);
  }
  var searchInput = $('#productSearch');
  searchInput.addEventListener('input', function () { applySearch(searchInput.value); });
  function goSearch(q) {
    searchInput.value = q || '';
    applySearch(searchInput.value);
    $('#produtos').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    setTimeout(function () { searchInput.focus({ preventScroll: true }); }, 450);
  }
  $('#heroSearch').addEventListener('submit', function (e) { e.preventDefault(); goSearch(e.target.elements.q.value); });
  $('#searchBtn').addEventListener('click', function () { goSearch(searchInput.value); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('.hero-chips a, #catnav a, #cats a') && searchInput.value) { searchInput.value = ''; applySearch(''); }
  });

  // ===== Detalhes do produto =====
  var sheetId = null;
  var gal = { pics: [], i: 0 };
  function galleryHtml(p) {
    var pics = photos(p);
    gal = { pics: pics, i: 0, name: p.name };
    if (!pics.length) return '<div class="sheet__media">' + (p.tag ? '<span class="tag">' + esc(p.tag) + '</span>' : '') + art(p.img) + '</div>';
    return '<div class="sheet__media sheet__media--photo gal">' +
      (p.tag ? '<span class="tag">' + esc(p.tag) + '</span>' : '') +
      '<div class="gal__main" id="galMain"><img id="galImg" src="' + esc(pics[0]) + '" alt="' + esc(p.name) + ' — foto 1 de ' + pics.length + '">' +
        (pics.length > 1
          ? '<button class="gal__nav gal__nav--prev" type="button" data-gal="-1" aria-label="Foto anterior"><svg class="ic"><use href="#i-chev-l"/></svg></button>' +
            '<button class="gal__nav gal__nav--next" type="button" data-gal="1" aria-label="Próxima foto"><svg class="ic"><use href="#i-chev-r"/></svg></button>' +
            '<span class="gal__count" id="galCount">1 / ' + pics.length + '</span>'
          : '') +
        '<span class="gal__hint" aria-hidden="true">Passe o mouse para ampliar</span>' +
      '</div>' +
      (pics.length > 1 ? '<div class="gal__thumbs" role="tablist" aria-label="Fotos do produto">' + pics.map(function (u, i) {
        return '<button type="button" class="gal__thumb' + (i ? '' : ' is-on') + '" data-gal-i="' + i + '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(u) + '" alt="" loading="lazy"></button>';
      }).join('') + '</div>' : '') +
    '</div>';
  }
  function galGo(i) {
    if (!gal.pics.length) return;
    gal.i = (i + gal.pics.length) % gal.pics.length;
    var img = $('#galImg'); if (!img) return;
    img.classList.remove('is-in'); void img.offsetWidth;
    img.src = gal.pics[gal.i];
    img.alt = gal.name + ' — foto ' + (gal.i + 1) + ' de ' + gal.pics.length;
    img.classList.add('is-in');
    var c = $('#galCount'); if (c) c.textContent = (gal.i + 1) + ' / ' + gal.pics.length;
    $all('.gal__thumb').forEach(function (t, k) { t.classList.toggle('is-on', k === gal.i); if (k === gal.i && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  }
  function bindGallery() {
    var main = $('#galMain'); if (!main) return;
    $all('[data-gal]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); galGo(gal.i + +b.getAttribute('data-gal')); }); });
    $all('[data-gal-i]').forEach(function (b) { b.addEventListener('click', function () { galGo(+b.getAttribute('data-gal-i')); }); });
    // Zoom ao passar o mouse (computador)
    if (finePointer) {
      main.addEventListener('pointermove', function (e) {
        if (e.target.closest('.gal__nav')) { main.classList.remove('is-zoom'); return; }
        var r = main.getBoundingClientRect();
        $('#galImg').style.transformOrigin = ((e.clientX - r.left) / r.width * 100).toFixed(1) + '% ' + ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%';
        main.classList.add('is-zoom');
      });
      main.addEventListener('pointerleave', function () { main.classList.remove('is-zoom'); });
    }
    // Deslizar com o dedo (celular)
    var x0 = null;
    main.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    main.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) galGo(gal.i + (dx < 0 ? 1 : -1));
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!sheetId || !gal.pics.length) return;
    if (e.key === 'ArrowRight') galGo(gal.i + 1);
    if (e.key === 'ArrowLeft') galGo(gal.i - 1);
  });
  function renderSheetActions() {
    var n = quote[sheetId] || 0;
    $('#sheetActions').innerHTML = n
      ? '<div class="sheet__qty"><span>No orçamento</span><div class="qty qty--lg"><button data-act="dec" aria-label="Diminuir">−</button><span>' + n + '</span><button data-act="inc" aria-label="Aumentar">+</button></div></div>' +
        '<button class="btn btn--red btn--block btn--lg" data-act="open"><svg class="ic"><use href="#i-list"/></svg> Ver meu orçamento</button>'
      : '<button class="btn btn--red btn--block btn--lg" data-act="inc"><svg class="ic"><use href="#i-plus"/></svg> Adicionar ao orçamento</button>';
  }

  function openSheet(id) {
    var p = findProduct(id); if (!p) return;
    var cat = catById(p.cat);
    sheetId = id;
    $('#sheetContent').innerHTML =
      galleryHtml(p) +
      '<div class="sheet__info">' +
        '<span class="card__cat">' + esc(cat ? cat.name : '') + '</span>' +
        '<h3 id="sheetTitle">' + esc(p.name) + '</h3>' +
        (p.description ? '<p class="sheet__desc">' + esc(p.description) + '</p>' : '') +
        (p.specs.length ? '<ul class="specs specs--lg">' + p.specs.map(function (s) { return '<li><span>' + esc(s[0]) + '</span><b>' + esc(s[1]) + '</b></li>'; }).join('') + '</ul>' : '') +
        '<div class="sheet__perks"><span><svg class="ic"><use href="#i-shield"/></svg> Garantia de fábrica</span><span><svg class="ic"><use href="#i-factory"/></svg> Retirada na fábrica</span></div>' +
        '<div class="sheet__actions"><div id="sheetActions"></div>' +
        '<a class="btn btn--outline btn--block js-wpp" href="#" data-msg="' + esc('Olá! Gostaria de um orçamento do produto: ' + p.name + '.') + '"><svg class="ic"><use href="#i-wpp"/></svg> Comprar pelo WhatsApp</a></div>' +
      '</div>';
    bindWpp($('#sheetContent'));
    renderSheetActions();
    bindGallery();
    $('#sheet').classList.add('is-open');
    $('#sheet').setAttribute('aria-hidden', 'false');
    showBackdrop();
    setTimeout(function () { $('#closeSheet').focus({ preventScroll: true }); }, 50);
  }
  function closeSheet() {
    if (!sheetId) return;
    var last = sheetId;
    sheetId = null;
    $('#sheet').classList.remove('is-open');
    $('#sheet').setAttribute('aria-hidden', 'true');
    hideBackdrop();
    var c = $('#catalog .card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(last) : last) + '"]');
    if (c) c.focus({ preventScroll: true });
  }
  $('#closeSheet').addEventListener('click', closeSheet);
  $('#sheetContent').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b || !sheetId) return;
    var act = b.getAttribute('data-act');
    if (act === 'inc') addToQuote(sheetId, b);
    if (act === 'dec') { quote[sheetId]--; if (quote[sheetId] <= 0) delete quote[sheetId]; saveQuote(); updateQuoteUI(); renderProducts(); }
    if (act === 'open') { closeSheet(); openDrawer(); }
  });

  // ===== Lista de orçamento =====
  var STORE_KEY = 'top3-orcamento-v2';
  var quote = {};
  try { quote = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { quote = {}; }

  function pruneQuote() { if (!PRODUCTS.length) return; Object.keys(quote).forEach(function (k) { if (!findProduct(k)) delete quote[k]; }); saveQuote(); }
  function saveQuote() { try { localStorage.setItem(STORE_KEY, JSON.stringify(quote)); } catch (e) { /* sem armazenamento */ } }
  function quoteKeys() { return Object.keys(quote).filter(function (k) { return findProduct(k); }); }
  function quoteCount() { return quoteKeys().reduce(function (n, k) { return n + quote[k]; }, 0); }
  function quoteText() { return quoteKeys().map(function (k) { return '• ' + quote[k] + 'x ' + findProduct(k).name; }).join('\n'); }

  function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  // Item "voa" até o botão do orçamento
  function flyToQuote(from) {
    if (reduceMotion || !from || !from.getBoundingClientRect || !document.body.animate) return;
    var target = $('#openQuote');
    if (!target) return;
    var a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
    var dot = document.createElement('span');
    dot.className = 'fly-dot';
    dot.style.left = (a.left + a.width / 2 - 14) + 'px';
    dot.style.top = (a.top + a.height / 2 - 14) + 'px';
    document.body.appendChild(dot);
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    dot.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 90) + 'px) scale(1.15)', opacity: 1, offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.35)', opacity: 0.2 }
    ], { duration: 720, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = function () { dot.remove(); bump($('#openQuote')); };
  }

  function addToQuote(id, fromEl) {
    if (!findProduct(id)) return;
    quote[id] = (quote[id] || 0) + 1;
    saveQuote();
    updateQuoteUI();
    renderProducts();
    flyToQuote(fromEl);
    if (reduceMotion) bump($('#openQuote'));
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* sem vibração */ } }
    toast('Adicionado ao orçamento ✓');
  }

  function updateQuoteUI() {
    var n = quoteCount(), keys = quoteKeys();
    $('#quoteCount').textContent = n;
    var body = $('#drawerBody');
    if (!keys.length) {
      body.innerHTML = '<div class="drawer__empty"><svg><use href="#i-list"/></svg><p>Sua lista de orçamento está vazia.</p><a href="#produtos" class="btn btn--outline js-close">Ver produtos</a></div>';
    } else {
      body.innerHTML = keys.map(function (k) {
        var p = findProduct(k);
        return '<div class="qitem"><div class="qitem__img">' + media(p) + '</div><div><strong>' + esc(p.name) + '</strong>' +
          '<div class="qty"><button data-act="dec" data-id="' + esc(k) + '" aria-label="Diminuir">−</button><span>' + quote[k] + '</span><button data-act="inc" data-id="' + esc(k) + '" aria-label="Aumentar">+</button></div></div>' +
          '<button class="qitem__rm" data-act="rm" data-id="' + esc(k) + '" aria-label="Remover"><svg class="ic"><use href="#i-x"/></svg></button></div>';
      }).join('') + '<p class="drawer__note"><svg class="ic"><use href="#i-factory"/></svg> Os pedidos são retirados na fábrica. Combinamos o dia e o horário pelo WhatsApp.</p>';
    }
    $('#sendQuote').disabled = !keys.length;
    var fi = $('#formItems');
    if (keys.length) { fi.hidden = false; fi.innerHTML = '<strong>Itens do seu orçamento:</strong><br>' + esc(quoteText()).replace(/\n/g, '<br>'); }
    else fi.hidden = true;
  }

  $('#drawerBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b) {
      var id = b.getAttribute('data-id'), act = b.getAttribute('data-act');
      if (act === 'inc') quote[id]++;
      if (act === 'dec') quote[id]--;
      if (act === 'rm' || quote[id] <= 0) delete quote[id];
      saveQuote(); updateQuoteUI(); renderProducts();
      return;
    }
    if (e.target.closest('.js-close')) closeDrawer();
  });

  var openLayers = 0;
  function showBackdrop() { openLayers++; $('#drawerBackdrop').hidden = false; document.body.style.overflow = 'hidden'; }
  function hideBackdrop() { openLayers = Math.max(0, openLayers - 1); if (!openLayers) { $('#drawerBackdrop').hidden = true; document.body.style.overflow = ''; } }
  function openDrawer() {
    if ($('#drawer').classList.contains('is-open')) return;
    $('#drawer').classList.add('is-open');
    $('#drawer').setAttribute('aria-hidden', 'false');
    showBackdrop();
  }
  function closeDrawer() {
    if (!$('#drawer').classList.contains('is-open')) return;
    $('#drawer').classList.remove('is-open');
    $('#drawer').setAttribute('aria-hidden', 'true');
    hideBackdrop();
  }
  function closeAll() { closeSheet(); closeDrawer(); }
  $('#openQuote').addEventListener('click', openDrawer);
  $('#closeQuote').addEventListener('click', closeDrawer);
  $('#drawerBackdrop').addEventListener('click', closeAll);
  $('#toForm').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
  $('#sendQuote').addEventListener('click', function () {
    if (!quoteCount()) return;
    window.open(wppUrl('Olá! Gostaria de um orçamento dos seguintes itens (retirada na fábrica):\n' + quoteText()), '_blank', 'noopener');
  });

  // ===== Formulário =====
  $('#quoteForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, ok = true;
    ['nome', 'telefone'].forEach(function (n) {
      var el = f.elements[n], valid = el.value.trim().length >= (n === 'telefone' ? 8 : 2);
      el.classList.toggle('is-invalid', !valid);
      if (!valid) ok = false;
    });
    if (!ok) { $('#formNote').textContent = 'Preencha nome e WhatsApp para continuar.'; return; }
    var lines = ['Olá! Gostaria de solicitar um orçamento.', '*Nome:* ' + f.elements.nome.value.trim(), '*WhatsApp:* ' + f.elements.telefone.value.trim()];
    if (f.elements.cidade.value.trim()) lines.push('*Cidade:* ' + f.elements.cidade.value.trim());
    if (f.elements.email.value.trim()) lines.push('*E-mail:* ' + f.elements.email.value.trim());
    lines.push('*Negócio:* ' + f.elements.negocio.value);
    if (f.elements.mensagem.value.trim()) lines.push('*Necessidade:* ' + f.elements.mensagem.value.trim());
    if (quoteCount()) lines.push('*Itens:*\n' + quoteText());
    window.open(wppUrl(lines.join('\n')), '_blank', 'noopener');
    $('#formNote').textContent = 'Abrimos o WhatsApp com seus dados. É só enviar a mensagem!';
  });

  // ===== Cabeçalho / menu =====
  var header = $('.header'), menuBtn = $('#menuBtn'), nav = $('#nav');
  menuBtn.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    menuBtn.setAttribute('aria-expanded', open);
  });
  $all('#nav a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); }); });

  var bar = document.createElement('div');
  bar.className = 'scroll-progress';
  header.appendChild(bar);
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
      header.classList.toggle('is-scrolled', y > 10);
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
      ticking = false;
    });
  }, { passive: true });

  // ===== Contadores, revelação e animações =====
  function animateCount(el) {
    var target = +el.getAttribute('data-count'), suffix = el.getAttribute('data-suffix') || '', start = null;
    var prefix = el.hasAttribute('data-prefix') ? el.getAttribute('data-prefix') : (suffix ? '' : '+');
    el.classList.add('counted');
    if (reduceMotion) { el.textContent = prefix + target.toLocaleString('pt-BR') + suffix; return; }
    function step(t) {
      if (!start) start = t;
      var p = Math.min((t - start) / 1500, 1), v = Math.round(+el.getAttribute('data-count') * (1 - Math.pow(1 - p, 3)));
      el.textContent = prefix + v.toLocaleString('pt-BR') + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      if (en.target.hasAttribute('data-count')) animateCount(en.target);
      io.unobserve(en.target);
    });
  }, { threshold: 0.15 }) : null;

  function observeReveals(root) {
    var list = $all('.section__head, .benefit, .split > div, .faq details, .obra, .stats__grid > div, .anniv, .band__inner, .form, .cat', root || document);
    if (window.matchMedia('(min-width: 921px)').matches) list = list.concat($all('#catalog .card', root || document));
    list.forEach(function (el) { if (!el.classList.contains('is-in')) el.classList.add('reveal'); });
    $all('.reveal:not(.is-in)', root || document).forEach(function (el) {
      var sibs = Array.prototype.filter.call(el.parentNode.children, function (c) { return c.classList.contains('reveal'); });
      var i = sibs.indexOf(el);
      el.style.transitionDelay = i > 0 ? Math.min(i, 6) * 90 + 'ms' : '';
      if (io) io.observe(el); else el.classList.add('is-in');
    });
    $all('[data-count]:not(.counted), .catsec:not(.is-in)', root || document).forEach(function (el) {
      if (io) io.observe(el); else { el.classList.add('is-in'); if (el.hasAttribute('data-count')) animateCount(el); }
    });
  }

  // Cards em 3D seguindo o mouse (computador)
  if (finePointer && !reduceMotion) {
    var tiltEl = null;
    document.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('[data-tilt]');
      if (tiltEl && tiltEl !== el) { tiltEl.style.removeProperty('--rx'); tiltEl.style.removeProperty('--ry'); tiltEl.classList.remove('is-tilting'); }
      tiltEl = el;
      if (!el) return;
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      el.style.setProperty('--rx', ((0.5 - y) * 7).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((x - 0.5) * 9).toFixed(2) + 'deg');
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    }, { passive: true });
    document.addEventListener('pointerleave', function () { if (tiltEl) { tiltEl.classList.remove('is-tilting'); tiltEl = null; } });

    // Luz e profundidade no topo
    var hero = $('.hero');
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      hero.style.setProperty('--hx', (x * 100).toFixed(1) + '%');
      hero.style.setProperty('--hy', (y * 100).toFixed(1) + '%');
      $all('[data-depth]', hero).forEach(function (el) {
        var d = +el.getAttribute('data-depth');
        el.style.translate = ((0.5 - x) * d).toFixed(1) + 'px ' + ((0.5 - y) * d * 0.6).toFixed(1) + 'px';
      });
    });
    hero.addEventListener('pointerleave', function () { $all('[data-depth]', hero).forEach(function (el) { el.style.translate = ''; }); });
  }

  // Efeito de onda ao tocar nos botões
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn, .add, .quote-btn, .hero-search button');
    if (!b || reduceMotion) return;
    var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    var w = document.createElement('span');
    w.className = 'ripple';
    w.style.width = w.style.height = s + 'px';
    w.style.left = (e.clientX - r.left - s / 2) + 'px';
    w.style.top = (e.clientY - r.top - s / 2) + 'px';
    b.appendChild(w);
    setTimeout(function () { w.remove(); }, 650);
  });

  // Flocos de neve no topo
  var frost = $('.hero__frost');
  if (frost && !reduceMotion) {
    var fr = D.rng(77), html = '';
    for (var f = 0; f < 16; f++) {
      var size = 8 + Math.round(fr() * 14);
      html += '<svg style="left:' + Math.round(fr() * 100) + '%;width:' + size + 'px;height:' + size + 'px;animation-duration:' + (14 + Math.round(fr() * 16)) + 's;animation-delay:-' + Math.round(fr() * 20) + 's;opacity:' + (0.12 + fr() * 0.22).toFixed(2) + '"><use href="#i-flake"/></svg>';
    }
    frost.innerHTML = html;
  }

  // ===== Montagem =====
  function renderAll() {
    renderSettings();
    renderCats();
    renderCatalog();
    renderObras();
    pruneQuote();
    updateQuoteUI();
    observeReveals();
    document.documentElement.classList.add('data-ready');
  }

  renderHero();
  renderAll();
  loadData();
  $('#year').textContent = new Date().getFullYear();
})();
