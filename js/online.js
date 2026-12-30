// Playing on several devices. One device hosts: it runs the real game and the computer players, and
// checks every move. Friends connect straight to it with PeerJS (WebRTC); PeerJS's free public server
// only introduces the devices. Each friend is sent their own view of the game, without anybody else's
// hand, the decks, or the terrain nobody has seen.
//
// For local tests, ?peerserver=host:port points at a private PeerJS server.

export const PROTOCOL = 6; // raise this whenever the rules, the maps or these messages change
const PREFIX = 'not-to-yield-table-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BEAT_MS = 4000; // both ends say "still here" this often: a page that dies sends no goodbye
const MISSED_BEATS = 3; // a friend who hears nothing for this many beats connects again
const SILENT_BEATS = 15; // the host counts a friend as gone after a minute, so a glance at another app is fine
export const AWAY_MS = 15000; // then the computer takes over their turns

export const makeCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => ALPHABET[n % ALPHABET.length]).join('');
export function normalCode(t) {
  const c = String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 5 && [...c].every((x) => ALPHABET.includes(x)) ? c : null;
}
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
export const cleanName = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>&"`\\]/g, '').replace(/'/g, '’').trim().slice(0, 16);
export const canPlayOnline = () => typeof globalThis.Peer === 'function' && typeof RTCPeerConnection === 'function';

function options() {
  const at = new URLSearchParams(location.search).get('peerserver');
  if (!at) return { debug: 0 };
  const [host, port] = at.split(':');
  return { debug: 0, host, port: +port || 9000, path: '/', secure: false };
}
/** Reads a message. Text from another device loses anything that could be read as HTML. */
function read(text) {
  if (typeof text !== 'string' || text.length > 400000) return null;
  try {
    const m = JSON.parse(text, (k, v) => (typeof v === 'string' ? v.replace(/[<>&"`]/g, '') : v));
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch { return null; }
}
function opened(peer) {
  return new Promise((yes, no) => {
    const late = setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'network' })), 15000);
    peer.once('open', () => { clearTimeout(late); yes(); });
    peer.once('error', (e) => { clearTimeout(late); no(Object.assign(new Error(e?.message), { code: e?.type === 'unavailable-id' ? 'taken' : 'network' })); });
  });
}

/** The host's end. on.data(id, message), on.gone(id), on.status(). */
export async function hostRoom(code, on) {
  const peer = new Peer(PREFIX + code.toLowerCase(), options());
  try { await opened(peer); } catch (e) { peer.destroy(); throw e; }
  const conns = new Map(), silent = new Map();
  const drop = (id) => { const c = conns.get(id); if (!c) return; conns.delete(id); silent.delete(id); c.close(); on.gone(id); };
  const send = (id, m) => { const c = conns.get(id); if (c?.open) c.send(JSON.stringify(m)); };
  // Counted in the host's own beats, not by the clock: if the host's device sleeps, its friends haven't left.
  const beat = setInterval(() => { for (const id of [...conns.keys()]) { send(id, { t: 'beat' }); const n = (silent.get(id) ?? 0) + 1; silent.set(id, n); if (n > SILENT_BEATS) drop(id); } }, BEAT_MS);
  peer.on('connection', (c) => {
    c.on('open', () => { conns.get(c.peer)?.close(); conns.set(c.peer, c); silent.set(c.peer, 0); });
    c.on('data', (d) => { if (conns.get(c.peer) !== c) return; silent.set(c.peer, 0); const m = read(d); if (m && m.t !== 'beat') on.data(c.peer, m); });
    const gone = () => { if (conns.get(c.peer) === c) { conns.delete(c.peer); silent.delete(c.peer); on.gone(c.peer); } };
    c.on('close', gone); c.on('error', gone);
  });
  // Losing the introduction server keeps the friends already here; get it back for new ones.
  let up = true;
  peer.on('disconnected', () => { up = false; on.status(); setTimeout(() => !peer.destroyed && peer.reconnect(), 2000); });
  peer.on('open', () => { up = true; on.status(); });
  peer.on('error', () => {});
  return { send, drop, up: () => up && !peer.destroyed, close() { clearInterval(beat); peer.destroy(); } };
}

/** A friend's end. on.open(), on.data(message), on.status(). Keeps trying until close(). */
export async function joinRoom(code, on) {
  const peer = new Peer(options());
  try { await opened(peer); } catch (e) { peer.destroy(); throw e; }
  let conn = null, closed = false, retry = null, missed = null;
  const connect = () => {
    if (closed) return;
    clearTimeout(retry); missed = null;
    const old = conn, c = peer.disconnected ? null : peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
    conn = c; old?.close();
    retry = setTimeout(connect, 12000); // a host that has just vanished may never answer
    if (!c) return;
    c.on('open', () => { if (conn !== c) return; clearTimeout(retry); missed = 0; on.open(); on.status(); });
    c.on('data', (d) => { if (conn !== c) return; missed = 0; const m = read(d); if (!m) return; if (m.t === 'beat') c.send('{"t":"beat"}'); else on.data(m); });
    c.on('close', () => { if (conn !== c) return; missed = null; clearTimeout(retry); retry = setTimeout(connect, 3000); on.status(); });
  };
  const watch = setInterval(() => { if (missed !== null && ++missed > MISSED_BEATS) { connect(); on.status(); } }, BEAT_MS);
  peer.on('error', (e) => { if (e?.type === 'peer-unavailable') { clearTimeout(retry); retry = setTimeout(connect, 3000); on.status(); } });
  peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 2000));
  connect();
  const up = () => !!conn?.open;
  return { up, send(m) { if (!up()) return false; conn.send(JSON.stringify(m)); return true; }, close() { closed = true; clearTimeout(retry); clearInterval(watch); peer.destroy(); } };
}

