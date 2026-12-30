// node tools/general.mjs : a health check of the game. Usage: OUT=file node tools/general.mjs '[{"name":"live","n":100,"settings":{},"who":["racer",...]}]'
// Each run's players rotate round the table. Seeds are shared between runs, so they compare like with like.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { appendFileSync } from 'node:fs';
import { createGame, play } from '../js/game.js';
import { chooseAction, weightsFor, WEIGHTS } from '../js/bot.js';
import { createRng } from '../js/rng.js';
/** Strategies: how much more, or less, than an ordinary computer player each one values things. "2" versions are more single-minded. */
const FOCUS = {
  goals: { goal: 1.5, navigation: 1.8, reach: 2, science: 0.6, scienceCards: 0.7, publicity: 0.8, photo: 0.7 },
  goals2: { goal: 2, navigation: 2, reach: 2.5, scienceCards: 0.5, photo: 0.5 },
  science: { science: 1.7, scienceCards: 1.4, goal: 0.7, reach: 0.7, photo: 0.6 },
  science2: { science: 2, scienceCards: 1.8, goal: 0.5, reach: 0.5, photo: 0.4 },
  publicity: { publicity: 2, photo: 1.7, scienceCards: 0.8, science: 0.8, goal: 0.8 },
  publicity2: { publicity: 2.5, photo: 2.5, scienceCards: 0.6, goal: 0.6 },
};
/** "then-goals" and so on play as all-rounders for this many turns each, then turn to that strategy. */
const SWITCH = +(process.env.SWITCH ?? 50);
const weights = (w) => { if (!FOCUS[w]) return weightsFor(w); const W = { ...WEIGHTS }; for (const [k, v] of Object.entries(FOCUS[w])) W[k] = (W[k] ?? 1) * v; return W; };
if (!isMainThread) {
  parentPort.on('message', ({ run, seed }) => {
    // With more than four strategies, every group of four comes up equally often; seats rotate, and the order round the table changes.
    const k = run.who.length, groups = []; for (let m = 0; m < 1 << k; m++) { const g = run.who.filter((_, i) => m >> i & 1); if (g.length === 4) groups.push(g); }
    const g = groups[seed % groups.length], c = Math.floor(seed / groups.length), o = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 3, 2]][Math.floor(c / 4) % 3];
    const who = o.map((_, i) => g[o[(i + c) % 4]]), late = who.map((w) => weights(w.replace('then-', ''))), W = who.map((w, i) => (w.startsWith('then-') ? weights('steady') : late[i]));
    const st = createGame({ seed, settings: run.settings, players: who.map((name) => ({ name, bot: true })) });
    const rng = createRng('g' + seed); let n = 0;
    while (!st.over && n++ < 3000) { const a = chooseAction(st, rng, (st.turnNo / 4 >= SWITCH ? late : W)[st.pending.player]); try { play(st, a); } catch (e) { throw new Error(`${run.name} seed ${seed} turn ${st.turnNo}: ${e.message} ${JSON.stringify(a)} ${JSON.stringify(st.pending)} ${JSON.stringify({ ...st.players[st.pending.player], album: 0, src: 0, uses: 0 })} depots ${JSON.stringify(st.maps)}`); } }
    const half = st.track[Math.floor(st.track.length / 2)] ?? [];
    parentPort.postMessage({ run: run.name, seed, over: st.over, turns: st.turnNo / 4, ender: st.over && st.winners.includes(st.ending), halfWins: st.over && st.winners.includes(half.indexOf(Math.max(...half))), players: st.players.map((p) => ({ who: p.name, seat: (p.id - st.first + 4) % 4, fame: p.fame, win: st.over && st.winners.includes(p.id) ? 1 / st.winners.length : 0, src: p.src, trips: p.trips, goals: p.reached, skills: p.skills, kept: p.kept, broken: p.broken, uses: p.uses, sci: p.science.length, tech: p.tech.length, crew: p.crew })) });
  });
} else {
  const runs = JSON.parse(process.argv[2]), jobs = [];
  for (let s = 1 + (+process.env.FROM || 0); s <= Math.max(...runs.map((r) => r.n)); s++) for (const run of runs) if (s <= run.n && (!run.only || run.only.includes(s))) jobs.push({ run, seed: s });
  await Promise.all(Array.from({ length: cpus().length }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url)), go = () => (jobs.length ? w.postMessage(jobs.shift()) : (w.terminate(), done()));
    w.on('error', (e) => { throw e; });
    w.on('message', (r) => { appendFileSync(process.env.OUT, JSON.stringify(r) + '\n'); go(); });
    go();
  })));
}
