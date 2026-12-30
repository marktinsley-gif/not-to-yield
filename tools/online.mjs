// A whole online game: a host and two friends in separate browsers (one a phone), with a computer player in the fourth seat.
// On the way: a friend reloads, a friend disappears and comes back, the host reloads, a move is taken back.
// Needs the app served at BASE and, unless PEER is empty, a local PeerJS server (npx peerjs --port 9000).
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const BASE = process.env.BASE ?? 'http://localhost:8140/index.html', PEER = process.env.PEER ?? 'localhost:9000';
const LEN = process.env.LEN ?? '45', shots = process.env.SHOTS ?? '/tmp/on';
const t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
let bad = 0; const check = (ok, what) => { log(ok ? 'ok  ' : 'FAIL', what); if (!ok) bad++; };
const b = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const q = PEER ? `?peerserver=${PEER}` : '?peerserver=';
const mk = async (n, phone) => {
  const c = await b.newContext(phone ? { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1300, height: 900 } });
  await c.addInitScript(() => { if (!localStorage.getItem('not-to-yield-prefs')) localStorage.setItem('not-to-yield-prefs', JSON.stringify({ speed: 'instant', toured: true })); });
  const p = await c.newPage(); p.on('pageerror', (e) => { bad++; log(n, 'PAGE ERROR', e.stack); }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ERR_|font|AudioContext|WebSocket|meta name/.test(m.text()) && log(n, m.text().slice(0, 200))); return p;
};
const shot = (p, n) => p.screenshot({ path: `${shots}-${n}.png` });
const host = await mk('host'), ann = await mk('ann', true); let bob = await mk('bob');
await host.goto(BASE + q); await shot(host, 'start'); await host.fill('#name', "Ho<b>st'y"); await host.click('[data-act=choosefriends]'); await shot(host, 'explorers'); await host.click('[data-act=host]');
await host.waitForSelector('.code', { timeout: 40000 }); const code = (await host.textContent('.code')).trim(); log('table', code);
const link = `${BASE}${q}&table=${code}`;
const join = async (p, name) => { await p.goto(link); await p.fill('#name', name); if (name === 'Ann') await shot(p, 'invite'); await p.click('[data-act=choosejoin]'); await p.click('[data-act=joinlink]'); await p.waitForSelector('.seats', { timeout: 40000 }); };
await join(ann, 'Ann'); await join(bob, 'Bob');
await host.waitForFunction(() => /Ann/.test(document.querySelector('.seats').textContent) && /Bob/.test(document.querySelector('.seats').textContent));
await host.reload(); await host.waitForFunction(() => /Ann/.test(document.querySelector('.seats')?.textContent) && /Bob/.test(document.querySelector('.seats').textContent), null, { timeout: 120000 }); check(true, 'the lobby survives the host reloading');
if (LEN !== '0') await host.click(`[data-k=length][data-v="${LEN}"]`); if (process.env.POWERS) { await host.click('[data-k=powers][data-v="1"]'); await ann.waitForFunction(() => /Yours, as/.test(document.querySelector('.setup').textContent)); } await shot(host, 'lobby'); await shot(ann, 'lobbyphone');
await host.click('[data-act=deal]');
const game = (p) => p.waitForFunction(() => window.__test?.st?.players, null, { timeout: 60000 });
await Promise.all([host, ann, bob].map(game));
const seen = await ann.evaluate(() => { const t = window.__test, s = t.st; return { me: t.me, seed: s.seed, rng: s.rng, decks: s.tech.deck.length + s.sci.deck.length + s.promises.deck.length + s.promises.discard.length, tiles: [...new Set(Object.values(s.maps).flatMap((m) => Object.keys(m.tiles).filter((k) => !m.shown[k]).map((k) => m.tiles[k])))] }; });
check(seen.seed === null && seen.rng === null && seen.decks === 0 && seen.tiles.join() === 'hidden', `a friend’s device isn’t told what is hidden: ${JSON.stringify(seen)}`);
check((await host.evaluate(() => window.__test.st.players[0].real)) === 'Hobst’y', 'names can’t carry HTML');
const st = (p) => p.evaluate(() => { const t = window.__test, s = t.st; return s && { n: t.net.n ?? t.net.table?.n, turn: s.turnNo, over: s.over, fame: s.players.map((x) => x.fame).join(), pending: s.pending.player, away: t.net.table?.seats.map((x) => x.away).join() }; });
// Taking a move back, by whoever goes first among the people.
for (let i = 0; i < 60; i++) { const who = (await Promise.all([host, ann, bob].map((p) => p.evaluate(() => window.__test.myTurn())))).indexOf(true); if (who >= 0) { const p = [host, ann, bob][who]; const before = await p.evaluate(() => { const m = window.__test.st.players[window.__test.me].money; window.__test.act({ type: 'place', spot: 'sponsors' }); return m; }); await p.waitForTimeout(300); const can = await p.evaluate(() => !!document.querySelector('[data-act=undo]')); if (can) { await p.click('[data-act=undo]'); await p.waitForTimeout(500); check((await p.evaluate(() => window.__test.st.players[window.__test.me].money)) === before && await p.evaluate(() => window.__test.myTurn()), `a move can be taken back (seat ${who})`); break; } } await host.waitForTimeout(200); }
const drive = (p) => p.evaluate(async () => { const u = (f) => new URL(f, location.href).href; const { chooseAction } = await import(u('js/bot.js')), { createRng } = await import(u('js/rng.js')), { promise } = await import(u('js/promises.js')); const r = createRng(Math.floor(Math.random() * 1e9)); window.__n = 0; window.__leak = 0; clearInterval(window.__it); window.__it = setInterval(() => { const t = window.__test; if (window.__stop || !t.st || t.st.over || !t.myTurn()) return; if (t.net.role === 'guest' && t.st.players.some((x, i) => i !== t.me && x.hand.some((c) => c !== 'hidden'))) window.__leak++; const mine = t.st.players[t.me].trip, note = (k) => sessionStorage.setItem(k, +(sessionStorage.getItem(k) ?? 0) + 1); if (window.__promise && mine) { note(mine.promise === window.__promise ? 'took' : 'lost'); window.__promise = null; } const a = chooseAction(t.st, r); if (a.type === 'sail' && t.net.role === 'guest') window.__promise = a.promise ??= t.st.promises.row.find((x) => !promise[x].map || promise[x].map === a.dest); t.act(a); window.__n++; const d = document.querySelector('#dlg'); if (d.open && /Not possible/.test(d.textContent)) { window.__err = d.textContent; d.close(); } }, 40); });
await Promise.all([host, ann, bob].map(drive));
const until = async (f, max = 150000) => { const e = Date.now() + max; for (;;) { const s = await st(host); if (s && f(s)) return s; if (Date.now() > e) { check(false, `stuck: ${JSON.stringify([s, await st(ann), await st(bob)])}`); await b.close(); process.exit(1); } await host.waitForTimeout(150); } };
let s = await until((x) => x.turn > 24); log('playing', JSON.stringify(s));
await shot(ann, 'phonegame'); await shot(host, 'game');
await ann.reload(); await game(ann); check((await ann.evaluate(() => window.__test.me)) === 1, 'a friend who reloads gets the same seat back'); await drive(ann);
await until((x) => x.turn > 48);
await bob.close(); log('bob disappears'); s = await until((x) => x.away.split(',')[2] === 'true', 100000); log('the computer takes over', JSON.stringify(s)); s = await until((x) => x.turn > s.turn + 8);
bob = await mk('bob2'); await bob.goto(link); await bob.fill('#name', 'Bobby'); await bob.click('[data-act=choosejoin]'); await bob.click('[data-act=joinlink]'); await game(bob); await bob.waitForTimeout(400); check((await bob.evaluate(() => window.__test.me)) === 2 && (await st(host)).away.split(',')[2] === 'false', 'a friend back on another device takes over from the computer'); await drive(bob);
await until((x) => x.turn > 90);
for (const p of [host, ann, bob]) await p.evaluate(() => (window.__stop = 1)); await host.waitForTimeout(700);
const before = await st(host); await host.reload(); await game(host); const back = await st(host); check(back.turn === before.turn && back.fame === before.fame, `the host reloads and the game is as it was: ${JSON.stringify(back)}`);
await host.waitForFunction(() => window.__test.net.table.seats.filter((x) => x.id).length === 2, null, { timeout: 90000 }); check(true, 'both friends come back by themselves');
await ann.click('[data-act=menu]'); await ann.click('#dlg summary'); await ann.click('[data-act=note]'); await ann.fill('#note', 'Too <b>many</b> blizzards'); await ann.click('[data-act=savenote]');
await ann.evaluate(() => (window.__stop = 0)); await bob.evaluate(() => (window.__stop = 0)); await drive(host);
s = await until((x) => x.over, 400000); await host.waitForTimeout(1200); const all = [s, await st(ann), await st(bob)]; check(all.every((x) => x.over && x.fame === s.fame), `the game ends the same on every screen: ${s.fame}, ${s.turn} turns`);
// A friend's screen shows what the host sends back, so a promise seen there after sailing has been to the host. Whether one is also settled in time is luck.
const settled = (p) => p.evaluate(() => window.__test.st.players.map((x) => `${x.kept}/${x.broken}`).join()), kept = await Promise.all([host, ann, bob].map(settled)), took = await Promise.all([ann, bob].map((p) => p.evaluate(() => ['took', 'lost'].map((k) => +(sessionStorage.getItem(k) ?? 0)))));
check(took[0][0] + took[1][0] > 0 && took.every((x) => !x[1]) && kept.every((x) => x === kept[0]), `friends’ promises reach the host: taken and lost ${took.join(' and ')}, kept and broken ${kept[0]}`);
log('moves', await Promise.all([host, ann, bob].map((p) => p.evaluate(() => [window.__n, window.__leak, window.__err ?? null]))));
check(!(await Promise.all([ann, bob].map((p) => p.evaluate(() => window.__leak)))).some(Boolean), 'nobody’s hand is ever sent to another player');
await shot(host, 'results'); await shot(ann, 'resultsphone');
await ann.click('#dlg [data-act=feedback]'); await ann.click('.rate label:nth-child(4)'); await ann.fill('[data-q=best]', 'The penguins'); await shot(ann, 'feedback'); await ann.click('[data-act=sendfeedback]'); await ann.waitForTimeout(400);
await host.evaluate(() => document.querySelector('[data-act=menu]').click()); await host.click('#dlg summary'); await host.click('#dlg [data-act=report]'); const rep = await host.inputValue('#rep'); check(/penguins/.test(rep) && /blizzards/.test(rep), 'friends’ notes and feedback reach the host’s report'); console.log(rep);
await ann.evaluate(() => document.querySelector('#dlg').close()); await host.evaluate(() => document.querySelector('#dlg').close());
for (const p of [host, ann, bob]) await p.evaluate(() => (window.__stop = 1)); // or they race past the first turns of the new game
await host.click('[data-act=results]'); await host.click('[data-act=rematch]'); await host.waitForSelector('.seats'); await ann.waitForSelector('.seats'); await host.click('[data-act=deal]'); await game(ann); await ann.waitForFunction(() => window.__test.st?.turnNo < 5); check(true, 'they can play again');
await host.evaluate(() => { document.querySelector('[data-act=menu]').click(); document.querySelector('[data-act=quit]').click(); }); await ann.waitForFunction(() => /closed/.test(document.body.textContent), null, { timeout: 60000 }); check((await host.locator('[data-act=reopen]').count()) === 1, 'closing the table tells friends, and the host can reopen it');
await b.close(); console.log(bad ? `${bad} problems` : 'everything passed'); process.exit(bad ? 1 : 0);
