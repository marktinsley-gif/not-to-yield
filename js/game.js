// The rules. createGame(setup) makes a state; applyAction(state, action) returns the
// next state or throws IllegalAction. Nothing here knows about the screen.
import { createRng, nextFloat, nextInt, shuffle } from './rng.js';
import { MAPS } from './maps.js';
import { CARDS } from './cards.js';
import { DEFAULTS } from './settings.js';
import { POWERS, power } from './powers.js';
import { PROMISES, promise, freshTrack, isKept } from './promises.js';

export { MAPS };
export class IllegalAction extends Error {}
const no = (m) => { throw new IllegalAction(m); };

export const DESTS = ['passage', 'north', 'south'];
export const SKILLS = ['navigation', 'science', 'publicity'];
export const FIELDS = ['Weather and magnetism', 'Wildlife', 'Rocks and fossils', 'Maps and oceans'];
export const TERRAIN = { clear: 'Clear', blizzard: 'Blizzard', crevasses: 'Crevasses', water: 'Open water', blocked: 'Blocked by ice' };
export const WEATHER = { fair: 'Fair winds', calm: 'Calm', storm: 'Storm', ice: 'Heavy ice' };
export const HOME_SPOTS = ['sponsors', 'supplies', 'techMarket', 'sciMarket', 'workshop', 'training', 'recruitment', 'lecture', 'oddjobs'];
export const ICE_SPOTS = ['march', 'research', 'photograph', 'depot', 'camp'];
export const SPOT_NAMES = {
  sponsors: 'Sponsors', supplies: 'Supplies', techMarket: 'Technology market', sciMarket: 'Science market', workshop: 'Workshop', training: 'Training',
  recruitment: 'Recruitment', lecture: 'Lecture hall', oddjobs: 'Odd jobs', march: 'March', research: 'Research', photograph: 'Photograph', depot: 'Build a depot', camp: 'Make camp',
};

const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));
/** Cards are held as "id" or, for a second copy, "id#2". */
const refs = new Map();
export const card = (ref) => { let c = refs.get(ref); if (!c) refs.set(ref, (c = byId[ref.split('#')[0]])); return c; };

export const NEXT = {}; // neighbours of each space
for (const d of DESTS) {
  NEXT[d] = Object.fromEntries(Object.keys(MAPS[d].nodes).map((k) => [k, []]));
  for (const [a, b] of MAPS[d].edges) { NEXT[d][a].push(b); NEXT[d][b].push(a); }
}
export const goalOf = Object.fromEntries(DESTS.map((d) => [d, Object.keys(MAPS[d].nodes).find((k) => MAPS[d].nodes[k].goal)]));
/** A player's explorer, with their own name in brackets if they are a person. */
export const fullName = (p) => (p.real ? `${p.name} (${p.real})` : p.name);
export const landings = (d) => Object.keys(MAPS[d].nodes).filter((k) => MAPS[d].nodes[k].start);
export const placeName = (d, k) => MAPS[d].nodes[k].label ?? `space ${MAPS[d].nodes[k].n}`;

export function createGame({ seed, players, settings }) {
  const S = { ...structuredClone(DEFAULTS), ...structuredClone(settings ?? {}) };
  const rng = createRng(seed);
  const st = { v: 1, seed, rng, S, turnNo: 0, maps: {}, log: [], over: false, ending: null, blockedOut: 0, logN: 0, track: [] };
  for (const d of DESTS) {
    const m = MAPS[d];
    const tiles = {}, photos = {};
    const spaces = Object.keys(m.nodes).filter((k) => !m.nodes[k].start && !m.nodes[k].goal);
    const blocked = new Set(shuffle([...m.blockable], rng).slice(0, S.blockedTiles));
    const free = spaces.filter((k) => !blocked.has(k));
    const mix = Object.entries(S.terrain[d]);
    const total = mix.reduce((a, x) => a + x[1], 0);
    // Deal the mix as evenly as the number of spaces allows, then shuffle.
    const bag = [];
    let cum = 0;
    for (const [t, n] of mix) { const from = Math.round((cum / total) * free.length); cum += n; for (let i = from; i < Math.round((cum / total) * free.length); i++) bag.push(t); }
    shuffle(bag, rng);
    free.forEach((k, i) => (tiles[k] = bag[i]));
    blocked.forEach((k) => (tiles[k] = 'blocked'));
    for (const k of spaces) if (m.nodes[k].photo) {
      const n = m.nodes[k].n;
      photos[k] = S.photoNumbers[n <= 5 ? 'near' : n <= 9 ? 'middle' : n <= 13 ? 'far' : 'furthest'];
    }
    st.maps[d] = { tiles, shown: {}, photos, depots: {}, finishers: [] };
  }
  for (const deck of ['tech', 'sci']) {
    const refs = [];
    for (const c of CARDS) if (c.deck === deck) for (let i = 1; i <= S.cardCopies; i++) refs.push(i === 1 ? c.id : `${c.id}#${i}`);
    shuffle(refs, rng);
    st[deck] = { deck: refs, market: [], discard: [] };
    refill(st, deck);
  }
  st.forecast = [0, 1, 2, 3].map(() => drawForecast(st));
  if (S.promises) { st.promises = { row: [], deck: promiseDeck(rng), discard: [] }; fillPromises(st); st.record = { passage: 1, north: 1, south: 1 }; }
  st.players = players.map((p, i) => ({
    id: i, name: p.name, real: p.real ?? '', who: p.who ?? p.name, color: p.color, bot: !!p.bot, lean: p.lean ?? null,
    money: S.startMoney, supplies: S.startSupplies, crew: S.startCrew, free: S.startCrew, captain: true, fresh: 0,
    ship: null, skills: { navigation: 0, science: 0, publicity: 0 }, best: { passage: 1, north: 1, south: 1 },
    hand: [], tech: [], science: [], sets: 0, photos: [], goals: {},
    fame: 0, src: { goals: 0, science: 0, sets: 0, readings: 0, photos: 0, depots: 0, other: 0, ...(S.promises ? { promises: 0 } : {}) },
    ...(S.promises ? { kept: 0, broken: 0 } : {}),
    trip: null, trips: 0, turns: 0, uses: {}, reached: [],
    ...(S.powers && POWERS[p.name] ? { power: { ...POWERS[p.name], ...(S.powers[p.name] ?? {}) } } : {}),
  }));
  for (const p of st.players) p.supplies += power(p, 'supplies');
  st.home = Object.fromEntries(HOME_SPOTS.map((k) => [k, []]));
  st.ice = Object.fromEntries(ICE_SPOTS.map((k) => [k, []]));
  st.turn = nextInt(rng, players.length);
  st.first = st.turn;
  for (const p of st.players) p.money += S.seatMoney?.[(p.id - st.first + st.players.length) % st.players.length] ?? 0;
  st.pending = { player: st.turn, kind: 'turn' };
  log(st, null, `${st.players[st.turn].name} goes first.`);
  return st;
}

