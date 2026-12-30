// The illustrated rules, "How to play". The order follows a trip: home, setting sail, the ice, coming home.
// Numbers come from the settings (S) and the maps are drawn by map.js, so both follow a change.
// The sentences don't: change them here whenever a rule changes.
import { POWER_TEXT } from './powers.js';
import * as G from './game.js';
import { CARDS } from './cards.js';
import { icon, meeple, meeplePath, PLAYER } from './icons.js';
import { DEFAULTS } from './settings.js';
import { mapSvg, tileSvg } from './map.js';
import { PHOTOS } from './photos.js';
const { MAPS, FIELDS, TERRAIN, WEATHER, SHIP_HOLDS } = G;

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n) => WORDS[n] ?? n, cap = (s) => s[0].toUpperCase() + s.slice(1), pl = (n, w, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;
const byId = (id) => CARDS.find((c) => c.id === id);
const WX = {
  fair: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M18.700 5.300L17 7M7 17l-1.700 1.700"/>',
  calm: '<path d="M3 8c3-2.500 6-2.500 9 0s6 2.500 9 0M3 13c3-2.500 6-2.500 9 0s6 2.500 9 0M3 18c3-2.500 6-2.500 9 0s6 2.500 9 0"/>',
  storm: '<path d="M7 14.500a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.700 3.200 3.200 0 0 1-.7 6.300M12.500 11l-3 5h4l-2.500 5"/>',
  ice: '<path d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200L3.800 16.800M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>',
};
const wx = (w, s = 26) => `<svg class="ic" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24">${WX[w]}</svg>`;

// ---- small parts ----
const KIND = { money: 'money', supply: 'supplies', fame: 'fame', navigation: 'navigation', science: 'science', publicity: 'publicity', crew: 'crew' };
/** An amount: an icon with its number, and a word unless the sentence has it. */
const amt = (k, n, w = KIND[k]) => `<span class="rl-amt a-${k}">${icon(k, 20)}<b>${n}</b>${w ? ` ${w === 'supplies' && n === 1 ? 'supply' : w}` : ''}</span>`;
const pile = (k, n) => `<span class="rl-many a-${k}" aria-hidden="true">${icon(k, 22).repeat(n)}</span>`;
const men = (n, c = 'red', s = 28) => `<span class="rl-men">${meeple(c, s).repeat(n)}</span>`;
const eg = (body, label = 'Example') => `<div class="rl-eg"><b class="rl-egh">${label}</b>${body}</div>`;
const sum = (...parts) => `<p class="rl-sum">${parts.join('')}</p>`;
const op = (s) => `<i class="rl-op">${s}</i>`, to = '<i class="rl-op rl-to" role="img" aria-label="gives"></i>';
const steps = (...l) => `<ol class="rl-steps">${l.map((x) => `<li><div>${x}</div></li>`).join('')}</ol>`;
const spots = (n) => (n === Infinity ? '<span class="rl-spots">Never full</span>' : `<span class="rl-spots">${'<i></i>'.repeat(n)}${pl(n, 'spot')}</span>`);
const field = (f, s = 20) => { const c = CARDS.find((x) => x.group === f); return `<span class="fld" style="--f:${c.colour}">${icon(c.fieldIcon, s)}</span>`; };
const where = (c) => (c.node ? `${MAPS[c.map].nodes[c.node].label} only` : c.map ? `Any ${MAPS[c.map].name} site` : 'Any research site');
const range = (l) => { const n = l.map((c) => c.fame); return `${Math.min(...n)} to ${Math.max(...n)}`; };
const img = (src, alt, focus = '50% 50%', cls = '') => `<img src="img/${src}" alt="${alt}" loading="lazy" style="object-position:${focus}"${cls && ` class="${cls}"`}>`;

const tabs = (c, full) => (c.deck === 'sci' ? `<span class="ft">${icon(c.fieldIcon, 18)}${full ? c.group : ''}</span><span class="lt">${c.places.map((k) => icon(k, 18)).join('')}${full ? where(c) : ''}</span>` : '');
const badge = (c) => (c.track && c.level ? `<span class="lvb b-${c.track}">${icon(c.track, 17)}${c.level}</span>` : '');
function cardPic(S, id, full) {
  const c = byId(id), gain = { supply: `${S.spendSupply} supply`, money: `${S.spendMoney} money`, push: `${S.spendPush} push` }[c.spend];
  return `<span class="card ${c.deck}${full ? ' full' : ''}"${c.colour ? ` style="--f:${c.colour}"` : ''}><span class="pic">${img(`cards/${c.art}`, '', c.focus)}${badge(c)}${tabs(c, full)}</span>
    <span class="bd"><span class="n">${c.name}</span>${c.deck === 'sci' ? '' : `<span class="k">${c.group}</span>`}${c.deck === 'sci' && !full ? `<span class="k">${where(c)}</span>` : ''}${c.fame ? `<span class="fa"><b>${c.fame}</b> fame</span>` : ''}${c.effect ? `<span>${c.effect}</span>` : ''}${full ? `<span class="hist">${c.history}</span>` : ''}</span>
    <span class="f"><span>${icon(c.spend, 18)} ${gain}</span></span></span>`;
}
const mini = (S, id, i, on) => { const c = byId(id); return `<span class="mini ${c.deck}${on ? ' rl-on' : ''}"${c.colour ? ` style="--f:${c.colour}"` : ''}><span class="pic">${img(`cards/${c.art}`, '', c.focus)}${badge(c)}${tabs(c)}</span><span class="n">${c.name.replace('Cinemato', 'Cinemato&shy;')}</span><span class="pr"><span class="fm">${c.fame ? `${icon('fame', 15)}${c.fame}` : ''}</span><span>${icon('money', 16)}${S.marketPrices[i]}</span></span></span>`; };

// ---- maps for the examples: a real map in a position we choose ----
/** o: { shown: { space: tile }, at: { player: space }, depots: { space: player }, photos: { space: number } } */
function scene(S, d, o) {
  const st = G.createGame({ seed: 5, settings: S, players: ['red', 'blue', 'black', 'white'].map((color) => ({ name: color, color })) });
  const M = st.maps[d];
  for (const k in o.shown ?? {}) { M.tiles[k] = o.shown[k]; M.shown[k] = true; }
  Object.assign(M.depots, o.depots ?? {});
  for (const k in o.at ?? {}) st.players[k].trip = { dest: d, at: o.at[k] };
  return st;
}
/** Part of a map as a picture. go: [[from, to, text]] draws a March as arrows. */
function cut(S, d, box, label, o = {}) {
  const N = MAPS[d].nodes, [x, y, w, h] = box;
  const inside = (n) => n.x > x - 60 && n.x < x + w + 60 && n.y > y - 60 && n.y < y + h + 60;
  let svg = mapSvg(scene(S, d, o), d).replace(/<svg[^>]*>/, `<svg class="rl-map" viewBox="${box.join(' ')}" role="img" aria-label="${label}">`);
  for (const k in N) if (!inside(N[k])) svg = svg.replace(new RegExp(`<g class="node" data-node="${k}".*?fill="transparent"/></g>`, 's'), '');
  svg = svg.replace(/ data-node="[^"]*"/g, ''); // so that the game doesn't take a tap here for a move
  const top = (o.go ?? []).map(([a, b, t]) => {
    const p = N[a], q = N[b], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const x1 = p.x + ux * 20, y1 = p.y + uy * 20, x2 = q.x - ux * 25, y2 = q.y - uy * 25, mx = (x1 + x2) / 2 + uy * 26, my = (y1 + y2) / 2 - ux * 26, bend = `M${x1} ${y1 - 8}Q${mx} ${my - 8} ${x2} ${y2 - 8}`;
    const ang = Math.atan2(y2 - my, x2 - mx) * 180 / Math.PI, head = `<path d="M-12-8L0 0L-12 8" transform="translate(${x2} ${y2 - 8}) rotate(${ang})"/>`;
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#fff" stroke-width="9"><path d="${bend}"/>${head}</g><g stroke="#c62f2b" stroke-width="4.500"><path d="${bend}"/>${head}</g></g>${t === undefined ? '' : `<g transform="translate(${mx} ${my - 16})"><rect x="-23" y="-15" width="46" height="29" rx="8" fill="#17262b" stroke="#fff" stroke-width="2"/><g transform="translate(-19 -9) scale(.76)" fill="none" stroke="#fff" stroke-width="2.200" stroke-linejoin="round"><path d="M4 7h16v13H4zM4 11.500h16M9 7V4h6v3M12 11.500V15"/></g><text x="10" y="6" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">${t}</text></g>`}`;
  }).join('');
  return svg.replace(/<\/svg>$/, `${top}</svg>`);
}
/** A whole destination, small: the routes with the landings and the goal. */
function overview(d) {
  const m = MAPS[d], N = m.nodes, line = (cls) => m.edges.map(([a, b, q]) => `<path class="${cls}" d="M${N[a].x} ${N[a].y}${q ? `Q${q[0]} ${q[1]} ` : 'L'}${N[b].x} ${N[b].y}"/>`).join('');
  const big = (n, bg, name, c) => `<g transform="translate(${n.x} ${n.y})"><circle r="50" fill="${bg}" stroke="#17262b" stroke-width="6"/><svg x="-34" y="-34" width="68" height="68" viewBox="0 0 24 24" style="color:${c}">${icon(name, 24)}</svg></g>`;
  const put = (n) => ({ ...n, x: Math.min(m.w - 60, Math.max(60, n.x)), y: Math.min(m.h - 60, Math.max(60, n.y)) });
  return `<svg class="rl-map" viewBox="0 0 ${m.w} ${m.h}" role="img" aria-label="Map of the ${m.name} routes"><image href="img/${d}.jpg" width="${m.w}" height="${d === 'south' ? 720 : m.h}" preserveAspectRatio="none"/><g class="rl-r0">${line('')}</g><g class="rl-r1">${line('')}</g>
    ${Object.values(N).filter((n) => !n.start && !n.goal).map((n) => `<circle cx="${n.x}" cy="${n.y}" r="15" fill="#fff" stroke="#17262b" stroke-width="5"/>`).join('')}${Object.values(N).filter((n) => n.start).map((n) => big(put(n), '#fff', 'ship', '#17262b')).join('')}${Object.values(N).filter((n) => n.goal).map((n) => big(put(n), '#c62f2b', 'flag', '#fff')).join('')}</svg>`;
}

// ---- the page ----
const STAGES = [
  { id: 'home', cls: 's-home', icon: 'home', name: 'At home', art: 'planed-sledges.jpg', focus: '50% 40%', say: 'Raise money, buy supplies and cards, train, and take on crew.' },
  { id: 'sail', cls: 's-sail', icon: 'ship', name: 'Set sail', art: 'terra-nova.jpg', focus: '50% 40%', say: 'Pick a destination, meet its weather, and take all your crew with you.' },
  { id: 'ice', cls: 's-ice', icon: 'march', name: 'On the ice', art: 'numbered-flags.jpg', focus: '50% 60%', say: 'March towards the goal, do science, take photographs and build depots.' },
  { id: 'back', cls: 's-back', icon: 'training', name: 'Come home', art: 'the-early-sun.jpg', focus: '50% 50%', say: 'If you went further than ever before, one of your skills goes up.' },
];
/** The loop as a row of links. The stage you are reading is filled in. */
const track = (now) => `<nav class="rl-track" aria-label="The four stages">${STAGES.map((s, i) => `<a href="#${s.id}"${i === now ? ' aria-current="step"' : ''}>${icon(s.icon, 20)}<span>${s.name}</span></a>`).join('')}</nav>`;
const stage = (i, lead, body) => { const s = STAGES[i]; return `<section class="rl-stage ${s.cls}" id="${s.id}"><header>${img(`cards/${s.art}`, '', s.focus)}<div>${track(i)}<h2>${s.name}</h2><p>${lead}</p></div></header><div class="rl-in">${body}</div></section>`; };
const action = (k, S, why, body, wide) => `<article class="rl-act${wide ? ' wide' : ''}" id="r-${k}"><h3><span class="rl-badge">${icon(ICON[k], 28)}</span>${G.SPOT_NAMES[k]}${spots(G.spotCount({ S }, k))}</h3><p class="rl-why">${why}</p>${body}</article>`;
const ICON = { sponsors: 'money', supplies: 'supply', techMarket: 'workshop', sciMarket: 'science', workshop: 'workshop', training: 'training', recruitment: 'crew', lecture: 'publicity', oddjobs: 'oddjobs', march: 'march', research: 'science', photograph: 'publicity', depot: 'depot', camp: 'camp' };

/** March lengths as a sentence: 'navigation 0 or 1 gives up to 1, navigation 2 to 4 gives 2'. */
function lengths(R) {
  const runs = [];
  R.forEach((n, i) => { const l = runs.at(-1); if (l?.n === n) l.b = i; else runs.push({ n, a: i, b: i }); });
  return cap(runs.map((x, i) => `${i && i === runs.length - 1 ? 'and ' : ''}navigation ${x.a === x.b ? x.a : `${x.a} ${x.b === x.a + 1 ? 'or' : 'to'} ${x.b}`} gives ${i ? '' : 'up to '}${x.n}`).join(', '));
}
/** Numbers the players changed, apart from how the game ends. The worked trip only fits the usual ones. */
const usual = (S) => Object.keys(DEFAULTS).every((k) => ['cardCopies', 'goalsToEnd', 'sharedEnd', 'turnLimit', 'goals', 'powers'].includes(k) || JSON.stringify(S[k]) === JSON.stringify(DEFAULTS[k]));

const promiseRules = (S) => !S.promises ? '' : `    <h3>Promises to your backers</h3><p>Four promises lie face up. When you set sail you may take <b>one</b>, free, if it fits the place you are sailing to. If you do what it says on that voyage, you gain its fame and money when you come home. If you don’t, you lose a little fame, but never go below 0.</p>
    <p>${[['Modest', 'modest'], ['Solid', 'solid'], ['Bold', 'bold']].map(([n, k]) => { const [f, m, l] = S.promisePay[k]; return `<b>${n}:</b> ${f} fame and ${m} money, or lose ${l} fame.`; }).join('<br>')}</p>
    <p>After each sailing the row is filled back up to four. If the player who sailed took no promise, the oldest one is discarded first. If the game ends while you are on the ice, a promise you have already done still pays, and one you haven’t costs nothing. The bold promises, and James Gordon Bennett’s, start in the bottom half of the deck, so they come out later.</p>
`;
export function rulesHtml(S) {
  const both = S.photoRule === 1, need = S.goalsToEnd, all = need === 3, goalsN = need === 1 ? 'one goal has' : all ? 'all three goals have' : 'two of the goals have';
  const ends = S.sharedEnd ? `as soon as ${goalsN} been reached</b>${need === 1 ? ', by any player' : ', each by any player'}` : `when one player has reached ${all ? 'all three goals' : word(need) + (need === 1 ? ' goal' : ' goals')}</b>`;
  const known = usual(S), start = 1 + (1 + S.terrainExtra.clear) + (1 + S.terrainExtra.crevasses);
  const R = S.marchByNavigation, cost = (t) => 1 + (S.terrainExtra[t] ?? 0), len = (d) => MAPS[d].nodes[G.goalOf[d]].n, sci = CARDS.filter((c) => c.deck === 'sci');
  const hall = (n, p) => [n + S.photoFameByPublicity[p], n * S.photoMoneyTimes], h2 = hall(2, 3), h4 = hall(4, 3);
  const prices = S.marketPrices, two = prices[2] + prices[5];
  const TECH = ['skis', 'primus-stove', 'nimrod', 'cinematograph', 'halkett-boat', 'snow-houses', 'fram', 'motor-sledge', 'wireless', 'rope-ladder', 'pemmican', 'gjoa'];
  const after = TECH.filter((_, i) => i !== 2 && i !== 5);
  const DEST = {
    passage: ['A maze of channels, and the shortest route. '.concat(S.blockedTiles ? `${cap(word(S.blockedTiles))} of its spaces ${S.blockedTiles === 1 ? 'is' : 'are'} blocked by ice, and nobody knows which until they get there. There is always a way through.` : ''), 'Depots on any space'],
    north: [`Land for the first ${word(Math.max(...MAPS.north.depots.map((k) => MAPS.north.nodes[k].n)))} spaces, then drifting sea ice. Depots can’t stand on moving ice, so the last stretch is one long push.`, 'Depots on land only, up to the coast'],
    south: ['The longest route, on solid ground all the way. A chain of depots, built over several trips, can carry you to the pole.', 'Depots on any space'],
  };
  const lens = [340, 440, 270, 170];

  return `<div class="rl">
  <header class="rl-top">${img('start.jpg', '', '60% 60%')}<div><h1>How to play</h1><p>Lead your expeditions to the ends of the Earth, and come home famous.</p></div></header>
  <nav class="rl-nav" aria-label="Sections"><a href="#glance">At a glance</a><a href="#basics">The basics</a>${STAGES.map((s) => `<a class="${s.cls}" href="#${s.id}">${icon(s.icon, 18)}${s.name}</a>`).join('')}<a href="#end">Fame and the end</a>${known ? '<a href="#trip">A whole trip</a>' : ''}<a href="#setup">Setting up</a></nav>

  <section class="rl-in" id="glance"><h2>The game at a glance</h2>
    <p class="rl-lead">You are a famous polar explorer. Prepare at home, sail, get as far as your crew and supplies allow, then come home stronger and go again. <b>The most fame wins.</b></p>
    <ol class="rl-loop">${STAGES.map((s) => `<li class="${s.cls}"><a href="#${s.id}">${img(`cards/${s.art}`, '', s.focus)}<b>${icon(s.icon, 26)}${s.name}</b><span>${s.say}</span></a></li>`).join('')}</ol>
    <p class="rl-again"><b>Then go round again.</b> Everyone goes round at their own pace: you can be on the ice while the others are still at home.</p>
    <div class="rl-faces">${['amundsen', 'scott', 'shackleton', 'nansen', 'henson', 'boyd'].map((n) => `<figure>${img(`explorers/${n}.jpg`, '', '50% 12%')}<figcaption>${cap(n)}</figcaption></figure>`).join('')}</div>
    <h3>Four ways to earn fame</h3>
    <div class="rl-four">
      <div>${icon('flag', 34)}<b>Goals</b><p>Reach the Northwest Passage, the North Pole or the South Pole. The first to arrive earns the most.</p></div>
      <div>${icon('science', 34)}<b>Science</b><p>Buy science cards at home, then play them at research sites on the ice.</p></div>
      <div>${icon('publicity', 34)}<b>Photographs</b><p>Take them on the ice, then show them at the Lecture hall at home.</p></div>
      <div>${icon('depot', 34)}<b>Depots</b><p>Build one, and other explorers give you fame when they use it.</p></div>
    </div>
    <p class="rl-note">${icon('flag', 24)}<span><b>The game ends ${ends}.</span></p>
  </section>

  <section class="rl-in rl-basics" id="basics"><h2>The basics</h2>
    <div class="rl-two"><div><h3>Your turn</h3><p>Play goes clockwise. On your turn, do <b>one</b> thing:</p>
      <ul class="rl-pick"><li>${meeple('red', 34)}<span><b>Place one crew member</b> on an action, and do it straight away.</span></li><li>${icon('ship', 34)}<span><b>Travel.</b> Set sail if you are at home, or come home if you are on the ice. That takes the whole turn.</span></li></ul>
      <p>When all your crew are placed, you must travel.</p></div>
    <div><h3>Your crew</h3><p>Crew stay where you put them until you travel. Then you take them all back.</p><p>Most actions have a few spots. When they are full, nobody else can go there, and your own crew block you too.</p><p>Your <b>captain</b>, the larger figure, can use an action even when it is full.</p>
      ${eg(`<div class="rl-spot"><span class="rl-ring">${meeple('blue', 30)}</span><span class="rl-ring">${meeple('black', 30)}</span><span class="rl-cap">${meeple('red', 44)}</span></div><p>Both Training spots are taken. Red can still train, by sending the captain.</p>`)}</div></div>
    <h3>Your three skills</h3><p>Each skill starts at 0 and goes up to 5. You raise them by training at home${S.bestLevels ? ' and by beating your personal best on the ice' : ''}.</p>
    <div class="rl-skills">${[['navigation', 'How many spaces each March can go', R], ['science', 'The hardest science card you can play', [0, 1, 2, 3, 4, 5]], ['publicity', 'More money from sponsors, and more fame for photographs', [0, 1, 2, 3, 4, 5].map((n) => `+${n * S.sponsorPerPublicity}`)]].map(([k, t, v]) => `<div class="k-${k}"><b>${icon(k, 24)}${cap(k)}</b><p>${t}</p><span class="rl-pips">${v.map((x, i) => `<i><small>${i}</small>${x}</i>`).join('')}</span></div>`).join('')}</div>
    <p class="rl-cap2">The small number is the level. The large one is what it gives you: spaces, card level and extra money from sponsors.</p>
    <h3>Reading a card</h3><p>Every card can be used in one of two ways: <b>play it</b> for its main effect, or <b>spend it</b> for the symbol at the bottom.</p>
    <div class="rl-read"><figure>${cardPic(S, 'gjoa')}<figcaption><b>A technology card</b><ol><li>${icon('navigation', 20)}<span>You need navigation 1 to play it. No badge means anyone can.</span></li><li>${icon('ship', 20)}<span>Its kind, here a ship.</span></li><li>${icon('workshop', 20)}<span>What it does once you play it at the Workshop.</span></li><li>${icon('push', 20)}<span>What you get if you spend it instead.</span></li></ol></figcaption></figure>
      <figure>${cardPic(S, 'emperor-penguin-eggs')}<figcaption><b>A science card</b><ol><li>${icon('science', 20)}<span>You need science 4 to play it.</span></li><li>${icon('wild', 20)}<span>Its field, also shown by the frame’s colour. Here, wildlife.</span></li><li>${icon('pin', 20)}<span>Where you can play it: Cape Crozier, on the South Pole map.</span></li><li>${icon('fame', 20)}<span>The fame you earn when you play it.</span></li></ol></figcaption></figure></div>
    <h4>Spending a card</h4><p>Do this at any time on your turn. It doesn’t use a crew member or need any skill. Discard the card and take what it shows:</p>
    <div class="rl-chips"><span>${icon('supply', 26)}<b>${S.spendSupply} supply</b></span><span>${icon('money', 26)}<b>${S.spendMoney} money</b></span><span>${icon('push', 26)}<b>Push</b> ${S.spendPush} more space on this March. You still pay supplies for it.</span></div>
    <p>You can hold <b>${S.handLimit} cards</b>. If you have ${S.handLimit}, you can’t buy more until you play or spend one.</p>
  </section>

  ${stage(0, 'Get ready for your next expedition. Stay as long as you have crew to place, or leave early while the weather is good.', `<div class="rl-acts">
    ${action('sponsors', S, 'Raise money for your expedition.', `<p>Take ${amt('money', S.sponsorBase)}, plus ${S.sponsorPerPublicity} for each level of publicity.</p>${eg(sum(amt('money', S.sponsorBase, ''), op('+'), amt('publicity', 2, 'publicity'), to, amt('money', S.sponsorBase + 2 * S.sponsorPerPublicity)))}`)}
    ${action('supplies', S, 'Buy food and fuel. Marching uses them up.', `<p>Buy as many as you like for ${amt('money', S.supplyPrice, 'each')}, up to what your ship holds. Your first ship holds ${S.startShip}. Anything over the limit is lost.</p>${eg(`${sum(amt('money', 2), to, amt('supply', 2))}<p>You had 2. Now your first ship is full, with ${S.startShip}.</p>`)}`)}
    <article class="rl-act wide" id="r-markets"><h3><span class="rl-badge">${icon('workshop', 28)}</span><span class="rl-badge">${icon('science', 28)}</span>Technology market and Science market${spots(S.spots.techMarket).replace(/(\d spots?)</, '$1 each<')}</h3><p class="rl-why">Buy cards for your hand. Technology makes expeditions easier, and science earns fame.</p>
      <p>Each market is its own action, with a row of ${prices.length} cards. Buy 1 or ${S.buyLimit} from one market. Pay the price of the <b>place</b> each card is in. Then slide the row to the left and fill the gaps from the deck on the right, so <b>cards get cheaper the longer they wait</b>.</p>
      ${eg(`<div class="rl-mk">${TECH.slice(0, 10).map((id, i) => mini(S, id, i, i === 2 || i === 5)).join('')}</div><p>You buy ${byId(TECH[2]).name} for ${prices[2]} and ${byId(TECH[5]).name} for ${prices[5]}, so you pay ${amt('money', two)}. Then the row slides along, and two new cards arrive:</p><div class="rl-mk">${after.map((id, i) => mini(S, id, i, i > 7)).join('')}</div><p>The ${byId(TECH[4]).name} was ${prices[4]}, and is now ${prices[after.indexOf(TECH[4])]}.</p>`)}</article>
    ${action('workshop', S, 'Put a technology card to work.', `<p>Play 1 technology card from your hand, if your skill is high enough. You paid when you bought it, so this costs nothing. It stays with you for the rest of the game, unless it says <b>One use</b>.</p>
      <div class="rl-kinds">${[['fram', 'Ships', `Hold more supplies, from ${Math.min(...Object.values(SHIP_HOLDS))} to ${Math.max(...Object.values(SHIP_HOLDS))}. You have one at a time, so a new ship replaces the old one.`], ['halkett-boat', 'Travel gear', 'March further, or make bad terrain easier.'], ['primus-stove', 'Camp and food', 'Make supplies go further.'], ['cinematograph', 'Instruments and press', 'Do better at science, photographs and sponsors.']].map(([id, n, t]) => `<div>${img(`cards/${byId(id).art}`, '', byId(id).focus)}<p><b>${n}</b>${t}</p></div>`).join('')}</div>${eg(`<p>The <b>Halkett boat</b> says that open water costs no extra supplies. From now on, open water costs you 1 instead of ${cost('water')}.</p>`)}`, true)}
    ${action('training', S, 'Raise a skill.', `<p>Pay ${amt('money', S.trainingCost)} and move any one skill up by 1.</p>${eg(sum(amt('money', S.trainingCost, ''), op('+'), amt('navigation', 1, 'navigation'), to, amt('navigation', 2, 'navigation')) + `<p>Now each March can go ${R[2]} spaces instead of ${R[1]}.</p>`)}`)}
    ${action('recruitment', S, 'Take on another crew member for good.', `<p>Pay ${amt('money', S.recruitCost)} and take 1 new crew member. You can place them from your next turn. You can have up to ${S.maxCrew}, with the captain.</p>${eg(`<p class="rl-sum">${men(4)}${to}${men(5)}</p><p>Five crew give you five actions before you have to travel.</p>`)}`)}
    ${action('lecture', S, 'Turn your photographs into fame and money.', `<p>Show as many of your photographs as you like. Each one earns ${both ? 'both' : 'one of these, whichever you choose'}:</p><ul><li>${icon('fame', 20)} its number in fame, plus up to ${Math.max(...S.photoFameByPublicity)} more for publicity</li><li>${icon('money', 20)} ${S.photoMoneyTimes} money for each point of its number</li></ul>
      <p class="rl-scale"><b>Extra fame for each photograph</b>${S.photoFameByPublicity.map((n, i) => `<span><small>Publicity ${i}</small>+${n}</span>`).join('')}</p>
      ${eg(`<div class="rl-shots"><figure>${img('photos/passage-bes.jpg', '')}<figcaption>${icon('publicity', 18)}2</figcaption></figure><figure>${img('photos/north-a10.jpg', '', '50% 20%')}<figcaption>${icon('publicity', 18)}4</figcaption></figure></div><p>With publicity 3, each photograph earns ${S.photoFameByPublicity[3]} extra fame. They earn ${amt('fame', h2[0], '')} + ${amt('fame', h4[0], '')} = ${amt('fame', h2[0] + h4[0])} ${both ? 'and' : 'or'} ${amt('money', h2[1], '')} + ${amt('money', h4[1], '')} = ${amt('money', h2[1] + h4[1])}.</p>`)}`, true)}
    ${action('oddjobs', S, 'A little money when there is nothing better to do.', `<p>Take ${amt('money', S.oddJobs)} for each crew member. You can send <b>any number of crew in one turn</b>.</p>${eg(`<p class="rl-sum">${men(2)}${to}${amt('money', 2 * S.oddJobs)}</p><p>Two crew in a single turn.</p>`)}`, true)}
  </div>`)}

  ${stage(1, 'Leave home for one of three destinations. This is your whole turn.', `
    ${steps('<b>Take back all your crew.</b> They sail with you, ready to place again on the ice.', '<b>Choose a destination and a landing.</b> Put your explorer on one of the ship spaces of that map.', '<b>Meet the weather.</b> Apply the first forecast card to your trip, then discard it. Slide the others along and add a new one at the end.', '<b>Refresh the markets.</b> In each market, discard the card on the far left, slide the rest along and add a new card on the right.')}
    <h3>The weather</h3><p>Four forecast cards show the weather for the next four sailings, whoever makes them. Leave early and you take the good weather. Wait, and somebody else may take it. At least one destination always has calm weather or better.</p>
    <div class="rl-wx">${[['fair', 'Take 1 supply, if your ship has room.'], ['calm', 'Nothing happens.'], ['storm', 'Lose 1 supply, if you have any.'], ['ice', 'The first space you march into costs 1 extra supply.']].map(([w, t]) => `<div class="${w === 'ice' ? 'w-ice' : w}">${wx(w, 36)}<b>${WEATHER[w]}</b><p>${t}</p></div>`).join('')}</div>
    ${eg(`<table class="rl-fc"><thead><tr><td></td><th>Next</th><th>2nd</th><th>3rd</th><th>4th</th></tr></thead><tbody>${[['north', 'calm', 'storm', 'fair', 'ice'], ['passage', 'storm', 'fair', 'calm', 'calm'], ['south', 'ice', 'calm', 'storm', 'fair']].map(([d, ...l]) => `<tr><th>${MAPS[d].name}</th>${l.map((w) => `<td class="${w === 'ice' ? 'w-ice' : w}">${wx(w)}<span>${WEATHER[w]}</span></td>`).join('')}</tr>`).join('')}</tbody></table><p>You want the South Pole, but sailing now means heavy ice. You could wait for somebody else to sail, because the next card shows calm. Or you could go to the North Pole today.</p>`)}
${promiseRules(S)}    <h3>Three destinations</h3><p>The routes split and join again, so there are several ways to each goal. Every space is numbered by its distance from the landing, which is space 1.</p>
    <div class="rl-dest">${['passage', 'north', 'south'].map((d) => `<article><div>${overview(d)}</div><h4><span class="fld">${icon(d === 'passage' ? 'pass' : d, 22)}</span>${MAPS[d].name}</h4><p class="rl-far"><b>${len(d)}</b> spaces to the goal</p><p>${DEST[d][0]}</p><p class="rl-dep">${icon('depot', 22)}${DEST[d][1]}</p></article>`).join('')}</div>`)}

  ${stage(2, 'All destinations share the same five actions, so explorers on different maps can still block each other.', `
    <div class="rl-key"><figure>${cut(S, 'south', [486, 412, 338, 122], 'Part of the South Pole map', { shown: { s6: 'clear', s7: 'crevasses', gate: 'blizzard' }, at: { 0: 's6' }, depots: { s7: 1 } })}</figure>
    <ul><li>${`<svg width="34" height="34" viewBox="-22 -22 44 44"><circle r="19" fill="#dfe7ea" stroke="#17262b" stroke-width="2.500"/><text y="6" text-anchor="middle" font-size="18">9</text></svg>`}<span><b>Unexplored.</b> A face-down terrain tile. The number is the distance.</span></li><li><svg width="34" height="34" viewBox="-22 -22 44 44">${tileSvg('crevasses')}</svg><span><b>Explored.</b> The tile stays face up for everybody, for the rest of the game.</span></li><li><i class="rl-dot sci">${icon('science', 20)}</i><span><b>Research site.</b> Play science cards here.</span></li><li><i class="rl-dot pho">3</i><span><b>Photograph.</b> One token, worth its number.</span></li><li><i class="rl-dot dep">${icon('depot', 20)}</i><span><b>Depot,</b> in its owner’s colour.</span></li></ul></div>
    <div class="rl-acts">
    ${action('march', S, 'Move along the route, one space at a time.', `
      ${steps(`<b>Count your spaces.</b> ${lengths(R)}. You can go in any direction and stop early.`, '<b>Choose a space next to you.</b> If its tile is face down, turn it over.', '<b>Pay its supplies and move in.</b> If you can’t pay, or don’t want to, stay where you are and your March ends.')}
      <h4>What each space costs</h4><div class="rl-ter">${['clear', 'blizzard', 'crevasses', 'water', 'blocked'].map((t) => `<div><svg width="54" height="54" viewBox="-22 -22 44 44">${tileSvg(t)}</svg><b>${TERRAIN[t]}</b>${t === 'blocked' ? '<p>No way in, unless your ship allows it. Your March ends.</p>' : `${pile('supply', cost(t))}<p>${pl(cost(t), 'supply', 'supplies')}</p>`}</div>`).join('')}</div>
      <p>Reaching a goal scores at once: see <a href="#end">Fame and the end</a>.</p>
      ${eg(`<div class="rl-frames">${[
        [{ at: { 0: 'one' } }, `You are at One Ton Depot with ${amt('supply', start)}. Your navigation is 2, so this March can go ${R[2]} spaces.`],
        [{ at: { 0: 's5' }, shown: { s5: 'clear' }, go: [['one', 's5', cost('clear')]] }, `You turn over the first tile: clear. You pay ${cost('clear')} and move in, with ${start - cost('clear')} left.`],
        [{ at: { 0: 's6' }, shown: { s5: 'clear', s6: 'crevasses' }, go: [['s5', 's6', cost('crevasses')]] }, `The next is crevasses. You could stop here, but you pay ${cost('crevasses')} and go on, with ${start - cost('clear') - cost('crevasses')} left.`],
      ].map(([o, t], i) => `<figure>${cut(S, 'south', [lens[0], lens[1], lens[2], lens[3]], `March, picture ${i + 1}`, o)}<figcaption>${t}</figcaption></figure>`).join('')}</div>`, 'Example: one March')}
      ${S.manyCrew ? `<h4>March again in the same turn</h4><p>When a March ends, you can send another crew member to march straight away, as many times as you like, <b>as long as you have turned over no terrain this turn</b>. Known ground is quick to cross. Each crew member is a separate March: a card that helps your <i>first</i> March of a trip works once, and one that helps <i>every</i> March works each time.</p>
      ${eg(`<div class="rl-frames one"><figure>${cut(S, 'south', [350, 420, 380, 148], 'Three Marches over tiles that are already face up', { at: { 0: 's7' }, shown: { s5: 'clear', s6: 'blizzard', s7: 'clear' }, go: [['one', 's5', cost('clear')], ['s5', 's6', cost('blizzard')], ['s6', 's7', cost('clear')]] })}<figcaption>These tiles were turned over on an earlier trip. With navigation 0 you send ${men(3, 'red', 22)} in one turn, one space each, and pay ${2 * cost('clear') + cost('blizzard')} supplies. The next tile is face down. If you turn that one over, you can’t send a fourth.</figcaption></figure></div>`, 'Example: three Marches in one turn')}` : ''}`, true)}
    ${action('depot', S, 'Leave food behind, so that this space is free next time.', `<p>Put one of your depots on the space you are on. It stays for the rest of the game. Each space can have one, but not a landing or a goal. On the North Pole map, only the land spaces can have them.</p>
      <ul><li><b>Your own depot:</b> march in for no supplies, whatever the terrain.</li><li><b>Somebody else’s:</b> you can do the same, but give them ${amt('fame', S.depotFame)} from your own. You need at least ${S.depotFame} to do this. Or pay supplies as normal.</li></ul>
      ${eg(`<div class="rl-frames one"><figure>${cut(S, 'south', [420, 420, 300, 148], 'A March through a red depot and a blue depot', { at: { 0: 's7' }, shown: { s6: 'crevasses', s7: 'blizzard' }, depots: { s6: 0, s7: 1 }, go: [['s5', 's6', 0], ['s6', 's7', 0]] })}<figcaption>Red has navigation 2, so this March goes 2 spaces. The first has Red’s own depot, so it is free. The second is Blue’s: Red pays no supplies, loses ${S.depotFame} fame, and Blue gains it.</figcaption></figure></div>`)}`, true)}
    ${action('research', S, 'Earn fame from science.', `<p>Stand on a research site and play 1 science card from your hand. You need the card’s science level, and it must allow this site.${S.uniqueScience ? ' You can’t play a card you have already played, but you can still spend another copy of it.' : ''}</p>
      <div class="rl-sci">${[['General', 'coal-on-the-mountain', 'Play it at any research site.'], ['Regional', 'penguin-geologists', 'Play it at any research site on one map.'], ['Unique', 'fossil-leaves', 'Play it at one named place.']].map(([k, id, t]) => `<figure>${cardPic(S, id)}<figcaption><b>${k}: ${range(sci.filter((c) => c.scope === k))} fame</b>${t}</figcaption></figure>`).join('')}</div>
      <div class="rl-two"><div><h4>A set of all four fields</h4><p>Each time you have played one more card of <b>every</b> field, you earn ${amt('fame', S.setFame, 'extra fame')}.</p><p class="rl-set">${FIELDS.map((f) => `<span>${field(f, 26)}${f}</span>`).join('')}</p></div>
      <div><h4>No card you can play here?</h4><p>Take a <b>basic reading</b> instead, for ${amt('fame', S.readingFame)}. You can do this on any space, even without a research site.</p></div></div>
      ${eg(`<p>You are at Beardmore Glacier, a research site on the South Pole map, with science 1. You can play <b>Coal on the mountain</b> or <b>Penguin geologists</b>. <b>Fossil leaves</b> belongs exactly here, but it needs science 5.</p>`)}`, true)}
    ${action('photograph', S, 'Bring back a picture for the Lecture hall.', `<p>Take the photo token from your space. It is worth ${S.photoNumbers.near} near the landing and up to ${S.photoNumbers.furthest} far out. There is only one at each place, so the first to photograph it gets it.</p><p>A photograph earns nothing until you show it at the <a href="#r-lecture">Lecture hall</a>.</p>
      ${eg(`<div class="rl-pic">${img('photos/south-sha.jpg', 'Three men in furs beside a flag')}<p><b>${PHOTOS['south-sha'].title}</b><span class="rl-amt a-publicity">${icon('publicity', 20)}<b>${S.photoNumbers.furthest}</b></span><br>From Shackleton’s furthest, 1909, on space 16.</p></div>`)}`)}
    ${action('camp', S, 'Hunt and rest when supplies run low.', `<p>Take ${amt('supply', S.campSupplies)} for each crew member. You can send <b>any number of crew in one turn</b>, and your ship’s limit still counts.</p>${eg(`<p class="rl-sum">${men(3)}${to}${amt('supply', 3 * S.campSupplies)}</p><p>Three crew in a single turn. That is enough to cross crevasses.</p>`)}`)}
  </div>`)}

  ${stage(3, 'Come home whenever you like. This is your whole turn, and there is no need to march back.', `
    ${steps('<b>Take back all your crew.</b> You keep your supplies, cards and photographs.', `<b>Check your personal best.</b> If you went further at this destination than you ever have before, ${S.bestLevels === 1 ? '<b>raise any one skill by 1</b>' : S.bestLevels ? `<b>raise your skills by ${S.bestLevels} levels in all</b>` : 'that is your new best'}.`)}
    <p>So a trip that falls short of the goal still makes you stronger. You have a separate best for each destination, and it is the highest-numbered space you have reached there. Landing alone doesn’t count.</p>
    ${eg(`<div class="rl-best">${Array.from({ length: len('south') }, (_, i) => `<i class="${i + 1 <= 5 ? 'old' : i + 1 <= 9 ? 'new' : ''}${i + 1 === len('south') ? ' goal' : ''}">${i + 1 === len('south') ? icon('flag', 18) : i + 1}</i>`).join('')}</div><p>Your best on the South Pole map was space 5. This time you reached space 9, so ${S.bestLevels === 1 ? `you raise a skill: ${amt('navigation', 1, 'navigation')}${to}${amt('navigation', 2, 'navigation')}` : 'that is your new best'}. Next time, you must get past 9.</p>`)}
    <p><b>Now you are at home again.</b> On your next turn you can place crew at home. A good first stop is the <a href="#r-lecture">Lecture hall</a>, if you have photographs.</p>`)}

  <section class="rl-in" id="end"><h2>Fame and the end</h2>
    <h3>Reaching a goal</h3><p>You score as soon as you march onto the goal. You can score each goal once, and the harder ones are worth more.</p>
    <div class="rl-goals"><table><thead><tr><th></th><th>1st there</th><th>2nd</th><th>3rd</th><th>4th</th></tr></thead><tbody>${['passage', 'north', 'south'].map((d) => `<tr><th><span class="fld">${icon(d === 'passage' ? 'pass' : d, 20)}</span> ${MAPS[d].name}</th>${S.goals[d].map((n) => `<td><b style="--h:${n}">${n}</b></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h3>When the game ends</h3><div class="rl-fin">${img('cards/south-magnetic-pole.jpg', '', '50% 30%')}<div><p><b>The game ends ${ends}. ${S.sharedEnd && need > 1 ? 'It can be a different player each time.' : ''}</p>${S.sharedEnd ? '<p>Nobody takes another turn, even in the middle of an expedition.</p>' : '<p>Players on the ice then finish their expeditions. Players at home stop.</p>'}${S.turnLimit ? `<p>This is also a shorter game. If everyone has had <b>${S.turnLimit} turns</b> first, players on the ice finish their expeditions and then it ends.</p>` : ''}<p>Photographs you haven’t shown are worth nothing.</p><p><b>The most fame wins.</b> If players tie, they share the win.</p></div></div>
    ${S.sharedEnd && all ? eg('<p>Blue reached the Northwest Passage long ago, and Red has just reached the North Pole. White is one March from the South Pole. If you have photographs, show them now: when White arrives, the game is over.</p>') : ''}
  </section>

  ${known ? `<section class="rl-in rl-trip" id="trip"><h2>A whole trip, turn by turn</h2><p>This is one player’s first expedition. The other players take their turns in between.</p>
    ${trip(S)}
  </section>` : ''}

  <section class="rl-in" id="setup"><h2>Setting up</h2>
    <div class="rl-two"><div><h3>The board</h3>${steps('Shuffle the terrain tiles for each map and put one <b>face down</b> on every space between the landings and the goal. In the Northwest Passage, blocked tiles go only on the marked spaces.', 'Put a photo token on each photograph space.', `Shuffle the technology deck and the science deck. Deal ${prices.length} cards from each into its market.`, 'Shuffle the forecast cards and deal 4 in a row.', ...(S.promises ? ['Set aside the 4 bold promises and James Gordon Bennett’s. Shuffle the other 7 and deal 4 face up. Put 2 more face down as the top of the deck. Shuffle the last one with the 5 you set aside, and put them underneath.'] : []), 'Pick the first player at random.')}</div>
    <div><h3>Each player takes</h3><div class="rl-start"><span>${men(S.startCrew - 1, 'red', 30)}${meeple('red', 42)}<b>${S.startCrew} crew</b>with the captain</span><span>${icon('money', 34)}<b>${(S.seatMoney ?? []).some((n) => n) ? `${S.startMoney} to ${S.startMoney + Math.max(...S.seatMoney)}` : S.startMoney} money</b></span><span>${icon('supply', 34)}<b>${S.startSupplies} supplies</b></span><span>${icon('ship', 34)}<b>A first ship</b>holds ${S.startShip} supplies</span><span>${icon('training', 34)}<b>Skills at 0</b>and no fame yet</span></div><p>${(S.seatMoney ?? []).some((n) => n) ? `Going first is a small advantage, so in turn order the players start with <b>${S.seatMoney.map((n) => S.startMoney + n).join(', ').replace(/, (\d+)$/, ' and $1')} money</b>. ` : ''}Everyone starts at home.</p></div></div>
    <h3>Starting powers</h3><p>${S.powers ? 'You are playing with starting powers.' : 'Decide before you start whether to play with starting powers. Either everyone has one or nobody does.'}</p>
    <ul class="rl-powers">${Object.entries(POWER_TEXT).map(([n, t]) => `<li>${img(`explorers/${n.toLowerCase()}.jpg`, '', '50% 12%')}<span><b>${n}</b>${t}</span></li>`).join('')}</ul>
    <p>Obstacles are blizzards, crevasses and open water, not ice that blocks the way.</p>
  </section></div>`;
}

/** The worked trip. tools/check-rules.mjs plays it through the real rules, so the running totals are right. */
export const TRIP = [
  ['sponsors', 'Sponsors', 'You have publicity 0, so sponsors give you 3.', { money: 8, supply: 2 }],
  ['sciMarket', 'Science market', 'You buy <b>Penguin geologists</b> for 1 and <b>Coal on the mountain</b> for 2. You can play both with science 0.', { money: 5, supply: 2 }],
  ['supplies', 'Supplies', 'You buy 2, which fills your ship.', { money: 3, supply: 4 }],
  ['training', 'Training', 'You spend the last of your money on publicity. All four crew are placed.', { money: 0, supply: 4 }],
  ['sail', 'Set sail', 'You take back your crew and sail to Cape Evans, on the South Pole map. The forecast is calm.', { money: 0, supply: 4 }],
  ['march', 'March', 'You go 1 space, to Mount Erebus. The tile is a blizzard, so it costs 2.', { money: 0, supply: 2 }],
  ['research', 'Research', 'Mount Erebus is a research site. You play <b>Penguin geologists</b> for 3 fame.', { money: 0, supply: 2, fame: 3 }],
  ['photograph', 'Photograph', 'You take the photograph here, worth 2.', { money: 0, supply: 2, fame: 3 }],
  ['camp', 'Make camp', 'Your last crew member finds 1 supply. It will still be there for the next trip.', { money: 0, supply: 3, fame: 3 }],
  ['back', 'Come home', 'You reached space 2, a new personal best. You raise navigation to 1.', { money: 0, supply: 3, fame: 3 }],
  ['lecture', 'Lecture hall', 'You show the photograph for 2 fame and 4 money, and start to plan the next trip.', { money: 4, supply: 3, fame: 5 }],
];
function trip() {
  const zone = (k) => (k === 'sail' ? 's-sail' : k === 'back' ? 's-back' : G.ICE_SPOTS.includes(k) ? 's-ice' : 's-home');
  return `<ol class="rl-turns">${TRIP.map(([k, t, s, n]) => `<li class="${zone(k)}"><span class="rl-badge">${icon({ sail: 'ship', back: 'training' }[k] ?? ICON[k], 26)}</span><div><b>${t}</b><p>${s}</p></div><span class="rl-tot">${amt('money', n.money, '')}${amt('supply', n.supply, '')}${amt('fame', n.fame ?? 0, '')}</span></li>`).join('')}</ol><p class="rl-cap2">The numbers show your money, supplies and fame after each turn.</p>`;
}
