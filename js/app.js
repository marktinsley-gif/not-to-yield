// The screens. All rules live in game.js; this file only shows a state and offers legal actions.
import * as G from './game.js';
import { chooseAction, LEANS } from './bot.js';
import { createRng, randomSeed } from './rng.js';
import { GAME_NAME, GAME_SUBTITLE, DEFAULTS, EDITABLE, freshSettings, getPath, setPath } from './settings.js';
import { icon, meeple, PLAYER, TILE } from './icons.js';
import { CARDS } from './cards.js';
import { mapSvg, tileSvg } from './map.js';
import * as X from './extras.js';
import { newspaper } from './paper.js';
import { PHOTOS } from './photos.js';
import { resultPicture, resultWords } from './share.js';
import { EXPLORER_INFO } from './explorers.js';
import { POWER_TEXT, powerReady } from './powers.js';
import { HostTable, joinRoom, makeCode, normalCode, randomId, cleanName, canPlayOnline, cleanAction, revealed, PROTOCOL } from './online.js';
import { installUpdates } from './update.js';
import { countStart, countEnd } from './count.js';
import { rulesHtml } from './rules.js';
import { promise, SIZES, progress } from './promises.js';

const { MAPS, DESTS, SKILLS, FIELDS, card, placeName } = G;
const KEY = 'not-to-yield-game', NKEY = 'not-to-yield-numbers', PKEY = 'not-to-yield-prefs', HKEY = 'not-to-yield-hosted';
const flag = { get: () => { try { return sessionStorage.getItem('not-to-yield-online'); } catch { return null; } }, set: (v) => { try { v ? sessionStorage.setItem('not-to-yield-online', v) : sessionStorage.removeItem('not-to-yield-online'); } catch { /* the start page still offers the table */ } } };
const EXPLORERS = ['Amundsen', 'Scott', 'Nansen', 'Henson', 'Shackleton', 'Boyd'];
const COLORS = ['red', 'blue', 'black', 'white'];
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const pl = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* no storage here */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* no storage here */ } } };

let st = null, me = 0, undo = [], notes = [], botRng = null, timer = null, ended = false;
let net = null; // online: { role: 'host', table, friends: [{ name, kind, text }] } or { role: 'guest', room, code, ... }
let prefs = { speed: 'normal', who: 'Amundsen', close: true, sound: true, name: '', ...store.get(PKEY) };
let numbers = store.get(NKEY) ?? {};
if (numbers.marketPrices?.length !== DEFAULTS.marketPrices.length) delete numbers.marketPrices; // from before the markets grew
let view = 'act', tab = 'south', picked = null, heard = null, wasMine = false;
const SPEED = { slow: 1500, normal: 650, instant: 0 };

const settings = () => { const S = freshSettings(); for (const [k, v] of Object.entries(numbers)) if (getPath(S, k) !== undefined) setPath(S, k, v); return S; };
const mine = () => st.players[me];
const guest = () => net?.role === 'guest', host = () => net?.role === 'host';
const myTurn = () => !st.over && st.pending.player === me && !(guest() && (net.waiting || !net.room?.up()));
const seatOf = (i) => (host() ? net.table.seats[i] : guest() ? net.seats[i] : null);
const auto = (i) => (host() ? seatOf(i).kind === 'bot' || seatOf(i).away : guest() ? false : i !== me);
const listen = (list) => list.filter((l) => !/^uncovers/.test(l.t));
const snapshot = () => (st && !net ? { st, me, notes, undo: undo.slice(-6) } : null);
function save() {
  if (guest()) return;
  if (host()) return net.table.started && st?.over ? store.del(HKEY) : store.set(HKEY, { at: Date.now(), table: net.table.save(), st: net.table.started ? st : null, notes, friends: net.friends });
  store.set(KEY, snapshot());
}

setTimeout(() => CARDS.forEach((c) => { if (c.art) new Image().src = `img/cards/${c.art}`; }), 400);
setTimeout(() => { for (const k in PHOTOS) new Image().src = `img/photos/${k}.jpg`; }, 3000); // so an enlarged card shows its picture at once

// ---------- start screen ----------
const face = (n, big) => (EXPLORER_INFO[n].art ? `<img src="img/explorers/${EXPLORER_INFO[n].art}" alt="${big ? `Portrait of ${EXPLORER_INFO[n].full}` : ''}" width="480" height="600">` : `<span class="noface" aria-hidden="true">${EXPLORER_INFO[n].full.split(' ').map((w) => w[0]).join('')}</span>`);
const whoCard = () => { const x = EXPLORER_INFO[prefs.who] ?? EXPLORER_INFO.Amundsen; const w = mode === 'bots' ? (prefs.powers ? 'Starting power:' : '') : 'If you play with starting powers:'; return `<b>${x.full}</b><i>${x.life}</i>${w ? `<p class="power"><strong>${w}</strong> ${POWER_TEXT[prefs.who] ?? POWER_TEXT.Amundsen}</p>` : ''}<p>${x.bio}</p>${x.credit ? `<small>${x.credit}</small>` : ''}`; };
const whoPick = () => `<div class="who">${EXPLORERS.map((n) => `<button data-act="who" data-v="${n}" aria-pressed="${prefs.who === n}">${face(n)}<span>${n}</span></button>`).join('')}</div><div class="bio" aria-live="polite">${whoCard()}</div>`;
const nameBox = () => `<label class="name first">What’s your name?<input id="name" value="${esc(prefs.name)}" maxlength="16" autocomplete="off" data-keep></label>`;
const CREDITS = 'Most card pictures were made with AI. The ones worked up from expedition photographs carry a credit on the enlarged card. The ship on the title screen is the Terra Nova, from a photograph by Herbert Ponting, The Great White South, 1923. The pictures at the photograph spots are period photographs and prints, not AI. Map relief: Copernicus WorldDEM-90, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under Copernicus by the European Union and ESA. Coastlines: Natural Earth.';
const page = (body) => { document.body.dataset.screen = 'start'; document.title = GAME_NAME; $('#app').innerHTML = `<div class="start"><header><h1>${GAME_NAME}</h1><p>${GAME_SUBTITLE}</p></header><div class="setup">${body}</div></div>`; };
const openHosted = () => { const h = store.get(HKEY); return h?.table?.code && Date.now() - h.at < 86400000 ? h : null; };
const invited = () => { const c = normalCode(new URLSearchParams(location.search).get('table')); return c && canPlayOnline() && openHosted()?.table.code !== c ? c : null; };
/** The way to Mark's other games, on the start page and with the final scores. It opens in a new tab. */
const MORE_GAMES = '<a class="more-games" href="https://marktinsley-gif.github.io/board-games.html" target="_blank" rel="noopener"><b>Like this? Play my other games</b><span>More from Mark, who made Not to Yield <span aria-hidden="true">↗</span></span></a>';
/** The title screen: your name, then how to play. Choosing an explorer comes next, on a screen of its own. */
function startScreen(problem = '') {
  clearTimeout(timer); st = null; X.stopTour(); X.keepAwake(false);
  const code = invited(), saved = store.get(KEY), hosted = openHosted(), online = canPlayOnline(), changed = Object.keys(numbers).length;
  const btn = (act, t, main, small = '') => `<button class="big${main ? ' main' : ''}" data-act="${act}">${t}${small ? `<small>${small}</small>` : ''}</button>`;
  const carry = `${hosted && online ? btn('reopen', hosted.st ? 'Carry on with your online game' : 'Go back to your table', true, `Table ${hosted.table.code}`) : ''}${saved?.st && !saved.st.over ? btn('continue', 'Carry on with your last game', !hosted) : ''}`;
  document.body.dataset.screen = 'start'; document.title = GAME_NAME;
  $('#app').innerHTML = `<div class="start title"><header><h1>${GAME_NAME}</h1><p>${GAME_SUBTITLE}</p></header><div class="panel">${problem ? `<p class="warn" role="alert">${problem}</p>` : ''}
  ${code ? '<h2>You’re invited to play</h2>' : ''}${nameBox()}
  ${code ? `${btn('choosejoin', 'Join the table', true)}${btn('notable', 'Go to the start page')}` : `${carry}${online ? btn('choosefriends', 'Play with friends', !carry) : ''}${btn('choosebots', 'Play against the computer', !carry && !online)}`}
  <nav class="links"><button data-act="help">How to play</button><button data-act="past">Past games</button>${X.installed() ? '' : '<button data-act="install">Install</button>'}<button data-act="about">About</button>${changed ? `<button data-act="numbers">${pl(changed, 'number')} changed</button>` : ''}</nav>${MORE_GAMES}</div></div>`;
}
let mode = null; // what the explorer screen leads to
function choose(m, back) {
  if (!back) { if (!takeName()) return; history.pushState({ choose: m }, ''); }
  mode = m; document.body.dataset.screen = 'start';
  $('#app').innerHTML = `<div class="start choose"><div class="panel"><div class="top"><h1>Choose your explorer</h1><button class="btn dark small" data-act="back">Back</button></div>${m === 'bots' ? `<div class="powers"><b>Starting powers</b>${seg('powers', 0, POWERS_ON, prefs.powers ? 1 : 0)}<small>${powersText()}</small></div>` : ''}${whoPick()}<div class="then">${m === 'friends' ? `<button class="big main" data-act="host">Host a table</button><p>Your friends join with a link or a code, each on their own phone or computer. The computer plays any empty seats.</p>
  <div class="join"><label class="name">Or join a friend’s table<input id="code" placeholder="Table code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn" data-act="joincode">Join</button></div>` : `<button class="big main" data-act="${m === 'join' ? 'joinlink' : 'new'}" data-v="${m === 'join' ? invited() : ''}">${goAs()}</button>`}</div></div></div>`;
  scrollTo(0, 0);
}
const POWERS_ON = [[0, 'Off'], [1, 'On']];
const powersText = () => 'On gives every explorer one small advantage. Off is simpler for a first game.';
const goAs = () => `${mode === 'join' ? 'Join' : 'Set off'} as ${prefs.who}`;
window.addEventListener('popstate', (e) => { if (st || net || document.body.dataset.screen !== 'start') return; if (e.state?.choose && prefs.name) choose(e.state.choose, true); else startScreen(); });

