// Computer players. They judge a position by the best expedition they can see from it,
// using only what a person at the table could see (never other hands or hidden tiles).
import { DESTS, SKILLS, FIELDS, NEXT, MAPS, goalOf, landings, card, has, shipIs, shipCap, stepCost, extraFor, meetsLevel, canPlayTech, canResearch, playedBefore, siteFits, depotAllowed, whyNot, spotBlocked, spotCount, sponsorPay, photoFame, photoMoney, levelsDue, goalsDone, fx, count, held, repeats, SHIP_HOLDS, promisePay, promiseNo, promiseKept, SLEDGES, TINS, marchExtra, firstExtra, campGain as campFor, canMarchAgain, freeStart } from './game.js';
import { promise, isKept, freshTrack } from './promises.js';
import { power } from './powers.js';
import { nextFloat } from './rng.js';

export const WEIGHTS = {
  money: 0.59,      // the first unit of money; later ones are worth less
  level: 4.57,       // a skill level, early in the game
  navigation: 0.72, science: 1.61, publicity: 1.05,
  crew: 4.89,
  tech: 1.14,
  depot: 2.01,
  photo: 0.68,       // photos still have to be cashed
  goal: 0.89,
  progress: 0.21,   // each new space of a personal best, beyond the level
  risk: 1.09,
  chain: 0.87,       // a depot that brings a goal closer
  food: 0.28,        // each supply bought, beyond what the next trip shows
  patience: 1.15,      // above 1: prepares for longer before sailing
  stay: 0.67,       // what each crew member still on the ice must be able to gain
  finish: 0.44,      // how strongly the leader wants to end the game
  reach: 0.36,      // getting closer to being able to reach a goal
};
/** Leanings make players differ: each nudges some weights. */
export const LEANS = {
  racer: { goal: 1.25, navigation: 1.4, reach: 1.2 },
  scientist: { science: 1.6, scienceCards: 1.35, photo: 0.7 },
  showman: { publicity: 1.9, photo: 1.15, depot: 0.8 },
  steady: {},
};
export function weightsFor(lean, base = WEIGHTS) {
  const W = { ...base, ...(globalThis.process?.env?.W ? JSON.parse(globalThis.process.env.W) : {}) };
  for (const [k, v] of Object.entries(LEANS[lean] ?? {})) W[k] = (W[k] ?? 1) * v;
  return W;
}
const TECH = { nimrod: 4, gjoa: 3, discovery: 6, roosevelt: 7, fram: 9, 'rope-ladder': 2.5, 'halkett-boat': 2.5, 'netsilik-clothing': 3, skis: 4, 'greenland-dogs': 8, 'motor-sledge': 5, 'primus-stove': 6,
  'soldered-fuel-cans': 2.5, 'snow-houses': 5, 'goldners-tins': 4, cinematograph: 3, wireless: 3.5, 'printing-press': 4.5, 'observation-balloon': 1.5, 'dip-circle': 4, 'motor-car': 3.5, pemmican: 3, 'theatre-on-the-ice': 2.5, 'the-paying-guest': 3.5 };
const worth = (c) => TECH[c.id] ?? TECH[c.fx] ?? 4;
/** Supplies a player could open at once. */
const tinned = (p) => held(p, TINS).reduce((a, r) => a + TINS[card(r).id].n - 1, 0);

const paths = {}; // every onward route from a space, as lists of spaces
function onward(d, k) {
  const key = d + k;
  if (paths[key]) return paths[key];
  const n = MAPS[d].nodes;
  const next = NEXT[d][k].filter((x) => n[x].n > n[k].n);
  return (paths[key] = next.length ? next.flatMap((x) => onward(d, x).map((r) => [x, ...r])) : [[]]);
}

/** How near the end is, 0 to 1. */
const stage = (st) => Math.min(1, Math.max(...st.players.map((p) => (goalsDone(st, p) / st.S.goalsToEnd) * 0.8 + (p.trip && goalsDone(st, p) === st.S.goalsToEnd - 1 ? 0.12 : 0))) + Math.min(0.15, st.turnNo / st.players.length / 400));

/**
 * The best expedition from a space with this crew and these supplies.
 * v: the player, with trip fields { dest, at, crew, supplies, photoLeft, researchLeft, depotLeft, primus, heavy, first, far }
 */
