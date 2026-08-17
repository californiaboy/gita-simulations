// Gita Simulations — API e entrega de arquivos (Cloudflare Worker).
import { analyzePackage } from './analyze.js';
import {
  clearSessionCookie, createSession, hashPassword, requireAdmin, sessionCookie,
  throttleCheck, throttleFail, throttleReset, signToken, verifyPassword, verifyToken,
} from './auth.js';
import { createCheckout, provider, readWebhook } from './payments.js';
import { audit, fail, id, json, now, ok, parseJSON, sha256Hex, slugify, SECURITY_HEADERS } from './utils.js';

const LANGS = ['pt', 'en', 'zh'];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Tudo que não é /api/* é arquivo estático do site.
    if (!path.startsWith('/api/')) {
      const res = await env.ASSETS.fetch(request);
      const headers = new Headers(res.headers);
      Object.entries(SECURITY_HEADERS).forEach(([k, v]) => headers.set(k, v));
      return new Response(res.body, { status: res.status, headers });
    }

    try {
      return await route(request, env, ctx, url);
    } catch (err) {
      console.error('erro', path, err?.stack || err);
      return fail('Falha ao processar a requisição. Tente novamente.', 500, 'internal');
    }
  },
};

async function route(request, env, ctx, url) {
  const p = url.pathname;
  const m = request.method;
  const seg = p.split('/').filter(Boolean); // ['api', ...]

  // ---------------------------------------------------------- público ----
  if (p === '/api/config' && m === 'GET') return getConfig(env);
  if (p === '/api/products' && m === 'GET') return listProducts(env, url);
  if (seg[1] === 'products' && seg[2] && m === 'GET') return getProduct(env, seg[2]);
  if (p === '/api/checkout' && m === 'POST') return startCheckout(request, env, url);
  if (p === '/api/free-link' && m === 'POST') return freeLink(request, env);
  if (seg[1] === 'orders' && seg[3] === 'download' && m === 'GET') return orderDownload(env, seg[2]);
  if (seg[1] === 'download' && seg[2] && m === 'GET') return serveDownload(env, seg[2]);
  if (p === '/api/webhooks/stripe' && m === 'POST') return webhook(request, env, ctx, 'stripe');
  if (p === '/api/webhooks/mercadopago' && m === 'POST') return webhook(request, env, ctx, 'mercadopago');

  // ------------------------------------------------------------ admin ----
  if (p === '/api/admin/bootstrap' && m === 'POST') return bootstrap(request, env);
  if (p === '/api/admin/login' && m === 'POST') return login(request, env);
  if (p === '/api/admin/logout' && m === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
  }

  if (p.startsWith('/api/admin/') && !env.AUTH_SECRET) {
    return fail('Falta cadastrar o segredo AUTH_SECRET no painel do Worker (Settings → Variables and Secrets).', 503, 'no_auth_secret');
  }

  const admin = await requireAdmin(request, env);
  if (p.startsWith('/api/admin/')) {
    if (!admin) return fail('Sessão expirada. Entre novamente.', 401, 'unauthorized');

    if (p === '/api/admin/me' && m === 'GET') return ok({ email: admin.email });
    if (p === '/api/admin/stats' && m === 'GET') return stats(env);
    if (p === '/api/admin/products' && m === 'GET') return adminProducts(env);
    if (p === '/api/admin/products' && m === 'POST') return saveProduct(request, env, admin);
    if (seg[2] === 'products' && seg[3] && m === 'DELETE') return deleteProduct(env, seg[3], admin);
    if (p === '/api/admin/upload' && m === 'PUT') return upload(request, env, url, admin);
    if (p === '/api/admin/analyze' && m === 'POST') return runAnalysis(request, env, admin);
    if (p === '/api/admin/orders' && m === 'GET') return adminOrders(env, url);
    if (p === '/api/admin/settings' && m === 'GET') return getSettings(env);
    if (p === '/api/admin/settings' && m === 'PUT') return putSettings(request, env, admin);
    if (p === '/api/admin/password' && m === 'POST') return changePassword(request, env, admin);
  }

  return fail('Endereço não encontrado.', 404, 'not_found');
}

/**
 * Diagnóstico da instalação. Só informa se cada peça está presente — nunca
 * o conteúdo de um segredo. Serve para o painel guiar quem instalou pelo
 * navegador e esqueceu um passo.
 */
