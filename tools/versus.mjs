// node tools/versus.mjs '{"weight":value}' [games] [seed] : two computer players with changed weights against two without, seats rotating.
import { createGame, play } from '../js/game.js';
import { chooseAction, WEIGHTS } from '../js/bot.js';
import { createRng } from '../js/rng.js';
const W = { ...WEIGHTS, ...JSON.parse(process.argv[2]) }, N = +(process.argv[3] ?? 40), s0 = +(process.argv[4] ?? 1);
let win = 0, diff = 0, done = 0;
for (let g = 0; g < N; g++) {
  const st = createGame({ seed: s0 + (g >> 1), players: [0, 1, 2, 3].map((i) => ({ name: 'P' + i, bot: true })) }), rng = createRng(g), mine = (i) => (i + g) % 2 === 0;
  let n = 0; while (!st.over && n++ < 3000) play(st, chooseAction(st, rng, mine(st.pending.player) ? W : WEIGHTS));
  if (!st.over) continue;
  done++; win += st.winners.filter(mine).length / st.winners.length;
  diff += st.players.reduce((a, p) => a + (mine(p.id) ? p.fame : -p.fame), 0) / 2;
}
console.log(process.argv[2].slice(0, 60), `changed players win ${(100 * win / done).toFixed(0)}% of ${done}, ${(diff / done).toFixed(1)} fame ahead`);
