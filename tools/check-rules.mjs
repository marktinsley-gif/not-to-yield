// Plays the worked trip in the rules (js/rules.js) through the real rules, and compares the running totals.
import * as G from '../js/game.js';
import { TRIP, rulesHtml } from '../js/rules.js';
let st = G.createGame({ seed: 3, players: [{ name: 'You' }] });
const p = () => st.players[0], act = (a) => { st = G.applyAction(st, a); };
st.sci.market = ['penguin-geologists', 'arctic-tern', 'coal-on-the-mountain', ...st.sci.market.filter((x) => !['penguin-geologists', 'arctic-tern', 'coal-on-the-mountain'].includes(x))].slice(0, 10);
st.forecast[0].south = 'calm'; st.maps.south.tiles.ere = 'blizzard';
const DO = {
  sponsors: { spot: 'sponsors' }, sciMarket: { spot: 'sciMarket', cards: ['penguin-geologists', 'coal-on-the-mountain'] }, supplies: { spot: 'supplies', n: 2 }, training: { spot: 'training', skill: 'publicity' },
  march: { spot: 'march' }, research: { spot: 'research', card: 'penguin-geologists' }, photograph: { spot: 'photograph' }, camp: { spot: 'camp' }, lecture: { spot: 'lecture', photos: { 0: 'fame' } },
};
for (const [k, name, , want] of TRIP) {
  if (k === 'sail') act({ type: 'sail', dest: 'south', at: 'eva' }); else if (k === 'back') act({ type: 'home', skill: 'navigation' }); else act({ type: 'place', ...DO[k] });
  for (let i = 0; k === 'march' && st.pending.kind === 'march' && i < 3; i++) act(p().trip.at === 'ere' ? { type: 'stop' } : { type: 'step', to: 'ere' });
  const got = { money: p().money, supply: p().supplies, fame: p().fame };
  for (const x in got) if (got[x] !== (want[x] ?? 0)) { console.error(`${name}: the rules say ${x} ${want[x] ?? 0}, the game says ${got[x]}`); process.exitCode = 1; }
}
for (const [k, v] of Object.entries({ turnLimit: 45, sharedEnd: 0, goalsToEnd: 1, photoRule: 0, bestLevels: 2, blockedTiles: 0, manyCrew: 0, marchByNavigation: [1, 2, 3, 4, 5, 6] })) {
  if (/undefined|NaN|\[object|\$\{/.test(rulesHtml({ ...st.S, [k]: v }))) { console.error(`Broken text in the rules with ${k} ${v}`); process.exitCode = 1; }
}
const html = rulesHtml(st.S), bad = html.match(/undefined|NaN|\[object/g);
if (bad) { console.error('Broken text in the rules:', bad); process.exitCode = 1; }
console.log(`Trip played: ${p().fame} fame, ${p().money} money. Page: ${Math.round(html.length / 1024)} KB.`);