async function setupStatus(env) {
  const out = {
    auth: !!env.AUTH_SECRET,
    bootstrap: !!env.ADMIN_BOOTSTRAP_TOKEN,
    payments: provider(env) === 'mercadopago' ? !!env.MP_ACCESS_TOKEN : !!env.STRIPE_SECRET_KEY,
    storage: !!env.R2,
    analysis: !!env.ANTHROPIC_API_KEY,
    email: !!env.RESEND_API_KEY,
    db: false,
    admin: false,
  };
  try {
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM admins').first();
    out.db = true;
    out.admin = (row?.n || 0) > 0;
  } catch {
    out.db = false;   // banco ainda não migrado
  }
  out.ready = out.db && out.auth;
  return out;
}

// ============================================================== helpers ==
const settingsMap = async (env) => {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries((results || []).map((r) => [r.key, r.value]));
};

async function loadProduct(env, where, value) {
  const product = await env.DB.prepare(`SELECT * FROM products WHERE ${where} = ?`).bind(value).first();
  if (!product) return null;
  const { results } = await env.DB.prepare('SELECT * FROM product_i18n WHERE product_id = ?').bind(product.id).all();
  const i18n = {};
  for (const r of results || []) i18n[r.lang] = { ...r, features: parseJSON(r.features, []) };
  return shape(product, i18n);
}

function shape(row, i18n) {
  return {
    id: row.id, slug: row.slug, code: row.code, kind: row.kind, status: row.status,
    category: row.category || 'outro',
    version: row.version, platform: row.platform, license: row.license,
    price_brl_cents: row.price_brl_cents, price_usd_cents: row.price_usd_cents,
    filename: row.filename, size_bytes: row.size_bytes, sha256: row.sha256,
    has_file: !!row.r2_key, downloads_count: row.downloads_count,
    entry_files: parseJSON(row.entry_files, []), sort_order: row.sort_order,
    updated_at: row.updated_at, i18n,
  };
}

function priceFor(product, lang, rate) {
  if (lang === 'pt') return { amount: product.price_brl_cents, currency: 'BRL' };
  const usd = product.price_usd_cents || Math.round(product.price_brl_cents / (rate || 5.4));
  return { amount: usd, currency: 'USD' };
}

// ============================================================== público ==
async function getConfig(env) {
  const setup = await setupStatus(env);
  const s = setup.db ? await settingsMap(env) : {};
  return ok({
    settings: s,
    setup,
    provider: provider(env),
    contact: s.contact_email || env.CONTACT_EMAIL,
    site: env.SITE_NAME || 'Gita Simulations',
    version: env.SITE_VERSION || '1',
  });
}

