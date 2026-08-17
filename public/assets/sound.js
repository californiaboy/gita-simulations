// Efeitos sonoros da Gita Simulations.
// Tudo é sintetizado pela Web Audio API — nenhum arquivo de áudio é baixado.
// Regras: começa desligado, só liga por escolha do visitante, e nunca toca
// antes do primeiro clique (navegadores bloqueiam áudio sem interação).

const KEY = 'gs_sound';
let ctx = null;
let master = null;
let enabled = localStorage.getItem(KEY) === 'on';

function engine() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();

  // filtro suave para os bipes não ficarem estridentes
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 5200;
  filter.Q.value = 0.7;

  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(filter);
  filter.connect(ctx.destination);
  return ctx;
}

/** Um bipe: onda com envelope curto. */
function tone({ freq = 880, to = null, dur = 0.07, type = 'square', gain = 0.05, at = 0 }) {
  const c = engine();
  if (!c) return;
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const amp = c.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);

  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(amp);
  amp.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Estalo curto de ruído — dá textura de equipamento. */
function noise({ dur = 0.05, gain = 0.02, at = 0, cutoff = 2600 }) {
  const c = engine();
  if (!c) return;
  const t = c.currentTime + at;
  const frames = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, frames, c.sampleRate);
  const chan = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) chan[i] = (Math.random() * 2 - 1) * (1 - i / frames);

  const src = c.createBufferSource();
  src.buffer = buffer;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = cutoff;
  const amp = c.createGain();
  amp.gain.value = gain;

  src.connect(bp); bp.connect(amp); amp.connect(master);
  src.start(t);
}

// Vocabulário sonoro: cada som significa uma coisa só.
const VOICES = {
  tap:      () => tone({ freq: 1350, dur: 0.025, gain: 0.028, type: 'square' }),
  move:     () => tone({ freq: 700, to: 980, dur: 0.05, gain: 0.03, type: 'triangle' }),
  select:   () => { tone({ freq: 620, dur: 0.05, gain: 0.045, type: 'square' }); tone({ freq: 930, dur: 0.07, gain: 0.04, at: 0.05, type: 'square' }); },
  ping:     () => { tone({ freq: 1900, dur: 0.16, gain: 0.05, type: 'sine' }); noise({ dur: 0.03, gain: 0.012, cutoff: 3400 }); },
  confirm:  () => { [660, 880, 1320].forEach((f, i) => tone({ freq: f, dur: 0.1, gain: 0.045, at: i * 0.07, type: 'triangle' })); },
  deny:     () => { tone({ freq: 240, to: 130, dur: 0.22, gain: 0.055, type: 'sawtooth' }); noise({ dur: 0.08, gain: 0.02, cutoff: 900 }); },
  transmit: () => { tone({ freq: 380, to: 1500, dur: 0.34, gain: 0.04, type: 'sawtooth' }); noise({ dur: 0.3, gain: 0.01, cutoff: 1800, at: 0.04 }); },
  boot:     () => { tone({ freq: 180, to: 1400, dur: 0.42, gain: 0.035, type: 'triangle' }); tone({ freq: 1400, dur: 0.09, gain: 0.04, at: 0.42, type: 'sine' }); },
  toggle:   () => tone({ freq: 1100, dur: 0.06, gain: 0.04, type: 'square' }),
};

let lastAt = 0;

export function play(name) {
  if (!enabled) return;
  const voice = VOICES[name];
  if (!voice) return;
  // elementos aninhados disparam o mesmo evento várias vezes; um bipe basta
  const gapMs = name === 'tap' || name === 'move' ? 70 : 40;
  const now = performance.now();
  if (now - lastAt < gapMs) return;
  lastAt = now;
  try {
    const c = engine();
    if (c?.state === 'suspended') c.resume();
    voice();
  } catch { /* áudio indisponível não pode quebrar a página */ }
}

export const isOn = () => enabled;

export function setSound(on) {
  enabled = on;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) { engine(); play('toggle'); }
}

/** Botão de som na barra de status. */
export function mountToggle(el, label = { on: 'Som ligado', off: 'Som desligado' }) {
  if (!el) return;
  const paint = () => {
    const l = typeof label === 'function' ? label() : label;
    const text = enabled ? l.on : l.off;
    el.textContent = enabled ? '♪ ON' : '♪ OFF';
    el.setAttribute('aria-pressed', String(enabled));
    el.setAttribute('aria-label', text);
    el.title = text;
  };
  el.onclick = () => { setSound(!enabled); paint(); };
  paint();
  return paint;
}

/** Liga som a um conjunto de elementos sem repetir código nas páginas. */
export function wire(root = document) {
  root.addEventListener('pointerenter', (e) => {
    if (e.target.closest?.('.btn, .card, .blip, .nav .links a')) play('tap');
  }, true);
  root.addEventListener('click', (e) => {
    const el = e.target.closest?.('.btn, .lang-switch button, .tabs button');
    if (el && !el.disabled) play('select');
  }, true);
}
