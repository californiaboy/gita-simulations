import { CATEGORIES, DICT, LANGS, detectLang } from './i18n.js';
import { play, mountToggle, wire } from './sound.js';
import { bootSequence, revealOnScroll, stagger, trackSections, swap, skeletons, buzz } from './motion.js';

let LANG = detectLang();
let CONFIG = { settings: {} };
let CACHE = null;

const t = (k) => DICT[LANG][k] || DICT.pt[k] || k;

const params = new URLSearchParams(location.search);
const FILTERS = {
  q: params.get('q') || '',
  cat: params.get('cat') || 'all',
  kind: params.get('kind') || 'all',
  sort: params.get('sort') || 'relevance',
};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const api = async (path, opts) => {
  const res = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...opts });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function money(cents, currency) {
  const locale = currency === 'BRL' ? 'pt-BR' : LANG === 'zh' ? 'zh-CN' : 'en-US';
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format((cents || 0) / 100);
}

function size(bytes) {
  if (!bytes) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i > 0 && n < 10 ? 1 : 0)} ${u[i]}`;
}

const priceOf = (p) => (LANG === 'pt'
  ? { cents: p.price_brl_cents, cur: 'BRL' }
  : { cents: p.price_usd_cents || Math.round(p.price_brl_cents / (CONFIG.usd_rate || 5.4)), cur: 'USD' });

const tr = (p) => p.i18n?.[LANG] || p.i18n?.en || p.i18n?.pt || {};

/** Ignora acentos e caixa: "termica" encontra "Térmica". */
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texto onde a busca procura: nome, frase, resumo, código e slug, em todos os idiomas. */
function haystack(p) {
  if (p._hay) return p._hay;
  const parts = [p.slug, p.code, p.version, p.platform];
  for (const l of ['pt', 'en', 'zh']) {
    const i = p.i18n?.[l];
    if (i) parts.push(i.name, i.tagline, i.summary, (i.features || []).join(' '));
  }
  p._hay = fold(parts.filter(Boolean).join(' '));
  return p._hay;
}

/** Destaca o trecho encontrado, sem quebrar o escape de HTML. */
function mark(text, q) {
  const safe = esc(text);
  if (!q) return safe;
  const needle = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    return safe.replace(new RegExp(`(${needle})`, 'gi'), '<mark>$1</mark>');
  } catch { return safe; }
}

/** Pontuação simples: acerto no nome vale mais que acerto no resumo. */
function score(p, q) {
  if (!q) return 0;
  const info = tr(p);
  const name = fold(info.name || p.slug);
  let s = 0;
  if (name.startsWith(q)) s += 100;
  else if (name.includes(q)) s += 60;
  if (fold(p.code).includes(q)) s += 40;
  if (fold(info.tagline).includes(q)) s += 20;
  if (haystack(p).includes(q)) s += 10;
  return s;
}

function applyFilters(list) {
  const q = fold(FILTERS.q.trim());
  let out = list.filter((p) => {
    if (FILTERS.cat !== 'all' && (p.category || 'outro') !== FILTERS.cat) return false;
    if (q && !haystack(p).includes(q)) return false;
    return true;
  });

  const cmpName = (a, b) => (tr(a).name || a.slug).localeCompare(tr(b).name || b.slug, LANG === 'zh' ? 'zh' : LANG);
  const cents = (p) => (p.kind === 'free' ? -1 : priceOf(p).cents || 0);

  const sorters = {
    relevance: (a, b) => (q ? score(b, q) - score(a, q) : 0) || (a.sort_order - b.sort_order) || cmpName(a, b),
    name: cmpName,
    newest: (a, b) => (b.updated_at || 0) - (a.updated_at || 0),
    cheapest: (a, b) => cents(a) - cents(b),
    priciest: (a, b) => cents(b) - cents(a),
    downloads: (a, b) => (b.downloads_count || 0) - (a.downloads_count || 0),
  };
  return out.sort(sorters[FILTERS.sort] || sorters.relevance);
}

/** Guarda os filtros na URL: o link compartilhado reabre a mesma busca. */
function syncUrl() {
  const u = new URLSearchParams();
  if (FILTERS.q.trim()) u.set('q', FILTERS.q.trim());
  if (FILTERS.cat !== 'all') u.set('cat', FILTERS.cat);
  if (FILTERS.kind !== 'all') u.set('kind', FILTERS.kind);
  if (FILTERS.sort !== 'relevance') u.set('sort', FILTERS.sort);
  const qs = u.toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
}

const isFiltering = () => FILTERS.q.trim() || FILTERS.cat !== 'all' || FILTERS.kind !== 'all';

// --------------------------------------------------------------- idioma ----
function applyLang() {
  document.documentElement.lang = { pt: 'pt-BR', en: 'en-US', zh: 'zh-CN' }[LANG];
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $$('.lang-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
  $$('[data-setting]').forEach((el) => {
    const v = CONFIG.settings[`${el.dataset.setting}_${LANG}`] ?? CONFIG.settings[el.dataset.setting];
    if (v) el.textContent = v;
  });
  if (SOUND_LABEL) SOUND_LABEL();
}

function setLang(lang) {
  if (lang === LANG) return;
  LANG = lang;
  localStorage.setItem('gs_lang', lang);
  play('move');
  applyLang();
  document.dispatchEvent(new CustomEvent('langchange'));
}

// ------------------------------------------------------ barra de status ----
let SOUND_LABEL = null;

function mountChrome() {
  $$('.lang-switch').forEach((box) => {
    box.innerHTML = Object.entries(LANGS)
      .map(([k, label]) => `<button type="button" data-lang="${k}" aria-pressed="${k === LANG}">${label}</button>`).join('');
    box.onclick = (e) => { const b = e.target.closest('button'); if (b) setLang(b.dataset.lang); };
  });

  SOUND_LABEL = mountToggle($('#sound-toggle'), () => ({ on: t('sound.on'), off: t('sound.off') }));

  const clock = $('.clock');
  if (clock) {
    const tick = () => { clock.textContent = `${new Date().toISOString().slice(11, 19)} UTC`; };
    tick(); setInterval(tick, 1000);
  }

  bootSequence($('#status-text'), t('bar.station'), [t('boot.link'), t('boot.keys'), t('boot.catalog')]);
  wire(document);
  trackSections($$('.nav .links a[href^="#"]'));
}

// -------------------------------------------------------------- cartões ----
function card(p) {
  const info = tr(p);
  const free = p.kind === 'free';
  const { cents, cur } = priceOf(p);
  return `
  <article class="card ${free ? 'free' : ''}">
    <div class="card-top">
      <span class="chip ${free ? 'free' : 'paid'}">${free ? t('card.free') : t('card.paid')}</span>
      ${p.code ? `<span class="chip">${esc(p.code)}</span>` : ''}
      <span class="chip cat">${t(`cat.${p.category || 'outro'}`)}</span>
    </div>
    <h3>${mark(info.name || p.slug, FILTERS.q.trim())}</h3>
    <p class="tagline">${mark(info.tagline || (info.summary || '').slice(0, 120), FILTERS.q.trim())}</p>
    <div class="telemetry">
      <div><span class="k">${t('tel.version')}</span><span class="v">${esc(p.version || '—')}</span></div>
      <div><span class="k">${t('tel.size')}</span><span class="v">${size(p.size_bytes)}</span></div>
      <div><span class="k">${t('tel.downloads')}</span><span class="v">${p.downloads_count || 0}</span></div>
    </div>
    <div class="card-foot">
      <span class="price">${free ? t('card.free') : `${money(cents, cur)}<small> ${cur}</small>`}</span>
      <a class="btn ${free ? 'go' : ''}" href="/produto.html?slug=${encodeURIComponent(p.slug)}&lang=${LANG}">${t('card.details')}</a>
    </div>
  </article>`;
}

function toolbar() {
  const cats = ['all', ...CATEGORIES];
  const sorts = ['relevance', 'name', 'newest', 'cheapest', 'priciest', 'downloads'];
  return `
  <div class="toolbar" role="search">
    <div class="search-wrap">
      <span class="search-ico" aria-hidden="true">⌕</span>
      <input type="search" id="f-q" value="${esc(FILTERS.q)}"
             aria-label="${t('filter.search')}" placeholder="${t('filter.searchph')}">
      <kbd class="hint">/</kbd>
    </div>
    <div class="seg" role="group" aria-label="${t('filter.search')}">
      ${['all', 'paid', 'free'].map((k) => `
        <button type="button" data-kind="${k}" aria-pressed="${FILTERS.kind === k}">${t(`filter.${k}`)}</button>`).join('')}
    </div>
    <label class="pick"><span class="sr">${t('cat.all')}</span>
      <select id="f-cat">${cats.map((c) => `<option value="${c}" ${FILTERS.cat === c ? 'selected' : ''}>${t(`cat.${c}`)}</option>`).join('')}</select>
    </label>
    <label class="pick"><span class="sr">${t('filter.sort')}</span>
      <select id="f-sort">${sorts.map((k) => `<option value="${k}" ${FILTERS.sort === k ? 'selected' : ''}>${t(`sort.${k}`)}</option>`).join('')}</select>
    </label>
    <button type="button" class="btn sm ghost" id="f-clear" ${isFiltering() ? '' : 'hidden'}>${t('filter.clear')}</button>
  </div>`;
}

let searchTimer = null;

function bindToolbar(onChange) {
  const box = $('#f-q');
  if (box) {
    box.oninput = () => {                       // espera a digitação parar
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { FILTERS.q = box.value; onChange(); }, 220);
    };
    box.onkeydown = (e) => {
      if (e.key === 'Escape') { box.value = ''; FILTERS.q = ''; onChange(); }
    };
  }
  $$('.seg [data-kind]').forEach((b) => {
    b.onclick = () => { FILTERS.kind = b.dataset.kind; play('move'); onChange(); };
  });
  const cat = $('#f-cat');
  if (cat) cat.onchange = () => { FILTERS.cat = cat.value; play('move'); onChange(); };
  const sort = $('#f-sort');
  if (sort) sort.onchange = () => { FILTERS.sort = sort.value; play('move'); onChange(); };
  const clear = $('#f-clear');
  if (clear) clear.onclick = () => {
    FILTERS.q = ''; FILTERS.cat = 'all'; FILTERS.kind = 'all'; FILTERS.sort = 'relevance';
    play('move'); onChange();
  };
}

// atalho de teclado: "/" leva direto à busca
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const box = $('#f-q');
  if (box) { e.preventDefault(); box.focus(); box.select(); play('tap'); }
});

// posições fixas dentro do círculo: espiral estável, sem sobreposição
function blipSpot(i, total) {
  const angle = i * 2.399963 + 0.6;               // ângulo áureo
  const radius = 14 + (Math.sqrt((i + 0.6) / Math.max(total, 4)) * 30);
  return { x: 50 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius };
}

function paintRadar(products) {
  const radar = $('.radar');
  if (!radar) return;
  $$('.blip', radar).forEach((b) => b.remove());
  products.slice(0, 12).forEach((p, i) => {
    const { x, y } = blipSpot(i, products.length);
    const a = document.createElement('a');
    a.className = `blip ${p.kind === 'free' ? 'free' : 'paid'}`;
    a.href = `/produto.html?slug=${encodeURIComponent(p.slug)}&lang=${LANG}`;
    a.style.left = `${x}%`;
    a.style.top = `${y}%`;
    a.style.animationDelay = `${(i % 6) * 0.45}s`;
    a.innerHTML = `<span class="label">${esc(tr(p).name || p.slug)}</span>`;
    a.setAttribute('aria-label', tr(p).name || p.slug);
    a.addEventListener('pointerenter', () => { play('ping'); buzz(8); });
    radar.appendChild(a);
  });
  const count = $('#radar-count');
  if (count) count.textContent = products.length;
}

async function loadHome() {
  const cat = $('#catalog-grid');
  const fre = $('#free-grid');
  if (!CACHE) { cat.innerHTML = skeletons(3); fre.innerHTML = skeletons(2); }

  const { data } = CACHE ? { data: CACHE } : await api('/products');
  CACHE = data;
  CONFIG.usd_rate = data.usd_rate;

  const bar = $('#toolbar');
  if (bar) { bar.innerHTML = toolbar(); bindToolbar(paint); }
  paint();
}

let lastEmpty = false;

function paint() {
  const all = CACHE?.products || [];
  const cat = $('#catalog-grid');
  const fre = $('#free-grid');
  const paid = applyFilters(all.filter((p) => p.kind !== 'free'));
  const free = applyFilters(all.filter((p) => p.kind === 'free'));

  const showPaid = FILTERS.kind !== 'free';
  const showFree = FILTERS.kind !== 'paid';
  $('#catalog').hidden = !showPaid;
  $('#free').hidden = !showFree;

  const none = `<p class="empty">${t('filter.none')}</p>`;
  cat.innerHTML = paid.length ? paid.map(card).join('') : (isFiltering() ? none : `<p class="empty">${t('empty.catalog')}</p>`);
  fre.innerHTML = free.length ? free.map(card).join('') : (isFiltering() ? none : `<p class="empty">${t('empty.free')}</p>`);

  // contadores nos cabeçalhos das seções
  const total = (showPaid ? paid.length : 0) + (showFree ? free.length : 0);
  const cCount = $('#catalog-count');
  const fCount = $('#free-count');
  if (cCount) cCount.textContent = isFiltering() ? `${paid.length} ${t('filter.results')}` : t('catalog.meta');
  if (fCount) fCount.textContent = isFiltering() ? `${free.length} ${t('filter.results')}` : t('free.meta');

  const clear = $('#f-clear');
  if (clear) clear.hidden = !isFiltering();

  // som só na transição para "nada encontrado", não a cada tecla
  if (isFiltering() && total === 0 && !lastEmpty) play('deny');
  lastEmpty = isFiltering() && total === 0;

  stagger($$('.card', cat));
  stagger($$('.card', fre));
  revealOnScroll();

  // o radar acompanha o filtro: ele mostra o que está sendo procurado
  const visible = [...(showPaid ? paid : []), ...(showFree ? free : [])];
  paintRadar(visible.length || isFiltering() ? visible : all);
  syncUrl();
}

// ------------------------------------------------------- página produto ----
async function loadProduct() {
  const slug = new URLSearchParams(location.search).get('slug');
  const root = $('#product');
  const { status, data } = await api(`/products/${encodeURIComponent(slug)}`);
  if (status !== 200 || !data.product) {
    swap(root, `<p class="empty">${t('product.notfound')}</p>`);
    return;
  }
  const p = data.product;
  const info = tr(p);
  const free = p.kind === 'free';
  const { cents, cur } = priceOf(p);
  document.title = `${info.name || p.slug} — Gita Simulations`;

  swap(root, `
  <div class="detail">
    <div data-reveal>
      <div class="eyebrow">${esc(p.code || p.slug)}</div>
      <h1>${esc(info.name || p.slug)}</h1>
      <p class="lede">${esc(info.tagline || '')}</p>
      <div class="telemetry" style="max-width:520px;margin:1.6rem 0">
        <div><span class="k">${t('tel.version')}</span><span class="v">${esc(p.version || '—')}</span></div>
        <div><span class="k">${t('tel.size')}</span><span class="v">${size(p.size_bytes)}</span></div>
        <div><span class="k">${t('tel.platform')}</span><span class="v">${esc(p.platform || '—')}</span></div>
      </div>
      <div class="prose">
        <h4>${t('product.about')}</h4>
        <p>${esc(info.summary || '')}</p>
        ${(info.description || '').split('\n').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}
        ${info.features?.length ? `<h4>${t('product.features')}</h4><ul class="features">${info.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      </div>
    </div>
    <aside class="panel buybox" data-reveal data-reveal-delay="90">
      <h4>${free ? t('product.freebox') : t('product.buybox')}</h4>
      <p class="price" style="font-size:1.9rem">${free ? t('card.free') : `${money(cents, cur)}<small> ${cur}</small>`}</p>
      <label class="field"><span>${t('product.email')}</span>
        <input type="email" id="email" autocomplete="email" placeholder="voce@exemplo.com" ${free ? '' : 'required'}>
      </label>
      <button class="btn block ${free ? 'go' : 'primary'}" id="action">${free ? t('product.getfree') : t('product.buynow')}</button>
      <p style="font-size:.8rem;color:var(--ink-dim);margin-top:.8rem">${free ? t('product.included') : t('product.emailhelp')}</p>
      <div id="out"></div>
      ${p.sha256 ? `<p class="hash" style="margin-top:1rem">SHA-256<br>${esc(p.sha256)}</p>` : ''}
    </aside>
  </div>`);

  setTimeout(() => {
    revealOnScroll();
    $('#action').onclick = () => (free ? getFree(p) : buy(p));
  }, 150);
}