/** The first deck, drawn from its end. The bold promises and Bennett's (`late`) can't come out until the other half has gone. */
function promiseDeck(rng) {
  const late = (q) => q.size === 3 || q.late, ids = (l) => l.map((q) => q.id);
  const early = shuffle(ids(PROMISES.filter((q) => !late(q))), rng), half = PROMISES.length / 2;
  return [...shuffle([...ids(PROMISES.filter(late)), ...early.slice(half)], rng), ...early.slice(0, half)];
}
function fillPromises(st) {
  const Q = st.promises;
  while (Q.row.length < 4) { if (!Q.deck.length) Q.deck = shuffle(Q.discard.splice(0), st.rng); if (!Q.deck.length) return; Q.row.push(Q.deck.pop()); }
}
export const promisePay = (st, q, p) => { const [fameWon, money, lost] = st.S.promisePay[['', 'modest', 'solid', 'bold'][q.size]], x = (p && power(p, 'promiseTimes')) || 1; return { fame: Math.round(fameWon * x), money: p && power(p, 'promiseNoMoney') ? 0 : money, lost: Math.round(lost * x) }; };
/** Why this promise can't be made for a voyage to this map, or null. */
export const promiseNo = (st, q, d) => (q.map && q.map !== d ? `For the ${MAPS[q.map].name} only.` : q.record && st.record[d] >= MAPS[d].nodes[goalOf[d]].n ? 'Nobody can go further on that map.' : null);
/** Has this player already done what they promised on this voyage? */
export const promiseKept = (p) => !!p.trip?.promise && isKept(promise[p.trip.promise], p.trip, p.supplies);
/** On coming home, or for those still out when the game ends, who lose nothing. */
function settlePromise(st, p, atEnd) {
  if (!p.trip?.promise) return;
  const q = promise[p.trip.promise], pay = promisePay(st, q, p);
  if (promiseKept(p)) { p.kept++; fame(p, pay.fame, 'promises'); p.money += pay.money; log(st, p.id, `keeps the promise to ${q.who.replace(/^The /, 'the ')}, for ${pay.fame} fame and ${pay.money} money.`, 'big'); }
  else if (!atEnd) { p.broken++; const was = p.fame; fame(p, -pay.lost, 'promises'); log(st, p.id, `breaks the promise to ${q.who.replace(/^The /, 'the ')}, and loses ${was - p.fame} fame.`, 'big'); }
  st.promises.discard.push(q.id);
  p.trip.promise = null;
}

function drawForecast(st) {
  const kinds = ['fair', 'calm', 'storm', 'ice'];
  for (;;) {
    const f = Object.fromEntries(DESTS.map((d) => [d, kinds[nextInt(st.rng, 4)]]));
    if (DESTS.some((d) => f[d] === 'calm' || f[d] === 'fair')) return f;
  }
}

function refill(st, deck) {
  const D = st[deck];
  while (D.market.length < st.S.marketPrices.length) {
    if (!D.deck.length) {
      // Played cards never come back, so a long game would run dry: when few are left, another set joins in.
      D.deck = D.discard.splice(0);
      if (D.deck.length < 10) { D.sets = (D.sets ?? st.S.cardCopies) + 1; for (const c of CARDS) if (c.deck === deck) D.deck.push(`${c.id}#${D.sets}`); }
      shuffle(D.deck, st.rng);
    }
    // Two copies of a card are never on show together, unless nothing else is left.
    const i = D.deck.findLastIndex((r) => !D.market.some((x) => card(x).id === card(r).id));
    D.market.push(...D.deck.splice(i < 0 ? D.deck.length - 1 : i, 1));
  }
}

