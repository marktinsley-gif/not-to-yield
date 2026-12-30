// The result as a picture to send to friends: the front page of the newspaper, drawn on a canvas.
import { fullName } from './game.js';
import { lead } from './paper.js';
import { EXPLORER_INFO } from './explorers.js';
import { GAME_NAME } from './settings.js';
import { PLAYER, meeplePath } from './icons.js';
const W = 1080, H = 1350, INK = '#17262b', COND = '"Barlow Condensed","Arial Narrow",sans-serif', TEXT = 'Barlow,sans-serif';
const plain = (s) => s, order = (st) => [...st.players].sort((a, b) => b.fame - a.fame);
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
/** Fills a box with a picture, cropped as CSS "object-fit: cover" would. */
function cover(c, i, x, y, w, h, at) {
  const [px, py] = at.split(' ').map((v) => parseFloat(v) / 100), k = Math.max(w / i.width, h / i.height), sw = w / k, sh = h / k;
  c.drawImage(i, (i.width - sw) * px, (i.height - sh) * py, sw, sh, x, y, w, h);
}
function wrap(c, text, width) {
  const out = ['']; for (const w of text.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (c.measureText(t).width <= width) out[out.length - 1] = t; else out.push(w); }
  return out.filter(Boolean);
}
/** Makes text smaller until it fits on one line. */
function fit(c, text, x, y, width, font, size) { do c.font = `${font[0]} ${size}px ${font[1]}`; while (c.measureText(text).width > width && --size > 14); c.fillText(text, x, y); }

export async function resultPicture(st) {
  const L = lead(st, plain), P = order(st), cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d');
  const [pic, faces] = await Promise.all([load(L.pic.src), Promise.all(P.map((p) => { const a = EXPLORER_INFO[p.who]?.art; return a ? load(`img/explorers/${a}`) : null; })),
    Promise.all([`700 100px ${COND}`, `600 36px ${TEXT}`, '400 78px "Libre Caslon Text"'].map((f) => document.fonts.load(f))).catch(() => {})]);
  c.fillStyle = '#efe5cd'; c.fillRect(0, 0, W, H); c.fillStyle = c.strokeStyle = INK; c.textAlign = 'center';
  c.font = '400 78px "Libre Caslon Text",Georgia,serif'; c.fillText('The Polar Gazette', W / 2, 108);
  c.fillRect(50, 134, W - 100, 2); c.fillRect(50, 139, W - 100, 2);
  let size = 128, lines; const head = L.head.toUpperCase();
  do { c.font = `700 ${size}px ${COND}`; lines = wrap(c, head, W - 100); size -= 4; } while (size > 60 && (lines.length > 3 || lines.some((l) => c.measureText(l).width > W - 100)));
  size += 4; let y = 158; for (const l of lines) { y += size * 0.93; c.fillText(l, W / 2, y - size * 0.05); }
  y += 26; const bottom = 878;
  if (pic) { c.filter = 'sepia(.25)'; cover(c, pic, 50, y, W - 100, bottom - y, L.pic.at); c.filter = 'none'; }
  c.lineWidth = 3; c.strokeRect(50, y, W - 100, bottom - y);
  const n = P.length, gap = 20, w = Math.min(230, (W - 100 - gap * (n - 1)) / n), x0 = (W - n * w - (n - 1) * gap) / 2;
  const p0 = P.some((p) => p.real);
  P.forEach((p, i) => {
    const x = x0 + i * (w + gap), top = 900, h = p0 ? 190 : 210;
    if (faces[i]) cover(c, faces[i], x, top, w, h, '50% 15%');
    else { c.fillStyle = '#dccfae'; c.fillRect(x, top, w, h); c.save(); c.translate(x + w / 2 - 78, top + h / 2 - 83); c.scale(6.5, 6.5); c.fillStyle = PLAYER[p.color]; c.lineWidth = 1; const m = new Path2D(meeplePath); c.fill(m); c.stroke(m); c.restore(); }
    c.fillStyle = PLAYER[p.color]; c.fillRect(x, top + h, w, 16); c.lineWidth = 3; c.strokeRect(x, top, w, h + 16); c.fillStyle = INK;
    fit(c, p.name, x + w / 2, top + h + 54, w, [600, TEXT], 36);
    if (p0) fit(c, p.real || 'Computer', x + w / 2, top + h + 92, w, [400, TEXT], 33);
    c.font = `700 80px ${COND}`; c.fillText(p.fame, x + w / 2, top + h + (p0 ? 164 : 134));
  });
  c.fillRect(50, 1276, W - 100, 3); c.font = `600 33px ${TEXT}`; c.fillText(`${GAME_NAME}: final fame`, W / 2, 1320);
  return new Promise((ok) => cv.toBlob((b) => ok(b && new File([b], 'not-to-yield-result.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9));
}
/** The words under it. Stars make the first line bold in WhatsApp. */
export const resultWords = (st) => `*${lead(st, plain).head}*\n${order(st).map((p) => `${fullName(p)} ${p.fame}`).join('\n')}\n${location.origin}${location.pathname}`;