function plan(st, p, v, W, pushes, foods) {
  const S = st.S, m = st.maps[v.dest], nodes = MAPS[v.dest].nodes, late = stage(st);
  const speed = S.marchByNavigation[p.skills.navigation] + marchExtra(p);
  const extraFirst = v.first ? firstExtra(st, p, v.dest) : 0;
  const campGain = Math.min(shipCap(st, p), campFor(st, p));
  const mix = S.terrain[v.dest], tot = Object.values(mix).reduce((a, b) => a + b, 0);
  const hiddenExtra = Object.entries(mix).reduce((a, [k, n]) => a + (n / tot) * extraFor(st, p, k), 0) * W.risk;
  const sledge = held(p, SLEDGES).reduce((a, r) => a + SLEDGES[card(r).id], 0);
  const goal = goalOf[v.dest];
  const goalFame = p.goals[v.dest] ? 0 : (S.goals[v.dest][m.finishers.length] ?? 0) * W.goal;
  // With two goals done, taking the third ends the game: only attractive from in front.
  const ends = goalsDone(st, p) === S.goalsToEnd - 1 && !(S.sharedEnd ? m.finishers.length : p.goals[v.dest]);
  const lead = p.fame + goalFame - Math.max(0, ...st.players.filter((q) => q !== p).map((q) => q.fame));
  // Nobody wants to end a game they're losing, but it can't go on for ever: the reluctance fades.
  const rounds = st.turnNo / st.players.length;
  const endValue = ends ? Math.max(-10, Math.min(8, lead * W.finish)) * Math.max(0, Math.min(1, (130 - rounds) / 50)) + Math.max(0, rounds - 110) * 0.3 : 0;
  const sci = p.hand.filter((r) => card(r).deck === 'sci' && canResearch(p, card(r)) && !playedBefore(st.S, p, card(r))).filter((r, i, l) => !st.S.uniqueScience || l.findIndex((x) => card(x).id === card(r).id) === i);
  let best = { value: -1e9 }, reach = 0;
  const Q = v.promise ? promise[v.promise] : null, T0 = v.track, won = Q ? promiseWorth(st, Q, W, p) : 0, lost = Q ? Math.min(promisePay(st, Q, p).lost, p.fame) : 0;
  // What the first science card and the first photograph of a voyage gain from an explorer's power, and the chance that a hidden tile is an obstacle.
  const extraSci = v.scienceDone ? 0 : power(p, 'firstScience'), extraPhoto = v.photoDone ? 0 : power(p, 'firstPhoto') * (S.photoRule === 1 ? 1 + S.photoMoneyTimes * W.money * 0.7 * (1 - late) : 1) * W.photo;
  const chance = Object.entries(mix).reduce((a, [k, n]) => a + (extraFor(st, p, k) > 0 ? n / tot : 0), 0);
  const known = {};
  const stopsAt = (k, prefix) => (known[k] ??= findStops(k)).map((s) => ({ ...s, i: prefix }));
  const findStops = (k) => {
    const out = [], prefix = 0;
    if (nodes[k].site) for (const r of sci) {
      const c = card(r);
      if (siteFits(c, v.dest, k)) out.push({ kind: 'research', card: r, at: k, i: prefix, gain: (c.fame + setHope(p, c, S)) * (W.scienceCards ?? 1) });
    }
    if (m.photos[k]) out.push({ kind: 'photograph', at: k, i: prefix, gain: S.photoRule === 2 ? photoFame(st, p, m.photos[k]) + m.photos[k] * W.money * 0.5 * (1 - late) : (S.photoRule === 1 ? photoFame(st, p, m.photos[k]) + photoMoney(st, p, m.photos[k]) * W.money * 0.7 * (1 - late) : Math.max(photoFame(st, p, m.photos[k]), photoMoney(st, p, m.photos[k]) * W.money * 0.8)) * W.photo * (has(p, 'wireless') ? 1.2 : 1) * (late > 0.85 && !has(p, 'wireless') ? 0.4 : 1) });
    if (depotAllowed(v.dest, k) && m.depots[k] === undefined) out.push({ kind: 'depot', at: k, i: prefix, gain: (W.depot + (has(p, 'soldered-fuel-cans') ? 1 : 0)) * (1 - late) + (p.goals[v.dest] ? 0.1 : v.depotGain ? v.depotGain(k) : 0.6) });
    return out;
  };
  for (const path of onward(v.dest, v.at)) {
    let need = 0, free = v.primus, freeLeft = sledge, depotFame = 0, peakRisk = 0, ease = v.eased ? 0 : Math.min(1, power(p, 'obstacles'));
    const stops = stopsAt(v.at, 0);
    for (let i = 0; i <= path.length; i++) {
      if (i > 0) {
        const k = path[i - 1], tile = m.tiles[k], shown = m.shown[k];
        if (shown && tile === 'blocked' && !shipIs(p, 'gjoa')) break;
        const own = m.depots[k];
        let c = 1 + (tile ? (shown ? extraFor(st, p, tile) : hiddenExtra) * (1 - ease) : 0) + (i === 1 && v.heavy ? 1 : 0);
        if (!shown && MAPS[v.dest].blockable.includes(k) && !shipIs(p, 'gjoa')) peakRisk += S.blockedTiles / 6 * 2.5;
        if (own === p.id) c = 0;
        else if (free > 0) c = 0;
        else if (own !== undefined && p.fame - depotFame > 0 && c >= 1) { c = 0; depotFame++; }
        if (ease && tile && c > 0) ease = shown ? (extraFor(st, p, tile) > 0 ? 0 : ease) : ease * (1 - chance);
        if (free > 0) free--;
        need += c;
        stops.push(...stopsAt(k, i));
      }
      // How many marches, and how much camping, to get this far?
      const steps = i - (sledge && i > 4 ? sledge : 0);
      let march = steps <= 0 ? (i ? 1 : 0) : 1 + Math.max(0, Math.ceil((steps - speed - extraFirst) / speed));
      if (i === 0) march = 0;
      const needNow = sledge && i > 4 ? Math.max(0, need - 3.5) : need;
      let short = Math.max(0, Math.ceil(needNow - v.supplies - 0.35));
      let burnt = 0;
      const eat = Math.min(short, foods); short -= eat; burnt += eat * 1.2;
      const camps = Math.ceil(short / campGain);
      let crew = v.crew - march - camps;
      if (crew < 0 && pushes && speed > 0) { const use = Math.min(pushes, -crew * speed); if (use >= -crew * speed) { crew = 0; burnt += use * 1.2; } }
      if (crew < 0) break;
      if (i) reach = Math.max(reach, nodes[path[i - 1]].n);
      let value = -burnt - depotFame - peakRisk;
      const end = i ? path[i - 1] : v.at;
      const far = Math.max(v.far, nodes[end].n);
      if (far > p.best[v.dest]) value += W.level * (1 - late * 0.75) + (far - p.best[v.dest]) * W.progress * (p.goals[v.dest] ? 0 : 1 - late * 0.5);
      if (end === goal) value += goalFame + endValue;
      // Fill the crew left over with the best stops on the way.
      const order = [...stops].sort((a, b) => b.gain - a.gain);
      // What a promise asks for can come before better stops, or keep crew back to camp for supplies.
      const base = value, fills = [[order, 0]], kind = Q?.photo ? 'photograph' : Q?.sci ? 'research' : null;
      if (kind) fills.push([[...order.filter((x) => x.kind === kind), ...order.filter((x) => x.kind !== kind)], 0]);
      if (Q?.left) { const h = Math.ceil(Math.max(0, Q.left - Math.max(0, v.supplies - needNow)) / campGain); if (h && h <= crew) fills.push([order, h]); }
      for (const [list, hold] of fills) {
        const chosen = [], used = new Set();
        let value = base, r = v.researchLeft, ph = v.photoLeft, dp = v.depotLeft, cap = v.captain ? 1 : 0, room = crew - hold;
        let detour = 0;
        for (const s of list) {
          if (room < 1) break;
          const key = s.card ?? s.kind + s.at;
          if (used.has(key)) continue;
          const left = s.kind === 'research' ? r : s.kind === 'photograph' ? ph : dp;
          if (left < 1) { if (!cap) continue; cap--; } else if (s.kind === 'research') r--; else if (s.kind === 'photograph') ph--; else dp--;
          // Stopping between marches of 2 or 3 spaces wastes some movement.
          const waste = speed > 1 && s.i > 0 && s.i < i && s.i % speed ? 0.6 : 0;
          const more = (s.kind === 'research' && !chosen.some((x) => x.kind === 'research') ? extraSci : 0) + (s.kind === 'photograph' && !chosen.some((x) => x.kind === 'photograph') ? extraPhoto : 0);
          if (s.gain + more - waste < 0.9) continue;
          used.add(key); chosen.push(s); value += s.gain + more - waste; detour += waste; room--;
        }
        value += Math.min(room, Math.max(0, r)) * S.readingFame * 0.95;
        if (Q) {
          const done = (kind) => chosen.filter((s) => s.kind === kind).length;
          const after = { far, track: { rec: T0.rec, seen: [...T0.seen, ...path.slice(0, i)], photos: T0.photos + done('photograph'), science: T0.science + done('research') } };
          value += isKept(Q, after, hold ? 9 : Math.floor(v.supplies - needNow)) ? won : -lost;
        }
        if (value > best.value) best = { value, path: path.slice(0, i), stops: chosen, march, camps: camps + hold, short, room, need: needNow, end };
      }
    }
  }
  best.reach = reach;
  return best;
}
/** What keeping a promise is worth, allowing for bad luck. It fades in a very long game, or promises could put off the last goal for ever. */
const promiseWorth = (st, q, W, p) => { const x = promisePay(st, q, p); const rounds = st.turnNo / st.players.length; return (x.fame + x.money * W.money * 0.7 * (1 - stage(st))) * 0.9 * Math.max(0, Math.min(1, (200 - rounds) / 50)); };
function setHope(p, c, S) {
  const n = FIELDS.map((f) => p.science.filter((r) => card(r).group === f).length);
  const i = FIELDS.indexOf(c.group);
  if (n[i] > p.sets) return 0;
  const missing = n.filter((x) => x <= p.sets).length;
  return missing === 1 ? S.setFame : S.setFame / 4 * (4 - missing) * 0.4 + 0.5;
}