function log(st, p, t, k = '') { st.logN = (st.logN ?? 0) + 1; st.log.push({ p, t, k, n: st.turnNo }); if (st.log.length > 900) st.log.shift(); }
function fame(p, n, why) { const was = p.fame; p.fame = Math.max(0, p.fame + n); p.src[why] += p.fame - was; }
/** Goals that count towards the end of the game, for this player. */
export const goalsDone = (st, p) => (st.S.sharedEnd ? DESTS.filter((d) => st.maps[d].finishers.length).length : Object.keys(p.goals).length);
/** What a card does: several cards can share one effect. */
export const fx = (c) => c.fx ?? c.id;
export const has = (p, id) => p.tech.some((r) => fx(card(r)) === id);
/** How many cards in play have this effect: effects that are numbers add up. */
export const count = (p, id) => p.tech.reduce((n, r) => n + (fx(card(r)) === id), 0);
/** Effects that do nothing the second time. */
const ONCE = ['rope-ladder', 'halkett-boat', 'netsilik-clothing', 'observation-balloon', 'wireless', 'dip-circle'];
export const SHIP_HOLDS = { nimrod: 6, gjoa: 5, discovery: 7, roosevelt: 8, fram: 10, belgica: 5, aurora: 7, endurance: 8, 'terra-nova': 8, 'erebus-and-terror': 9 };
/** Cards used once: extra spaces on a March, or supplies at any time. */
export const SLEDGES = { 'motor-sledge': 3, 'motor-car': 2 };
export const TINS = { 'goldners-tins': { n: 5, fame: 1 }, pemmican: { n: 3, fame: 0 } };
export const held = (p, table) => p.tech.filter((r) => table[card(r).id]);
export const marchExtra = (p) => count(p, 'greenland-dogs');
export const firstExtra = (st, p, d) => power(p, 'firstMarch') + count(p, 'skis') + (shipIs(p, 'roosevelt') && d === 'north' ? 2 : 0);
export const campGain = (st, p) => st.S.campSupplies + 2 * count(p, 'snow-houses') + (shipIs(p, 'belgica') ? 2 : 0);
export const freeStart = (p) => 2 * count(p, 'primus-stove') + power(p, 'freeSpaces');
export const shipIs = (p, id) => !!p.ship && card(p.ship).id === id;
export const shipCap = (st, p) => (p.ship ? SHIP_HOLDS[card(p.ship).id] : st.S.startShip) + power(p, 'hold');
function supply(st, p, n) { const was = p.supplies; p.supplies = Math.max(0, Math.min(shipCap(st, p), p.supplies + n)); return p.supplies - was; }
export const sponsorPay = (st, p) => st.S.sponsorBase + st.S.sponsorPerPublicity * p.skills.publicity + 2 * count(p, 'printing-press');
export const photoFame = (st, p, n) => n + st.S.photoFameByPublicity[p.skills.publicity] + count(p, 'cinematograph');
export const photoMoney = (st, p, n) => n * st.S.photoMoneyTimes + 2 * count(p, 'cinematograph');
export const meetsLevel = (p, c) => !c.track || p.skills[c.track] >= c.level;
/** Can this technology card be played now? A second copy of one already working would do nothing. */
export const canPlayTech = (p, c) => c.deck === 'tech' && meetsLevel(p, c) && !repeats(p, c);
/** Would this card add nothing to what is already in play? */
export const repeats = (p, c) => shipIs(p, c.id) || p.tech.some((r) => card(r).id === c.id) || (ONCE.includes(fx(c)) && has(p, fx(c)));
export const canResearch = (p, c) => p.skills.science + (has(p, 'dip-circle') ? 1 : 0) >= c.level;
export const spotCount = (st, spot) => st.S.spots[spot] ?? st.S.iceSpots[spot] ?? Infinity;
export const extraFor = (st, p, t) => {
  if ((t === 'crevasses' && has(p, 'rope-ladder')) || (t === 'water' && has(p, 'halkett-boat')) || (t === 'blizzard' && has(p, 'netsilik-clothing'))) return 0;
  return st.S.terrainExtra[t] ?? 0;
};
export const depotAllowed = (d, k) => { const n = MAPS[d].nodes[k]; return !n.start && !n.goal && (!MAPS[d].depots || MAPS[d].depots.includes(k)); };
/** Has this player already played this science card? Then its copies are only good for spending. */
export const playedBefore = (S, p, c) => !!S.uniqueScience && p.science.some((r) => card(r).id === c.id);
export const siteFits = (c, d, k) => !!MAPS[d].nodes[k].site && (!c.map || c.map === d) && (!c.node || c.node === k);

/** Is there somewhere for this player's next crew member? Null, or the reason why not. */
export function spotBlocked(st, p, spot) {
  if (!p.free) return 'All your crew are placed.';
  const area = p.trip ? st.ice : st.home;
  if (!area[spot]) return p.trip ? 'That is a home action.' : 'That is an ice action.';
  if (area[spot].length >= spotCount(st, spot) && !p.captain) return 'Every spot is taken, and your captain is already placed.';
  return null;
}