async function listProducts(env, url) {
  const kind = url.searchParams.get('kind');
  try {
    await env.DB.prepare('SELECT 1 FROM products LIMIT 1').first();
  } catch {
    return ok({ products: [], usd_rate: 5.4, setup_pending: true });
  }
  const sql = `SELECT * FROM products WHERE status = 'published'${kind ? ' AND kind = ?' : ''} ORDER BY sort_order, created_at DESC`;
  const stmt = kind ? env.DB.prepare(sql).bind(kind) : env.DB.prepare(sql);
  const { results } = await stmt.all();
  const ids = (results || []).map((r) => r.id);
  const i18nAll = {};
  if (ids.length) {
    const q = await env.DB.prepare(`SELECT * FROM product_i18n WHERE product_id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    for (const r of q.results || []) {
      (i18nAll[r.product_id] ||= {})[r.lang] = { ...r, features: parseJSON(r.features, []) };
    }
  }
  const s = await settingsMap(env);
  return ok({ products: (results || []).map((r) => shape(r, i18nAll[r.id] || {})), usd_rate: Number(s.usd_rate || 5.4) });
}

async function getProduct(env, slug) {
  const product = await loadProduct(env, 'slug', slug);
  if (!product || product.status !== 'published') return fail('Programa não encontrado.', 404, 'not_found');
  return ok({ product });
}

async function startCheckout(request, env, url) {
  const body = await request.json().catch(() => ({}));
  const { slug, email, lang = 'pt' } = body;
  if (!slug || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return fail('Informe um e-mail válido para receber o link de download.', 400, 'bad_email');
  }
  const product = await loadProduct(env, 'slug', slug);
  if (!product || product.status !== 'published') return fail('Programa não encontrado.', 404, 'not_found');
  if (product.kind === 'free') return fail('Este programa é gratuito — use o botão de download direto.', 400, 'is_free');
  if (!product.has_file) return fail('Este programa ainda não tem arquivo publicado.', 409, 'no_file');

  const s = await settingsMap(env);
  const { amount, currency } = priceFor(product, lang, Number(s.usd_rate || 5.4));
  if (!amount || amount < 100) return fail('Preço não configurado para este programa.', 409, 'no_price');

  const orderId = id('ord_');
  const order = { id: orderId, email, amount_cents: amount, currency };
  const name = product.i18n[lang]?.name || product.i18n.pt?.name || product.slug;

  const { url: checkoutUrl, ref } = await createCheckout(env, {
    order, product, name,
    successUrl: `${env.SITE_URL || url.origin}/obrigado.html`,
    cancelUrl: `${env.SITE_URL || url.origin}/produto.html?slug=${product.slug}`,
  });

  await env.DB.prepare(
    `INSERT INTO orders (id, product_id, email, lang, amount_cents, currency, provider, provider_ref, status, created_at)
     VALUES (?,?,?,?,?,?,?,?, 'pending', ?)`,
  ).bind(orderId, product.id, email, lang, amount, currency, provider(env), ref, now()).run();

  return ok({ url: checkoutUrl, order_id: orderId });
}

async function webhook(request, env, ctx, which) {
  const raw = await request.text();
  const evt = await readWebhook(env, request, raw, which);
  if (!evt.valid) return fail('Assinatura inválida.', 400, 'bad_signature');
  if (evt.ignore || !evt.orderId) return ok();

  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(evt.orderId).first();
  if (!order) return ok();
  if (order.status === 'paid') return ok();

  if (evt.paid) {
    await env.DB.prepare('UPDATE orders SET status = ?, payment_ref = ?, paid_at = ? WHERE id = ?')
      .bind('paid', evt.paymentRef || '', now(), order.id).run();
    await audit(env, 'webhook', 'order_paid', { order: order.id, provider: which });
    ctx.waitUntil(sendDownloadEmail(env, order));
  }
  return ok();
}

async function makeDownloadToken(env, { productId, orderId, email, ttlHours = 72, maxUses = 5 }) {
  // o valor aleatório garante que dois links criados no mesmo segundo sejam diferentes
  const token = await signToken(env.AUTH_SECRET, { pid: productId, oid: orderId || null, n: id() }, ttlHours * 3600);
  await env.DB.prepare(
    'INSERT INTO downloads (token, order_id, product_id, email, max_uses, uses, expires_at, created_at) VALUES (?,?,?,?,?,0,?,?)',
  ).bind(token, orderId || null, productId, email || null, maxUses, now() + ttlHours * 3600, now()).run();
  return token;
}

async function orderDownload(env, orderId) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
  if (!order) return fail('Pedido não encontrado.', 404, 'not_found');
  if (order.status !== 'paid') return json({ ok: false, code: 'pending', message: 'Pagamento ainda em processamento.' }, 202);

  const existing = await env.DB.prepare('SELECT token FROM downloads WHERE order_id = ? AND expires_at > ? ORDER BY created_at DESC')
    .bind(orderId, now()).first();
  const token = existing?.token || await makeDownloadToken(env, { productId: order.product_id, orderId, email: order.email });
  const product = await loadProduct(env, 'id', order.product_id);
  return ok({ url: `/api/download/${token}`, filename: product?.filename, sha256: product?.sha256, product });
}

async function freeLink(request, env) {
  const { slug, email } = await request.json().catch(() => ({}));
  const product = await loadProduct(env, 'slug', slug);
  if (!product || product.status !== 'published' || product.kind !== 'free') {
    return fail('Programa gratuito não encontrado.', 404, 'not_found');
  }
  if (!product.has_file) return fail('Este programa ainda não tem arquivo publicado.', 409, 'no_file');
  const token = await makeDownloadToken(env, { productId: product.id, email, ttlHours: 24, maxUses: 3 });
  return ok({ url: `/api/download/${token}`, filename: product.filename, sha256: product.sha256 });
}

async function serveDownload(env, token) {
  const payload = await verifyToken(env.AUTH_SECRET, token);
  const row = await env.DB.prepare('SELECT * FROM downloads WHERE token = ?').bind(token).first();
  if (!payload || !row) return fail('Link inválido ou expirado.', 403, 'bad_token');
  if (row.expires_at < now()) return fail('Este link expirou. Peça um novo pelo e-mail de compra.', 403, 'expired');
  if (row.uses >= row.max_uses) return fail('Limite de downloads deste link atingido.', 403, 'used_up');

  const product = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(row.product_id).first();
  if (!product?.r2_key) return fail('Arquivo indisponível.', 404, 'no_file');
  const object = await env.R2.get(product.r2_key);
  if (!object) return fail('Arquivo indisponível.', 404, 'no_file');

  await env.DB.batch([
    env.DB.prepare('UPDATE downloads SET uses = uses + 1 WHERE token = ?').bind(token),
    env.DB.prepare('UPDATE products SET downloads_count = downloads_count + 1 WHERE id = ?').bind(product.id),
  ]);

  return new Response(object.body, {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="${product.filename || 'pacote.tar.gz'}"`,
      'Content-Length': String(product.size_bytes || object.size),
      'Cache-Control': 'private, no-store',
      ...SECURITY_HEADERS,
    },
  });
}

