// node tools/powers.mjs [games] [first seed] ['{"Boyd":{"firstPhoto":2}}'] : how strong each explorer's starting power is.
// Four of seven players meet in each game: the six explorers and "Plain", who has no power. Every group of four comes up equally often,
// and seats rotate. Uses every processor; give a multiple of 35 games.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { appendFileSync } from 'node:fs';
import { createGame, play } from '../js/game.js';
import { chooseAction } from '../js/bot.js';
import { createRng } from '../js/rng.js';
import { POWERS } from '../js/powers.js';
const WHO = [...Object.keys(POWERS), 'Plain'];
const groups = []; for (let m = 0; m < 128; m++) { const g = WHO.filter((_, i) => m >> i & 1); if (g.length === 4) groups.push(g); }
if (!isMainThread) {
  parentPort.on('message', (g) => {
    const names = groups[g % 35].map((_, i, l) => l[(i * (Math.floor(g / 35) % 2 ? 3 : 1) + Math.floor(g / 35)) % 4]);
    const st = createGame({ seed: g, settings: { powers: workerData }, players: names.map((name) => ({ name, bot: true, lean: 'steady' })) });
    const rng = createRng('b' + g); let n = 0;
    while (!st.over && n++ < 3000) play(st, chooseAction(st, rng));
    parentPort.postMessage({ g, over: st.over, turns: st.turnNo / 4, players: st.players.map((p) => ({ name: p.name, fame: p.fame, win: st.over && st.winners.includes(p.id) ? 1 / st.winners.length : 0, src: p.src, trips: p.trips, goals: Object.keys(p.goals).length, first: Object.values(p.goals).filter((x) => x === 1).length, kept: p.kept, broken: p.broken })) });
  });
} else {
  const N = +(process.argv[2] ?? 70), s0 = +(process.argv[3] ?? 0), tweak = JSON.parse(process.argv[4] ?? '{"none":0}'), out = [];
  let next = 0;
  await Promise.all(Array.from({ length: cpus().length }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url), { workerData: tweak });
    const go = () => (next < N ? w.postMessage(s0 + next++) : (w.terminate(), done()));
    w.on('error', (e) => { throw e; });
    w.on('message', (r) => { out.push(r); if (process.env.OUT) appendFileSync(process.env.OUT, JSON.stringify(r) + '\n'); go(); });
    go();
  })));
  report(out);
}
/** Fame a power adds: least squares on each game's differences from its own average, with Plain at 0. */
export function report(out) {
  const ok = out.filter((r) => r.over), K = 7, A = Array.from({ length: K }, () => Array(K + 1).fill(0)); let rss = 0;
  const idx = (p) => WHO.indexOf(p.name);
  for (const r of ok) { const m = r.players.reduce((a, p) => a + p.fame, 0) / 4; for (const p of r.players) { const i = idx(p); A[i][K] += p.fame - m; for (const q of r.players) A[i][idx(q)] += (q === p ? 1 : 0) - 0.25; } }
  // Balanced design: every off-diagonal is equal, so the solution is the scaled total.
  const c = A.reduce((a, r, i) => a + r[i], 0) / K, off = (A.reduce((a, r) => a + r.slice(0, K).reduce((x, y) => x + y, 0), 0) - c * K) / (K * (K - 1));
  const est = A.map((r) => r[K] / (c - off)), base = est[6];
  for (const r of ok) { const m = r.players.reduce((a, p) => a + p.fame, 0) / 4, e = r.players.reduce((a, p) => a + est[idx(p)], 0) / 4; for (const p of r.players) rss += (p.fame - m - est[idx(p)] + e) ** 2; }
  const se = Math.sqrt((rss / (ok.length * 3 - 6)) * 2 / (c - off));
  const all = ok.flatMap((r) => r.players), mean = (l, f) => l.reduce((a, x) => a + f(x), 0) / l.length;
  console.log(`${ok.length} games finished of ${out.length}, ${mean(ok, (r) => r.turns).toFixed(0)} turns each. Fame against Plain, give or take ${(2 * se).toFixed(1)}`);
  for (const w of WHO) { const l = all.filter((p) => p.name === w), wr = mean(l, (p) => p.win); console.log(`${w.padEnd(11)} wins ${(100 * wr).toFixed(0)}% ±${(200 * Math.sqrt(wr * (1 - wr) / l.length)).toFixed(0)}  ${(est[WHO.indexOf(w)] - base >= 0 ? '+' : '') + (est[WHO.indexOf(w)] - base).toFixed(1)}  fame ${mean(l, (p) => p.fame).toFixed(0)}  goals ${mean(l, (p) => p.src.goals).toFixed(0)} science ${mean(l, (p) => p.src.science + p.src.sets).toFixed(0)} photos ${mean(l, (p) => p.src.photos).toFixed(0)} promises ${mean(l, (p) => p.src.promises).toFixed(0)}  kept ${mean(l, (p) => p.kept).toFixed(1)} broken ${mean(l, (p) => p.broken).toFixed(1)} trips ${mean(l, (p) => p.trips).toFixed(1)} first at a goal ${mean(l, (p) => p.first).toFixed(2)}`); }
}