/** Why this player can't use a space now, or null. */
export function whyNot(st, p, spot) {
  const b = spotBlocked(st, p, spot);
  if (b) return b;
  const t = p.trip;
  switch (spot) {
    case 'supplies': return p.supplies >= shipCap(st, p) ? 'Your ship is full.' : p.money < st.S.supplyPrice ? 'You have no money for supplies.' : null;
    case 'techMarket': case 'sciMarket': {
      const m = st[spot === 'techMarket' ? 'tech' : 'sci'].market;
      if (!m.length) return 'The market is empty.';
      return p.hand.length >= st.S.handLimit ? `Your hand is full, at ${st.S.handLimit} cards.` : p.money < st.S.marketPrices[0] ? 'You can’t afford a card.' : null;
    }
    case 'workshop': return p.hand.some((r) => canPlayTech(p, card(r))) ? null : 'You have no technology card you can play yet.';
    case 'training': return p.money < st.S.trainingCost ? `Training costs ${st.S.trainingCost} money.` : SKILLS.every((k) => p.skills[k] >= 5) ? 'All your skills are at level 5.' : null;
    case 'recruitment': return p.money < st.S.recruitCost ? `Recruitment costs ${st.S.recruitCost} money.` : p.crew >= st.S.maxCrew ? 'You have the most crew allowed.' : null;
    case 'lecture': return p.photos.length ? null : 'You have no photographs.';
    case 'photograph': return st.maps[t.dest].photos[t.at] ? null : 'There is no photograph to take here.';
    case 'depot': return !depotAllowed(t.dest, t.at) ? 'Depots aren’t allowed here.' : st.maps[t.dest].depots[t.at] !== undefined ? 'There is already a depot here.' : null;
    default: return null;
  }
}

/** Supplies to enter a space right now. Hidden terrain gives { hidden: true, min, max }. */
export function stepCost(st, p, to) {
  const t = p.trip, m = st.maps[t.dest], own = m.depots[to];
  const pend = st.pending.kind === 'march' ? st.pending : { freeSteps: 0 };
  if (own === p.id) return { cost: 0, depot: 'own' };
  const free = pend.freeSteps > 0 || t.primus > 0;
  const heavy = t.heavy ? 1 : 0;
  const tile = m.tiles[to];
  const other = own !== undefined && p.fame >= st.S.depotFame ? own : null;
  if (tile && !m.shown[to]) {
    const kinds = Object.keys(st.S.terrain[t.dest]).filter((k) => st.S.terrain[t.dest][k] > 0);
    const max = (t.eased ?? 0) < power(p, 'obstacles') ? 0 : Math.max(...kinds.map((k) => extraFor(st, p, k)));
    return { hidden: true, cost: null, min: free ? 0 : 1 + heavy, max: free ? 0 : 1 + heavy + max, mayBlock: MAPS[t.dest].blockable.includes(to) };
  }
  if (tile === 'blocked' && !shipIs(p, 'gjoa')) return { cost: Infinity, blocked: true };
  const extra = tile ? extraFor(st, p, tile) : 0;
  const eased = !free && extra > 0 && (t.eased ?? 0) < power(p, 'obstacles');
  return { cost: free ? 0 : 1 + heavy + (eased ? 0 : extra), tile, other, eased };
}

/** @returns {object} the next state */
export function applyAction(state, action) {
  const st = structuredClone(state);
  play(st, action);
  return st;
}

/** Changes the state in place: for simulations. */
export function play(st, a) {
  if (st.over) no('The game is over.');
  const p = st.players[st.pending.player];
  if (a.player !== undefined && a.player !== p.id) no('It is not your turn.');
  if (a.type === 'spend') return spend(st, p, a);
  if (a.type === 'tins') return tins(st, p, a);
  const kind = st.pending.kind;
  if (kind === 'march') return marching(st, p, a);
  if (kind === 'reveal') {
    const m = st.maps[p.trip.dest];
    if (a.type !== 'reveal' || !m.tiles[a.node] || m.shown[a.node]) no('Choose a hidden terrain tile on this map.');
    m.shown[a.node] = true;
    log(st, p.id, `turns over the tile at ${placeName(p.trip.dest, a.node)}: ${TERRAIN[m.tiles[a.node]].toLowerCase()}.`);
    return endTurn(st);
  }
  if (a.type === 'place') return place(st, p, a);
  if (a.type === 'sail') return sail(st, p, a);
  if (a.type === 'home') return goHome(st, p, a);
  no('You can’t do that now.');
}

function spend(st, p, a) {
  const i = p.hand.indexOf(a.card);
  if (i < 0) no('That card isn’t in your hand.');
  const c = card(a.card);
  if (c.spend === 'push') {
    if (st.pending.kind !== 'march' || st.pending.facing) no('Push can only be used during a March.');
    st.pending.left += st.S.spendPush;
  } else if (c.spend === 'supply') {
    if (p.supplies >= shipCap(st, p)) no('Your ship is full.');
    supply(st, p, st.S.spendSupply);
  } else p.money += st.S.spendMoney;
  p.hand.splice(i, 1);
  st[c.deck].discard.push(a.card);
  p.uses.spend = (p.uses.spend ?? 0) + 1;
  log(st, p.id, `spends ${c.name} for ${{ push: `${st.S.spendPush} more space`, supply: `${st.S.spendSupply} supply`, money: `${st.S.spendMoney} money` }[c.spend]}.`);
}

