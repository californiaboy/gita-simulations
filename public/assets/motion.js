// Micro-interações do site. Tudo respeita "prefers-reduced-motion":
// quem pediu menos movimento no sistema recebe o conteúdo direto, sem animação.

import { play } from './sound.js';

export const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Sequência de inicialização na barra de status: uma linha só, curta,
 * que termina no texto definitivo. Some para quem pediu menos movimento.
 */
export function bootSequence(el, finalText, steps) {
  if (!el) return;
  if (calm) { el.textContent = finalText; return; }
  const lines = steps && steps.length ? steps : [finalText];
  let i = 0;
  el.classList.add('booting');
  const next = () => {
    if (i >= lines.length) {
      el.textContent = finalText;
      el.classList.remove('booting');
      play('boot');
      return;
    }
    el.textContent = lines[i++];
    setTimeout(next, 260);
  };
  next();
}

/** Revela elementos conforme entram na tela, com escalonamento suave. */
export function revealOnScroll(selector = '[data-reveal]', root = document) {
  const items = [...root.querySelectorAll(selector)];
  if (!items.length) return;
  if (calm || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const delay = Number(el.dataset.revealDelay || 0);
      setTimeout(() => el.classList.add('is-visible'), delay);
      io.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
  items.forEach((el) => io.observe(el));
}

/** Escalona o atraso de revelação de uma lista (cartões do catálogo). */
export function stagger(items, step = 55, max = 6) {
  items.forEach((el, i) => {
    el.dataset.reveal = '';
    el.dataset.revealDelay = String(Math.min(i, max) * step);
  });
}

/** Marca a seção visível no menu — orienta quem rola páginas longas. */
export function trackSections(links) {
  const targets = links
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);
  if (!targets.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.removeAttribute('aria-current'));
      const active = links.find((a) => a.getAttribute('href') === `#${e.target.id}`);
      active?.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-45% 0px -50%' });
  targets.forEach((el) => io.observe(el));
}

/** Feedback tátil breve, quando o aparelho oferece. */
export function buzz(ms = 12) {
  if (!calm && navigator.vibrate) navigator.vibrate(ms);
}

/** Substitui o conteúdo com uma troca suave em vez de piscar. */
export function swap(el, html) {
  if (!el) return;
  if (calm) { el.innerHTML = html; return; }
  el.classList.add('is-swapping');
  setTimeout(() => {
    el.innerHTML = html;
    el.classList.remove('is-swapping');
  }, 130);
}

/** Placeholders enquanto o catálogo carrega — evita a tela vazia. */
export function skeletons(count = 3) {
  return Array.from({ length: count }, () => `
    <div class="card skeleton" aria-hidden="true">
      <span class="sk sk-chip"></span>
      <span class="sk sk-title"></span>
      <span class="sk sk-line"></span>
      <span class="sk sk-line short"></span>
      <span class="sk sk-bar"></span>
    </div>`).join('');
}