function symbols(st, p, keep) {
  let pushes = 0, foods = 0;
  for (const r of p.hand) { const c = card(r); if (keep.has(r)) continue; if (c.spend === 'push') pushes += st.S.spendPush; if (c.spend === 'supply') foods += st.S.spendSupply; }
  return [pushes, foods];
}
const playable = (S, p) => new Set(p.hand.filter((r) => { const c = card(r); return c.deck === 'sci' ? canResearch(p, c) && !playedBefore(S, p, c) : canPlayTech(p, c) && !(c.group === 'Ship' && p.ship); }));

/** The value of sailing right now, over every landing. */
function bestTrip(st, p, W) {
  let top = null;
  const [pu, fo] = symbols(st, p, playable(st.S, p));
  for (const d of DESTS) for (const at of landings(d)) {
    const w = shipIs(p, 'fram') && st.forecast[0][d] !== 'fair' ? 'calm' : st.forecast[0][d];
    const v = { dest: d, at, crew: p.crew, captain: true, far: 1, first: true, primus: freeStart(p), heavy: w === 'ice',
      supplies: Math.max(0, Math.min(shipCap(st, p), p.supplies + (w === 'fair' ? 1 : w === 'storm' ? -1 : 0)) ) + tinned(p),
      photoLeft: st.S.iceSpots.photograph - st.ice.photograph.length * 0.6, researchLeft: st.S.iceSpots.research - st.ice.research.length * 0.6, depotLeft: st.S.iceSpots.depot - st.ice.depot.length * 0.6 };
    if (st.promises) v.track = freshTrack(st.record[d]);
    for (const pr of [null, ...(st.promises?.row ?? []).filter((x) => !promiseNo(st, promise[x], d))]) {
      const b = plan(st, p, { ...v, promise: pr }, W, pu, fo);
      if (!top || b.value > top.value) top = { ...b, dest: d, at, promise: pr };
    }
  }
  return top;
}