const problem = (msg) => `<p class="notice problem" style="margin-top:1rem"><span class="label">!</span>${esc(msg)}</p>`;

async function buy(p) {
  const email = $('#email').value.trim();
  const btn = $('#action');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    play('deny'); buzz(30);
    $('#out').innerHTML = problem(t('product.emailhelp'));
    $('#email').focus();
    return;
  }
  play('transmit');
  btn.disabled = true; btn.textContent = t('loading');
  const { status, data } = await api('/checkout', { method: 'POST', body: JSON.stringify({ slug: p.slug, email, lang: LANG }) });
  if (status === 200 && data.url) { location.href = data.url; return; }
  play('deny');
  btn.disabled = false; btn.textContent = t('product.buynow');
  $('#out').innerHTML = problem(data.message || t('error.generic'));
}

async function getFree(p) {
  const btn = $('#action');
  btn.disabled = true; btn.textContent = t('loading');
  const { status, data } = await api('/free-link', { method: 'POST', body: JSON.stringify({ slug: p.slug, email: $('#email').value.trim() }) });
  btn.disabled = false; btn.textContent = t('product.getfree');
  if (status === 200) {
    play('confirm'); buzz(18);
    $('#out').innerHTML = `<p class="notice" style="margin-top:1rem"><a class="btn go block" href="${data.url}">${t('thanks.download')}</a></p>`;
  } else {
    play('deny');
    $('#out').innerHTML = problem(data.message || t('error.generic'));
  }
}

