// Painel de administração da Gita Simulations.
import { CATEGORIES, DICT } from './i18n.js';
import { play, mountToggle, wire } from './sound.js';
import { revealOnScroll, stagger, buzz } from './motion.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LANGS = ['pt', 'en', 'zh'];
const LABEL = { pt: 'Português do Brasil', en: 'Inglês americano', zh: 'Chinês simplificado' };
const CAT_LABEL = (c) => DICT.pt[`cat.${c}`] || c;

let PRODUCTS = [];
let current = null;
let editLang = 'pt';

async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function toast(message, kind = 'ok') {
  play(kind === 'ok' ? 'confirm' : 'deny');
  buzz(kind === 'ok' ? 14 : 30);
  const el = document.createElement('div');
  el.className = `notice ${kind === 'ok' ? '' : 'problem'}`;
  el.innerHTML = `<span class="label">${kind === 'ok' ? 'Pronto' : 'Falha'}</span>${esc(message)}`;
  $('#toast').appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

const size = (b) => {
  if (!b) return '—';
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0, n = b;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i && n < 10 ? 1 : 0)} ${u[i]}`;
};
const brl = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (ts) => new Date(ts * 1000).toLocaleString('pt-BR');

// ------------------------------------------------------------- sessão ----
async function boot() {
  const { status } = await api('/admin/me');
  if (status === 200) return showApp();
  $('#login-view').hidden = false;
  showSetupReport();
}

/** Lista de verificação da instalação: mostra o que ainda falta configurar. */
async function showSetupReport() {
  const { data } = await api('/config');
  const s = data.setup;
  if (!s) return;

  const item = (okFlag, label, help, optional = false) => {
    const cls = okFlag ? 'yes' : optional ? 'opt' : 'no';
    const mark = okFlag ? '[ok]' : optional ? '[--]' : '[  ]';
    return `<li><span class="mk ${cls}">${mark}</span><span>${label}${okFlag ? '' : ` — <span style="color:var(--ink-dim)">${help}</span>`}</span></li>`;
  };

  const pending = !s.db || !s.auth || !s.bootstrap;
  if (!pending && s.admin) { $('#setup-report').innerHTML = ''; return; }

  $('#setup-report').innerHTML = `
    <h4>Instalação</h4>
    <ul class="checklist">
      ${item(s.db, 'Banco de dados criado', 'as migrações ainda não rodaram; publique de novo ou rode as migrações')}
      ${item(s.auth, 'Segredo AUTH_SECRET', 'cadastre no painel do Worker, em Settings → Variables and Secrets')}
      ${item(s.bootstrap, 'Segredo ADMIN_BOOTSTRAP_TOKEN', 'necessário só para criar o administrador')}
      ${item(s.admin, 'Administrador criado', 'use "Primeiro acesso" logo abaixo')}
      ${item(s.payments, 'Chave do provedor de pagamento', 'sem ela o site funciona, mas não vende', true)}
      ${item(s.analysis, 'ANTHROPIC_API_KEY (opcional)', 'sem ela a descrição sai do README, sem tradução automática', true)}
      ${item(s.email, 'RESEND_API_KEY (opcional)', 'sem ela o link de download não vai por e-mail', true)}
    </ul>`;
}

function showApp() {
  play('confirm');
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  loadStats(); loadProducts(); loadOrders(); loadSettings();
}

$('#login-btn').onclick = async () => {
  const { status, data } = await api('/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email: $('#login-email').value.trim(), password: $('#login-pass').value }),
  });
  if (status === 200) return showApp();
  play('deny'); buzz(30);
  $('#login-msg').textContent = data.message || 'Não foi possível entrar.';
};

$('#boot-btn').onclick = async () => {
  const { status, data } = await api('/admin/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ token: $('#boot-token').value, email: $('#login-email').value.trim(), password: $('#boot-pass').value }),
  });
  $('#login-msg').textContent = data.message || 'Falha ao criar o administrador.';
  if (status === 200) {
    $('#login-msg').textContent = 'Administrador criado. Entre com o e-mail e a senha.';
    showSetupReport();
  }
};

$('#logout').onclick = async () => { await api('/admin/logout', { method: 'POST' }); location.reload(); };

$('#pw-btn').onclick = async () => {
  const { status, data } = await api('/admin/password', {
    method: 'POST', body: JSON.stringify({ current: $('#pw-cur').value, next: $('#pw-new').value }),
  });
  toast(data.message || 'Não foi possível alterar a senha.', status === 200 ? 'ok' : 'bad');
  if (status === 200) { $('#pw-cur').value = ''; $('#pw-new').value = ''; }
};

// --------------------------------------------------------------- abas ----
$$('.tabs [data-tab]').forEach((b) => {
  b.onclick = () => {
    $$('.tabs [data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    ['products', 'orders', 'settings', 'account'].forEach((t) => { $(`#tab-${t}`).hidden = t !== b.dataset.tab; });
  };
});

