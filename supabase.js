// Projeto Atlas — ligação com o Supabase (inscrição, login, perfil e aprovações)
// Usa somente a Project URL e a publishable key (públicas). RLS protege os dados.
(function () {
  var SUPABASE_URL = 'https://euxhudsxtprplifbgpse.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_UhZ85TkHv9c-pJpw-8Ed_w_MaDyuBhM';
  var SESSION_KEY = 'atlas-supabase-session';

  function session() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
  }
  function saveSession(s) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }
  function headers(extra) {
    var s = session();
    var h = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    h.Authorization = 'Bearer ' + (s && s.access_token ? s.access_token : SUPABASE_KEY);
    return Object.assign(h, extra || {});
  }
  function toast(msg) {
    var t = document.querySelector('#toast');
    if (!t) { alert(msg); return; }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(function () { t.classList.remove('show'); }, 5000);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  async function api(path, opts) {
    var res = await fetch(SUPABASE_URL + path, Object.assign({}, opts, { headers: headers(opts && opts.headers) }));
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      var msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('Erro ' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  async function signUp(nome, email, senha) {
    var data = await api('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email: email, password: senha, data: { nome: nome } })
    });
    if (data && data.access_token) saveSession(data);
    return data;
  }
  async function signIn(email, senha) {
    var data = await api('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email: email, password: senha })
    });
    saveSession(data);
    return data;
  }
  async function perfilAtual() {
    var s = session();
    if (!s || !s.user) return null;
    var rows = await api('/rest/v1/perfis?id=eq.' + s.user.id + '&select=*');
    if (rows && rows.length) return rows[0];
    var nome = (s.user.user_metadata && s.user.user_metadata.nome) || s.user.email;
    var created = await api('/rest/v1/perfis', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ id: s.user.id, nome: nome, papel: 'aluno' })
    });
    return created && created[0];
  }

  function route() { return location.hash.replace(/^#\//, '') || 'inicio'; }

  function enhanceSignup() {
    var form = document.querySelector('#signup-form');
    if (!form || form.dataset.supabase) return;
    form.dataset.supabase = '1';
    var nomeInput = form.querySelector('input[name="name"]');
    if (nomeInput) {
      nomeInput.placeholder = 'Seu nome completo';
      nomeInput.autocomplete = 'name';
      var label = nomeInput.closest('label');
      if (label && label.firstChild) label.firstChild.textContent = 'Nome completo';
    }
    var help = form.querySelector('.help');
    var extra = document.createElement('div');
    extra.innerHTML =
      '<label>WhatsApp<input name="whatsapp" required maxlength="20" placeholder="(91) 99999-9999" autocomplete="tel"></label>' +
      '<label>E-mail<input name="email" type="email" required maxlength="120" placeholder="voce@email.com" autocomplete="email"></label>' +
      '<label>Crie uma senha<input name="password" type="password" required minlength="6" placeholder="Mínimo 6 caracteres" autocomplete="new-password"></label>';
    form.insertBefore(extra, help || form.querySelector('button'));
    if (help) help.textContent = 'Sua inscrição vai para análise do professor. Depois da aprovação, você entra com este e-mail e senha.';
    var btn = form.querySelector('button[type="submit"]');
    if (btn) btn.textContent = 'Enviar inscrição →';
    var demo = document.querySelector('.demo');
    if (demo) demo.textContent = 'Inscrição real · seus dados vão para análise do professor';
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var fd = new FormData(form);
      var nome = String(fd.get('name') || '').trim();
      var whatsapp = String(fd.get('whatsapp') || '').trim();
      var email = String(fd.get('email') || '').trim();
      var senha = String(fd.get('password') || '');
      var interesse = String(fd.get('interest') || 'Matemática para o ENEM');
      if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
      try {
        await api('/rest/v1/inscricoes', {
          method: 'POST',
          body: JSON.stringify({ nome: nome, whatsapp: whatsapp, email: email, interesse: interesse, status: 'pendente' })
        });
        var conta = await signUp(nome, email, senha);
        if (conta && conta.access_token) await perfilAtual();
        toast('Inscrição enviada! O professor vai analisar e te chamar no WhatsApp.');
        form.reset();
        location.hash = '#/login';
      } catch (err) {
        toast('Não consegui enviar: ' + err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Enviar inscrição →'; }
      }
    }, true);
  }

  function enhanceLogin() {
    if (route() !== 'login') return;
    var panel = document.querySelector('.formpage .panel');
    if (!panel || panel.dataset.supabase) return;
    panel.dataset.supabase = '1';
    var demo = document.querySelector('.demo');
    if (demo) demo.textContent = 'Acesso real · entre com o e-mail e a senha do cadastro';
    var h1 = panel.querySelector('h1'); if (h1) h1.textContent = 'Bem-vindo ao Atlas.';
    var p = panel.querySelector('p'); if (p) p.textContent = 'Entre com sua conta. Aluno aprovado acessa a plataforma; professor acessa o painel de gestão.';
    var cards = panel.querySelector('.rolecards');
    var form = document.createElement('form');
    form.id = 'login-form';
    form.innerHTML =
      '<label>E-mail<input name="email" type="email" required maxlength="120" placeholder="voce@email.com" autocomplete="email"></label>' +
      '<label>Senha<input name="password" type="password" required placeholder="Sua senha" autocomplete="current-password"></label>' +
      '<button class="btn" type="submit">Entrar →</button>' +
      '<p class="help">Ainda não se inscreveu? <a href="#/inscricao">Faça sua inscrição</a>.</p>';
    if (cards) { cards.replaceWith(form); } else { panel.appendChild(form); }
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var btn = form.querySelector('button');
      btn.disabled = true; btn.textContent = 'Entrando…';
      try {
        await signIn(String(fd.get('email') || '').trim(), String(fd.get('password') || ''));
        var perfil = await perfilAtual();
        toast('Olá, ' + (perfil ? perfil.nome : '') + '!');
        location.hash = perfil && perfil.papel === 'professor' ? '#/professor' : '#/aluno';
      } catch (err) {
        toast('Não consegui entrar: ' + err.message);
        btn.disabled = false; btn.textContent = 'Entrar →';
      }
    });
  }

  async function enhanceProfessor() {
    if (route() !== 'professor') return;
    var tbody = document.querySelector('.tablewrap tbody');
    if (!tbody || tbody.dataset.supabase) return;
    var s = session();
    if (!s) {
      toast('Entre com a conta do professor para ver as inscrições reais.');
      location.hash = '#/login';
      return;
    }
    tbody.dataset.supabase = '1';
    try {
      var perfil = await perfilAtual();
      if (!perfil || perfil.papel !== 'professor') {
        toast('Esta área é só do professor. Sua conta ainda é de aluno.');
        location.hash = '#/aluno';
        return;
      }
      var rows = await api('/rest/v1/inscricoes?select=*&order=criado_em.desc');
      var badgeClass = { pendente: 'gold', aprovada: '', recusada: 'red' };
      var label = { pendente: 'Pendente', aprovada: 'Aprovada', recusada: 'Recusada' };
      tbody.innerHTML = rows.length ? rows.map(function (r) {
        var initials = r.nome.split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
        var acao = r.status === 'pendente'
          ? '<button class="btn small" data-real-approve="' + r.id + '">Aprovar</button> <button class="textlink" data-real-reject="' + r.id + '">Recusar</button>'
          : '<span class="help">' + esc(r.whatsapp || '') + '</span>';
        return '<tr><td><div class="row"><span class="avatar">' + esc(initials) + '</span><div><strong>' + esc(r.nome) + '</strong><small>' + esc(r.email || '') + ' · ' + esc(r.whatsapp || '') + '</small></div></div></td>' +
          '<td>' + esc(r.interesse || 'Matemática · Atlas') + '</td>' +
          '<td><span class="badge ' + (badgeClass[r.status] || '') + '">' + (label[r.status] || r.status) + '</span></td>' +
          '<td>' + acao + '</td></tr>';
      }).join('') : '<tr><td colspan="4">Nenhuma inscrição real ainda. Quando alguém se inscrever pelo site, aparece aqui.</td></tr>';
      tbody.querySelectorAll('[data-real-approve],[data-real-reject]').forEach(function (b) {
        b.onclick = async function () {
          var id = b.dataset.realApprove || b.dataset.realReject;
          var status = b.dataset.realApprove ? 'aprovada' : 'recusada';
          try {
            await api('/rest/v1/inscricoes?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ status: status }) });
            toast(status === 'aprovada' ? 'Inscrição aprovada.' : 'Inscrição recusada.');
            delete tbody.dataset.supabase;
            enhanceProfessor();
          } catch (err) { toast('Erro: ' + err.message); }
        };
      });
    } catch (err) {
      toast('Erro ao carregar inscrições: ' + err.message);
    }
  }

  async function enhanceShell() {
    var profile = document.querySelector('.sidebar .profile');
    if (!profile || profile.dataset.supabase) return;
    var s = session();
    if (!s) return;
    profile.dataset.supabase = '1';
    try {
      var perfil = await perfilAtual();
      if (!perfil) return;
      var strong = profile.querySelector('strong');
      var small = profile.querySelector('small');
      var avatar = profile.querySelector('.avatar');
      if (strong) strong.textContent = perfil.nome;
      if (small) small.textContent = perfil.papel === 'professor' ? 'Professor' : 'Aluno · Projeto Atlas';
      if (avatar) avatar.textContent = perfil.nome.split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
      var bottom = document.querySelector('.sidebar .bottom');
      if (bottom && !bottom.querySelector('[data-logout]')) {
        var out = document.createElement('button');
        out.className = 'textlink'; out.dataset.logout = '1'; out.textContent = 'Sair da conta';
        out.onclick = function () { saveSession(null); toast('Você saiu da conta.'); location.hash = '#/inicio'; };
        bottom.appendChild(out);
      }
    } catch (e) { /* mantém a prévia se a sessão expirou */ }
  }

  function enhance() { enhanceSignup(); enhanceLogin(); enhanceProfessor(); enhanceShell(); }
  new MutationObserver(enhance).observe(document.querySelector('#app'), { childList: true, subtree: false });
  window.addEventListener('hashchange', function () { setTimeout(enhance, 50); });
  enhance();
})();