/** What this player could attempt with a full ship: credit for being on the way to goals not yet reached. */
function potential(st, p, W, only) {
  let sum = 0;
  for (const d of only ? [only] : DESTS) if (!p.goals[d]) {
    const total = MAPS[d].nodes[goalOf[d]].n;
    let far = 0;
    for (const at of landings(d)) {
      const v = { dest: d, at, crew: p.crew, captain: false, far: 1, first: true, primus: freeStart(p), heavy: false, supplies: shipCap(st, p) + tinned(p), photoLeft: 0, researchLeft: 0, depotLeft: 0 };
      far = Math.max(far, plan(st, p, v, W, 0, 0).reach);
    }
    sum += (st.S.goals[d][st.maps[d].finishers.length] ?? 0) * W.goal * (far / total) ** 1.5;
  }
  return sum;
}
const levelValue = (st, p, k, W, late) => (p.skills[k] >= 5 ? -9 : W.level * W[k] * (1 - late) * (k === 'navigation' && [1, 4].includes(p.skills[k]) ? 1.35 : 1) + unlocks(st, p, k));
const unlocks = (st, p, k) => p.hand.reduce((a, r) => { const c = card(r); return a + (c.track === k && c.level === p.skills[k] + 1 ? (c.deck === 'sci' ? 2.5 : worth(c) * 0.35) : 0); }, 0);
function pickSkill(st, p, W) { const late = stage(st); return [...SKILLS].sort((a, b) => levelValue(st, p, b, W, late) - levelValue(st, p, a, W, late))[0]; }
const lecture = (st, p, W, late) => Object.fromEntries(p.photos.map((x, i) => [i, photoMoney(st, p, x.n) * W.money * (p.money < 3 ? 1.2 : 0.8) * (1 - late) > photoFame(st, p, x.n) ? 'money' : 'fame']));
const lectureValue = (st, p, W, how) => st.S.photoRule === 2 ? (cash(p.money + sponsorPay(st, p) + p.photos.reduce((a, x) => a + x.n, 0), W) - cash(p.money, W)) * (1 - stage(st) * 0.6) * 1.45 : st.S.photoRule === 1 ? p.photos.reduce((a, x) => a + photoFame(st, p, x.n) + photoMoney(st, p, x.n) * W.money * 0.8 * (1 - stage(st) * 0.6), 0) : p.photos.reduce((a, x, i) => a + (how[i] === 'fame' ? photoFame(st, p, x.n) : photoMoney(st, p, x.n) * W.money), 0);
const cash = (m, W) => { let v = 0; for (let i = 0; i < m; i++) v += W.money * Math.max(0.25, 1 - i * 0.07); return v; };