/** A move from another device, reduced to the fields the rules read, or null. Add every new action here. */
export function cleanAction(a) {
  const word = (v) => typeof v === 'string' && /^[a-zA-Z0-9#-]{1,40}$/.test(v), words = (v) => Array.isArray(v) && v.length <= 6 && v.every(word);
  if (!a || typeof a !== 'object') return null;
  const o = { type: a.type };
  const photos = () => { if (a.photos === undefined) return true; if (!a.photos || typeof a.photos !== 'object') return false; const e = Object.entries(a.photos); if (e.length > 60 || !e.every(([k, v]) => /^\d{1,2}$/.test(k) && (v === 'fame' || v === 'money'))) return false; o.photos = Object.fromEntries(e); return true; };
  switch (a.type) {
    case 'place':
      if (!word(a.spot)) return null;
      o.spot = a.spot;
      if (a.n !== undefined) { if (!Number.isInteger(a.n)) return null; o.n = a.n; }
      if (a.crew !== undefined) { if (!Number.isInteger(a.crew)) return null; o.crew = a.crew; }
      if (a.cards !== undefined) { if (!words(a.cards)) return null; o.cards = [...a.cards]; }
      for (const k of ['card', 'skill']) if (a[k] !== undefined) { if (!word(a[k])) return null; o[k] = a[k]; }
      if (['techMarket', 'sciMarket'].includes(o.spot) && !o.cards) return null;
      return photos() ? o : null;
    case 'sail': return word(a.dest) && word(a.at) && (a.promise === undefined || word(a.promise)) ? { ...o, dest: a.dest, at: a.at, ...(a.promise ? { promise: a.promise } : {}) } : null;
    case 'home': if (a.skill !== undefined) { if (!words(a.skill)) return null; o.skill = [...a.skill]; } return photos() ? o : null;
    case 'spend': return word(a.card) ? { ...o, card: a.card } : null;
    case 'step': return word(a.to) ? { ...o, to: a.to, ...(a.depot === true ? { depot: true } : {}) } : null;
    case 'peek': case 'reveal': return word(a.node) ? { ...o, node: a.node } : null;
    case 'stop': case 'again': return o;
    case 'sledge': case 'tins': return a.card === undefined ? o : word(a.card) ? { ...o, card: a.card } : null;
    default: return null;
  }
}

/** The game as one player may see it. */
export function viewFor(st, me) {
  const v = structuredClone({ ...st, rng: null, seed: null, log: st.log.slice(-80) });
  for (const d in v.maps) for (const k in v.maps[d].tiles) if (!v.maps[d].shown[k]) v.maps[d].tiles[k] = 'hidden';
  for (const k of ['tech', 'sci']) { v[k].deck = []; v[k].discard = []; }
  if (v.promises) { v.promises.deck = []; v.promises.discard = []; }
  v.players.forEach((p, i) => { if (i !== me) p.hand = p.hand.map(() => 'hidden'); });
  return v;
}

/** Did this move show anybody something new? If so it can't be taken back. */
export function revealed(a, b) {
  const seen = (s) => Object.values(s.maps).reduce((n, m) => n + Object.keys(m.shown).length, 0);
  return seen(a) !== seen(b) || a.players.some((p, i) => p.trips !== b.players[i].trips) || ['tech', 'sci'].some((k) => b[k].market.some((r) => !a[k].market.includes(r)));
}
const bot = (n) => ({ kind: 'bot', name: '', who: null, lean: null, id: null, tok: null, away: false, n });

/** The host's list of who sits where. app.js owns the game itself and is told when to redraw. */
export class HostTable {
  constructor(code, on) { this.code = code; this.on = on; this.seats = []; this.started = false; this.gid = null; this.n = 0; this.room = null; this.timers = new Map(); this.length = 0; this.powers = 0; this.closed = false; }
  static fresh(code, host, on) { const t = new HostTable(code, on); t.seats = [{ ...bot(0), kind: 'host', ...host }, bot(1), bot(2), bot(3)]; return t; }
  static restore(d, on) { const t = new HostTable(d.code, on); Object.assign(t, { seats: d.seats.map((s) => ({ ...s, id: null })), started: d.started, gid: d.gid, n: d.n, length: d.length ?? 0, powers: d.powers ?? 0 }); return t; }
  save() { return { code: this.code, started: this.started, gid: this.gid, n: this.n, length: this.length, powers: this.powers, seats: this.seats.map((s) => ({ ...s, id: null })) }; }
  async open() {
    const room = await hostRoom(this.code, { data: (id, m) => this.data(id, m), gone: (id) => this.gone(id), status: () => this.on.change() });
    if (this.closed) return room.close();
    this.room = room;
    if (this.started) this.seats.forEach((s) => s.kind === 'friend' && this.startAway(s, 45000)); // friends need a while to notice the table is back
  }
  data(id, m) {
    if (m.t === 'hello') return this.hello(id, m);
    const i = this.seats.findIndex((s) => s.id === id);
    if (i < 0) return;
    if (m.t === 'bye') { this.room.drop(id); return; }
    this.on.message(i, m);
  }
  hello(id, m) {
    if (m.v !== PROTOCOL) return this.room.send(id, { t: 'old' });
    const tok = typeof m.tok === 'string' ? m.tok.slice(0, 40) : '';
    const by = (f) => this.seats.findIndex(f);
    let i = by((s) => s.kind === 'friend' && tok && s.tok === tok);
    if (i < 0) i = this.started ? by((s) => s.kind === 'friend' && !s.id && s.away) : by((s) => s.kind === 'bot' || s.kind === 'empty'); // someone back on another phone takes a seat the computer is minding
    if (i < 0) return this.room.send(id, { t: 'full', started: this.started });
    const s = this.seats[i], old = s.id;
    if (!this.started) { Object.assign(s, { kind: 'friend', name: this.freeName(cleanName(m.name) || 'Friend', i), who: this.freeWho(m.who, i) }); }
    s.id = id; s.tok = tok; this.clearAway(s);
    if (old && old !== id) this.room.drop(old);
    this.on.change(true);
  }
  freeName(n, i) { const used = (x) => this.seats.some((s, j) => j !== i && s.name.toLowerCase() === x.toLowerCase()); let out = n; for (let k = 2; used(out); k++) out = `${n.slice(0, 13)} ${k}`; return out; }
  freeWho(w, i) { const used = this.seats.filter((s, j) => j !== i).map((s) => s.who), all = this.on.explorers; return all.includes(w) && !used.includes(w) ? w : all.find((x) => !used.includes(x)); }
  gone(id) {
    const s = this.seats.find((x) => x.id === id);
    if (!s) return;
    s.id = null;
    if (!this.started) Object.assign(s, bot(s.n)); else this.startAway(s, AWAY_MS);
    this.on.change(true);
  }
  startAway(s, ms) { clearTimeout(this.timers.get(s)); this.timers.set(s, setTimeout(() => { if (!s.id && !this.closed) { s.away = true; this.on.change(true); } }, ms)); }
  clearAway(s) { clearTimeout(this.timers.get(s)); s.away = false; }
  send(i, m) { if (this.seats[i]?.id) this.room?.send(this.seats[i].id, m); }
  /** Tells every friend where things stand. */
  publish(st, canUndo) {
    if (!this.room) return;
    const seats = this.seats.map((s) => ({ kind: s.kind, name: s.name, who: s.who, away: s.away, here: s.kind !== 'friend' || !!s.id }));
    this.seats.forEach((s, i) => { if (s.id) this.send(i, st ? { t: 'game', g: this.gid, n: this.n, you: i, seats, back: canUndo(i), st: viewFor(st, i) } : { t: 'lobby', you: i, seats, length: this.length, powers: this.powers }); });
  }
  close() { this.closed = true; this.timers.forEach(clearTimeout); this.seats.forEach((s, i) => this.send(i, { t: 'closed' })); setTimeout(() => this.room?.close(), 300); }
}