function tins(st, p, a) {
  const ref = a.card ?? held(p, TINS)[0], i = p.tech.indexOf(ref), T = i >= 0 && TINS[card(ref).id];
  if (!T) no('You have no food to open.');
  if (p.supplies >= shipCap(st, p)) no('Your ship is full.');
  st.tech.discard.push(...p.tech.splice(i, 1));
  const n = supply(st, p, T.n);
  if (T.fame) fame(p, -T.fame, 'other');
  log(st, p.id, `opens ${card(ref).name} for ${n} ${n === 1 ? 'supply' : 'supplies'}${T.fame ? ` and loses ${T.fame} fame` : ''}.`);
}

function takeCrew(st, p, spot) {
  const err = whyNot(st, p, spot);
  if (err) no(err);
  const area = p.trip ? st.ice : st.home;
  const full = area[spot].length >= spotCount(st, spot);
  const captain = p.captain && (full || p.free === 1);
  if (captain) p.captain = false;
  p.free--;
  area[spot].push({ p: p.id, captain });
  p.uses[spot] = (p.uses[spot] ?? 0) + 1;
}

function place(st, p, a) {
  const S = st.S;
  // Check the choice before the crew member goes down.
  const deck = a.spot === 'techMarket' ? 'tech' : 'sci';
  if (a.spot === 'supplies') {
    if (!Number.isInteger(a.n) || a.n < 1 || a.n > shipCap(st, p) - p.supplies || a.n * S.supplyPrice > p.money) no('You can’t buy that many supplies.');
  } else if (a.spot === 'techMarket' || a.spot === 'sciMarket') {
    const set = new Set(a.cards);
    if (!set.size || set.size !== a.cards.length || set.size > S.buyLimit || a.cards.some((r) => !st[deck].market.includes(r))) no(`Choose 1 or ${S.buyLimit} cards from the market.`);
    if (p.hand.length + set.size > S.handLimit) no(`You can hold ${S.handLimit} cards.`);
    if (a.cards.reduce((s, r) => s + S.marketPrices[st[deck].market.indexOf(r)], 0) > p.money) no('You can’t afford that.');
  } else if (a.spot === 'workshop') {
    if (!p.hand.includes(a.card) || card(a.card).deck !== 'tech') no('Choose a technology card from your hand.');
    if (!meetsLevel(p, card(a.card))) no(`You need ${card(a.card).track} ${card(a.card).level}.`);
    if (!canPlayTech(p, card(a.card))) no('You already have a card in play that does this.');
  } else if (a.spot === 'training') {
    if (!SKILLS.includes(a.skill) || p.skills[a.skill] >= 5) no('Choose a skill below level 5.');
  } else if (a.spot === 'lecture') checkPhotos(p, a.photos, true);
  else if (a.spot === 'research' && a.card) {
    const c = p.hand.includes(a.card) && card(a.card);
    if (!c || c.deck !== 'sci') no('Choose a science card from your hand.');
    if (!canResearch(p, c)) no(`You need science ${c.level}.`);
    if (playedBefore(S, p, c)) no('You have already played this science card.');
    if (!siteFits(c, p.trip.dest, p.trip.at)) no('You can’t play that card here.');
  }
  const crew = a.crew ?? 1;
  if (crew !== 1 && (!S.manyCrew || !['oddjobs', 'camp'].includes(a.spot) || !Number.isInteger(crew) || crew < 1 || crew > p.free)) no('You can’t send that many crew.');
  for (let i = 0; i < crew; i++) takeCrew(st, p, a.spot);
  const t = p.trip;
  const m = t && st.maps[t.dest];
  switch (a.spot) {
    case 'sponsors': { const n = sponsorPay(st, p); p.money += n; log(st, p.id, `raises ${n} money from sponsors.`); break; }
    case 'oddjobs': p.money += crew * S.oddJobs; log(st, p.id, `does odd jobs for ${crew * S.oddJobs} money.`); break;
    case 'supplies': p.money -= a.n * S.supplyPrice; supply(st, p, a.n); log(st, p.id, `buys ${a.n} ${a.n === 1 ? 'supply' : 'supplies'}.`); break;
    case 'techMarket': case 'sciMarket': {
      const D = st[deck];
      const cost = a.cards.reduce((s, r) => s + S.marketPrices[D.market.indexOf(r)], 0);
      p.money -= cost;
      D.market = D.market.filter((r) => !a.cards.includes(r));
      p.hand.push(...a.cards);
      refill(st, deck);
      log(st, p.id, `buys ${a.cards.map((r) => card(r).name).join(' and ')} for ${cost} money.`);
      break;
    }
    case 'workshop': {
      const c = card(a.card);
      p.hand.splice(p.hand.indexOf(a.card), 1);
      if (c.group === 'Ship') { if (p.ship) st.tech.discard.push(p.ship); p.ship = a.card; p.supplies = Math.min(p.supplies, shipCap(st, p)); } else if (c.id === 'the-paying-guest') { p.money += 5; st.tech.discard.push(a.card); } else p.tech.push(a.card);
      log(st, p.id, `plays ${c.name}${c.id === 'the-paying-guest' ? ' for 5 money' : ''}.`);
      break;
    }
    case 'training': p.money -= S.trainingCost; p.skills[a.skill]++; log(st, p.id, `trains to ${a.skill} ${p.skills[a.skill]}.`); break;
    case 'recruitment': p.money -= S.recruitCost; p.crew++; p.free++; log(st, p.id, `recruits a crew member, and now has ${p.crew}.`); break;
    case 'lecture': cashPhotos(st, p, a.photos, 'gives a lecture'); break;
    case 'march': {
      const first = !t.marched;
      t.marched = true;
      let left = S.marchByNavigation[p.skills.navigation] + marchExtra(p);
      if (first) left += firstExtra(st, p, t.dest);
      st.pending = { player: p.id, kind: 'march', left, freeSteps: 0, facing: null, moved: 0, from: t.at, peek: has(p, 'observation-balloon') };
      return;
    }
    case 'research': {
      if (!a.card) { fame(p, S.readingFame, 'readings'); log(st, p.id, `takes a basic reading for ${S.readingFame} fame.`); break; }
      const c = card(a.card);
      p.hand.splice(p.hand.indexOf(a.card), 1);
      p.science.push(a.card);
      const bonus = ((shipIs(p, 'discovery') || shipIs(p, 'terra-nova')) && !t.scienceDone ? 2 : 0) + (t.scienceDone ? 0 : power(p, 'firstScience'));
      t.scienceDone = true;
      if (t.track) t.track.science++;
      fame(p, c.fame + bonus, 'science');
      log(st, p.id, `publishes ${c.name} for ${c.fame + bonus} fame.`, 'big');
      const sets = Math.min(...FIELDS.map((f) => p.science.filter((r) => card(r).group === f).length));
      if (sets > p.sets) { p.sets = sets; fame(p, S.setFame, 'sets'); log(st, p.id, `completes a set of all four sciences for ${S.setFame} fame.`, 'big'); }
      if (c.id === 'bagpipes-for-a-penguin') p.money += 2;
      if (c.id === 'cape-york-meteorite') p.money += 3;
      if (c.id === 'parliaments-prize') p.money += 4;
      if (c.id === 'musk-oxen') supply(st, p, 2);
      if (fx(c) === 'drifting-ice' && t.at !== goalOf[t.dest]) { st.pending = { player: p.id, kind: 'march', left: 1, freeSteps: 1, facing: null, moved: 0, from: t.at, peek: false, drift: true }; return; }
      if (fx(c) === 'rae-strait' && Object.keys(m.tiles).some((k) => !m.shown[k])) { st.pending = { player: p.id, kind: 'reveal' }; return; }
      break;
    }
    case 'photograph': { if (t.track) t.track.photos++; const n = m.photos[t.at] + (t.photoDone ? 0 : power(p, 'firstPhoto')), f = S.photoRule === 2 ? photoFame(st, p, n) : 0; p.photos.push({ n, where: placeName(t.dest, t.at), d: t.dest, k: t.at }); (p.album ??= []).push({ d: t.dest, k: t.at }); delete m.photos[t.at]; if (power(p, 'firstPhoto')) t.photoDone = true; if (f) fame(p, f, 'photos'); log(st, p.id, `photographs ${placeName(t.dest, t.at)}${f ? ` for ${f} fame` : ''}.`); break; }
    case 'depot': {
      m.depots[t.at] = p.id;
      const got = has(p, 'soldered-fuel-cans') ? supply(st, p, 2) : 0;
      log(st, p.id, `builds a depot at ${placeName(t.dest, t.at)}${got ? ` and takes ${got} supplies` : ''}.`);
      break;
    }
    case 'camp': { const n = supply(st, p, crew * campGain(st, p)), f = crew * count(p, 'theatre-on-the-ice'); if (f) fame(p, f, 'other'); log(st, p.id, `makes camp for ${n} ${n === 1 ? 'supply' : 'supplies'}${f ? ` and ${f} fame` : ''}.`); break; }
  }
  endTurn(st);
}