function techValue(st, p, c, W, late) {
  if (repeats(p, c) || (p.hand.filter((r) => card(r).id === c.id).length > 1)) return -5;
  let v = worth(c) * W.tech * (1 - late * 0.8);
  if (c.group === 'Ship') {
    const holds = SHIP_HOLDS[c.id] + power(p, 'hold');
    v = (holds - shipCap(st, p)) * 1.5 * (1 - late * 0.7) + (c.id === 'fram' ? 1 : ['belgica', 'terra-nova'].includes(c.id) ? 2 : 0);
    if (v <= 0) return -5;
  }
  if (['cinematograph', 'wireless'].includes(fx(c))) v *= W.publicity / 0.65;
  if (['dip-circle'].includes(c.id)) v *= W.science;
  return v;
}

/** With several crew allowed in one turn, do at once what would have been the next turns' choice anyway. */
export function chooseAction(st, rng, weights) {
  const a = choose(st, rng, weights), p = st.players[st.pending.player];
  if (!st.S.manyCrew) return a;
  if (a.type === 'stop' && canMarchAgain(st, p)) {
    const was = st.pending; st.pending = { player: p.id, kind: 'turn' };
    const next = choose(st, rng, weights); st.pending = was;
    return next.type === 'place' && next.spot === 'march' ? { type: 'again' } : a;
  }
  if (a.type === 'place' && (a.spot === 'oddjobs' || a.spot === 'camp')) {
    const keep = [p.free, p.money, p.supplies]; let crew = 1;
    for (;;) {
      p.free--; if (a.spot === 'oddjobs') p.money += st.S.oddJobs; else p.supplies = Math.min(shipCap(st, p), p.supplies + campFor(st, p));
      const n = p.free > 0 ? choose(st, rng, weights) : null;
      if (n?.type !== 'place' || n.spot !== a.spot) break;
      crew++;
    }
    [p.free, p.money, p.supplies] = keep;
    return { ...a, crew };
  }
  return a;
}
function choose(st, rng, weights) {
  const p = st.players[st.pending.player];
  const W = weights ?? weightsFor(p.lean);
  const jitter = () => (nextFloat(rng) - 0.5) * 0.5;
  if (st.pending.kind === 'reveal') { const m = st.maps[p.trip.dest]; const h = Object.keys(m.tiles).filter((k) => !m.shown[k]); return { type: 'reveal', node: h[Math.floor(nextFloat(rng) * h.length)] }; }
  if (st.pending.kind === 'march') return marchStep(st, p, W);
  return p.trip ? onIce(st, p, W, jitter) : atHome(st, p, W, jitter);
}

function here(st, p, W) {
  const t = p.trip, memo = {}, m = st.maps[t.dest];
  // A depot is worth what it adds to a later attempt at this goal.
  let pot = null;
  const depotGain = (k) => {
    if (memo[k] !== undefined) return memo[k];
    pot ??= potential(st, p, W, t.dest);
    m.depots[k] = p.id;
    const g = potential(st, p, W, t.dest) - pot;
    delete m.depots[k];
    return (memo[k] = Math.max(0, g) * W.chain);
  };
  const left = (k) => Math.max(0, spotCount(st, k) - st.ice[k].length);
  return { depotGain, scienceDone: t.scienceDone, photoDone: t.photoDone, eased: (t.eased ?? 0) >= power(p, 'obstacles'), promise: t.promise, track: t.track, dest: t.dest, at: t.at, crew: p.free, captain: p.captain, far: t.far, first: !t.marched, primus: t.primus, heavy: t.heavy, supplies: p.supplies + tinned(p), photoLeft: left('photograph'), researchLeft: left('research'), depotLeft: left('depot') };
}