async function sendDownloadEmail(env, order) {
  if (!env.RESEND_API_KEY) return;
  const product = await loadProduct(env, 'id', order.product_id);
  const token = await makeDownloadToken(env, { productId: order.product_id, orderId: order.id, email: order.email });
  const link = `${env.SITE_URL}/api/download/${token}`;
  const name = product?.i18n?.[order.lang]?.name || product?.i18n?.pt?.name || product?.slug;
  const t = {
    pt: { s: `Seu download — ${name}`, b: `Pagamento confirmado. Baixe seu pacote (link válido por 72 horas):` },
    en: { s: `Your download — ${name}`, b: `Payment confirmed. Download your package (link valid for 72 hours):` },
    zh: { s: `您的下载 — ${name}`, b: `付款已确认。请下载您的软件包（链接 72 小时内有效）：` },
  }[order.lang] || {};
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Gita Simulations <no-reply@${new URL(env.SITE_URL).hostname}>`,
      to: [order.email],
      subject: t.s,
      html: `<p>${t.b}</p><p><a href="${link}">${link}</a></p><p>SHA-256: <code>${product?.sha256 || ''}</code></p>`,
    }),
  }).catch((e) => console.error('resend', e.message));
}

// ================================================================ admin ==
async function bootstrap(request, env) {
  const { token, email, password } = await request.json().catch(() => ({}));
  if (!env.ADMIN_BOOTSTRAP_TOKEN) {
    return fail('Falta cadastrar o segredo ADMIN_BOOTSTRAP_TOKEN no painel do Worker.', 503, 'no_bootstrap_token');
  }
  if (token !== env.ADMIN_BOOTSTRAP_TOKEN) return fail('Token de instalação inválido.', 403, 'forbidden');
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM admins').first();
  if (count.n > 0) return fail('Já existe um administrador. Use o login.', 409, 'exists');
  if (!password || password.length < 12) return fail('A senha precisa de pelo menos 12 caracteres.', 400, 'weak');
  const { hash, salt } = await hashPassword(password);
  await env.DB.prepare('INSERT INTO admins (id, email, pass_hash, salt, created_at) VALUES (?,?,?,?,?)')
    .bind(id('adm_'), email.toLowerCase(), hash, salt, now()).run();
  return ok({ message: 'Administrador criado.' });
}

async function login(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const wait = await throttleCheck(env, ip);
  if (wait) return fail(`Muitas tentativas. Tente novamente em ${wait} minuto(s).`, 429, 'throttled');

  const { email, password } = await request.json().catch(() => ({}));
  const admin = await env.DB.prepare('SELECT * FROM admins WHERE email = ?').bind(String(email || '').toLowerCase()).first();
  if (!admin || !(await verifyPassword(password || '', admin.salt, admin.pass_hash))) {
    await throttleFail(env, ip);
    return fail('E-mail ou senha incorretos.', 401, 'bad_login');
  }
  await throttleReset(env, ip);
  await audit(env, admin.email, 'login', { ip });
  return json({ ok: true, email: admin.email }, 200, { 'Set-Cookie': sessionCookie(await createSession(env, admin)) });
}

async function changePassword(request, env, adminSession) {
  const { current, next } = await request.json().catch(() => ({}));
  if (!next || next.length < 12) return fail('A nova senha precisa de pelo menos 12 caracteres.', 400, 'weak');
  const admin = await env.DB.prepare('SELECT * FROM admins WHERE id = ?').bind(adminSession.sub).first();
  if (!admin || !(await verifyPassword(current || '', admin.salt, admin.pass_hash))) return fail('Senha atual incorreta.', 401, 'bad_login');
  const { hash, salt } = await hashPassword(next);
  await env.DB.prepare('UPDATE admins SET pass_hash = ?, salt = ? WHERE id = ?').bind(hash, salt, admin.id).run();
  await audit(env, admin.email, 'password_change', {});
  return ok({ message: 'Senha alterada.' });
}

async function stats(env) {
  const p = await env.DB.prepare("SELECT COUNT(*) AS n FROM products WHERE status='published'").first();
  const d = await env.DB.prepare('SELECT COUNT(*) AS n FROM products').first();
  const o = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS total FROM orders WHERE status='paid'").first();
  const dl = await env.DB.prepare('SELECT COALESCE(SUM(downloads_count),0) AS n FROM products').first();
  return ok({ published: p.n, total: d.n, paid_orders: o.n, revenue_cents: o.total, downloads: dl.n });
}

async function adminProducts(env) {
  const { results } = await env.DB.prepare('SELECT * FROM products ORDER BY sort_order, created_at DESC').all();
  const out = [];
  for (const r of results || []) {
    const q = await env.DB.prepare('SELECT * FROM product_i18n WHERE product_id = ?').bind(r.id).all();
    const i18n = {};
    for (const t of q.results || []) i18n[t.lang] = { ...t, features: parseJSON(t.features, []) };
    out.push(shape(r, i18n));
  }
  return ok({ products: out });
}

async function saveProduct(request, env, admin) {
  const b = await request.json().catch(() => ({}));
  const isNew = !b.id;
  const pid = b.id || id('prd_');
  const slug = slugify(b.slug || b.i18n?.pt?.name || b.i18n?.en?.name || pid);

  if (isNew) {
    await env.DB.prepare(
      `INSERT INTO products (id, slug, code, kind, category, status, version, platform, license,
        price_brl_cents, price_usd_cents, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).bind(pid, slug, b.code || '', b.kind || 'paid', b.category || 'outro', b.status || 'draft', b.version || '1.0.0',
      b.platform || 'Linux x86_64', b.license || '', b.price_brl_cents || 0, b.price_usd_cents || null,
      b.sort_order || 0, now(), now()).run();
  } else {
    await env.DB.prepare(
      `UPDATE products SET slug=?, code=?, kind=?, category=?, status=?, version=?, platform=?, license=?,
        price_brl_cents=?, price_usd_cents=?, sort_order=?, updated_at=? WHERE id=?`,
    ).bind(slug, b.code || '', b.kind || 'paid', b.category || 'outro', b.status || 'draft', b.version || '1.0.0',
      b.platform || '', b.license || '', b.price_brl_cents || 0, b.price_usd_cents || null,
      b.sort_order || 0, now(), pid).run();
  }

  for (const lang of LANGS) {
    const t = b.i18n?.[lang];
    if (!t) continue;
    await env.DB.prepare(
      `INSERT INTO product_i18n (product_id, lang, name, tagline, summary, description, features)
       VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(product_id, lang) DO UPDATE SET name=?, tagline=?, summary=?, description=?, features=?`,
    ).bind(pid, lang, t.name || '', t.tagline || '', t.summary || '', t.description || '', JSON.stringify(t.features || []),
      t.name || '', t.tagline || '', t.summary || '', t.description || '', JSON.stringify(t.features || [])).run();
  }

  await audit(env, admin.email, isNew ? 'product_create' : 'product_update', { pid, slug });
  return ok({ product: await loadProduct(env, 'id', pid) });
}