function checkPhotos(p, ph, some) {
  const list = Object.entries(ph ?? {});
  if (some && !list.length) no('Choose at least one photograph.');
  if (list.some(([i, how]) => !p.photos[i] || !['fame', 'money'].includes(how))) no('Choose fame or money for each photograph.');
}
function cashPhotos(st, p, ph, verb) {
  const R = st.S.photoRule;
  let f = 0, m = R === 2 ? sponsorPay(st, p) : 0;
  for (const [i, how] of Object.entries(ph)) { const n = p.photos[i].n; if (R === 1) { f += photoFame(st, p, n); m += photoMoney(st, p, n); } else if (R === 2) m += n; else if (how === 'fame') f += photoFame(st, p, n); else m += photoMoney(st, p, n); }
  p.photos = p.photos.filter((_, i) => !ph[i]);
  fame(p, f, 'photos');
  p.money += m;
  log(st, p.id, `${verb} on ${Object.keys(ph).length} photograph${Object.keys(ph).length === 1 ? '' : 's'} for ${[f && `${f} fame`, m && `${m} money`].filter(Boolean).join(' and ')}.`, 'big');
}

/** Can another crew member march on in the same turn? Not once this turn has uncovered new terrain. */
export const canMarchAgain = (st, p) => st.S.manyCrew > 0 && st.pending.kind === 'march' && !st.pending.facing && !st.pending.drift && st.pending.moved > 0 && (st.S.manyCrew === 2 || !st.pending.found) && p.free > 0;
function marching(st, p, a) {
  const P = st.pending, t = p.trip, m = st.maps[t.dest];
  if (a.type === 'again') {
    if (!canMarchAgain(st, p)) no('You can’t send another crew member now.');
    log(st, p.id, `marches to ${placeName(t.dest, t.at)}, and sends another crew member.`);
    takeCrew(st, p, 'march');
    st.pending = { player: p.id, kind: 'march', left: st.S.marchByNavigation[p.skills.navigation] + marchExtra(p), freeSteps: 0, facing: null, moved: 0, from: t.at, peek: has(p, 'observation-balloon'), found: P.found, again: true };
    return;
  }
  if (a.type === 'stop') { if (!P.moved) log(st, p.id, 'stays put.'); return finishMarch(st, p); }
  if (a.type === 'sledge') {
    const ref = a.card ?? held(p, SLEDGES)[0], i = p.tech.indexOf(ref), n = i >= 0 && SLEDGES[card(ref).id];
    if (!n) no('You don’t have that.');
    if (P.drift || P.facing) no(`Use the ${card(ref).name} before you choose a space.`);
    st.tech.discard.push(...p.tech.splice(i, 1));
    P.left += n; P.freeSteps += n;
    return log(st, p.id, `starts the ${card(ref).name}: ${n} more spaces for no supplies.`);
  }
  if (a.type === 'peek') {
    if (!P.peek || P.moved || !NEXT[t.dest][t.at].includes(a.node) || !m.tiles[a.node] || m.shown[a.node]) no('You can’t look there.');
    P.peek = false; m.shown[a.node] = true; P.found = true;
    return log(st, p.id, `looks ahead from the balloon: ${TERRAIN[m.tiles[a.node]].toLowerCase()} at ${placeName(t.dest, a.node)}.`);
  }
  if (a.type !== 'step') no('Finish your March first.');
  if (P.facing ? P.facing !== a.to : !NEXT[t.dest][t.at].includes(a.to)) no('You can’t march there from here.');
  if (P.left < 1) no('You have no spaces left in this March.');
  let c = stepCost(st, p, a.to);
  if (c.hidden) {
    m.shown[a.to] = true; P.found = true;
    const tile = m.tiles[a.to];
    log(st, p.id, `uncovers ${TERRAIN[tile].toLowerCase()} at ${placeName(t.dest, a.to)}.`);
    c = stepCost(st, p, a.to);
    if (c.blocked) return finishMarch(st, p);
    // Anything dearer than plain going is the player's choice, now that it's face up.
    if (c.cost > (P.freeSteps || t.primus ? 0 : 1 + (t.heavy ? 1 : 0)) || c.cost > p.supplies) { P.facing = a.to; return; }
  }
  if (c.blocked) no('That space is blocked by ice.');
  const viaDepot = a.depot && c.other !== null && c.other !== undefined;
  if (a.depot && !viaDepot && c.depot !== 'own') no('You can’t use a depot there.');
  const cost = viaDepot ? 0 : c.cost;
  if (cost > p.supplies) no(`You need ${cost} ${cost === 1 ? 'supply' : 'supplies'}.`);
  p.supplies -= cost;
  if (viaDepot) { const o = st.players[c.other]; fame(p, -st.S.depotFame, 'depots'); fame(o, st.S.depotFame, 'depots'); log(st, p.id, `uses ${o.name}’s depot and gives ${o.name} ${st.S.depotFame} fame.`); }
  if (P.freeSteps && c.depot !== 'own' && !viaDepot) P.freeSteps--;
  if (t.primus) t.primus--;
  if (c.eased && !viaDepot) t.eased = (t.eased ?? 0) + 1;
  t.heavy = false;
  t.at = a.to;
  t.spaces++;
  P.facing = null; P.left--; P.moved++;
  const n = MAPS[t.dest].nodes[a.to];
  if (n.n > t.far) t.far = n.n;
  if (t.track) { t.track.seen.push(a.to); st.record[t.dest] = Math.max(st.record[t.dest], n.n); }
  if (n.goal && !p.goals[t.dest]) {
    const f = st.S.goals[t.dest][m.finishers.length] ?? 0;
    m.finishers.push(p.id);
    p.goals[t.dest] = m.finishers.length;
    p.reached.push({ d: t.dest, turn: p.turns, trip: p.trips });
    fame(p, f, 'goals');
    log(st, p.id, `reaches the ${MAPS[t.dest].name} for ${f} fame!`, 'goal');
    if (goalsDone(st, p) >= st.S.goalsToEnd && st.ending === null) {
      st.ending = p.id;
      if (st.S.sharedEnd) {
        // Goals reached by anyone: the game stops there and then, even for players on the ice.
        p.turns++; st.turnNo++;
        log(st, null, st.S.goalsToEnd === 3 ? 'All three goals have now been reached, so the game ends.' : `${st.S.goalsToEnd} of the goals ${st.S.goalsToEnd === 1 ? 'has' : 'have'} now been reached, so the game ends.`, 'goal');
        return finish(st);
      }
      log(st, p.id, `has reached ${st.S.goalsToEnd === 1 ? 'a goal' : `${st.S.goalsToEnd} goals`}. Players on the ice finish their expeditions, then the game ends.`, 'goal');
    }
  }
}