function marchStep(st, p, W) {
  const P = st.pending, t = p.trip;
  const [pu, fo] = symbols(st, p, playable(st.S, p));
  const eat = () => {
    const r = p.hand.find((x) => card(x).spend === 'supply' && !playable(st.S, p).has(x)) ?? null;
    if (p.supplies >= shipCap(st, p)) return null;
    if (held(p, TINS).length) return { type: 'tins', card: held(p, TINS)[0] };
    return r && { type: 'spend', card: r };
  };
  if (P.facing) {
    const c = stepCost(st, p, P.facing);
    if (c.cost <= p.supplies) {
      // Pay for it unless a clearly better way round exists.
      return { type: 'step', to: P.facing, depot: c.other !== null && c.other !== undefined && c.cost > 1 };
    }
    return eat() ?? { type: 'stop' };
  }
  if (P.left < 1) {
    // One more space would reach the goal: push for it.
    const g = goalOf[t.dest];
    if (!p.goals[t.dest] && p.free === 0 && NEXT[t.dest][t.at].includes(g) && p.supplies > 0) { const r = p.hand.find((x) => card(x).spend === 'push'); if (r) return { type: 'spend', card: r }; }
    if (p.free === 0 && t.at !== g && p.supplies > 0 && t.far <= p.best[t.dest]) { const r = p.hand.find((x) => card(x).spend === 'push' && !playable(st.S, p).has(x)); if (r) return { type: 'spend', card: r }; }
    return { type: 'stop' };
  }
  if (P.drift) { const to = NEXT[t.dest][t.at].filter((k) => MAPS[t.dest].nodes[k].n > MAPS[t.dest].nodes[t.at].n && !(st.maps[t.dest].shown[k] && st.maps[t.dest].tiles[k] === 'blocked' && !shipIs(p, 'gjoa')))[0]; const c = to && stepCost(st, p, to); return to && (c.hidden ? c.min : c.cost) <= p.supplies ? { type: 'step', to } : { type: 'stop' }; }
  const v = { ...here(st, p, W), crew: p.free + 1, first: false };
  const b = plan(st, p, v, W, pu, fo);
  let path = b.path ?? [];
  // Stop here if the plan has work to do in this space.
  if (P.moved && (b.stops ?? []).some((s) => s.at === t.at && s.gain > 2)) return { type: 'stop' };
  if (!path.length) {
    if (P.moved) return { type: 'stop' };
    path = onward(t.dest, t.at).find((r) => r.length && !(st.maps[t.dest].shown[r[0]] && st.maps[t.dest].tiles[r[0]] === 'blocked')) ?? [];
    if (!path.length) return { type: 'stop' };
  }
  const to = path[0];
  if (P.peek && !P.moved && st.maps[t.dest].tiles[to] && !st.maps[t.dest].shown[to]) return { type: 'peek', node: to };
  if (held(p, SLEDGES).length && !P.freeSteps && !P.moved && (path.length > P.left + 1 || p.supplies < 2)) return { type: 'sledge', card: held(p, SLEDGES)[0] };
  const c = stepCost(st, p, to);
  if (c.blocked) return { type: 'stop' };
  const depot = c.other !== null && c.other !== undefined && c.cost > 0 && (c.cost > 1 || p.supplies < b.need + 1);
  if (!depot && (c.hidden ? c.min : c.cost) > p.supplies) return eat() ?? { type: 'stop' };
  return { type: 'step', to, depot };
}

function goHomeAction(st, p, W) {
  const a = { type: 'home' };
  if (levelsDue(st, p)) { a.skill = []; for (let i = 0; i < levelsDue(st, p); i++) a.skill.push(pickSkill(st, p, W)); }
  if (has(p, 'wireless') && p.photos.length) a.photos = lecture(st, p, W, stage(st));
  return a;
}