async function deleteProduct(env, pid, admin) {
  const row = await env.DB.prepare('SELECT r2_key FROM products WHERE id = ?').bind(pid).first();
  if (row?.r2_key) await env.R2.delete(row.r2_key).catch(() => {});
  await env.DB.batch([
    env.DB.prepare('DELETE FROM product_i18n WHERE product_id = ?').bind(pid),
    env.DB.prepare('DELETE FROM downloads WHERE product_id = ?').bind(pid),
    env.DB.prepare('DELETE FROM products WHERE id = ?').bind(pid),
  ]);
  await audit(env, admin.email, 'product_delete', { pid });
  return ok({ message: 'Programa removido.' });
}

async function upload(request, env, url, admin) {
  const pid = url.searchParams.get('product_id');
  const filename = (url.searchParams.get('filename') || 'pacote.tar.gz').replace(/[^\w.\-]/g, '_');
  if (!pid) return fail('Informe o programa antes de enviar o arquivo.', 400, 'no_product');
  if (!/\.(tar\.gz|tgz)$/i.test(filename)) return fail('Envie um arquivo .tar.gz ou .tgz.', 400, 'bad_type');

  const product = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(pid).first();
  if (!product) return fail('Programa não encontrado.', 404, 'not_found');

  const key = `packages/${product.slug}/${Date.now()}-${filename}`;
  const declared = Number(request.headers.get('Content-Length') || 0);
  let size = declared, sha = null;

  if (declared && declared <= 90 * 1024 * 1024) {
    const buf = await request.arrayBuffer();
    size = buf.byteLength;
    sha = await sha256Hex(buf);
    await env.R2.put(key, buf, { httpMetadata: { contentType: 'application/gzip' } });
  } else {
    await env.R2.put(key, request.body, { httpMetadata: { contentType: 'application/gzip' } });
    const head = await env.R2.head(key);
    size = head?.size || declared;
  }

  if (product.r2_key && product.r2_key !== key) await env.R2.delete(product.r2_key).catch(() => {});
  await env.DB.prepare('UPDATE products SET r2_key=?, filename=?, size_bytes=?, sha256=?, updated_at=? WHERE id=?')
    .bind(key, filename, size, sha, now(), pid).run();
  await audit(env, admin.email, 'upload', { pid, filename, size });

  return ok({ filename, size_bytes: size, sha256: sha, analyzable: size <= Number(env.MAX_ANALYZE_MB || 30) * 1024 * 1024 });
}