function finishMarch(st, p) {
  const P = st.pending;
  if (P.moved) log(st, p.id, `${P.drift ? 'drifts' : 'marches'} to ${placeName(p.trip.dest, p.trip.at)}.`);
  endTurn(st);
}

function clearCrew(st, p) {
  for (const area of [st.home, st.ice]) for (const k in area) area[k] = area[k].filter((x) => x.p !== p.id);
  p.free = p.crew;
  p.captain = true;
}

function sail(st, p, a) {
  if (p.trip) no('You are already on the ice.');
  if (!DESTS.includes(a.dest) || !landings(a.dest).includes(a.at)) no('Choose a landing.');
  if (a.promise) {
    if (!st.promises?.row.includes(a.promise)) no('That promise has gone.');
    const err = promiseNo(st, promise[a.promise], a.dest);
    if (err) no(err);
  }
  clearCrew(st, p);
  p.trips++;
  p.trip = { dest: a.dest, at: a.at, far: 1, spaces: 0, heavy: false, marched: false, scienceDone: false, primus: freeStart(p) };
  const w = st.forecast[0][a.dest];
  let note = '';
  if (w === 'fair') note = supply(st, p, 1) ? ', and gains 1 supply' : ', but the ship is already full';
  if (w === 'storm' && !shipIs(p, 'fram')) note = supply(st, p, -1) ? ', and loses 1 supply' : '';
  if (w === 'ice' && !shipIs(p, 'fram')) { p.trip.heavy = true; note = ', so the first space costs 1 extra supply'; }
  log(st, p.id, `sails for the ${MAPS[a.dest].name} (${placeName(a.dest, a.at)}). ${WEATHER[w]}${note}.`, 'sail');
  if (st.promises) {
    const Q = st.promises;
    p.trip.track = freshTrack(st.record[a.dest]);
    p.trip.promise = a.promise ?? null;
    if (a.promise) { Q.row.splice(Q.row.indexOf(a.promise), 1); const q = promise[a.promise]; log(st, p.id, `makes a promise to ${q.who.replace(/^The /, 'the ')}: ${q.text[0].toLowerCase()}${q.text.slice(1)}`); } else Q.discard.push(Q.row.shift());
    fillPromises(st);
  }
  st.forecast.shift();
  st.forecast.push(drawForecast(st));
  for (const deck of ['tech', 'sci']) { const gone = st[deck].market.shift(); if (gone) st[deck].discard.push(gone); refill(st, deck); }
  endTurn(st);
}