// ---------- online tables ----------
const seatIcon = ['red', 'blue', 'black', 'white'];
const seatRow = (s, i, mine, tools) => `<li>${meeple(seatIcon[i], 30)}<span><b>${s.kind === 'bot' ? 'Computer player' : s.kind === 'empty' ? 'Nobody' : esc(s.name)}${mine ? ' (you)' : ''}</b><small>${s.kind === 'bot' ? 'A friend can take this seat' : s.kind === 'empty' ? 'Left out, unless a friend joins' : `${s.who}${s.kind === 'host' ? ', hosting' : ''}`}</small></span>${tools && (s.kind === 'bot' || s.kind === 'empty') ? `<button class="btn small" data-act="seat" data-v="${i}">${s.kind === 'bot' ? 'Leave empty' : 'Add computer'}</button>` : ''}</li>`;
const LENGTHS = [[0, 'Full game'], [90, '90 turns each'], [45, '45 turns each']];
const lengthText = (n) => (n ? `The game ends after ${n} turns each.` : 'The game ends when all three goals have been reached, by anyone. A full game can take several hours.');
function lobby() {
  clearTimeout(timer); st = null; X.keepAwake(true);
  const t = host() ? net.table : null, seats = t ? t.seats : net.seats, code = t ? t.code : net.code, up = t ? t.room?.up() : net.room?.up();
  const typing = document.activeElement?.id === 'name';
  if (typing) return;
  if (t && !t.room) return page(`<h2>${net.reopening ? 'Reopening your table' : 'Opening your table'}…</h2><p>${net.reopening ? 'This can take a minute or so. Friends who keep the game open come back to their seats by themselves.' : 'Connecting.'}</p><div class="row"><button class="btn" data-act="quit">Go to the start page</button></div>`);
  if (!t && !seats) return page(`<h2>${net.full ? 'This table is full' : net.old ? 'A different version' : net.closedByHost ? 'The table has closed' : up ? 'Taking your seat…' : 'Looking for the table…'}</h2><p>${net.full ? (net.started ? 'The game has started and every seat is taken.' : 'All four seats are taken.') : net.old ? 'You and the host have different versions of the game. Both reload the page, then try again.' : net.closedByHost ? 'The host has closed it. If they open it again, the same link brings you back.' : `Table ${code}. If this takes more than a few seconds, check that the host has the table open on their screen.`}</p><div class="row"><button class="btn" data-act="quit">Go to the start page</button></div>`);
  const you = t ? 0 : net.you, players = seats.filter((s) => s.kind !== 'empty').length;
  page(`<h2>${t ? 'Your table is open' : `You’re at ${esc(seats[0].name)}’s table`}</h2>${t ? `<p>Send your friends the invitation. The link brings them straight here.</p><div class="codebox"><span>Table code</span><b class="code">${code}</b></div><div class="row"><button class="btn main" data-act="invite">Send the invitation</button><button class="btn" data-act="copylink">Copy the link</button></div>` : '<p>The game starts when the host is ready. Keep this page open.</p>'}
  ${up ? '' : '<p class="warn">Reconnecting…</p>'}<ul class="seats">${seats.map((s, i) => seatRow(s, i, i === you, !!t)).join('')}</ul>
  ${t ? `<h3>Length</h3>${seg('length', 0, LENGTHS, t.length)}<p>${lengthText(t.length)} You can also end a game early from the menu.</p><h3>Starting powers</h3>${seg('powers', 0, POWERS_ON, t.powers ? 1 : 0)}<p>${t.powers ? yours(seats[you]) : powersText()}</p>` : `<p>${lengthText(net.length)}</p><p>${net.powers ? yours(seats[you]) : 'The host has starting powers turned off.'}</p>`}
  <div class="row">${t ? `<button class="btn main big-btn" data-act="deal" ${players < 2 ? 'disabled' : ''}>Start the game</button>` : ''}<button class="btn" data-act="help">How to play</button><button class="btn" data-act="quit">${t ? 'Close the table' : 'Leave the table'}</button></div>`);
}
const yours = (s) => `Every explorer has a starting power. <b>Yours, as ${s.who}:</b> ${POWER_TEXT[s.who] ?? ''}`;
const hostHooks = {
  explorers: EXPLORERS,
  change(seats) { if (!host()) return; if (seats) { save(); publish(); } if (net.table.started && st) { render(); tick(); } else lobby(); },
  message(i, m) {
    if (!host()) return;
    const t = net.table, s = t.seats[i];
    if (m.t === 'note' || m.t === 'feedback') { net.friends.push({ gid: t.gid, kind: m.t, name: s.name, text: String(m.text ?? '').slice(0, 5000), turn: Number(m.turn) || 0, where: String(m.where ?? '').slice(0, 60) }); keepResult(); save(); return; }
    if (!t.started || !st || st.over && m.t !== 'sync') return publish();
    if (m.g !== t.gid || m.n !== t.n) return publish(); // sent before they saw the latest move
    if (m.t === 'undo') { if (canUndo(i)) undoOnline(i); else publish(); return; }
    const a = m.t === 'act' ? cleanAction(m.a) : null;
    if (!a || st.pending.player !== i) return publish();
    try { play(i, a); } catch (e) { if (!(e instanceof G.IllegalAction)) console.warn(e); t.send(i, { t: 'no', why: e instanceof G.IllegalAction ? e.message : 'That move didn’t work.' }); publish(); }
  },
};
const publish = () => net.table.publish(net.table.started ? st : null, canUndo);
async function openTable(table, reopening) {
  net = { role: 'host', table, friends: net?.friends ?? [], reopening };
  flag.set('host'); X.markTable(null); lobby(); scrollTo(0, 0);
  const until = Date.now() + (reopening ? 100000 : 0);
  for (;;) {
    try { await table.open(); break; } catch (e) {
      if (net?.table !== table) return;
      // If the page closed suddenly, the connection server can hold on to the old code for about a minute.
      if (e.code !== 'taken' || Date.now() > until) { net = null; flag.set(null); return startScreen('The connection server couldn’t be reached. Check your connection and that the game isn’t open in another tab, then try again.'); }
      await new Promise((r) => setTimeout(r, 3000));
      if (net?.table !== table) return;
    }
  }
  if (net?.table !== table) return;
  save();
  if (!table.started) lobby();
  return true;
}
function hostTable() { if (!takeName()) return; net = null; notes = []; const t = HostTable.fresh(makeCode(), { name: prefs.name, who: prefs.who }, hostHooks); t.powers = prefs.powers ? 1 : 0; openTable(t, false); }
async function reopenTable() {
  const h = openHosted(); if (!h) return startScreen();
  net = { friends: h.friends ?? [] };
  const table = HostTable.restore(h.table, hostHooks);
  if (await openTable(table, true) && h.st) { st = ownNames(h.st); me = 0; notes = h.notes ?? []; undo = []; ended = st.over; X.keepAwake(true); begin(); publish(); }
}
function deal() {
  const t = net.table, seed = randomSeed(), leans = Object.keys(LEANS), free = EXPLORERS.filter((n) => !t.seats.some((s) => s.who === n));
  t.seats = t.seats.filter((s) => s.kind !== 'empty');
  t.seats.forEach((s, i) => { if (s.kind === 'bot') { s.who = free.splice(Math.floor(Math.random() * free.length), 1)[0]; s.name = t.freeName(s.who, i); s.lean = leans[(seed + i) % leans.length]; } });
  st = G.createGame({ seed, players: t.seats.map((s, i) => ({ name: s.who, real: s.kind === 'bot' ? '' : s.name, who: s.who, color: COLORS[i], bot: s.kind === 'bot', lean: s.lean })), settings: { ...settings(), turnLimit: t.length, powers: t.powers ? 1 : 0 } });
  t.started = true; t.gid = randomId(); t.n = 0; st.id = t.gid;
  me = 0; undo = []; notes = []; ended = false; view = 'act'; tab = 'south'; picked = null; heard = null;
  save(); publish(); begin(); countNew();
}
/** Back to the lobby with the same friends, for another game. */
function rematch() {
  close();
  const t = net.table; t.started = false; t.gid = null;
  t.seats = t.seats.map((s, i) => (s.kind === 'host' || s.id ? { ...s, away: false } : { kind: 'bot', name: '', who: null, lean: null, id: null, tok: null, away: false, n: i }));
  while (t.seats.length < 4) t.seats.push({ kind: 'bot', name: '', who: null, lean: null, id: null, tok: null, away: false, n: t.seats.length });
  st = null; save(); publish(); lobby();
}
const tokenFor = (code) => { const k = `not-to-yield-seat-${code}`; const old = store.get(k); if (old) return old; const tok = randomId(); store.set(k, tok); return tok; };
async function joinTable(code) {
  if (!takeName()) return;
  X.markTable(code); flag.set(code);
  const mineNet = net = { role: 'guest', code, room: null, seats: null, you: null, gid: null, n: -1, waiting: false, length: 0 };
  notes = []; lobby(); scrollTo(0, 0);
  const hello = () => mineNet.room.send({ t: 'hello', v: PROTOCOL, tok: tokenFor(code), name: prefs.name, who: prefs.who });
  try {
    const room = await joinRoom(code, {
      open: () => { mineNet.waiting = false; if (mineNet.room) hello(); },
      data: (m) => { if (net === mineNet) fromHost(m); },
      status: () => { if (net !== mineNet) return; if (st) { render(); if (D && !myTurn()) close(); } else lobby(); },
    });
    if (net !== mineNet) return room.close();
    mineNet.room = room; if (room.up()) hello();
  } catch { if (net === mineNet) { net = null; flag.set(null); startScreen('The connection server couldn’t be reached. Check your connection, then try again.'); } }
}
function fromHost(m) {
  if (m.t === 'old' || m.t === 'full' || m.t === 'closed') {
    if (m.t === 'closed' && st?.over) return;
    Object.assign(net, { old: m.t === 'old', full: m.t === 'full', closedByHost: m.t === 'closed', started: !!m.started, seats: null }); flag.set(null); st = null; close(); net.room.close(); return lobby();
  }
  if (m.t === 'no') { net.waiting = false; return toast(String(m.why).slice(0, 200)); }
  if (m.t === 'lobby') { Object.assign(net, { seats: m.seats, you: m.you, length: m.length, powers: m.powers, gid: null, n: -1, waiting: false }); return lobby(); }
  if (m.t !== 'game' || !m.st?.players) return;
  const fresh = m.g !== net.gid, before = fresh ? null : st, moved = m.n !== net.n;
  Object.assign(net, { seats: m.seats, you: m.you, gid: m.g, n: m.n, back: m.back, waiting: false });
  st = ownNames(m.st); me = m.you;
  if (fresh) { undo = []; notes = []; ended = st.over; view = 'act'; tab = 'south'; picked = null; heard = null; close(); X.keepAwake(true); begin(); return; }
  if (moved && before) follow(before);
  if (D && (!myTurn() || (moved && before?.pending.player !== me))) close();
  after(moved);
}
function quit() {
  const n = net; close(); net = null; flag.set(null); X.markTable(null); st = null;
  if (n?.role === 'host') { n.table.close(); if (!n.table.started) store.del(HKEY); }
  if (n?.role === 'guest') { n.room?.send({ t: 'bye' }); setTimeout(() => n.room?.close(), 300); }
  startScreen();
}
window.addEventListener('pagehide', () => { if (guest()) net.room?.send({ t: 'bye' }); }); // so the others needn't wait a minute to notice
function takeName() {
  const el = $('#name'), n = cleanName(el ? el.value : prefs.name);
  if (!n) { el?.focus(); if (el) { el.setCustomValidity('Enter your name first.'); el.reportValidity(); el.addEventListener('input', () => el.setCustomValidity(''), { once: true }); } return false; }
  prefs.name = n; store.set(PKEY, prefs); return true;
}
/** Online, a move can be taken back until somebody else has moved, unless it showed anybody something new. */
function canUndo(i) { return host() ? undo.at(-1)?.by === i : false; }
function undoOnline(i) { const u = undo.pop(), n = st.logN; st = u.st; st.logN = n + 1; st.log.push({ p: i, t: 'takes back a move.', k: '', n: st.turnNo }); net.table.n++; ended = false; picked = null; if (D && !myTurn()) close(); after(); }
/** One move, by anyone, on the device that runs the game. */
function play(i, a) {
  const before = st;
  st = G.applyAction(st, { ...a, player: i });
  if (host()) { net.table.n++; if (undo.at(-1)?.by !== i || revealed(before, st)) undo = []; if (!revealed(before, st)) undo.push({ st: before, by: i }); }
  else { undo.push(before); if (undo.length > 12) undo.shift(); }
  if (i === me) { picked = null; follow(before); close(); }
  after();
}

function newGame() {
  if (!takeName()) return;
  const seed = randomSeed(), others = EXPLORERS.filter((n) => n !== prefs.who);
  const r = createRng(seed + 1), pick = () => others.splice(Math.floor((r.s = (r.s * 1103515245 + 12345) >>> 0) / 4294967296 * others.length), 1)[0];
  const leans = Object.keys(LEANS);
  const players = [{ name: prefs.who, real: prefs.name, color: 'red' }, ...[1, 2, 3].map((i) => ({ name: pick(), color: COLORS[i], bot: true, lean: leans[(seed + i) % leans.length] }))];
  net = null; st = G.createGame({ seed, players, settings: { ...settings(), powers: prefs.powers ? 1 : 0 } }); st.id = randomId();
  me = 0; undo = []; notes = []; ended = false; view = 'act'; tab = 'south'; picked = null; heard = null;
  begin(); countNew();
}
/** Adds the game just begun to the count of games played (js/count.js), and once it is over, that it was finished. */
let countedEnd = null;
function countNew() { const people = st.players.filter((p) => !p.bot).length; countStart(people, st.players.length - people, st.S.turnLimit ? `${st.S.turnLimit}-turns-each` : 'full-game'); }
function countOver() { if (guest() || countedEnd === st.id) return; countedEnd = st.id; countEnd(); } // a last move taken back and made again is still one game
function begin() { save(); taken = mine().photos.length; botRng = createRng(`${st.seed ?? 0}-${st.turnNo}`); document.body.dataset.screen = 'game'; followMe(); shell(); render(); scrollTo(0, 0); noise(); tick(); if (st.over) results(); else if (!prefs.toured) tour(); else { asked = null; if (marching() && (st.pending.facing || st.pending.moved)) marchPop(null); else askNow(); } }
/** Games begun before explorers and players had separate names. */
function ownNames(s) { for (const p of s.players) if (p.real === undefined) { p.real = ''; if (!p.bot && p.who && p.who !== p.name) { p.real = p.name; p.name = p.who; } } return s; }
function resume(d) { ({ st, me } = d); ownNames(st); notes = d.notes ?? []; undo = d.undo ?? []; ended = st.over; heard = null; net = null; begin(); }

// ---------- playing ----------
function act(a) {
  if (guest()) { if (!myTurn()) return close(); if (net.room.send({ t: 'act', g: net.gid, n: net.n, a })) net.waiting = true; picked = null; close(); return render(); }
  try { play(me, a); } catch (e) { if (e instanceof G.IllegalAction) return toast(e.message); throw e; }
}
/** After this player's own move, show the part of the screen they need next. */
function follow(before) {
  popFrom = before;
  const was = before.players[me], now = mine(), wasMarch = before.pending.kind === 'march' && before.pending.player === me, isMarch = st.pending.kind === 'march' && st.pending.player === me;
  if (was.trips !== now.trips || !!was.trip !== !!now.trip) { followMe(); view = iceView(); } else if (isMarch && !wasMarch) { followMe(); view = 'map'; } else if (wasMarch && !isMarch) view = iceView();
}
function after(moved = true) { if (moved) picked = null; save(); if (host()) publish(); render(); if (view === 'map' && moved) centre(); noise(); newPhoto(); marchNews(); askNow(); tick(); if (st.over && !ended) { ended = true; countOver(); keepResult(); if (!X.touring()) results(); } }
/** Sounds, and a sign that it's your turn. */
function noise() {
  const n = st.logN ?? 0, mineNow = myTurn() && !st.over, lines = heard !== null && n > heard && n - heard < 20 ? st.log.slice(heard - n) : [];
  const name = ['goal', 'sail', 'big'].find((k) => lines.some((l) => l.k === k)) ?? (lines.some((l) => /^marches/.test(l.t)) ? 'march' : lines.length ? 'move' : null), turn = mineNow && !wasMine && heard !== null;
  heard = n; wasMine = mineNow;
  if (prefs.sound && (net || prefs.speed !== 'instant')) { if (name) X.sound(name); if (turn && net) { X.sound('turn', name ? 0.5 : 0); navigator.vibrate?.(80); } }
  document.title = net && mineNow ? `Your turn: ${GAME_NAME}` : GAME_NAME;
}
/** The picture you have just taken pops up; it can be opened again from your expedition. */
let taken = 0;
const picOf = (x) => PHOTOS[`${x.d}-${x.k}`];
function showPhoto(x, fresh) {
  const P = picOf(x); if (!P) return;
  open(fresh ? 'You take a photograph' : 'Your photograph', `<figure class="photo"><img src="img/photos/${x.d}-${x.k}.jpg" width="${P.w}" height="${P.h}" alt=""><figcaption><span class="at">${icon(x.d === 'passage' ? 'pass' : x.d, 20)} ${esc(x.where[0].toUpperCase() + x.where.slice(1))}<em>Worth ${x.n} at a lecture</em></span><b>${esc(P.title)}</b><span class="ph">${esc(P.history)}</span><small>${esc(P.credit ?? '')}</small></figcaption></figure>`);
}
function newPhoto() { const l = mine().photos, more = l.length > taken; taken = l.length; if (more && !X.touring() && !st.over && !D) showPhoto(l.at(-1), true); }
const thumb = (x, i) => (picOf(x) ? `<button class="thumb" data-act="photo" data-v="${i}" aria-label="${esc(picOf(x).title)}, worth ${x.n}"><img src="img/photos/${x.d}-${x.k}.jpg" alt=""><i>${x.n}</i></button>` : '');
/** On the ice, a phone goes back to whichever of the actions or the map its player last chose. */
const iceView = () => (mine().trip && prefs.iceMap ? 'map' : 'act');
function followMe() { const t = mine().trip; if (t) tab = t.dest; }
function tick() {
  clearTimeout(timer);
  if (!st || st.over || guest() || !auto(st.pending.player)) return;
  const wait = SPEED[prefs.speed] * (st.pending.kind === 'march' ? 0.35 : 1);
  timer = setTimeout(() => {
    if (!st || st.over || !auto(st.pending.player)) return;
    do { st = G.applyAction(st, chooseAction(st, botRng)); if (host()) { net.table.n++; undo = []; } } while (prefs.speed === 'instant' && !st.over && auto(st.pending.player));
    if (D && !myTurn()) close();
    after();
  }, wait);
}
function takeBack() {
  if (guest()) { net.room.send({ t: 'undo', g: net.gid, n: net.n }); return; }
  if (host()) { if (canUndo(me)) { close(); undoOnline(me); } return; }
  if (!undo.length) return; st = undo.pop(); ended = false; picked = null; followMe(); close(); after();
}

// ---------- drawing the game ----------
function shell() {
  $('#app').innerHTML = `<div class="game"><header class="bar"><h1>${GAME_NAME}</h1><button class="btn dark small" data-act="menu">Menu</button></header>
  <div class="players" id="players"></div>
  <main class="cols"><section class="act" id="act" aria-label="Actions"></section><div class="mid"><section class="maps" id="maps" aria-label="Maps"></section><div class="you" id="you"></div></div></main>
  <section class="prompt" id="prompt" aria-live="polite"></section>
  <nav class="views" id="views"></nav></div>`;
}
function render() {
  document.body.dataset.view = view;
  $('#players').innerHTML = st.players.map((p) => `<button class="pl${p.id === me ? ' me' : ''}" style="--c:${PLAYER[p.color]}" data-act="player" data-v="${p.id}" data-on="${st.pending.player === p.id ? 1 : 0}"><b>${esc(p.name)}</b><span class="big">${p.fame}</span><span class="real">${p.id === me ? `${esc(p.real) || 'You'}${p.real ? '<i> (you)</i>' : ''}` : p.real ? esc(p.real) : 'Computer'}</span><span class="at">${whereShort(p)}</span></button>`).join('');
  renderAct(); renderMap(); renderYou(); renderPrompt(); if (dlg.open) flicked(true);
  $('#views').innerHTML = [['act', mine().trip ? 'march' : 'home', mine().trip ? 'On the ice' : 'Home'], ['map', 'flag', 'Maps'], ['you', 'workshop', 'You and cards']].map(([v, i, t]) => `<button data-act="view" data-v="${v}" aria-selected="${view === v}">${icon(i, 20)}${t}</button>`).join('');
}
const SHORT = { north: 'North', passage: 'Passage', south: 'South' };
const whereShort = (p) => (seatOf(p.id)?.away ? 'Computer playing' : p.trip ? `${SHORT[p.trip.dest]}, ${MAPS[p.trip.dest].nodes[p.trip.at].n}` : whereIs(p));
const whereIs = (p) => (p.trip ? `${MAPS[p.trip.dest].name}, ${MAPS[p.trip.dest].nodes[p.trip.at].n}` : st.ending !== null ? 'Finished' : 'At home');

