/* Painel administrativo TOP III — produtos, seções, obras e configurações */
(function () {
  'use strict';

  var CFG = window.TOP3_CONFIG || {};
  var D = window.TOP3_DRAW;
  // Cliente Neon: login (Neon Auth) + consultas (Data API, mesma sintaxe .from().select()...)
  var sb = window.NeonJS.createClient({ auth: { url: CFG.authUrl }, dataApi: { url: CFG.dataApiUrl } });
  var auth = sb.auth;

  // Fotos: enviadas para a função "fotos" no Neon, que confere se quem envia é o admin
  function fotos(path, opts) {
    return jwt().then(function (token) {
      opts = opts || {};
      opts.method = 'POST';
      opts.headers = Object.assign({ authorization: 'Bearer ' + token }, opts.headers || {});
      return fetch(CFG.fotosUrl + path, opts);
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Falha no envio da foto (' + r.status + ').'));
        return j;
      });
    });
  }
  function uploadFoto(blob) { return fotos('/upload', { headers: { 'content-type': blob.type }, body: blob }); }
  function removeFoto(path) { if (!path) return Promise.resolve(); return fotos('/delete', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: path }) }).catch(function () {}); }

  var state = { cats: [], products: [], obras: [], settings: {} };

  // ===== Utilidades =====
  function $(s, c) { return (c || document).querySelector(s); }
  function $all(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { return typeof u === 'string' && (/^https:\/\//i.test(u) || /^\/assets\/[\w\-./]+$/.test(u)) ? u : ''; }
  function slugify(t) { return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
  function uuid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2); }
  function catName(id) { var c = state.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
  function catIllus(id) { var c = state.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.illustration : 'v2'; }

  var toastTimer;
  function toast(msg, isError) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.toggle('is-error', !!isError);
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, isError ? 5000 : 2600);
  }
  function errMsg(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/User already registered/i.test(m)) return 'Este e-mail já tem senha. Use "Entrar" ou "Esqueci a senha".';
    if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (/row-level security|permission denied|42501/i.test(m)) return 'Sem permissão para alterar. Entre com o e-mail de administrador.';
    if (/duplicate key/i.test(m)) return 'Já existe um item com esse identificador.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
    return m;
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + (label || 'Salvando…'); }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }

  // ===== Telas =====
  function show(view) {
    ['bootView', 'authView', 'deniedView', 'appView'].forEach(function (id) { $('#' + id).hidden = id !== view; });
  }

  // ===== Login (Neon Auth: e-mail + senha, confirmação por código de 6 dígitos) =====
  // Modos: login | signup | verify (código após cadastro/login) | reset (pedir código) | resetCode (código + nova senha)
  var mode = 'login';
  var pending = { email: '', password: '' };
  function setMode(m) {
    mode = m;
    var titles = { login: 'Entrar no painel', signup: 'Criar sua senha', verify: 'Confirme seu e-mail', reset: 'Recuperar senha', resetCode: 'Criar nova senha' };
    var hints = {
      login: 'Use o e-mail cadastrado como administrador.',
      signup: 'Primeiro acesso: use o e-mail de administrador e escolha uma senha com pelo menos 8 caracteres. Vamos enviar um código para confirmar o e-mail.',
      verify: 'Digite o código de 6 dígitos que enviamos para ' + (pending.email || 'o seu e-mail') + '. Confira também a caixa de spam.',
      reset: 'Informe o e-mail de administrador. Vamos enviar um código para criar uma nova senha.',
      resetCode: 'Digite o código enviado para ' + (pending.email || 'o seu e-mail') + ' e escolha a nova senha.'
    };
    var f = $('#loginForm');
    $('#authTitle').textContent = titles[m];
    $('#authHint').textContent = hints[m];
    $('#emailLabel').hidden = m === 'verify' || m === 'resetCode';
    $('#codeLabel').hidden = !(m === 'verify' || m === 'resetCode');
    $('#passLabel').hidden = m === 'reset' || m === 'verify';
    $('#passText').textContent = m === 'resetCode' ? 'Nova senha' : 'Senha';
    f.password.autocomplete = (m === 'signup' || m === 'resetCode') ? 'new-password' : 'current-password';
    $('#authSubmit').textContent = { login: 'Entrar', signup: 'Criar senha', verify: 'Confirmar', reset: 'Enviar código', resetCode: 'Salvar nova senha' }[m];
    $all('#loginForm [data-mode]').forEach(function (b) {
      var t = b.getAttribute('data-mode');
      b.hidden = m === 'login' ? (t === 'login' || t === 'resend') : (t === 'resend' ? !(m === 'verify' || m === 'resetCode') : t !== 'login');
    });
    if (m === 'verify' || m === 'resetCode') { f.code.value = ''; setTimeout(function () { f.code.focus(); }, 50); }
    msg('', '');
  }
  function msg(text, kind) { var el = $('#authMsg'); el.textContent = text; el.className = 'auth__msg' + (kind ? ' is-' + kind : ''); }

  function authErr(e) {
    var code = String((e && (e.code || (e.error && e.error.code))) || '').toLowerCase();
    var status = e && (e.status || (e.error && e.error.status));
    var m = String((e && (e.message || (e.error && e.error.message))) || e || '');
    if (/email.?not.?verified|verification.?required|verify.?your.?email/i.test(code + ' ' + m) || status === 403) return 'unverified';
    if (/invalid_credentials|invalid.*(email|password)/i.test(code + ' ' + m)) return 'E-mail ou senha incorretos.';
    if (/user_already_exists|already exists/i.test(code + ' ' + m)) return 'Este e-mail já tem senha. Use "Entrar" ou "Esqueci a senha".';
    if (/invalid.?otp|otp.?expired|too.?many/i.test(code + ' ' + m)) return 'Código inválido ou vencido. Peça um novo código.';
    if (/password.*(short|too)/i.test(code + ' ' + m)) return 'A senha precisa ter pelo menos 8 caracteres.';
    return errMsg(e);
  }

  function sendCode(email, type) {
    return auth.emailOtp.sendVerificationOtp({ email: email, type: type });
  }

  $all('#loginForm [data-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-mode');
      if (t === 'resend') {
        sendCode(pending.email, mode === 'resetCode' ? 'forget-password' : 'email-verification')
          .then(function () { msg('Enviamos um novo código.', 'ok'); })
          .catch(function (e) { msg(authErr(e), 'error'); });
        return;
      }
      setMode(t);
    });
  });

  function signInAndEnter(email, password) {
    return auth.signIn.email({ email: email, password: password }).then(function () { return currentSession(); }).then(enter);
  }

  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, email = (mode === 'verify' || mode === 'resetCode') ? pending.email : f.email.value.trim().toLowerCase();
    var pass = f.password.value, code = f.code.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg('Digite um e-mail válido.', 'error'); return; }
    if ((mode === 'login' || mode === 'signup' || mode === 'resetCode') && pass.length < 8) { msg('A senha precisa ter pelo menos 8 caracteres.', 'error'); return; }
    if ((mode === 'verify' || mode === 'resetCode') && !/^\d{6}$/.test(code)) { msg('Digite o código de 6 dígitos.', 'error'); return; }
    var btn = $('#authSubmit');
    busy(btn, true, 'Aguarde…');
    var done = function () { busy(btn, false); };
    var p;
    if (mode === 'login') {
      pending = { email: email, password: pass };
      p = signInAndEnter(email, pass).catch(function (err) {
        if (authErr(err) === 'unverified') { setMode('verify'); msg('Seu e-mail ainda não foi confirmado. Enviamos um código.', 'ok'); return; }
        throw err;
      });
    } else if (mode === 'signup') {
      pending = { email: email, password: pass };
      p = auth.signUp.email({ email: email, password: pass, name: 'Administrador' }).then(function () { setMode('verify'); });
    } else if (mode === 'verify') {
      p = auth.emailOtp.verifyEmail({ email: email, otp: code }).then(function () {
        if (pending.password) return signInAndEnter(email, pending.password);
        setMode('login'); msg('E-mail confirmado! Agora entre com sua senha.', 'ok');
      });
    } else if (mode === 'reset') {
      pending = { email: email, password: '' };
      p = sendCode(email, 'forget-password').then(function () { setMode('resetCode'); });
    } else {
      p = auth.emailOtp.resetPassword({ email: email, otp: code, password: pass }).then(function () {
        pending.password = pass;
        return signInAndEnter(email, pass);
      });
    }
    p.then(done).catch(function (err) {
      done();
      var m = authErr(err);
      msg(m === 'unverified' ? 'Confirme o e-mail com o código enviado.' : m, 'error');
    });
  });

  $all('.js-logout').forEach(function (b) {
    b.addEventListener('click', function () {
      Promise.resolve(auth.signOut()).catch(function () {}).then(function () { setMode('login'); show('authView'); });
    });
  });

  function currentSession() {
    return Promise.resolve(auth.getSession()).then(function (r) {
      var d = r && (r.data !== undefined ? r.data : r);
      return d && d.session ? d : null;
    }).catch(function () { return null; });
  }

  // JWT da sessão (usado pela função de fotos; vale ~15 min e é renovado pela biblioteca)
  function jwt() {
    return currentSession().then(function (d) {
      var t = d && d.session && d.session.token;
      if (!t) throw new Error('Sua sessão expirou. Entre novamente.');
      return t;
    });
  }

  function enter(d) {
    if (!d || !d.session) { setMode('login'); show('authView'); return; }
    $('#userEmail').textContent = (d.user && d.user.email) || '';
    sb.rpc('is_admin').then(function (res) {
      if (res.error) throw res.error;
      if (res.data !== true) { show('deniedView'); return; }
      show('appView');
      loadAll();
    }).catch(function (err) { setMode('login'); show('authView'); msg(errMsg(err), 'error'); });
  }

  currentSession().then(enter);

  // ===== Navegação =====
  var C = window.TOP3_CONTENT;
  var currentView = 'inicio';
  function go(view) {
    currentView = view;
    $all('.nav-item').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-view') === view); });
    $all('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + view); });
    var active = $('.bottom-nav .nav-item.is-active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'center' });
    window.scrollTo(0, 0);
  }
  $all('.nav-item').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-view')); }); });
  document.addEventListener('click', function (e) { var g = e.target.closest('[data-go]'); if (g) go(g.getAttribute('data-go')); });

  // ===== Dados =====
  function byOrder(a, b) { return ((+a.sort || 0) - (+b.sort || 0)) || String(b.created_at || '').localeCompare(String(a.created_at || '')); }
  function loadAll() {
    return Promise.all([
      sb.from('categories').select('*').order('sort').order('name'),
      sb.from('products').select('*').order('sort').order('created_at', { ascending: false }),
      sb.from('obras').select('*').order('sort').order('created_at', { ascending: false }),
      sb.from('settings').select('*').eq('id', 1).maybeSingle()
    ]).then(function (r) {
      r.forEach(function (x) { if (x.error) throw x.error; });
      state.cats = r[0].data || [];
      state.products = r[1].data || [];
      state.obras = r[2].data || [];
      state.settings = (r[3].data && r[3].data.data) || {};
      renderAll();
    }).catch(function (err) { toast(errMsg(err), true); });
  }

  function renderAll() {
    var sel = $('#prodFilter'), cur = sel.value;
    sel.innerHTML = '<option value="">Todas as seções</option>' + state.cats.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
    sel.value = cur;
    $('#navCountProd').textContent = state.products.length || '';
    renderDashboard();
    renderProducts();
    renderCats();
    renderObras();
    renderFaq();
    if (!textosDirty) fillTextos();
    fillAparencia();
    fillConfig();
  }

  // Salva uma parte das configurações (textos, aviso, perguntas…) sem apagar o resto
  function saveSettings(patch, okMsg) {
    var data = Object.assign({}, state.settings, patch);
    return sb.from('settings').upsert({ id: 1, data: data }).then(function (r) {
      if (r.error) throw r.error;
      state.settings = data;
      toast(okMsg || 'Salvo! Já está no site.');
      renderAll();
    });
  }

  // Reordena itens trocando com o vizinho e regravando a ordem (10, 20, 30…)
  function move(table, group, item, dir) {
    var list = group.slice().sort(byOrder);
    var i = list.indexOf(item), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    list.splice(j, 0, list.splice(i, 1)[0]);
    var jobs = [];
    list.forEach(function (x, k) {
      var s = (k + 1) * 10;
      if (+x.sort !== s) { x.sort = s; jobs.push(sb.from(table).update({ sort: s }).eq('id', x.id)); }
    });
    Promise.all(jobs).then(function (rs) {
      rs.forEach(function (r) { if (r.error) throw r.error; });
      loadAll();
    }).catch(function (err) { toast(errMsg(err), true); loadAll(); });
  }

  function arrows(id, first, last) {
    return '<button class="icon-btn icon-btn--sm" data-act="up" data-id="' + esc(id) + '" aria-label="Subir"' + (first ? ' disabled' : '') + '><svg><use href="#a-up"/></svg></button>' +
      '<button class="icon-btn icon-btn--sm" data-act="down" data-id="' + esc(id) + '" aria-label="Descer"' + (last ? ' disabled' : '') + '><svg><use href="#a-down"/></svg></button>';
  }

  // ===== Início =====
  function isPlaceholder(v, bad) { return !v || String(v).trim() === '' || String(v).trim() === bad; }
  function renderDashboard() {
    var P = state.products, s = state.settings;
    var noPhoto = P.filter(function (p) { return !safeUrl(p.image_url); }).length;
    var stats = [
      ['a-box', P.filter(function (p) { return p.active; }).length, 'produtos no site', 'produtos'],
      ['a-img', noPhoto, 'produtos sem foto', 'produtos'],
      ['a-grid', state.cats.length, 'seções na vitrine', 'secoes'],
      ['a-build', state.obras.filter(function (o) { return o.active; }).length, 'obras no site', 'obras'],
      ['a-help', C.list(s, 'faq').length, 'perguntas frequentes', 'faq']
    ];
    $('#dashStats').innerHTML = stats.map(function (x) {
      return '<button class="dstat" data-go="' + x[3] + '"><svg><use href="#' + x[0] + '"/></svg><b>' + x[1] + '</b><span>' + x[2] + '</span></button>';
    }).join('');

    var todo = [
      [P.length > 0, 'Cadastrar o primeiro produto', 'produtos'],
      [P.length > 0 && noPhoto === 0, 'Todos os produtos com foto', 'produtos'],
      [!!s.endereco, 'Endereço da fábrica', 'config'],
      [!isPlaceholder(s.email, 'contato@top3refrigeracao.com.br'), 'E-mail de contato real', 'config'],
      [!isPlaceholder(s.cnpj, '00.000.000/0001-00'), 'CNPJ da empresa', 'config'],
      [!!(s.instagram || s.facebook), 'Instagram ou Facebook', 'config'],
      [state.obras.some(function (o) { return safeUrl(o.image_url); }), 'Foto em pelo menos uma obra', 'obras'],
      [!!(s.seo && s.seo.descricao), 'Descrição para o Google', 'aparencia']
    ];
    var done = todo.filter(function (t) { return t[0]; }).length, pct = Math.round(done / todo.length * 100);
    $('#dashProgress').innerHTML = '<div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div><p><b>' + done + ' de ' + todo.length + '</b> itens prontos. Quanto mais completo, mais confiança o cliente sente.</p>';
    $('#dashTodo').innerHTML = todo.map(function (t) {
      return '<li class="' + (t[0] ? 'is-done' : '') + '"><span class="todo__ic"><svg><use href="#a-check"/></svg></span><span>' + esc(t[1]) + '</span>' +
        (t[0] ? '' : '<button class="link" data-go="' + t[2] + '">Fazer agora</button>') + '</li>';
    }).join('');

    var recent = P.slice().sort(function (a, b) { return String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)); }).slice(0, 5);
    $('#dashRecent').innerHTML = recent.length ? recent.map(function (p) {
      return '<button class="recent__item" data-edit-prod="' + esc(p.id) + '"><span class="recent__thumb">' + thumb(p) + '</span><span><b>' + esc(p.name) + '</b><small>' + esc(catName(p.category_id) || 'Sem seção') + ' · ' + when(p.updated_at || p.created_at) + '</small></span></button>';
    }).join('') : '<p class="muted small">Nenhum produto ainda. Comece pelo botão "Novo produto".</p>';
  }
  function when(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'agora';
    if (diff < 3600) return 'há ' + Math.round(diff / 60) + ' min';
    if (diff < 86400) return 'há ' + Math.round(diff / 3600) + ' h';
    return d.toLocaleDateString('pt-BR');
  }
  $('#dashRecent').addEventListener('click', function (e) {
    var b = e.target.closest('[data-edit-prod]'); if (!b) return;
    var p = state.products.filter(function (x) { return x.id === b.getAttribute('data-edit-prod'); })[0];
    if (p) openProduct(p);
  });

  // ===== Foto (componente usado em produtos, obras e topo) =====
  function photoField(id, url, hint, wide) {
    return '<div class="photo' + (wide ? ' photo--wide' : '') + '" id="' + id + '">' +
      '<div class="photo__preview">' + (safeUrl(url) ? '<img src="' + esc(url) + '" alt="">' : '<svg><use href="#a-img"/></svg>') + '</div>' +
      '<div class="photo__ctrl"><label class="btn btn--outline drop"><svg><use href="#a-img"/></svg> <span>' + (url ? 'Trocar foto' : 'Escolher foto') + '</span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label>' +
      '<button type="button" class="link" data-photo-remove' + (url ? '' : ' hidden') + '>Remover foto</button>' +
      '<small>' + hint + '</small></div></div>';
  }
  function bindPhoto(id, holder) {
    var box = $('#' + id), input = $('input[type=file]', box), prev = $('.photo__preview', box), rm = $('[data-photo-remove]', box);
    holder.file = null; holder.removePhoto = false;
    function setFile(file) {
      if (!file) return;
      holder.file = file; holder.removePhoto = false;
      prev.innerHTML = '<img src="' + URL.createObjectURL(file) + '" alt="">';
      rm.hidden = false;
      if (holder.onChange) holder.onChange();
    }
    input.addEventListener('change', function () { setFile(input.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.remove('is-drag'); }); });
    box.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    rm.addEventListener('click', function () {
      holder.file = null; holder.removePhoto = true; input.value = '';
      prev.innerHTML = '<svg><use href="#a-img"/></svg>'; rm.hidden = true;
      if (holder.onChange) holder.onChange();
    });
  }
  // Envia a foto nova (se houver). Devolve {url, path}, {url:'',path:''} ao remover, ou null se nada mudou.
  function photoChange(holder, maxSide) {
    if (holder.file) {
      return prepareImage(holder.file, maxSide).then(function (blob) {
        if (blob.size > 8 * 1024 * 1024) throw new Error('A foto ficou maior que 8 MB. Use uma foto menor.');
        return uploadFoto(blob);
      });
    }
    return Promise.resolve(holder.removePhoto ? { url: '', path: '' } : null);
  }

  // Reduz a foto antes de enviar (mais rápido para o cliente abrir)
  function prepareImage(file, maxSide) {
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return Promise.reject(new Error('Envie uma foto em JPG, PNG ou WEBP.'));
    if (!window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var max = maxSide || 1600, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) {
        c.toBlob(function (b) {
          if (b && b.type === 'image/webp') return res(b);
          c.toBlob(function (j) { res(j || file); }, 'image/jpeg', 0.86);
        }, 'image/webp', 0.86);
      });
    }).catch(function () { return file; });
  }

  // ===== Produtos =====
  function thumb(p) { var u = safeUrl(p.image_url); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : D.draw(catIllus(p.category_id)); }

  function renderProducts() {
    var q = $('#prodSearch').value.trim().toLowerCase(), f = $('#prodFilter').value, st = $('#prodStatus').value;
    var all = state.products.slice().sort(function (a, b) {
      var ca = state.cats.findIndex(function (c) { return c.id === a.category_id; }), cb = state.cats.findIndex(function (c) { return c.id === b.category_id; });
      return ((ca < 0 ? 999 : ca) - (cb < 0 ? 999 : cb)) || byOrder(a, b);
    });
    $('#prodStats').innerHTML =
      '<span class="stat"><b>' + all.length + '</b>produtos</span>' +
      '<span class="stat"><b>' + all.filter(function (p) { return p.active; }).length + '</b>visíveis no site</span>' +
      '<span class="stat"><b>' + all.filter(function (p) { return !safeUrl(p.image_url); }).length + '</b>sem foto</span>';
    var list = all.filter(function (p) {
      if (f && p.category_id !== f) return false;
      if (q && (p.name + ' ' + p.tag).toLowerCase().indexOf(q) < 0) return false;
      if (st === 'on' && !p.active) return false;
      if (st === 'off' && p.active) return false;
      if (st === 'nophoto' && safeUrl(p.image_url)) return false;
      return true;
    });
    if (!all.length) {
      $('#prodList').innerHTML = '<div class="empty"><svg><use href="#a-box"/></svg><h3>Nenhum produto cadastrado</h3><p>Cadastre o primeiro produto com foto. Ele aparece no site na hora.</p><button class="btn btn--red" data-new="produto"><svg><use href="#a-plus"/></svg> Cadastrar produto</button></div>';
      return;
    }
    if (!list.length) { $('#prodList').innerHTML = '<div class="empty"><p>Nenhum produto encontrado com esse filtro.</p></div>'; return; }
    var lastCat = null;
    $('#prodList').innerHTML = list.map(function (p) {
      var group = all.filter(function (x) { return x.category_id === p.category_id; });
      var gi = group.indexOf(p);
      var head = '';
      if (!f && p.category_id !== lastCat) { lastCat = p.category_id; head = '<div class="list__group">' + esc(catName(p.category_id) || 'Sem seção') + '</div>'; }
      return head + '<div class="row' + (p.active ? '' : ' is-off') + '">' +
        '<div class="row__thumb">' + thumb(p) + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(p.name) + '</div><div class="row__meta">' +
          (f ? '' : '<span class="pill">' + esc(catName(p.category_id) || 'Sem seção') + '</span>') +
          (p.tag ? '<span class="pill pill--red">' + esc(p.tag) + '</span>' : '') +
          (p.active ? '<span class="pill pill--ok">No site</span>' : '<span class="pill pill--off">Oculto</span>') +
          (safeUrl(p.image_url) ? '' : '<span class="pill pill--off">Sem foto</span>') +
        '</div></div>' +
        '<div class="row__actions">' +
          '<span class="row__order">' + arrows(p.id, gi === 0, gi === group.length - 1) + '</span>' +
          '<button class="icon-btn" data-act="toggle" data-id="' + esc(p.id) + '" title="' + (p.active ? 'Ocultar do site' : 'Mostrar no site') + '" aria-label="' + (p.active ? 'Ocultar do site' : 'Mostrar no site') + '"><svg><use href="#' + (p.active ? 'a-eye' : 'a-eyeoff') + '"/></svg></button>' +
          '<button class="icon-btn" data-act="dup" data-id="' + esc(p.id) + '" title="Duplicar" aria-label="Duplicar"><svg><use href="#a-copy"/></svg></button>' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(p.id) + '" title="Editar" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(p.id) + '" title="Excluir" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  ['#prodSearch', '#prodFilter', '#prodStatus'].forEach(function (s) { $(s).addEventListener(s === '#prodSearch' ? 'input' : 'change', renderProducts); });

  $('#prodList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var p = state.products.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!p) return;
    var act = b.getAttribute('data-act');
    if (act === 'edit') openProduct(p);
    if (act === 'up' || act === 'down') move('products', state.products.filter(function (x) { return x.category_id === p.category_id; }), p, act === 'up' ? -1 : 1);
    if (act === 'dup') {
      var copy = { name: (p.name + ' (cópia)').slice(0, 120), category_id: p.category_id, tag: p.tag, description: p.description, specs: p.specs, image_url: '', image_path: '', gallery: [], active: false, sort: (+p.sort || 0) + 1 };
      sb.from('products').insert(copy).then(function (r) {
        if (r.error) throw r.error;
        toast('Cópia criada (oculta). Coloque a foto e mostre no site quando estiver pronta.');
        loadAll();
      }).catch(function (err) { toast(errMsg(err), true); });
    }
    if (act === 'toggle') {
      sb.from('products').update({ active: !p.active }).eq('id', p.id).then(function (r) {
        if (r.error) throw r.error;
        toast(p.active ? 'Produto ocultado do site.' : 'Produto visível no site.');
        loadAll();
      }).catch(function (err) { toast(errMsg(err), true); });
    }
    if (act === 'del') {
      if (!confirm('Excluir "' + p.name + '"? Essa ação não pode ser desfeita.')) return;
      sb.from('products').delete().eq('id', p.id).then(function (r) {
        if (r.error) throw r.error;
        removeFoto(p.image_path);
        toast('Produto excluído.');
        loadAll();
      }).catch(function (err) { toast(errMsg(err), true); });
    }
  });

  function specRow(k, v) {
    return '<div class="spec-row"><input placeholder="Ex.: Capacidade" value="' + esc(k || '') + '" aria-label="Característica"><input placeholder="Ex.: 500 litros" value="' + esc(v || '') + '" aria-label="Valor"><button type="button" class="icon-btn icon-btn--danger" data-spec-del aria-label="Remover linha"><svg><use href="#a-trash"/></svg></button></div>';
  }

  var editing = null;
  function openProduct(p) {
    var isNew = !p;
    p = p || { name: '', category_id: ($('#prodFilter').value || (state.cats[0] || {}).id || ''), tag: '', description: '', specs: [], image_url: '', image_path: '', active: true, sort: 0 };
    editing = { type: 'produto', item: p };
    var specs = Array.isArray(p.specs) && p.specs.length ? p.specs : [['', '']];
    var tags = ['Mais vendido', 'Lançamento', 'Pronta retirada', 'Promoção', 'Sob encomenda', 'Inox'];
    openModal(isNew ? 'Novo produto' : 'Editar produto',
      '<div class="span-2">' + photoField('prodPhoto', p.image_url, 'JPG, PNG ou WEBP. Fundo claro e produto centralizado ficam melhores. Você pode arrastar a foto para cá.') + '</div>' +
      '<label class="span-2">Nome do produto*<input name="name" required maxlength="120" value="' + esc(p.name) + '" placeholder="Ex.: Freezer Horizontal 500L"></label>' +
      '<label>Seção*<select name="category_id" required>' + state.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.category_id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Etiqueta (opcional)<input name="tag" maxlength="24" value="' + esc(p.tag) + '" placeholder="Ex.: Mais vendido" list="tagSugestoes"><datalist id="tagSugestoes">' + tags.map(function (t) { return '<option value="' + t + '">'; }).join('') + '</datalist></label>' +
      '<label class="span-2">Descrição (opcional)<textarea name="description" maxlength="600" placeholder="Detalhes que ajudam o cliente a escolher">' + esc(p.description) + '</textarea></label>' +
      '<div class="span-2"><span class="field-label">Especificações (aparecem nos detalhes do produto; as 2 primeiras aparecem no cartão)</span><div class="specs-editor" id="specsEditor">' +
        specs.map(function (s) { return specRow(s[0], s[1]); }).join('') +
      '</div><button type="button" class="link" id="specAdd">+ Adicionar linha</button></div>' +
      '<div class="span-2"><span class="field-label">Mais fotos (galeria nos detalhes do produto, até 12)</span><div class="gal-edit" id="galEdit"></div>' +
        '<label class="btn btn--outline drop gal-edit__add"><svg><use href="#a-plus"/></svg> Adicionar fotos<input type="file" id="galInput" multiple accept="image/jpeg,image/png,image/webp,image/avif"></label>' +
        '<small class="muted">Use as setas para mudar a ordem. A primeira foto (acima) é a principal do cartão.</small></div>' +
      '<label class="check span-2"><input type="checkbox" name="active"' + (p.active ? ' checked' : '') + '> Mostrar no site</label>'
    );
    bindPhoto('prodPhoto', editing);
    editing.gallery = (Array.isArray(p.gallery) ? p.gallery : []).map(function (g) { return typeof g === 'string' ? { url: g, path: '' } : { url: g && g.url, path: (g && g.path) || '' }; }).filter(function (g) { return safeUrl(g.url); });
    editing.removed = [];
    renderGalEdit();
    $('#galInput').addEventListener('change', function () {
      var files = Array.prototype.slice.call(this.files || []);
      var room = 12 - editing.gallery.length;
      if (files.length > room) toast('A galeria aceita até 12 fotos. Algumas foram ignoradas.', true);
      files.slice(0, Math.max(0, room)).forEach(function (f) { editing.gallery.push({ file: f, preview: URL.createObjectURL(f) }); });
      this.value = '';
      renderGalEdit();
    });
    $('#galEdit').addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      var i = +b.getAttribute('data-i'), act = b.getAttribute('data-g'), g = editing.gallery;
      if (act === 'rm') { var gone = g.splice(i, 1)[0]; if (gone && gone.path) editing.removed.push(gone.path); }
      if (act === 'left' && i > 0) g.splice(i - 1, 0, g.splice(i, 1)[0]);
      if (act === 'right' && i < g.length - 1) g.splice(i + 1, 0, g.splice(i, 1)[0]);
      renderGalEdit();
    });
    $('#specAdd').addEventListener('click', function () { $('#specsEditor').insertAdjacentHTML('beforeend', specRow('', '')); });
    $('#specsEditor').addEventListener('click', function (e) { var d = e.target.closest('[data-spec-del]'); if (d) d.parentNode.remove(); });
  }

  function renderGalEdit() {
    var g = editing.gallery;
    $('#galEdit').innerHTML = g.length ? g.map(function (x, i) {
      var src = x.preview || x.url;
      return '<div class="gal-edit__item' + (x.file ? ' is-new' : '') + '"><img src="' + esc(src) + '" alt="">' +
        (x.file ? '<span class="gal-edit__new">nova</span>' : '') +
        '<div class="gal-edit__bar"><button type="button" data-g="left" data-i="' + i + '" aria-label="Mover para a esquerda"' + (i ? '' : ' disabled') + '><svg><use href="#a-up"/></svg></button>' +
        '<button type="button" data-g="right" data-i="' + i + '" aria-label="Mover para a direita"' + (i < g.length - 1 ? '' : ' disabled') + '><svg><use href="#a-down"/></svg></button>' +
        '<button type="button" data-g="rm" data-i="' + i + '" aria-label="Remover foto"><svg><use href="#a-trash"/></svg></button></div></div>';
    }).join('') : '<p class="muted small">Nenhuma foto extra ainda.</p>';
  }

  // Envia as fotos novas da galeria (uma por vez) e devolve a lista final [{url, path}]
  function uploadGallery(list, onStep) {
    var out = [], uploaded = [];
    return list.reduce(function (chain, x, i) {
      return chain.then(function () {
        if (!x.file) { out.push({ url: x.url, path: x.path || '' }); return; }
        if (onStep) onStep(i + 1, list.length);
        return prepareImage(x.file).then(uploadFoto).then(function (up) { out.push({ url: up.url, path: up.path }); uploaded.push(up.path); });
      });
    }, Promise.resolve()).then(function () { return out; }).catch(function (err) { uploaded.forEach(removeFoto); throw err; });
  }

  function saveProduct(form, btn) {
    var p = editing.item, f = form.elements, holder = editing;
    var name = f.name.value.trim();
    if (!name) { f.name.classList.add('is-invalid'); f.name.focus(); return; }
    var specs = $all('.spec-row', form).map(function (r) { var i = $all('input', r); return [i[0].value.trim(), i[1].value.trim()]; }).filter(function (s) { return s[0] && s[1]; });
    var row = { name: name, category_id: f.category_id.value || null, tag: f.tag.value.trim(), description: f.description.value.trim(), specs: specs, active: f.active.checked };
    if (!p.id) {
      var same = state.products.filter(function (x) { return x.category_id === row.category_id; });
      row.sort = same.length ? Math.max.apply(null, same.map(function (x) { return +x.sort || 0; })) + 10 : 10;
    }
    var oldPath = p.image_path || '';
    var hasNewGal = (holder.gallery || []).some(function (x) { return x.file; });
    busy(btn, true, holder.file || hasNewGal ? 'Enviando fotos…' : 'Salvando…');
    photoChange(holder).then(function (up) {
      if (up) { row.image_url = up.url; row.image_path = up.path; }
      return uploadGallery(holder.gallery || [], function (n, t) { btn.innerHTML = '<span class="spinner"></span> Enviando foto ' + n + ' de ' + t + '…'; }).then(function (gal) { row.gallery = gal; return up; });
    }).then(function (up) {
      var q = p.id ? sb.from('products').update(row).eq('id', p.id) : sb.from('products').insert(row);
      return q.then(function (r) {
        if (r.error) { if (up && up.path) removeFoto(up.path); throw r.error; }
        if (oldPath && up) removeFoto(oldPath);
        (holder.removed || []).forEach(removeFoto);
      });
    }).then(function () {
      busy(btn, false); closeModal(); toast('Produto salvo! Já está no site.'); loadAll();
    }).catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Seções =====
  function renderCats() {
    if (!state.cats.length) { $('#catList').innerHTML = '<div class="empty"><h3>Nenhuma seção</h3><p>Crie as linhas de produto que aparecem no site.</p></div>'; return; }
    var list = state.cats.slice().sort(byOrder);
    $('#catList').innerHTML = list.map(function (c, i) {
      var n = state.products.filter(function (p) { return p.category_id === c.id; }).length;
      return '<div class="row"><div class="row__thumb">' + D.draw(c.illustration) + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(c.name) + '</div><div class="row__meta"><span class="pill">' + n + (n === 1 ? ' produto' : ' produtos') + '</span>' + (c.description ? '<span class="row__desc">' + esc(c.description) + '</span>' : '') + '</div></div>' +
        '<div class="row__actions">' +
          '<span class="row__order">' + arrows(c.id, i === 0, i === list.length - 1) + '</span>' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(c.id) + '" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(c.id) + '" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  $('#catList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var c = state.cats.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!c) return;
    var act = b.getAttribute('data-act');
    if (act === 'edit') return openCat(c);
    if (act === 'up' || act === 'down') return move('categories', state.cats, c, act === 'up' ? -1 : 1);
    var n = state.products.filter(function (p) { return p.category_id === c.id; }).length;
    if (!confirm('Excluir a seção "' + c.name + '"?' + (n ? '\n\n' + n + ' produto(s) desta seção vão sumir do site até você escolher outra seção para eles.' : ''))) return;
    sb.from('categories').delete().eq('id', c.id).then(function (r) { if (r.error) throw r.error; toast('Seção excluída.'); loadAll(); })
      .catch(function (err) { toast(errMsg(err), true); });
  });

  function openCat(c) {
    var isNew = !c;
    c = c || { id: '', name: '', description: '', illustration: 'v2', sort: (state.cats.length + 1) * 10 };
    editing = { type: 'secao', item: c, isNew: isNew, illustration: c.illustration };
    openModal(isNew ? 'Nova seção' : 'Editar seção',
      '<label class="span-2">Nome da seção*<input name="name" required maxlength="60" value="' + esc(c.name) + '" placeholder="Ex.: Freezers"></label>' +
      '<label class="span-2">Descrição<textarea name="description" maxlength="200" placeholder="Uma frase sobre a linha de produtos">' + esc(c.description) + '</textarea></label>' +
      '<div class="span-2"><span class="field-label">Ilustração da seção (aparece nos atalhos e quando o produto ainda não tem foto)</span><div class="illus" id="illusPick">' +
        Object.keys(D.LABELS).map(function (k) { return '<button type="button" data-k="' + k + '" class="' + (k === c.illustration ? 'is-on' : '') + '">' + D.draw(k) + '<span>' + esc(D.LABELS[k]) + '</span></button>'; }).join('') +
      '</div></div>'
    );
    $('#illusPick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      editing.illustration = b.getAttribute('data-k');
      $all('#illusPick button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
    });
  }

  function saveCat(form, btn) {
    var f = form.elements, name = f.name.value.trim();
    if (!name) { f.name.classList.add('is-invalid'); f.name.focus(); return; }
    var row = { name: name, description: f.description.value.trim(), illustration: editing.illustration || 'v2' };
    busy(btn, true);
    var q;
    if (editing.isNew) {
      var base = slugify(name) || 'secao', id = base, i = 2;
      while (state.cats.some(function (c) { return c.id === id; })) id = base + '-' + (i++);
      row.id = id;
      row.sort = state.cats.length ? Math.max.apply(null, state.cats.map(function (x) { return +x.sort || 0; })) + 10 : 10;
      q = sb.from('categories').insert(row);
    } else {
      q = sb.from('categories').update(row).eq('id', editing.item.id);
    }
    q.then(function (r) { if (r.error) throw r.error; busy(btn, false); closeModal(); toast('Seção salva! Já está no site.'); loadAll(); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Obras =====
  var STATUS = { inicio: 'Início de obra', andamento: 'Em andamento', final: 'Fase final', concluida: 'Concluída' };
  function renderObras() {
    if (!state.obras.length) { $('#obraList').innerHTML = '<div class="empty"><svg><use href="#a-build"/></svg><h3>Nenhuma obra cadastrada</h3><p>Mostre no site os projetos que estão em andamento.</p><button class="btn btn--red" data-new="obra"><svg><use href="#a-plus"/></svg> Cadastrar obra</button></div>'; return; }
    var list = state.obras.slice().sort(byOrder);
    $('#obraList').innerHTML = list.map(function (o, i) {
      var u = safeUrl(o.image_url);
      return '<div class="row' + (o.active ? '' : ' is-off') + '"><div class="row__thumb">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<svg><use href="#a-build"/></svg>') + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(o.title) + '</div><div class="row__meta">' +
          (o.city ? '<span class="pill">' + esc(o.city) + '</span>' : '') +
          '<span class="pill pill--red">' + esc(STATUS[o.status] || o.status) + (o.progress ? ' · ' + o.progress + '%' : '') + '</span>' +
          (o.active ? '<span class="pill pill--ok">No site</span>' : '<span class="pill pill--off">Oculta</span>') +
          (u ? '' : '<span class="pill pill--off">Sem foto</span>') +
        '</div></div>' +
        '<div class="row__actions">' +
          '<span class="row__order">' + arrows(o.id, i === 0, i === list.length - 1) + '</span>' +
          '<button class="icon-btn" data-act="toggle" data-id="' + esc(o.id) + '" aria-label="' + (o.active ? 'Ocultar do site' : 'Mostrar no site') + '"><svg><use href="#' + (o.active ? 'a-eye' : 'a-eyeoff') + '"/></svg></button>' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(o.id) + '" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(o.id) + '" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  $('#obraList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var o = state.obras.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!o) return;
    var act = b.getAttribute('data-act');
    if (act === 'edit') return openObra(o);
    if (act === 'up' || act === 'down') return move('obras', state.obras, o, act === 'up' ? -1 : 1);
    if (act === 'toggle') {
      return sb.from('obras').update({ active: !o.active }).eq('id', o.id).then(function (r) { if (r.error) throw r.error; toast(o.active ? 'Obra ocultada do site.' : 'Obra visível no site.'); loadAll(); })
        .catch(function (err) { toast(errMsg(err), true); });
    }
    if (!confirm('Excluir a obra "' + o.title + '"?')) return;
    sb.from('obras').delete().eq('id', o.id).then(function (r) { if (r.error) throw r.error; removeFoto(o.image_path); toast('Obra excluída.'); loadAll(); })
      .catch(function (err) { toast(errMsg(err), true); });
  });

  function openObra(o) {
    var isNew = !o;
    o = o || { title: '', city: '', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '', active: true, image_url: '', image_path: '' };
    editing = { type: 'obra', item: o, isNew: isNew };
    openModal(isNew ? 'Nova obra' : 'Editar obra',
      '<div class="span-2">' + photoField('obraPhoto', o.image_url, 'Foto da obra (opcional). Fotos na horizontal ficam melhores.', true) + '</div>' +
      '<label class="span-2">Nome da obra / cliente*<input name="title" required maxlength="80" value="' + esc(o.title) + '" placeholder="Ex.: Supermercado de bairro"></label>' +
      '<label>Cidade/UF<input name="city" maxlength="60" value="' + esc(o.city) + '" placeholder="Ex.: Itanhaém/SP"></label>' +
      '<label>Situação<select name="status">' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (k === o.status ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') + '</select></label>' +
      '<label class="span-2">Descrição<textarea name="description" maxlength="240">' + esc(o.description) + '</textarea></label>' +
      '<label class="span-2">O que está sendo instalado (separe por vírgula)<input name="scope" maxlength="200" value="' + esc((o.scope || []).join(', ')) + '" placeholder="Câmara fria, Gôndolas, Checkouts"></label>' +
      '<label>Andamento: <b id="progOut">' + (+o.progress || 0) + '%</b><input name="progress" type="range" min="0" max="100" step="5" value="' + (+o.progress || 0) + '"><small>Deixe em 0% para não mostrar a barra.</small></label>' +
      '<label>Previsão de conclusão<input name="conclusion" maxlength="20" value="' + esc(o.conclusion) + '" placeholder="Ex.: mar/2027"></label>' +
      '<label class="check span-2"><input type="checkbox" name="active"' + (o.active ? ' checked' : '') + '> Mostrar no site</label>'
    );
    bindPhoto('obraPhoto', editing);
    var r = $('[name="progress"]', $('#modalForm'));
    r.addEventListener('input', function () { $('#progOut').textContent = r.value + '%'; });
  }

  function saveObra(form, btn) {
    var f = form.elements, title = f.title.value.trim();
    if (!title) { f.title.classList.add('is-invalid'); f.title.focus(); return; }
    var o = editing.item, holder = editing, oldPath = o.image_path || '';
    var row = {
      title: title, city: f.city.value.trim(), status: f.status.value, description: f.description.value.trim(),
      scope: f.scope.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8),
      progress: Math.max(0, Math.min(100, parseInt(f.progress.value, 10) || 0)), conclusion: f.conclusion.value.trim(),
      active: f.active.checked
    };
    if (!o.id) row.sort = state.obras.length ? Math.max.apply(null, state.obras.map(function (x) { return +x.sort || 0; })) + 10 : 10;
    busy(btn, true, holder.file ? 'Enviando foto…' : 'Salvando…');
    photoChange(holder).then(function (up) {
      if (up) { row.image_url = up.url; row.image_path = up.path; }
      return (o.id ? sb.from('obras').update(row).eq('id', o.id) : sb.from('obras').insert(row)).then(function (r) {
        if (r.error) { if (up && up.path) removeFoto(up.path); throw r.error; }
        if (oldPath && up) removeFoto(oldPath);
      });
    }).then(function () { busy(btn, false); closeModal(); toast('Obra salva! Já está no site.'); loadAll(); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Textos =====
  var textosDirty = false;
  var LIST_FIELDS = [
    { key: 'segmentos', label: 'Segmentos da faixa em movimento', hint: 'Um por linha.' },
    { key: 'assist_itens', label: 'Itens da assistência técnica', hint: 'Um por linha (aparecem com um "✓").' },
    { key: 'orc_itens', label: 'Itens do bloco de orçamento', hint: 'Um por linha (aparecem com um "✓").' }
  ];
  function fillTextos() {
    var s = state.settings, tx = s.textos || {}, groups = [];
    C.TEXTS.forEach(function (t) { if (groups.indexOf(t.g) < 0) groups.push(t.g); });
    var html = groups.map(function (g, gi) {
      var fields = C.TEXTS.filter(function (t) { return t.g === g; }).map(function (t) {
        var v = tx[t.key] != null && String(tx[t.key]).trim() !== '' ? tx[t.key] : t.def;
        var changed = tx[t.key] != null && String(tx[t.key]).trim() !== '' && tx[t.key] !== t.def;
        return '<label class="' + (t.multi ? 'span-2' : '') + '"><span class="field-label">' + esc(t.label) + (changed ? ' <em class="badge">alterado</em>' : '') + '</span>' +
          (t.multi ? '<textarea name="t_' + t.key + '" rows="3" data-def="' + esc(t.def) + '">' + esc(v) + '</textarea>' : '<input name="t_' + t.key + '" value="' + esc(v) + '" data-def="' + esc(t.def) + '">') + '</label>';
      }).join('');
      return '<details class="panel acc"' + (gi === 0 ? ' open' : '') + '><summary>' + esc(g) + '</summary><div class="form-grid">' + fields + '</div></details>';
    }).join('');
    var ben = C.list(s, 'beneficios');
    html += '<details class="panel acc"><summary>Faixa de vantagens (4 itens)</summary><div class="form-grid">' +
      [0, 1, 2, 3].map(function (i) {
        var b = ben[i] || { titulo: '', texto: '' };
        return '<label>Vantagem ' + (i + 1) + ': título<input name="b_t' + i + '" maxlength="40" value="' + esc(b.titulo) + '"></label><label>Vantagem ' + (i + 1) + ': texto<input name="b_x' + i + '" maxlength="70" value="' + esc(b.texto) + '"></label>';
      }).join('') + '</div></details>';
    html += '<details class="panel acc"><summary>Listas</summary><div class="form-grid">' +
      LIST_FIELDS.map(function (l) {
        return '<label class="span-2"><span class="field-label">' + esc(l.label) + '</span><textarea name="l_' + l.key + '" rows="5">' + esc(C.list(s, l.key).join('\n')) + '</textarea><small>' + esc(l.hint) + '</small></label>';
      }).join('') + '</div></details>';
    $('#textosForm').innerHTML = html;
    textosDirty = false; $('#textosBar').hidden = true;
  }
  $('#textosForm').addEventListener('input', function () { textosDirty = true; $('#textosBar').hidden = false; });
  $('#textosReset').addEventListener('click', function () { fillTextos(); });
  $('#textosForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements, textos = {};
    C.TEXTS.forEach(function (t) {
      var v = (f['t_' + t.key].value || '').trim();
      if (v && v !== t.def) textos[t.key] = v.slice(0, 600);
    });
    var listas = Object.assign({}, state.settings.listas || {});
    var ben = [0, 1, 2, 3].map(function (i) { return { titulo: f['b_t' + i].value.trim(), texto: f['b_x' + i].value.trim() }; });
    if (ben.every(function (b) { return b.titulo; })) listas.beneficios = ben; else { toast('Preencha o título das 4 vantagens.', true); return; }
    LIST_FIELDS.forEach(function (l) {
      var items = f['l_' + l.key].value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 20);
      if (items.length) listas[l.key] = items; else delete listas[l.key];
    });
    var btn = $('#textosBar .btn--red');
    busy(btn, true);
    saveSettings({ textos: textos, listas: listas }, 'Textos salvos! Já estão no site.')
      .then(function () { busy(btn, false); textosDirty = false; fillTextos(); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  });

  // ===== Perguntas frequentes =====
  function faqList() { return C.list(state.settings, 'faq').map(function (f) { return { q: f.q, a: f.a }; }); }
  function saveFaq(list, msg) {
    var listas = Object.assign({}, state.settings.listas || {}, { faq: list });
    return saveSettings({ listas: listas }, msg);
  }
  function renderFaq() {
    var list = faqList();
    if (!list.length) { $('#faqList').innerHTML = '<div class="empty"><svg><use href="#a-help"/></svg><h3>Nenhuma pergunta</h3><p>Responda as dúvidas mais comuns dos clientes.</p></div>'; return; }
    $('#faqList').innerHTML = list.map(function (f, i) {
      return '<div class="row row--faq"><div class="row__num">' + (i + 1) + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(f.q) + '</div><div class="row__desc">' + esc(C.fill(f.a, state.settings)) + '</div></div>' +
        '<div class="row__actions"><span class="row__order">' + arrows(String(i), i === 0, i === list.length - 1) + '</span>' +
          '<button class="icon-btn" data-act="edit" data-id="' + i + '" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + i + '" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button></div></div>';
    }).join('');
  }
  $('#faqList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var i = +b.getAttribute('data-id'), act = b.getAttribute('data-act'), list = faqList();
    if (act === 'edit') return openFaq(i);
    if (act === 'up' || act === 'down') {
      var j = i + (act === 'up' ? -1 : 1);
      list.splice(j, 0, list.splice(i, 1)[0]);
      return saveFaq(list, 'Ordem atualizada.').catch(function (err) { toast(errMsg(err), true); });
    }
    if (!confirm('Excluir a pergunta "' + list[i].q + '"?')) return;
    list.splice(i, 1);
    saveFaq(list, 'Pergunta excluída.').catch(function (err) { toast(errMsg(err), true); });
  });
  function openFaq(i) {
    var f = i == null ? { q: '', a: '' } : faqList()[i];
    editing = { type: 'faq', index: i };
    openModal(i == null ? 'Nova pergunta' : 'Editar pergunta',
      '<label class="span-2">Pergunta*<input name="q" required maxlength="140" value="' + esc(f.q) + '" placeholder="Ex.: Vocês parcelam no cartão?"></label>' +
      '<label class="span-2">Resposta*<textarea name="a" required maxlength="800" rows="5" placeholder="Escreva a resposta como se estivesse falando com o cliente.">' + esc(f.a) + '</textarea><small>Pode usar {endereco}, {anos}, {telefone} e {horario}.</small></label>');
  }
  function saveFaqItem(form, btn) {
    var q = form.elements.q.value.trim(), a = form.elements.a.value.trim();
    if (!q) { form.elements.q.classList.add('is-invalid'); return; }
    if (!a) { form.elements.a.classList.add('is-invalid'); return; }
    var list = faqList();
    if (editing.index == null) list.push({ q: q, a: a }); else list[editing.index] = { q: q, a: a };
    busy(btn, true);
    saveFaq(list, 'Pergunta salva! Já está no site.').then(function () { busy(btn, false); closeModal(); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Aparência =====
  var heroHolder = {};
  function fillAparencia() {
    var f = $('#aparenciaForm').elements, s = state.settings, av = s.aviso || {}, seo = s.seo || {};
    f.aviso_ativo.checked = !!av.ativo;
    f.aviso_texto.value = av.texto || '';
    f.aviso_estilo.value = av.estilo || 'vermelho';
    var link = String(av.link || '');
    f.aviso_tipo.value = !av.link_texto ? '' : link === 'whatsapp' ? 'whatsapp' : link.charAt(0) === '#' ? 'secao' : link ? 'url' : '';
    f.aviso_link_texto.value = av.link_texto || '';
    if (link.charAt(0) === '#') f.aviso_secao.value = link;
    f.aviso_url.value = /^https:/.test(link) ? link : '';
    var vis = s.secoes || {};
    $('#secoesToggles').innerHTML = C.SECTIONS.map(function (sec) {
      return '<label class="toggle"><input type="checkbox" name="sec_' + sec.key + '"' + (vis[sec.key] !== false ? ' checked' : '') + '><span class="toggle__ui" aria-hidden="true"></span><span>' + esc(sec.label) + '</span></label>';
    }).join('');
    var hero = s.hero_imagem || {};
    $('#heroPhotoField').innerHTML = photoField('heroPhoto', hero.url, 'JPG, PNG ou WEBP, de preferência na horizontal. Remova a foto para voltar às geladeiras ilustradas.', true);
    heroHolder = { onChange: function () {} };
    bindPhoto('heroPhoto', heroHolder);
    f.seo_titulo.value = seo.titulo || '';
    f.seo_descricao.value = seo.descricao || '';
    updateAparenciaPreview();
  }
  function updateAparenciaPreview() {
    var f = $('#aparenciaForm').elements, tipo = f.aviso_tipo.value;
    $all('[data-aviso]').forEach(function (el) {
      var k = el.getAttribute('data-aviso');
      el.hidden = k === 'texto' ? !tipo : k !== tipo;
    });
    var pv = $('#avisoPreview');
    pv.className = 'announce-preview announce-preview--' + f.aviso_estilo.value + (f.aviso_ativo.checked ? '' : ' is-off');
    pv.textContent = C.fill(f.aviso_texto.value || 'Escreva o texto do aviso', state.settings);
    if (tipo && f.aviso_link_texto.value) { var u = document.createElement('u'); u.textContent = ' ' + f.aviso_link_texto.value; pv.appendChild(u); }
    var t = f.seo_titulo.value.trim() || 'TOP III Refrigeração e Equipamentos';
    var d = f.seo_descricao.value.trim() || 'Descrição que aparece abaixo do título nos resultados do Google.';
    $('#serpTitle').textContent = t; $('#serpDesc').textContent = d;
    $all('.counter').forEach(function (c) { var el = f[c.getAttribute('data-for')]; c.textContent = el.value.length + '/' + el.maxLength; });
  }
  $('#aparenciaForm').addEventListener('input', updateAparenciaPreview);
  $('#aparenciaForm').addEventListener('change', updateAparenciaPreview);
  $('#aparenciaForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements, tipo = f.aviso_tipo.value;
    if (f.aviso_ativo.checked && !f.aviso_texto.value.trim()) { f.aviso_texto.classList.add('is-invalid'); f.aviso_texto.focus(); toast('Escreva o texto do aviso.', true); return; }
    var link = tipo === 'whatsapp' ? 'whatsapp' : tipo === 'secao' ? f.aviso_secao.value : tipo === 'url' ? f.aviso_url.value.trim() : '';
    if (tipo === 'url' && !/^https:\/\//i.test(link)) { f.aviso_url.classList.add('is-invalid'); toast('O link precisa começar com https://', true); return; }
    var aviso = { ativo: f.aviso_ativo.checked, texto: f.aviso_texto.value.trim(), estilo: f.aviso_estilo.value, link: link, link_texto: tipo ? f.aviso_link_texto.value.trim() : '' };
    var secoes = {};
    C.SECTIONS.forEach(function (sec) { if (!f['sec_' + sec.key].checked) secoes[sec.key] = false; });
    var seo = { titulo: f.seo_titulo.value.trim(), descricao: f.seo_descricao.value.trim() };
    var old = state.settings.hero_imagem || {};
    var btn = $('button[type=submit]', e.target);
    busy(btn, true, heroHolder.file ? 'Enviando foto…' : 'Salvando…');
    photoChange(heroHolder, 2000).then(function (up) {
      var patch = { aviso: aviso, secoes: secoes, seo: seo };
      if (up) patch.hero_imagem = up.url ? { url: up.url, path: up.path } : {};
      return saveSettings(patch, 'Aparência salva! Já está no site.').then(function () {
        if (up && old.path) removeFoto(old.path);
      });
    }).then(function () { busy(btn, false); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  });

  // ===== Configurações =====
  var NUMS = ['anos', 'desde', 'clientes', 'obras_concluidas'];
  function fillConfig() {
    var f = $('#configForm').elements, s = state.settings;
    Array.prototype.forEach.call(f, function (el) { if (el.name) el.value = s[el.name] == null ? '' : s[el.name]; });
  }
  $('#configForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements, data = {}, bad = null;
    Array.prototype.forEach.call(f, function (el) {
      if (!el.name) return;
      var v = el.value.trim();
      if (NUMS.indexOf(el.name) > -1) v = v === '' ? null : Number(v);
      if (el.name === 'whatsapp') { v = v.replace(/\D/g, ''); if (v && v.length <= 11) v = '55' + v; if (v && (v.length < 12 || v.length > 13)) bad = el; }
      if ((el.name === 'instagram' || el.name === 'facebook') && v && !/^https:\/\//i.test(v)) bad = el;
      data[el.name] = v;
    });
    if (bad) { bad.classList.add('is-invalid'); bad.focus(); toast(bad.name === 'whatsapp' ? 'WhatsApp inválido: use DDD + número, ex.: 13997603462.' : 'Use o link completo, começando com https://', true); return; }
    var btn = $('button[type="submit"]', e.target);
    busy(btn, true);
    saveSettings(data, 'Configurações salvas! Já estão no site.').then(function () { busy(btn, false); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  });
  $('#configForm').addEventListener('input', function (e) { e.target.classList.remove('is-invalid'); });
  $('#aparenciaForm').addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('is-invalid'); });

  $('#backupBtn').addEventListener('click', function () {
    var data = { gerado_em: new Date().toISOString(), site: location.origin, secoes: state.cats, produtos: state.products, obras: state.obras, configuracoes: state.settings };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'top3-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('Cópia de segurança baixada.');
  });

  // ===== Modal =====
  var lastFocus = null;
  function openModal(title, html) {
    lastFocus = document.activeElement;
    $('#modalTitle').textContent = title;
    $('#modalForm').innerHTML = html;
    $('#modal').hidden = false; $('#modalBackdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    var first = $('#modalForm input:not([type="file"]):not([type="checkbox"]), #modalForm textarea');
    if (first) setTimeout(function () { first.focus(); }, 60);
  }
  function closeModal() {
    $('#modal').hidden = true; $('#modalBackdrop').hidden = true;
    document.body.style.overflow = '';
    editing = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalCancel').addEventListener('click', closeModal);
  $('#modalBackdrop').addEventListener('click', closeModal);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  $('#modalForm').addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('is-invalid'); });
  $('#modalForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!editing) return;
    var btn = $('#modalSave');
    if (editing.type === 'produto') saveProduct(e.target, btn);
    if (editing.type === 'secao') saveCat(e.target, btn);
    if (editing.type === 'obra') saveObra(e.target, btn);
    if (editing.type === 'faq') saveFaqItem(e.target, btn);
  });

  document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-new]'); if (!n) return;
    var t = n.getAttribute('data-new');
    if (t === 'produto') { if (!state.cats.length) { toast('Crie uma seção antes de cadastrar produtos.', true); return; } openProduct(null); }
    if (t === 'secao') openCat(null);
    if (t === 'obra') openObra(null);
    if (t === 'faq') openFaq(null);
  });

  window.addEventListener('beforeunload', function (e) { if (textosDirty) { e.preventDefault(); e.returnValue = ''; } });
})();
