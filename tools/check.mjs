// node tools/check.mjs : rule checks, and whole games with the books balanced after every action.
import assert from 'node:assert/strict';
import { createGame, applyAction, play, MAPS, NEXT, DESTS, SKILLS, goalOf, landings, shipCap, card, IllegalAction, HOME_SPOTS, spotCount } from '../js/game.js';
import { chooseAction } from '../js/bot.js';
import { createRng } from '../js/rng.js';
import { CARDS } from '../js/cards.js';
const ps = ['A', 'B', 'C', 'D'].map((name) => ({ name, bot: true, lean: 'steady' }));
const game = (seed = 1, settings) => createGame({ seed, players: ps, settings });
const refuse = (st, a) => assert.throws(() => applyAction(st, a), IllegalAction);
const at = (st) => st.players[st.pending.player];
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

ok('distances are 9, 14 and 18 by the shortest way, from every landing', () => { for (const [d, len] of [['passage', 9], ['north', 14], ['south', 18]]) for (const l of landings(d)) { const D = { [l]: 1 }, q = [l]; while (q.length) { const k = q.shift(); for (const x of NEXT[d][k]) if (!D[x]) { D[x] = D[k] + 1; q.push(x); } } assert.equal(D[goalOf[d]], len); } });
ok('the Passage always has a way through', () => { for (let s = 0; s < 400; s++) { const t = game(s).maps.passage.tiles, seen = new Set(['lan']), q = ['lan']; while (q.length) for (const x of NEXT.passage[q.shift()]) if (!seen.has(x) && t[x] !== 'blocked') { seen.add(x); q.push(x); } assert(seen.has('goal'), `seed ${s}`); } });
ok('setup', () => { const p = game().players[0]; assert.deepEqual([p.money, p.supplies, p.free, shipCap(game(), p)], [5, 2, 4, 4]); });
ok('a full spot takes only the captain, and the captain only once', () => { let st = game(); const spot = 'recruitment'; st = applyAction(st, { type: 'place', spot }); const p = at(st); st = applyAction(st, { type: 'place', spot }); assert(st.home[spot][1].captain); assert.equal(st.players[p.id].captain, false); });
ok('a new crew member can be placed later the same visit', () => { const st = applyAction(game(), { type: 'place', spot: 'recruitment' }), q = st.players[st.first]; assert.deepEqual([q.crew, q.free, q.money], [5, 4, 1]); });
ok('market prices, sliding and refilling', () => { const st = game(), m = st.sci.market, s2 = applyAction(st, { type: 'place', spot: 'sciMarket', cards: [m[0], m[2]] }); assert.equal(s2.players[st.first].money, 1); assert.deepEqual(s2.sci.market.slice(0, 3), [m[1], m[3], m[4]]); assert.equal(s2.sci.market.length, 5); refuse(st, { type: 'place', spot: 'sciMarket', cards: [m[3], m[4]] }); });
ok('sailing discards the cheapest card, moves the forecast and frees crew', () => { let st = applyAction(game(), { type: 'place', spot: 'oddjobs' }); for (let i = 0; i < 3; i++) st = applyAction(st, { type: 'place', spot: 'oddjobs' }); const s2 = applyAction(st, { type: 'sail', dest: 'south', at: 'eva' }); assert.deepEqual(s2.tech.market.slice(0, 4), st.tech.market.slice(1)); assert.deepEqual(s2.forecast.slice(0, 3), st.forecast.slice(1)); assert.equal(s2.home.oddjobs.length, 3); });
const onIce = (f) => { const st = game(3); st.forecast[0] = { passage: 'calm', north: 'calm', south: 'calm' }; const s2 = applyAction(st, { type: 'sail', dest: 'south', at: 'fra' }), p = s2.players[st.first]; s2.turn = p.id; s2.pending = { player: p.id, kind: 'turn' }; f?.(s2, p); return s2; };
const step = (st, tile, prep) => { const s = onIce((x, p) => { x.maps.south.tiles.a2 = tile; p.supplies = 4; prep?.(x, p); }); let t = applyAction(s, { type: 'place', spot: 'march' }); t = applyAction(t, { type: 'step', to: 'a2' }); if (t.pending.facing) t = applyAction(t, { type: 'step', to: 'a2' }); return t.players[s.turn]; };
ok('terrain costs, and the gear that answers it', () => { assert.equal(step(0, 'clear').supplies, 3); assert.equal(step(0, 'blizzard').supplies, 2); assert.equal(step(0, 'crevasses').supplies, 1); assert.equal(step(0, 'crevasses', (x, p) => p.tech.push('rope-ladder')).supplies, 3); assert.equal(step(0, 'water', (x, p) => (p.trip.primus = 2)).supplies, 4); assert.equal(step(0, 'clear', (x, p) => (p.trip.heavy = true)).supplies, 2); });
ok('bad terrain is shown before paying, and stopping ends the March', () => { const s = onIce((x) => (x.maps.south.tiles.a2 = 'crevasses')); let t = applyAction(applyAction(s, { type: 'place', spot: 'march' }), { type: 'step', to: 'a2' }); assert.equal(t.pending.facing, 'a2'); refuse(t, { type: 'step', to: 'a2' }); t = applyAction(t, { type: 'stop' }); assert(t.maps.south.shown.a2); assert.equal(t.players[s.turn].trip.at, 'fra'); });
ok('somebody else’s depot moves 1 fame, and needs 1 fame', () => { const mk = (f) => onIce((x, p) => { x.maps.south.depots.a2 = (p.id + 1) % 4; x.maps.south.shown.a2 = true; p.fame = f; p.supplies = 0; }); let s = applyAction(mk(2), { type: 'place', spot: 'march' }); s = applyAction(s, { type: 'step', to: 'a2', depot: true }); assert.equal(s.players[s.pending.player].fame, 1); assert.equal(s.players[(s.pending.player + 1) % 4].fame, 1); refuse(applyAction(mk(0), { type: 'place', spot: 'march' }), { type: 'step', to: 'a2', depot: true }); });
ok('landing alone earns no level; going further does, once', () => { const s = onIce(); assert.equal(applyAction(s, { type: 'home' }).players[s.turn].skills.navigation, 0); const u = onIce((x, p) => { p.trip.far = 3; }); refuse(u, { type: 'home' }); const h = applyAction(u, { type: 'home', skill: 'science' }).players[u.turn]; assert.deepEqual([h.skills.science, h.best.south], [1, 3]); });
ok('science cards need the level and the place; a set scores', () => { const s = onIce((x, p) => { p.trip.at = 'a4'; p.hand = ['home-of-the-blizzard']; p.skills.science = 3; p.science = ['new-species', 'fallen-star', 'dead-water']; }); const t = applyAction(s, { type: 'place', spot: 'research', card: 'home-of-the-blizzard' }); assert.equal(t.players[s.turn].fame, 12); const bad = structuredClone(s); bad.players[s.turn].skills.science = 2; refuse(bad, { type: 'place', spot: 'research', card: 'home-of-the-blizzard' }); const wrong = structuredClone(s); wrong.players[s.turn].trip.at = 'a2'; refuse(wrong, { type: 'place', spot: 'research', card: 'home-of-the-blizzard' }); });
ok('goals pay by order and the third ends the game', () => { const s = onIce((x, p) => { p.trip.at = 's17'; p.trip.far = 17; p.supplies = 1; p.goals = { north: 1, passage: 2 }; x.maps.south.finishers = [(p.id + 1) % 4]; }); const a = s.turn; let t = applyAction(applyAction(s, { type: 'place', spot: 'march' }), { type: 'step', to: 'pole' }); assert.equal(t.players[a].fame, 17); assert.equal(t.ending, a); t = applyAction(t, { type: 'stop' }); assert.equal(t.pending.player, a); t = applyAction(t, { type: 'home', skill: 'science' }); assert(t.over); });
ok('photographs pay by publicity', () => { const st = game(), p = at(st); p.photos = [{ n: 2, where: 'x' }, { n: 4, where: 'y' }]; p.skills.publicity = 3; const t = applyAction(st, { type: 'place', spot: 'lecture', photos: { 0: 'fame', 1: 'money' } }).players[p.id]; assert.deepEqual([t.fame, t.money], [3, 13]); });
ok('10 whole games keep the books straight', () => {
  for (let s = 0; s < 10; s++) {
    const st = game(500 + s), rng = createRng(s), copies = CARDS.length * st.S.cardCopies; let k = 0;
    while (!st.over && k++ < 6000) {
      play(st, chooseAction(st, rng));
      const all = [...st.tech.deck, ...st.tech.market, ...st.tech.discard, ...st.sci.deck, ...st.sci.market, ...st.sci.discard, ...st.players.flatMap((p) => [...p.hand, ...p.tech, ...p.science, ...(p.ship ? [p.ship] : [])])];
      assert.equal(all.length, copies); assert.equal(new Set(all).size, copies);
      for (const p of st.players) { assert(p.money >= 0 && p.fame >= 0 && p.supplies >= 0 && p.supplies <= shipCap(st, p) && p.free >= 0 && p.hand.length <= 6); assert.equal(Object.values(p.src).reduce((a, b) => a + b), p.fame); assert(SKILLS.every((x) => p.skills[x] <= 5)); }
      for (const h of HOME_SPOTS) assert(st.home[h].length <= spotCount(st, h) + 4);
    }
    if (!st.over) console.log('   game', 500 + s, 'did not end in 6000 steps');
  }
});
console.log(`${n} checks passed`);