// -------------------------------------------------------- pós-pagamento ----
async function loadThanks() {
  const orderId = new URLSearchParams(location.search).get('order');
  const root = $('#thanks');
  if (!orderId) { root.innerHTML = `<p class="empty">${t('thanks.failed')}</p>`; return; }
  root.innerHTML = `<p class="empty">${t('thanks.wait')}</p>`;

  const poll = async (tries = 0) => {
    const { status, data } = await api(`/orders/${encodeURIComponent(orderId)}/download`);
    if (status === 200 && data.url) {
      play('confirm'); buzz(22);
      swap(root, `
        <div data-reveal>
          <div class="eyebrow">${esc(orderId)}</div>
          <h1>${t('thanks.title')}</h1>
          <p class="lede">${t('thanks.valid')}</p>
          <p style="margin-top:1.8rem"><a class="btn go" href="${data.url}">${t('thanks.download')} — ${esc(data.filename || '')}</a></p>
          ${data.sha256 ? `<p class="hash" style="margin-top:1.6rem">${t('thanks.verify')}<br>sha256sum ${esc(data.filename || '')}<br>${esc(data.sha256)}</p>` : ''}
        </div>`);
      setTimeout(revealOnScroll, 150);
      return;
    }
    if (status === 202 && tries < 20) {
      root.innerHTML = `<p class="notice">${t('thanks.pending')}</p>`;
      setTimeout(() => poll(tries + 1), 3000);
      return;
    }
    if (status !== 202) { play('deny'); root.innerHTML = `<p class="empty">${t('thanks.failed')}</p>`; }
  };
  poll();
}

// ---------------------------------------------------------------- início ----
(async function init() {
  mountChrome();
  const { data } = await api('/config');
  CONFIG = { ...CONFIG, ...data };
  const tag = $('#site-version');
  if (tag && CONFIG.version) tag.textContent = `v${CONFIG.version}`;
  applyLang();

  const page = document.body.dataset.page;
  const render = { home: loadHome, product: loadProduct, thanks: loadThanks }[page];
  if (render) {
    await render();
    document.addEventListener('langchange', render);
  }
  document.addEventListener('langchange', applyLang);
  revealOnScroll();
})();