/** Levels a player would gain by going home now. */
export const levelsDue = (st, p) => (p.trip && p.trip.far > p.best[p.trip.dest] && SKILLS.some((k) => p.skills[k] < 5) ? st.S.bestLevels : 0);

function goHome(st, p, a) {
  if (!p.trip) no('You are already at home.');
  const due = levelsDue(st, p);
  const picks = [a.skill].flat().filter(Boolean);
  if (due && (picks.length !== due || picks.some((k) => !SKILLS.includes(k) || p.skills[k] >= 5))) no('Choose the skill that goes up.');
  if (a.photos && Object.keys(a.photos).length) { if (!has(p, 'wireless')) no('You need the Wireless to do that.'); checkPhotos(p, a.photos); }
  const t = p.trip;
  if (t.far > p.best[t.dest]) p.best[t.dest] = t.far;
  if (due) for (const k of picks) p.skills[k] = Math.min(5, p.skills[k] + 1);
  log(st, p.id, `comes home from the ${MAPS[t.dest].name}, having reached space ${t.far}${due ? `: a new best, so ${picks.join(' and ')} goes up to ${p.skills[picks[0]]}` : ''}.`, 'sail');
  settlePromise(st, p);
  clearCrew(st, p);
  p.trip = null;
  if (a.photos && Object.keys(a.photos).length) cashPhotos(st, p, a.photos, 'sends reports by wireless');
  endTurn(st);
}

/** Ends the game early: players on the ice finish their expeditions, and the rest stop. */
export function finishEarly(state) {
  const st = structuredClone(state);
  if (st.over || st.ending !== null) no('The game is already ending.');
  st.ending = -1;
  log(st, null, 'The game is ending early. Players on the ice finish their expeditions first.', 'goal');
  if (st.pending.kind === 'turn' && !st.players[st.turn].trip) nextPlayer(st);
  return st;
}

function endTurn(st) {
  const p = st.players[st.turn];
  p.turns++;
  st.turnNo++;
  if (st.turnNo % st.players.length === 0) st.track?.push(st.players.map((q) => q.fame));
  if (st.S.turnLimit && st.ending === null && st.players.every((q) => q.turns >= st.S.turnLimit)) {
    st.ending = -1;
    log(st, null, `Everyone has had ${st.S.turnLimit} turns. Players on the ice finish their expeditions, then the game ends.`, 'goal');
  }
  nextPlayer(st);
}

function nextPlayer(st) {
  // The next player who may still act; once the end has begun, only those on the ice.
  for (let i = 1; i <= st.players.length; i++) {
    const q = st.players[(st.turn + i) % st.players.length];
    if (st.ending !== null && !q.trip) continue;
    st.turn = q.id;
    st.pending = { player: q.id, kind: 'turn' };
    return;
  }
  finish(st);
}

function finish(st) {
  if (st.promises) for (const q of st.players) settlePromise(st, q, true);
  st.over = true;
  st.pending = { player: null, kind: 'over' };
  const top = Math.max(...st.players.map((q) => q.fame));
  st.winners = st.players.filter((q) => q.fame === top).map((q) => q.id);
  log(st, null, `The game is over. ${st.winners.map((i) => st.players[i].name).join(' and ')} ${st.winners.length > 1 ? 'share the win' : 'wins'} with ${top} fame.`, 'goal');
}
