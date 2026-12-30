import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const phone = process.argv[2] === 'phone', max = +(process.argv[3] ?? 100000), tag = process.argv[2];
const b = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const pg = await b.newPage(phone ? { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 950 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.stack)); pg.on('console', (m) => m.type() === 'error' && !/font|ERR_/.test(m.text()) && errs.push(m.text()));
await pg.goto('http://localhost:8140/index.html'); await pg.waitForSelector('.start');
const shot = (n) => pg.screenshot({ path: `/tmp/s-${tag}-${n}.png` });
await shot('0start');
await pg.evaluate(() => localStorage.setItem('not-to-yield-prefs', '{"speed":"instant","toured":true}')); await pg.reload(); await pg.waitForSelector('.start');
await pg.fill('#name', 'Tester'); await pg.click('[data-act=choosebots]'); if (process.env.POWERS) { await pg.click('.choose [data-k=powers][data-v="1"]'); if (process.env.WHO) await pg.click(`[data-act=who][data-v=${process.env.WHO}]`); } await pg.click('[data-act=new]');
let n = 0, wide = 0; const seen = {}, t0 = Date.now(), got = new Set();
const snap = async (k) => { if (!got.has(k)) { got.add(k); await shot(k); } };
while (n++ < max && Date.now() - t0 < 90000) {
  const r = await pg.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)].filter((e) => !e.disabled && e.checkVisibility());
    const any = (l) => l[Math.floor(Math.random() * l.length)];
    const d = document.querySelector('#dlg');
    const over = document.documentElement.scrollWidth > innerWidth + 1;
    if (d.open) {
      const t = document.querySelector('#dlgt').textContent;
      if (document.querySelector("#dlg [data-act=shareresult]")) return ['END', over];
      if (/Not possible/.test(t)) { const m = d.textContent; document.querySelector('[data-act=close]').click(); return ['ERR ' + m, over]; }
      const go = q('#dlg [data-act=confirm]')[0];
      if (go && Math.random() < 0.7) { go.click(); return ['confirm ' + t, over]; }
      const o = any(q('#dlg [data-act=set],#dlg [data-act=one],#dlg [data-act=mark],#dlg [data-act=do]'));
      if (o) { o.click(); return ['pick ' + t, over]; }
      (go ?? q('#dlg [data-act=close],#dlg [data-act=tomap]')[0]).click(); return ['close ' + t, over];
    }
    const doo = q('.prompt [data-act=do]'), main = q('.prompt [data-act=home]:not(.hm),.prompt [data-act=sail]');
    if (doo.length) { const f = doo.filter((x) => /main/.test(x.className)); const x = any(f.length && Math.random() < 0.8 ? f : doo); const l = x.textContent; x.click(); return ['march ' + l.replace(/[^:]*: ?/, ''), over]; }
    if (main.length) { main[0].click(); return ['forced', over]; }
    const bar = q('.icebar button:not(.off):not(.hm)');
    if (bar.length) { const x = any(bar); x.click(); return ['bar ' + x.dataset.v, over]; }
    if (document.querySelector('.act.ice') && Math.random() < 0.3) { const m = document.querySelector('.views [data-v=map]'); if (m?.checkVisibility() && document.body.dataset.view !== 'map') { m.click(); return ['to map', over]; } }
    const v = document.querySelector('.views [data-v=act]'); if (v?.checkVisibility() && document.body.dataset.view !== 'act') { v.click(); return ['view', over]; }
    if (document.querySelector('#maps .node.go')) return ['reveal', over];
    const s = q('.sp.ok').filter((x) => x.dataset.v !== 'oddjobs' || Math.random() < 0.1);
    if (s.length) { const x = any(s); x.click(); return ['spot ' + x.dataset.v, over]; }
    return ['wait', over];
  });
  const k = r[0].replace(/\d+/g, '#'); seen[k] = (seen[k] ?? 0) + 1; if (r[1]) wide++;
  if (r[0] === 'reveal') await pg.evaluate(() => document.querySelector('#maps .node.go').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  if (r[0] === 'wait') await pg.waitForTimeout(25);
  if (n > 60) {
    if (/^spot (techMarket|training|supplies|workshop|research)/.test(r[0]) && await pg.$('dialog[open]')) await snap('d' + r[0].slice(5));
    else if (r[0] === 'forced') await snap('sail' + (await pg.textContent('#dlgt')).slice(0, 4));
    else if (/^march/.test(r[0])) { if (await pg.$('.halo')) await snap('map'); }
    else if (/confirm (Tech|Set)/.test(r[0])) { await pg.waitForTimeout(60); await snap(await pg.evaluate(() => document.querySelector('.act.ice') ? 'ice' : 'home')); }
  }
  if (r[0] === 'END') { await pg.waitForTimeout(200); await shot('end'); break; }
}
if (phone) { await pg.evaluate(() => { document.querySelector('#dlg').close(); document.querySelector('.views [data-v=you]').click(); }); await pg.waitForTimeout(100); await shot('you'); }
console.log(n, Date.now() - t0, 'wide', wide, 'errors', errs.slice(0, 4), Object.entries(seen).filter(([k]) => /ERR|END|bar|map/.test(k)));
await b.close();
