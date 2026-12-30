// node tools/sim.mjs [games] [first seed] [json settings] [leanings, comma separated]
import { createGame, play, SKILLS, HOME_SPOTS, spotCount, SPOT_NAMES } from '../js/game.js';
import { chooseAction } from '../js/bot.js';
import { createRng } from '../js/rng.js';
import { DEFAULTS, setPath } from '../js/settings.js';
const N = +(process.argv[2] ?? 20), seed0 = +(process.argv[3] ?? 1);
const S = structuredClone(DEFAULTS);
for (const [k, v] of Object.entries(JSON.parse(process.argv[4] ?? '{}'))) setPath(S, k, v);
const leans = (process.argv[5] ?? 'steady,steady,steady,steady').split(',');
const A = {}, add = (k, v) => ((A[k] ??= []).push(v));
const avg = (k) => (A[k] ?? []).reduce((a, b) => a + b, 0) / Math.max(1, (A[k] ?? []).length);
const wins = {}, played = {};
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const order = leans.map((_, i) => leans[(i + g) % leans.length]);
  const st = createGame({ seed: seed0 + g, settings: S, players: order.map((l, i) => ({ name: 'P' + i, bot: true, lean: l })) });
  const rng = createRng(`b${seed0 + g}`);
  let steps = 0;
  while (!st.over && steps++ < 3000) {
    if (st.pending.kind === 'turn') {
      const p = st.players[st.turn];
      if (!p.trip && p.free) for (const k of HOME_SPOTS) if (k !== 'oddjobs') add('full:' + k, st.home[k].length >= spotCount(st, k) ? 1 : 0);
      if (p.trip && p.free) for (const k of ['research', 'photograph', 'depot']) add('full:' + k, st.ice[k].length >= spotCount(st, k) ? 1 : 0);
    }
    const a = chooseAction(st, rng);
    if (process.env.TRACE) console.log(st.players[st.pending.player].name, JSON.stringify(a));
    play(st, a);
  }
  if (process.env.LOG) for (const l of st.log) console.log(l.p === null ? '' : st.players[l.p].name, l.t);
  if (!st.over) { add('unfinished', 1); console.log('unfinished', seed0 + g, st.players.map((p) => [p.fame, Object.keys(p.goals).length, p.trips]).join(' | ')); continue; }
  const f = st.players.map((p) => p.fame).sort((a, b) => b - a);
  add('win score', f[0]); add('last score', f[3]); add('margin', f[0] - f[1]);
  if (process.env.EACH) console.log('GAME', st.players[0].turns, st.players.map((p) => p.trips).join(), st.players.map((p) => p.fame).join());
  { const f = {}; for (const p of st.players) for (const r of p.reached) f[r.d] = Math.min(f[r.d] ?? 1e9, r.turn); for (const d in f) add('first at ' + d, f[d]); const o = Object.values(f).sort((a, b) => a - b); o.forEach((x, i) => add(`goals reached ${i + 1} by`, x)); }
  add('sci sets', st.sci.sets ?? 1); add('known on show at end', st.players.reduce((s, p) => s + st.sci.market.filter((r) => p.science.some((x) => x.split('#')[0] === r.split('#')[0])).length, 0) / 4);
  add('ender wins', st.winners.includes(st.ending) ? 1 : 0);
  for (const p of st.players) {
    add('turns', p.turns); add('trips', p.trips); add('goals', Object.keys(p.goals).length); add('fame', p.fame); add('crew', p.crew); add('money left', p.money); add('photos unused', p.photos.length);
    for (const k in p.src) add('src:' + k, p.src[k]);
    for (const k of SKILLS) { add('skill:' + k, p.skills[k]); if (st.winners.includes(p.id)) add('winner skill:' + k, p.skills[k]); }
    for (const k in SPOT_NAMES) add('use:' + k, p.uses[k] ?? 0);
    add('use:spend', p.uses.spend ?? 0); add('sci cards', p.science.length); add('sci repeats', p.science.length - new Set(p.science.map((r) => r.split('#')[0])).size); add('any repeat', p.science.length > new Set(p.science.map((r) => r.split('#')[0])).size ? 1 : 0); add('tech cards', p.tech.length);
    played[p.lean] = (played[p.lean] ?? 0) + 1; if (st.winners.includes(p.id)) wins[p.lean] = (wins[p.lean] ?? 0) + 1 / st.winners.length;
    add('fame of ' + p.lean, p.fame);
    p.reached.forEach((r, i) => { add(`goal ${i + 1} at turn`, r.turn); if (!i) add('first goal ' + r.d, 1); });
  }
}
console.log(Object.keys(A).sort().map((k) => `${k} ${k.startsWith('first') ? A[k].length : avg(k).toFixed(2)}`).join('\n'));
console.log('wins', Object.entries(wins).map(([k, v]) => `${k} ${(100 * v / played[k]).toFixed(0)}%`).join(', '), `${((Date.now() - t0) / N / 1000).toFixed(2)}s a game`);