// ------------------------------------------------------------- painel ----
async function loadStats() {
  const { data } = await api('/admin/stats');
  $('#stats').innerHTML = [
    ['Publicados', data.published ?? 0],
    ['Total de programas', data.total ?? 0],
    ['Vendas pagas', data.paid_orders ?? 0],
    ['Receita', brl(data.revenue_cents || 0)],
    ['Downloads', data.downloads ?? 0],
  ].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');
}

async function loadProducts() {
  const { data } = await api('/admin/products');
  PRODUCTS = data.products || [];
  $('#products-body').innerHTML = PRODUCTS.length ? PRODUCTS.map((p) => `
    <tr>
      <td><strong>${esc(p.i18n?.pt?.name || p.slug)}</strong><br><span class="hash">${esc(p.slug)}</span></td>
      <td><span class="chip ${p.kind === 'free' ? 'free' : 'paid'}">${p.kind === 'free' ? 'Gratuito' : 'Pago'}</span><br><span class="hash">${esc(CAT_LABEL(p.category || 'outro'))}</span></td>
      <td>${p.status === 'published' ? 'Publicado' : 'Rascunho'}</td>
      <td>${p.kind === 'free' ? '—' : brl(p.price_brl_cents || 0)}</td>
      <td>${p.has_file ? `${esc(p.filename || '')}<br><span class="hash">${size(p.size_bytes)}</span>` : '<span class="hash">sem arquivo</span>'}</td>
      <td>${p.downloads_count || 0}</td>
      <td class="row-actions">
        <button class="btn sm" data-edit="${p.id}">Editar</button>
        <button class="btn sm" data-del="${p.id}">Excluir</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="7" class="hash">Nenhum programa cadastrado. Comece em “Novo programa”.</td></tr>';

  $$('[data-edit]').forEach((b) => { b.onclick = () => openEditor(PRODUCTS.find((p) => p.id === b.dataset.edit)); });
  $$('[data-del]').forEach((b) => {
    b.onclick = async () => {
      const p = PRODUCTS.find((x) => x.id === b.dataset.del);
      if (!confirm(`Excluir “${p.i18n?.pt?.name || p.slug}”? O arquivo também é apagado.`)) return;
      const { status, data } = await api(`/admin/products/${p.id}`, { method: 'DELETE' });
      toast(data.message || 'Falha ao excluir.', status === 200 ? 'ok' : 'bad');
      loadProducts(); loadStats();
    };
  });
}

async function loadOrders() {
  const { data } = await api('/admin/orders');
  const rows = data.orders || [];
  $('#orders-body').innerHTML = rows.length ? rows.map((o) => `
    <tr>
      <td>${date(o.created_at)}</td>
      <td class="hash">${esc(o.id)}</td>
      <td>${esc(o.slug || o.product_id)}</td>
      <td>${esc(o.email)}</td>
      <td>${(o.amount_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: o.currency })}</td>
      <td>${o.status === 'paid' ? 'Pago' : o.status === 'pending' ? 'Aguardando' : esc(o.status)}</td>
    </tr>`).join('') : '<tr><td colspan="6" class="hash">Nenhum pedido ainda.</td></tr>';
}

const SETTING_FIELDS = [
  ['company_name', 'Nome da empresa', 'input'],
  ['contact_email', 'E-mail de contato', 'input'],
  ['usd_rate', 'Câmbio usado para preços em dólar (R$ por US$)', 'input'],
  ...LANGS.flatMap((l) => [
    [`hero_kicker_${l}`, `Etiqueta do topo — ${LABEL[l]}`, 'input'],
    [`hero_title_${l}`, `Título do topo — ${LABEL[l]}`, 'input'],
    [`hero_text_${l}`, `Texto do topo — ${LABEL[l]}`, 'textarea'],
    [`about_${l}`, `A empresa — ${LABEL[l]}`, 'textarea'],
  ]),
];

async function loadSettings() {
  const { data } = await api('/admin/settings');
  const s = data.settings || {};
  $('#settings-form').innerHTML = SETTING_FIELDS.map(([key, label, kind]) => `
    <label class="field" style="${kind === 'textarea' ? 'grid-column:1/-1' : ''}"><span>${esc(label)}</span>
      ${kind === 'textarea'
        ? `<textarea data-key="${key}">${esc(s[key] || '')}</textarea>`
        : `<input data-key="${key}" value="${esc(s[key] || '')}">`}
    </label>`).join('');
}

$('#save-settings').onclick = async () => {
  const settings = Object.fromEntries($$('#settings-form [data-key]').map((el) => [el.dataset.key, el.value]));
  const { status } = await api('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
  toast(status === 200 ? 'Ajustes salvos.' : 'Não foi possível salvar os ajustes.', status === 200 ? 'ok' : 'bad');
};

// ------------------------------------------------------------- editor ----
const dlg = $('#editor');
$('#new-product').onclick = () => openEditor(null);
$('#editor-close').onclick = () => dlg.close();

function openEditor(p) {
  current = p ? structuredClone(p) : {
    id: null, slug: '', code: '', kind: 'paid', category: 'outro', status: 'draft', version: '1.0.0',
    platform: 'Linux x86_64', license: '', price_brl_cents: 0, price_usd_cents: null,
    sort_order: 0, i18n: {},
  };
  $('#editor-title').textContent = p ? 'Editar programa' : 'Novo programa';
  $('#editor-id').textContent = p ? p.id : 'ainda não salvo';
  $('#f-slug').value = current.slug;
  $('#f-code').value = current.code || '';
  $('#f-version').value = current.version || '';
  $('#f-kind').value = current.kind;
  $('#f-status').value = current.status;
  const catSel = $('#f-category');
  catSel.innerHTML = CATEGORIES.map((c) => `<option value="${c}">${CAT_LABEL(c)}</option>`).join('');
  catSel.value = current.category || 'outro';
  $('#f-sort').value = current.sort_order || 0;
  $('#f-price-brl').value = current.price_brl_cents ? (current.price_brl_cents / 100).toFixed(2) : '';
  $('#f-price-usd').value = current.price_usd_cents ? (current.price_usd_cents / 100).toFixed(2) : '';
  $('#f-platform').value = current.platform || '';
  $('#f-license').value = current.license || '';
  $('#upl-bar').style.width = '0';
  $('#file-info').innerHTML = current.has_file
    ? `${esc(current.filename)} · ${size(current.size_bytes)}<br>SHA-256 ${esc(current.sha256 || '—')}`
    : 'Nenhum arquivo enviado.';
  editLang = 'pt';
  renderLangForm();
  dlg.showModal();
}

$$('#editor .tabs [data-lang]').forEach((b) => {
  b.onclick = () => { collectLang(); editLang = b.dataset.lang; renderLangForm(); };
});

function renderLangForm() {
  $$('#editor .tabs [data-lang]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lang === editLang)));
  const t = current.i18n[editLang] || {};
  $('#lang-forms').innerHTML = `
    <label class="field"><span>Nome — ${LABEL[editLang]}</span><input id="t-name" value="${esc(t.name || '')}"></label>
    <label class="field"><span>Frase curta (até 70 caracteres)</span><input id="t-tagline" maxlength="90" value="${esc(t.tagline || '')}"></label>
    <label class="field"><span>Resumo (2 a 3 frases)</span><textarea id="t-summary">${esc(t.summary || '')}</textarea></label>
    <label class="field"><span>Descrição completa</span><textarea id="t-description" style="min-height:160px">${esc(t.description || '')}</textarea></label>
    <label class="field"><span>Recursos — um por linha</span><textarea id="t-features">${esc((t.features || []).join('\n'))}</textarea></label>`;
}

function collectLang() {
  if (!$('#t-name')) return;
  current.i18n[editLang] = {
    name: $('#t-name').value, tagline: $('#t-tagline').value,
    summary: $('#t-summary').value, description: $('#t-description').value,
    features: $('#t-features').value.split('\n').map((s) => s.trim()).filter(Boolean),
  };
}

function collectAll() {
  collectLang();
  return {
    id: current.id, slug: $('#f-slug').value || $('#t-name')?.value || '',
    code: $('#f-code').value, kind: $('#f-kind').value, status: $('#f-status').value,
    category: $('#f-category').value,
    version: $('#f-version').value, platform: $('#f-platform').value, license: $('#f-license').value,
    price_brl_cents: Math.round(Number($('#f-price-brl').value || 0) * 100),
    price_usd_cents: $('#f-price-usd').value ? Math.round(Number($('#f-price-usd').value) * 100) : null,
    sort_order: Number($('#f-sort').value || 0),
    i18n: current.i18n,
  };
}

$('#editor-save').onclick = async () => {
  const body = collectAll();
  if (!body.i18n?.pt?.name) return toast('Escreva pelo menos o nome em português.', 'bad');
  const { status, data } = await api('/admin/products', { method: 'POST', body: JSON.stringify(body) });
  if (status !== 200) return toast(data.message || 'Não foi possível salvar.', 'bad');
  current = data.product;
  $('#editor-id').textContent = current.id;
  toast('Programa salvo.');
  loadProducts(); loadStats();
};

// ------------------------------------------------- envio do .tar.gz ----
$('#btn-upload').onclick = () => {
  const file = $('#f-file').files[0];
  if (!file) return toast('Escolha um arquivo .tar.gz.', 'bad');
  if (!current.id) return toast('Salve o programa antes de enviar o arquivo.', 'bad');

  const xhr = new XMLHttpRequest();
  xhr.open('PUT', `/api/admin/upload?product_id=${current.id}&filename=${encodeURIComponent(file.name)}`);
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) $('#upl-bar').style.width = `${(e.loaded / e.total) * 100}%`;
  };
  play('transmit');
  xhr.onload = () => {
    const data = JSON.parse(xhr.responseText || '{}');
    if (xhr.status !== 200) return toast(data.message || 'Falha no envio.', 'bad');
    current.has_file = true; current.filename = data.filename; current.size_bytes = data.size_bytes; current.sha256 = data.sha256;
    $('#file-info').innerHTML = `${esc(data.filename)} · ${size(data.size_bytes)}<br>SHA-256 ${esc(data.sha256 || '—')}`;
    toast(data.analyzable ? 'Arquivo enviado. Agora leia o pacote para gerar a descrição.' : 'Arquivo enviado (grande demais para leitura automática).');
    loadProducts();
  };
  xhr.onerror = () => toast('Falha de rede no envio.', 'bad');
  xhr.send(file);
};

$('#btn-analyze').onclick = async () => {
  if (!current.id) return toast('Salve o programa antes.', 'bad');
  const btn = $('#btn-analyze');
  btn.disabled = true; btn.textContent = 'Lendo o pacote…';
  const { status, data } = await api('/admin/analyze', { method: 'POST', body: JSON.stringify({ product_id: current.id, apply: true }) });
  btn.disabled = false; btn.textContent = 'Ler pacote e escrever a descrição';
  if (status !== 200) return toast(data.message || 'Não foi possível ler o pacote.', 'bad');
  current = data.product;
  renderLangForm();
  $('#f-code').value = current.code || $('#f-code').value;
  $('#f-platform').value = current.platform || $('#f-platform').value;
  $('#f-category').value = current.category || 'outro';
  toast(`Descrição gerada (${data.analysis.source}) a partir de ${data.analysis.fileCount} arquivos. Revise antes de publicar.`);
  loadProducts();
};

// barra de status: relógio e botão de som
setInterval(() => { const c = $('.clock'); if (c) c.textContent = `${new Date().toISOString().slice(11, 19)} UTC`; }, 1000);
mountToggle($('#sound-toggle'), { on: 'Som ligado', off: 'Som desligado' });
wire(document);
boot();