const HOME_ICON = { sponsors: 'money', supplies: 'supply', techMarket: 'workshop', sciMarket: 'science', workshop: 'workshop', training: 'training', recruitment: 'crew', lecture: 'fame', oddjobs: 'oddjobs', march: 'march', research: 'science', photograph: 'publicity', depot: 'depot', camp: 'camp' };
function what(k) {
  const p = mine(), S = st.S;
  return {
    sponsors: `Gain ${G.sponsorPay(st, p)} money`, supplies: `Buy supplies for ${S.supplyPrice} money each`, techMarket: `Buy up to ${S.buyLimit} cards`, sciMarket: `Buy up to ${S.buyLimit} cards`,
    workshop: 'Play a technology card', training: `Pay ${S.trainingCost} money to go up 1 level`, recruitment: `Pay ${S.recruitCost} money for 1 more crew`, lecture: `Turn photographs into fame ${S.photoRule === 1 ? 'and' : 'or'} money`, oddjobs: `Gain ${S.oddJobs} money`,
    march: `Move up to ${S.marchByNavigation[p.skills.navigation] + G.marchExtra(p)}, paying supplies`, research: `Play a science card, or take a reading for ${S.readingFame} fame`, photograph: 'Take the photo token here',
    depot: 'Leave a depot here', camp: `Gain ${pl(G.campGain(st, p), 'supply', 'supplies')}`,
  }[k];
}
function spot(k) {
  const p = mine(), area = st.home[k] ?? st.ice[k], n = G.spotCount(st, k), right = !!p.trip === (k in st.ice);
  const why = !right ? '' : G.whyNot(st, p, k), ok = right && !why && myTurn() && st.pending.kind === 'turn';
  const full = area.length >= n;
  const dots = area.map((x) => `<span class="dot${x.captain ? ' cap' : ''}">${meeple(st.players[x.p].color, x.captain ? 32 : 24)}</span>`).join('') + (n === Infinity ? '<span>Never full</span>' : '<span class="dot"></span>'.repeat(Math.max(0, n - area.length)));
  const note = right && p.free && why ? why : ok && full ? 'Full, so your captain would go here.' : what(k);
  return `<button class="sp${ok ? ' ok' : ''}" data-act="spot" data-v="${k}" ${ok ? '' : 'disabled'}><span class="t">${icon(HOME_ICON[k])}${G.SPOT_NAMES[k]}</span><span class="w">${note}</span><span class="dots" aria-label="${pl(area.length, 'spot')} taken">${dots}</span></button>`;
}
/** A card's picture, or a plain panel with its symbol until it has one. */
const GROUP_ICON = { Ship: 'ship', 'Travel gear': 'march', 'Camp and food': 'camp', 'Instruments and press': 'publicity' };
const art = (c) => !c.art ? `<span class="noart">${icon(c.fieldIcon ?? GROUP_ICON[c.group], 44)}</span>` : `<img src="img/cards/${c.art}" alt="" decoding="sync" style="object-position:${c.focus}">`;
const badge = (c) => (c.track && c.level ? `<span class="lvb b-${c.track}" title="${cap(c.track)} ${c.level}" aria-label="${cap(c.track)} ${c.level}">${icon(c.track, 17)}${c.level}</span>` : '');
const FIELD = Object.fromEntries(FIELDS.map((f) => [f, CARDS.find((c) => c.group === f)]));
const whereText = (c) => (c.node ? `${MAPS[c.map].nodes[c.node].label} only` : c.map ? `Any ${MAPS[c.map].name} site` : 'Any research site');
/** A science card's tabs: its field, and where it can be played. Small cards show the icons alone. */
const tabs = (c, full) => (c.deck === 'sci' ? `<span class="ft" title="${c.group}">${icon(c.fieldIcon, 18)}${full ? c.group : ''}</span><span class="lt" title="${whereText(c)}">${c.places.map((k) => icon(k, 18)).join('')}${full ? whereText(c) : ''}</span>` : '');
const frame = (c) => (c.colour ? ` style="--f:${c.colour}"` : '');
function mini(r, i) {
  const c = card(r), price = st.S.marketPrices[i];
  return `<button class="mini ${c.deck}${price > mine().money ? ' cant' : ''}"${frame(c)} data-act="card" data-v="${r}" aria-label="${esc(c.name)}, ${c.track && c.level ? `${c.track} ${c.level}, ` : ''}${c.fame ? `${c.fame} fame, ${c.group}, ${whereText(c)}, ` : ''}${done(c) ? 'already played, ' : ''}${price} money"><span class="pic">${art(c)}${badge(c)}${tabs(c)}</span><span class="n">${esc(c.name).replace('Cinemato', 'Cinemato&shy;').replace('Jeannette', 'Jean&shy;nette')}</span><span class="pr">${done(c) ? '<span class="pd">Done</span>' : `<span class="fm">${c.fame ? `${icon('fame', 15)}${c.fame}` : ''}</span>`}<span>${icon('money', 16)}${price}</span></span></button>`;
}
function renderAct() {
  const p = mine(), ice = !!p.trip, turn = myTurn() && st.pending.kind === 'turn', el = $('#act');
  el.classList.toggle('ice', ice);
  const crew = `<span class="purse"><b title="Money" aria-label="${p.money} money">${icon('money')}${p.money}</b><b title="Supplies" aria-label="${p.supplies} of ${G.shipCap(st, p)} supplies">${icon('supply')}${p.supplies}/${G.shipCap(st, p)}</b><b title="Crew left to place" aria-label="${p.free} of ${p.crew} crew left">${meeple(p.color, 22)}${p.free}/${p.crew}</b></span>`;
  if (ice) {
    el.innerHTML = `<div class="head"><h2>On the ice</h2>${crew}</div>${spot('march')}<div class="pair">${['research', 'photograph', 'depot', 'camp'].map(spot).join('')}</div>
    <button class="sail${turn && !p.free ? ' now' : ''}" data-act="home" ${turn ? '' : 'disabled'}>${icon('home', 34)}<span>Come home<small>${G.levelsDue(st, p) ? 'You have beaten your best, so a skill goes up.' : `You haven’t beaten your best of ${p.best[p.trip.dest] === 1 ? 'nothing yet' : `space ${p.best[p.trip.dest]}`} here.`}</small></span></button>${promiseNow(p)}${legend()}`;
  } else {
    el.innerHTML = `<div class="head"><h2>Home</h2>${crew}</div><div class="pair">${spot('sponsors')}${spot('supplies')}</div>
    <div class="mk">${spot('techMarket')}<div class="cards5${st.S.marketPrices.length === 10 ? " two" : ""}">${st.tech.market.map(mini).join('')}</div></div><div class="mk">${spot('sciMarket')}<div class="cards5${st.S.marketPrices.length === 10 ? " two" : ""}">${st.sci.market.map(mini).join('')}</div></div>
    <div class="pair">${['workshop', 'training', 'recruitment', 'lecture'].map(spot).join('')}</div>${spot('oddjobs')}
    <button class="sail${turn && !p.free ? ' now' : ''}" data-act="sail" ${turn ? '' : 'disabled'}>${icon('ship', 34)}<span>Set sail<small>Call back your crew and choose a landing.</small></span></button>`;
  }
  el.innerHTML += (ice ? '' : promises()) + forecast();
}
const WX = { fair: 'Fair +1', calm: 'Calm', storm: 'Storm −1', ice: 'Heavy ice' };
const forecast = () => `<div class="mk"><h3>Forecast for the next four sailings</h3><table class="fc"><thead><tr><td></td>${['Next', '2nd', '3rd', '4th'].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${['north', 'passage', 'south'].map((d) => `<tr><th>${MAPS[d].name}</th>${st.forecast.map((f) => `<td class="${f[d] === 'ice' ? 'w-ice' : f[d]}">${WX[f[d]]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
// ---------- promises to your backers (when the setting is on) ----------
const payText = (q) => { const x = G.promisePay(st, q, mine()); return `<span class="pay"><b>${icon('fame', 17)}${x.fame}</b><b>${icon('money', 17)}${x.money}</b><i>or lose ${x.lost} fame</i></span>`; };
const mapTag = (q) => (q.map ? `<span class="fld">${icon(q.map === 'passage' ? 'pass' : q.map, 18)}</span>${MAPS[q.map].name}` : 'Any map');
const promiseCard = (id, o = {}) => { const q = promise[id]; return `<button class="prom s${q.size}" data-act="${o.set ? 'set' : 'promise'}" ${o.set ? `data-k="promise" aria-pressed="${!!o.on}"` : ''} data-v="${id}" ${o.no ? 'disabled' : ''}><img src="img/cards/${q.art}.jpg" alt="" style="object-position:${q.focus ?? '50% 50%'}"><span><b>${esc(q.who)}</b><span>${q.text}</span>${o.note ? `<em>${o.note}</em>` : ''}<small>${mapTag(q)}, ${SIZES[q.size].toLowerCase()}</small>${payText(q)}</span></button>`; };
const promises = () => (st.promises ? `<div class="mk"><h3>Promises to your backers</h3><p class="hint">You can take one of these when you set sail. Tap one for its history.</p><div class="proms">${st.promises.row.map((id) => promiseCard(id)).join('')}</div></div>` : '');
const recordNote = (q, d) => (q.record && d ? `The record there is ${st.record[d] < 2 ? 'nothing yet' : `space ${st.record[d]}`}.` : '');
/** The promise this player is sailing with, and how it stands. */
function promiseNow(p) {
  const q = promise[p.trip?.promise];
  if (!q) return '';
  const ok = G.promiseKept(p);
  return `<button class="prom now${ok ? ' done' : ''}" data-act="promise" data-v="${q.id}"><img src="img/cards/${q.art}.jpg" alt="" style="object-position:${q.focus ?? '50% 50%'}"><span><small>${p.id === me ? 'Your promise' : 'Promise'} to ${esc(q.who.replace(/^The /, 'the '))}</small><b>${q.text}</b><em>${ok ? `Done${q.left ? ', if you come home with these supplies' : ''}. It pays when ${p.id === me ? 'you come' : 'they come'} home.` : cap(progress(q, p.trip, p.supplies)) + '.'}</em>${payText(q)}</span></button>`;
}
function showPromise(id) { const q = promise[id], x = G.promisePay(st, q, mine()); open(esc(q.who), `<div class="hazard"><img src="img/cards/${q.art}.jpg" alt="" style="object-position:${q.focus ?? '50% 50%'}"></div><p><b>${q.text}</b></p><p>${q.map ? `For voyages to the ${MAPS[q.map].name}.` : 'For a voyage to any map.'} ${SIZES[q.size]}: keep it for ${x.fame} fame and ${x.money} money when you come home, or lose ${x.lost} fame.</p>${q.record ? `<p>The furthest anyone has gone so far: ${['north', 'passage', 'south'].map((d) => `${MAPS[d].name} ${st.record[d] < 2 ? 'nowhere yet' : `space ${st.record[d]}`}`).join(', ')}.</p>` : ''}<p class="hist">${q.job ? `${cap(q.job)}. ` : ''}${q.history}</p>${q.credit ? `<p><small>${esc(q.credit)}</small></p>` : ''}`); }
const legend = () => `<div class="mk"><h3>Cost to enter a space</h3><div class="row" style="gap:6px 14px;font-size:15px">${Object.keys(TILE).map((t) => `<span class="row" style="gap:6px"><svg width="28" height="28" viewBox="-22 -22 44 44">${tileSvg(t)}</svg>${G.TERRAIN[t]}${t === 'blocked' ? '' : `: ${1 + G.extraFor(st, mine(), t)}`}</span>`).join('')}</div></div>`;

/** Two unnamed spaces can have the same number, so say where each is on the map. */
function whichWay(t, to) {
  const N = MAPS[t.dest].nodes, n = N[to], twins = G.NEXT[t.dest][t.at].map((k) => N[k]).filter((x) => x !== n && !x.label && x.n === n.n);
  if (n.label || !twins.length) return '';
  const wide = Math.max(...twins.map((x) => Math.abs(x.x - n.x))) >= Math.max(...twins.map((x) => Math.abs(x.y - n.y))), v = (x) => (wide ? x.x : x.y);
  return `, ${twins.every((x) => v(x) > v(n)) ? (wide ? 'on the left' : 'the upper one') : twins.every((x) => v(x) < v(n)) ? (wide ? 'on the right' : 'the lower one') : 'in the middle'}`;
}
/** Every way to take one step from here: { to, label, actions: [{ label, action, ok }] }. */
function steps() {
  if (!myTurn() || st.pending.kind !== 'march') return [];
  const p = mine(), t = p.trip, P = st.pending;
  if (P.left < 1) return [];
  return (P.facing ? [P.facing] : G.NEXT[t.dest][t.at]).map((to) => {
    const c = G.stepCost(st, p, to), n = MAPS[t.dest].nodes[to], name = n.label ? `${n.label} (${n.n})` : `space ${n.n}${whichWay(t, to)}`;
    const o = { to, name, c, back: n.n < MAPS[t.dest].nodes[t.at].n, actions: [] };
    if (c.blocked) return o;
    if (c.depot === 'own') o.actions.push({ label: 'your depot, no supplies', a: { type: 'step', to }, ok: true });
    else if (c.hidden) o.actions.push({ label: `unexplored, ${c.min === c.max ? c.min : `${c.min} to ${c.max}`} supplies`, a: { type: 'step', to }, ok: true });
    else {
      o.actions.push({ label: pl(c.cost, 'supply', 'supplies'), a: { type: 'step', to }, ok: c.cost <= p.supplies });
      if (c.other !== null && c.other !== undefined && c.cost > 0) o.actions.push({ label: `${st.players[c.other].name}’s depot, ${st.S.depotFame} fame`, a: { type: 'step', to, depot: true }, ok: true });
    }
    return o;
  });
}
// ---------- a March, told in pop-ups ----------
const OBSTACLE = {
  blizzard: { art: 'home-of-the-blizzard', at: '50% 22%', title: 'A blizzard', go: 'Push on through' },
  crevasses: { art: 'rope-ladder', at: '50% 32%', title: 'Crevasses', go: 'Cross them' },
  water: { art: 'the-floating-barrier', at: '50% 62%', title: 'Open water', go: 'Get across' },
  blocked: { art: 'erebus-and-terror', at: '50% 60%', title: 'Blocked by ice' },
};
const SAVER = { blizzard: 'netsilik-clothing', crevasses: 'rope-ladder', water: 'halkett-boat' };
let popFrom = null; // the game before the move just made
const marching = () => myTurn() && st.pending.kind === 'march';
const spaceName = (d, k) => { const n = MAPS[d].nodes[k]; return n.label ? `${n.label} (space ${n.n})` : `space ${n.n}`; };
const tileIcon = (t, s = 34) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="-22 -22 44 44">${tileSvg(t)}</svg>`;
const banner = (t) => `<div class="hazard"><img src="img/cards/${OBSTACLE[t].art}.jpg" alt="" style="object-position:${OBSTACLE[t].at}">${tileIcon(t, 68)}</div>`;
const choice = (a, title, small, o = {}) => `<button class="${o.big ? 'big' : ''}" data-act="do" data-sure="${o.sure ? 1 : ''}" data-a='${JSON.stringify(a)}' ${o.off ? 'disabled' : ''}>${o.img ? `<img src="img/cards/${o.img}" alt="">` : ''}<span><b>${title}</b><small>${small}</small></span></button>`;
const cardChoice = (r, a, small) => choice(a, `${a.type === 'spend' ? 'Spend' : a.type === 'tins' ? 'Open' : 'Use'} ${esc(card(r).name)}`, small, { img: card(r).art });
const foodChoices = (p) => (p.supplies >= G.shipCap(st, p) ? [] : [
  ...p.hand.filter((r) => card(r).spend === 'supply').map((r) => cardChoice(r, { type: 'spend', card: r }, `Take ${pl(st.S.spendSupply, 'supply', 'supplies')}. The card is discarded.`)),
  ...G.held(p, G.TINS).map((r) => cardChoice(r, { type: 'tins', card: r }, `Take up to ${G.TINS[card(r).id].n} supplies. It works once.`))]);
const scene = (art, at, say) => `<div class="hazard low"><img src="img/cards/${art}.jpg" alt="" style="object-position:${at}"></div><p><b>${say}</b></p>`;
function popUp(html, live) { open(...html); D = live ? { kind: 'march' } : null; }
/** Something hard is in the way. known: it was already face up, so choosing another way is still possible. */
function obstaclePop(to, known) {
  const p = mine(), t = p.trip, tile = st.maps[t.dest].tiles[to], c = G.stepCost(st, p, to), here = spaceName(t.dest, t.at), extra = tile && !c.eased ? G.extraFor(st, p, tile) : 0, O = OBSTACLE[tile], ok = c.cost <= p.supplies;
  const why = [extra && `${1} to march and ${extra} more for the ${G.TERRAIN[tile].toLowerCase()}`, t.heavy && '1 more for heavy ice on your first space'].filter(Boolean).join(', and ');
  const ways = [choice({ type: 'step', to }, `${O?.go ?? 'March on'}: pay ${pl(c.cost, 'supply', 'supplies')}`, ok ? `You go on to ${spaceName(t.dest, to)} and have ${p.supplies - c.cost} left.` : `You have only ${p.supplies}.`, { big: ok, off: !ok, sure: true })];
  if (c.other !== null && c.other !== undefined && c.cost > 0) ways.push(choice({ type: 'step', to, depot: true }, `Use ${esc(st.players[c.other].name)}’s depot`, `It costs no supplies, but you give ${esc(st.players[c.other].name)} ${st.S.depotFame} fame.`, { sure: true }));
  if (!ok) ways.push(...foodChoices(p));
  ways.push(known ? '<button data-act="close"><span><b>Choose another way</b><small>You haven’t moved yet.</small></span></button>' : choice({ type: 'stop' }, 'Stay put and end your turn', `You stay at ${here}.`, { big: !ok }));
  popUp([O ? `${O.title} ahead` : 'Not enough supplies', `${O ? banner(tile) : ''}<p>${known ? 'This is the way to' : 'You uncover the way to'} ${spaceName(t.dest, to)}. ${O ? `It costs ${pl(c.cost, 'supply', 'supplies')}${why ? `: ${why}` : ''}.` : `The going is clear, but it still costs ${pl(c.cost, 'supply', 'supplies')}${t.heavy ? ', including 1 for heavy ice' : ''}.`} You have ${p.supplies}.</p><h3>What will you do?</h3><div class="pick march">${ways.join('')}</div>`], true);
}
/** What the last move did, then what can be done next. */
function marchPop(before) {
  const p = mine(), t = p.trip, P = st.pending, m = st.maps[t.dest];
  if (P.facing) return obstaclePop(P.facing);
  const was = before?.players[me], d = t.dest, n = MAPS[d].nodes[t.at], stepped = was?.trip && was.trip.at !== t.at, tile = m.tiles[t.at], facts = [], fact = (i, s) => facts.push(`<li>${i}<span>${s}</span></li>`);
  const goal = stepped && !was.goals[d] && p.goals[d];
  if (goal) fact(icon('fame', 30), `You are ${ord(p.goals[d])} to get here, for <b>${st.S.goals[d][p.goals[d] - 1] ?? 0} fame</b>.`);
  if (stepped) {
    const fresh = tile && !before.maps[d].shown[t.at], paid = was.supplies - p.supplies, saver = SAVER[tile] && G.extraFor(st, p, tile) === 0 && p.tech.find((r) => (card(r).fx ?? card(r).id) === SAVER[tile]), lost = was.fame - p.fame;
    if (tile) fact(tileIcon(tile, 30), `${tile === 'clear' ? (fresh ? 'You uncover clear going' : 'The going is clear') : `${fresh ? 'You uncover' : 'You get past'} ${{ blizzard: fresh ? 'a blizzard' : 'the blizzard', crevasses: fresh ? 'crevasses' : 'the crevasses', water: fresh ? 'open water' : 'the open water' }[tile] ?? 'the ice'}`}${saver ? `, and your ${esc(card(saver).name)} card saves you the extra supplies` : (t.eased ?? 0) > (was.trip.eased ?? 0) ? ', and your starting power saves you the extra supplies' : ''}.`);
    fact(icon('supply', 30), `${paid > 0 ? `You pay ${pl(paid, 'supply', 'supplies')}` : m.depots[t.at] === me ? 'Your depot means you pay nothing' : lost > 0 ? `You use a depot, pay no supplies and give its owner ${lost} fame` : 'You pay no supplies'}. You have ${p.supplies} left.`);
    if (n.n > p.best[d] && !(was.trip.far > p.best[d])) fact(icon('training', 30), 'This is your furthest yet here, so a skill goes up when you come home.');
    if (t.promise && !G.promiseKept(was) && G.promiseKept(p)) fact(icon('fame', 30), `<b>You have done what you promised ${esc(promise[t.promise].who.replace(/^The /, 'the '))}.</b> It pays when you come home${promise[t.promise].left ? ' with those supplies' : ''}.`);
    if (m.photos[t.at]) fact(icon('publicity', 30), `There is a photograph to take here, worth ${m.photos[t.at]}.`);
    if (n.site) fact(icon('science', 30), 'This is a research site.');
  } else if (before) {
    const k = G.NEXT[d][t.at].find((x) => m.shown[x] && !before.maps[d].shown[x]);
    if (k) fact(tileIcon(m.tiles[k], 30), `You look ahead and see ${G.TERRAIN[m.tiles[k]].toLowerCase()} at ${spaceName(d, k)}.`);
    const more = P.left - (before.pending.left ?? 0), food = p.supplies - was.supplies;
    if (p.free < was.free) fact(meeple(p.color, 30), `You send another crew member, who can march up to ${pl(P.left, 'space')}.`);
    else if (more > 0) fact(icon('push', 30), `You gain ${pl(more, 'more space', 'more spaces')}${P.freeSteps ? `, and ${pl(P.freeSteps, 'space')} will cost no supplies` : ''}.`);
    if (food > 0) fact(icon('supply', 30), `You take ${pl(food, 'supply', 'supplies')}. You have ${p.supplies}.`);
  }
  const ss = steps(), on = ss.filter((s) => !s.back && !s.c.blocked), can = on.some((s) => s.actions.some((a) => a.ok)), stay = choice({ type: 'stop' }, P.moved || P.again ? 'End turn' : 'Stay put and end your turn', P.moved || P.again ? `Stay at ${spaceName(d, t.at)}.` : `Stay at ${spaceName(d, t.at)} without marching.`, { big: !can });
  const go = can ? on.flatMap((s) => s.actions.map((a) => choice(a.a, `March ${P.moved || P.again ? 'on ' : ''}to ${spaceName(d, s.to)}${whichWay(t, s.to)}`, `${cap(a.label)}${!s.c.hidden && s.c.tile && s.c.tile !== 'clear' ? `, ${G.TERRAIN[s.c.tile].toLowerCase()}` : ''}`, { off: !a.ok, big: a.ok && on.length === 1 && a === s.actions[0] }))) : [];
  const back = P.left < 1 ? [] : ss.filter((s) => s.back && !s.c.blocked).flatMap((s) => s.actions.map((a) => choice(a.a, `March back to ${spaceName(d, s.to)}`, cap(a.label), { off: !a.ok })));
  const extra = [...(P.peek && !P.moved ? ss.filter((s) => s.c.hidden).map((s) => choice({ type: 'peek', node: s.to }, `Look ahead at ${spaceName(d, s.to)}${whichWay(t, s.to)}`, 'Turn its tile face up before you choose.')) : []), ...(P.drift ? [] : G.held(p, G.SLEDGES).map((r) => cardChoice(r, { type: 'sledge', card: r }, `March ${G.SLEDGES[card(r).id]} more spaces for no supplies. It works once.`))),
    ...(P.left < 1 ? p.hand.filter((r) => card(r).spend === 'push').map((r) => cardChoice(r, { type: 'spend', card: r }, `March ${pl(st.S.spendPush, 'more space', 'more spaces')}, paying supplies as usual. The card is discarded.`)) : []),
    ...(!can && (P.left > 0 || !p.supplies) ? foodChoices(p) : [])];
  const again = P.left < 1 && G.canMarchAgain(st, p) ? choice({ type: 'again' }, 'Send another crew member', `March up to ${pl(st.S.marchByNavigation[p.skills.navigation] + G.marchExtra(p), 'more space', 'more spaces')} in this turn. You have ${pl(p.free, 'crew member')} left.`) : '';
  if (st.S.manyCrew && P.left < 1 && P.found && p.free) fact(meeple(p.color, 30), 'You turned over new terrain, so your next crew member has to wait for your next turn.');
  const ask = can && !P.moved && !P.again ? `You can march up to ${pl(P.left, 'space')}, and have ${pl(p.supplies, 'supply', 'supplies')}.` : can ? `You can march ${pl(P.left, 'more space', 'more spaces')}. Go on, or end your turn?` : P.left > 0 ? (on.length ? 'You don’t have the supplies to go further.' : 'There is no way further on from here. End your turn, or go back?') : again ? `That’s the end of this march. End your turn, or ${extra.length ? 'keep going' : 'send another crew member'}?` : extra.length ? 'That’s the end of your march. End your turn, or use a card?' : 'That’s the end of your march.';
  popUp([goal ? `You reach the ${MAPS[d].name}!` : stepped ? `You march to ${n.label ?? `space ${n.n}`}` : P.moved || P.again ? 'Your march' : P.drift ? 'The ice carries you' : 'Where will you march?', `${facts.length ? `<ul class="facts">${facts.join('')}</ul>` : ''}<h3>${ask}</h3><div class="pick march">${(can ? [...go, stay] : [stay]).join('')}${back.join('')}${again}${extra.join('')}</div>`], true);
}
/** After a move: was it part of this player's March, and what is there to tell? */
function marchNews() {
  const b = popFrom; popFrom = null;
  if (!b || st.over || X.touring() || b.pending.kind !== 'march' || b.pending.player !== me) return;
  const was = b.players[me], now = mine();
  if (marching()) { const sig = (s) => JSON.stringify([s.pending, s.players[me].trip.at, s.players[me].supplies, s.maps[now.trip.dest].shown]); if (sig(b) !== sig(st)) marchPop(b); return; }
  const k = was.trip && now.trip && G.NEXT[was.trip.dest][was.trip.at].find((x) => st.maps[was.trip.dest].shown[x] && !b.maps[was.trip.dest].shown[x] && st.maps[was.trip.dest].tiles[x] === 'blocked');
  if (k) popUp(['Blocked by ice', `${banner('blocked')}<p>You uncover the way to ${spaceName(was.trip.dest, k)}, and thick ice blocks it. Nobody can get through${st.players.some((q) => G.shipIs(q, 'gjoa')) ? ', except in the Gjøa' : ''}.</p><p>You stay at ${spaceName(was.trip.dest, was.trip.at)}, and your turn is over. It costs you no supplies.</p>`], false);
}
/** Things a player must do now open by themselves, once each; closing one leaves the same choice in the bar. */
let asked = null;
function askNow() {
  if (!st || st.over || dlg.open || book.open || document.body.dataset.screen !== 'game' || X.touring() || !myTurn()) return;
  const P = st.pending, p = mine(), what = P.kind === 'turn' ? (p.free ? null : p.trip ? 'home' : 'sail') : P.kind === 'reveal' ? 'reveal' : P.kind === 'march' && !P.facing && !P.moved && !P.again ? 'march' : null, key = `${st.id ?? net?.gid}/${st.turnNo}/${what}`;
  if (!what || asked === key) return;
  asked = key;
  if (what === 'march') return marchPop(null);
  if (what === 'reveal') return popUp(['Turn over a tile', '<p data-map>Choose one hidden tile anywhere on this map, and turn it face up.</p>'], true);
  DO[what]();
}
/** A step onto hard terrain that is already face up asks first. */
function hard(a) { const p = mine(); if (a.type !== 'step' || a.depot || !marching() || st.pending.facing) return false; const c = G.stepCost(st, p, a.to); return !c.hidden && !c.blocked && c.depot !== 'own' && c.cost > 0 && !!OBSTACLE[c.tile] && G.extraFor(st, p, c.tile) > 0; }
function go(a, sure) { if (!sure && hard(a)) return obstaclePop(a.to, true); act(a); }
function renderMap() {
  const go = {};
  if (tab === mine().trip?.dest) for (const s of steps()) if (s.actions.some((a) => a.ok)) go[s.to] = `March here, ${s.actions[0].label}`;
  if (myTurn() && st.pending.kind === 'reveal' && tab === mine().trip.dest) for (const k in st.maps[tab].tiles) if (!st.maps[tab].shown[k]) go[k] = 'Turn this tile over';
  const box = $('.mapbox'), keep = box && box.dataset.tab === tab ? [box.scrollLeft, box.scrollTop] : null;
  const m = st.maps[tab], S = st.S.goals[tab];
  $('#maps').innerHTML = `<div class="tabs" role="tablist">${['north', 'passage', 'south'].map((d) => `<button role="tab" data-act="tab" data-v="${d}" aria-selected="${tab === d}"><span class="fld">${icon(d === 'passage' ? 'pass' : d, 20)}</span>${MAPS[d].name.replace('Northwest ', '<span class="nw">Northwest&nbsp;</span>')}${st.players.filter((p) => p.trip?.dest === d).map((p) => meeple(p.color, 18)).join('')}</button>`).join('')}<button class="zoom" data-act="zoom">${prefs.close ? 'Whole map' : 'Closer'}</button></div>
  <div class="mapbox${prefs.close ? ' close' : ''}" data-tab="${tab}">${mapSvg(st, tab, go, picked)}</div>
  <div class="under"><span>${picked ? describe(tab, picked) : 'Tap a space to see what is there.'}</span><span class="goal">${mine().goals[tab] ? `You reached this goal ${ord(mine().goals[tab])}.` : m.finishers.length < 4 ? `Next to arrive gets ${S[m.finishers.length] ?? 0} fame` : ''}</span></div>`;
  const b = $('.mapbox');
  if (keep && b.clientWidth) fitMap(b);
  if (keep) [b.scrollLeft, b.scrollTop] = keep; else centre();
}
const ord = (n) => ['', 'first', 'second', 'third', 'fourth'][n];
/** On a phone, the choices of a March must not hide the part of the map they are about. */
function fitMap(b) {
  b.style.maxHeight = '';
  const room = $('#prompt').getBoundingClientRect().top - b.getBoundingClientRect().top;
  if ((marching() || $('.icebar')) && innerWidth < 900 && room > 150 && room < b.clientHeight) b.style.maxHeight = `${room}px`;
}
function centre(smooth) {
  const b = $('.mapbox'), t = mine().trip;
  if (!b?.clientWidth) return;
  fitMap(b);
  const n = t?.dest === tab ? MAPS[tab].nodes[t.at] : Object.values(MAPS[tab].nodes).find((x) => x.start), k = $('svg', b).clientWidth / MAPS[tab].w;
  b.scrollTo({ left: n.x * k - b.clientWidth / 2, top: n.y * k - b.clientHeight / 2, behavior: smooth ? 'smooth' : 'auto' });
}
function describe(d, k) {
  const n = MAPS[d].nodes[k], m = st.maps[d], out = [];
  if (n.start) out.push('a landing'); if (n.goal) out.push('the goal');
  if (m.tiles[k]) out.push(m.shown[k] ? G.TERRAIN[m.tiles[k]].toLowerCase() : 'unexplored');
  if (n.site) out.push('a research site'); if (m.photos[k]) out.push(`photo worth ${m.photos[k]}`);
  if (m.depots[k] !== undefined) out.push(m.depots[k] === me ? 'your depot' : `${st.players[m.depots[k]].name}’s depot`);
  st.players.forEach((p) => p.trip?.dest === d && p.trip.at === k && out.push(p.id === me ? 'you are here' : `${p.name} is here`));
  return `<b>${n.label ? `${n.label}, distance ${n.n}` : `Space ${n.n}`}:</b> ${out.join(', ')}`;
}

/** A science card I have already played, so a copy is only worth spending. */
const done = (c) => c.deck === 'sci' && !!mine() && G.playedBefore(st.S, mine(), c);
function cardHtml(r, o = {}) {
  const c = card(r), tag = o.tag ?? 'button';
  return `<${tag} class="card ${c.deck}${o.full ? ' full' : ''}${o.dim ? ' dim' : ''}"${frame(c)} ${tag === 'button' ? `data-act="${o.act ?? 'card'}" data-v="${r}"` : ''} ${o.pressed !== undefined ? `aria-pressed="${o.pressed}"` : ''} ${o.off ? 'disabled' : ''}>
  <span class="pic">${art(c)}${badge(c)}${tabs(c, o.full)}</span>
  <span class="bd">${o.full ? '' : `<span class="n">${esc(c.name)}</span>`}${c.deck === 'sci' ? (o.full ? '' : `<span class="k">${whereText(c)}</span>`) : `<span class="k">${c.group}</span>`}${done(c) ? '<span class="done">You’ve played this</span>' : c.fame ? `<span class="fa"><b>${c.fame}</b> fame</span>` : ''}${c.effect ? `<span>${esc(c.effect)}</span>` : ''}${o.full ? `<span class="hist">${esc(c.history)}</span>` : ''}</span>
  <span class="f"><span>${o.full ? 'Or spend for ' : ''}${icon(c.spend, 18)} ${{ supply: `${st.S.spendSupply} supply`, money: `${st.S.spendMoney} money`, push: `${st.S.spendPush} push` }[c.spend]}</span>${o.price ? `<span class="cost">${icon('money', 20)}${o.price}</span>` : ''}${o.full && c.credit ? `<small class="cr">${esc(c.credit)}</small>` : ''}</span></${tag}>`;
}
const canUse = (p, r) => { const c = card(r); return c.deck === 'tech' ? !p.trip && G.canPlayTech(p, c) : !G.playedBefore(st.S, p, c) && G.canResearch(p, c) && (!p.trip || G.siteFits(c, p.trip.dest, p.trip.at)); };
function skillRow(p, k) {
  const v = { navigation: st.S.marchByNavigation, science: [0, 1, 2, 3, 4, 5], publicity: [0, 1, 2, 3, 4, 5].map((n) => `+${n * st.S.sponsorPerPublicity}`) }[k];
  return `<div class="tr ${k}"><span>${icon(k, 20)} ${cap(k)}</span><span class="pips" aria-label="Level ${p.skills[k]}">${v.map((x, i) => `<i class="${i <= p.skills[k] ? 'on' : ''}"><b>${x}</b></i>`).join('')}</span></div>`;
}
function board(p) {
  const ship = p.ship ? card(p.ship) : null;
  const ready = powerReady(p);
  return `${p.power ? `<p class="power"><strong>Starting power:</strong> ${POWER_TEXT[p.name]}${ready === null ? '' : ` <em>${ready ? 'Not used yet on this voyage.' : 'Used on this voyage.'}</em>`}</p>` : ''}<div class="stats"><div class="stat"><span class="big">${icon('money')}${p.money}</span>money</div><div class="stat"><span class="big">${icon('supply')}${p.supplies}/${G.shipCap(st, p)}</span>supplies</div><div class="stat"><span class="big">${icon('crew')}${p.crew}</span>crew</div><div class="stat"><span class="big">${icon('publicity')}${p.photos.length}</span>${p.photos.length ? `photos: ${p.photos.map((x) => x.n).join(', ')}` : 'photos'}</div></div>
  <div style="display:grid;gap:5px">${SKILLS.map((k) => skillRow(p, k)).join('')}</div>
  ${p.photos.some(picOf) ? `<div class="thumbs">${p.photos.map(thumb).join('')}</div>` : ''}
  <p><b>Furthest:</b> ${['north', 'passage', 'south'].map((d) => `${MAPS[d].name} ${p.goals[d] ? 'reached' : p.best[d] === 1 ? 'not yet' : `${p.best[d]} of ${MAPS[d].nodes[G.goalOf[d]].n}`}`).join(', ')}</p>
  <div class="row"><b>In play:</b><button class="tag" ${ship ? `data-act="card" data-v="${p.ship}"` : 'disabled'}>${icon('ship', 17)} ${ship ? esc(ship.name) : 'First ship'}</button>${p.tech.map((r) => `<button class="tag" data-act="card" data-v="${r}">${esc(card(r).name)}</button>`).join('')}</div>
  ${promiseNow(p)}${st.promises ? `<p><b>Promises:</b> ${p.kept} kept, ${p.broken} broken</p>` : ''}<p><b>Science played:</b> ${FIELDS.map((f) => `<span class="fld" style="--f:${FIELD[f].colour}">${icon(FIELD[f].fieldIcon, 17)}</span> ${f.split(' ')[0]} ${p.science.filter((r) => card(r).group === f).length}`).join(', ')}</p>`;
}
function renderYou() {
  const p = mine();
  $('#you').innerHTML = `<section><h2>Your hand <span style="font-size:19px">${p.hand.length} of ${st.S.handLimit}</span></h2>${p.hand.length ? `<div class="hand">${p.hand.map((r) => cardHtml(r, { dim: !canUse(p, r) })).join('')}</div>` : '<p>No cards yet. Buy some at a market.</p>'}<h2>What has happened</h2><ol class="log" id="log">${st.log.slice(-60).reverse().map(line).join('')}</ol></section><section><h2>Your expedition</h2>${board(p)}</section>`;
}
const line = (l) => `<li class="${l.k ? `k-${l.k}` : ''}">${l.p === null ? '' : `<b>${st.players[l.p].name}</b> `}${esc(l.t)}</li>`;

const btnsPush = (p) => p.hand.some((r) => card(r).spend === 'push') || G.held(p, G.SLEDGES).length > 0;
/** The ice actions as buttons, for the map on a phone. One that can't be used says why when tapped. */
const iceBar = (p) => `<div class="icebar">${G.ICE_SPOTS.map((k) => { const no = G.whyNot(st, p, k); return `<button class="${no ? 'off' : ''}" data-act="${no ? 'whynot' : 'spot'}" data-v="${k}">${icon(HOME_ICON[k], 24)}${G.SPOT_NAMES[k]}</button>`; }).join('')}<button class="hm" data-act="home">${icon('home', 24)}Come home</button></div>`;
function renderPrompt() {
  const p = mine(), el = $('#prompt'), P = st.pending;
  let say = '', btns = '';
  const back = (guest() ? net.back : host() ? canUndo(me) : undo.length) ? '<button class="btn dark small" data-act="undo">Take back</button>' : '';
  if (st.over) { say = `${st.winners.map((i) => G.fullName(st.players[i])).join(' and ')} ${st.winners.length > 1 ? 'share the win' : 'wins'} with ${st.players[st.winners[0]].fame} fame.`; btns = '<button class="btn main" data-act="results">See the results</button>'; }
  else if (guest() && !net.room?.up()) say = 'Connection lost. Getting back to the table…';
  else if (guest() && net.waiting) say = 'Sending your move…';
  else if (!myTurn()) say = seatOf(P.player) && !auto(P.player) && host() && !seatOf(P.player).id ? `Waiting for ${G.fullName(st.players[P.player])} to come back. The computer takes over in a moment.` : `${st.players[P.player].name} is ${st.players[P.player].trip ? 'on the ice' : 'at home'}…${host() && !net.table.room?.up() ? ' (Reconnecting to the internet)' : ''}`;
  else if (P.kind === 'reveal') say = 'Turn over one hidden tile on this map: tap it.';
  else if (P.kind === 'march') {
    const ss = steps();
    say = P.facing ? `${G.TERRAIN[st.maps[p.trip.dest].tiles[P.facing]]} ahead. It costs ${pl(G.stepCost(st, p, P.facing).cost, 'supply', 'supplies')} and you have ${p.supplies}. Going no further ends this March.` : P.left < 1 ? `That’s the end of your march.${G.canMarchAgain(st, p) || btnsPush(p) ? ' End your turn, or go further.' : ''}` : `${P.moved ? 'March on?' : P.drift ? 'The ice carries you. Where to?' : 'Where will you march?'} Tap a ringed space on the map, or choose here. You can go ${pl(P.left, P.moved ? 'more space' : 'space', P.moved ? 'more spaces' : 'spaces')} and have ${pl(p.supplies, 'supply', 'supplies')}.`;
    btns = ss.filter((s) => !s.back).concat(ss.filter((s) => s.back)).flatMap((s) => (s.c.blocked ? [] : s.actions.map((a) => `<button class="btn${s.back ? '' : ' main'} small" data-act="do" data-a='${JSON.stringify(a.a)}' ${a.ok ? '' : 'disabled'}>${s.back ? 'Back to' : P.facing ? 'Go on to' : 'To'} ${s.name}: ${a.label}</button>`))).join('');
    if (P.peek && !P.moved) btns += ss.filter((s) => s.c.hidden).map((s) => `<button class="btn small" data-act="do" data-a='${JSON.stringify({ type: 'peek', node: s.to })}'>Balloon: look at ${s.name}</button>`).join('');
    if (!P.facing && !P.drift) btns += G.held(p, G.SLEDGES).map((r) => `<button class="btn small" data-act="do" data-a='${JSON.stringify({ type: 'sledge', card: r })}'>Use the ${esc(card(r).name)}</button>`).join('');
    btns += p.hand.filter((r) => card(r).spend === 'supply' ? p.supplies < G.shipCap(st, p) : card(r).spend === 'push' && !P.facing).map((r) => `<button class="btn small" data-act="do" data-a='${JSON.stringify({ type: 'spend', card: r })}'>Spend ${esc(card(r).name)}: ${card(r).spend === 'push' ? 'push' : 'supply'}</button>`).join('');
    btns += `<button class="btn${P.left < 1 && !P.facing ? ' main' : ''} small" data-act="do" data-a='{"type":"stop"}'>${P.moved || P.again ? 'End turn' : 'Stay put and end turn'}</button>`;
    if (P.left < 1 && G.canMarchAgain(st, p)) btns += `<button class="btn small" data-act="do" data-a='{"type":"again"}'>Send another crew member</button>`;
  } else if (!p.free) { say = p.trip ? 'All your crew are placed. Come home.' : 'All your crew are placed. Set sail.'; btns = `<button class="btn main" data-act="${p.trip ? 'home' : 'sail'}">${p.trip ? 'Come home' : 'Set sail'}</button>`; }
  else if (p.trip && view === 'map') { say = `${picked ? describe(tab, picked) : `Your turn at ${placeName(p.trip.dest, p.trip.at)}`}. ${pl(p.free, 'crew member')} left, ${p.supplies} of ${G.shipCap(st, p)} supplies.${p.trip.promise ? ` Promise: ${G.promiseKept(p) ? 'done.' : `${promise[p.trip.promise].text} ${cap(progress(promise[p.trip.promise], p.trip, p.supplies))}.`}` : ''}`; btns = iceBar(p); }
  else say = p.trip ? `Your turn at ${placeName(p.trip.dest, p.trip.at)}: place a crew member, or come home.` : 'Your turn at home: place a crew member, or set sail.';
  if (myTurn() && p.supplies < G.shipCap(st, p)) btns += G.held(p, G.TINS).map((r) => `<button class="btn small" data-act="do" data-a='${JSON.stringify({ type: 'tins', card: r })}'>Open ${esc(card(r).name)}</button>`).join('');
  const own = st.log.findLastIndex((l) => l.p === me), news = listen(st.log.slice(own + 1)).slice(myTurn() && P.kind === 'turn' ? (net ? -4 : -3) : -2);
  el.innerHTML = `<div class="top"><div><p class="say">${say}</p></div>${back}</div>${news.length && P.kind !== 'march' ? `<ul class="since">${news.map((l) => `<li>${l.p === null ? '' : `${st.players[l.p].name} `}${esc(l.t)}</li>`).join('')}</ul>` : ''}${btns ? `<div class="row">${btns}</div>` : ''}`;
}

// ---------- dialogs ----------
const dlg = $('#dlg');
let D = null; // what the open dialog is choosing
function open(title, body, foot = '') { dlg.classList.toggle('news', body.startsWith('<div class="paper"')); dlg.innerHTML = `<div class="dl"><h2 id="dlgt">${title}</h2>${body}<div class="foot">${foot}${/^Time to/.test(title) ? '<button class="btn" data-act="close">Not yet' : /class="seamap"/.test(body) ? '<button class="btn" data-act="set" data-k="map" data-v="">Back' : /class="proms ask"/.test(body) ? '<button class="btn" data-act="set" data-k="ask" data-v="">Go back' : /data-map/.test(body) ? '<button class="btn main" data-act="tomap">Choose on the map' : /class="pick march"/.test(body) ? '<button class="btn" data-act="tomap">Look at the map' : `<button class="btn" data-act="close">${/confirm|savenums|savenote/.test(foot) ? 'Cancel' : 'Close'}`}</button></div></div>`; if (!dlg.open) dlg.showModal(); }
function close() { D = null; if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => { if (!dlg.open) { D = null; askNow(); } }); // the event comes late, perhaps after another dialog opened
dlg.addEventListener('cancel', (e) => { if (D?.map || D?.ask) { e.preventDefault(); D.map = D.ask = null; drawDialog(); } }); // the phone's back button leaves the map or the question, not the box
dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
function toast(t) { open('Not possible', `<p>${esc(t)}</p>`); }
const goBtn = (label, ok = true) => `<button class="btn main" data-act="confirm" ${ok ? '' : 'disabled'}>${label}</button>`;

function chooseSpot(k) {
  const p = mine(), S = st.S;
  if (k === 'supplies') { const max = Math.min(G.shipCap(st, p) - p.supplies, Math.floor(p.money / S.supplyPrice)); D = { kind: k, n: max, max }; }
  else if (k === 'techMarket' || k === 'sciMarket') D = { kind: k, cards: [] };
  else if (k === 'workshop') { const l = p.hand.filter((r) => card(r).deck === 'tech'); const can = l.filter((r) => G.canPlayTech(p, card(r))); D = { kind: k, card: can.length === 1 ? can[0] : null }; }
  else if (k === 'training') D = { kind: k, skill: null };
  else if (k === 'lecture') D = { kind: k, photos: Object.fromEntries(p.photos.map((_, i) => [i, 'fame'])) };
  else if (k === 'research') {
    const can = p.hand.filter((r) => card(r).deck === 'sci' && canUse(p, r));
    D = { kind: k, card: can[0] ?? null, can };
  } else if ((k === 'oddjobs' || k === 'camp') && S.manyCrew && p.free > 1) {
    const max = k === 'camp' && !G.count(p, 'theatre-on-the-ice') ? Math.min(p.free, Math.max(1, Math.ceil((G.shipCap(st, p) - p.supplies) / G.campGain(st, p)))) : p.free;
    if (max < 2) return act({ type: 'place', spot: k });
    D = { kind: 'crew', spot: k, n: 1, max };
  } else return act({ type: 'place', spot: k });
  drawDialog();
}
const seg = (name, i, opts, cur) => `<span class="seg">${opts.map(([v, t]) => `<button data-act="set" data-k="${name}" data-i="${i}" data-v="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</span>`;
const said = (b, t) => { if (!b) return; const was = b.innerHTML; b.textContent = t; setTimeout(() => { if (b.isConnected) b.innerHTML = was; }, 2500); };
const keepTyped = () => { const el = $('#name'); if (el) prefs.name = cleanName(el.value); };
const photoRows = (p) => p.photos.map((x, i) => `<div class="row" style="justify-content:space-between"><span class="row" style="flex-wrap:nowrap">${picOf(x) ? `<img class="tiny" src="img/photos/${x.d}-${x.k}.jpg" alt="">` : ''}<span><b>${x.n}</b> ${esc(picOf(x)?.title ?? x.where)}</span></span>${seg('photo', i, st.S.photoRule === 1 ? [['fame', `${G.photoFame(st, p, x.n)} fame, ${G.photoMoney(st, p, x.n)} money`], ['', 'Keep']] : [['fame', `${G.photoFame(st, p, x.n)} fame`], ['money', `${G.photoMoney(st, p, x.n)} money`], ['', 'Keep']], D.photos[i] ?? '')}</div>`).join('');
const skillPick = (p) => `<div class="pick">${SKILLS.map((k) => `<button data-act="set" data-k="skill" data-v="${k}" aria-pressed="${D.skill === k}" ${p.skills[k] >= 5 ? 'disabled' : ''}><b>${cap(k)} ${p.skills[k]} to ${Math.min(5, p.skills[k] + 1)}</b><small>${{ navigation: (() => { const a = st.S.marchByNavigation[p.skills[k]], b = st.S.marchByNavigation[Math.min(5, p.skills[k] + 1)]; return a === b ? `Still ${pl(a, 'space')} for each March, and better technology` : `${pl(b, 'space')} for each March, instead of ${a}`; })(), science: 'Play harder science cards', publicity: 'More from sponsors and photographs' }[k]}</small></button>`).join('')}</div>`;
const landName = (d, at) => MAPS[d].nodes[at].label.replace('frozen into the ice, 1893', 'in the ice');
/** The set sail box, showing a map: tap a lit landing to choose it, or any space to read what is there. */
function sailMap(p) {
  const d = D.map, old = $('.mapbox', dlg), keep = old?.dataset.tab === d && old.dataset.far === `${!!D.far}` ? [old.scrollLeft, old.scrollTop] : null;
  const at = D.land?.startsWith(`${d}:`) ? D.land.split(':')[1] : null, lit = Object.fromEntries(G.landings(d).map((k) => [k, 'Land here']));
  open('Where will you land?', `<div class="seamap"><div class="tabs">${['north', 'passage', 'south'].map((x) => `<button data-act="set" data-k="map" data-v="${x}" aria-pressed="${x === d}"><span class="fld">${icon(x === 'passage' ? 'pass' : x, 20)}</span>${MAPS[x].name.replace('Northwest ', '<span class="nw">Northwest&nbsp;</span>')}</button>`).join('')}</div>
  <div class="mapbox${D.far ? '' : ' close'}" data-tab="${d}" data-far="${!!D.far}">${mapSvg(st, d, lit, D.look ?? at).replace('id="mapsvg"', '')}</div>
  <p class="under"><span>${D.look ? describe(d, D.look) : `Tap a glowing ship to land there${p.best[d] > 1 ? `. Your best here is space ${p.best[d]}` : ''}.`}</span><button class="btn zoom" data-act="set" data-k="far" data-v="${D.far ? '' : '1'}">${D.far ? 'Closer' : 'Whole map'}</button></p></div>`, goBtn(at ? `Sail to ${landName(d, at)}` : 'Set sail', !!at));
  const b = $('.mapbox', dlg), n = MAPS[d].nodes[at ?? G.landings(d)[0]], z = $('svg', b).clientWidth / MAPS[d].w;
  [b.scrollLeft, b.scrollTop] = keep ?? [n.x * z - b.clientWidth / 2, n.y * z - b.clientHeight / 2];
}
function drawDialog() {
  const p = mine(), S = st.S, k = D.kind;
  if (k === 'supplies') return open('Buy supplies', `<div class="amount"><button class="btn" data-act="less" aria-label="Fewer">−</button><span class="big">${D.n}</span><button class="btn" data-act="more" aria-label="More">+</button><span>for ${D.n * S.supplyPrice} of your ${p.money} money</span></div><p>Your ship holds ${G.shipCap(st, p)}, and has ${p.supplies} now.</p>`, goBtn(`Buy ${D.n}`));
  if (k === 'crew') {
    const camp = D.spot === 'camp', gain = camp ? Math.min(G.shipCap(st, p) - p.supplies, D.n * G.campGain(st, p)) : D.n * S.oddJobs, f = camp ? D.n * G.count(p, 'theatre-on-the-ice') : 0;
    return open(G.SPOT_NAMES[D.spot], `<p>How many crew will you send? You have ${p.free} left to place, and this takes one turn.</p><div class="amount"><button class="btn" data-act="less" aria-label="Fewer">−</button><span class="big">${D.n}</span><button class="btn" data-act="more" aria-label="More">+</button><span>for ${camp ? pl(gain, 'supply', 'supplies') : `${gain} money`}${f ? ` and ${f} fame` : ''}</span></div>`, goBtn(`Send ${D.n} crew`));
  }
  if (k === 'techMarket' || k === 'sciMarket') {
    const m = st[k === 'techMarket' ? 'tech' : 'sci'].market, cost = D.cards.reduce((a, r) => a + S.marketPrices[m.indexOf(r)], 0), max = Math.min(S.buyLimit, S.handLimit - p.hand.length);
    return open(G.SPOT_NAMES[k], `<p>Choose 1${max > 1 ? ` or ${max}` : ''}. You have ${p.money} money.</p><div class="hand">${m.map((r, i) => cardHtml(r, { act: 'mark', pressed: D.cards.includes(r), price: S.marketPrices[i], off: !D.cards.includes(r) && (D.cards.length >= max || cost + S.marketPrices[i] > p.money) })).join('')}</div>`, goBtn(D.cards.length ? `Buy for ${cost}` : 'Buy', D.cards.length > 0));
  }
  if (k === 'workshop') return open('Workshop', `<p>Choose a technology card to play.${p.ship && p.hand.some((r) => card(r).group === 'Ship') ? ` A new ship replaces the ${esc(card(p.ship).name)}.` : ''}</p><div class="hand">${p.hand.filter((r) => card(r).deck === 'tech').map((r) => cardHtml(r, { act: 'one', pressed: D.card === r, off: !G.canPlayTech(p, card(r)), dim: !G.canPlayTech(p, card(r)) })).join('')}</div>`, goBtn('Play it', !!D.card));
  if (k === 'research' && !D.can.length) {
    const sci = p.hand.map(card).filter((c) => c.deck === 'sci'), here = placeName(p.trip.dest, p.trip.at), site = MAPS[p.trip.dest].nodes[p.trip.at].site;
    const why = !sci.length ? 'You have no science cards in your hand.' : !site ? `Science cards can only be played at a research site, and ${here} isn’t one.` : sci.every(done) ? 'You have already played every science card in your hand.' : sci.some((c) => !done(c) && G.siteFits(c, p.trip.dest, p.trip.at)) ? `Your science skill, level ${p.skills.science}, isn’t high enough for the science cards you could play here.` : sci.some(done) ? 'None of the science cards you haven’t already played can be played at this place.' : 'None of your science cards can be played at this place.';
    return open('Take a basic reading?', `<p>${why}</p><p>You can still use this crew member to take a basic reading, for <b>${S.readingFame} fame</b>.${sci.length ? ' You keep your cards.' : ''}</p>`, goBtn(`Take the reading for ${S.readingFame} fame`));
  }
  if (k === 'research') return open('Research', `<div class="hand">${D.can.map((r) => cardHtml(r, { act: 'one', pressed: D.card === r })).join('')}</div><div class="pick"><button data-act="one" data-v="" aria-pressed="${!D.card}"><b>Take a basic reading instead</b><small>${S.readingFame} fame, and you keep your cards</small></button></div>`, goBtn(D.card ? `Play ${esc(card(D.card).name)}` : 'Take a reading'));
  if (k === 'training') return open('Training', `<p>Costs ${S.trainingCost} of your ${p.money} money.</p>${skillPick(p)}`, goBtn('Train', !!D.skill));
  if (k === 'lecture') return open('Lecture hall', `<p>${S.photoRule === 1 ? 'Each photograph you show earns fame and money. You can keep any for later.' : 'Choose fame or money for each photograph, or keep it for later.'}</p>${photoRows(p)}`, goBtn('Give the lecture', Object.values(D.photos).some(Boolean)));
  if (k === 'sail' && D.map) return sailMap(p);
  if (k === 'sail' && D.ask) return askPromise();
  if (k === 'sail') {
    const cards = ['north', 'passage', 'south'].map((d) => {
      const w = st.forecast[0][d], n = MAPS[d].nodes[G.goalOf[d]].n, came = st.maps[d].finishers.length, there = st.players.filter((q) => q !== p && q.trip?.dest === d);
      const row = (v, t) => `<p class="c"><b>${v}</b>${t}</p>`;
      return `<section class="port${D.land?.startsWith(`${d}:`) ? ' on' : ''}" aria-label="${MAPS[d].name}"><h3 class="p-${d}">${icon(d === 'passage' ? 'pass' : d, 34)}${MAPS[d].name}</h3>
      <p class="wx x-${w}">${wxIcon(w)}<b>${G.WEATHER[w]}</b><small>${cap(wxText(p, d))}</small></p>
      ${row(n - 1, 'spaces to goal')}${p.goals[d] ? row('–', `you came ${ord(p.goals[d])}`) : row(S.goals[d][came] ?? 0, `fame if ${ord(came + 1)}`)}${row(p.best[d] < 2 ? '–' : p.best[d], 'your best space')}
      <p class="there">${there.length ? there.map((q) => `<span role="img" aria-label="${esc(q.name)} is there">${meeple(q.color, 24)}</span>`).join('') : 'Nobody there'}</p>
      <button class="see" data-act="set" data-k="map" data-v="${d}" aria-label="See the ${MAPS[d].name} map">${icon('map', 18)} See map</button>
      <div class="from">${G.landings(d).map((at) => `<button data-act="set" data-k="land" data-v="${d}:${at}" aria-pressed="${D.land === `${d}:${at}`}">${landName(d, at)}</button>`).join('')}</div></section>`;
    }).join('');
    return open(p.free ? 'Set sail' : 'Time to set sail', `<p>${p.free ? '' : 'All your crew are placed. '}You have ${pl(p.supplies, 'supply', 'supplies')} and ${p.crew} crew.${p.free ? ` ${pl(p.free, 'crew member')} could still be placed at home first.` : ''} Choose where to land.</p><div class="ports">${cards}</div>${st.promises ? promisePick() : ''}`, goBtn(D.promise ? 'Set sail with this promise' : 'Set sail', !!D.land));
  }
  if (k === 'home') {
    const due = G.levelsDue(st, p), wireless = G.has(p, 'wireless') && p.photos.length;
    return open(p.free ? 'Come home' : 'Time to come home', `${p.free ? '' : scene('terra-nova', '50% 45%', 'All your crew are placed.')}<p>${due ? `You reached space ${p.trip.far}, beating your best${p.best[p.trip.dest] > 1 ? ` of ${p.best[p.trip.dest]}` : ''}. Choose a skill to go up.` : `You reached space ${p.trip.far}. That doesn’t beat your best, so no skill goes up.`}${p.free ? ` ${pl(p.free, 'crew member')} could still be used here.` : ''}</p>${homePromise(p)}${due ? skillPick(p) : ''}${wireless ? `<h3>Send photographs by Wireless</h3>${photoRows(p)}` : ''}`, goBtn('Come home', !due || !!D.skill));
  }
}
function promisePick() {
  const d = D.land?.split(':')[0];
  return `<h3>Make a promise to a backer?</h3><p class="hint">Do it on this voyage and it pays when you come home. You can take one, or none.</p><div class="proms">${st.promises.row.map((id) => { const q = promise[id], no = d && G.promiseNo(st, q, d); return promiseCard(id, { set: true, on: D.promise === id, no, note: recordNote(q, d) }); }).join('')}</div><div class="pick"><button data-act="set" data-k="promise" data-v="" aria-pressed="${D.promise === ''}"><b>No promise this time</b></button></div>`;
}
/** The promises on show that fit this voyage. */
const fitting = (d) => (st.promises?.row ?? []).filter((id) => !G.promiseNo(st, promise[id], d));
/** Setting sail with the promises left untouched: they are easy to miss, so ask once. */
function askPromise() {
  const d = D.land.split(':')[0], l = fitting(d);
  open('Sail without a promise?', `<p>You haven’t chosen a promise. ${l.length > 1 ? `These ${l.length} fit` : 'This one fits'} a voyage to the ${MAPS[d].name}. Tap one to take it.</p><div class="proms ask">${l.map((id) => promiseCard(id, { set: true, note: recordNote(promise[id], d) })).join('')}</div>`, goBtn('Sail without one'));
}
const WX_ART = {
  fair: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M18.700 5.300L17 7M7 17l-1.700 1.700"/>',
  calm: '<path d="M3 8c3-2.500 6-2.500 9 0s6 2.500 9 0M3 13c3-2.500 6-2.500 9 0s6 2.500 9 0M3 18c3-2.500 6-2.500 9 0s6 2.500 9 0"/>',
  storm: '<path d="M7 14.500a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.700 3.200 3.200 0 0 1-.7 6.300M12.500 11l-3 5h4l-2.500 5"/>',
  ice: '<path d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200L3.800 16.800M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>',
};
function homePromise(p) {
  const q = promise[p.trip.promise];
  if (!q) return '';
  const x = G.promisePay(st, q, p), ok = G.promiseKept(p), who = esc(q.who.replace(/^The /, 'the '));
  return `<p class="settle${ok ? ' done' : ''}">${ok ? `<b>You kept your promise to ${who}.</b> You gain ${x.fame} fame and ${x.money} money.` : `<b>You haven’t kept your promise to ${who}.</b> ${q.text} ${cap(progress(q, p.trip, p.supplies))}. Coming home now loses ${Math.min(x.lost, p.fame)} fame.`}</p>`;
}
const wxIcon = (w) => `<svg class="ic" aria-hidden="true" width="34" height="34" viewBox="0 0 24 24">${WX_ART[w]}</svg>`;
const wxText = (p, d) => { const w = st.forecast[0][d]; if (G.shipIs(p, 'fram') && (w === 'storm' || w === 'ice')) return 'the Fram ignores it'; return { fair: p.supplies >= G.shipCap(st, p) ? 'no room for more supplies' : '1 more supply', calm: 'no change', storm: p.supplies ? 'lose 1 supply' : 'nothing to lose', ice: 'first space costs 1 more' }[w]; };
function confirm() {
  const d = D, k = d.kind;
  if (k === 'sail') { const [dest, at] = d.land.split(':'); if (d.promise === undefined && !d.ask && fitting(dest).length) { d.ask = true; return drawDialog(); } return act({ type: 'sail', dest, at, ...(d.promise ? { promise: d.promise } : {}) }); }
  const photos = d.photos && Object.fromEntries(Object.entries(d.photos).filter((x) => x[1]));
  if (k === 'home') return act({ type: 'home', ...(d.skill ? { skill: Array(G.levelsDue(st, mine())).fill(d.skill) } : {}), ...(photos ? { photos } : {}) });
  if (k === 'crew') return act({ type: 'place', spot: d.spot, crew: d.n });
  act({ type: 'place', spot: k, ...(k === 'supplies' ? { n: d.n } : {}), ...(d.cards ? { cards: d.cards } : {}), ...(d.card ? { card: d.card } : {}), ...(d.skill ? { skill: d.skill } : {}), ...(photos ? { photos } : {}) });
}
/** An enlarged card. From a market or your hand, the others there are a swipe or an arrow away. */
function showCard(r) {
  const list = [st.tech.market, st.sci.market, mine().hand].find((l) => l.includes(r)) ?? [r];
  if (list.length < 2) { const [tip, foot] = cardTools(r); return open(esc(card(r).name), cardHtml(r, { tag: 'div', full: true }) + tip, foot); }
  open(esc(card(r).name), `<div class="flick"><button class="btn" data-act="flick" data-v="-1" aria-label="Previous card">‹</button><p aria-live="polite"></p><button class="btn" data-act="flick" data-v="1" aria-label="Next card">›</button></div><div class="strip" tabindex="0" aria-label="Cards">${list.map((x) => `<div class="slide" data-r="${x}">${cardHtml(x, { tag: 'div', full: true })}<div class="tip"></div></div>`).join('')}</div>`, '<span class="tools"></span>');
  const s = $('.strip', dlg); s.scrollLeft = list.indexOf(r) * s.clientWidth; flicked();
  s.addEventListener('scroll', () => flicked(), { passive: true });
}
const slideNow = (s) => Math.max(0, Math.min(s.children.length - 1, Math.round(s.scrollLeft / s.clientWidth)));
let flickTo = null; // where the arrows are heading, so quick taps add up
/** Brings the name, price and buttons round the strip into line with the card in view. */
function flicked(force) {
  const s = $('.strip', dlg); if (!s?.clientWidth) return;
  const i = slideNow(s), r = s.children[i].dataset.r; if (i === flickTo) flickTo = null;
  if (!force && s.dataset.now === `${i}`) return; s.dataset.now = i;
  const at = Math.max(st.tech.market.indexOf(r), st.sci.market.indexOf(r)), mineNow = mine().hand.includes(r), [tip, foot] = cardTools(r);
  $('#dlgt').innerHTML = esc(card(r).name);
  $('.flick p', dlg).innerHTML = `${i + 1} of ${s.children.length}<b>${mineNow ? 'In your hand' : at < 0 ? 'No longer here' : `Costs ${st.S.marketPrices[at]} money`}</b>`;
  $('.flick [data-v="-1"]', dlg).disabled = !i; $('.flick [data-v="1"]', dlg).disabled = i === s.children.length - 1;
  $('.tip', s.children[i]).innerHTML = tip; $('.tools', dlg).innerHTML = foot;
}
function flick(d) { const s = $('.strip', dlg); if (!s) return; flickTo = Math.max(0, Math.min(s.children.length - 1, (flickTo ?? slideNow(s)) + d)); s.scrollTo({ left: flickTo * s.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
dlg.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && $('.strip', dlg)) { e.preventDefault(); flick(d); } });
/** What can be done with an enlarged card: a note, and buttons. */
function cardTools(r) {
  const c = card(r), p = mine(), inHand = p.hand.includes(r), P = st.pending;
  let foot = '';
  if (inHand && myTurn()) {
    const ok = c.spend === 'money' || (c.spend === 'supply' ? p.supplies < G.shipCap(st, p) : P.kind === 'march' && !P.facing);
    foot += `<button class="btn" data-act="spend" data-v="${r}" ${ok ? '' : 'disabled'}>Spend for ${{ supply: `${st.S.spendSupply} supply`, money: `${st.S.spendMoney} money`, push: `${st.S.spendPush} extra space` }[c.spend]}</button>`;
    const sp = c.deck === 'tech' ? 'workshop' : 'research';
    if (P.kind === 'turn' && canUse(p, r) && !!p.trip === (c.deck === 'sci') && !G.whyNot(st, p, sp)) foot += `<button class="btn main" data-act="playcard" data-v="${r}">${c.deck === 'tech' ? 'Play in the Workshop' : 'Play with Research'}</button>`;
  }
  const tip = inHand && c.spend === 'push' && P.kind !== 'march' ? '<p>Push can only be spent during a March.</p>' : '';
  return [tip, foot];
}
function showPlayer(i) { const p = st.players[i]; open(`${esc(p.name)}: ${p.fame} fame`, `<p>${i === me ? `This is you${p.real ? `, ${esc(p.real)}` : ''}. ` : p.real ? `Played by ${esc(p.real)}. ` : ''}${whereIs(p)}. ${pl(p.hand.length, 'card')} in hand. ${pl(p.trips, 'expedition')} so far.${net && i !== me ? (seatOf(i).kind === 'bot' ? ' A computer player.' : seatOf(i).away ? ' The computer is playing for them until they come back.' : '') : ''}</p>${board(p)}${fameTable([p])}`); }
const SRC = { goals: 'Goals', science: 'Science cards', sets: 'Science sets', readings: 'Basic readings', photos: 'Photographs', depots: 'Depots, net', promises: 'Promises, net', other: 'Other' };
const real = (p) => (p.real ? `<small class="rn">${esc(p.real)}</small>` : '');
const fameTable = (ps, extra = []) => `<div class="scroll"><table class="res"><tr><th>Fame from</th>${ps.map((p) => `<th>${esc(p.name)}${real(p)}</th>`).join('')}</tr>${Object.entries(SRC).filter(([k]) => ps.some((p) => p.src[k])).map(([k, t]) => `<tr><td>${t}</td>${ps.map((p) => `<td>${p.src[k]}</td>`).join('')}</tr>`).join('')}<tr class="tot"><td>Total</td>${ps.map((p) => `<td>${p.fame}</td>`).join('')}</tr>${extra.map(([t, f]) => `<tr><td>${t}</td>${ps.map((p) => `<td>${f(p)}</td>`).join('')}</tr>`).join('')}</table></div>`;
/** Fame over the game, one line for each player. */
function chart() {
  const T = [st.players.map(() => 0), ...(st.track ?? []), st.players.map((p) => p.fame)], n = T.length - 1, W = 600, H = 210, top = Math.max(20, ...T.flat());
  if (n < 4) return '';
  const x = (i) => 34 + (i / n) * (W - 44), y = (v) => H - 24 - (v / top) * (H - 36), ticks = [0, 0.5, 1].map((f) => Math.round(top * f));
  return `<h3>Fame through the game</h3><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fame through the game">${ticks.map((v) => `<path d="M34 ${y(v)}H${W - 10}" stroke="#17262b33"/><text x="28" y="${y(v) + 5}" text-anchor="end">${v}</text>`).join('')}<text x="34" y="${H - 4}">Start</text><text x="${W - 10}" y="${H - 4}" text-anchor="end">Turn ${n - 1}</text>${st.players.map((p, i) => { const d = T.map((r, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(r[i]).toFixed(1)}`).join(''); return `<path d="${d}" fill="none" stroke="#17262b" stroke-width="${p.color === 'white' ? 6 : 0}"/><path d="${d}" fill="none" stroke="${PLAYER[p.color]}" stroke-width="3.500" stroke-linejoin="round"/>`; }).join('')}</svg><p class="key">${st.players.map((p) => `<span>${meeple(p.color, 20)} ${esc(G.fullName(p))}</span>`).join('')}</p>`;
}
/** The picture is made as the results open, because a phone only lets a page share straight after a tap. */
let shot = null;
async function shareResult(v, b) {
  if (X.canSend(shot)) { if (await X.shareText(resultWords(st), shot) === 'copied') said(b, 'Copied'); return; }
  const f = shot ?? await resultPicture(st).catch(() => null);
  if (!f) { if (await X.shareText(resultWords(st)) === 'copied') said(b, 'Copied'); return; }
  const u = URL.createObjectURL(f);
  open('Share the result', `<img class="shot" src="${u}" alt="Newspaper front page: ${esc(resultWords(st).split('\n').slice(0, -1).join('. ').replaceAll('*', ''))}"><p>Save the picture, then send it with the message.</p>`, `<a class="btn main" href="${u}" download="${f.name}">Save the picture</a><button class="btn" data-act="sharewords">Copy the message</button>`);
}
function results() {
  shot = null; const of = st; resultPicture(st).then((f) => { if (st === of) shot = f; }).catch(() => {});
  const extra = [['Turns taken', (p) => p.turns], ['Expeditions', (p) => p.trips], ['Goals reached', (p) => Object.keys(p.goals).length], ['Crew', (p) => p.crew], ['Money left', (p) => p.money]];
  const N = newspaper(st, esc);
  open(N.head, `${N.body}${chart()}<details><summary>All the figures</summary>${fameTable(st.players, extra)}</details><div class="row"><button class="btn" data-act="shareresult">Share the result</button><button class="btn" data-act="feedback">Give feedback</button></div>`, guest() ? '' : `<button class="btn main" data-act="${host() ? 'rematch' : 'again'}">${host() ? 'Play again' : 'New game'}</button>`);
  $('#dlg .dl').insertAdjacentHTML('beforeend', MORE_GAMES); // below New game
  dlg.scrollTop = 0;
}
/** Keeps a finished game in the list of past games. */
function keepResult() { if (st?.over) X.rememberGame({ id: st.id, at: Date.now(), players: st.players.map((p) => ({ name: G.fullName(p), fame: p.fame, color: p.color, won: st.winners.includes(p.id) })), report: guest() ? null : reportText() }); }
function past() {
  const all = X.pastGames();
  open('Past games', all.length ? `<ul class="past">${all.map((g, i) => `<li><b>${new Date(g.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</b>${[...g.players].sort((a, b) => b.fame - a.fame).map((p) => `<span>${meeple(p.color, 20)} ${esc(p.name)} ${p.won ? 'won with ' : ''}${p.fame}</span>`).join('')}${g.report ? `<button class="btn small" data-act="oldreport" data-v="${i}">See the report</button>` : ''}</li>`).join('')}</ul><p>Kept on this device only.</p>` : '<p>Your finished games will be listed here. They’re kept on this device only.</p>');
}
const QUESTIONS = [['best', 'What did you enjoy most?'], ['worst', 'What was confusing, slow or annoying?'], ['length', 'How did the length feel?'], ['more', 'Anything else?']];
let draft = {};
function feedback() {
  const where = guest() ? `Your answers go to ${esc(st.players[0].real || st.players[0].name)}, who hosted.` : host() || !net ? 'Your answers go into the report for this game.' : '';
  open('How was your game?', `<fieldset class="rate"><legend>Overall</legend>${['Not for me', 'It was OK', 'I liked it', 'I loved it'].map((r) => `<label><input type="radio" name="rating" value="${r}" ${draft.rating === r ? 'checked' : ''}><span>${r}</span></label>`).join('')}</fieldset>${QUESTIONS.map(([k, q]) => `<label class="q">${q}<textarea data-q="${k}" maxlength="1000">${esc(draft[k] ?? '')}</textarea></label>`).join('')}<p>${where}</p><p id="said" role="status"></p>`, '<button class="btn main" data-act="sendfeedback">Send feedback</button>');
}
async function sendFeedback() {
  const lines = [draft.rating && `Overall: ${draft.rating}`, ...QUESTIONS.map(([k, q]) => draft[k]?.trim() && `${q} ${draft[k].trim()}`)].filter(Boolean), said = (t) => { const e = $('#said'); if (e) e.textContent = t; };
  if (!lines.length) return said('Answer at least one question first.');
  const text = lines.join('\n');
  if (guest()) {
    if (net.room?.send({ t: 'feedback', text })) { draft = {}; return open('Thank you', '<p>Your feedback has been sent to the host.</p>'); }
    const how = await X.shareText(`My feedback on ${GAME_NAME}\n${text}`);
    return said({ shared: 'Thank you!', copied: 'The host has gone, so your feedback was copied instead. Paste it into a message to them.', cancelled: '', failed: 'The host has gone. Copy your words into a message to them.' }[how]);
  }
  notes.push({ turn: mine().turns, where: 'feedback', fame: mine().fame, text }); draft = {}; keepResult(); save();
  open('Thank you', '<p>Your feedback is in the report for this game.</p>', '<button class="btn main" data-act="report">Copy a report</button>');
}
function reportText() {
  const S = st.S, ch = EDITABLE.flatMap((g) => g[1]).filter(([k]) => JSON.stringify(getPath(S, k)) !== JSON.stringify(getPath(DEFAULTS, k)));
  return [`${GAME_NAME} playtest, ${st.over ? 'finished' : 'in progress'}, ${net ? 'online ' : ''}game ${st.seed ?? st.id}`, ch.length ? `Changed numbers: ${ch.map(([k, t]) => `${t} ${getPath(S, k)}`).join('; ')}` : 'Numbers: as drafted', ...(S.powers ? ['Starting powers: on'] : []),
    ...st.players.map((p) => `${G.fullName(p)}${p.bot ? ` (computer, ${p.lean})` : ' (person)'}: ${p.fame} fame [${Object.entries(p.src).filter((x) => x[1]).map(([k, v]) => `${k} ${v}`).join(', ')}], ${p.turns} turns, ${p.trips} expeditions, goals ${Object.entries(p.goals).map(([d, n]) => `${d} ${ord(n)}`).join(', ') || 'none'}, skills ${SKILLS.map((k) => p.skills[k]).join('/')}, ${p.crew} crew, ship ${p.ship ? card(p.ship).name : 'first'}, ${p.tech.map((r) => card(r).name).join(', ') || 'no technology'}`),
    ...(notes.length ? ['Notes:', ...notes.map((n) => `- Turn ${n.turn} (${n.where}, ${n.fame} fame): ${n.text}`)] : []), ...((l) => (l.length ? ['From friends:', ...l.map((f) => `- ${f.name}${f.kind === 'note' ? `, turn ${f.turn} (${f.where})` : ', feedback'}: ${f.text}`)] : []))((net?.friends ?? []).filter((f) => f.gid === net.table?.gid))].join('\n');
}
function showReport(text = reportText()) { open('Report to copy', `<p>Paste this into the project chat, and Claude can read it.</p><textarea id="rep" readonly>${esc(text)}</textarea>`, '<button class="btn main" data-act="copy">Copy</button>'); }
function menu() {
  const row = (a, t, small) => `<button data-act="${a}"><b>${t}</b>${small ? `<small>${small}</small>` : ''}</button>`;
  open('Menu', `${net ? `<p>Table <b>${host() ? net.table.code : net.code}</b>. ${(host() ? net.table.room?.up() : net.room?.up()) ? 'Connected.' : 'Reconnecting…'}</p>` : ''}${guest() ? '' : `<div class="row"><b>Computer players:</b>${seg('speed', 0, [['slow', 'Slow'], ['normal', 'Normal'], ['instant', 'Instant']], prefs.speed)}</div>`}
  <div class="row"><b>Sounds:</b>${seg('sound', 0, [['on', 'On'], ['off', 'Off']], prefs.sound ? 'on' : 'off')}</div>
  <div class="pick">${row('help', 'How to play')}${row('tour', 'Take the tour')}${host() ? row('invite', 'Send the invitation again', 'Friends who drop out can use the same link to come back') : ''}${host() && !st.over && st.ending === null ? row('early', 'End the game early', 'Players on the ice finish their expeditions, then the most fame wins') : ''}${guest() ? row('quit', 'Leave the table', 'The computer takes over your seat. You can come back with the same link') : host() ? row('quit', 'Close the table', st.over ? '' : 'The game is saved, so you can carry on within a day') : row('leave', 'Leave this game', 'It is saved, so you can carry on later')}</div><details><summary>For testers</summary><div class="pick">${row('note', 'Add a note', 'What felt good, bad or confusing')}${guest() ? '' : row('report', 'Copy a report', `The scores so far, any changed numbers and ${net ? 'everyone’s' : 'your'} notes`)}${net ? '' : row('numbers', 'Change the numbers', 'For your next game')}</div></details>`);
}
function noteDialog() { open('Add a note', `<p>What felt good, bad or confusing? ${guest() ? `Your notes go to ${esc(st.players[0].real || st.players[0].name)}, with the turn you were on.` : 'Notes are saved with the turn you were on, and go into the report.'}</p><textarea id="note"></textarea>${notes.length ? `<ul>${notes.map((n) => `<li>Turn ${n.turn}: ${esc(n.text)}</li>`).join('')}</ul>` : ''}`, '<button class="btn main" data-act="savenote">Save the note</button>'); $('#note').focus(); }
function about() { open('About', `<p>${GAME_NAME} is a board game for one to four players. Lead a polar expedition: raise money and buy gear at home, sail for the North Pole, the South Pole or the Northwest Passage, and get as far as your crew and supplies allow. The most fame wins.</p><h3>Pictures and maps</h3><p>${CREDITS}</p><details><summary>For testers</summary><div class="pick"><button data-act="numbers"><b>Change the numbers</b><small>For your next new game</small></button></div></details>`); }
function numbersDialog() {
  const S = settings();
  open('Change the numbers', `<p>These apply to your next new game. Lists go left to right, with commas.</p>${EDITABLE.map(([h, rows]) => `<h3>${h}</h3><div class="nums">${rows.map(([k, t]) => { const v = getPath(S, k); return `<label><span>${t}</span><input id="n-${k.replace('.', '-')}" data-num="${k}" value="${[v].flat().join(', ')}" inputmode="${Array.isArray(v) ? 'text' : 'numeric'}" class="${k in numbers ? 'ch' : ''}"></label>`; }).join('')}</div>`).join('')}`, '<button class="btn" data-act="resetnums">Put them all back</button><button class="btn main" data-act="savenums">Save</button>');
}
const TOP = { cardCopies: [1, 4], startCrew: [1, 12], maxCrew: [1, 14], blockedTiles: [0, 6], goalsToEnd: [1, 3], sharedEnd: [0, 1], uniqueScience: [0, 1], photoRule: [0, 1], bestLevels: [0, 3], handLimit: [2, 12] };
function saveNumbers() {
  const next = {};
  for (const el of dlg.querySelectorAll('[data-num]')) {
    const k = el.dataset.num, def = getPath(DEFAULTS, k), vals = el.value.split(/[ ,]+/).filter(Boolean).map(Number), [lo, hi] = TOP[k] ?? [0, 99];
    const need = Array.isArray(def) ? def.length : 1;
    if (vals.length !== need || vals.some((v) => !Number.isInteger(v) || v < lo || v > hi)) { el.focus(); el.setCustomValidity(need > 1 ? `Enter ${need} whole numbers, from ${lo} to ${hi}.` : `Enter a whole number from ${lo} to ${hi}.`); el.reportValidity(); el.addEventListener('input', () => el.setCustomValidity(''), { once: true }); return; }
    const v = Array.isArray(def) ? vals : vals[0];
    if (JSON.stringify(v) !== JSON.stringify(def)) next[k] = v;
  }
  numbers = next; store.set(NKEY, numbers); close(); if (!st) startScreen();
}
const book = $('#book'); // the rules, on a page of their own over the game
function help() {
  close();
  book.innerHTML = `<button class="btn main rl-close" data-act="shut">Close</button>${rulesHtml(st?.S ?? settings())}`;
  if (!book.open) book.showModal();
  book.scrollTop = 0;
  const links = [...book.querySelectorAll('.rl-nav a')], parts = links.map((a) => $(a.hash, book)), bar = $('.rl-nav', book);
  let was = null;
  book.onscroll = () => { // the bar shows which part you are reading
    const now = links[Math.max(0, parts.findLastIndex((x) => x.getBoundingClientRect().top < 140))];
    if (now === was) return;
    was?.removeAttribute('aria-current'); was = now; was.setAttribute('aria-current', 'true');
    bar.scrollTo({ left: was.offsetLeft - bar.clientWidth / 2 + was.offsetWidth / 2 });
  };
  book.onscroll();
}
book.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); $(a.hash, book).scrollIntoView(); } }); // the address stays as it was
book.addEventListener('close', () => { book.replaceChildren(); askNow(); });
const TOUR = [
  { view: 'act', sel: '.act .head', title: 'You are at home', text: 'Get ready for an expedition here. These show your money, your supplies and how many crew you have left to place.' },
  { view: 'act', sel: '.act .pair', title: 'Place one crew member', text: 'That is a whole turn. Then the next player goes. Your crew block their spots until you sail.' },
  { view: 'act', sel: '.act .mk', title: 'Buy cards', text: 'Technology makes your expeditions stronger. Science cards earn fame on the ice. Tap any card to read it.' },
  { view: 'act', sel: '[data-act="sail"]', title: 'Set sail when you’re ready', text: 'Take supplies with you, because each space you march costs at least 1. Your crew all come along, ready to be placed again on the ice.' },
  { view: 'map', sel: '.mapbox', title: 'Three places to explore', text: 'March from a landing towards the flag. Terrain is hidden until somebody gets there. Go further than your own best, and a skill goes up when you come home.' },
  { view: 'you', sel: '.you .hand, .you h2', title: 'Your cards and your expedition', text: 'Your hand, skills and records are here. <b>How to play</b> in the menu has every rule and price. Your first trips won’t reach a pole, and that’s fine.' },
];
function tour() { close(); X.startTour(TOUR, { view: (v) => { view = v; render(); if (v === 'map') centre(); }, done: () => { prefs.toured = true; store.set(PKEY, prefs); if (!st) return; view = 'act'; render(); scrollTo(0, 0); if (st.over) results(); } }); }

// ---------- input ----------
const DO = {
  who: (v) => { prefs.who = v; keepTyped(); store.set(PKEY, prefs); document.querySelectorAll('.who button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); const c = $('.bio'); if (c) c.innerHTML = whoCard(); const g = $('.then [data-act=new],.then [data-act=joinlink]'); if (g) g.textContent = goAs(); },
  host: hostTable, reopen: reopenTable, deal, rematch, quit, joinlink: (v) => joinTable(v), joincode: () => { const c = normalCode($('#code').value); if (!c) { const e = $('#code'); e.setCustomValidity('Enter the five-letter code from your host.'); e.reportValidity(); e.addEventListener('input', () => e.setCustomValidity(''), { once: true }); return; } joinTable(c); },
  notable: () => { X.markTable(null); startScreen(); }, seat: (v) => { const s = net.table.seats[v]; s.kind = s.kind === 'bot' ? 'empty' : 'bot'; hostHooks.change(true); },
  invite: async (v, b) => { const c = net.table.code, how = await X.shareText(`Come and play ${GAME_NAME} with me, a board game about polar exploration: ${X.inviteLink(c)}\n\nIf it asks for a table code, it’s ${c}.`); if (how === 'copied') said(b, 'Copied. Paste it into a message'); if (how === 'failed') said(b, 'Couldn’t copy. Read out the code instead'); },
  copylink: async (v, b) => said(b, (await X.copyText(X.inviteLink(net.table.code))) ? 'Copied' : 'Couldn’t copy'),
  early: () => { close(); st = G.finishEarly(st); net.table.n++; undo = []; after(); }, tour, past, install: () => X.install(open), feedback, sendfeedback: sendFeedback,
  oldreport: (v) => showReport(X.pastGames()[v].report), shareresult: shareResult, sharewords: async (v, b) => said(b, (await X.copyText(resultWords(st))) ? 'Copied' : 'Couldn’t copy'),
  new: () => newGame(), again: () => { close(); newGame(); }, continue: () => resume(store.get(KEY)),
  photo: (v) => showPhoto(mine().photos[v]), leave: () => { close(); startScreen(); }, help, shut: () => book.close(), numbers: numbersDialog, savenums: saveNumbers, resetnums: () => { numbers = {}; store.del(NKEY); numbersDialog(); if (!st) { startScreen(); } },
  menu, about, back: () => history.back(), choosefriends: () => choose('friends'), choosebots: () => choose('bots'), choosejoin: () => choose('join'), note: noteDialog, savenote: () => { const t = $('#note').value.trim(); if (t) { const n = { turn: mine().turns + 1, where: whereIs(mine()), fame: mine().fame, text: t }; if (guest() && !net.room?.send({ t: 'note', ...n })) return toast('You’re not connected to the table just now. Copy your note and try again in a moment.'); notes.push(n); keepResult(); save(); } close(); },
  report: () => showReport(), copy: async (v, b) => { try { await navigator.clipboard.writeText($('#rep').value); b.textContent = 'Copied'; } catch { $('#rep').select(); b.textContent = 'Press copy on your keyboard'; } },
  results, player: (v) => showPlayer(+v), card: showCard, flick: (v) => flick(+v), close, tomap: () => { close(); followMe(); view = 'map'; render(); centre(); }, undo: takeBack,
  view: (v) => { view = v; if (mine().trip && v !== 'you') { prefs.iceMap = v === 'map'; store.set(PKEY, prefs); if (v === 'map') followMe(); } render(); if (v === 'map') centre(); scrollTo(0, 0); }, tab: (v) => { tab = v; picked = null; renderMap(); centre(); }, zoom: () => { prefs.close = !prefs.close; store.set(PKEY, prefs); renderMap(); centre(); },
  spot: chooseSpot, whynot: (v) => toast(G.whyNot(st, mine(), v)), promise: showPromise, sail: () => { D = { kind: 'sail', land: null }; drawDialog(); }, home: () => { const p = mine(); D = { kind: 'home', skill: null, photos: G.has(p, 'wireless') && p.photos.length ? Object.fromEntries(p.photos.map((_, i) => [i, 'fame'])) : null }; drawDialog(); },
  confirm, spend: (v) => act({ type: 'spend', card: v }), playcard: (v) => act({ type: 'place', spot: card(v).deck === 'tech' ? 'workshop' : 'research', card: v }),
  less: () => { D.n = Math.max(1, D.n - 1); drawDialog(); }, more: () => { D.n = Math.min(D.max, D.n + 1); drawDialog(); },
  mark: (v) => { D.cards = D.cards.includes(v) ? D.cards.filter((r) => r !== v) : [...D.cards, v]; drawDialog(); }, one: (v) => { D.card = v || null; drawDialog(); },
  set: (v, b) => { const k = b.dataset.k; if (k === 'speed') { prefs.speed = v; store.set(PKEY, prefs); menu(); return tick(); } if (k === 'sound') { prefs.sound = v === 'on'; store.set(PKEY, prefs); return menu(); } if (k === 'powers') { prefs.powers = +v; store.set(PKEY, prefs); if (host()) { net.table.powers = +v; return hostHooks.change(true); } b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('.bio').innerHTML = whoCard(); return; } if (k === 'length') { net.table.length = +v; return hostHooks.change(true); } if (k === 'photo') D.photos[b.dataset.i] = v; else { D[k] = v; if (k === 'map') D.look = null; if (k === 'land' && D.promise && G.promiseNo(st, promise[D.promise], v.split(':')[0])) D.promise = undefined; const asked = D.ask; if (k === 'promise') D.ask = null; drawDialog(); if (asked || k === 'ask') $('.proms', dlg)?.previousElementSibling.previousElementSibling.scrollIntoView({ block: 'start' }); return; } drawDialog(); },
  do: (v, b) => go(JSON.parse(b.dataset.a), b.dataset.sure),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) { if (!b.disabled) DO[b.dataset.act](b.dataset.v, b); return; }
  const n = e.target.closest('[data-node]');
  if (n) tapNode(n.dataset.node);
});
document.addEventListener('input', (e) => { const t = e.target; if (t.dataset.q) draft[t.dataset.q] = t.value; if (t.name === 'rating') draft.rating = t.value; });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'code') return DO.joincode(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.node.go')) { e.preventDefault(); tapNode(e.target.dataset.node); } });
function tapNode(k) {
  if (D?.map) { D.look = k; if (G.landings(D.map).includes(k)) D.land = `${D.map}:${k}`; return drawDialog(); }
  if (myTurn() && tab === mine().trip?.dest) {
    if (st.pending.kind === 'reveal' && st.maps[tab].tiles[k] && !st.maps[tab].shown[k]) return act({ type: 'reveal', node: k });
    const s = steps().find((x) => x.to === k), ok = s?.actions.filter((a) => a.ok) ?? [];
    if (s && !ok.length && s.actions.length) return obstaclePop(k, true);
    if (ok.length && hard(s.actions[0].a)) return obstaclePop(k, true);
    if (ok.length === 1) return act(ok[0].a);
    if (ok.length > 1) return open(`March to ${s.name}`, `<div class="pick">${ok.map((a) => `<button data-act="do" data-a='${JSON.stringify(a.a)}'><b>${cap(a.label)}</b></button>`).join('')}</div>`);
  }
  picked = k; renderPrompt(); renderMap();
}

// ---------- begin ----------
X.installSound(() => prefs.sound);
function boot(data) {
  if (data?.st) return resume(data);
  const was = flag.get(), code = normalCode(new URLSearchParams(location.search).get('table'));
  if (was === 'host' && openHosted()) return reopenTable(); // a reload in the tab that was hosting
  if (code && was === code && prefs.name && canPlayOnline()) return joinTable(code); // or in a friend's
  startScreen();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => snapshot() ?? {});
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
if (!window.claude) { const look = installUpdates(() => document.body.dataset.screen === 'start' && !net); setInterval(look, 600000); }
if (new URLSearchParams(location.search).has('peerserver')) window.__test = { get st() { return st; }, get net() { return net; }, get me() { return me; }, act, myTurn: () => !!st && myTurn(), canUndo };
