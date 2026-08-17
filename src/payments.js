// Pagamento com cartão de crédito. Dois provedores prontos: Stripe e Mercado Pago.
// Escolha em wrangler.toml -> PAYMENT_PROVIDER. O dinheiro cai na conta bancária
// cadastrada no painel do provedor (ver docs/02-PAGAMENTOS-INTER.md).

import { hmacHex, timingSafeEqual } from './utils.js';

export function provider(env) {
  return (env.PAYMENT_PROVIDER || 'stripe').toLowerCase();
}

export async function createCheckout(env, { order, product, name, successUrl, cancelUrl }) {
  return provider(env) === 'mercadopago'
    ? mpCreate(env, { order, product, name, successUrl, cancelUrl })
    : stripeCreate(env, { order, product, name, successUrl, cancelUrl });
}

// ---------------------------------------------------------------- Stripe ----
async function stripeCreate(env, { order, name, successUrl, cancelUrl }) {
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', `${successUrl}?order=${order.id}&session={CHECKOUT_SESSION_ID}`);
  form.set('cancel_url', cancelUrl);
  form.set('customer_email', order.email);
  form.set('client_reference_id', order.id);
  form.set('metadata[order_id]', order.id);
  form.set('payment_method_types[0]', 'card');
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', order.currency.toLowerCase());
  form.set('line_items[0][price_data][unit_amount]', String(order.amount_cents));
  form.set('line_items[0][price_data][product_data][name]', name);

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Stripe recusou a criação do checkout.');
  return { url: data.url, ref: data.id };
}

async function stripeVerify(env, request, raw) {
  const sig = request.headers.get('Stripe-Signature') || '';
  const parts = Object.fromEntries(sig.split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1) return null;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return null; // replay
  const expected = await hmacHex(env.STRIPE_WEBHOOK_SECRET, `${parts.t}.${raw}`);
  if (!timingSafeEqual(parts.v1, expected)) return null;
  return JSON.parse(raw);
}

// --------------------------------------------------------- Mercado Pago ----
async function mpCreate(env, { order, name, successUrl, cancelUrl }) {
  const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ title: name, quantity: 1, currency_id: order.currency, unit_price: order.amount_cents / 100 }],
      payer: { email: order.email },
      external_reference: order.id,
      back_urls: { success: `${successUrl}?order=${order.id}`, failure: cancelUrl, pending: cancelUrl },
      auto_return: 'approved',
      notification_url: `${env.SITE_URL}/api/webhooks/mercadopago`,
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }] }, // só cartão
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || 'Mercado Pago recusou a criação do checkout.');
  return { url: data.init_point, ref: data.id };
}

async function mpVerify(env, request) {
  const sig = request.headers.get('x-signature') || '';
  const reqId = request.headers.get('x-request-id') || '';
  const dataId = new URL(request.url).searchParams.get('data.id') || '';
  const parts = Object.fromEntries(sig.split(',').map((p) => p.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  const expected = await hmacHex(env.MP_WEBHOOK_SECRET, `id:${dataId};request-id:${reqId};ts:${parts.ts};`);
  return timingSafeEqual(parts.v1, expected);
}

/**
 * Normaliza o webhook dos dois provedores em: { orderId, paid, paymentRef }
 */
export async function readWebhook(env, request, raw, which) {
  if (which === 'stripe') {
    const event = await stripeVerify(env, request, raw);
    if (!event) return { valid: false };
    if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') {
      return { valid: true, ignore: true };
    }
    const s = event.data.object;
    return {
      valid: true,
      orderId: s.metadata?.order_id || s.client_reference_id,
      paid: s.payment_status === 'paid',
      paymentRef: s.payment_intent,
      email: s.customer_details?.email || s.customer_email,
    };
  }

  // Mercado Pago
  if (!(await mpVerify(env, request))) return { valid: false };
  const body = JSON.parse(raw || '{}');
  const paymentId = body?.data?.id || new URL(request.url).searchParams.get('data.id');
  if (!paymentId) return { valid: true, ignore: true };
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  });
  const p = await res.json();
  return {
    valid: true,
    orderId: p.external_reference,
    paid: p.status === 'approved',
    paymentRef: String(p.id),
    email: p.payer?.email,
  };
}