function onIce(st, p, W, jitter) {
  if (!p.free) return goHomeAction(st, p, W);
  const t = p.trip;
  const [pu, fo] = symbols(st, p, playable(st.S, p));
  const b = plan(st, p, here(st, p, W), W, pu, fo);
  const now = (b.stops ?? []).filter((s) => s.at === t.at).sort((x, y) => y.gain - x.gain)[0];
  if (now) return { type: 'place', spot: now.kind, ...(now.card ? { card: now.card } : {}) };
  // What is left to gain, against starting the next expedition sooner.
  const secured = t.far > p.best[t.dest] ? W.level * (1 - stage(st) * 0.75) + (t.far - p.best[t.dest]) * W.progress * (p.goals[t.dest] ? 0 : 1 - stage(st) * 0.5) : 0;
  const Q = t.promise && promise[t.promise], kept = promiseKept(p);
  const more = b.value - secured - (Q ? (kept ? promiseWorth(st, Q, W, p) : -Math.min(promisePay(st, Q, p).lost, p.fame)) : 0);
  if (Q?.left && kept && more < 6) return goHomeAction(st, p, W);
  if (Q?.left && !kept && !b.path?.length && b.camps > 0 && t.far >= Q.far) return { type: 'place', spot: 'camp' };
  if (st.ending === null && t.marched && more < p.free * W.stay + jitter()) return goHomeAction(st, p, W);
  if (b.path?.length) {
    const c = stepCost(st, p, b.path[0]);
    const cost = c.hidden ? c.min : c.cost;
    const depot = c.depot === 'own' || (c.other !== null && c.other !== undefined);
    if (depot || cost <= p.supplies || fo || held(p, TINS).length || held(p, SLEDGES).length) {
      // With bad news known to be possible, camp first when crew are plentiful.
      if (!(c.hidden && p.supplies < 2 && b.camps > 0 && !depot)) return { type: 'place', spot: 'march' };
    }
    return { type: 'place', spot: 'camp' };
  }
  if (!whyNot(st, p, 'research')) return { type: 'place', spot: 'research' };
  return goHomeAction(st, p, W);
}

