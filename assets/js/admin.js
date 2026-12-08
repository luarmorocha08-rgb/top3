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
  function safeUrl(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; }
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
  function go(view) {
    $all('.nav-item').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-view') === view); });
    $all('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + view); });
    window.scrollTo(0, 0);
  }
  $all('.nav-item').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-view')); }); });

  // ===== Dados =====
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
    renderProducts();
    renderCats();
    renderObras();
    fillConfig();
  }

  // ===== Produtos =====
  function thumb(p) { var u = safeUrl(p.image_url); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : D.draw(catIllus(p.category_id)); }

  function renderProducts() {
    var q = $('#prodSearch').value.trim().toLowerCase(), f = $('#prodFilter').value;
    var all = state.products;
    $('#prodStats').innerHTML =
      '<span class="stat"><b>' + all.length + '</b>produtos</span>' +
      '<span class="stat"><b>' + all.filter(function (p) { return p.active; }).length + '</b>visíveis no site</span>' +
      '<span class="stat"><b>' + all.filter(function (p) { return !safeUrl(p.image_url); }).length + '</b>sem foto</span>';
    var list = all.filter(function (p) { return (!f || p.category_id === f) && (!q || p.name.toLowerCase().indexOf(q) > -1); });
    if (!all.length) {
      $('#prodList').innerHTML = '<div class="empty"><svg><use href="#a-box"/></svg><h3>Nenhum produto cadastrado</h3><p>Cadastre o primeiro produto com foto. Ele aparece no site na hora.</p><button class="btn btn--red" data-new="produto"><svg><use href="#a-plus"/></svg> Cadastrar produto</button></div>';
      return;
    }
    if (!list.length) { $('#prodList').innerHTML = '<div class="empty"><p>Nenhum produto encontrado com esse filtro.</p></div>'; return; }
    $('#prodList').innerHTML = list.map(function (p) {
      return '<div class="row' + (p.active ? '' : ' is-off') + '">' +
        '<div class="row__thumb">' + thumb(p) + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(p.name) + '</div><div class="row__meta">' +
          '<span class="pill">' + esc(catName(p.category_id) || 'Sem seção') + '</span>' +
          (p.tag ? '<span class="pill pill--red">' + esc(p.tag) + '</span>' : '') +
          (p.active ? '<span class="pill pill--ok">No site</span>' : '<span class="pill pill--off">Oculto</span>') +
          (safeUrl(p.image_url) ? '' : '<span class="pill pill--off">Sem foto</span>') +
        '</div></div>' +
        '<div class="row__actions">' +
          '<button class="icon-btn" data-act="toggle" data-id="' + esc(p.id) + '" title="' + (p.active ? 'Ocultar do site' : 'Mostrar no site') + '" aria-label="' + (p.active ? 'Ocultar do site' : 'Mostrar no site') + '"><svg><use href="#' + (p.active ? 'a-eye' : 'a-eyeoff') + '"/></svg></button>' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(p.id) + '" title="Editar" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(p.id) + '" title="Excluir" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  $('#prodSearch').addEventListener('input', renderProducts);
  $('#prodFilter').addEventListener('change', renderProducts);

  $('#prodList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var p = state.products.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!p) return;
    var act = b.getAttribute('data-act');
    if (act === 'edit') openProduct(p);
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

  // Reduz a foto antes de enviar (mais rápido para o cliente abrir)
  function prepareImage(file) {
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return Promise.reject(new Error('Envie uma foto em JPG, PNG ou WEBP.'));
    if (!window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var max = 1600, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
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

  function specRow(k, v) {
    return '<div class="spec-row"><input placeholder="Ex.: Capacidade" value="' + esc(k || '') + '" aria-label="Característica"><input placeholder="Ex.: 500 litros" value="' + esc(v || '') + '" aria-label="Valor"><button type="button" class="icon-btn icon-btn--danger" data-spec-del aria-label="Remover linha"><svg><use href="#a-trash"/></svg></button></div>';
  }

  var editing = null;
  function openProduct(p) {
    p = p || { name: '', category_id: (state.cats[0] || {}).id || '', tag: '', description: '', specs: [], image_url: '', image_path: '', active: true, sort: 0 };
    editing = { type: 'produto', item: p, file: null, removePhoto: false };
    var specs = Array.isArray(p.specs) && p.specs.length ? p.specs : [['', '']];
    openModal(p.id ? 'Editar produto' : 'Novo produto',
      '<div class="photo span-2" id="photoBox">' +
        '<div class="photo__preview" id="photoPreview">' + (safeUrl(p.image_url) ? '<img src="' + esc(p.image_url) + '" alt="">' : '<svg><use href="#a-img"/></svg>') + '</div>' +
        '<div class="photo__ctrl"><label class="btn btn--outline drop"><svg><use href="#a-img"/></svg> ' + (p.image_url ? 'Trocar foto' : 'Escolher foto') + '<input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp,image/avif"></label>' +
        '<button type="button" class="link" id="photoRemove"' + (p.image_url ? '' : ' hidden') + '>Remover foto</button>' +
        '<small>JPG, PNG ou WEBP. Fundo claro e produto centralizado ficam melhores. Você pode arrastar a foto para cá.</small></div>' +
      '</div>' +
      '<label class="span-2">Nome do produto*<input name="name" required maxlength="120" value="' + esc(p.name) + '" placeholder="Ex.: Freezer Horizontal 500L"></label>' +
      '<label>Seção*<select name="category_id" required>' + state.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.category_id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Etiqueta (opcional)<input name="tag" maxlength="24" value="' + esc(p.tag) + '" placeholder="Ex.: Mais vendido"></label>' +
      '<label class="span-2">Descrição (opcional)<textarea name="description" maxlength="600" placeholder="Detalhes que ajudam o cliente a escolher">' + esc(p.description) + '</textarea></label>' +
      '<div class="span-2"><label style="margin-bottom:8px">Especificações (aparecem nos detalhes do produto)</label><div class="specs-editor" id="specsEditor">' +
        specs.map(function (s) { return specRow(s[0], s[1]); }).join('') +
      '</div><button type="button" class="link" id="specAdd">+ Adicionar linha</button></div>' +
      '<label>Ordem na seção<input name="sort" type="number" value="' + (+p.sort || 0) + '"><small>Menor número aparece primeiro.</small></label>' +
      '<label class="check"><input type="checkbox" name="active"' + (p.active ? ' checked' : '') + '> Mostrar no site</label>'
    );

    var input = $('#photoInput'), box = $('#photoBox');
    function setFile(file) {
      if (!file) return;
      editing.file = file; editing.removePhoto = false;
      var url = URL.createObjectURL(file);
      $('#photoPreview').innerHTML = '<img src="' + url + '" alt="">';
      $('#photoRemove').hidden = false;
    }
    input.addEventListener('change', function () { setFile(input.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.remove('is-drag'); }); });
    box.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    $('#photoRemove').addEventListener('click', function () {
      editing.file = null; editing.removePhoto = true; input.value = '';
      $('#photoPreview').innerHTML = '<svg><use href="#a-img"/></svg>';
      $('#photoRemove').hidden = true;
    });
    $('#specAdd').addEventListener('click', function () { $('#specsEditor').insertAdjacentHTML('beforeend', specRow('', '')); });
    $('#specsEditor').addEventListener('click', function (e) { var d = e.target.closest('[data-spec-del]'); if (d) d.parentNode.remove(); });
  }

  function saveProduct(form, btn) {
    var p = editing.item, f = form.elements;
    var name = f.name.value.trim();
    if (!name) { f.name.classList.add('is-invalid'); f.name.focus(); return; }
    var specs = $all('.spec-row', form).map(function (r) { var i = $all('input', r); return [i[0].value.trim(), i[1].value.trim()]; }).filter(function (s) { return s[0] && s[1]; });
    var row = { name: name, category_id: f.category_id.value || null, tag: f.tag.value.trim(), description: f.description.value.trim(), specs: specs, sort: parseInt(f.sort.value, 10) || 0, active: f.active.checked };
    var oldPath = p.image_path || '';
    busy(btn, true, editing.file ? 'Enviando foto…' : 'Salvando…');
    var upload = Promise.resolve(null);
    if (editing.file) {
      upload = prepareImage(editing.file).then(function (blob) {
        if (blob.size > 8 * 1024 * 1024) throw new Error('A foto ficou maior que 8 MB. Use uma foto menor.');
        return uploadFoto(blob);
      });
    }
    upload.then(function (up) {
      if (up) { row.image_url = up.url; row.image_path = up.path; }
      else if (editing.removePhoto) { row.image_url = ''; row.image_path = ''; }
      var q = p.id ? sb.from('products').update(row).eq('id', p.id) : sb.from('products').insert(row);
      return q.then(function (r) {
        if (r.error) { if (up) removeFoto(up.path); throw r.error; }
        if (oldPath && (up || editing.removePhoto)) removeFoto(oldPath);
      });
    }).then(function () {
      busy(btn, false); closeModal(); toast('Produto salvo! Já está no site.'); loadAll();
    }).catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Seções =====
  function renderCats() {
    if (!state.cats.length) { $('#catList').innerHTML = '<div class="empty"><h3>Nenhuma seção</h3><p>Crie as linhas de produto que aparecem no site.</p></div>'; return; }
    $('#catList').innerHTML = state.cats.map(function (c) {
      var n = state.products.filter(function (p) { return p.category_id === c.id; }).length;
      return '<div class="row"><div class="row__thumb">' + D.draw(c.illustration) + '</div>' +
        '<div class="row__main"><div class="row__title">' + esc(c.name) + '</div><div class="row__meta"><span class="pill">Ordem ' + (+c.sort || 0) + '</span><span class="pill">' + n + (n === 1 ? ' produto' : ' produtos') + '</span></div></div>' +
        '<div class="row__actions">' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(c.id) + '" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(c.id) + '" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  $('#catList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var c = state.cats.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!c) return;
    if (b.getAttribute('data-act') === 'edit') return openCat(c);
    var n = state.products.filter(function (p) { return p.category_id === c.id; }).length;
    if (!confirm('Excluir a seção "' + c.name + '"?' + (n ? '\n\n' + n + ' produto(s) desta seção vão sumir do site até você escolher outra seção para eles.' : ''))) return;
    sb.from('categories').delete().eq('id', c.id).then(function (r) { if (r.error) throw r.error; toast('Seção excluída.'); loadAll(); })
      .catch(function (err) { toast(errMsg(err), true); });
  });

  function openCat(c) {
    var isNew = !c;
    c = c || { id: '', name: '', description: '', illustration: 'v2', sort: (state.cats.length + 1) };
    editing = { type: 'secao', item: c, isNew: isNew, illustration: c.illustration };
    openModal(isNew ? 'Nova seção' : 'Editar seção',
      '<label class="span-2">Nome da seção*<input name="name" required maxlength="60" value="' + esc(c.name) + '" placeholder="Ex.: Freezers"></label>' +
      '<label class="span-2">Descrição<textarea name="description" maxlength="200" placeholder="Uma frase sobre a linha de produtos">' + esc(c.description) + '</textarea></label>' +
      '<label>Ordem no site<input name="sort" type="number" value="' + (+c.sort || 0) + '"></label>' +
      '<div class="span-2"><label style="margin-bottom:8px">Ilustração da seção (usada quando o produto ainda não tem foto)</label><div class="illus" id="illusPick">' +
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
    var row = { name: name, description: f.description.value.trim(), sort: parseInt(f.sort.value, 10) || 0, illustration: editing.illustration || 'v2' };
    busy(btn, true);
    var q;
    if (editing.isNew) {
      var base = slugify(name) || 'secao', id = base, i = 2;
      while (state.cats.some(function (c) { return c.id === id; })) id = base + '-' + (i++);
      row.id = id;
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
    if (!state.obras.length) { $('#obraList').innerHTML = '<div class="empty"><svg><use href="#a-build"/></svg><h3>Nenhuma obra cadastrada</h3><p>Mostre no site os projetos que estão em andamento.</p></div>'; return; }
    $('#obraList').innerHTML = state.obras.map(function (o) {
      return '<div class="row' + (o.active ? '' : ' is-off') + '"><div class="row__thumb"><svg><use href="#a-build"/></svg></div>' +
        '<div class="row__main"><div class="row__title">' + esc(o.title) + '</div><div class="row__meta">' +
          (o.city ? '<span class="pill">' + esc(o.city) + '</span>' : '') +
          '<span class="pill pill--red">' + esc(STATUS[o.status] || o.status) + ' · ' + (+o.progress || 0) + '%</span>' +
          (o.active ? '<span class="pill pill--ok">No site</span>' : '<span class="pill pill--off">Oculta</span>') +
        '</div></div>' +
        '<div class="row__actions">' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(o.id) + '" aria-label="Editar"><svg><use href="#a-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--danger" data-act="del" data-id="' + esc(o.id) + '" aria-label="Excluir"><svg><use href="#a-trash"/></svg></button>' +
        '</div></div>';
    }).join('');
  }
  $('#obraList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var o = state.obras.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!o) return;
    if (b.getAttribute('data-act') === 'edit') return openObra(o);
    if (!confirm('Excluir a obra "' + o.title + '"?')) return;
    sb.from('obras').delete().eq('id', o.id).then(function (r) { if (r.error) throw r.error; toast('Obra excluída.'); loadAll(); })
      .catch(function (err) { toast(errMsg(err), true); });
  });

  function openObra(o) {
    o = o || { title: '', city: '', description: '', scope: [], progress: 0, status: 'andamento', conclusion: '', active: true, sort: state.obras.length + 1 };
    editing = { type: 'obra', item: o };
    openModal(o.id ? 'Editar obra' : 'Nova obra',
      '<label class="span-2">Nome da obra / cliente*<input name="title" required maxlength="80" value="' + esc(o.title) + '" placeholder="Ex.: Supermercado de bairro"></label>' +
      '<label>Cidade/UF<input name="city" maxlength="60" value="' + esc(o.city) + '" placeholder="Ex.: Santos/SP"></label>' +
      '<label>Situação<select name="status">' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (k === o.status ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') + '</select></label>' +
      '<label class="span-2">Descrição<textarea name="description" maxlength="240">' + esc(o.description) + '</textarea></label>' +
      '<label class="span-2">O que está sendo instalado (separe por vírgula)<input name="scope" maxlength="200" value="' + esc((o.scope || []).join(', ')) + '" placeholder="Câmara fria, Gôndolas, Checkouts"></label>' +
      '<label>Andamento: <b id="progOut">' + (+o.progress || 0) + '%</b><input name="progress" type="range" min="0" max="100" step="5" value="' + (+o.progress || 0) + '"></label>' +
      '<label>Previsão de conclusão<input name="conclusion" maxlength="20" value="' + esc(o.conclusion) + '" placeholder="Ex.: mar/2027"></label>' +
      '<label>Ordem no site<input name="sort" type="number" value="' + (+o.sort || 0) + '"></label>' +
      '<label class="check"><input type="checkbox" name="active"' + (o.active ? ' checked' : '') + '> Mostrar no site</label>'
    );
    var r = $('[name="progress"]', $('#modalForm'));
    r.addEventListener('input', function () { $('#progOut').textContent = r.value + '%'; });
  }

  function saveObra(form, btn) {
    var f = form.elements, title = f.title.value.trim();
    if (!title) { f.title.classList.add('is-invalid'); f.title.focus(); return; }
    var row = {
      title: title, city: f.city.value.trim(), status: f.status.value, description: f.description.value.trim(),
      scope: f.scope.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8),
      progress: Math.max(0, Math.min(100, parseInt(f.progress.value, 10) || 0)), conclusion: f.conclusion.value.trim(),
      sort: parseInt(f.sort.value, 10) || 0, active: f.active.checked
    };
    busy(btn, true);
    var o = editing.item;
    (o.id ? sb.from('obras').update(row).eq('id', o.id) : sb.from('obras').insert(row))
      .then(function (r) { if (r.error) throw r.error; busy(btn, false); closeModal(); toast('Obra salva! Já está no site.'); loadAll(); })
      .catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  }

  // ===== Configurações =====
  var NUMS = ['anos', 'desde', 'clientes', 'obras_concluidas'];
  function fillConfig() {
    var f = $('#configForm').elements, s = state.settings;
    Array.prototype.forEach.call(f, function (el) { if (el.name) el.value = s[el.name] == null ? '' : s[el.name]; });
  }
  $('#configForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements, data = Object.assign({}, state.settings), bad = null;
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
    sb.from('settings').upsert({ id: 1, data: data }).then(function (r) {
      if (r.error) throw r.error; busy(btn, false); toast('Configurações salvas! Já estão no site.'); loadAll();
    }).catch(function (err) { busy(btn, false); toast(errMsg(err), true); });
  });
  $('#configForm').addEventListener('input', function (e) { e.target.classList.remove('is-invalid'); });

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
  });

  document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-new]'); if (!n) return;
    var t = n.getAttribute('data-new');
    if (t === 'produto') { if (!state.cats.length) { toast('Crie uma seção antes de cadastrar produtos.', true); return; } openProduct(null); }
    if (t === 'secao') openCat(null);
    if (t === 'obra') openObra(null);
  });
})();
