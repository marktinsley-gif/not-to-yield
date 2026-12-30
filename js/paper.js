// The end of the game, told as a newspaper: a front page, then the maps and the photo album inside.
import { MAPS, card } from './game.js';
import { mapSvg } from './map.js';
import { icon, meeple } from './icons.js';
import { PHOTOS } from './photos.js';
const ICON = { passage: 'pass', north: 'north', south: 'south' };
const the = (d) => `the ${MAPS[d].name}`;
const pl = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const far = (p, d) => Math.max(p.best[d], p.trip?.dest === d ? p.trip.far : 0);
const science = (p) => p.src.science + p.src.sets + p.src.readings;
const album = (p) => (p.album ?? p.photos).filter((x) => PHOTOS[`${x.d}-${x.k}`]);
const GOAL_ART = { south: ['numbered-flags', '60% 40%'], north: ['greenland-dogs', '50% 12%'], passage: ['gjoa', '50% 50%'] };

/** What the front page leads with depends on how the winner won. */
export function lead(st, esc) {
  const w = st.winners.map((i) => st.players[i]), p = w[0], name = esc(p.name), next = Math.max(...st.players.filter((q) => !st.winners.includes(q.id)).map((q) => q.fame));
  const got = ['south', 'north', 'passage'].filter((d) => p.goals[d]), first = got.filter((d) => p.goals[d] === 1), best = p.science.map(card).filter((c) => c.art).sort((a, b) => b.fame - a.fame)[0], shot = album(p).at(-1);
  const goalPic = (d) => ({ src: `img/cards/${GOAL_ART[d][0]}.jpg`, at: GOAL_ART[d][1], cap: `On the way to ${the(d)}.` });
  const sciPic = best && { src: `img/cards/${best.art}`, at: best.focus, cap: `${esc(best.name)}, one of ${name}’s ${pl(p.science.length, 'discovery', 'discoveries')}.` };
  const photoPic = shot && { src: `img/photos/${shot.d}-${shot.k}.jpg`, at: '50% 40%', cap: `${esc(PHOTOS[`${shot.d}-${shot.k}`].title)}, photographed by ${name}.` };
  const any = sciPic || photoPic || goalPic(got[0] ?? 'south');
  if (w.length > 1) return { head: 'Honours shared', pic: got.length ? goalPic(got[0]) : any };
  if (got.length === 3) return { head: `${name} reaches all three`, pic: goalPic('south') };
  if (p.fame - next <= 3) return { head: `${name} by a whisker`, pic: any };
  if (first.length && p.src.goals >= p.fame * 0.3) return { head: `${name} conquers ${the(first[0])}`, pic: goalPic(first[0]) };
  if (p.src.photos > science(p) && p.src.photos > p.src.goals && photoPic) return { head: `${name}’s pictures win the public`, pic: photoPic };
  if (science(p) >= p.src.goals && sciPic) return { head: `Science crowns ${name}`, pic: sciPic };
  return { head: `${name} takes the glory`, pic: got.length ? goalPic(got[0]) : any };
}

/** The most of something, and who had it: up to two people sharing it. */
function most(st, title, n, words, esc) {
  const top = Math.max(...st.players.map(n)), who = st.players.filter((p) => n(p) === top);
  return top > 0 && who.length < 3 ? `<h3>${title}</h3><p>${and(who.map((p) => esc(p.name)))}, with ${words(top)}${who.length > 1 ? ' each' : ''}.</p>` : '';
}