function atHome(st, p, W, jitter) {
  const trip = bestTrip(st, p, W);
  const sailing = { type: 'sail', dest: trip.dest, at: trip.at, ...(trip.promise ? { promise: trip.promise } : {}) };
  if (!p.free) return sailing;
  const S = st.S, late = stage(st), base = trip.value, pot = potential(st, p, W);
  const keep = playable(st.S, p);
  if (p.money < 2 && p.hand.length) { const junk = p.hand.find((r) => card(r).spend === 'money' && !keep.has(r) && (card(r).level > 3 || p.hand.length >= S.handLimit)); if (junk) return { type: 'spend', card: junk }; }
  if (p.hand.length >= S.handLimit) { const junk = p.hand.find((r) => card(r).spend === 'money' && !keep.has(r)); if (junk) return { type: 'spend', card: junk }; }
  const options = [];
  // This crew's remaining places at home are lost on sailing, so only time counts against using them.
  const add = (action, gain) => options.push({ action: { type: 'place', ...action }, gain: gain + jitter() });
  const open = (k) => !whyNot(st, p, k) && !spotBlocked(st, p, k);
  const captainCost = (k) => (st.home[k].length >= spotCount(st, k) ? 0.4 : 0);
  const grow = (f) => { const q = { ...p, skills: { ...p.skills }, hand: [...p.hand], tech: [...p.tech] }; f(q); return Math.max(0, potential(st, q, W) - pot) * W.reach; };
  const with_ = (f) => { const q = { ...p, skills: { ...p.skills }, hand: [...p.hand], tech: [...p.tech] }; f(q); return bestTrip(st, q, W).value - base; };
  if (open('sponsors')) { const n = sponsorPay(st, p); add({ spot: 'sponsors' }, (cash(p.money + n, W) - cash(p.money, W)) * (1 - late * 0.6) * 1.45 - captainCost('sponsors')); }
  add({ spot: 'oddjobs' }, (cash(p.money + S.oddJobs, W) - cash(p.money, W)) * (1 - late * 0.6));
  if (open('supplies')) {
    const max = Math.min(shipCap(st, p) - p.supplies, Math.floor(p.money / S.supplyPrice));
    let top = null;
    for (let n = 1; n <= max; n++) { const g = with_((q) => (q.supplies += n)) - (cash(p.money, W) - cash(p.money - n * S.supplyPrice, W)) * 0.8 + W.food * n * (1 - late * 0.3); if (!top || g > top.g) top = { n, g }; }
    add({ spot: 'supplies', n: top.n }, top.g - captainCost('supplies'));
  }
  if (open('training')) for (const k of SKILLS) if (p.skills[k] < 5) add({ spot: 'training', skill: k }, Math.max(0, with_((q) => q.skills[k]++)) * 0.35 + grow((q) => q.skills[k]++) + levelValue(st, p, k, W, late) * 0.7 - (cash(p.money, W) - cash(p.money - S.trainingCost, W)) - captainCost('training'));
  if (open('recruitment')) add({ spot: 'recruitment' }, Math.max(0, with_((q) => q.crew++)) * 0.35 + grow((q) => q.crew++) + W.crew * (1 - late) * (p.crew < 6 ? 1 : 0.5) - (cash(p.money, W) - cash(p.money - S.recruitCost, W)));
  if (open('lecture')) { const how = lecture(st, p, W, late); add({ spot: 'lecture', photos: how }, lectureValue(st, p, W, how) * (p.photos.length > 1 || late > 0.6 ? 1 : 0.6) - captainCost('lecture')); }
  if (open('workshop')) for (const r of p.hand) { const c = card(r); if (canPlayTech(p, c)) add({ spot: 'workshop', card: r }, techValue(st, p, c, W, late) + Math.max(0, with_((q) => { q.hand = q.hand.filter((x) => x !== r); if (c.group === 'Ship') q.ship = r; else q.tech.push(r); })) * 0.35 + grow((q) => { if (c.group === 'Ship') q.ship = r; else q.tech.push(r); }) - captainCost('workshop')); }
  for (const [spot, deck] of [['techMarket', 'tech'], ['sciMarket', 'sci']]) if (open(spot)) {
    const vals = st[deck].market.map((r, i) => {
      const c = card(r), price = S.marketPrices[i];
      if (price > p.money) return null;
      let g;
      if (deck === 'tech') {
        const gap = c.track ? Math.max(0, c.level - p.skills[c.track]) : 0;
        g = (techValue(st, p, c, W, late) * 0.7 + grow((q) => { if (c.group === 'Ship') q.ship = r; else q.tech.push(r); })) * (p.hand.some((x) => card(x).id === c.id) || repeats(p, c) ? 0 : gap === 0 ? 0.75 : gap === 1 ? 0.45 : gap === 2 ? 0.2 : 0.05);
        if (c.group === 'Ship' && p.hand.some((x) => card(x).group === 'Ship')) g *= 0.2;
      } else {
        const gap = Math.max(0, c.level - p.skills.science - (has(p, 'dip-circle') ? 1 : 0));
        const pending = p.hand.filter((x) => card(x).deck === 'sci').length;
        g = gap === 0 ? Math.max(with_((q) => q.hand.push(r)), (c.fame + setHope(p, c, S)) * (W.scienceCards ?? 1) * 0.35) : (c.fame * W.science) * (gap === 1 ? 0.35 : gap === 2 ? 0.15 : 0.03);
        if (S.uniqueScience && (playedBefore(S, p, c) || p.hand.some((x) => card(x).id === c.id))) g = 0;
        g *= Math.max(0.2, 1 - pending * 0.22) * (gap === 0 ? 1 : 1 - late);
      }
      return { r, price, g: g + 0.4 - (cash(p.money, W) - cash(p.money - price, W)) };
    }).filter(Boolean).sort((a, b) => b.g - a.g);
    if (!vals.length) continue;
    const one = vals[0], two = vals.slice(1).find((x) => x.price + one.price <= p.money && x.g > 0.3);
    const pair = two && p.hand.length + 2 <= S.handLimit;
    add({ spot, cards: pair ? [one.r, two.r] : [one.r] }, one.g + (pair ? two.g * 0.9 : 0) - captainCost(spot));
  }
  options.sort((a, b) => b.gain - a.gain);
  // Somebody about to end the game means time is short.
  const threat = st.ending !== null || st.players.some((q) => q !== p && goalsDone(st, q) >= S.goalsToEnd - 1 && q.trip && (!S.sharedEnd || (!st.maps[q.trip.dest].finishers.length && MAPS[q.trip.dest].nodes[goalOf[q.trip.dest]].n - MAPS[q.trip.dest].nodes[q.trip.at].n <= 4)));
  // A weak expedition is worth waiting for; a goal within reach is not.
  // Stay while the next turn at home beats the average turn of the whole expedition.
  const patience = Math.max(0.3, base / (p.crew - p.free + p.crew + 2)) / W.patience + (trip.end === goalOf[trip.dest] && !p.goals[trip.dest] ? 0.5 : 0);
  if (threat && base > 3) return sailing;
  return options[0] && options[0].gain > patience ? options[0].action : sailing;
}