async function runAnalysis(request, env, admin) {
  const { product_id: pid, apply = true } = await request.json().catch(() => ({}));
  const product = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(pid).first();
  if (!product?.r2_key) return fail('Envie o arquivo .tar.gz antes de gerar o resumo.', 409, 'no_file');

  const limit = Number(env.MAX_ANALYZE_MB || 30) * 1024 * 1024;
  if (product.size_bytes > limit) {
    return fail(`O pacote tem mais de ${env.MAX_ANALYZE_MB || 30} MB. Descreva o programa manualmente ou envie um pacote menor.`, 413, 'too_big');
  }

  const object = await env.R2.get(product.r2_key);
  if (!object) return fail('Arquivo indisponível no armazenamento.', 404, 'no_file');

  let result;
  try {
    result = await analyzePackage(env, await object.arrayBuffer(), product.filename || 'pacote.tar.gz');
  } catch (e) {
    return fail(`Não foi possível ler o pacote: ${e.message}`, 422, 'unreadable');
  }

  await env.DB.prepare('UPDATE products SET analysis_json=?, entry_files=?, updated_at=? WHERE id=?')
    .bind(JSON.stringify(result), JSON.stringify(result.entryFiles || []), now(), pid).run();

  if (apply) {
    for (const lang of LANGS) {
      const t = result[lang];
      if (!t?.name) continue;
      await env.DB.prepare(
        `INSERT INTO product_i18n (product_id, lang, name, tagline, summary, description, features)
         VALUES (?,?,?,?,?,?,?)
         ON CONFLICT(product_id, lang) DO UPDATE SET name=?, tagline=?, summary=?, description=?, features=?`,
      ).bind(pid, lang, t.name, t.tagline || '', t.summary || '', t.description || '', JSON.stringify(t.features || []),
        t.name, t.tagline || '', t.summary || '', t.description || '', JSON.stringify(t.features || [])).run();
    }
    const CATEGORIES = ['cfd', 'fem', 'thermal', 'optics', 'electromagnetics', 'molecular', 'math', 'outro'];
    const cat = CATEGORIES.includes(result.category) ? result.category : 'outro';
    await env.DB.prepare(
      `UPDATE products SET code = COALESCE(NULLIF(code,''), ?), platform = COALESCE(NULLIF(platform,''), ?),
        category = CASE WHEN category IS NULL OR category = '' OR category = 'outro' THEN ? ELSE category END
       WHERE id = ?`,
    ).bind(result.code || '', result.platform || '', cat, pid).run();
  }

  await audit(env, admin.email, 'analyze', { pid, source: result.source });
  return ok({ analysis: result, product: await loadProduct(env, 'id', pid) });
}

async function adminOrders(env, url) {
  const limit = Math.min(Number(url.searchParams.get('limit') || 100), 500);
  const { results } = await env.DB.prepare(
    `SELECT o.*, p.slug FROM orders o LEFT JOIN products p ON p.id = o.product_id
     ORDER BY o.created_at DESC LIMIT ?`,
  ).bind(limit).all();
  return ok({ orders: results || [] });
}

async function getSettings(env) {
  return ok({ settings: await settingsMap(env) });
}

async function putSettings(request, env, admin) {
  const body = await request.json().catch(() => ({}));
  const entries = Object.entries(body.settings || {});
  if (!entries.length) return fail('Nada para salvar.', 400, 'empty');
  await env.DB.batch(entries.map(([k, v]) =>
    env.DB.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=?')
      .bind(k, String(v), String(v))));
  await audit(env, admin.email, 'settings_update', { keys: entries.map(([k]) => k) });
  return ok({ settings: await settingsMap(env) });
}
