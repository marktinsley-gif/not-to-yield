// node tools/tune.mjs [minutes] : computer players with different weights play each other; the winners' weights carry on.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { writeFileSync } from 'node:fs';
import { createGame, play } from '../js/game.js';
import { chooseAction, WEIGHTS } from '../js/bot.js';
import { createRng } from '../js/rng.js';
if (!isMainThread) {
  parentPort.on('message', ({ id, seed, ws }) => {
    const st = createGame({ seed, players: ws.map((_, i) => ({ name: 'P' + i, bot: true })) });
    const rng = createRng('t' + seed);
    let n = 0;
    while (!st.over && n++ < 2500) play(st, chooseAction(st, rng, ws[st.pending.player]));
    const f = st.players.map((p) => p.fame), mean = f.reduce((a, b) => a + b) / 4;
    // A share of the win, plus a little for the margin; unfinished games count against everyone.
    parentPort.postMessage({ id, score: f.map((x, i) => (st.over && st.winners.includes(i) ? 1 / st.winners.length : 0) + (x - mean) / 100 - (st.over ? 0 : 0.5)), turns: st.turnNo / 4, over: st.over });
  });
} else {
  const minutes = +(process.argv[2] ?? 8), keys = Object.keys(WEIGHTS), P = 32, ROUNDS = 6, end = Date.now() + minutes * 6e4;
  const workers = Array.from({ length: Math.max(1, cpus().length) }, () => new Worker(new URL(import.meta.url)));
  let mean = keys.map((k) => Math.log(WEIGHTS[k])), sd = keys.map(() => 0.35), gen = 0;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const obj = (v) => Object.fromEntries(keys.map((k, i) => [k, Math.exp(v[i])]));
  while (Date.now() < end) {
    const pop = Array.from({ length: P }, (_, j) => (j ? mean.map((m, i) => m + sd[i] * gauss()) : [...mean]));
    const score = Array(P).fill(0), jobs = [];
    for (let r = 0; r < ROUNDS; r++) { const o = pop.map((_, i) => i).sort(() => Math.random() - 0.5); for (let i = 0; i < P; i += 4) jobs.push(o.slice(i, i + 4)); }
    let next = 0, turns = 0, over = 0;
    await Promise.all(workers.map((w) => new Promise((done) => {
      const go = () => { if (next >= jobs.length) { w.removeAllListeners('message'); return done(); } const id = next++; w.postMessage({ id, seed: (Math.random() * 1e9) | 0, ws: jobs[id].map((i) => obj(pop[i])) }); };
      w.on('message', (m) => { jobs[m.id].forEach((i, s) => (score[i] += m.score[s])); turns += m.turns; over += m.over ? 1 : 0; go(); });
      go();
    })));
    const elite = pop.map((v, i) => [score[i], v]).sort((a, b) => b[0] - a[0]).slice(0, 9).map((x) => x[1]);
    mean = mean.map((m, i) => 0.3 * m + 0.7 * (elite.reduce((a, v) => a + v[i], 0) / elite.length));
    sd = sd.map((s, i) => Math.max(0.08, 0.4 * s + 0.6 * Math.sqrt(elite.reduce((a, v) => a + (v[i] - mean[i]) ** 2, 0) / elite.length)));
    console.log(++gen, 'turns', (turns / jobs.length).toFixed(0), 'finished', over, '/', jobs.length, JSON.stringify(Object.fromEntries(Object.entries(obj(mean)).map(([k, v]) => [k, +v.toFixed(2)]))));
  }
  writeFileSync('/tmp/tuned.json', JSON.stringify(obj(mean)));
  process.exit(0);
}