export function newspaper(st, esc) {
  const P = [...st.players].sort((a, b) => b.fame - a.fame), w = st.winners.map((i) => st.players[i]), second = P.find((p) => !st.winners.includes(p.id)), L = lead(st, esc);
  const arrived = ['passage', 'north', 'south'].map((d) => { const id = st.maps[d].finishers[0], p = st.players[id]; return { d, p, at: p?.reached.find((r) => r.d === d) }; });
  const done = arrived.filter((x) => x.at).sort((a, b) => a.at.turn - b.at.turn), not = arrived.filter((x) => !x.at);
  const stories = done.map((x, i) => `<h3>${MAPS[x.d].name} ${i === 2 ? 'falls at last' : 'reached'}</h3><p>${esc(x.p.name)} got there first, on turn ${x.at.turn}, during expedition ${x.at.trip}.</p>`)
    .concat(not.map(({ d }) => { const top = Math.max(...st.players.map((p) => far(p, d))), who = st.players.filter((p) => far(p, d) === top); return `<h3>${MAPS[d].name} unconquered</h3><p>${top < 2 ? 'Nobody got beyond the landing.' : `Nobody got there. ${and(who.map((p) => esc(p.name)))} came closest, at space ${top}.`}</p>`; }));
  const bests = [most(st, 'Most discoveries', (p) => p.science.length, (n) => pl(n, 'science card'), esc), most(st, 'Best photographer', (p) => album(p).length, (n) => pl(n, 'photograph'), esc), most(st, 'Most restless', (p) => p.trips, (n) => pl(n, 'expedition'), esc), most(st, 'Biggest crew', (p) => p.crew, (n) => `${n} crew`, esc)].filter(Boolean).slice(0, 3);
  const rows = P.map((p) => { const s = science(p), rest = p.fame - p.src.goals - s - p.src.photos; return `<tr class="${st.winners.includes(p.id) ? 'w' : ''}"><td>${meeple(p.color, 20)} ${esc(p.name)}${p.real ? `<small class="rn">${esc(p.real)}</small>` : ''}</td><td>${p.src.goals}</td><td>${s}</td><td>${p.src.photos}</td><td>${rest < 0 ? `−${-rest}` : rest}</td><td><b>${p.fame}</b></td></tr>`; }).join('');
  const front = `<div class="mast"><b>The Polar Gazette</b><span>Final edition. ${pl(Math.max(...st.players.map((p) => p.turns)), 'turn')} each, ${pl(st.players.reduce((a, p) => a + p.trips, 0), 'expedition')} in all</span></div>
  <p class="stand">${w.length > 1 ? `${and(w.map((p) => esc(p.name)))} finish level on ${w[0].fame} fame` : `${w[0].fame} fame, beating ${esc(second.name)} by ${w[0].fame - second.fame}`}</p>
  <figure class="front"><img src="${L.pic.src}" alt="" style="object-position:${L.pic.at}"><figcaption>${L.pic.cap}</figcaption></figure>
  <div class="cols2"><div>${stories.join('')}</div><div>${bests.join('')}</div></div>
  <section><h3>Final standings</h3><table><tr><th></th><th>Goals</th><th>Science</th><th>Photos</th><th>Other</th><th>Fame</th></tr>${rows}</table></section>`;

  const bare = { ...st, players: st.players.map((p) => ({ ...p, trip: null })) };
  const maps = ['north', 'passage', 'south'].map((d) => {
    const N = MAPS[d].nodes, at = {}, off = [];
    const say = P.map((p) => {
      const f = far(p, d), k = Object.keys(N).find((x) => (p.goals[d] ? N[x].goal : N[x].n === f));
      if (!p.goals[d] && f < 2) { off.push(esc(p.name)); return ''; }
      (at[k] ??= []).push(p);
      return `<li>${meeple(p.color, 20)} ${esc(p.name)}${p.real ? ` (${esc(p.real)})` : ''} <span>${p.goals[d] ? ['', 'first', 'second', 'third', 'fourth'][p.goals[d]] : `space ${f} of ${Object.values(N).find((x) => x.goal).n}`}</span></li>`;
    }).join('');
    const men = Object.entries(at).map(([k, l]) => l.map((p, i) => `<g transform="translate(${N[k].x + (i - (l.length - 1) / 2) * 34 - 28} ${N[k].y - 64})">${meeple(p.color, 56)}</g>`).join('')).join('');
    return `<div class="pmap"><h4>${icon(ICON[d], 22)} ${MAPS[d].name}</h4><div aria-hidden="true">${mapSvg(bare, d).replace('id="mapsvg"', '').replace('</svg>', `${men}</svg>`)}</div><ul>${say}</ul>${off.length ? `<p>${and(off)} never got beyond a landing.</p>` : ''}</div>`;
  }).join('');
  const shots = st.players.flatMap((p) => album(p).map((x) => ({ p, x })));
  const pictures = shots.map(({ p, x }) => `<figure><img src="img/photos/${x.d}-${x.k}.jpg" alt=""><figcaption>${meeple(p.color, 18)} ${esc(PHOTOS[`${x.d}-${x.k}`].title)}</figcaption></figure>`).join('');
  return { head: L.head, body: `<div class="paper">${front}<section><h2>How far they got</h2>${maps}</section>${shots.length ? `<section><h2>The photo album</h2><div class="palbum">${pictures}</div></section>` : ''}</div>` };
}
