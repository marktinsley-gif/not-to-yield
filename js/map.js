// Draws one destination's map as SVG.
import { MAPS, TERRAIN, placeName } from './game.js';
import { TILE, PLAYER, pathOf, meeplePath } from './icons.js';
const INK = '#17262b';
const ic = (n, x, y, s, c, w = 2) => `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${pathOf(n)}</g>`;
export const tileSvg = (t, r = 20) => { const [bg, fg, d] = TILE[t]; return `<circle r="${r}" fill="${bg}" stroke="${INK}" stroke-width="2.500"/><g fill="none" stroke="${fg}" stroke-width="2.200" stroke-linecap="round">${d}</g>`; };

/** steps: { space: 'label for screen readers' } for the spaces that can be marched to now. */
export function mapSvg(st, d, steps = {}, picked = null) {
  const m = MAPS[d], M = st.maps[d], N = m.nodes;
  let o = `<svg id="mapsvg" viewBox="0 0 ${m.w} ${m.h}" role="group" aria-label="${m.name} map"><image href="img/${d}.jpg" width="${m.w}" height="${d === 'south' ? 720 : m.h}" preserveAspectRatio="none"/>`;
  for (const [s, x, y, size, rot, col] of m.places) o += `<text class="sea" x="${x}" y="${y}" font-size="${size}" fill="${col}" transform="rotate(${rot} ${x} ${y})">${s}</text>`;
  for (const [cls, w] of [['r0', 8], ['r1', 3]]) for (const [a, b, q] of m.edges) o += `<path class="${cls}" stroke-width="${w}" d="M${N[a].x} ${N[a].y}${q ? `Q${q[0]} ${q[1]} ` : 'L'}${N[b].x} ${N[b].y}"/>`;
  let labels = '', on = '';
  for (const k in N) {
    const n = N[k], { x, y } = n, tile = M.tiles[k], shown = M.shown[k], go = steps[k];
    let g = '';
    if (n.goal) g += `<circle cx="${x}" cy="${y}" r="28" fill="${INK}" stroke="#fff" stroke-width="3"/>${ic('flag', x + 1, y, 32, '#fff')}`;
    else if (n.start) g += `<circle cx="${x}" cy="${y}" r="20" fill="#fff" stroke="${INK}" stroke-width="2.500"/>${ic('ship', x, y, 27, INK)}`;
    else if (shown) g += `<g transform="translate(${x} ${y})">${tileSvg(tile)}</g>`;
    else g += `<circle cx="${x}" cy="${y}" r="20" fill="#dfe7ea" stroke="${INK}" stroke-width="2.500"/><text class="num" x="${x}" y="${y + 6}">${n.n}</text>`;
    if (n.site) g += `<circle cx="${x - 18}" cy="${y - 17}" r="12.500" fill="#6a4a9c" stroke="#fff" stroke-width="2"/>${ic('science', x - 18, y - 17, 16, '#fff', 2.300)}`;
    if (M.photos[k]) g += `<circle cx="${x + 18}" cy="${y - 17}" r="12.500" fill="#a83570" stroke="#fff" stroke-width="2"/><text class="ph" x="${x + 18}" y="${y - 11.5}">${M.photos[k]}</text>`;
    const dep = M.depots[k];
    if (dep !== undefined) { const c = st.players[dep].color; g += `<rect x="${x - 32}" y="${y + 7}" width="26" height="24" rx="5" fill="${PLAYER[c]}" stroke="${INK}" stroke-width="2"/>${ic('depot', x - 19, y + 19, 17, c === 'white' ? INK : '#fff', 2.200)}`; }
    const here = st.players.filter((p) => p.trip && p.trip.dest === d && p.trip.at === k);
    here.forEach((p, i) => { const s = 42, dx = (i - (here.length - 1) / 2) * 20; g += `<g transform="translate(${x + dx - s / 2} ${y - 6 - s / 2}) scale(${s / 24})"><path d="${meeplePath}" fill="${PLAYER[p.color]}" stroke="#fff" stroke-width="3.200"/><path d="${meeplePath}" fill="${PLAYER[p.color]}" stroke="${INK}" stroke-width="1.300"/></g>`; });
    const say = `${placeName(d, k)}, distance ${n.n}${shown ? `, ${TERRAIN[tile].toLowerCase()}` : tile ? ', unexplored' : ''}`;
    const r = n.goal ? 36 : 28;
    on += `<g class="node${go ? ' go' : ''}${picked === k ? ' picked' : ''}" data-node="${k}" ${go ? 'tabindex="0" role="button"' : ''} aria-label="${go ? `${go}: ` : ''}${say}">${go ? `<circle class="halo" cx="${x}" cy="${y}" r="${r}"/>` : ''}${g}<circle cx="${x}" cy="${y}" r="${r}" fill="transparent"/></g>`;
    if (n.label) n.lines.forEach((s, i) => (labels += `<text class="lab" x="${x + n.lp[0]}" y="${y + n.lp[1] + i * 18}" text-anchor="${n.lp[2]}">${s}</text>`));
  }
  return `${o}${on}${labels}</svg>`;
}
