// The parts around the game: sounds, sharing, installing, keeping the screen on, past games and the first-game tour.
import { GAME_NAME } from './settings.js';
import { fullName } from './game.js';

// ---------- sharing ----------
export const canShare = () => typeof navigator.share === 'function';
export function inviteLink(code) { const u = new URL(location.href); u.searchParams.set('table', code); u.hash = ''; return u.href; }
/** Puts a table's code in the address, so a reload offers the same seat again, or takes it out (null). */
export function markTable(code) { const u = new URL(location.href); if (code) u.searchParams.set('table', code); else u.searchParams.delete('table'); history.replaceState(null, '', u); }
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
/** Resolves to 'shared', 'copied', 'cancelled' or 'failed'. */
export async function shareText(text) {
  if (canShare()) { try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; } }
  return (await copyText(text)) ? 'copied' : 'failed';
}

// ---------- sounds, made in the browser ----------
let ctx = null, out = null;
function tone(at, hz, secs, level, to = hz, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + secs * 0.6);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + secs);
  o.connect(g).connect(out); o.start(at); o.stop(at + secs);
}
function noise(at, hz, secs, level, q = 1) {
  const n = Math.round(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.value = level; s.connect(f).connect(g).connect(out); s.start(at);
}
const bell = (at, hz, level) => { tone(at, hz, 1.5, level); tone(at, hz * 2.76, 0.7, level * 0.35); };
const SOUNDS = {
  turn: (t) => { bell(t, 660, 0.28); bell(t + 0.32, 880, 0.24); }, // a ship's bell
  move: (t) => tone(t, 190, 0.12, 0.25, 120),
  march: (t) => [0, 0.2, 0.4].forEach((d) => noise(t + d, 1700, 0.13, 0.5)), // footsteps in snow
  sail: (t) => { noise(t, 420, 1.5, 0.7, 0.6); tone(t + 0.1, 110, 0.9, 0.16, 104, 'triangle'); },
  big: (t) => [523, 659, 784].forEach((hz, i) => tone(t + i * 0.09, hz, 0.5, 0.16)),
  goal: (t) => [392, 523, 659, 784, 1047].forEach((hz, i) => tone(t + i * 0.14, hz, i === 4 ? 1.4 : 0.5, 0.2, hz, 'triangle')),
};
export function sound(name, delay = 0) { if (ctx?.state === 'running') SOUNDS[name](ctx.currentTime + 0.02 + delay); }
/** Browsers allow sound only after a tap or a key press. */
export function installSound(on) {
  const wake = () => { if (!on()) return; if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination); } if (ctx.state !== 'running') ctx.resume(); };
  for (const e of ['pointerup', 'keydown']) document.addEventListener(e, wake);
}

// ---------- keeping the screen on during an online game ----------
let lock = null, wanted = false;
export async function keepAwake(on) {
  wanted = on;
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (wanted && document.visibilityState === 'visible') keepAwake(true); });

// ---------- installing ----------
let prompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
export const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const STEPS = {
  iphone: ['iPhone or iPad', ['Open this page in <b>Safari</b>.', 'Tap <b>Share</b>, a square with an arrow pointing up.', 'Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.']],
  android: ['Android', ['Open this page in <b>Chrome</b>.', 'Tap the <b>three dots</b> at the top right.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.']],
  computer: ['Computer', ['In <b>Chrome</b> or <b>Edge</b>, click the install icon at the right of the address bar.', 'In <b>Safari</b> on a Mac, open the <b>File</b> menu and choose <b>Add to Dock</b>.']],
};
export async function install(open) {
  if (prompt) { const p = prompt; prompt = null; await p.prompt(); return; }
  const ua = navigator.userAgent, mine = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(ua) ? 'android' : 'computer';
  const list = (k) => `<ol>${STEPS[k][1].map((s) => `<li>${s}</li>`).join('')}</ol>`;
  open('Install the game', `<p>It gets its own icon and opens full screen, like any other app.</p><h3>${STEPS[mine][0]}</h3>${list(mine)}${Object.keys(STEPS).filter((k) => k !== mine).map((k) => `<details><summary>${STEPS[k][0]}</summary>${list(k)}</details>`).join('')}`);
}

// ---------- past games, kept on this device ----------
const PAST = 'not-to-yield-past';
export function pastGames() { try { return JSON.parse(localStorage.getItem(PAST)) ?? []; } catch { return []; } }
export function rememberGame(g) {
  const all = pastGames(), i = all.findIndex((x) => x.id === g.id);
  if (i >= 0) all[i] = { ...g, at: all[i].at }; else all.unshift(g);
  try { localStorage.setItem(PAST, JSON.stringify(all.slice(0, 30))); } catch { /* no storage: nothing is kept */ }
}

// ---------- the first-game tour ----------
let step = -1, steps = [], hooks = {};
export function startTour(list, h) { stopTour(); steps = list; hooks = h; step = 0; drawTour(); }
export function stopTour() { step = -1; document.querySelectorAll('.tour,.ring').forEach((e) => e.remove()); }
export const touring = () => step >= 0;
export function placeRing() {
  const ring = document.querySelector('.ring'); if (step < 0 || !ring) return;
  const t = [...document.querySelectorAll(steps[step].sel)].find((e) => e.checkVisibility()), r = t?.getBoundingClientRect();
  ring.style.display = r ? 'block' : 'none';
  if (r) Object.assign(ring.style, { top: `${r.top - 5}px`, left: `${r.left - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` });
}
function drawTour() {
  const s = steps[step], last = step === steps.length - 1;
  hooks.view(s.view);
  if (!document.querySelector('.tour')) document.body.insertAdjacentHTML('beforeend', '<div class="ring"></div><div class="tour" role="dialog" aria-live="polite"></div>');
  document.querySelector('.tour').innerHTML = `<small>${step + 1} of ${steps.length}</small><h3>${s.title}</h3><p>${s.text}</p><div class="row"><button class="btn small" data-tour="end">${last ? 'Close' : 'Skip the tour'}</button>${step ? '<button class="btn small" data-tour="-1">Back</button>' : ''}<button class="btn main small" data-tour="${last ? 'end' : 1}">${last ? 'Play' : 'Next'}</button></div>`;
  const t = [...document.querySelectorAll(s.sel)].find((e) => e.checkVisibility());
  t?.scrollIntoView({ block: 'center' }); placeRing();
  // Keep the words away from what they describe.
  document.querySelector('.tour').classList.toggle('up', !!t && t.getBoundingClientRect().top > innerHeight * 0.45);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-tour]'); if (!b) return;
  e.stopPropagation();
  if (b.dataset.tour === 'end') { stopTour(); hooks.done(); } else { step += +b.dataset.tour; drawTour(); }
}, true);
document.addEventListener('scroll', placeRing, { passive: true, capture: true });
window.addEventListener('resize', placeRing);
export const shareResult = (st) => `${GAME_NAME}: ${st.winners.map((i) => fullName(st.players[i])).join(' and ')} ${st.winners.length > 1 ? 'shared the win' : 'won'}!\n${[...st.players].sort((a, b) => b.fame - a.fame).map((p) => `${fullName(p)}, ${p.fame} fame`).join('\n')}\n${location.origin}${location.pathname}`;
